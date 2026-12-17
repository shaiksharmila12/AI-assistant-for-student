"""Pydantic schemas for subjects, topics, documents, and RAG Q&A."""

from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class TopicCreate(BaseModel):
    subject_id: int
    name: str = Field(..., min_length=2, max_length=200)
    unit_number: Optional[int] = Field(default=None, ge=1, le=20)
    description: Optional[str] = None


class TopicOut(BaseModel):
    id: int
    subject_id: int
    name: str
    unit_number: Optional[int] = None
    description: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class SubjectCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=32)
    name: str = Field(..., min_length=2, max_length=180)
    department: Optional[str] = None
    semester: Optional[int] = Field(default=None, ge=1, le=12)


class SubjectOut(BaseModel):
    id: int
    code: str
    name: str
    department: Optional[str] = None
    semester: Optional[int] = None
    created_at: datetime
    topics: List[TopicOut] = []

    class Config:
        from_attributes = True


class DocumentOut(BaseModel):
    id: int
    title: str
    filename: str
    file_size: int
    doc_type: str
    domain_category: str
    access_scope: str
    target_group_id: Optional[int] = None
    target_group_name: Optional[str] = None
    subject_id: Optional[int] = None
    subject_name: Optional[str] = None
    topic_id: Optional[int] = None
    topic_name: Optional[str] = None
    uploaded_by: Optional[int] = None
    uploader_name: Optional[str] = None
    page_count: int
    chunk_count: int
    processing_status: str
    error_message: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=2000)
    domain_filter: Optional[Literal["all", "academic", "administrative"]] = "all"
    subject_id: Optional[int] = None
    history: List[ChatTurn] = []


class SourceReference(BaseModel):
    document_id: int
    document_title: str
    filename: str
    doc_type: str
    domain_category: str
    page_number: Optional[int] = None
    section_title: Optional[str] = None
    snippet: str
    relevance_score: float


class ChatResponse(BaseModel):
    answer: str
    sources: List[SourceReference] = []
    grounded: bool
