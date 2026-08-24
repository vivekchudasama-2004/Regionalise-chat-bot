from fastapi import APIRouter, HTTPException, Body, BackgroundTasks
from pydantic import BaseModel, EmailStr
from services.appwrite_client import (
    client, users_service, databases, 
    CHAT_DB_ID, OTP_COLLECTION_ID
)
from services.email_service import send_email_via_smtp
from appwrite.query import Query
from appwrite.id import ID
import hashlib
import secrets
import time
import datetime
from typing import Optional

router = APIRouter(prefix="/api/auth", tags=["auth"])

OTP_EXPIRY_MINUTES = 10
OTP_MAX_DOCS_CHECKED = 5

# Simple in-process sliding-window rate limiter (stdlib only).
_RATE_LIMITS: dict = {}
SEND_OTP_LIMIT = (3, 600)      # 3 sends per email per 10 minutes
VERIFY_OTP_LIMIT = (10, 600)   # 10 verification attempts per email per 10 minutes


def _rate_limit_ok(key: str, max_attempts: int, window_seconds: int) -> bool:
    now = time.time()
    recent = [t for t in _RATE_LIMITS.get(key, []) if now - t < window_seconds]
    if len(recent) >= max_attempts:
        _RATE_LIMITS[key] = recent  # prune stale entries even when blocked
        return False
    recent.append(now)
    _RATE_LIMITS[key] = recent
    return True


def _hash_otp(email: str, otp: str) -> str:
    """Hash the OTP with the email as context so DB leaks don't expose codes."""
    return hashlib.sha256(f"{email.strip().lower()}:{otp}".encode("utf-8")).hexdigest()


class SendOTPRequest(BaseModel):
    email: EmailStr
    name: Optional[str] = "User"

class VerifyOTPRequest(BaseModel):
    email: EmailStr
    otp: str

@router.post("/send-otp")
async def send_otp(payload: SendOTPRequest, background_tasks: BackgroundTasks):
    """
    Generate an OTP, store only its hash in Appwrite, and email it to the user.
    Rate limited per email address.
    """
    email = payload.email
    name = payload.name

    if not _rate_limit_ok(f"send:{email.lower()}", *SEND_OTP_LIMIT):
        raise HTTPException(status_code=429, detail="Too many OTP requests. Please try again later.")

    # 1. Generate a cryptographically random 6-digit OTP
    otp = str(secrets.randbelow(900000) + 100000)

    # 2. Calculate Expiry
    expires_at = (datetime.datetime.utcnow() + datetime.timedelta(minutes=OTP_EXPIRY_MINUTES)).isoformat()

    try:
        # 3. Store ONLY the hash — never the plaintext code
        doc = databases.create_document(
            database_id=CHAT_DB_ID,
            collection_id=OTP_COLLECTION_ID,
            document_id=ID.unique(),
            data={
                "email": email,
                "otp": _hash_otp(email, otp),
                "expiresAt": expires_at,
                "isUsed": False
            }
        )
        
        # 4. Send Email (Background Task)
        subject = f"Your Login Code: {otp}"
        content = f"""Hello {name},

Your verification code is: {otp}

This code will expire in {OTP_EXPIRY_MINUTES} minutes.
If you did not request this code, please ignore this email.

Best,
Health Assistant Team"""
        
        background_tasks.add_task(send_email_via_smtp, email, subject, content)
        
        return {"success": True, "message": "OTP sent successfully"}

    except Exception as e:
        print(f"Send OTP Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to send OTP. Please try again later.")

@router.post("/verify-otp")
async def verify_otp(payload: VerifyOTPRequest):
    """
    Verify the provided OTP against stored hashes.
    Rate limited per email address; generic errors avoid leaking state.
    """
    email = payload.email
    otp = payload.otp

    if not otp or len(otp) > 12 or not otp.isdigit():
        raise HTTPException(status_code=400, detail="Invalid OTP")

    if not _rate_limit_ok(f"verify:{email.lower()}", *VERIFY_OTP_LIMIT):
        raise HTTPException(status_code=429, detail="Too many attempts. Please try again later.")

    provided_hash = _hash_otp(email, otp)

    try:
        # 1. Fetch the latest unused OTP docs for this email and compare hashes
        queries = [
            Query.equal("email", email),
            Query.equal("isUsed", False),
            Query.order_desc("$createdAt"),
            Query.limit(OTP_MAX_DOCS_CHECKED)
        ]
        
        result = databases.list_documents(
            database_id=CHAT_DB_ID,
            collection_id=OTP_COLLECTION_ID,
            queries=queries
        )

        matched_doc = None
        for candidate in result.get('documents', []):
            if not candidate.get('otp'):
                continue
            # constant-time comparison
            if secrets.compare_digest(candidate['otp'], provided_hash):
                matched_doc = candidate
                break

        if matched_doc is None:
            raise HTTPException(status_code=400, detail="Invalid or expired OTP")

        # 2. Check Expiry
        expires_at_str = matched_doc['expiresAt']
        otp_expiry = datetime.datetime.fromisoformat(expires_at_str.replace('Z', '+00:00'))

        if datetime.datetime.utcnow() > otp_expiry.replace(tzinfo=None):
             raise HTTPException(status_code=400, detail="Invalid or expired OTP")

        # 3. Mark as Used (all unused docs for this email to prevent replay of older codes)
        for doc in result.get('documents', []):
            databases.update_document(
                database_id=CHAT_DB_ID,
                collection_id=OTP_COLLECTION_ID,
                document_id=doc['$id'],
                data={"isUsed": True}
            )
        
        # 4. Check User Status
        user_exists = False
        user_id = None
        
        try:
            users = users_service.list(queries=[Query.equal("email", email)])
            if users['total'] > 0:
                user_exists = True
                user_id = users['users'][0]['$id']
        except Exception:
            pass
            
        return {
            "success": True, 
            "message": "OTP verified",
            "userExists": user_exists,
            "userId": user_id
        }

    except HTTPException as he:
        raise he
    except Exception as e:
        print(f"Verify OTP Error: {e}")
        raise HTTPException(status_code=500, detail="Verification failed. Please try again later.")
