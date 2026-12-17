"""Subject, topic, document, and chunk metadata ORM models."""

from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def utc_now():
    return datetime.now(timezone.utc)


class Subject(Base):
    __tablename__ = "subjects"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(32), unique=True, nullable=False, index=True)
    name = Column(String(180), nullable=False)
    department = Column(String(100), nullable=True)
    semester = Column(Integer, nullable=True)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    topics = relationship("Topic", back_populates="subject", cascade="all, delete-orphan")
    documents = relationship("Document", back_populates="subject")
    tests = relationship("Test", back_populates="subject")


class Topic(Base):
    __tablename__ = "topics"

    id = Column(Integer, primary_key=True, index=True)
    subject_id = Column(Integer, ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    unit_number = Column(Integer, nullable=True)
    description = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    subject = relationship("Subject", back_populates="topics")
    documents = relationship("Document", back_populates="topic")
    tests = relationship("Test", back_populates="topic")
    questions = relationship("Question", back_populates="topic")


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    filename = Column(String(255), nullable=False)
    file_path = Column(String(512), nullable=False)
    file_size = Column(Integer, nullable=False, default=0)
    mime_type = Column(String(100), nullable=False, default="application/pdf")

    # lecture_notes | syllabus | circular | exam_notice | fee_notice
    doc_type = Column(String(50), nullable=False, index=True)
    # academic | administrative
    domain_category = Column(String(32), nullable=False, index=True)
    # all_students | group_specific | faculty_only
    access_scope = Column(String(32), nullable=False, default="all_students", index=True)

    target_group_id = Column(Integer, ForeignKey("student_groups.id", ondelete="SET NULL"), nullable=True)
    subject_id = Column(Integer, ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    uploaded_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    page_count = Column(Integer, nullable=False, default=0)
    chunk_count = Column(Integer, nullable=False, default=0)
    processing_status = Column(String(32), nullable=False, default="pending")  # pending | processing | indexed | failed
    error_message = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    uploader = relationship("User", back_populates="uploaded_documents")
    subject = relationship("Subject", back_populates="documents")
    topic = relationship("Topic", back_populates="documents")
    target_group = relationship("StudentGroup")
    chunks = relationship("DocumentChunkMetadata", back_populates="document", cascade="all, delete-orphan")


class DocumentChunkMetadata(Base):
    __tablename__ = "document_chunks_metadata"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    chroma_id = Column(String(128), unique=True, nullable=False, index=True)
    chunk_index = Column(Integer, nullable=False)
    page_number = Column(Integer, nullable=True)
    section_title = Column(String(255), nullable=True)
    token_count = Column(Integer, nullable=False, default=0)
    content_preview = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    document = relationship("Document", back_populates="chunks")
