from fastapi import APIRouter, HTTPException, Body, BackgroundTasks
from pydantic import BaseModel, EmailStr
from services.appwrite_client import (
    client, users_service, databases, 
    CHAT_DB_ID, OTP_COLLECTION_ID
)
from services.email_service import send_email_via_smtp
from appwrite.query import Query
from appwrite.id import ID
import random
import datetime
from typing import Optional

router = APIRouter(prefix="/api/auth", tags=["auth"])

OTP_EXPIRY_MINUTES = 10

class SendOTPRequest(BaseModel):
    email: EmailStr
    name: Optional[str] = "User"

class VerifyOTPRequest(BaseModel):
    email: EmailStr
    otp: str

@router.post("/send-otp")
async def send_otp(payload: SendOTPRequest, background_tasks: BackgroundTasks):
    """
    Generate an OTP, store it in Appwrite, and email it to the user.
    """
    email = payload.email
    name = payload.name
    
    # 1. Generate 6-digit OTP
    otp = str(random.randint(100000, 999999))
    
    # 2. Calculate Expiry
    expires_at = (datetime.datetime.utcnow() + datetime.timedelta(minutes=OTP_EXPIRY_MINUTES)).isoformat()
    
    try:
        # 3. Store in Appwrite
        # cleanup old otps for this email first (optional but good hygiene)
        # For now, just create new doc
        
        doc = databases.create_document(
            database_id=CHAT_DB_ID,
            collection_id=OTP_COLLECTION_ID,
            document_id=ID.unique(),
            data={
                "email": email,
                "otp": otp,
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
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/verify-otp")
async def verify_otp(payload: VerifyOTPRequest):
    """
    Verify the provided OTP.
    """
    email = payload.email
    otp = payload.otp
    
    try:
        # 1. Find the latest valid OTP for this email
        queries = [
            Query.equal("email", email),
            Query.equal("otp", otp),
            Query.equal("isUsed", False),
            Query.order_desc("$createdAt"),
            Query.limit(1)
        ]
        
        result = databases.list_documents(
            database_id=CHAT_DB_ID,
            collection_id=OTP_COLLECTION_ID,
            queries=queries
        )
        
        if result['total'] == 0:
            raise HTTPException(status_code=400, detail="Invalid OTP")
            
        doc = result['documents'][0]
        
        # 2. Check Expiry
        expires_at_str = doc['expiresAt']
        # Ensure UTC timezone awareness
        if expires_at_str.endswith('Z'):
            expires_at_str = expires_at_str[:-1] + '+00:00'
        
        otp_expiry = datetime.datetime.fromisoformat(expires_at_str)
        if otp_expiry.tzinfo is None:
            otp_expiry = otp_expiry.replace(tzinfo=datetime.timezone.utc)
            
        current_time = datetime.datetime.now(datetime.timezone.utc)
        
        if current_time > otp_expiry:
             # Mark as used/expired?
             raise HTTPException(status_code=400, detail="OTP has expired")

        # 3. Mark as Used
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
            else:
                 # Create User logic if preferred? 
                 # For now, just report status
                 pass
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
        raise HTTPException(status_code=500, detail=str(e))
