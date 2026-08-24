"""
Tighten Appwrite permissions on EXISTING collections/bucket.

Background: scripts/create-tables.js originally created collections with
Permission.read(Role.any()) â€” world-readable chats, reports and files. This
script retroactively locks everything down:

  1. ai_chats / regional_chats_ / reports
     - grants per-document read/update/delete to the document owner (userId attr)
     - switches the collection to document_security with no collection-level perms
     (API-key backend access is unaffected; guests and other users lose access)
  2. search_logs / otp_verifications
     - fully locked (only the backend API key reads/writes them)
  3. chat_messages / regional_chat_messages
     - verified already secure (created with document security); left untouched
  4. health-app-storage bucket
     - guest ("any") read removed; logged-in users keep read/create

Idempotent. Run from backend_fastapi/:
    python scripts/tighten_existing_permissions.py
"""
import sys
import os

from dotenv import load_dotenv

current_dir = os.path.dirname(os.path.abspath(__file__))
backend_dir = os.path.dirname(current_dir)
load_dotenv(os.path.join(backend_dir, ".env"))
sys.path.append(os.path.join(backend_dir, 'src'))

from appwrite.permission import Permission
from appwrite.role import Role
from appwrite.query import Query
from appwrite.services.storage import Storage

from health_api.services.appwrite.client import (
    client,
    databases,
    CHAT_DB_ID,
    CHAT_COLLECTION_ID,
    REGIONAL_CHAT_COLLECTION_ID,
    REPORT_DB_ID,
    REPORT_COLLECTION_ID,
    CHAT_MESSAGES_COLLECTION_ID,
    REGIONAL_CHAT_MESSAGES_COLLECTION_ID,
)

PAGE_LIMIT = 100
OWNER_COLLECTIONS = [CHAT_COLLECTION_ID, REGIONAL_CHAT_COLLECTION_ID, REPORT_COLLECTION_ID]
LOCKED_COLLECTIONS = ['search_logs', 'otp_verifications']


def _owner_permissions(user_id: str):
    return [
        Permission.read(Role.user(user_id)),
        Permission.update(Role.user(user_id)),
        Permission.delete(Role.user(user_id)),
    ]


def _iter_all_documents(db_id: str, col_id: str, cap: int = 5000):
    offset = 0
    while offset < cap:
        result = databases.list_documents(
            db_id, col_id,
            queries=[Query.limit(PAGE_LIMIT), Query.offset(offset)],
        )
        docs = result.get("documents", [])
        yield from docs
        if len(docs) < PAGE_LIMIT:
            break
        offset += PAGE_LIMIT


def _grant_doc_permissions_and_lock(col_id: str) -> None:
    info = databases.get_collection(CHAT_DB_ID, col_id)
    name = info["name"]

    print(f"[{col_id}] granting per-document owner permissions...")
    updated = skipped = errors = 0
    for doc in _iter_all_documents(CHAT_DB_ID, col_id):
        user_id = doc.get("userId")
        if not user_id:
            skipped += 1
            continue
        try:
            databases.update_document(
                CHAT_DB_ID, col_id, doc["$id"],
                data={},
                permissions=_owner_permissions(user_id),
            )
            updated += 1
        except Exception as e:
            print(f"    [!] {doc['$id']}: {e}")
            errors += 1
    print(f"    docs updated: {updated}, skipped (no userId): {skipped}, errors: {errors}")

    print(f"[{col_id}] switching to document-level security...")
    databases.update_collection(
        CHAT_DB_ID, col_id, name,
        permissions=[],
        document_security=True,
        enabled=info.get("enabled", True),
    )
    print(f"    locked. Only owners (and the API key) can access documents now.")


def _lock_collection_fully(col_id: str) -> None:
    try:
        info = databases.get_collection(CHAT_DB_ID, col_id)
    except Exception as e:
        print(f"[{col_id}] not found, skipping ({e})")
        return
    databases.update_collection(
        CHAT_DB_ID, col_id, info["name"],
        permissions=[],
        document_security=True,
        enabled=info.get("enabled", True),
    )
    print(f"[{col_id}] fully locked (API key access only).")


def _tighten_bucket() -> None:
    storage = Storage(client)
    bucket_id = "health-app-storage"
    try:
        bucket = storage.get_bucket(bucket_id)
    except Exception as e:
        print(f"[bucket:{bucket_id}] not found, skipping ({e})")
        return
    storage.update_bucket(
        bucket_id,
        bucket["name"],
        permissions=[
            Permission.create(Role.users()),
            Permission.read(Role.users()),
            Permission.update(Role.users()),
            Permission.delete(Role.users()),
        ],
        file_security=bucket.get("file_security", False),
        enabled=bucket.get("enabled", True),
        maximum_file_size=bucket.get("maximumFileSize", 20000000),
    )
    print(f"[bucket:{bucket_id}] guest read removed; logged-in users retain access.")


if __name__ == "__main__":
    print("=" * 60)
    print("APPWRITE PERMISSIONS TIGHTENING")
    print("=" * 60)
    for col in OWNER_COLLECTIONS:
        try:
            _grant_doc_permissions_and_lock(col)
        except Exception as e:
            print(f"[!] {col} failed: {e}")
    for col in LOCKED_COLLECTIONS:
        try:
            _lock_collection_fully(col)
        except Exception as e:
            print(f"[!] {col} failed: {e}")
    try:
        _tighten_bucket()
    except Exception as e:
        print(f"[!] bucket failed: {e}\n    Fallback: set bucket permissions manually in the Appwrite console.")
    print("\nDone. Users must sign in to see their own data; guests see nothing.")
