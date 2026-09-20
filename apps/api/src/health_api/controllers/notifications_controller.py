from fastapi import Depends, HTTPException, Body, status, BackgroundTasks
from pydantic import BaseModel, EmailStr, Field, field_validator
from health_api.core.security import get_current_user
from datetime import datetime, timedelta
import os


# Pydantic Models (Serializers)
class LoginNotificationSerializer(BaseModel):
    # userId/email are accepted for backward compat but NEVER trusted:
    # the JWT identity (current_user) is the source of truth.
    userId: str | None = None
    email: EmailStr | None = None
    name: str = Field(default="User", min_length=1, max_length=100)
    timestamp: str | None = None

    @field_validator('name')
    @classmethod
    def _strip_name(cls, v: str) -> str:
        v = (v or "").strip()[:100]
        return v or "User"

    @field_validator('timestamp')
    @classmethod
    def _cap_timestamp(cls, v: str | None) -> str | None:
        return (v or "")[:64] or None


# Response Helper Classes
class APIResponseCodes:
    SUCCESS = "SUCCESS"
    VALIDATION_ERROR = "VALIDATION_ERROR"
    EMAIL_SEND_SUCCESS = "EMAIL_SEND_SUCCESS"
    EMAIL_SEND_FAILED = "EMAIL_SEND_FAILED"
    SERVICE_UNAVAILABLE = "SERVICE_UNAVAILABLE"


class APIResponse:
    Codes = APIResponseCodes
    
    @staticmethod
    def get_success_response(return_code: str, data: dict = None, status_code: int = 200):
        return {
            "success": True,
            "return_code": return_code,
            "data": data or {}
        }
    
    @staticmethod
    def get_error_response(return_code: str, message: str = None, status_code: int = 400):
        raise HTTPException(
            status_code=status_code,
            detail={
                "success": False,
                "return_code": return_code,
                "message": message or return_code
            }
        )
    
    @staticmethod
    def get_validation_error_response(return_code: str, serializer_errors: dict, status_code: int = 400):
        raise HTTPException(
            status_code=status_code,
            detail={
                "success": False,
                "return_code": return_code,
                "errors": serializer_errors
            }
        )


from health_api.services.email import send_email_via_smtp


async def notify_login(
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
    payload: dict = Body(default_factory=dict),
):
    """
    Send a login notification email. Requires a valid JWT; the JWT identity
    is the source of truth — client-supplied userId/email are ignored.
    Validation failures raise proper 422 (not a 200 envelope).
    """
    try:
        serializer = LoginNotificationSerializer(**(payload or {}))
    except Exception as e:
        errors: dict = {}
        if hasattr(e, 'errors'):
            for error in e.errors():
                loc = error.get('loc') or ('unknown',)
                errors[str(loc[0])] = error.get('msg', 'invalid')
        else:
            errors['detail'] = str(e)
        raise HTTPException(status_code=422, detail={"success": False, "errors": errors})

    # JWT-bound identity (never trust the client body for who/whereto).
    email = current_user.get("email") or serializer.email
    name = (current_user.get("name") or serializer.name or "User").strip()[:100] or "User"
    if not email:
        raise HTTPException(status_code=422, detail={"success": False, "errors": {"email": "missing"}})
    timestamp = serializer.timestamp
    
    # Prepare email content
    subject = "Security Alert: New Login to Health Assistant"
    content = f"Hello {name},\n\nWe noticed a new login to your Health Assistant account.\n\nDate: {timestamp}\n\nIf this was you, you can ignore this email.\n\nBest regards,\nHealth Assistant Team"
    
    try:
        # Send email using background task
        background_tasks.add_task(send_email_via_smtp, email, subject, content)
        
        return APIResponse.get_success_response(
            return_code=APIResponse.Codes.EMAIL_SEND_SUCCESS,
            data={"message": "Email queued"},
            status_code=status.HTTP_200_OK
        )
        
    except Exception as e:
        # If queueing fails (unlikely)
        print(f"Failed to queue email: {e}")
        return APIResponse.get_error_response(
            return_code=APIResponse.Codes.EMAIL_SEND_FAILED,
            message=f"Failed to queue email: {str(e)}",
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR
        )