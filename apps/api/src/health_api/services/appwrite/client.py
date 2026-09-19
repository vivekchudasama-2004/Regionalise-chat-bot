"""Shared Appwrite SDK client (service singleton).

Collection IDs live in health_api.entities (schema ownership); they are
re-exported here so existing scripts keep their import paths.
"""
import os

from appwrite.client import Client
from appwrite.services.databases import Databases
from appwrite.services.storage import Storage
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

# Initialize Appwrite Client. Project ID and endpoint are required: the old
# code silently fell back to a baked-in project ID, so a typo'd environment
# talked to the wrong project with no error. Fail fast naming the missing var.
APPWRITE_PROJECT_ID = os.getenv("NEXT_PUBLIC_APPWRITE_PROJECT_ID")
APPWRITE_API_KEY = os.getenv("APPWRITE_API_KEY")
APPWRITE_ENDPOINT = os.getenv("NEXT_PUBLIC_APPWRITE_ENDPOINT")

_missing = [
    name
    for name, value in (
        ("NEXT_PUBLIC_APPWRITE_PROJECT_ID", APPWRITE_PROJECT_ID),
        ("APPWRITE_API_KEY", APPWRITE_API_KEY),
        ("NEXT_PUBLIC_APPWRITE_ENDPOINT", APPWRITE_ENDPOINT),
    )
    if not value
]
if _missing:
    raise RuntimeError(
        "Missing required environment variables: " + ", ".join(_missing) + ". "
        "Copy apps/api/.env.example to apps/api/.env and fill them in."
    )

client = Client()
client.set_endpoint(APPWRITE_ENDPOINT)
client.set_project(APPWRITE_PROJECT_ID)
client.set_key(APPWRITE_API_KEY)

# Initialize Services
users_service = Users(client)
databases = Databases(client)
storage_service = Storage(client)

# Report file bucket (same public ID the frontend uses via
# NEXT_PUBLIC_APPWRITE_BUCKET_ID). Fail-soft: erasure paths skip object
# deletion when unset rather than failing the whole delete.
REPORT_STORAGE_BUCKET_ID = os.getenv(
    "REPORT_STORAGE_BUCKET_ID", os.getenv("NEXT_PUBLIC_APPWRITE_BUCKET_ID", "")
)
