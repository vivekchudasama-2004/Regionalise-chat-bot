"""Retrieval: wide vector fetch → free hybrid rerank → keep the tight few.

Why: MiniLM embeddings over large chunks produce blurry vectors — a 10%-relevant
chunk scores nearly as high as a 90%-relevant one. Keyword overlap rescues
exact matches (disease names, "week 34", district names) that embedding
similarity dilutes. Pure Python, ~10ms, no new libraries.
"""
import math
import re

from health_api.db.chroma import get_vectorstore

# Fetch wide, keep few.
FETCH_K = 30        # candidates from vector search
FINAL_K = 8         # chunks actually fed to the model
COSINE_CUTOFF = 0.35  # drop everything below this raw similarity
MAX_KEYWORD_BONUS = 0.15

# Small stoplist — digits are deliberately KEPT (week numbers, case counts
# like "34" or "10 0" are exactly the distinctive terms we want to reward).
_STOPWORDS = {
    "the", "a", "an", "is", "are", "was", "were", "of", "in", "on", "for",
    "to", "and", "or", "what", "how", "when", "which", "who", "do", "does",
    "did", "with", "by", "at", "from", "about", "be", "been", "it", "its",
    "this", "that", "these", "those", "as", "at", "can", "will", "would",
}

_TOKEN_RE = re.compile(r"[a-z0-9]+")


def _tokenize(text: str) -> list[str]:
    return [t for t in _TOKEN_RE.findall(text.lower()) if t not in _STOPWORDS]


def retrieve_reranked(question: str):
    """Wide similarity search + keyword-overlap rerank + cutoff filter.

    Returns (docs, sources) — docs in final rank order; sources is a list of
    structured dicts aligned with that order:
        {"label": "Doc 1", "file": "wk34.pdf", "page": 12, "score": 0.71}
    `label` matches the [Doc N] tag the answer prompt shows the model, so
    citations in the response can be traced back to these entries.
    """
    vectorstore = get_vectorstore()
    pairs = vectorstore.similarity_search_with_score(question, k=FETCH_K)

    if not pairs:
        return [], []

    # Chroma cosine space returns DISTANCE (lower = better); convert to similarity.
    scored: list[tuple[object, float, float]] = []  # (doc, similarity, final)
    for doc, distance in pairs:
        similarity = max(0.0, 1.0 - float(distance))
        scored.append((doc, similarity, similarity))

    # --- keyword overlap bonus, weighted by term rarity across candidates ---
    query_terms = set(_tokenize(question))
    if query_terms:
        # document frequency of each query term across the candidate set
        chunk_tokens = [_tokenize(d.page_content) for d, _, _ in scored]
        n = len(chunk_tokens)
        df_counts: dict[str, int] = {}
        for tokens in chunk_tokens:
            for term in query_terms:
                if term in tokens:
                    df_counts[term] = df_counts.get(term, 0) + 1

        for i, ((doc, similarity, _), tokens) in enumerate(zip(scored, chunk_tokens)):
            token_set = set(tokens)
            weighted_hits = 0.0
            total_weight = 0.0
            for term in query_terms:
                # IDF-style rarity: a term in few chunks is more distinctive
                idf = math.log((n + 1) / (1 + df_counts.get(term, 0)))
                total_weight += idf
                if term in token_set:
                    weighted_hits += idf
            if total_weight > 0:
                overlap = weighted_hits / total_weight
                bonus = min(MAX_KEYWORD_BONUS, overlap * MAX_KEYWORD_BONUS * 2)
                scored[i] = (doc, similarity, similarity + bonus)

    # --- cutoff + final selection ---
    kept = [(doc, sim, final) for doc, sim, final in scored if sim >= COSINE_CUTOFF]
    kept.sort(key=lambda x: x[2], reverse=True)
    kept = kept[:FINAL_K]

    docs = [doc for doc, _, _ in kept]

    sources: list[dict] = []
    for rank, (doc, _, final_score) in enumerate(kept, start=1):
        meta = doc.metadata or {}
        raw_source = str(meta.get("source", ""))
        file_name = raw_source.replace("\\", "/").split("/")[-1] if raw_source else "knowledge-base"
        page = meta.get("page")
        sources.append({
            "label": f"Doc {rank}",
            "file": file_name,
            "page": int(page) + 1 if isinstance(page, (int, float)) else None,
            "score": round(final_score, 3),
        })

    return docs, sources
