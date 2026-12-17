"""Document upload, Docling processing, ChromaDB indexing, listing, download, and deletion endpoints."""

import os
import re
import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.auth.dependencies import get_current_user, require_roles
from app.config import get_settings
from app.database import get_db
from app.models.document import Document, DocumentChunkMetadata, Subject, Topic
from app.models.user import StudentGroup, User
from app.schemas.documents import DocumentOut
from app.services.docling_extractor import chunk_extracted_blocks, extract_pdf_blocks_with_docling
from app.services.embedding_service import AIProviderConfigError, generate_embeddings
from app.services.vector_store import delete_document_vectors, upsert_document_chunks

router = APIRouter(prefix="/api/documents", tags=["Documents"])

ACADEMIC_DOC_TYPES = {"lecture_notes", "syllabus"}
ADMIN_DOC_TYPES = {"circular", "exam_notice", "fee_notice"}
ALLOWED_ACCESS_SCOPES = {"all_students", "group_specific", "faculty_only"}


def _serialize_document(doc: Document) -> DocumentOut:
    return DocumentOut(
        id=doc.id,
        title=doc.title,
        filename=doc.filename,
        file_size=doc.file_size,
        doc_type=doc.doc_type,
        domain_category=doc.domain_category,
        access_scope=doc.access_scope,
        target_group_id=doc.target_group_id,
        target_group_name=doc.target_group.name if doc.target_group else None,
        subject_id=doc.subject_id,
        subject_name=f"{doc.subject.code} - {doc.subject.name}" if doc.subject else None,
        topic_id=doc.topic_id,
        topic_name=doc.topic.name if doc.topic else None,
        uploaded_by=doc.uploaded_by,
        uploader_name=doc.uploader.full_name if doc.uploader else None,
        page_count=doc.page_count,
        chunk_count=doc.chunk_count,
        processing_status=doc.processing_status,
        error_message=doc.error_message,
        created_at=doc.created_at,
    )


def _user_can_access_document(user: User, doc: Document) -> bool:
    if user.role == "student":
        if doc.processing_status != "indexed":
            return False
        if doc.access_scope == "all_students":
            return True
        if doc.access_scope == "group_specific":
            grp_id = user.student_profile.student_group_id if user.student_profile else None
            return grp_id is not None and doc.target_group_id == grp_id
        return False
    if user.role == "faculty":
        return doc.domain_category == "academic" or doc.access_scope == "all_students" or doc.uploaded_by == user.id
    if user.role == "staff":
        return doc.domain_category == "administrative" or doc.access_scope == "all_students" or doc.uploaded_by == user.id
    return False


