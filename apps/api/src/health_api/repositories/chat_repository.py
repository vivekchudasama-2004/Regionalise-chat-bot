"""Chat repository — sessions + per-message documents, both chat types."""
from appwrite.query import Query

from health_api.entities.chat import (
    CHAT_DB_ID,
    AI_CHAT_SESSIONS_COLLECTION_ID,
    REGIONAL_CHAT_SESSIONS_COLLECTION_ID,
    CHAT_MESSAGES_COLLECTION_ID,
    REGIONAL_CHAT_MESSAGES_COLLECTION_ID,
)
from health_api.services.appwrite.client import databases

PAGE = 100


class ChatRepository:
    def __init__(self):
        self._db = databases

    # --- counts ---

    def _count(self, collection_id: str) -> int:
        result = self._db.list_documents(CHAT_DB_ID, collection_id, queries=[Query.limit(1)])
        return result.get("total", 0)

    def count_sessions(self, kind: str = "ai") -> int:
        col = AI_CHAT_SESSIONS_COLLECTION_ID if kind == "ai" else REGIONAL_CHAT_SESSIONS_COLLECTION_ID
        return self._count(col)

    def count_all_sessions(self) -> int:
        return self.count_sessions("ai") + self.count_sessions("regional")

    def count_messages(self, kind: str = "ai") -> int:
        col = CHAT_MESSAGES_COLLECTION_ID if kind == "ai" else REGIONAL_CHAT_MESSAGES_COLLECTION_ID
        return self._count(col)

    # --- sessions ---

    def recent_sessions(self, kind: str, limit: int = 10):
        col = AI_CHAT_SESSIONS_COLLECTION_ID if kind == "ai" else REGIONAL_CHAT_SESSIONS_COLLECTION_ID
        order_attr = "createdAt" if kind == "ai" else "createdAt"
        return self._db.list_documents(
            CHAT_DB_ID, col,
            queries=[Query.order_desc(order_attr), Query.limit(limit)],
        )

    def list_sessions_by_user(self, user_id: str, limit: int = 100):
        out = []
        for col in (AI_CHAT_SESSIONS_COLLECTION_ID, REGIONAL_CHAT_SESSIONS_COLLECTION_ID):
            result = self._db.list_documents(
                CHAT_DB_ID, col,
                queries=[Query.equal("userId", user_id), Query.limit(limit)],
            )
            out.extend(result.get("documents", []))
        return out

    def delete_session(self, kind: str, session_id: str) -> None:
        col = AI_CHAT_SESSIONS_COLLECTION_ID if kind == "ai" else REGIONAL_CHAT_SESSIONS_COLLECTION_ID
        self._db.delete_document(CHAT_DB_ID, col, session_id)

    def delete_all_for_user(self, user_id: str, limit: int = 100) -> None:
        """Delete every session + message belonging to a user (both chat types)."""
        for kind, col in (("ai", AI_CHAT_SESSIONS_COLLECTION_ID), ("regional", REGIONAL_CHAT_SESSIONS_COLLECTION_ID)):
            result = self._db.list_documents(
                CHAT_DB_ID, col,
                queries=[Query.equal("userId", user_id), Query.limit(limit)],
            )
            for doc in result.get("documents", []):
                self._db.delete_document(CHAT_DB_ID, col, doc["$id"])

        self.delete_messages_by_user(user_id, "ai")
        self.delete_messages_by_user(user_id, "regional")

    # --- messages ---

    def recent_messages(self, kind: str = "ai", limit: int = 50):
        col = CHAT_MESSAGES_COLLECTION_ID if kind == "ai" else REGIONAL_CHAT_MESSAGES_COLLECTION_ID
        return self._db.list_documents(
            CHAT_DB_ID, col,
            queries=[Query.order_desc("$createdAt"), Query.limit(limit)],
        )

    def delete_messages_by_user(self, user_id: str, kind: str) -> None:
        col = CHAT_MESSAGES_COLLECTION_ID if kind == "ai" else REGIONAL_CHAT_MESSAGES_COLLECTION_ID
        while True:
            batch = self._db.list_documents(
                CHAT_DB_ID, col,
                queries=[Query.equal("userId", user_id), Query.limit(PAGE)],
            )
            if not batch.get("documents"):
                break
            for doc in batch["documents"]:
                self._db.delete_document(CHAT_DB_ID, col, doc["$id"])

    def list_messages_by_user(self, user_id: str, kind: str, limit: int = 100) -> list:
        """Newest-first messages for one user (data-export path, capped)."""
        col = CHAT_MESSAGES_COLLECTION_ID if kind == "ai" else REGIONAL_CHAT_MESSAGES_COLLECTION_ID
        result = self._db.list_documents(
            CHAT_DB_ID, col,
            queries=[Query.equal("userId", user_id), Query.order_desc("$createdAt"), Query.limit(limit)],
        )
        return result.get("documents", [])

    # --- analytics aggregation (single scan instead of per-user queries) ---

    def count_grouped_by_user(self, collection_id: str, attribute: str, cap: int = 1000) -> dict:
        from collections import Counter

        counts: Counter = Counter()
        offset = 0
        while offset < cap:
            result = self._db.list_documents(
                CHAT_DB_ID, collection_id,
                queries=[Query.limit(min(PAGE, cap - offset)), Query.offset(offset)],
            )
            docs = result.get("documents", [])
            for doc in docs:
                value = doc.get(attribute)
                if value:
                    counts[value] += 1
            if len(docs) < PAGE or offset + len(docs) >= cap:
                break
            offset += len(docs)
        return dict(counts)


# Module-level singleton (stateless)
chat_repository = ChatRepository()
