"""Online MCQ test management, scheduling, taking, and automatic evaluation endpoints."""

from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.auth.dependencies import get_current_user, require_roles
from app.database import get_db
from app.models.document import Subject, Topic
from app.models.test import AnswerOption, Question, StudentAnswer, Test, TestSubmission
from app.models.user import StudentGroup, User
from app.schemas.tests import (
    AnswerReviewOut,
    OptionReviewOut,
    QuestionCreate,
    QuestionFacultyOut,
    QuestionStudentOut,
    StudentSubmissionSummaryOut,
    SubmissionResultOut,
    SubmitTestRequest,
    TestCreate,
    TestStartResponse,
    TestSummaryOut,
    TestUpdate,
)

router = APIRouter(prefix="/api/tests", tags=["Online Tests"])


def _ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _compute_availability(test: Test, now: datetime) -> str:
    if not test.is_published:
        return "draft"
    start = _ensure_utc(test.start_time)
    end = _ensure_utc(test.end_time)
    if start and now < start:
        return "upcoming"
    if end and now > end:
        return "ended"
    return "active"


def _answers_are_visible(test: Test, now: datetime) -> bool:
    if test.answers_released:
        return True
    if test.show_answers_after == "immediate":
        return True
    if test.show_answers_after == "after_end_time":
        end = _ensure_utc(test.end_time) or (_ensure_utc(test.start_time) + timedelta(minutes=test.duration_minutes))
        return now >= end
    return False


def _serialize_test_summary(test: Test, user: User, db: Session) -> TestSummaryOut:
    now = datetime.now(timezone.utc)
    availability = _compute_availability(test, now)

    my_sub = None
    can_take = False
    if user.role == "student":
        my_sub = (
            db.query(TestSubmission)
            .filter(TestSubmission.test_id == test.id, TestSubmission.student_id == user.id)
            .order_by(TestSubmission.attempt_number.desc())
            .first()
        )
        if availability == "active":
            if my_sub is None or my_sub.status == "in_progress" or test.allow_retakes:
                can_take = True

    return TestSummaryOut(
        id=test.id,
        title=test.title,
        description=test.description,
        subject_id=test.subject_id,
        subject_name=f"{test.subject.code} - {test.subject.name}" if test.subject else "",
        topic_id=test.topic_id,
        topic_name=test.topic.name if test.topic else None,
        target_group_id=test.target_group_id,
        target_group_name=test.target_group.name if test.target_group else "All Students",
        start_time=test.start_time,
        end_time=test.end_time,
        duration_minutes=test.duration_minutes,
        total_marks=test.total_marks,
        question_count=len(test.questions),
        is_published=test.is_published,
        allow_retakes=test.allow_retakes,
        show_answers_after=test.show_answers_after,
        answers_released=test.answers_released,
        availability_status=availability,
        my_submission_status=my_sub.status if my_sub else None,
        my_score=my_sub.score if my_sub and my_sub.status == "submitted" else None,
        my_percentage=my_sub.percentage if my_sub and my_sub.status == "submitted" else None,
        can_take=can_take,
        created_at=test.created_at,
    )


