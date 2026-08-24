"""Embedding model (loaded once per process)."""
from langchain_community.embeddings import HuggingFaceEmbeddings

# Use local embeddings to avoid API rate limits
embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")


def warmup_embeddings() -> None:
    """Pre-compute one embedding so the first real query skips cold-start cost."""
    try:
        embeddings.embed_query("health assistant warmup")
        print("Embedding model warmed up.")
    except Exception as e:
        print(f"Embedding warmup failed (non-fatal): {e}")
