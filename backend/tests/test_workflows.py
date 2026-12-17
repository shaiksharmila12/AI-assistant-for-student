"""End-to-end API workflow tests for College AI Assistant."""

from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def _login(email: str, password: str) -> str:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def test_auth_and_rbac_restrictions():
    with TestClient(app) as tc:
        # Demo seeded logins
        student_res = tc.post("/api/auth/login", json={"email": "student@college.edu", "password": "Student@123"})
        assert student_res.status_code == 200
        student_token = student_res.json()["access_token"]

        faculty_res = tc.post("/api/auth/login", json={"email": "faculty@college.edu", "password": "Faculty@123"})
        assert faculty_res.status_code == 200

        staff_res = tc.post("/api/auth/login", json={"email": "staff@college.edu", "password": "Staff@123"})
        assert staff_res.status_code == 200

        # Student cannot access faculty or staff endpoints
        headers = {"Authorization": f"Bearer {student_token}"}
        assert tc.get("/api/analytics/faculty/overview", headers=headers).status_code == 403
        assert tc.get("/api/fees/staff/overview", headers=headers).status_code == 403


def test_mcq_test_lifecycle_and_answer_key_protection():
    with TestClient(app) as tc:
        faculty_token = tc.post(
            "/api/auth/login", json={"email": "faculty@college.edu", "password": "Faculty@123"}
        ).json()["access_token"]
        student_token = tc.post(
            "/api/auth/login", json={"email": "student@college.edu", "password": "Student@123"}
        ).json()["access_token"]

        f_headers = {"Authorization": f"Bearer {faculty_token}"}
        s_headers = {"Authorization": f"Bearer {student_token}"}

        subjects = tc.get("/api/academics/subjects", headers=f_headers).json()
        subject_id = subjects[0]["id"]
        topic_id = subjects[0]["topics"][0]["id"]

        now = datetime.now(timezone.utc)
        test_payload = {
            "title": "DBMS Normalization Quiz",
            "description": "Unit 2 assessment",
            "subject_id": subject_id,
            "topic_id": topic_id,
            "start_time": (now - timedelta(minutes=5)).isoformat(),
            "end_time": (now + timedelta(hours=2)).isoformat(),
            "duration_minutes": 20,
            "is_published": True,
            "allow_retakes": False,
            "show_answers_after": "manual",
            "questions": [
                {
                    "question_text": "Which normal form removes partial functional dependency?",
                    "marks": 2.0,
                    "explanation": "2NF eliminates partial dependencies on a composite key.",
                    "options": [
                        {"option_label": "A", "option_text": "1NF", "is_correct": False},
                        {"option_label": "B", "option_text": "2NF", "is_correct": True},
                        {"option_label": "C", "option_text": "BCNF", "is_correct": False},
                        {"option_label": "D", "option_text": "4NF", "is_correct": False},
                    ],
                }
            ],
        }

        created = tc.post("/api/tests", json=test_payload, headers=f_headers)
        assert created.status_code == 201, created.text
        test_id = created.json()["id"]

        # Student starts test — must NOT see is_correct
        started = tc.post(f"/api/tests/{test_id}/start", headers=s_headers)
        assert started.status_code == 200, started.text
        start_data = started.json()
        q = start_data["questions"][0]
        assert "is_correct" not in q["options"][0]

        correct_opt = next(o for o in q["options"] if o["option_label"] == "B")
        submitted = tc.post(
            f"/api/tests/{test_id}/submit",
            json={
                "submission_id": start_data["submission_id"],
                "answers": [{"question_id": q["id"], "selected_option_id": correct_opt["id"]}],
            },
            headers=s_headers,
        )
        assert submitted.status_code == 200, submitted.text
        res_data = submitted.json()
        assert res_data["score"] == 2.0
        assert res_data["answers_visible"] is False
        assert res_data["answers"] == []

        # Duplicate submission prevented
        dup = tc.post(f"/api/tests/{test_id}/start", headers=s_headers)
        assert dup.status_code == 400

        # Faculty analytics reflects submission
        analytics = tc.get(f"/api/analytics/tests/{test_id}", headers=f_headers)
        assert analytics.status_code == 200
        assert analytics.json()["submitted_count"] >= 1


def test_fee_deadline_and_deduplicated_reminders():
    with TestClient(app) as tc:
        staff_token = tc.post(
            "/api/auth/login", json={"email": "staff@college.edu", "password": "Staff@123"}
        ).json()["access_token"]
        student_token = tc.post(
            "/api/auth/login", json={"email": "student@college.edu", "password": "Student@123"}
        ).json()["access_token"]

        st_headers = {"Authorization": f"Bearer {staff_token}"}
        stu_headers = {"Authorization": f"Bearer {student_token}"}

        due = datetime.now(timezone.utc) + timedelta(days=2)
        notice_resp = tc.post(
            "/api/fees/notices",
            json={
                "title": "Semester 5 Tuition Fee",
                "fee_category": "Tuition Fee",
                "payment_instructions_text": "Pay via official college student portal or bank challan.",
                "due_date": due.isoformat(),
                "amount_display": "INR 45,000",
                "academic_term": "Fall 2026",
                "reminder_days": [7, 3, 1, 0],
            },
            headers=st_headers,
        )
        assert notice_resp.status_code == 201, notice_resp.text

        # Reminders for 7 and 3 days before are already due and dispatched without duplicates
        notif_resp = tc.get("/api/notifications", headers=stu_headers)
        assert notif_resp.status_code == 200
        items = notif_resp.json()["items"]
        assert any("Tuition Fee" in item["title"] for item in items)

        # Dispatching again creates 0 duplicates
        dispatch_again = tc.post("/api/fees/reminders/dispatch", headers=st_headers)
        assert dispatch_again.status_code == 200
        assert dispatch_again.json()["notifications_created"] == 0
