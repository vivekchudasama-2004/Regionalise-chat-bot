"""Embedding model (loaded once per process).

EMBEDDING_MODEL env selects the model. Defaults to all-MiniLM-L6-v2 (fast,
already-indexed corpus). Better medical-vocabulary options:

  - BAAI/bge-small-en-v1.5        local, free/offline, stronger recall
  - nvidia/nv-embedqa-e5-v5       via NIM once integrated (network latency)

Switching models changes the vector space — a FULL reingestion is required
(reingest_documents.py --clear), otherwise old and new vectors don't match.
"""
import os

from langchain_community.embeddings import HuggingFaceEmbeddings

DEFAULT_EMBEDDING_MODEL = "all-MiniLM-L6-v2"


def embedding_model_name() -> str:
    return (os.getenv("EMBEDDING_MODEL") or DEFAULT_EMBEDDING_MODEL).strip()


# Use local embeddings to avoid API rate limits
embeddings = HuggingFaceEmbeddings(model_name=embedding_model_name())

# Set True by warmup_embeddings(); /health reads it instead of paying a
# cold-start embed just to answer "are the embeddings ready?".
warm = False


def warmup_embeddings() -> None:
    """Pre-compute one embedding so the first real query skips cold-start cost."""
    global warm
    try:
        embeddings.embed_query("health assistant warmup")
        warm = True
        print(f"Embedding model warmed up ({embedding_model_name()}).")
    except Exception as e:
        print(f"Embedding warmup failed (non-fatal): {e}")
