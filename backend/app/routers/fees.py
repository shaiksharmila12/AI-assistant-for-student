"""Fee notice, deadline, reminder schedule, and staff overview endpoints."""

from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.auth.dependencies import get_current_user, require_roles
from app.database import get_db
from app.models.document import Document
from app.models.fee import FeeDeadline, FeeNotice, Notification, ReminderSchedule
from app.models.user import StudentGroup, User
from app.schemas.fees import (
    FeeDeadlineCreate,
    FeeDeadlineOut,
    FeeDeadlineUpdate,
    FeeNoticeCreate,
    FeeNoticeOut,
    ReminderScheduleOut,
    ReminderScheduleUpdate,
)
from app.services.notification_service import process_due_fee_reminders

router = APIRouter(prefix="/api/fees", tags=["Fee Deadlines & Reminders"])


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _create_reminder_schedules(db: Session, deadline: FeeDeadline, reminder_days: List[int]) -> None:
    due_utc = _ensure_utc(deadline.due_date)
    unique_days = sorted({d for d in reminder_days if 0 <= d <= 60}, reverse=True)
    for days_before in unique_days:
        scheduled_for = due_utc - timedelta(days=days_before)
        db.add(
            ReminderSchedule(
                fee_deadline_id=deadline.id,
                remind_days_before=days_before,
                scheduled_for=scheduled_for,
                status="scheduled",
            )
        )


def _serialize_deadline(d: FeeDeadline, db: Session) -> FeeDeadlineOut:
    now = datetime.now(timezone.utc)
    due_utc = _ensure_utc(d.due_date)
    days_remaining = (due_utc.date() - now.date()).days

    schedules_out: List[ReminderScheduleOut] = []
    for sched in sorted(d.reminder_schedules, key=lambda s: s.remind_days_before, reverse=True):
        delivered_count = (
            db.query(Notification.id).filter(Notification.reminder_schedule_id == sched.id).count()
        )
        schedules_out.append(
            ReminderScheduleOut(
                id=sched.id,
                fee_deadline_id=sched.fee_deadline_id,
                remind_days_before=sched.remind_days_before,
                scheduled_for=sched.scheduled_for,
                status=sched.status,
                sent_at=sched.sent_at,
                notifications_delivered=delivered_count,
            )
        )

    notice = d.fee_notice
    return FeeDeadlineOut(
        id=d.id,
        fee_notice_id=d.fee_notice_id,
        notice_title=notice.title if notice else "Fee Notice",
        fee_category=notice.fee_category if notice else "",
        description=notice.description if notice else None,
        document_id=notice.document_id if notice else None,
        document_title=notice.document.title if notice and notice.document else None,
        payment_instructions_url=notice.payment_instructions_url if notice else None,
        payment_instructions_text=notice.payment_instructions_text if notice else None,
        student_group_id=d.student_group_id,
        student_group_name=d.student_group.name if d.student_group else "All Students",
        due_date=d.due_date,
        amount_display=d.amount_display,
        academic_term=d.academic_term,
        is_active=d.is_active,
        days_remaining=days_remaining,
        reminder_schedules=schedules_out,
        created_at=d.created_at,
    )


@router.get("/notices", response_model=List[FeeNoticeOut])
def list_fee_notices(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("staff", "faculty")),
):
    """List all official fee notices."""
    notices = (
        db.query(FeeNotice)
        .options(joinedload(FeeNotice.document))
        .order_by(FeeNotice.created_at.desc())
        .all()
    )
    return [
        FeeNoticeOut(
            id=n.id,
            title=n.title,
            description=n.description,
            fee_category=n.fee_category,
            document_id=n.document_id,
            document_title=n.document.title if n.document else None,
            payment_instructions_url=n.payment_instructions_url,
            payment_instructions_text=n.payment_instructions_text,
            created_at=n.created_at,
        )
        for n in notices
    ]


@router.post("/notices", response_model=FeeNoticeOut, status_code=status.HTTP_201_CREATED)
def create_fee_notice(
    payload: FeeNoticeCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("staff")),
):
    """Create an official fee notice and optionally schedule an initial deadline + reminders."""
    if payload.document_id is not None:
        doc = db.query(Document).filter(Document.id == payload.document_id).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Linked fee notice document not found.")

    if payload.student_group_id is not None:
        grp = db.query(StudentGroup).filter(StudentGroup.id == payload.student_group_id).first()
        if not grp:
            raise HTTPException(status_code=404, detail="Student group not found.")

    notice = FeeNotice(
        title=payload.title.strip(),
        description=payload.description,
        fee_category=payload.fee_category.strip(),
        document_id=payload.document_id,
        payment_instructions_url=payload.payment_instructions_url,
        payment_instructions_text=payload.payment_instructions_text,
        created_by=current_user.id,
    )
    db.add(notice)
    db.flush()

    if payload.due_date is not None:
        deadline = FeeDeadline(
            fee_notice_id=notice.id,
            student_group_id=payload.student_group_id,
            due_date=_ensure_utc(payload.due_date),
            amount_display=payload.amount_display,
            academic_term=payload.academic_term,
            is_active=True,
        )
        db.add(deadline)
        db.flush()
        _create_reminder_schedules(db, deadline, payload.reminder_days)

    db.commit()
    process_due_fee_reminders(db)

    notice = (
        db.query(FeeNotice)
        .options(joinedload(FeeNotice.document))
        .filter(FeeNotice.id == notice.id)
        .first()
    )
    return FeeNoticeOut(
        id=notice.id,
        title=notice.title,
        description=notice.description,
        fee_category=notice.fee_category,
        document_id=notice.document_id,
        document_title=notice.document.title if notice.document else None,
        payment_instructions_url=notice.payment_instructions_url,
        payment_instructions_text=notice.payment_instructions_text,
        created_at=notice.created_at,
    )


