"""Seed initial reference data (student groups, subjects/topics, and demo users) if DB is empty."""

from sqlalchemy.orm import Session

from app.auth.security import hash_password
from app.models.document import Subject, Topic
from app.models.user import FacultyProfile, StudentGroup, StudentProfile, User


def seed_initial_data(db: Session) -> None:
    """Populate baseline groups, demo role accounts, and sample subjects if not already seeded."""
    if db.query(StudentGroup).count() == 0:
        groups = [
            StudentGroup(
                name="B.Tech CSE - Sem 5",
                department="Computer Science",
                semester=5,
                description="5th Semester Computer Science & Engineering students",
            ),
            StudentGroup(
                name="B.Tech CSE - Sem 3",
                department="Computer Science",
                semester=3,
                description="3rd Semester Computer Science & Engineering students",
            ),
            StudentGroup(
                name="B.Tech ECE - Sem 5",
                department="Electronics",
                semester=5,
                description="5th Semester Electronics & Communication students",
            ),
        ]
        db.add_all(groups)
        db.flush()

    if db.query(User).count() == 0:
        cse_sem5 = db.query(StudentGroup).filter(StudentGroup.name == "B.Tech CSE - Sem 5").first()

        student = User(
            email="student@college.edu",
            full_name="Aarav Sharma",
            hashed_password=hash_password("Student@123"),
            role="student",
            is_active=True,
        )
        faculty = User(
            email="faculty@college.edu",
            full_name="Dr. Meera Nair",
            hashed_password=hash_password("Faculty@123"),
            role="faculty",
            is_active=True,
        )
        staff = User(
            email="staff@college.edu",
            full_name="Rajesh Kulkarni",
            hashed_password=hash_password("Staff@123"),
            role="staff",
            is_active=True,
        )
        db.add_all([student, faculty, staff])
        db.flush()

        db.add(
            StudentProfile(
                user_id=student.id,
                roll_number="CSE2024001",
                department="Computer Science",
                semester=5,
                batch_year=2026,
                student_group_id=cse_sem5.id if cse_sem5 else None,
            )
        )
        db.add(
            FacultyProfile(
                user_id=faculty.id,
                employee_id="FAC1042",
                department="Computer Science",
                designation="Associate Professor",
            )
        )
        db.flush()

        if db.query(Subject).count() == 0:
            dbms = Subject(
                code="CS501",
                name="Database Management Systems",
                department="Computer Science",
                semester=5,
                created_by=faculty.id,
            )
            os_subj = Subject(
                code="CS502",
                name="Operating Systems",
                department="Computer Science",
                semester=5,
                created_by=faculty.id,
            )
            db.add_all([dbms, os_subj])
            db.flush()

            db.add_all(
                [
                    Topic(
                        subject_id=dbms.id,
                        name="ER Modeling & Relational Schema",
                        unit_number=1,
                        description="Entity-Relationship diagrams and relational algebra",
                    ),
                    Topic(
                        subject_id=dbms.id,
                        name="Database Normalization",
                        unit_number=2,
                        description="Functional dependencies, 1NF, 2NF, 3NF, and BCNF",
                    ),
                    Topic(
                        subject_id=dbms.id,
                        name="Transactions & Concurrency Control",
                        unit_number=3,
                        description="ACID properties, locking protocols, serializability",
                    ),
                    Topic(
                        subject_id=os_subj.id,
                        name="CPU Scheduling & Deadlocks",
                        unit_number=2,
                        description="Scheduling algorithms, Banker's algorithm, deadlock handling",
                    ),
                ]
            )

    db.commit()
