"""OTP repository — hashed verification codes."""
from appwrite.query import Query

from health_api.entities.otp import OTP_COLLECTION_ID
from health_api.services.appwrite.client import databases, CHAT_DB_ID


class OtpRepository:
    def __init__(self):
        self._db = databases

    def create(self, email: str, otp_hash: str, expires_at: str) -> dict:
        from appwrite.id import ID

        return self._db.create_document(
            database_id=CHAT_DB_ID,
            collection_id=OTP_COLLECTION_ID,
            document_id=ID.unique(),
            data={
                "email": email,
                "otp": otp_hash,
                "expiresAt": expires_at,
                "isUsed": False,
            },
        )

    def latest_unused(self, email: str, limit: int = 5) -> list[dict]:
        result = self._db.list_documents(
            CHAT_DB_ID, OTP_COLLECTION_ID,
            queries=[
                Query.equal("email", email),
                Query.equal("isUsed", False),
                Query.order_desc("$createdAt"),
                Query.limit(limit),
            ],
        )
        return result.get("documents", [])

    def mark_used(self, document_id: str) -> None:
        self._db.update_document(
            CHAT_DB_ID, OTP_COLLECTION_ID, document_id,
            data={"isUsed": True},
        )

    def purge_expired(self, email: str, now_iso: str, limit: int = 100) -> int:
        """Delete expired OTP docs for one email (retention: no stale codes).

        Called opportunistically on send (bounded to the account's own rows)
        and from the admin retention run. Never raises — cleanup must not fail
        the OTP send path.
        """
        try:
            result = self._db.list_documents(
                CHAT_DB_ID, OTP_COLLECTION_ID,
                queries=[
                    Query.equal("email", email),
                    Query.less_than("expiresAt", now_iso),
                    Query.limit(limit),
                ],
            )
            docs = result.get("documents", [])
            for doc in docs:
                self._db.delete_document(CHAT_DB_ID, OTP_COLLECTION_ID, doc["$id"])
            return len(docs)
        except Exception:
            return 0


# Module-level singleton (stateless)
otp_repository = OtpRepository()
