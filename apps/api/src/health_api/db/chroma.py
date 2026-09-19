"""ChromaDB vector store (persistent, process-wide singleton).

Building `Chroma(...)` re-opens the SQLite/HNSW backing files on every call —
previously every query and every ingest paid that (~50-150ms). The instance is
now cached module-level with double-checked locking; embeddings are themselves
a singleton, so sharing one vectorstore is safe.
"""
import os
import threading
from pathlib import Path

from langchain_community.vectorstores import Chroma

BASE_DIR = Path(__file__).resolve().parents[3]  # apps/api
VECTOR_DB_DIR = os.path.join(BASE_DIR, "chroma_db")

_vectorstore: Chroma | None = None
_lock = threading.Lock()


def get_vectorstore() -> Chroma:
    """Return the shared Chroma instance, creating it once per process."""
    global _vectorstore
    if _vectorstore is None:
        with _lock:
            if _vectorstore is None:  # double-checked: only one builder wins
                from health_api.services.rag.embeddings import embeddings

                _vectorstore = Chroma(
                    persist_directory=VECTOR_DB_DIR,
                    embedding_function=embeddings,
                    collection_metadata={"hnsw:space": "cosine"},
                )
    return _vectorstore


def reset_vectorstore() -> None:
    """Drop the cached instance (tests, or after an external --clear reingest)."""
    global _vectorstore
    with _lock:
        _vectorstore = None


def ensure_vectorstore_seeded() -> None:
    """Startup hook for ephemeral disks (Render free tier, DEBT-ARCH-04).

    If the Chroma collection is empty at boot:
    - when CHROMA_SNAPSHOT_URL is set, download + extract a compressed
      snapshot into VECTOR_DB_DIR and reset the singleton;
    - otherwise log a loud warning so RAG degrades visibly, never silently.
    Safe to run in a background thread; never raises.
    """
    try:
        store = get_vectorstore()
        try:
            count = store._collection.count()
        except Exception:
            count = -1
        if count and count > 0:
            return
        snapshot_url = os.environ.get("CHROMA_SNAPSHOT_URL", "").strip()
        if not snapshot_url:
            print(
                "Chroma collection is empty and CHROMA_SNAPSHOT_URL is unset — "
                "RAG will return no citations until documents are ingested. "
                "Set CHROMA_SNAPSHOT_URL to a .tar.gz snapshot or run reingest."
            )
            return
        import tarfile
        import tempfile
        import urllib.request

        print(f"Chroma empty — restoring snapshot from {snapshot_url[:60]}…")
        os.makedirs(VECTOR_DB_DIR, exist_ok=True)
        with tempfile.NamedTemporaryFile(suffix=".tar.gz", delete=False) as tmp:
            tmp_path = tmp.name
        try:
            urllib.request.urlretrieve(snapshot_url, tmp_path)
            with tarfile.open(tmp_path, "r:gz") as tar:
                tar.extractall(path=VECTOR_DB_DIR)
        finally:
            try:
                os.unlink(tmp_path)
            except Exception:
                pass
        reset_vectorstore()
        print("Chroma snapshot restored.")
    except Exception as e:
        print(f"Chroma seed check failed (non-fatal): {e}")
