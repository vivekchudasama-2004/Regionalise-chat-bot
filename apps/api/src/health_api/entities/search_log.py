"""SearchLog entity — hospital search analytics."""
from typing import TypedDict

SEARCH_LOGS_COLLECTION_ID = "search_logs"

SearchLogEntity = TypedDict(
    "SearchLogEntity",
    {"$id": str, "query": str, "city": str, "timestamp": str, "lat": float, "lng": float, "user_id": str},
    total=False,
)