@router.get("", response_model=List[TestSummaryOut])
def list_tests(
    subject_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List tests relevant to the user's role."""
    query = db.query(Test).options(
        joinedload(Test.subject),
        joinedload(Test.topic),
        joinedload(Test.target_group),
        joinedload(Test.questions),
    )

    if current_user.role == "student":
        grp_id = current_user.student_profile.student_group_id if current_user.student_profile else None
        query = query.filter(Test.is_published == True)  # noqa: E712
        if grp_id:
            query = query.filter(or_(Test.target_group_id == None, Test.target_group_id == grp_id))  # noqa: E711
        else:
            query = query.filter(Test.target_group_id == None)  # noqa: E711
    elif current_user.role == "staff":
        query = query.filter(Test.is_published == True)  # noqa: E712

    if subject_id is not None:
        query = query.filter(Test.subject_id == subject_id)

    tests = query.order_by(Test.start_time.desc()).all()
    return [_serialize_test_summary(t, current_user, db) for t in tests]


@router.post("", response_model=TestSummaryOut, status_code=status.HTTP_201_CREATED)
def create_test(
    payload: TestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("faculty")),
):
    """Create a new MCQ test (faculty only)."""
    subject = db.query(Subject).filter(Subject.id == payload.subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found.")
    if payload.topic_id is not None and not db.query(Topic).filter(Topic.id == payload.topic_id).first():
        raise HTTPException(status_code=404, detail="Topic not found.")
    if payload.target_group_id is not None and not db.query(StudentGroup).filter(StudentGroup.id == payload.target_group_id).first():
        raise HTTPException(status_code=404, detail="Target student group not found.")

    if payload.end_time and _ensure_utc(payload.end_time) <= _ensure_utc(payload.start_time):
        raise HTTPException(status_code=400, detail="End time must be after start time.")

    if payload.is_published and len(payload.questions) == 0:
        raise HTTPException(status_code=400, detail="Cannot publish a test with zero questions.")

    test = Test(
        title=payload.title.strip(),
        description=payload.description,
        subject_id=payload.subject_id,
        topic_id=payload.topic_id,
        target_group_id=payload.target_group_id,
        created_by=current_user.id,
        start_time=_ensure_utc(payload.start_time),
        end_time=_ensure_utc(payload.end_time),
        duration_minutes=payload.duration_minutes,
        is_published=payload.is_published,
        allow_retakes=payload.allow_retakes,
        show_answers_after=payload.show_answers_after,
        answers_released=(payload.show_answers_after == "immediate"),
        total_marks=0.0,
    )
    db.add(test)
    db.flush()

    total_marks = 0.0
    for idx, q_data in enumerate(payload.questions):
        question = Question(
            test_id=test.id,
            topic_id=q_data.topic_id or payload.topic_id,
            question_text=q_data.question_text.strip(),
            marks=q_data.marks,
            order_index=idx,
            explanation=q_data.explanation,
        )
        db.add(question)
        db.flush()
        total_marks += q_data.marks
        for opt in q_data.options:
            db.add(
                AnswerOption(
                    question_id=question.id,
                    option_label=opt.option_label,
                    option_text=opt.option_text.strip(),
                    is_correct=opt.is_correct,
                )
            )

    test.total_marks = total_marks
    db.commit()

    test = (
        db.query(Test)
        .options(
            joinedload(Test.subject),
            joinedload(Test.topic),
            joinedload(Test.target_group),
            joinedload(Test.questions),
        )
        .filter(Test.id == test.id)
        .first()
    )
    return _serialize_test_summary(test, current_user, db)


@router.get("/{test_id}/manage")
def get_test_for_faculty(
    test_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("faculty")),
):
    """Get full test details including questions and correct options (faculty only)."""
    test = (
        db.query(Test)
        .options(
            joinedload(Test.subject),
            joinedload(Test.topic),
            joinedload(Test.target_group),
            joinedload(Test.questions).joinedload(Question.options),
        )
        .filter(Test.id == test_id)
        .first()
    )
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")

    return {
        "summary": _serialize_test_summary(test, current_user, db),
        "questions": [QuestionFacultyOut.model_validate(q) for q in test.questions],
    }


@router.put("/{test_id}", response_model=TestSummaryOut)
def update_test(
    test_id: int,
    payload: TestUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("faculty")),
):
    """Update test configuration and schedule."""
    test = db.query(Test).options(joinedload(Test.questions)).filter(Test.id == test_id).first()
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")

    update_data = payload.model_dump(exclude_unset=True)
    if "is_published" in update_data and update_data["is_published"] and len(test.questions) == 0:
        raise HTTPException(status_code=400, detail="Add at least one question before publishing.")

    for field, value in update_data.items():
        if field in ("start_time", "end_time") and value is not None:
            value = _ensure_utc(value)
        setattr(test, field, value)

    if test.end_time and _ensure_utc(test.end_time) <= _ensure_utc(test.start_time):
        raise HTTPException(status_code=400, detail="End time must be after start time.")

    if test.show_answers_after == "immediate":
        test.answers_released = True

    db.commit()
    test = (
        db.query(Test)
        .options(
            joinedload(Test.subject),
            joinedload(Test.topic),
            joinedload(Test.target_group),
            joinedload(Test.questions),
        )
        .filter(Test.id == test.id)
        .first()
    )
    return _serialize_test_summary(test, current_user, db)


@router.post("/{test_id}/questions", response_model=QuestionFacultyOut, status_code=status.HTTP_201_CREATED)
def add_question_to_test(
    test_id: int,
    payload: QuestionCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("faculty")),
):
    """Add an MCQ question with 4 options to a test."""
    test = db.query(Test).options(joinedload(Test.questions)).filter(Test.id == test_id).first()
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")

    next_index = len(test.questions)
    question = Question(
        test_id=test.id,
        topic_id=payload.topic_id or test.topic_id,
        question_text=payload.question_text.strip(),
        marks=payload.marks,
        order_index=next_index,
        explanation=payload.explanation,
    )
    db.add(question)
    db.flush()

    for opt in payload.options:
        db.add(
            AnswerOption(
                question_id=question.id,
                option_label=opt.option_label,
                option_text=opt.option_text.strip(),
                is_correct=opt.is_correct,
            )
        )

    test.total_marks = float(test.total_marks or 0.0) + payload.marks
    db.commit()
    question = db.query(Question).options(joinedload(Question.options)).filter(Question.id == question.id).first()
    return question


