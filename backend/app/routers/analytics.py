"""Faculty test performance analytics and dashboard overview endpoints."""

from collections import defaultdict
from datetime import datetime, timezone
from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.auth.dependencies import require_roles
from app.database import get_db
from app.models.document import Document, Topic
from app.models.test import Question, StudentAnswer, Test, TestSubmission
from app.models.user import StudentProfile, User

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("/faculty/overview")
def get_faculty_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("faculty")),
):
    """Return Faculty Dashboard metrics, test performance series, and most difficult topics."""
    now = datetime.now(timezone.utc)

    total_academic_docs = (
        db.query(Document).filter(Document.domain_category == "academic").count()
    )
    tests = (
        db.query(Test)
        .options(joinedload(Test.subject), joinedload(Test.topic), joinedload(Test.submissions))
        .order_by(Test.start_time.desc())
        .all()
    )

    total_tests = len(tests)
    upcoming_tests = []
    test_performance_chart = []

    total_students = db.query(User).filter(User.role == "student", User.is_active == True).count()  # noqa: E712
    distinct_participants = set()

    for t in tests:
        start = t.start_time.replace(tzinfo=timezone.utc) if t.start_time.tzinfo is None else t.start_time
        if t.is_published and start > now:
            upcoming_tests.append(
                {
                    "id": t.id,
                    "title": t.title,
                    "subject": f"{t.subject.code} - {t.subject.name}" if t.subject else "",
                    "start_time": t.start_time,
                    "duration_minutes": t.duration_minutes,
                }
            )

        submitted = [s for s in t.submissions if s.status == "submitted"]
        for s in submitted:
            distinct_participants.add(s.student_id)

        if submitted:
            avg_pct = round(sum(s.percentage for s in submitted) / len(submitted), 1)
            test_performance_chart.append(
                {
                    "test_id": t.id,
                    "test_title": t.title[:24] + ("..." if len(t.title) > 24 else ""),
                    "average_percentage": avg_pct,
                    "submissions": len(submitted),
                }
            )

    # Compute topic-wise difficulty across all student answers
    answers = (
        db.query(StudentAnswer)
        .options(joinedload(StudentAnswer.question).joinedload(Question.topic))
        .all()
    )
    topic_stats: Dict[int, Dict] = {}
    for ans in answers:
        q = ans.question
        if not q or not q.topic_id:
            continue
        if q.topic_id not in topic_stats:
            topic_stats[q.topic_id] = {
                "topic_id": q.topic_id,
                "topic_name": q.topic.name if q.topic else f"Topic {q.topic_id}",
                "total_attempts": 0,
                "correct_attempts": 0,
            }
        topic_stats[q.topic_id]["total_attempts"] += 1
        if ans.is_correct:
            topic_stats[q.topic_id]["correct_attempts"] += 1

    difficult_topics = []
    for stat in topic_stats.values():
        acc = round((stat["correct_attempts"] / stat["total_attempts"]) * 100.0, 1) if stat["total_attempts"] else 0.0
        difficult_topics.append(
            {
                "topic_id": stat["topic_id"],
                "topic_name": stat["topic_name"],
                "total_attempts": stat["total_attempts"],
                "accuracy_percentage": acc,
                "error_rate_percentage": round(100.0 - acc, 1),
            }
        )
    difficult_topics.sort(key=lambda x: x["accuracy_percentage"])

    return {
        "total_uploaded_documents": total_academic_docs,
        "total_tests_created": total_tests,
        "upcoming_scheduled_tests": upcoming_tests[:5],
        "upcoming_tests_count": len(upcoming_tests),
        "total_students": total_students,
        "participating_students": len(distinct_participants),
        "participation_rate": round((len(distinct_participants) / total_students) * 100.0, 1)
        if total_students
        else 0.0,
        "test_performance_chart": test_performance_chart[:8],
        "difficult_topics": difficult_topics[:6],
    }


