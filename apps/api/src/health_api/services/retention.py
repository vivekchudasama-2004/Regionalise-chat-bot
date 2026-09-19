"""Retention schedule + pure retention helpers (COMP-H2: DPDP storage limitation).

This module is deliberately dependency-free (no Appwrite imports) so unit tests
can import it without credentials — see tests/unit/test_retention.py. All live
Appwrite calls live in repositories/; controllers orchestrate.

Schedule (mirrors docs/RETENTION.md — keep both in sync):
| data                     | retention              | purge mechanism                        |
|--------------------------|------------------------|----------------------------------------|
| OTP docs                 | 10 min (expiry)        | verify rejects expired; opportunistic  |
|                          |                        | purge on send + admin retention run    |
| TTS mp3s (/static/audio) | 1 h TTL                | opportunistic on generate + daemon     |
|                          |                        | thread (main.py)                       |
| ingest jobs              | 1 h TTL                | opportunistic sweep (ingest_jobs.py)   |
| search logs              | 90 days                | admin retention run                    |
| chats/messages/reports   | until user deletes     | self-service DELETE /api/auth/account  |
| report storage files     | until user deletes     | deleted with the owning report docs    |
| query/embedding caches   | 10 min (in-memory)     | TTL eviction, no PII at rest           |
"""
from urllib.parse import urlparse

# Days after which hospital-search analytics rows are eligible for deletion.
SEARCH_LOG_RETENTION_DAYS = 90


def extract_storage_file_id(file_url: str | None) -> str | None:
    """Pull the Appwrite file ID out of a getFileView/getFileDownload URL.

    Frontend stores ``storage.getFileView(bucket, fileId)`` URLs on report docs
    (``.../storage/buckets/{bucket}/files/{fileId}/view?...``). The backend
    needs the bare ID to delete the object on account erasure. Returns None for
    missing/unparseable URLs — callers skip those (fail-soft, never 500 the
    delete path over one bad URL).
    """
    if not file_url or not isinstance(file_url, str):
        return None
    try:
        segments = [s for s in urlparse(file_url).path.split("/") if s]
        # ... /files/<fileId>/view|download|preview
        if "files" not in segments:
            return None
        idx = segments.index("files")
        file_id = segments[idx + 1] if idx + 1 < len(segments) else ""
        return file_id or None
    except Exception:
        return None
