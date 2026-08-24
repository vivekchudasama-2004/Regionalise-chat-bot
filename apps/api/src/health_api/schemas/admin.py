"""Admin request schemas."""
from pydantic import BaseModel


class UserCreateRequest(BaseModel):
    email: str
    password: str
    name: str
    role: str = "user"


class RoleUpdateRequest(BaseModel):
    role: str
