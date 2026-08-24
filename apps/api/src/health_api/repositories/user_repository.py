"""User repository — Appwrite Auth user operations."""
from appwrite.query import Query

from health_api.entities.user import UserEntity, to_public_user
from health_api.services.appwrite.client import users_service


class UserRepository:
    def __init__(self):
        self._users = users_service

    def list(self, limit: int = 10, offset: int = 0, registered_after: str | None = None) -> list[dict]:
        queries = [Query.order_desc("registration"), Query.limit(limit)]
        if offset:
            queries.append(Query.offset(offset))
        if registered_after:
            queries.append(Query.greater_than("registration", registered_after))
        result = self._users.list(queries=queries)
        return result.get("users", [])

    def count(self) -> int:
        result = self._users.list(queries=[Query.limit(1)])
        return result.get("total", 0)

    def find_by_email(self, email: str) -> UserEntity | None:
        result = self._users.list(queries=[Query.equal("email", email)])
        users = result.get("users", [])
        return users[0] if users else None

    def exists(self, email: str) -> bool:
        return self.find_by_email(email) is not None

    def create(self, email: str, password: str, name: str) -> dict:
        from appwrite.id import ID

        return self._users.create(user_id=ID.unique(), email=email, password=password, name=name)

    def update_prefs(self, user_id: str, prefs: dict) -> None:
        self._users.update_prefs(user_id=user_id, prefs=prefs)

    def delete(self, user_id: str) -> None:
        self._users.delete(user_id)

    # --- response shaping ---

    @staticmethod
    def to_public(raw: dict) -> dict:
        return to_public_user(raw)


# Module-level singleton (stateless)
user_repository = UserRepository()
