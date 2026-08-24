"""
One-time migration: copy legacy whole-history JSON chats into the per-message
collections created by create_chat_message_collections.py.

- Reads every doc in `ai_chats` and `regional_chats_`
- Skips sessions that already have message docs (idempotent / resumable)
- Inserts one document per message with owner-only permissions
- Sets `lastMessagePreview` on regional session docs
- Legacy `messages` JSON is left untouched (zero data loss; rollback safe)

Run from backend_fastapi/:
    python scripts/migrate_chats_to_messages.py            # apply
    python scripts/migrate_chats_to_messages.py --dry-run  # preview only
"""
import sys
import os
import json
from datetime import datetime, timezone

from dotenv import load_dotenv

current_dir = os.path.dirname(os.path.abspath(__file__))
backend_dir = os.path.dirname(current_dir)
load_dotenv(os.path.join(backend_dir, ".env"))
sys.path.append(os.path.join(backend_dir, 'src'))

from appwrite.query import Query
from appwrite.permission import Permission
from appwrite.role import Role
from appwrite.id import ID

from health_api.services.appwrite.client import (
    databases,
    CHAT_DB_ID,
    CHAT_COLLECTION_ID,
    REGIONAL_CHAT_COLLECTION_ID,
    CHAT_MESSAGES_COLLECTION_ID,
    REGIONAL_CHAT_MESSAGES_COLLECTION_ID,
)

PAGE_LIMIT = 100


def _owner_permissions(user_id: str):
    return [
        Permission.read(Role.user(user_id)),
        Permission.update(Role.user(user_id)),
        Permission.delete(Role.user(user_id)),
    ]


def _iter_all_documents(db_id: str, col_id: str):
    offset = 0
    while True:
        result = databases.list_documents(
            db_id, col_id,
            queries=[Query.limit(PAGE_LIMIT), Query.offset(offset)],
        )
        docs = result.get("documents", [])
        yield from docs
        if len(docs) < PAGE_LIMIT:
            break
        offset += PAGE_LIMIT


def _session_already_migrated(col_id: str, session_id: str) -> bool:
    result = databases.list_documents(
        CHAT_DB_ID, col_id,
        queries=[Query.equal("sessionId", session_id), Query.limit(1)],
    )
    return result["total"] > 0


def _parse_messages(raw) -> list:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, list) else []
    except (ValueError, TypeError):
        return []


def migrate_collection(session_col: str, message_col: str, dry_run: bool) -> dict:
    stats = {"sessions": 0, "skipped": 0, "messages": 0, "errors": 0}

    for doc in _iter_all_documents(CHAT_DB_ID, session_col):
        session_id = doc["$id"]
        user_id = doc.get("userId", "")
        messages = _parse_messages(doc.get("messages"))

        stats["sessions"] += 1

        if not messages:
            stats["skipped"] += 1
            continue

        try:
            if _session_already_migrated(message_col, session_id):
                stats["skipped"] += 1
                continue
        except Exception as e:
            print(f"  [!] Could not check migration state for {session_id}: {e}")
            stats["errors"] += 1
            continue

        print(f"  Migrating session {session_id} ({len(messages)} messages)")
        if dry_run:
            stats["messages"] += len(messages)
            continue

        for msg in messages:
            role = msg.get("role")
            content = msg.get("content")
            if not content or not isinstance(content, str):
                continue

            raw_ts = msg.get("timestamp")
            ts_seconds = raw_ts / 1000 if isinstance(raw_ts, (int, float)) else datetime.now(timezone.utc).timestamp()
            timestamp = datetime.fromtimestamp(ts_seconds, tz=timezone.utc).isoformat()

            try:
                databases.create_document(
                    CHAT_DB_ID,
                    message_col,
                    ID.unique(),
                    {
                        "sessionId": session_id,
                        "userId": user_id,
                        "role": role if role in ("user", "assistant") else "assistant",
                        "content": content[:100000],
                        "timestamp": timestamp,
                    },
                    permissions=_owner_permissions(user_id) if user_id else None,
                )
                stats["messages"] += 1
            except Exception as e:
                print(f"    [!] Failed to insert message in {session_id}: {e}")
                stats["errors"] += 1

        # Sidebar preview (regional only; harmless no-op attribute write otherwise)
        if message_col == REGIONAL_CHAT_MESSAGES_COLLECTION_ID and doc.get("title") is not None:
            last_content = next(
                (m["content"] for m in reversed(messages) if m.get("content")), ""
            )
            try:
                databases.update_document(
                    CHAT_DB_ID, session_col, session_id,
                    data={"lastMessagePreview": last_content[:256]},
                )
            except Exception:
                pass  # attribute may not exist yet â€” non-critical

    return stats


if __name__ == "__main__":
    dry_run = "--dry-run" in sys.argv

    print("=" * 60)
    print(f"CHAT MIGRATION {'(DRY RUN)' if dry_run else ''}")
    print("=" * 60)

    for label, (session_col, message_col) in {
        "AI chats": (CHAT_COLLECTION_ID, CHAT_MESSAGES_COLLECTION_ID),
        "Regional chats": (REGIONAL_CHAT_COLLECTION_ID, REGIONAL_CHAT_MESSAGES_COLLECTION_ID),
    }.items():
        print(f"\n--- {label}: {session_col} â†’ {message_col} ---")
        stats = migrate_collection(session_col, message_col, dry_run)
        print(
            f"  Sessions scanned: {stats['sessions']}, "
            f"skipped (empty/already migrated): {stats['skipped']}, "
            f"messages migrated: {stats['messages']}, "
            f"errors: {stats['errors']}"
        )

    print("\nMigration complete. Verify the app reads history correctly before any cleanup of legacy data.")
