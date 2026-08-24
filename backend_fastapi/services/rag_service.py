from langchain_community.document_loaders import PyPDFLoader, TextLoader
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import HuggingFaceEmbeddings
from fastapi.concurrency import run_in_threadpool
import os

# Initialize Vector Store
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
VECTOR_DB_DIR = os.path.join(BASE_DIR, "chroma_db")
# Use local embeddings to avoid API rate limits
embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")

# Top-k retrieved chunks per RAG query. 100 was flooding the context window
# (and latency/bill) for marginal quality gain; 20 is the sweet spot for
# chunk_size=2000 with rerank-free retrieval.
RETRIEVAL_K = 20


def get_vectorstore():
    return Chroma(persist_directory=VECTOR_DB_DIR, embedding_function=embeddings, collection_metadata={"hnsw:space": "cosine"})


def _ingest_blocking(file_path: str) -> int:
    if file_path.endswith(".pdf"):
        loader = PyPDFLoader(file_path)
    elif file_path.endswith(".txt"):
        loader = TextLoader(file_path)
    else:
        raise ValueError("Unsupported file type for vector ingestion")

    documents = loader.load()

    # Split text
    text_splitter = RecursiveCharacterTextSplitter(chunk_size=2000, chunk_overlap=400)
    chunks = text_splitter.split_documents(documents)

    # Add to Vector Store
    vectorstore = get_vectorstore()
    vectorstore.add_documents(chunks)
    vectorstore.persist()

    return len(chunks)


async def ingest_document(file_path: str) -> int:
    """
    Ingests a document into the ChromaDB vector store.
    CPU/embedding-heavy work runs in the threadpool so the event loop stays responsive.
    """
    return await run_in_threadpool(_ingest_blocking, file_path)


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
