"""Manual RAG query flow — condense → retrieve → answer (streamed).

Replaces ConversationalRetrievalChain so we control every LLM call:

  1. condense  — ONLY runs when history is non-empty (first messages of a
                 session — most traffic — cost ONE llm call total)
  2. retrieve  — vector search, no LLM
  3. answer    — streamed token-by-token via astream

The old chain ran its hidden "condense question" step unconditionally and
buffered the full answer before responding.
"""
import asyncio
from typing import AsyncGenerator

from fastapi.concurrency import run_in_threadpool

from health_api.services.llm.client import get_chat_llm
from health_api.services.rag.retriever import retrieve_reranked

# Condensing turns a follow-up ("aur bhi batao") into a standalone question
# using recent history. Runs ONLY when history exists.
CONDENSE_PROMPT = """Given the chat history and a follow-up question, rewrite the follow-up as a standalone question that makes sense without the history.

Rules:
- Keep the original language of the question.
- Do NOT answer the question — only rewrite it.
- If it is already standalone, return it unchanged.
- Output ONLY the rewritten question.

Chat History (most recent last):
{history}

Follow-up question: {question}

Standalone question:"""

_ANSWER_PREAMBLE = """You are a helpful medical AI assistant. Use the following pieces of context to answer the user's question.

RESTRICT YOUR DOMAIN:
1. You SHOULD answer questions related to health, diseases, medical conditions, outbreaks, and hospitals.
2. If the user asks about a clearly NON-MEDICAL topic (e.g., "what is love", "describe a bike", "jokes", "coding"), you MUST reply with: "I am a health assistant and can only help with medical or health-related queries."

GROUNDING POLICY (two tiers — follow exactly):
1. **Document-specific facts** (case counts, death counts, week numbers, outbreak locations, surveillance statistics): answer ONLY from the provided context. If the context does not contain the answer, reply exactly: "This information is not available in the uploaded health documents." NEVER invent or estimate these numbers.
2. **General medical education** (symptoms, causes, transmission, prevention, treatment explanations): you may use your general medical knowledge, but always label the source of your answer:
   - Start with "From the documents:" when the answer comes from the context.
   - Start with "General medical information:" when it comes from your own knowledge.

IMPORTANT:
- Interpret minor spelling mistakes in the question silently; never comment on or correct them.
- **MANDATORY:** If the context mentions **dates, months, or weeks**, you **MUST** include them.
- **PDF Parsing:** The context comes from PDFs. Text may be split across lines (e.g., "16-10-\\n2025"). **Join lines** to make sense of them.
- **Data Inference:** Numbers after a disease name (e.g., "Fever 10 0") usually mean **Cases** and **Deaths**. Use the first number as "Cases".
- **STRICT RULE:** If listing multiple outbreaks/events, use a compact **Markdown Table**: `| ID | Disease | Loc | Cases | Date |` with dd/mm dates.
"""

_DETAILED_SECTION = """- Provide DETAILED and COMPREHENSIVE answers.
- **FORMATTING IS CRITICAL:**
    - Use **## Headers** for main sections and **### Sub-headers** for details.
    - Use **Bullet points** for lists and **Bold** for key terms.
    - Use **Emojis** to make it visually appealing.
"""

_CONCISE_SECTION = """- Keep your answer **CONCISE and TO THE POINT**.
- Provide a direct summary; avoid excessive headers or emojis.
"""

_ANSWER_FOOTER = """

Context:
{context}

Question: {question}

Answer:"""


def _build_answer_prompt(question: str, context: str, detailed: bool) -> str:
    body = _DETAILED_SECTION if detailed else _CONCISE_SECTION
    return _ANSWER_PREAMBLE + body + _ANSWER_FOOTER.format(context=context, question=question)


def _format_history(history: list[dict], max_turns: int = 6) -> str:
    """Flatten recent history into a compact transcript."""
    recent = [m for m in history if m.get("content")][-max_turns:]
    return "\n".join(f"{m.get('role', 'user')}: {m['content']}" for m in recent)


async def condense_question(question: str, history: list[dict]) -> str:
    """Rewrite a follow-up into a standalone question.

    Returns the original question untouched when there is no history —
    zero LLM cost for first messages.
    """
    if not history:
        return question

    try:
        llm = get_chat_llm(temperature=0)
        prompt = CONDENSE_PROMPT.format(history=_format_history(history), question=question)
        response = await run_in_threadpool(llm.invoke, prompt)
        condensed = (response.content or "").strip()
        if condensed:
            return condensed
    except Exception as e:
        print(f"Condense failed (falling back to raw question): {e}")
    return question


async def retrieve(question: str):
    """Hybrid retrieval: wide vector fetch → keyword rerank → cutoff filter.

    Returns (docs, human-readable sources).
    """
    return await run_in_threadpool(retrieve_reranked, question)


async def stream_answer(
    question: str,
    docs: list,
    detailed: bool = False,
) -> AsyncGenerator[str, None]:
    """Yield answer tokens as they are generated."""
    context = "\n\n".join(doc.page_content for doc in docs)
    prompt = _build_answer_prompt(question, context, detailed)
    llm = get_chat_llm(temperature=0.3)

    async for chunk in llm.astream(prompt):
        if chunk.content:
            yield chunk.content


async def answer_once(question: str, docs: list, detailed: bool = False) -> str:
    """Non-streaming variant (used when stream=False and for tests)."""
    context = "\n\n".join(doc.page_content for doc in docs)
    prompt = _build_answer_prompt(question, context, detailed)
    llm = get_chat_llm(temperature=0.3)
    response = await llm.ainvoke(prompt)
    return response.content
