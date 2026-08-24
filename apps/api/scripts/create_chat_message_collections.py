"""
One-time schema setup for per-message chat storage.

Creates two new collections (one doc per message):
  - chat_messages            (for ai_chats sessions)
  - regional_chat_messages   (for regional_chats_ sessions)

Each gets attributes (sessionId, userId, role, content, timestamp) and indexes
on (sessionId + $createdAt) and (userId). Document security is ENABLED so only
the owning user (via per-document permissions written by the app/migration)
can read or modify their messages.

Also adds the optional `lastMessagePreview` attribute to `regional_chats_`
so the sidebar can show a preview without loading all messages.

Idempotent: safe to run repeatedly. Run from backend_fastapi/:
    python scripts/create_chat_message_collections.py
"""
import sys
import os
import time

from dotenv import load_dotenv

current_dir = os.path.dirname(os.path.abspath(__file__))
backend_dir = os.path.dirname(current_dir)
load_dotenv(os.path.join(backend_dir, ".env"))
sys.path.append(os.path.join(backend_dir, 'src'))

from health_api.services.appwrite.client import (
    databases,
    CHAT_DB_ID,
    CHAT_MESSAGES_COLLECTION_ID,
    REGIONAL_CHAT_MESSAGES_COLLECTION_ID,
    REGIONAL_CHAT_COLLECTION_ID,
)

# key, size, required
MESSAGE_ATTRIBUTES = [
    ("sessionId", 64, True),
    ("userId", 64, True),
    ("role", 16, True),        # 'user' | 'assistant'
    ("content", 100000, True),
    ("timestamp", 48, False),  # ISO string; $createdAt is authoritative for ordering
]

MESSAGE_INDEXES = [
    ("idx_session_created", "key", ["sessionId", "$createdAt"], ["ASC", "ASC"]),
    ("idx_user", "key", ["userId"], ["ASC"]),
]


def _wait_for_attributes(db_id: str, col_id: str, keys, timeout_seconds: int = 120):
    """Appwrite attribute creation is async â€” wait until all are 'available'."""
    deadline = time.time() + timeout_seconds
    pending = set(keys)
    while pending and time.time() < deadline:
        for key in list(pending):
            try:
                attr = databases.get_attribute(db_id, col_id, key)
                if attr.get("status") == "available":
                    pending.discard(key)
            except Exception as e:
                print(f"    Waiting on attribute '{key}': {e}")
                break  # transient error; retry next loop
        if pending:
            time.sleep(2)
    if pending:
        print(f"    WARNING: attributes still not available after {timeout_seconds}s: {pending}")
    return not pending


def setup_message_collection(col_id: str, name: str) -> bool:
    """Returns True when collection is ready (created or already existed)."""
    try:
        databases.get_collection(CHAT_DB_ID, col_id)
        print(f"[=] Collection '{col_id}' already exists.")
    except Exception:
        # document_security=True â†’ access granted via per-document permissions
        databases.create_collection(
            CHAT_DB_ID,
            col_id,
            name,
            permissions=[],
            document_security=True,
        )
        print(f"[+] Created collection '{col_id}'.")

    print(f"    Configuring attributes for '{col_id}'...")
    for key, size, required in MESSAGE_ATTRIBUTES:
        try:
            databases.create_string_attribute(CHAT_DB_ID, col_id, key, size, required)
            print(f"    [+] Attribute '{key}' created.")
        except Exception as e:
            if "already exists" in str(e).lower():
                print(f"    [=] Attribute '{key}' already exists.")
            else:
                print(f"    [!] Error creating '{key}': {e}")

    ready = _wait_for_attributes(
        CHAT_DB_ID, col_id, [k for k, _, _ in MESSAGE_ATTRIBUTES]
    )

    print(f"    Configuring indexes for '{col_id}'...")
    for index_key, index_type, attributes, orders in MESSAGE_INDEXES:
        try:
            databases.create_index(CHAT_DB_ID, col_id, index_key, index_type, attributes, orders)
            print(f"    [+] Index '{index_key}' created.")
        except Exception as e:
            msg = str(e).lower()
            if "already exists" in msg:
                print(f"    [=] Index '{index_key}' already exists.")
            elif "attribute not yet available" in msg or not ready:
                print(f"    [!] Index '{index_key}' skipped (attributes still processing). Re-run this script shortly.")
            else:
                print(f"    [!] Error creating index '{index_key}': {e}")

    return True


def add_regional_preview_attribute():
    """Optional sidebar preview text stored on the session doc itself."""
    try:
        databases.create_string_attribute(
            CHAT_DB_ID, REGIONAL_CHAT_COLLECTION_ID, "lastMessagePreview", 256, False
        )
        print(f"[+] Attribute 'lastMessagePreview' added to '{REGIONAL_CHAT_COLLECTION_ID}'.")
    except Exception as e:
        if "already exists" in str(e).lower():
            print(f"[=] Attribute 'lastMessagePreview' already exists on '{REGIONAL_CHAT_COLLECTION_ID}'.")
        else:
            print(f"[!] Error adding 'lastMessagePreview': {e}")


if __name__ == "__main__":
    print("=" * 60)
    print("CHAT MESSAGE COLLECTIONS SETUP")
    print("=" * 60)
    setup_message_collection(CHAT_MESSAGES_COLLECTION_ID, "AI Chat Messages")
    setup_message_collection(REGIONAL_CHAT_MESSAGES_COLLECTION_ID, "Regional Chat Messages")
    add_regional_preview_attribute()
    print("\nDone. If any index was skipped, re-run in ~1 minute.")
