"""Pydantic schemas for fee notices, deadlines, reminder schedules, and notifications."""

from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class ReminderScheduleOut(BaseModel):
    id: int
    fee_deadline_id: int
    remind_days_before: int
    scheduled_for: datetime
    status: str
    sent_at: Optional[datetime] = None
    notifications_delivered: int = 0

    class Config:
        from_attributes = True


class ReminderScheduleUpdate(BaseModel):
    remind_days_before: Optional[int] = Field(default=None, ge=0, le=60)
    scheduled_for: Optional[datetime] = None
    status: Optional[Literal["scheduled", "cancelled"]] = None


class FeeNoticeCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    description: Optional[str] = None
    fee_category: str = Field(..., min_length=2, max_length=120)
    document_id: Optional[int] = None
    payment_instructions_url: Optional[str] = None
    payment_instructions_text: Optional[str] = None
    # Optional initial deadline created together with the notice
    due_date: Optional[datetime] = None
    student_group_id: Optional[int] = None
    amount_display: Optional[str] = None
    academic_term: Optional[str] = None
    reminder_days: List[int] = [7, 3, 1, 0]


class FeeNoticeOut(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    fee_category: str
    document_id: Optional[int] = None
    document_title: Optional[str] = None
    payment_instructions_url: Optional[str] = None
    payment_instructions_text: Optional[str] = None
    created_at: datetime


class FeeDeadlineCreate(BaseModel):
    fee_notice_id: int
    student_group_id: Optional[int] = None
    due_date: datetime
    amount_display: Optional[str] = None
    academic_term: Optional[str] = None
    reminder_days: List[int] = [7, 3, 1, 0]


class FeeDeadlineUpdate(BaseModel):
    student_group_id: Optional[int] = None
    due_date: Optional[datetime] = None
    amount_display: Optional[str] = None
    academic_term: Optional[str] = None
    is_active: Optional[bool] = None


class FeeDeadlineOut(BaseModel):
    id: int
    fee_notice_id: int
    notice_title: str
    fee_category: str
    description: Optional[str] = None
    document_id: Optional[int] = None
    document_title: Optional[str] = None
    payment_instructions_url: Optional[str] = None
    payment_instructions_text: Optional[str] = None
    student_group_id: Optional[int] = None
    student_group_name: str
    due_date: datetime
    amount_display: Optional[str] = None
    academic_term: Optional[str] = None
    is_active: bool
    days_remaining: int
    reminder_schedules: List[ReminderScheduleOut] = []
    created_at: datetime


class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    notification_type: str
    reference_type: Optional[str] = None
    reference_id: Optional[int] = None
    is_read: bool
    created_at: datetime
    read_at: Optional[datetime] = None

    class Config:
        from_attributes = True
