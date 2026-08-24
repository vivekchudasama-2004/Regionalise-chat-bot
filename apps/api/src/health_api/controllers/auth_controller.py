from fastapi import HTTPException, BackgroundTasks
from health_api.schemas.auth import SendOTPRequest, VerifyOTPRequest
from health_api.repositories.otp_repository import otp_repository
from health_api.repositories.user_repository import user_repository
from health_api.services.email import send_email_via_smtp
import hashlib
import secrets
import time
import datetime


OTP_EXPIRY_MINUTES = 10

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
        otp_repository.create(email, _hash_otp(email, otp), expires_at)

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
        candidates = otp_repository.latest_unused(email)

        matched_doc = None
        for candidate in candidates:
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
        for doc in candidates:
            otp_repository.mark_used(doc['$id'])

        # 4. Check User Status
        user = user_repository.find_by_email(email)
        user_exists = user is not None
        user_id = user['$id'] if user else None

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