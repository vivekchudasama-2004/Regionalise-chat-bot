from fastapi import APIRouter, HTTPException, Body, status
from pydantic import BaseModel, EmailStr, field_validator
from datetime import datetime, timedelta
import os
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

router = APIRouter()

# SMTP Configuration
SMTP_HOST = "smtp.gmail.com"
SMTP_PORT = 465  # 465 for SSL, 587 for TLS
SMTP_USER = os.getenv("SMTP_USER")  # Your email address
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD")  # App-specific password

if not SMTP_USER or not SMTP_PASSWORD:
    print("WARNING: SMTP_USER or SMTP_PASSWORD is not set. Email notifications will fail.")


# Pydantic Models (Serializers)
class LoginNotificationSerializer(BaseModel):
    userId: str
    email: EmailStr
    name: str = "User"
    timestamp: str = None
    
    @field_validator('userId')
    @classmethod
    def validate_user_id(cls, v):
        if not v or v.strip() == "":
            raise ValueError('userId cannot be empty')
        return v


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


def send_email_via_smtp(to_email: str, subject: str, content: str) -> dict:
    """
    Send an email using smtplib with SMTP_SSL.
    
    Args:
        to_email: Recipient email address
        subject: Email subject
        content: Email body content
    
    Returns:
        dict: Success response with message details
    
    Raises:
        Exception: If email sending fails
    """
    if not SMTP_USER or not SMTP_PASSWORD:
        raise Exception("SMTP credentials not configured")
    
    # Create message
    message = MIMEMultipart("alternative")
    message["Subject"] = subject
    message["From"] = f"Health Assistant Team <{SMTP_USER}>"
    message["To"] = to_email
    
    # Add plain text content
    text_part = MIMEText(content, "plain", "utf-8")
    message.attach(text_part)
    
    try:
        # Use SMTP_SSL for port 465 (SSL/TLS)
        if SMTP_PORT == 465:
            with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT) as server:
                server.login(SMTP_USER, SMTP_PASSWORD)
                server.send_message(message)
        # Use STARTTLS for port 587
        else:
            with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as server:
                server.starttls()
                server.login(SMTP_USER, SMTP_PASSWORD)
                server.send_message(message)
        
        # Generate a pseudo message ID for consistency with original response format
        import uuid
        message_id = str(uuid.uuid4())
        
        return {"$id": message_id}
    
    except smtplib.SMTPAuthenticationError as e:
        raise Exception(f"SMTP Authentication failed: {str(e)}")
    except smtplib.SMTPException as e:
        raise Exception(f"SMTP error occurred: {str(e)}")
    except Exception as e:
        raise Exception(f"Failed to send email: {str(e)}")


@router.post("/login")
async def notify_login(payload: dict = Body(...)):
    """
    Send a login notification email to the user.
    """
    # Validate payload using Pydantic serializer
    try:
        serializer = LoginNotificationSerializer(**payload)
    except Exception as e:
        # Extract validation errors
        errors = {}
        if hasattr(e, 'errors'):
            for error in e.errors():
                field = error['loc'][0] if error['loc'] else 'unknown'
                errors[field] = error['msg']
        else:
            errors['detail'] = str(e)
        
        return APIResponse.get_validation_error_response(
            return_code=APIResponse.Codes.VALIDATION_ERROR,
            serializer_errors=errors
        )
    
    # Extract validated data
    user_id = serializer.userId
    email = serializer.email
    name = serializer.name
    timestamp = serializer.timestamp
    
    # Prepare email content
    subject = "Security Alert: New Login to Health Assistant"
    content = f"Hello {name},\n\nWe noticed a new login to your Health Assistant account.\n\nDate: {timestamp}\n\nIf this was you, you can ignore this email.\n\nBest regards,\nHealth Assistant Team"
    
    try:
        # Send email using smtplib
        result = send_email_via_smtp(
            to_email=email,
            subject=subject,
            content=content
        )
        
        return APIResponse.get_success_response(
            return_code=APIResponse.Codes.EMAIL_SEND_SUCCESS,
            data={"messageId": result['$id']},
            status_code=status.HTTP_200_OK
        )
        
    except Exception as e:
        # If email sending fails
        print(f"Failed to send email: {e}")
        return APIResponse.get_error_response(
            return_code=APIResponse.Codes.EMAIL_SEND_FAILED,
            message=f"Failed to send email: {str(e)}",
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR
        )