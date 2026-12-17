"""Retrieval-Augmented Generation (RAG) orchestration with RBAC and strict grounding."""

from typing import Any, Dict, List, Optional
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.document import Document
from app.models.user import User
from app.services.embedding_service import generate_query_embedding
from app.services.llm_service import generate_grounded_completion
from app.services.vector_store import query_authorized_chunks

INSUFFICIENT_INFO_RESPONSE = "I could not find sufficient information in the uploaded college documents."

RAG_SYSTEM_PROMPT = f"""You are College AI Assistant, a helpful academic and campus services assistant.

STRICT GROUNDING RULES (MUST FOLLOW):
1. Answer the user's question using ONLY the retrieved document passages provided in the Context section.
2. NEVER invent college policies, dates, fees, schedules, syllabus topics, or facts not explicitly stated in the Context.
3. If the provided Context does not contain sufficient information to answer the question accurately, respond with EXACTLY:
"{INSUFFICIENT_INFO_RESPONSE}"
4. Whenever you state facts from the Context, cite the source inline like [Document Title, Page X] or [Document Title, Section].
5. Keep academic concepts clear, structured, and easy for a college student to study from."""


def get_authorized_documents_query(db: Session, user: User):
    """Return a SQLAlchemy query of indexed documents the user is authorized to access."""
    query = db.query(Document).filter(Document.processing_status == "indexed")

    if user.role == "student":
        group_id = user.student_profile.student_group_id if user.student_profile else None
        if group_id:
            query = query.filter(
                or_(
                    Document.access_scope == "all_students",
                    (Document.access_scope == "group_specific") & (Document.target_group_id == group_id),
                )
            )
        else:
            query = query.filter(Document.access_scope == "all_students")
    elif user.role == "faculty":
        query = query.filter(
            or_(
                Document.domain_category == "academic",
                Document.access_scope == "all_students",
                Document.uploaded_by == user.id,
            )
        )
    # Staff can access administrative documents and all_students documents
    elif user.role == "staff":
        query = query.filter(
            or_(
                Document.domain_category == "administrative",
                Document.access_scope == "all_students",
                Document.uploaded_by == user.id,
            )
        )

    return query


def answer_question_with_rag(
    db: Session,
    user: User,
    question: str,
    domain_filter: Optional[str] = None,
    subject_id: Optional[int] = None,
    history: Optional[List[Dict[str, str]]] = None,
) -> Dict[str, Any]:
    """
    Execute the end-to-end RAG workflow:
    1. Resolve authorized documents for the current user.
    2. Embed question (combining recent user context for follow-ups if short).
    3. Search ChromaDB within authorized document IDs.
    4. Filter by similarity threshold.
    5. Generate strictly grounded LLM response and return citations.
    """
    settings = get_settings()

    doc_query = get_authorized_documents_query(db, user)
    if domain_filter in ("academic", "administrative"):
        doc_query = doc_query.filter(Document.domain_category == domain_filter)
    if subject_id is not None:
        doc_query = doc_query.filter(Document.subject_id == subject_id)

    authorized_docs = doc_query.all()
    if not authorized_docs:
        return {
            "answer": INSUFFICIENT_INFO_RESPONSE,
            "sources": [],
            "grounded": False,
        }

    doc_lookup = {doc.id: doc for doc in authorized_docs}
    allowed_doc_ids = list(doc_lookup.keys())

    # Enrich follow-up queries slightly for better vector retrieval
    retrieval_query = question.strip()
    if history and len(retrieval_query.split()) <= 8:
        prev_user_turns = [t["content"] for t in history if t.get("role") == "user" and t.get("content")]
        if prev_user_turns:
            retrieval_query = f"{prev_user_turns[-1]} {retrieval_query}"

    query_vector = generate_query_embedding(retrieval_query)
    matches = query_authorized_chunks(
        query_embedding=query_vector,
        allowed_doc_ids=allowed_doc_ids,
        domain_filter=domain_filter,
        top_k=settings.RAG_TOP_K,
    )

    relevant_matches = [m for m in matches if m["similarity"] >= settings.RAG_SIMILARITY_THRESHOLD]
    if not relevant_matches:
        return {
            "answer": INSUFFICIENT_INFO_RESPONSE,
            "sources": [],
            "grounded": False,
        }

    context_blocks: List[str] = []
    sources: List[Dict[str, Any]] = []
    seen_source_keys = set()

    for idx, match in enumerate(relevant_matches, start=1):
        meta = match["metadata"]
        doc_id = int(meta.get("document_id", 0))
        doc = doc_lookup.get(doc_id)
        doc_title = meta.get("document_title") or (doc.title if doc else "College Document")
        filename = meta.get("filename") or (doc.filename if doc else "")
        page_number = meta.get("page_number")
        if page_number == -1:
            page_number = None
        section_title = meta.get("section_title") or None

        page_label = f"Page {page_number}" if page_number else "Page N/A"
        section_label = f"Section: {section_title}" if section_title else "General"
        context_blocks.append(
            f"[Passage {idx}] Document: {doc_title} ({filename}) | {page_label} | {section_label}\n"
            f"{match['content']}"
        )

        source_key = (doc_id, page_number, section_title)
        if source_key not in seen_source_keys:
            seen_source_keys.add(source_key)
            sources.append(
                {
                    "document_id": doc_id,
                    "document_title": doc_title,
                    "filename": filename,
                    "doc_type": doc.doc_type if doc else meta.get("doc_type", ""),
                    "domain_category": match["domain_category"],
                    "page_number": page_number,
                    "section_title": section_title,
                    "snippet": match["content"][:260] + ("..." if len(match["content"]) > 260 else ""),
                    "relevance_score": match["similarity"],
                }
            )

    user_prompt = (
        "Context from authorized college documents:\n"
        "-----------------------------------------\n"
        + "\n\n".join(context_blocks)
        + "\n-----------------------------------------\n\n"
        f"Student Question: {question}"
    )

    answer_text = generate_grounded_completion(
        system_prompt=RAG_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        history=history,
    )

    if not answer_text or INSUFFICIENT_INFO_RESPONSE.lower() in answer_text.lower():
        return {
            "answer": INSUFFICIENT_INFO_RESPONSE,
            "sources": [],
            "grounded": False,
        }

    return {
        "answer": answer_text,
        "sources": sources,
        "grounded": True,
    }
