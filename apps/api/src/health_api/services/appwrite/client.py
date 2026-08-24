"""Shared Appwrite SDK client (service singleton).

Collection IDs live in health_api.entities (schema ownership); they are
re-exported here so existing scripts keep their import paths.
"""
import os

from appwrite.client import Client
from appwrite.services.databases import Databases
from appwrite.services.users import Users

from health_api.entities.chat import CHAT_DB_ID
from health_api.entities.report import REPORT_DB_ID

# Re-exported for backward compatibility (scripts, older imports)
from health_api.entities.chat import (  # noqa: F401
    AI_CHAT_SESSIONS_COLLECTION_ID as CHAT_COLLECTION_ID,
    REGIONAL_CHAT_SESSIONS_COLLECTION_ID as REGIONAL_CHAT_COLLECTION_ID,
    CHAT_MESSAGES_COLLECTION_ID,
    REGIONAL_CHAT_MESSAGES_COLLECTION_ID,
)
from health_api.entities.otp import OTP_COLLECTION_ID  # noqa: F401
from health_api.entities.report import REPORTS_COLLECTION_ID as REPORT_COLLECTION_ID  # noqa: F401

# Initialize Appwrite Client
client = Client()

APPWRITE_PROJECT_ID = os.getenv("NEXT_PUBLIC_APPWRITE_PROJECT_ID", "69370a87002fd794bb2c")
APPWRITE_API_KEY = os.getenv("APPWRITE_API_KEY")
APPWRITE_ENDPOINT = os.getenv("NEXT_PUBLIC_APPWRITE_ENDPOINT", "https://nyc.cloud.appwrite.io/v1")

if not APPWRITE_API_KEY:
    print("WARNING: APPWRITE_API_KEY is not set. Appwrite operations will fail.")

client.set_endpoint(APPWRITE_ENDPOINT)
client.set_project(APPWRITE_PROJECT_ID)
client.set_key(APPWRITE_API_KEY)

# Initialize Services
users_service = Users(client)
databases = Databases(client)
