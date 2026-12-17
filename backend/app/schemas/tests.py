"""Pydantic schemas for MCQ tests, questions, submissions, and analytics."""

from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field, model_validator


class OptionCreate(BaseModel):
    option_label: Literal["A", "B", "C", "D"]
    option_text: str = Field(..., min_length=1, max_length=1000)
    is_correct: bool = False


class QuestionCreate(BaseModel):
    question_text: str = Field(..., min_length=3, max_length=3000)
    marks: float = Field(default=1.0, gt=0)
    topic_id: Optional[int] = None
    explanation: Optional[str] = None
    options: List[OptionCreate] = Field(..., min_length=4, max_length=4)

    @model_validator(mode="after")
    def validate_options(self):
        labels = {opt.option_label for opt in self.options}
        if labels != {"A", "B", "C", "D"}:
            raise ValueError("Each question must provide exactly options A, B, C, and D.")
        correct_count = sum(1 for opt in self.options if opt.is_correct)
        if correct_count != 1:
            raise ValueError("Each question must have exactly one correct answer option.")
        return self


class TestCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    description: Optional[str] = None
    subject_id: int
    topic_id: Optional[int] = None
    target_group_id: Optional[int] = None
    start_time: datetime
    end_time: Optional[datetime] = None
    duration_minutes: int = Field(default=30, ge=1, le=300)
    is_published: bool = False
    allow_retakes: bool = False
    show_answers_after: Literal["immediate", "after_end_time", "manual"] = "immediate"
    questions: List[QuestionCreate] = []


class TestUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=255)
    description: Optional[str] = None
    subject_id: Optional[int] = None
    topic_id: Optional[int] = None
    target_group_id: Optional[int] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    duration_minutes: Optional[int] = Field(default=None, ge=1, le=300)
    is_published: Optional[bool] = None
    allow_retakes: Optional[bool] = None
    show_answers_after: Optional[Literal["immediate", "after_end_time", "manual"]] = None


class OptionStudentOut(BaseModel):
    id: int
    option_label: str
    option_text: str

    class Config:
        from_attributes = True


class OptionReviewOut(OptionStudentOut):
    is_correct: bool


class QuestionStudentOut(BaseModel):
    id: int
    question_text: str
    marks: float
    order_index: int
    options: List[OptionStudentOut]

    class Config:
        from_attributes = True


class QuestionFacultyOut(BaseModel):
    id: int
    question_text: str
    marks: float
    order_index: int
    topic_id: Optional[int] = None
    explanation: Optional[str] = None
    options: List[OptionReviewOut]

    class Config:
        from_attributes = True


class TestSummaryOut(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    subject_id: int
    subject_name: str
    topic_id: Optional[int] = None
    topic_name: Optional[str] = None
    target_group_id: Optional[int] = None
    target_group_name: Optional[str] = None
    start_time: datetime
    end_time: Optional[datetime] = None
    duration_minutes: int
    total_marks: float
    question_count: int
    is_published: bool
    allow_retakes: bool
    show_answers_after: str
    answers_released: bool
    availability_status: str  # upcoming | active | ended | draft
    my_submission_status: Optional[str] = None
    my_score: Optional[float] = None
    my_percentage: Optional[float] = None
    can_take: bool = False
    created_at: datetime


class TestStartResponse(BaseModel):
    submission_id: int
    test_id: int
    title: str
    description: Optional[str] = None
    duration_minutes: int
    started_at: datetime
    total_marks: float
    questions: List[QuestionStudentOut]


class SubmitAnswerItem(BaseModel):
    question_id: int
    selected_option_id: Optional[int] = None


class SubmitTestRequest(BaseModel):
    submission_id: int
    answers: List[SubmitAnswerItem]


class AnswerReviewOut(BaseModel):
    question_id: int
    question_text: str
    marks: float
    marks_awarded: float
    selected_option_id: Optional[int] = None
    is_correct: Optional[bool] = None
    explanation: Optional[str] = None
    options: List[OptionReviewOut] = []


class SubmissionResultOut(BaseModel):
    submission_id: int
    test_id: int
    test_title: str
    status: str
    started_at: datetime
    submitted_at: Optional[datetime] = None
    score: float
    total_marks: float
    percentage: float
    attempt_number: int
    answers_visible: bool
    answers: List[AnswerReviewOut] = []


class StudentSubmissionSummaryOut(BaseModel):
    submission_id: int
    student_id: int
    student_name: str
    student_email: str
    roll_number: Optional[str] = None
    score: float
    total_marks: float
    percentage: float
    attempt_number: int
    submitted_at: Optional[datetime] = None
