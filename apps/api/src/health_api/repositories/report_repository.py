"""Report repository — analyzed medical report documents."""
from appwrite.query import Query

from health_api.entities.report import REPORT_DB_ID, REPORTS_COLLECTION_ID
from health_api.services.appwrite.client import databases

PAGE = 100


class ReportRepository:
    def __init__(self):
        self._db = databases

    def count(self) -> int:
        result = self._db.list_documents(REPORT_DB_ID, REPORTS_COLLECTION_ID, queries=[Query.limit(1)])
        return result.get("total", 0)

    def recent(self, limit: int = 10):
        return self._db.list_documents(
            REPORT_DB_ID, REPORTS_COLLECTION_ID,
            queries=[Query.order_desc("timestamp"), Query.limit(limit)],
        )

    def list_by_user(self, user_id: str, limit: int = 100) -> list:
        """Newest-first report documents for one user (data-export path, capped)."""
        result = self._db.list_documents(
            REPORT_DB_ID, REPORTS_COLLECTION_ID,
            queries=[Query.equal("userId", user_id), Query.order_desc("timestamp"), Query.limit(limit)],
        )
        return result.get("documents", [])

    def list_file_urls_by_user(self, user_id: str, limit: int = 100) -> list[str]:
        """Storage file URLs on one user's reports (orphan cleanup on erasure)."""
        result = self._db.list_documents(
            REPORT_DB_ID, REPORTS_COLLECTION_ID,
            queries=[Query.equal("userId", user_id), Query.limit(limit)],
        )
        urls: list[str] = []
        for doc in result.get("documents", []):
            url = doc.get("fileUrl")
            if url:
                urls.append(url)
        return urls

    def delete_by_user(self, user_id: str, limit: int = 100) -> None:
        result = self._db.list_documents(
            REPORT_DB_ID, REPORTS_COLLECTION_ID,
            queries=[Query.equal("userId", user_id), Query.limit(limit)],
        )
        for doc in result.get("documents", []):
            self._db.delete_document(REPORT_DB_ID, REPORTS_COLLECTION_ID, doc["$id"])

    def count_grouped_by_user(self, cap: int = 1000) -> dict:
        from collections import Counter

        counts: Counter = Counter()
        offset = 0
        while offset < cap:
            result = self._db.list_documents(
                REPORT_DB_ID, REPORTS_COLLECTION_ID,
                queries=[Query.limit(min(PAGE, cap - offset)), Query.offset(offset)],
            )
            docs = result.get("documents", [])
            for doc in docs:
                value = doc.get("userId")
                if value:
                    counts[value] += 1
            if len(docs) < PAGE or offset + len(docs) >= cap:
                break
            offset += len(docs)
        return dict(counts)


# Module-level singleton (stateless)
report_repository = ReportRepository()
