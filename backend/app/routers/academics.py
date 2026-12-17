"""Subjects and topics management endpoints."""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.auth.dependencies import get_current_user, require_roles
from app.database import get_db
from app.models.document import Subject, Topic
from app.models.user import User
from app.schemas.documents import SubjectCreate, SubjectOut, TopicCreate, TopicOut

router = APIRouter(prefix="/api/academics", tags=["Subjects & Topics"])


@router.get("/subjects", response_model=List[SubjectOut])
def list_subjects(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """List all academic subjects along with their topics."""
    return (
        db.query(Subject)
        .options(joinedload(Subject.topics))
        .order_by(Subject.code.asc())
        .all()
    )


@router.post("/subjects", response_model=SubjectOut, status_code=status.HTTP_201_CREATED)
def create_subject(
    payload: SubjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("faculty")),
):
    """Create a new academic subject (faculty only)."""
    existing = db.query(Subject).filter(Subject.code == payload.code.strip().upper()).first()
    if existing:
        raise HTTPException(status_code=400, detail="Subject code already exists.")
    subject = Subject(
        code=payload.code.strip().upper(),
        name=payload.name.strip(),
        department=payload.department,
        semester=payload.semester,
        created_by=current_user.id,
    )
    db.add(subject)
    db.commit()
    db.refresh(subject)
    return subject


@router.delete("/subjects/{subject_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_subject(
    subject_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("faculty")),
):
    """Delete a subject if no tests depend on it."""
    subject = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found.")
    if subject.tests:
        raise HTTPException(status_code=400, detail="Cannot delete a subject that has tests assigned.")
    db.delete(subject)
    db.commit()


@router.get("/topics", response_model=List[TopicOut])
def list_topics(
    subject_id: Optional[int] = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """List topics, optionally filtered by subject."""
    query = db.query(Topic)
    if subject_id is not None:
        query = query.filter(Topic.subject_id == subject_id)
    return query.order_by(Topic.unit_number.asc().nulls_last(), Topic.name.asc()).all()


@router.post("/topics", response_model=TopicOut, status_code=status.HTTP_201_CREATED)
def create_topic(
    payload: TopicCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("faculty")),
):
    """Create a topic under an existing subject (faculty only)."""
    subject = db.query(Subject).filter(Subject.id == payload.subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found.")
    topic = Topic(
        subject_id=payload.subject_id,
        name=payload.name.strip(),
        unit_number=payload.unit_number,
        description=payload.description,
    )
    db.add(topic)
    db.commit()
    db.refresh(topic)
    return topic
