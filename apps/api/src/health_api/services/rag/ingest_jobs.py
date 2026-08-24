"""In-memory ingestion job registry.

Uploads used to block the HTTP response for the whole embed cycle (tens of
seconds for a big PDF). Now the controller enqueues a background job per file
and returns job ids immediately; admins poll /api/ingest/jobs/{id} for progress.

Per-process state — fine because BackgroundTasks run in the same worker that
accepted the request, so the id returned is always resolvable by its owner.
"""
import threading
import time
import uuid
from typing import Callable

_jobs: dict[str, dict] = {}
_lock = threading.Lock()

# Keep the last hour of finished jobs; drop anything older.
_JOB_TTL_SECONDS = 3600
_MAX_JOBS = 500


def _gc(now: float) -> None:
    """Drop expired jobs. Caller holds the lock."""
    stale = [
        jid for jid, job in _jobs.items()
        if now - job.get("updated_at", job["created_at"]) > _JOB_TTL_SECONDS
    ]
    for jid in stale:
        _jobs.pop(jid, None)
    while len(_jobs) > _MAX_JOBS:
        oldest = min(_jobs, key=lambda j: _jobs[j]["created_at"])
        _jobs.pop(oldest, None)


def create_job(filename: str) -> str:
    job_id = uuid.uuid4().hex
    with _lock:
        _gc(time.time())
        _jobs[job_id] = {
            "job_id": job_id,
            "filename": filename,
            "status": "queued",       # queued | processing | success | skipped | error
            "result": None,
            "error": None,
            "created_at": time.time(),
            "updated_at": time.time(),
        }
    return job_id


def update_job(job_id: str, status: str, result: dict | None = None, error: str | None = None) -> None:
    with _lock:
        job = _jobs.get(job_id)
        if not job:
            return
        job["status"] = status
        job["updated_at"] = time.time()
        if result is not None:
            job["result"] = result
        if error is not None:
            job["error"] = error


def get_job(job_id: str) -> dict | None:
    with _lock:
        job = _jobs.get(job_id)
        if not job:
            return None
        # Snapshot without exposing internals.
        out = {
            "job_id": job["job_id"],
            "filename": job["filename"],
            "status": job["status"],
            "created_at": job["created_at"],
        }
        if job["result"]:
            out["result"] = job["result"]
        if job["error"]:
            out["error"] = job["error"]
        return out


def run_ingest_job(
    job_id: str,
    file_path: str,
    blocking_fn: Callable[[], dict],
) -> None:
    """Wrap a blocking ingestion callable with job status transitions.

    Runs synchronously inside a FastAPI BackgroundTask (which itself executes
    after the response is sent, off the event loop when threaded).
    """
    import os

    try:
        update_job(job_id, "processing")
        outcome = blocking_fn()
        status = outcome.get("status", "success")
        if status == "skipped":
            update_job(job_id, "skipped", result=outcome)
        else:
            update_job(job_id, "success", result=outcome)
    except Exception as e:
        print(f"Ingest job {job_id} ({os.path.basename(file_path)}) failed: {e}")
        update_job(job_id, "error", error="Failed to process file")
