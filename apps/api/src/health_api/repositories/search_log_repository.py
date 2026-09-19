"""SearchLog repository — hospital search analytics records."""
from datetime import datetime

from appwrite.id import ID
from appwrite.query import Query

from health_api.entities.search_log import SEARCH_LOGS_COLLECTION_ID
from health_api.services.appwrite.client import databases, CHAT_DB_ID

PAGE = 100


class SearchLogRepository:
    def __init__(self):
        self._db = databases

    def create(self, query: str, city: str, lat: float | None, lng: float | None, user_id: str = "anonymous") -> None:
        self._db.create_document(
            database_id=CHAT_DB_ID,
            collection_id=SEARCH_LOGS_COLLECTION_ID,
            document_id=ID.unique(),
            data={
                "query": query or "",
                "city": city or "",
                "timestamp": datetime.utcnow().isoformat(),
                "lat": lat,
                "lng": lng,
                "user_id": user_id,
            },
        )

    def count(self) -> int:
        result = self._db.list_documents(CHAT_DB_ID, SEARCH_LOGS_COLLECTION_ID, queries=[Query.limit(1)])
        return result.get("total", 0)

    def recent(self, limit: int = 50):
        return self._db.list_documents(
            CHAT_DB_ID, SEARCH_LOGS_COLLECTION_ID,
            queries=[Query.order_desc("timestamp"), Query.limit(limit)],
        )

    def recent_for_heatmap(self, limit: int = 500):
        return self._db.list_documents(
            CHAT_DB_ID, SEARCH_LOGS_COLLECTION_ID,
            queries=[Query.limit(limit), Query.order_desc("timestamp")],
        )

    def delete_by_user(self, user_id: str, limit: int = 100) -> int:
        """Delete one user's search rows (account-erasure path). Returns count."""
        result = self._db.list_documents(
            CHAT_DB_ID, SEARCH_LOGS_COLLECTION_ID,
            queries=[Query.equal("user_id", user_id), Query.limit(limit)],
        )
        docs = result.get("documents", [])
        for doc in docs:
            self._db.delete_document(CHAT_DB_ID, SEARCH_LOGS_COLLECTION_ID, doc["$id"])
        return len(docs)

    def purge_older_than(self, cutoff_iso: str, limit: int = 100) -> int:
        """Delete rows with timestamp older than the ISO cutoff (retention run).

        Timestamps are written as UTC ISO strings from a single writer, so
        lexicographic comparison matches chronological order.
        """
        result = self._db.list_documents(
            CHAT_DB_ID, SEARCH_LOGS_COLLECTION_ID,
            queries=[
                Query.less_than("timestamp", cutoff_iso),
                Query.order_desc("timestamp"),
                Query.limit(limit),
            ],
        )
        docs = result.get("documents", [])
        for doc in docs:
            self._db.delete_document(CHAT_DB_ID, SEARCH_LOGS_COLLECTION_ID, doc["$id"])
        return len(docs)


# Module-level singleton (stateless)
search_log_repository = SearchLogRepository()
