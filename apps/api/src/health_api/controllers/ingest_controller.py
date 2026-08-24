from fastapi import UploadFile, File, HTTPException, BackgroundTasks
from fastapi.concurrency import run_in_threadpool
from health_api.services.rag.pipeline import ingest_document_sync
from health_api.services.rag import ingest_state
from health_api.services.rag import ingest_jobs
import shutil
import os
from typing import List


from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = str((BASE_DIR / "data").resolve())

ALLOWED_EXTENSIONS = {"pdf", "txt", "csv"}

# Reject oversized files BEFORE writing them to disk — protects the disk from
# a multi-GB body and the embedding pipeline from pathological inputs.
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB

# Stream in 1MB chunks so the size cap holds even when file.size is missing.
_COPY_CHUNK = 1 << 20


def _sniff_content(file_path: str, extension: str) -> bool:
    """Magic-byte / content check so a renamed payload can't pass as .pdf/.txt.

    - PDF must start with '%PDF-'
    - TXT/CSV must decode as UTF-8 (with NUL-byte rejection to catch binaries)
    """
    try:
        if extension == "pdf":
            with open(file_path, "rb") as f:
                return f.read(5) == b"%PDF-"

        # Text formats: reject NULs, then require decodable text.
        size = os.path.getsize(file_path)
        with open(file_path, "rb") as f:
            sample = f.read(min(size, 1 << 20))  # first 1MB is enough
        if b"\x00" in sample:
            return False
        try:
            sample.decode("utf-8")
            return True
        except UnicodeDecodeError:
            return False
    except OSError:
        return False


def _save_with_cap(upload_file: UploadFile, file_path: str) -> int:
    """Stream the upload to disk enforcing MAX_UPLOAD_BYTES.

    Returns bytes written; raises HTTP 413 past the cap (partial file removed).
    """
    written = 0
    try:
        with open(file_path, "wb") as buffer:
            while True:
                chunk = upload_file.file.read(_COPY_CHUNK)
                if not chunk:
                    break
                written += len(chunk)
                if written > MAX_UPLOAD_BYTES:
                    raise HTTPException(status_code=413, detail="File exceeds 10 MB limit")
                buffer.write(chunk)
    except HTTPException:
        _remove_quiet(file_path)
        raise
    except Exception:
        _remove_quiet(file_path)
        raise
    return written


def _remove_quiet(path: str) -> None:
    try:
        if os.path.exists(path):
            os.remove(path)
    except OSError:
        pass


def _ingest_with_dedup(file_path: str) -> dict:
    """Blocking dedup gate around ingestion (runs off the event loop).

    sha256(file bytes) vs. the sidecar map:
    - identical  → skip entirely (no embedding cost, no duplicate chunks)
    - changed/new → purge existing chunks for this filename, ingest fresh,
      record the new hash. Purging on first-seen too is deliberate: it also
      cleans up legacy duplicates created before the sidecar existed.
    """
    filename = os.path.basename(file_path)
    digest = ingest_state.file_sha256(file_path)

    if ingest_state.load_hashes().get(filename) == digest:
        return {"status": "skipped", "reason": "Identical copy already ingested"}

    ingest_state.purge_file_chunks(filename)
    num_chunks = ingest_document_sync(file_path)

    hashes = ingest_state.load_hashes()
    hashes[filename] = digest
    ingest_state.save_hashes(hashes)
    return {"status": "success", "chunks": num_chunks}


def _safe_join(directory: str, filename: str) -> str:
    """
    Join a client-supplied filename onto a directory safely.

    Strips any directory components, rejects hidden/relative names, and
    verifies the resolved path stays inside `directory` (path-traversal guard).
    """
    if not filename or "\x00" in filename:
        raise HTTPException(status_code=400, detail="Invalid file name")

    name = os.path.basename(filename.replace("\\", "/"))
    if not name or name in {".", ".."} or name.startswith("."):
        raise HTTPException(status_code=400, detail="Invalid file name")

    base_abs = os.path.abspath(directory)
    path = os.path.abspath(os.path.join(base_abs, name))
    if not path.startswith(base_abs + os.sep):
        raise HTTPException(status_code=400, detail="Invalid file path")
    return path


