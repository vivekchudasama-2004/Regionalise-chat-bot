from fastapi import APIRouter, HTTPException, Body
from appwrite.client import Client
from appwrite.services.messaging import Messaging
from appwrite.services.users import Users
import os

router = APIRouter()

# Initialize Appwrite Client
client = Client()

APPWRITE_PROJECT_ID = os.getenv("NEXT_PUBLIC_APPWRITE_PROJECT_ID", "69370a87002fd794bb2c") # Reusing frontend env var if available, or backend specific
APPWRITE_API_KEY = os.getenv("APPWRITE_API_KEY") # MUST be set in backend .env
APPWRITE_ENDPOINT = os.getenv("NEXT_PUBLIC_APPWRITE_ENDPOINT", "https://nyc.cloud.appwrite.io/v1")

if not APPWRITE_API_KEY:
    print("WARNING: APPWRITE_API_KEY is not set. Login notifications will fail.")

client.set_endpoint(APPWRITE_ENDPOINT)
client.set_project(APPWRITE_PROJECT_ID)
client.set_key(APPWRITE_API_KEY)

messaging = Messaging(client)
users = Users(client)

@router.post("/login")
async def notify_login(
    payload: dict = Body(...)
):
    """
    Send a login notification email to the user.
    """
    if not APPWRITE_API_KEY:
        raise HTTPException(status_code=503, detail="Notification service unavailable (Missing API Key)")

    try:
        user_id = payload.get("userId")
        email = payload.get("email")
        name = payload.get("name", "User")
        
        if not user_id or not email:
            raise HTTPException(status_code=400, detail="Missing userId or email")

        subject = "Security Alert: New Login to Health Assistant"
        content = f"Hello {name},\n\nWe noticed a new login to your Health Assistant account.\n\nDate: {payload.get('timestamp')}\n\nIf this was you, you can ignore this email.\n\nBest regards,\nHealth Assistant Team"

        try:
             # Create message
            result = messaging.create_email(
                message_id='unique()',
                subject=subject,
                content=content,
                targets=[user_id] # Target the user directly (requires user to have an email target in Appwrite)
            )
            return {"success": True, "messageId": result['$id']}
            
        except Exception as e:
            # If target missing, user might not have email configured as target
            print(f"Failed to send email: {e}")
            raise HTTPException(status_code=500, detail=f"Failed to send email: {str(e)}")

    except Exception as e:
        print(f"Notification Error: {e}")
        raise HTTPException(status_code=500, detail=f"Internal Server Error: {str(e)}")
