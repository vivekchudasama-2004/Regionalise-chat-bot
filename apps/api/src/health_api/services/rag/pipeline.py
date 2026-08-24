"""Document ingestion pipeline (load → split → embed → store)."""
from fastapi.concurrency import run_in_threadpool
from langchain_community.document_loaders import PyPDFLoader, TextLoader
from langchain.text_splitter import RecursiveCharacterTextSplitter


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
    from health_api.db.chroma import get_vectorstore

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
