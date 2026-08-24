"""OTP entity — email verification codes (hashed at rest)."""
from typing import TypedDict

OTP_COLLECTION_ID = "otp_verifications"

OtpEntity = TypedDict(
    "OtpEntity",
    {"$id": str, "email": str, "otp": str, "expiresAt": str, "isUsed": bool},
    total=False,
)