@router.delete("/{test_id}/questions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_question_from_test(
    test_id: int,
    question_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("faculty")),
):
    """Delete a question from a test and recalculate total marks."""
    question = (
        db.query(Question).filter(Question.id == question_id, Question.test_id == test_id).first()
    )
    if not question:
        raise HTTPException(status_code=404, detail="Question not found.")
    test = db.query(Test).filter(Test.id == test_id).first()
    db.delete(question)
    db.flush()

    remaining = db.query(Question).filter(Question.test_id == test_id).order_by(Question.order_index.asc()).all()
    for idx, q in enumerate(remaining):
        q.order_index = idx
    test.total_marks = sum(q.marks for q in remaining)
    db.commit()


@router.post("/{test_id}/publish", response_model=TestSummaryOut)
def toggle_publish_test(
    test_id: int,
    publish: bool = True,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("faculty")),
):
    """Publish or unpublish a scheduled test."""
    test = (
        db.query(Test)
        .options(
            joinedload(Test.subject),
            joinedload(Test.topic),
            joinedload(Test.target_group),
            joinedload(Test.questions),
        )
        .filter(Test.id == test_id)
        .first()
    )
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")
    if publish and len(test.questions) == 0:
        raise HTTPException(status_code=400, detail="Cannot publish a test without questions.")

    test.is_published = publish
    db.commit()
    return _serialize_test_summary(test, current_user, db)


@router.post("/{test_id}/release-answers", response_model=TestSummaryOut)
def release_test_answers(
    test_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("faculty")),
):
    """Manually release answer keys and explanations for students."""
    test = (
        db.query(Test)
        .options(
            joinedload(Test.subject),
            joinedload(Test.topic),
            joinedload(Test.target_group),
            joinedload(Test.questions),
        )
        .filter(Test.id == test_id)
        .first()
    )
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")
    test.answers_released = True
    db.commit()
    return _serialize_test_summary(test, current_user, db)


@router.delete("/{test_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_test(
    test_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("faculty")),
):
    """Delete a test and its submissions."""
    test = db.query(Test).filter(Test.id == test_id).first()
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")
    db.delete(test)
    db.commit()


@router.post("/{test_id}/start", response_model=TestStartResponse)
def start_test(
    test_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
):
    """Start or resume an active test attempt. Never exposes answer keys."""
    test = (
        db.query(Test)
        .options(joinedload(Test.questions).joinedload(Question.options))
        .filter(Test.id == test_id)
        .first()
    )
    if not test or not test.is_published:
        raise HTTPException(status_code=404, detail="Test not found or not published.")

    grp_id = current_user.student_profile.student_group_id if current_user.student_profile else None
    if test.target_group_id is not None and test.target_group_id != grp_id:
        raise HTTPException(status_code=403, detail="This test is restricted to another student group.")

    now = datetime.now(timezone.utc)
    availability = _compute_availability(test, now)
    if availability == "upcoming":
        raise HTTPException(status_code=400, detail="This test has not started yet.")
    if availability == "ended":
        raise HTTPException(status_code=400, detail="This test window has already ended.")

    existing_subs = (
        db.query(TestSubmission)
        .filter(TestSubmission.test_id == test_id, TestSubmission.student_id == current_user.id)
        .order_by(TestSubmission.attempt_number.desc())
        .all()
    )

    in_progress = next((s for s in existing_subs if s.status == "in_progress"), None)
    if in_progress:
        submission = in_progress
    else:
        if existing_subs and not test.allow_retakes:
            raise HTTPException(status_code=400, detail="You have already submitted this test and retakes are disabled.")
        next_attempt = (existing_subs[0].attempt_number + 1) if existing_subs else 1
        submission = TestSubmission(
            test_id=test.id,
            student_id=current_user.id,
            started_at=now,
            total_marks=test.total_marks,
            status="in_progress",
            attempt_number=next_attempt,
        )
        db.add(submission)
        db.commit()
        db.refresh(submission)

    return TestStartResponse(
        submission_id=submission.id,
        test_id=test.id,
        title=test.title,
        description=test.description,
        duration_minutes=test.duration_minutes,
        started_at=submission.started_at,
        total_marks=test.total_marks,
        questions=[QuestionStudentOut.model_validate(q) for q in test.questions],
    )


