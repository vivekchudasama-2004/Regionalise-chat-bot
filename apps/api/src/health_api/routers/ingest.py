from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from health_api.services.rag.pipeline import ingest_document
from health_api.core.security import get_current_user, require_admin
import shutil
import os
from typing import List

router = APIRouter(dependencies=[Depends(get_current_user)])

from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = str((BASE_DIR / "data").resolve())

ALLOWED_EXTENSIONS = {"pdf", "txt", "csv"}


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


@router.post("/upload", dependencies=[Depends(require_admin)])
async def upload_document(files: List[UploadFile] = File(...)):
    """
    Upload multiple documents (PDF, TXT, CSV).
    - PDF/TXT: Ingested into Vector Store.
    - CSV: Saved for Data Analysis.
    Requires admin role.
    """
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
            # Save file locally
            with open(file_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)

            if file_extension == "csv":
                results.append({"filename": original_name, "status": "success", "type": "csv", "message": "Saved for analysis"})
            else:
                # Ingest PDF/TXT into Vector Store
                num_chunks = await ingest_document(file_path)
                results.append({"filename": original_name, "status": "success", "type": "text", "chunks": num_chunks})

        except Exception as e:
            print(f"Upload error for {original_name}: {e}")
            results.append({"filename": original_name, "status": "error", "error": "Failed to process file"})

    return {"message": f"Processed {len(files)} files", "results": results}

@router.get("/files")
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

@router.delete("/files/{filename}", dependencies=[Depends(require_admin)])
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
        return {"message": f"File {os.path.basename(file_path)} deleted successfully"}
    except Exception as e:
        print(f"Delete error for {filename}: {e}")
        raise HTTPException(status_code=500, detail="Error deleting file")
