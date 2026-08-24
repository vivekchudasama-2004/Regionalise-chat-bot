"""Retriever factory for the RAG pipeline."""

# Top-k retrieved chunks per RAG query. 100 was flooding the context window
# (and latency/bill) for marginal quality gain; 20 is the sweet spot for
# chunk_size=2000 with rerank-free retrieval.
RETRIEVAL_K = 20


def get_retriever():
    from health_api.db.chroma import get_vectorstore

    vectorstore = get_vectorstore()
    return vectorstore.as_retriever(search_kwargs={"k": RETRIEVAL_K})
