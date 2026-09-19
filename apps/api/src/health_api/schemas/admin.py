"""Admin request schemas."""
from pydantic import BaseModel, EmailStr, Field


class UserCreateRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    name: str = Field(..., min_length=1, max_length=100)
    role: str = "user"


class RoleUpdateRequest(BaseModel):
    role: str = Field(..., min_length=1, max_length=32)
