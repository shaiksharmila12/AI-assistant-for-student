"""Fee notices, deadlines, reminder schedules, and notifications ORM models."""

from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def utc_now():
    return datetime.now(timezone.utc)


class FeeNotice(Base):
    __tablename__ = "fee_notices"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    fee_category = Column(String(120), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    payment_instructions_url = Column(String(512), nullable=True)
    payment_instructions_text = Column(Text, nullable=True)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    document = relationship("Document")
    deadlines = relationship("FeeDeadline", back_populates="fee_notice", cascade="all, delete-orphan")


class FeeDeadline(Base):
    __tablename__ = "fee_deadlines"

    id = Column(Integer, primary_key=True, index=True)
    fee_notice_id = Column(Integer, ForeignKey("fee_notices.id", ondelete="CASCADE"), nullable=False, index=True)
    student_group_id = Column(Integer, ForeignKey("student_groups.id", ondelete="SET NULL"), nullable=True, index=True)
    due_date = Column(DateTime(timezone=True), nullable=False, index=True)
    amount_display = Column(String(100), nullable=True)  # Informational display only; no payment processing
    academic_term = Column(String(80), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    fee_notice = relationship("FeeNotice", back_populates="deadlines")
    student_group = relationship("StudentGroup", back_populates="fee_deadlines")
    reminder_schedules = relationship(
        "ReminderSchedule", back_populates="fee_deadline", cascade="all, delete-orphan"
    )


class ReminderSchedule(Base):
    __tablename__ = "reminder_schedules"

    id = Column(Integer, primary_key=True, index=True)
    fee_deadline_id = Column(Integer, ForeignKey("fee_deadlines.id", ondelete="CASCADE"), nullable=False, index=True)
    remind_days_before = Column(Integer, nullable=False)  # 7, 3, 1, 0
    scheduled_for = Column(DateTime(timezone=True), nullable=False, index=True)
    status = Column(String(32), nullable=False, default="scheduled", index=True)  # scheduled | sent | cancelled
    sent_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    fee_deadline = relationship("FeeDeadline", back_populates="reminder_schedules")
    notifications = relationship("Notification", back_populates="reminder_schedule")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    notification_type = Column(String(50), nullable=False, index=True)  # fee_reminder | test_reminder | system
    reference_type = Column(String(50), nullable=True)  # fee_deadline | test | document
    reference_id = Column(Integer, nullable=True)
    reminder_schedule_id = Column(Integer, ForeignKey("reminder_schedules.id", ondelete="SET NULL"), nullable=True)
    dedup_key = Column(String(255), unique=True, nullable=True, index=True)
    is_read = Column(Boolean, default=False, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    read_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="notifications")
    reminder_schedule = relationship("ReminderSchedule", back_populates="notifications")
