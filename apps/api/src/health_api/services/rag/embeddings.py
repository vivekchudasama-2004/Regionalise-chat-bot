"""Embedding model (loaded lazily, once per process).

Two backends, picked by EMBEDDING_PROVIDER:

  - local (default): HuggingFaceEmbeddings (sentence-transformers/torch).
    Free/offline; needs ~400MB RAM per worker — fine locally, OOMs small
    cloud instances (Render free = 512MB).

  - nim: NVIDIA NIM hosted embeddings via the OpenAI-compatible endpoint
    (uses NIM_API_KEY/NIM_BASE_URL, already configured for the LLM).
    No torch in memory; recommended on Render free tier with
    EMBEDDING_MODEL=nvidia/nv-embedqa-e5-v5.

Switching models changes the vector space — a FULL reingestion is required
(reingest_documents.py --clear), otherwise old and new vectors don't match.
"""
import os
import threading

DEFAULT_EMBEDDING_MODEL = "all-MiniLM-L6-v2"
DEFAULT_NIM_EMBEDDING_MODEL = "nvidia/nv-embedqa-e5-v5"

_lock = threading.Lock()
_instance = None

# Set True by warmup_embeddings(); /health reads it instead of paying a
# cold-start embed just to answer "are the embeddings ready?".
warm = False


def embedding_provider() -> str:
    """'nim' (hosted) or 'local' (default, sentence-transformers)."""
    return (os.getenv("EMBEDDING_PROVIDER") or "local").strip().lower()


def embedding_model_name() -> str:
    model = (os.getenv("EMBEDDING_MODEL") or "").strip()
    if model:
        return model
    return DEFAULT_NIM_EMBEDDING_MODEL if embedding_provider() == "nim" else DEFAULT_EMBEDDING_MODEL


def _build():
    if embedding_provider() == "nim":
        # Imported lazily so local setups never pay the import cost.
        from langchain_openai import OpenAIEmbeddings

        api_key = os.getenv("NIM_API_KEY")
        if not api_key:
            raise RuntimeError("EMBEDDING_PROVIDER=nim requires NIM_API_KEY.")
        base_url = os.getenv("NIM_BASE_URL") or "https://integrate.api.nvidia.com/v1"
        return OpenAIEmbeddings(
            model=embedding_model_name(),
            openai_api_key=api_key,
            openai_api_base=base_url,
            # Send raw strings: tiktoken token-chunking is OpenAI-specific and
            # breaks third-party OpenAI-compatible endpoints like NIM.
            check_embedding_ctx_length=False,
        )

    from langchain_community.embeddings import HuggingFaceEmbeddings

    return HuggingFaceEmbeddings(model_name=embedding_model_name())


def get_embeddings():
    """Return the process-wide embedding singleton (built on first use)."""
    global _instance
    if _instance is None:
        with _lock:
            if _instance is None:
                _instance = _build()
    return _instance


def __getattr__(name):
    # PEP 562: `from ...embeddings import embeddings` keeps working but only
    # builds/loads the backend when actually accessed.
    if name == "embeddings":
        return get_embeddings()
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def warmup_embeddings() -> None:
    """Pre-compute one embedding so the first real query skips cold-start cost."""
    global warm
    try:
        get_embeddings().embed_query("health assistant warmup")
        warm = True
        print(
            f"Embedding model warmed up ({embedding_model_name()} "
            f"via {embedding_provider()})."
        )
    except Exception as e:
        print(f"Embedding warmup failed (non-fatal): {e}")
