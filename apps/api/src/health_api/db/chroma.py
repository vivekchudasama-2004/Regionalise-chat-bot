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
