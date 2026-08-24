"""Auth request/response schemas."""
from typing import Optional

from pydantic import BaseModel, EmailStr


class SendOTPRequest(BaseModel):
    email: EmailStr
    name: Optional[str] = "User"


class VerifyOTPRequest(BaseModel):
    email: str  # EmailStr validated on send; keep verify lenient to avoid user lockout on formatting
    otp: str
