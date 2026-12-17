"""In-app notification and reminder scheduling service with deduplication."""

from datetime import datetime, timedelta, timezone
from typing import List

from sqlalchemy.orm import Session, joinedload

from app.models.fee import FeeDeadline, Notification, ReminderSchedule
from app.models.test import Test, TestSubmission
from app.models.user import StudentProfile, User


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _get_target_students(db: Session, student_group_id: int | None) -> List[User]:
    query = (
        db.query(User)
        .options(joinedload(User.student_profile))
        .filter(User.role == "student", User.is_active == True)  # noqa: E712
    )
    if student_group_id is not None:
        query = query.join(StudentProfile).filter(
            StudentProfile.student_group_id == student_group_id
        )
    return query.all()


def process_due_fee_reminders(db: Session) -> int:
    """
    Find all due ReminderSchedule items (`scheduled_for <= now` and `status == 'scheduled'`)
    and create deduplicated in-app Notification rows for target students.
    Returns count of new notifications created.
    """
    now = datetime.now(timezone.utc)
    due_schedules = (
        db.query(ReminderSchedule)
        .options(
            joinedload(ReminderSchedule.fee_deadline).joinedload(FeeDeadline.fee_notice),
        )
        .filter(ReminderSchedule.status == "scheduled", ReminderSchedule.scheduled_for <= now)
        .all()
    )

    created_count = 0
    for sched in due_schedules:
        deadline = sched.fee_deadline
        if not deadline or not deadline.is_active:
            sched.status = "cancelled"
            continue

        notice = deadline.fee_notice
        due_utc = _ensure_utc(deadline.due_date)
        due_str = due_utc.strftime("%b %d, %Y")

        if sched.remind_days_before == 0:
            timing_label = "Due Today"
        elif sched.remind_days_before == 1:
            timing_label = "Due Tomorrow"
        else:
            timing_label = f"Due in {sched.remind_days_before} days"

        title = f"Fee Reminder ({timing_label}): {notice.fee_category}"
        amount_note = f" Amount/Details: {deadline.amount_display}." if deadline.amount_display else ""
        message = (
            f"{notice.title} — {notice.fee_category} payment deadline is {due_str}.{amount_note} "
            "Check Official Fee Deadlines for payment instructions."
        )

        students = _get_target_students(db, deadline.student_group_id)
        for student in students:
            dedup_key = f"fee_sched:{sched.id}:user:{student.id}"
            exists = db.query(Notification.id).filter(Notification.dedup_key == dedup_key).first()
            if exists:
                continue

            db.add(
                Notification(
                    user_id=student.id,
                    title=title,
                    message=message,
                    notification_type="fee_reminder",
                    reference_type="fee_deadline",
                    reference_id=deadline.id,
                    reminder_schedule_id=sched.id,
                    dedup_key=dedup_key,
                    is_read=False,
                )
            )
            created_count += 1

        sched.status = "sent"
        sched.sent_at = now

    if due_schedules or created_count > 0:
        db.commit()
    return created_count


def generate_upcoming_test_reminders(db: Session) -> int:
    """
    Create in-app reminders for published tests starting within the next 24 hours
    (or currently active and not yet submitted), deduplicated per test & student.
    """
    now = datetime.now(timezone.utc)
    horizon = now + timedelta(hours=24)

    tests = (
        db.query(Test)
        .options(joinedload(Test.subject))
        .filter(Test.is_published == True)  # noqa: E712
        .all()
    )

    created_count = 0
    for test in tests:
        start_utc = _ensure_utc(test.start_time)
        if not (now - timedelta(hours=1) <= start_utc <= horizon):
            continue

        students = _get_target_students(db, test.target_group_id)
        subj_label = f"{test.subject.code} - {test.subject.name}" if test.subject else "Subject"
        start_str = start_utc.strftime("%b %d, %Y %H:%M UTC")

        for student in students:
            already_submitted = (
                db.query(TestSubmission.id)
                .filter(
                    TestSubmission.test_id == test.id,
                    TestSubmission.student_id == student.id,
                    TestSubmission.status == "submitted",
                )
                .first()
            )
            if already_submitted:
                continue

            dedup_key = f"test_rem:{test.id}:user:{student.id}"
            exists = db.query(Notification.id).filter(Notification.dedup_key == dedup_key).first()
            if exists:
                continue

            db.add(
                Notification(
                    user_id=student.id,
                    title=f"Upcoming Test: {test.title}",
                    message=f"Scheduled test for {subj_label} starts at {start_str} (Duration: {test.duration_minutes} mins).",
                    notification_type="test_reminder",
                    reference_type="test",
                    reference_id=test.id,
                    dedup_key=dedup_key,
                    is_read=False,
                )
            )
            created_count += 1

    if created_count > 0:
        db.commit()
    return created_count


def run_notification_cycle(db: Session) -> dict:
    """Run both fee reminder dispatch and upcoming test reminder generation."""
    fee_sent = process_due_fee_reminders(db)
    test_sent = generate_upcoming_test_reminders(db)
    return {"fee_notifications_created": fee_sent, "test_notifications_created": test_sent}
