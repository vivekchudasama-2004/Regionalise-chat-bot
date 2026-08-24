"""ChromaDB vector store (persistent)."""
import os
from pathlib import Path

from langchain_community.vectorstores import Chroma

BASE_DIR = Path(__file__).resolve().parents[3]  # apps/api
VECTOR_DB_DIR = os.path.join(BASE_DIR, "chroma_db")


def get_vectorstore():
    from health_api.services.rag.embeddings import embeddings

    return Chroma(
        persist_directory=VECTOR_DB_DIR,
        embedding_function=embeddings,
        collection_metadata={"hnsw:space": "cosine"},
    )
