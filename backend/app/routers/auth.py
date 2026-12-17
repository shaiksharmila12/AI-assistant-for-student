"""Authentication, registration, and student group endpoints."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session, joinedload

from app.auth.dependencies import get_current_user, require_roles
from app.auth.security import create_access_token, hash_password, verify_password
from app.config import get_settings
from app.database import get_db
from app.models.user import FacultyProfile, StudentGroup, StudentProfile, User
from app.schemas.auth import (
    LoginRequest,
    RegisterRequest,
    StudentGroupCreate,
    StudentGroupOut,
    TokenResponse,
    UserOut,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    """Register a new user account with role-specific profile creation."""
    settings = get_settings()
    if payload.role in ("faculty", "staff") and not settings.ALLOW_PRIVILEGED_REGISTRATION:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Faculty and staff registration is disabled by server configuration.",
        )

    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists.")

    if payload.role == "student" and payload.roll_number:
        dup_roll = (
            db.query(StudentProfile).filter(StudentProfile.roll_number == payload.roll_number).first()
        )
        if dup_roll:
            raise HTTPException(status_code=400, detail="Roll number is already registered.")

    if payload.role == "student" and payload.student_group_id:
        grp = db.query(StudentGroup).filter(StudentGroup.id == payload.student_group_id).first()
        if not grp:
            raise HTTPException(status_code=400, detail="Selected student group does not exist.")

    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        role=payload.role,
        is_active=True,
    )
    db.add(user)
    db.flush()

    if payload.role == "student":
        default_group = None
        if not payload.student_group_id:
            default_group = db.query(StudentGroup).order_by(StudentGroup.id.asc()).first()
        profile = StudentProfile(
            user_id=user.id,
            roll_number=payload.roll_number,
            department=payload.department or "Computer Science",
            semester=payload.semester or 5,
            batch_year=payload.batch_year or 2026,
            student_group_id=payload.student_group_id or (default_group.id if default_group else None),
        )
        db.add(profile)
    elif payload.role == "faculty":
        profile = FacultyProfile(
            user_id=user.id,
            employee_id=payload.employee_id,
            department=payload.department or "Computer Science",
            designation=payload.designation or "Assistant Professor",
        )
        db.add(profile)

    db.commit()
    user = (
        db.query(User)
        .options(joinedload(User.student_profile), joinedload(User.faculty_profile))
        .filter(User.id == user.id)
        .first()
    )

    token = create_access_token({"sub": str(user.id), "role": user.role, "email": user.email})
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=TokenResponse)
def login_json(payload: LoginRequest, db: Session = Depends(get_db)):
    """Authenticate with JSON email & password and receive a JWT."""
    user = (
        db.query(User)
        .options(joinedload(User.student_profile), joinedload(User.faculty_profile))
        .filter(User.email == payload.email.lower())
        .first()
    )
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated.")

    token = create_access_token({"sub": str(user.id), "role": user.role, "email": user.email})
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/token", response_model=TokenResponse)
def login_oauth2_form(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    """OAuth2-compatible form login endpoint for Swagger UI authorization."""
    user = (
        db.query(User)
        .options(joinedload(User.student_profile), joinedload(User.faculty_profile))
        .filter(User.email == form_data.username.lower())
        .first()
    )
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials.")
    token = create_access_token({"sub": str(user.id), "role": user.role, "email": user.email})
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    """Return the currently authenticated user profile."""
    return current_user


@router.get("/groups", response_model=List[StudentGroupOut])
def list_student_groups(db: Session = Depends(get_db)):
    """List available student groups (used for registration, document scoping, and fee deadlines)."""
    return db.query(StudentGroup).order_by(StudentGroup.name.asc()).all()


@router.post("/groups", response_model=StudentGroupOut, status_code=status.HTTP_201_CREATED)
def create_student_group(
    payload: StudentGroupCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("staff", "faculty")),
):
    """Create a new student group (staff or faculty only)."""
    existing = db.query(StudentGroup).filter(StudentGroup.name == payload.name.strip()).first()
    if existing:
        raise HTTPException(status_code=400, detail="Student group with this name already exists.")
    grp = StudentGroup(
        name=payload.name.strip(),
        department=payload.department,
        semester=payload.semester,
        description=payload.description,
    )
    db.add(grp)
    db.commit()
    db.refresh(grp)
    return grp