@router.post("/{test_id}/submit", response_model=SubmissionResultOut)
def submit_test(
    test_id: int,
    payload: SubmitTestRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
):
    """Submit MCQ answers, perform automatic evaluation, and return score."""
    submission = (
        db.query(TestSubmission)
        .filter(
            TestSubmission.id == payload.submission_id,
            TestSubmission.test_id == test_id,
            TestSubmission.student_id == current_user.id,
        )
        .first()
    )
    if not submission:
        raise HTTPException(status_code=404, detail="Test submission session not found.")
    if submission.status == "submitted":
        raise HTTPException(status_code=400, detail="This submission has already been finalized.")

    test = (
        db.query(Test)
        .options(joinedload(Test.questions).joinedload(Question.options))
        .filter(Test.id == test_id)
        .first()
    )
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")

    answer_map = {item.question_id: item.selected_option_id for item in payload.answers}
    now = datetime.now(timezone.utc)

    total_score = 0.0
    total_marks = sum(q.marks for q in test.questions)

    # Clear any partial answers if present
    db.query(StudentAnswer).filter(StudentAnswer.submission_id == submission.id).delete()

    for question in test.questions:
        selected_opt_id = answer_map.get(question.id)
        selected_opt = next((o for o in question.options if o.id == selected_opt_id), None)
        is_correct = bool(selected_opt and selected_opt.is_correct)
        marks_awarded = float(question.marks) if is_correct else 0.0
        total_score += marks_awarded

        db.add(
            StudentAnswer(
                submission_id=submission.id,
                question_id=question.id,
                selected_option_id=selected_opt.id if selected_opt else None,
                is_correct=is_correct,
                marks_awarded=marks_awarded,
            )
        )

    submission.submitted_at = now
    submission.score = round(total_score, 2)
    submission.total_marks = round(total_marks, 2)
    submission.percentage = round((total_score / total_marks) * 100.0, 2) if total_marks > 0 else 0.0
    submission.status = "submitted"
    db.commit()

    return _build_submission_result(db, test, submission, now)


@router.get("/{test_id}/result", response_model=SubmissionResultOut)
def get_my_test_result(
    test_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
):
    """Return the student's latest submitted test result, honoring answer release timing."""
    test = (
        db.query(Test)
        .options(joinedload(Test.questions).joinedload(Question.options))
        .filter(Test.id == test_id)
        .first()
    )
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")

    submission = (
        db.query(TestSubmission)
        .filter(
            TestSubmission.test_id == test_id,
            TestSubmission.student_id == current_user.id,
            TestSubmission.status == "submitted",
        )
        .order_by(TestSubmission.attempt_number.desc())
        .first()
    )
    if not submission:
        raise HTTPException(status_code=404, detail="No completed submission found for this test.")

    return _build_submission_result(db, test, submission, datetime.now(timezone.utc))


def _build_submission_result(
    db: Session, test: Test, submission: TestSubmission, now: datetime
) -> SubmissionResultOut:
    answers_visible = _answers_are_visible(test, now)
    stored_answers = (
        db.query(StudentAnswer).filter(StudentAnswer.submission_id == submission.id).all()
    )
    stored_by_q = {ans.question_id: ans for ans in stored_answers}

    answer_reviews: List[AnswerReviewOut] = []
    if answers_visible:
        for question in test.questions:
            sa = stored_by_q.get(question.id)
            answer_reviews.append(
                AnswerReviewOut(
                    question_id=question.id,
                    question_text=question.question_text,
                    marks=question.marks,
                    marks_awarded=sa.marks_awarded if sa else 0.0,
                    selected_option_id=sa.selected_option_id if sa else None,
                    is_correct=sa.is_correct if sa else False,
                    explanation=question.explanation,
                    options=[OptionReviewOut.model_validate(opt) for opt in question.options],
                )
            )

    return SubmissionResultOut(
        submission_id=submission.id,
        test_id=test.id,
        test_title=test.title,
        status=submission.status,
        started_at=submission.started_at,
        submitted_at=submission.submitted_at,
        score=submission.score,
        total_marks=submission.total_marks,
        percentage=submission.percentage,
        attempt_number=submission.attempt_number,
        answers_visible=answers_visible,
        answers=answer_reviews,
    )


@router.get("/{test_id}/submissions", response_model=List[StudentSubmissionSummaryOut])
def list_test_submissions(
    test_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("faculty")),
):
    """List all submitted student attempts for a test (faculty only)."""
    test = db.query(Test).filter(Test.id == test_id).first()
    if not test:
        raise HTTPException(status_code=404, detail="Test not found.")

    subs = (
        db.query(TestSubmission)
        .options(joinedload(TestSubmission.student).joinedload(User.student_profile))
        .filter(TestSubmission.test_id == test_id, TestSubmission.status == "submitted")
        .order_by(TestSubmission.submitted_at.desc())
        .all()
    )
    return [
        StudentSubmissionSummaryOut(
            submission_id=s.id,
            student_id=s.student_id,
            student_name=s.student.full_name if s.student else "Unknown",
            student_email=s.student.email if s.student else "",
            roll_number=(
                s.student.student_profile.roll_number
                if s.student and s.student.student_profile
                else None
            ),
            score=s.score,
            total_marks=s.total_marks,
            percentage=s.percentage,
            attempt_number=s.attempt_number,
            submitted_at=s.submitted_at,
        )
        for s in subs
    ]
