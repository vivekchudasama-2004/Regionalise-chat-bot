<<<<<<< HEAD
from langchain_community.document_loaders import PyPDFLoader, TextLoader
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import HuggingFaceEmbeddings
from fastapi.concurrency import run_in_threadpool
=======
>>>>>>> 4b8a18e9d754bcbcf600ee57016ff994a9322267
import os
from pathlib import Path
from typing import Optional

from langchain_community.document_loaders import PyPDFLoader, TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import HuggingFaceInferenceAPIEmbeddings

# -----------------------------
# Paths
# -----------------------------
BASE_DIR = Path(__file__).resolve().parent.parent
VECTOR_DB_DIR = os.path.join(BASE_DIR, "chroma_db")

<<<<<<< HEAD
# Top-k retrieved chunks per RAG query. 100 was flooding the context window
# (and latency/bill) for marginal quality gain; 20 is the sweet spot for
# chunk_size=2000 with rerank-free retrieval.
RETRIEVAL_K = 20


def get_vectorstore():
    return Chroma(persist_directory=VECTOR_DB_DIR, embedding_function=embeddings, collection_metadata={"hnsw:space": "cosine"})


def _ingest_blocking(file_path: str) -> int:
=======
# -----------------------------
# Lazy-load embeddings (CRITICAL for Render free tier)
# -----------------------------
_embeddings: Optional[HuggingFaceInferenceAPIEmbeddings] = None

def get_embeddings() -> HuggingFaceInferenceAPIEmbeddings:
    global _embeddings
    if _embeddings is None:
        _embeddings = HuggingFaceInferenceAPIEmbeddings(
            api_key=os.getenv("HF_API_KEY"),
            model_name="sentence-transformers/all-MiniLM-L6-v2"
        )
    return _embeddings

# -----------------------------
# Vector Store
# -----------------------------
def get_vectorstore() -> Chroma:
    return Chroma(
        persist_directory=VECTOR_DB_DIR,
        embedding_function=get_embeddings(),
        collection_metadata={"hnsw:space": "cosine"},
    )

# -----------------------------
# Document Ingestion
# -----------------------------
async def ingest_document(file_path: str) -> int:
    """
    Ingests a document into the ChromaDB vector store.
    """
>>>>>>> 4b8a18e9d754bcbcf600ee57016ff994a9322267
    if file_path.endswith(".pdf"):
        loader = PyPDFLoader(file_path)
    elif file_path.endswith(".txt"):
        loader = TextLoader(file_path)
    else:
        raise ValueError("Unsupported file type for vector ingestion")

    documents = loader.load()

    # Split text
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=2000,
        chunk_overlap=400
    )
    chunks = text_splitter.split_documents(documents)

    # Add to Vector Store
    vectorstore = get_vectorstore()
    vectorstore.add_documents(chunks)
    vectorstore.persist()

    return len(chunks)

<<<<<<< HEAD

async def ingest_document(file_path: str) -> int:
    """
    Ingests a document into the ChromaDB vector store.
    CPU/embedding-heavy work runs in the threadpool so the event loop stays responsive.
    """
    return await run_in_threadpool(_ingest_blocking, file_path)


=======
# -----------------------------
# Retriever
# -----------------------------
>>>>>>> 4b8a18e9d754bcbcf600ee57016ff994a9322267
def get_retriever():
    vectorstore = get_vectorstore()
    return vectorstore.as_retriever(search_kwargs={"k": RETRIEVAL_K})


def warmup_embeddings() -> None:
    """
    Pre-compute one embedding so the first real query doesn't pay cold-start cost.
    Intended to run in a background thread at app startup.
    """
    try:
        embeddings.embed_query("health assistant warmup")
        print("Embedding model warmed up.")
    except Exception as e:
        print(f"Embedding warmup failed (non-fatal): {e}")