async def upload_document(
    files: List[UploadFile] = File(...),
    background_tasks: BackgroundTasks = None,
):
    """
    Upload multiple documents (PDF, TXT, CSV). Requires admin role.
    - PDF/TXT: enqueued into the vector store as background jobs.
    - CSV: saved immediately for data analysis.

    Returns job ids right away; poll GET /api/ingest/jobs/{job_id} for status.
    """
    if background_tasks is None:  # direct/test invocation without DI
        background_tasks = BackgroundTasks()

    if not os.path.exists(UPLOAD_DIR):
        os.makedirs(UPLOAD_DIR)

    results = []

    for file in files:
        original_name = file.filename or ""
        file_extension = original_name.split(".")[-1].lower() if "." in original_name else ""

        if file_extension not in ALLOWED_EXTENSIONS:
            results.append({"filename": original_name, "status": "skipped", "reason": "Unsupported file type"})
            continue

        try:
            file_path = _safe_join(UPLOAD_DIR, original_name)
        except HTTPException as exc:
            results.append({"filename": original_name, "status": "skipped", "reason": exc.detail})
            continue

        try:
            # Cheap pre-check before touching disk (SpoolingFile reports size
            # once the form is parsed; absent on some clients → chunk cap still applies).
            if getattr(file, "size", None) and file.size > MAX_UPLOAD_BYTES:
                results.append({"filename": original_name, "status": "skipped", "reason": "File exceeds 10 MB limit"})
                continue

            _save_with_cap(file, file_path)

            # Content sniffing: a renamed .exe must not become knowledge-base.pdf
            if not _sniff_content(file_path, file_extension):
                _remove_quiet(file_path)
                results.append({"filename": original_name, "status": "skipped", "reason": "File content does not match its extension"})
                continue

            if file_extension == "csv":
                results.append({"filename": original_name, "status": "success", "type": "csv", "message": "Saved for analysis"})
                continue

            # PDF/TXT → background ingestion job; response returns immediately.
            job_id = ingest_jobs.create_job(os.path.basename(file_path))
            background_tasks.add_task(
                ingest_jobs.run_ingest_job,
                job_id,
                file_path,
                lambda p=file_path: _ingest_with_dedup(p),
            )
            results.append({
                "filename": original_name,
                "status": "queued",
                "type": "text",
                "job_id": job_id,
            })

        except HTTPException as exc:
            results.append({"filename": original_name, "status": "skipped", "reason": exc.detail})
        except Exception as e:
            print(f"Upload error for {original_name}: {e}")
            results.append({"filename": original_name, "status": "error", "error": "Failed to process file"})

    return {"message": f"Queued {len(files)} files", "results": results}

async def get_job_status(job_id: str):
    """Poll an ingestion job created by /upload."""
    job = ingest_jobs.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Unknown job id")
    return job

async def list_files():
    """List all uploaded files."""
    if not os.path.exists(UPLOAD_DIR):
        return []

    files = []
    base_abs = os.path.abspath(UPLOAD_DIR)
    for filename in os.listdir(UPLOAD_DIR):
        if filename.startswith(".") or "\x00" in filename:
            continue
        file_path = os.path.abspath(os.path.join(base_abs, filename))
        if not file_path.startswith(base_abs + os.sep):
            continue
        if os.path.isfile(file_path):
            stats = os.stat(file_path)
            files.append({
                "name": filename,
                "size": stats.st_size,
                "type": filename.split(".")[-1].lower()
            })
    return files

async def delete_file(filename: str):
    """Delete an uploaded file. Requires admin role."""
    try:
        file_path = _safe_join(UPLOAD_DIR, filename)
    except HTTPException:
        raise HTTPException(status_code=404, detail="File not found")

    if not os.path.isfile(file_path):
        raise HTTPException(status_code=404, detail="File not found")

    try:
        os.remove(file_path)
        # Remove the file's vectors and hash entry so a future re-upload of the
        # same name ingests cleanly instead of colliding with stale state.
        await run_in_threadpool(ingest_state.purge_file_chunks, os.path.basename(file_path))
        ingest_state.forget_file(os.path.basename(file_path))
        return {"message": f"File {os.path.basename(file_path)} deleted successfully"}
    except Exception as e:
        print(f"Delete error for {filename}: {e}")
        raise HTTPException(status_code=500, detail="Error deleting file")
