"""Authentication and user profile Pydantic schemas."""

from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field


RoleType = Literal["student", "faculty", "staff"]


class StudentGroupOut(BaseModel):
    id: int
    name: str
    department: Optional[str] = None
    semester: Optional[int] = None
    description: Optional[str] = None

    class Config:
        from_attributes = True


class StudentGroupCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    department: Optional[str] = None
    semester: Optional[int] = Field(default=None, ge=1, le=12)
    description: Optional[str] = None


class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)
    role: RoleType = "student"
    # Optional student fields
    roll_number: Optional[str] = None
    department: Optional[str] = None
    semester: Optional[int] = Field(default=None, ge=1, le=12)
    batch_year: Optional[int] = None
    student_group_id: Optional[int] = None
    # Optional faculty fields
    employee_id: Optional[str] = None
    designation: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class StudentProfileOut(BaseModel):
    roll_number: Optional[str] = None
    department: Optional[str] = None
    semester: Optional[int] = None
    batch_year: Optional[int] = None
    student_group_id: Optional[int] = None

    class Config:
        from_attributes = True


class FacultyProfileOut(BaseModel):
    employee_id: Optional[str] = None
    department: Optional[str] = None
    designation: Optional[str] = None

    class Config:
        from_attributes = True


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    is_active: bool
    created_at: datetime
    student_profile: Optional[StudentProfileOut] = None
    faculty_profile: Optional[FacultyProfileOut] = None

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
