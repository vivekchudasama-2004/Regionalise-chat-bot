"""Ingestion dedup state: sha256(file bytes) → clean filename map, kept as a
small JSON sidecar next to chroma_db.

Re-uploading the same PDF used to duplicate every chunk, polluting retrieval
forever. Now: identical hash → skip ingestion; changed hash → purge the old
chunks (filtered by source metadata) before re-ingesting.
"""
import hashlib
import json
from pathlib import Path

from health_api.db.chroma import VECTOR_DB_DIR

SIDECAR_PATH = Path(VECTOR_DB_DIR) / "ingested_files.json"


def file_sha256(path: str) -> str:
    """Stream a file through sha256 (constant memory for large PDFs)."""
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def load_hashes() -> dict[str, str]:
    try:
        data = json.loads(SIDECAR_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def save_hashes(hashes: dict[str, str]) -> None:
    SIDECAR_PATH.parent.mkdir(parents=True, exist_ok=True)
    SIDECAR_PATH.write_text(json.dumps(hashes, indent=2, sort_keys=True), encoding="utf-8")


def forget_file(filename: str) -> None:
    hashes = load_hashes()
    if filename in hashes:
        del hashes[filename]
        save_hashes(hashes)


def purge_file_chunks(filename: str) -> bool:
    """Delete every vector whose source metadata == clean filename.

    Uses the same normalized value pipeline._normalize_metadata stores, so a
    re-upload of a changed file replaces its chunks instead of duplicating them.
    """
    from health_api.db.chroma import get_vectorstore

    try:
        get_vectorstore()._collection.delete(where={"source": filename})
        return True
    except Exception as e:
        print(f"Chunk purge failed for {filename}: {e}")
        return False