@router.post("/upload", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_and_index_document(
    file: UploadFile = File(...),
    title: str = Form(...),
    doc_type: str = Form(...),
    access_scope: str = Form("all_students"),
    target_group_id: Optional[int] = Form(None),
    subject_id: Optional[int] = Form(None),
    topic_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("faculty", "staff")),
):
    """Upload a PDF document, extract text with Docling, chunk, embed, and index in ChromaDB."""
    settings = get_settings()

    if doc_type not in ACADEMIC_DOC_TYPES and doc_type not in ADMIN_DOC_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid doc_type. Allowed: {sorted(ACADEMIC_DOC_TYPES | ADMIN_DOC_TYPES)}",
        )

    # Enforce separation between faculty academic uploads and staff administrative uploads
    if current_user.role == "faculty" and doc_type not in ACADEMIC_DOC_TYPES:
        raise HTTPException(
            status_code=403,
            detail="Faculty can only upload academic documents (lecture_notes, syllabus).",
        )
    if current_user.role == "staff" and doc_type not in ADMIN_DOC_TYPES:
        raise HTTPException(
            status_code=403,
            detail="College staff can only upload administrative documents (circular, exam_notice, fee_notice).",
        )

    if access_scope not in ALLOWED_ACCESS_SCOPES:
        raise HTTPException(status_code=400, detail=f"Invalid access_scope. Allowed: {sorted(ALLOWED_ACCESS_SCOPES)}")
    if access_scope == "group_specific" and not target_group_id:
        raise HTTPException(status_code=400, detail="target_group_id is required when access_scope is group_specific.")

    if target_group_id is not None and not db.query(StudentGroup).filter(StudentGroup.id == target_group_id).first():
        raise HTTPException(status_code=404, detail="Target student group not found.")
    if subject_id is not None and not db.query(Subject).filter(Subject.id == subject_id).first():
        raise HTTPException(status_code=404, detail="Subject not found.")
    if topic_id is not None and not db.query(Topic).filter(Topic.id == topic_id).first():
        raise HTTPException(status_code=404, detail="Topic not found.")

    orig_name = file.filename or "document.pdf"
    if not orig_name.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(status_code=400, detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_MB} MB.")
    if not content[:5].startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="Uploaded file does not have a valid PDF signature.")

    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", orig_name)
    stored_filename = f"{uuid.uuid4().hex}_{safe_name}"
    file_path = Path(settings.UPLOAD_DIR) / stored_filename
    file_path.write_bytes(content)

    domain_category = "academic" if doc_type in ACADEMIC_DOC_TYPES else "administrative"

    doc = Document(
        title=title.strip(),
        filename=orig_name,
        file_path=str(file_path),
        file_size=len(content),
        mime_type=file.content_type or "application/pdf",
        doc_type=doc_type,
        domain_category=domain_category,
        access_scope=access_scope,
        target_group_id=target_group_id if access_scope == "group_specific" else None,
        subject_id=subject_id,
        topic_id=topic_id,
        uploaded_by=current_user.id,
        processing_status="processing",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    try:
        blocks, page_count = extract_pdf_blocks_with_docling(str(file_path))
        chunks = chunk_extracted_blocks(blocks)
        if not chunks:
            raise ValueError("Docling extracted no readable text from the PDF.")

        chunk_texts = [c.text for c in chunks]
        embeddings = generate_embeddings(chunk_texts)

        chroma_ids: List[str] = []
        metadatas = []
        chunk_rows = []

        for chunk in chunks:
            cid = f"doc_{doc.id}_chunk_{chunk.chunk_index}"
            chroma_ids.append(cid)
            metadatas.append(
                {
                    "document_id": doc.id,
                    "document_title": doc.title,
                    "filename": doc.filename,
                    "doc_type": doc.doc_type,
                    "domain_category": doc.domain_category,
                    "access_scope": doc.access_scope,
                    "target_group_id": doc.target_group_id if doc.target_group_id is not None else -1,
                    "subject_id": doc.subject_id if doc.subject_id is not None else -1,
                    "topic_id": doc.topic_id if doc.topic_id is not None else -1,
                    "page_number": chunk.page_number if chunk.page_number is not None else -1,
                    "section_title": chunk.section_title or "",
                    "chunk_index": chunk.chunk_index,
                }
            )
            chunk_rows.append(
                DocumentChunkMetadata(
                    document_id=doc.id,
                    chroma_id=cid,
                    chunk_index=chunk.chunk_index,
                    page_number=chunk.page_number,
                    section_title=chunk.section_title,
                    token_count=chunk.token_count,
                    content_preview=chunk.text[:250],
                )
            )

        upsert_document_chunks(
            domain_category=doc.domain_category,
            ids=chroma_ids,
            documents=chunk_texts,
            embeddings=embeddings,
            metadatas=metadatas,
        )

        db.add_all(chunk_rows)
        doc.page_count = page_count
        doc.chunk_count = len(chunks)
        doc.processing_status = "indexed"
        doc.error_message = None
        db.commit()
    except AIProviderConfigError as exc:
        doc.processing_status = "failed"
        doc.error_message = str(exc)
        db.commit()
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        doc.processing_status = "failed"
        doc.error_message = str(exc)
        db.commit()
        raise HTTPException(status_code=500, detail=f"Document processing failed: {exc}") from exc

    doc = (
        db.query(Document)
        .options(
            joinedload(Document.subject),
            joinedload(Document.topic),
            joinedload(Document.target_group),
            joinedload(Document.uploader),
        )
        .filter(Document.id == doc.id)
        .first()
    )
    return _serialize_document(doc)


@router.get("", response_model=List[DocumentOut])
def list_documents(
    domain_category: Optional[str] = None,
    doc_type: Optional[str] = None,
    subject_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List documents the current user is authorized to view."""
    query = db.query(Document).options(
        joinedload(Document.subject),
        joinedload(Document.topic),
        joinedload(Document.target_group),
        joinedload(Document.uploader),
    )

    if current_user.role == "student":
        grp_id = current_user.student_profile.student_group_id if current_user.student_profile else None
        query = query.filter(Document.processing_status == "indexed")
        if grp_id:
            query = query.filter(
                or_(
                    Document.access_scope == "all_students",
                    (Document.access_scope == "group_specific") & (Document.target_group_id == grp_id),
                )
            )
        else:
            query = query.filter(Document.access_scope == "all_students")
    elif current_user.role == "faculty":
        query = query.filter(
            or_(
                Document.domain_category == "academic",
                Document.access_scope == "all_students",
                Document.uploaded_by == current_user.id,
            )
        )
    elif current_user.role == "staff":
        query = query.filter(
            or_(
                Document.domain_category == "administrative",
                Document.access_scope == "all_students",
                Document.uploaded_by == current_user.id,
            )
        )

    if domain_category in ("academic", "administrative"):
        query = query.filter(Document.domain_category == domain_category)
    if doc_type:
        query = query.filter(Document.doc_type == doc_type)
    if subject_id is not None:
        query = query.filter(Document.subject_id == subject_id)

    docs = query.order_by(Document.created_at.desc()).all()
    return [_serialize_document(d) for d in docs]


@router.get("/{document_id}/download")
def download_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Download the original PDF file if authorized."""
    doc = (
        db.query(Document)
        .options(joinedload(Document.target_group))
        .filter(Document.id == document_id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    if not _user_can_access_document(current_user, doc):
        raise HTTPException(status_code=403, detail="You are not authorized to access this document.")
    if not os.path.exists(doc.file_path):
        raise HTTPException(status_code=404, detail="Stored PDF file is missing on server.")

    return FileResponse(
        path=doc.file_path,
        media_type="application/pdf",
        filename=doc.filename,
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("faculty", "staff")),
):
    """Delete a document from SQLite, ChromaDB, and local storage."""
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    if current_user.role == "faculty" and doc.domain_category != "academic":
        raise HTTPException(status_code=403, detail="Faculty can only delete academic documents.")
    if current_user.role == "staff" and doc.domain_category != "administrative":
        raise HTTPException(status_code=403, detail="Staff can only delete administrative documents.")

    try:
        delete_document_vectors(doc.domain_category, doc.id)
    except Exception:
        pass

    if doc.file_path and os.path.exists(doc.file_path):
        try:
            os.remove(doc.file_path)
        except OSError:
            pass

    db.delete(doc)
    db.commit()
