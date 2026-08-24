"""Report entity — analyzed medical report records."""
from typing import TypedDict

REPORT_DB_ID = "693718fa0035792b67ac"
REPORTS_COLLECTION_ID = "reports"

ReportEntity = TypedDict(
    "ReportEntity",
    {
        "$id": str,
        "userId": str,
        "fileUrl": str,
        "analysis": str,
        "type": str,
        "title": str,
        "timestamp": str,
        "reportId": int,
        "status": str,
        "submittedBy": int,
        "description": str,
        "resolvedBy": str,
        "relatedChatId": str,
    },
    total=False,
)