@router.get("/deadlines", response_model=List[FeeDeadlineOut])
def list_fee_deadlines(
    include_inactive: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List fee deadlines. Students only see active deadlines matching their group or All Students."""
    query = db.query(FeeDeadline).options(
        joinedload(FeeDeadline.fee_notice).joinedload(FeeNotice.document),
        joinedload(FeeDeadline.student_group),
        joinedload(FeeDeadline.reminder_schedules),
    )

    if current_user.role == "student":
        grp_id = current_user.student_profile.student_group_id if current_user.student_profile else None
        query = query.filter(FeeDeadline.is_active == True)  # noqa: E712
        if grp_id:
            query = query.filter(
                or_(FeeDeadline.student_group_id == None, FeeDeadline.student_group_id == grp_id)  # noqa: E711
            )
        else:
            query = query.filter(FeeDeadline.student_group_id == None)  # noqa: E711
    elif not include_inactive:
        query = query.filter(FeeDeadline.is_active == True)  # noqa: E712

    deadlines = query.order_by(FeeDeadline.due_date.asc()).all()
    return [_serialize_deadline(d, db) for d in deadlines]


@router.post("/deadlines", response_model=FeeDeadlineOut, status_code=status.HTTP_201_CREATED)
def create_fee_deadline(
    payload: FeeDeadlineCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("staff")),
):
    """Create a fee deadline with configurable reminder schedules (staff only)."""
    notice = db.query(FeeNotice).filter(FeeNotice.id == payload.fee_notice_id).first()
    if not notice:
        raise HTTPException(status_code=404, detail="Fee notice not found.")
    if payload.student_group_id is not None:
        if not db.query(StudentGroup).filter(StudentGroup.id == payload.student_group_id).first():
            raise HTTPException(status_code=404, detail="Student group not found.")

    deadline = FeeDeadline(
        fee_notice_id=payload.fee_notice_id,
        student_group_id=payload.student_group_id,
        due_date=_ensure_utc(payload.due_date),
        amount_display=payload.amount_display,
        academic_term=payload.academic_term,
        is_active=True,
    )
    db.add(deadline)
    db.flush()
    _create_reminder_schedules(db, deadline, payload.reminder_days)
    db.commit()

    process_due_fee_reminders(db)

    deadline = (
        db.query(FeeDeadline)
        .options(
            joinedload(FeeDeadline.fee_notice).joinedload(FeeNotice.document),
            joinedload(FeeDeadline.student_group),
            joinedload(FeeDeadline.reminder_schedules),
        )
        .filter(FeeDeadline.id == deadline.id)
        .first()
    )
    return _serialize_deadline(deadline, db)


@router.put("/deadlines/{deadline_id}", response_model=FeeDeadlineOut)
def update_fee_deadline(
    deadline_id: int,
    payload: FeeDeadlineUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("staff")),
):
    """Update a fee deadline (staff only)."""
    deadline = db.query(FeeDeadline).filter(FeeDeadline.id == deadline_id).first()
    if not deadline:
        raise HTTPException(status_code=404, detail="Fee deadline not found.")

    updates = payload.model_dump(exclude_unset=True)
    due_changed = "due_date" in updates and updates["due_date"] is not None
    for k, v in updates.items():
        if k == "due_date" and v is not None:
            v = _ensure_utc(v)
        setattr(deadline, k, v)

    if due_changed:
        # Update pending reminder schedule timestamps
        pending_schedules = (
            db.query(ReminderSchedule)
            .filter(ReminderSchedule.fee_deadline_id == deadline.id, ReminderSchedule.status == "scheduled")
            .all()
        )
        for sched in pending_schedules:
            sched.scheduled_for = _ensure_utc(deadline.due_date) - timedelta(days=sched.remind_days_before)

    db.commit()
    process_due_fee_reminders(db)

    deadline = (
        db.query(FeeDeadline)
        .options(
            joinedload(FeeDeadline.fee_notice).joinedload(FeeNotice.document),
            joinedload(FeeDeadline.student_group),
            joinedload(FeeDeadline.reminder_schedules),
        )
        .filter(FeeDeadline.id == deadline.id)
        .first()
    )
    return _serialize_deadline(deadline, db)


@router.delete("/deadlines/{deadline_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_fee_deadline(
    deadline_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("staff")),
):
    """Delete a fee deadline and its reminder schedules."""
    deadline = db.query(FeeDeadline).filter(FeeDeadline.id == deadline_id).first()
    if not deadline:
        raise HTTPException(status_code=404, detail="Fee deadline not found.")
    db.delete(deadline)
    db.commit()


@router.put("/reminders/{reminder_id}", response_model=ReminderScheduleOut)
def update_reminder_schedule(
    reminder_id: int,
    payload: ReminderScheduleUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("staff")),
):
    """Edit or cancel a scheduled fee reminder (staff only)."""
    sched = (
        db.query(ReminderSchedule)
        .options(joinedload(ReminderSchedule.fee_deadline))
        .filter(ReminderSchedule.id == reminder_id)
        .first()
    )
    if not sched:
        raise HTTPException(status_code=404, detail="Reminder schedule not found.")
    if sched.status == "sent" and payload.status != "cancelled":
        raise HTTPException(status_code=400, detail="Already sent reminders cannot be rescheduled.")

    if payload.remind_days_before is not None:
        sched.remind_days_before = payload.remind_days_before
        if payload.scheduled_for is None and sched.fee_deadline:
            sched.scheduled_for = _ensure_utc(sched.fee_deadline.due_date) - timedelta(
                days=payload.remind_days_before
            )
    if payload.scheduled_for is not None:
        sched.scheduled_for = _ensure_utc(payload.scheduled_for)
    if payload.status is not None:
        sched.status = payload.status

    db.commit()
    db.refresh(sched)
    delivered = db.query(Notification.id).filter(Notification.reminder_schedule_id == sched.id).count()
    return ReminderScheduleOut(
        id=sched.id,
        fee_deadline_id=sched.fee_deadline_id,
        remind_days_before=sched.remind_days_before,
        scheduled_for=sched.scheduled_for,
        status=sched.status,
        sent_at=sched.sent_at,
        notifications_delivered=delivered,
    )


@router.post("/reminders/dispatch")
def dispatch_due_reminders_now(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("staff")),
):
    """Manually trigger immediate evaluation and delivery of due fee reminders."""
    count = process_due_fee_reminders(db)
    return {"notifications_created": count}


@router.get("/staff/overview")
def get_staff_overview(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("staff")),
):
    """Return Staff Dashboard KPIs, reminder status counts, and recent administrative activity."""
    now = datetime.now(timezone.utc)
    total_circulars = db.query(Document).filter(Document.domain_category == "administrative").count()
    active_reminders = db.query(ReminderSchedule).filter(ReminderSchedule.status == "scheduled").count()
    sent_reminders = db.query(ReminderSchedule).filter(ReminderSchedule.status == "sent").count()
    cancelled_reminders = db.query(ReminderSchedule).filter(ReminderSchedule.status == "cancelled").count()

    upcoming_deadlines_rows = (
        db.query(FeeDeadline)
        .options(joinedload(FeeDeadline.fee_notice), joinedload(FeeDeadline.student_group))
        .filter(FeeDeadline.is_active == True, FeeDeadline.due_date >= now)  # noqa: E712
        .order_by(FeeDeadline.due_date.asc())
        .limit(5)
        .all()
    )

    total_notifications_sent = (
        db.query(Notification).filter(Notification.notification_type == "fee_reminder").count()
    )
    read_notifications = (
        db.query(Notification)
        .filter(Notification.notification_type == "fee_reminder", Notification.is_read == True)  # noqa: E712
        .count()
    )

    recent_docs = (
        db.query(Document)
        .filter(Document.domain_category == "administrative")
        .order_by(Document.created_at.desc())
        .limit(5)
        .all()
    )

    return {
        "total_uploaded_circulars": total_circulars,
        "active_fee_reminders": active_reminders,
        "sent_reminder_schedules": sent_reminders,
        "cancelled_reminder_schedules": cancelled_reminders,
        "upcoming_deadlines_count": db.query(FeeDeadline)
        .filter(FeeDeadline.is_active == True, FeeDeadline.due_date >= now)  # noqa: E712
        .count(),
        "upcoming_deadlines": [
            {
                "id": d.id,
                "title": d.fee_notice.title if d.fee_notice else "Fee",
                "fee_category": d.fee_notice.fee_category if d.fee_notice else "",
                "due_date": d.due_date,
                "student_group_name": d.student_group.name if d.student_group else "All Students",
            }
            for d in upcoming_deadlines_rows
        ],
        "notification_stats": {
            "total_sent": total_notifications_sent,
            "read_count": read_notifications,
            "unread_count": total_notifications_sent - read_notifications,
        },
        "recent_administrative_activities": [
            {
                "id": doc.id,
                "title": doc.title,
                "doc_type": doc.doc_type,
                "processing_status": doc.processing_status,
                "created_at": doc.created_at,
            }
            for doc in recent_docs
        ],
    }
