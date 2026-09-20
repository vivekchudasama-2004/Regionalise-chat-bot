"""Admin request schemas."""
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

AdminRole = Literal["admin", "user"]


class UserCreateRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    name: str = Field(..., min_length=1, max_length=100)
    role: AdminRole = "user"


class RoleUpdateRequest(BaseModel):
    role: AdminRole