@router.get("/tests/{test_id}")
def get_test_analytics(
    test_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("faculty")),
):
    """Comprehensive per-test analytics including participation, score stats, and question/option breakdown."""
    test = (
        db.query(Test)
        .options(
            joinedload(Test.subject),
            joinedload(Test.topic),
            joinedload(Test.questions).joinedload(Question.options),
            joinedload(Test.questions).joinedload(Question.topic),
        )
        .filter(Test.id == test_id)
        .first()
    )
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")

    # Resolve enrolled students
    student_query = (
        db.query(User)
        .options(joinedload(User.student_profile))
        .filter(User.role == "student", User.is_active == True)  # noqa: E712
    )
    if test.target_group_id is not None:
        student_query = student_query.join(StudentProfile).filter(
            StudentProfile.student_group_id == test.target_group_id
        )
    enrolled_students = student_query.all()
    enrolled_ids = {s.id for s in enrolled_students}

    submissions = (
        db.query(TestSubmission)
        .options(joinedload(TestSubmission.answers))
        .filter(TestSubmission.test_id == test_id, TestSubmission.status == "submitted")
        .order_by(TestSubmission.submitted_at.desc())
        .all()
    )

    # Latest submission per student for score summary
    latest_by_student: Dict[int, TestSubmission] = {}
    for sub in submissions:
        if sub.student_id not in latest_by_student:
            latest_by_student[sub.student_id] = sub

    submitted_student_ids = set(latest_by_student.keys())
    not_submitted_students = [
        {
            "id": s.id,
            "full_name": s.full_name,
            "email": s.email,
            "roll_number": s.student_profile.roll_number if s.student_profile else None,
        }
        for s in enrolled_students
        if s.id not in submitted_student_ids
    ]

    scores = [s.score for s in latest_by_student.values()]
    percentages = [s.percentage for s in latest_by_student.values()]

    avg_score = round(sum(scores) / len(scores), 2) if scores else 0.0
    avg_pct = round(sum(percentages) / len(percentages), 1) if percentages else 0.0
    highest_score = max(scores) if scores else 0.0
    lowest_score = min(scores) if scores else 0.0

    # Score distribution buckets
    buckets = {"0-39%": 0, "40-59%": 0, "60-79%": 0, "80-100%": 0}
    for pct in percentages:
        if pct < 40:
            buckets["0-39%"] += 1
        elif pct < 60:
            buckets["40-59%"] += 1
        elif pct < 80:
            buckets["60-79%"] += 1
        else:
            buckets["80-100%"] += 1
    score_distribution = [{"range": k, "students": v} for k, v in buckets.items()]

    # Question-level & option-level breakdown across latest submissions
    option_counts: Dict[int, Dict[int, int]] = defaultdict(lambda: defaultdict(int))
    q_correct_counts: Dict[int, int] = defaultdict(int)
    q_attempt_counts: Dict[int, int] = defaultdict(int)

    for sub in latest_by_student.values():
        for ans in sub.answers:
            q_attempt_counts[ans.question_id] += 1
            if ans.is_correct:
                q_correct_counts[ans.question_id] += 1
            if ans.selected_option_id is not None:
                option_counts[ans.question_id][ans.selected_option_id] += 1

    question_analytics = []
    topic_agg: Dict[str, Dict] = {}

    for q in test.questions:
        attempts = q_attempt_counts[q.id]
        correct = q_correct_counts[q.id]
        incorrect = max(0, attempts - correct)
        accuracy = round((correct / attempts) * 100.0, 1) if attempts > 0 else 0.0

        options_breakdown = []
        most_common_wrong = None
        max_wrong_count = 0

        for opt in q.options:
            count = option_counts[q.id][opt.id]
            options_breakdown.append(
                {
                    "option_id": opt.id,
                    "option_label": opt.option_label,
                    "option_text": opt.option_text,
                    "is_correct": opt.is_correct,
                    "selected_count": count,
                }
            )
            if not opt.is_correct and count > max_wrong_count:
                max_wrong_count = count
                most_common_wrong = {
                    "option_label": opt.option_label,
                    "option_text": opt.option_text,
                    "count": count,
                }

        topic_name = q.topic.name if q.topic else (test.topic.name if test.topic else "General")
        if topic_name not in topic_agg:
            topic_agg[topic_name] = {"topic_name": topic_name, "attempts": 0, "correct": 0}
        topic_agg[topic_name]["attempts"] += attempts
        topic_agg[topic_name]["correct"] += correct

        question_analytics.append(
            {
                "question_id": q.id,
                "order_index": q.order_index,
                "question_text": q.question_text,
                "topic_name": topic_name,
                "marks": q.marks,
                "attempts": attempts,
                "correct_count": correct,
                "incorrect_count": incorrect,
                "accuracy_percentage": accuracy,
                "most_selected_incorrect_option": most_common_wrong,
                "options_breakdown": options_breakdown,
            }
        )

    # Sort copy by incorrect_count descending to highlight hardest questions
    most_missed_questions = sorted(
        question_analytics, key=lambda x: (x["incorrect_count"], -x["accuracy_percentage"]), reverse=True
    )

    topic_performance = [
        {
            "topic_name": t["topic_name"],
            "attempts": t["attempts"],
            "correct": t["correct"],
            "accuracy_percentage": round((t["correct"] / t["attempts"]) * 100.0, 1) if t["attempts"] else 0.0,
        }
        for t in topic_agg.values()
    ]

    return {
        "test_id": test.id,
        "test_title": test.title,
        "subject_name": f"{test.subject.code} - {test.subject.name}" if test.subject else "",
        "total_marks": test.total_marks,
        "total_enrolled_students": len(enrolled_ids),
        "submitted_count": len(submitted_student_ids),
        "not_submitted_count": len(not_submitted_students),
        "not_submitted_students": not_submitted_students,
        "average_score": avg_score,
        "average_percentage": avg_pct,
        "highest_score": highest_score,
        "lowest_score": lowest_score,
        "score_distribution": score_distribution,
        "question_analytics": question_analytics,
        "most_missed_questions": most_missed_questions[:5],
        "topic_performance": topic_performance,
    }
