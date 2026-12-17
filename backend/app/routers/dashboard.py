"""Consolidated student dashboard overview endpoint."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.auth.dependencies import require_roles
from app.database import get_db
from app.models.document import Document
from app.models.fee import FeeDeadline, FeeNotice, Notification
from app.models.test import Test, TestSubmission
from app.models.user import User
from app.services.notification_service import run_notification_cycle

router = APIRouter(prefix="/api/dashboard", tags=["Dashboards"])


@router.get("/student")
def get_student_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
):
    """Return aggregated overview data for the student dashboard."""
    run_notification_cycle(db)
    now = datetime.now(timezone.utc)
    grp_id = current_user.student_profile.student_group_id if current_user.student_profile else None

    # Study materials & authorized circulars
    doc_query = db.query(Document).filter(Document.processing_status == "indexed")
    if grp_id:
        doc_query = doc_query.filter(
            or_(
                Document.access_scope == "all_students",
                (Document.access_scope == "group_specific") & (Document.target_group_id == grp_id),
            )
        )
    else:
        doc_query = doc_query.filter(Document.access_scope == "all_students")

    study_materials_count = doc_query.count()
    recent_materials = doc_query.order_by(Document.created_at.desc()).limit(5).all()

    # Upcoming & active tests
    test_query = (
        db.query(Test)
        .options(joinedload(Test.subject))
        .filter(Test.is_published == True)  # noqa: E712
    )
    if grp_id:
        test_query = test_query.filter(or_(Test.target_group_id == None, Test.target_group_id == grp_id))  # noqa: E711
    else:
        test_query = test_query.filter(Test.target_group_id == None)  # noqa: E711

    upcoming_tests = []
    for t in test_query.order_by(Test.start_time.asc()).all():
        end = t.end_time.replace(tzinfo=timezone.utc) if t.end_time and t.end_time.tzinfo is None else t.end_time
        if end and end < now:
            continue
        upcoming_tests.append(
            {
                "id": t.id,
                "title": t.title,
                "subject_name": f"{t.subject.code} - {t.subject.name}" if t.subject else "",
                "start_time": t.start_time,
                "duration_minutes": t.duration_minutes,
                "total_marks": t.total_marks,
            }
        )

    # Recent test results
    recent_subs = (
        db.query(TestSubmission)
        .options(joinedload(TestSubmission.test).joinedload(Test.subject))
        .filter(TestSubmission.student_id == current_user.id, TestSubmission.status == "submitted")
        .order_by(TestSubmission.submitted_at.desc())
        .limit(5)
        .all()
    )

    # Upcoming fee deadlines
    fee_query = (
        db.query(FeeDeadline)
        .options(joinedload(FeeDeadline.fee_notice))
        .filter(FeeDeadline.is_active == True, FeeDeadline.due_date >= now)  # noqa: E712
    )
    if grp_id:
        fee_query = fee_query.filter(
            or_(FeeDeadline.student_group_id == None, FeeDeadline.student_group_id == grp_id)  # noqa: E711
        )
    else:
        fee_query = fee_query.filter(FeeDeadline.student_group_id == None)  # noqa: E711
    upcoming_fees = fee_query.order_by(FeeDeadline.due_date.asc()).limit(5).all()

    # Recent notifications
    recent_notifications = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(5)
        .all()
    )
    unread_count = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id, Notification.is_read == False)  # noqa: E712
        .count()
    )

    return {
        "study_materials_count": study_materials_count,
        "recent_materials": [
            {
                "id": d.id,
                "title": d.title,
                "doc_type": d.doc_type,
                "domain_category": d.domain_category,
                "created_at": d.created_at,
            }
            for d in recent_materials
        ],
        "upcoming_tests": upcoming_tests[:5],
        "recent_results": [
            {
                "submission_id": s.id,
                "test_id": s.test_id,
                "test_title": s.test.title if s.test else "Test",
                "score": s.score,
                "total_marks": s.total_marks,
                "percentage": s.percentage,
                "submitted_at": s.submitted_at,
            }
            for s in recent_subs
        ],
        "upcoming_fee_deadlines": [
            {
                "id": f.id,
                "title": f.fee_notice.title if f.fee_notice else "Fee",
                "fee_category": f.fee_notice.fee_category if f.fee_notice else "",
                "due_date": f.due_date,
                "amount_display": f.amount_display,
            }
            for f in upcoming_fees
        ],
        "unread_notifications_count": unread_count,
        "recent_notifications": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "notification_type": n.notification_type,
                "is_read": n.is_read,
                "created_at": n.created_at,
            }
            for n in recent_notifications
        ],
    }
