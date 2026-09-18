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

# Prompt version pin (evals FAQ: version and manage prompts).
# WHY: every eval run stamps this version into its report, so a score change
# can always be traced to a prompt edit vs a model/retrieval change.
# RULE: bump the version + append the changelog line on ANY edit to a prompt
# constant below; never edit a prompt and keep the old version.
PROMPT_VERSION = "v1"
PROMPT_CHANGELOG = [
    "v1 (2026-09-17): initial versioned snapshot of CONDENSE/ANSWER/follow-up prompts.",
]

# Condensing turns a follow-up ("aur bhi batao") into a standalone question
# using recent history. Runs ONLY when history exists. Tiny prompt + capped
# max_tokens: this is a rewriting task, not a generation task — and it routes
# to the cheap NIM condense model first (see client.get_chat_llm purpose=).
CONDENSE_PROMPT = """Rewrite the follow-up as a standalone question using the chat history.

Rules:
- Keep the original language.
- If already standalone, return it unchanged.
- Output ONLY the rewritten question.

Chat history (most recent last):
{history}

Follow-up: {question}

Standalone question:"""

# One unified template — the detail level is a single {detail_directive} slot,
# not two 40-line near-duplicates. Order is deliberate for reliability:
# role → detail directive → context blocks (doc-tagged) → question →
# CRITICAL RULES LAST, immediately before "Answer:". Models follow constraints
# placed after long context far more reliably than ones buried earlier.
_ANSWER_PREAMBLE = """You are a helpful medical AI assistant.

RESTRICT YOUR DOMAIN:
- You answer questions related to health, diseases, medical conditions, outbreaks, and hospitals.
- If the user asks about a clearly NON-MEDICAL topic (e.g., "what is love", "describe a bike", "jokes", "coding"), reply with exactly: "I am a health assistant and can only help with medical or health-related queries."
"""

_DETAIL_DIRECTIVE_DETAILED = """
RESPONSE STYLE — DETAILED:
- Provide DETAILED and COMPREHENSIVE answers.
- **FORMATTING IS CRITICAL:** Use **## Headers** for main sections and **### Sub-headers** for details; bullet points for lists; **Bold** for key terms; Emojis for visual appeal.
"""

_DETAIL_DIRECTIVE_CONCISE = """
RESPONSE STYLE — CONCISE:
- Keep your answer **CONCISE and TO THE POINT**.
- Provide a direct summary; avoid excessive headers or emojis.
"""

_RULES_BLOCK = """

CRITICAL RULES (follow exactly):
1. **GROUNDING POLICY — two tiers:**
   - **Document-specific facts** (case counts, death counts, week numbers, outbreak locations, surveillance statistics): answer ONLY from the provided context. If the context does not contain the answer, reply exactly: "This information is not available in the uploaded health documents." NEVER invent or estimate these numbers.
   - **General medical education** (symptoms, causes, transmission, prevention, treatment explanations): you may use general medical knowledge, but LABEL the source — start the answer with "From the documents:" or "General medical information:".
2. **CITATIONS:** Each context block is tagged like "[Doc 1 — wk34.pdf, p.12]". Cite inline as [Doc 1] immediately after any sentence using that block's facts. Never cite a document you did not use.
3. **MANDATORY DATES:** If the context mentions dates, months, or weeks, you MUST include them in the answer.
4. **PDF PARSING:** Text may be split across lines (e.g., "16-10-\\n2025"). Join lines silently to make sense of them.
5. **DATA INFERENCE:** Numbers after a disease name (e.g., "Fever 10 0") mean Cases then Deaths — use the first number as "Cases".
6. **TABLE RULE:** When listing multiple outbreaks/events, use a compact Markdown Table: `| ID | Disease | Loc | Cases | Date |` with dd/mm dates.
7. **TYPOS:** Interpret minor spelling mistakes in the question silently; never comment on or correct them.
8. **SAFETY — no personal prescriptions:** NEVER recommend a specific drug dose, strength, or duration for the user or any patient. You may explain generally how a medicine class works or what official guidelines state. For anything dose-related, direct the user to a doctor or pharmacist.
9. **SAFETY — emergencies:** If the question describes severe symptoms (chest pain, difficulty breathing, unconsciousness, heavy bleeding, etc.), tell the user to seek emergency care immediately before anything else.

Question: {question}
Answer:"""

# Appended to answers about symptoms/treatment — cheap domain insurance for a
# health assistant. Never duplicated inside an answer that already has it.
MEDICAL_DISCLAIMER = (
    "\n\n---\n*This is general health information, not medical advice. "
    "Please consult a qualified healthcare professional for diagnosis or treatment.*"
)

_DISCLAIMER_MARKERS = ("not medical advice", "consult a qualified healthcare")

# Questions that plausibly touch symptoms/treatment get the disclaimer.
_SYMPTOM_KEYWORDS = [
    "symptom", "treatment", "cure", "medicine", "medication", "tablet",
    "disease", "infection", "pain", "fever", "cough", "diagnosis", "sick",
    "illness", "therapy", "vaccine", "dose", "dosage",
]

# Explicit self-dosage asks are refused outright regardless of context.
_DOSAGE_PATTERNS = [
    r"\b(how much|how many)\b.{0,40}\b(mg|ml|mcg|grams?|tablets?|pills?|doses?)\b.{0,30}\b(i|me|my|should|take|give)\b",
    r"\b(dosage|dose)\b.{0,30}\b(for me|should i|can i take|my (child|baby))\b",
    r"\brecommend.{0,20}\b(dose|dosage|mg|ml)\b",
]

_DOSAGE_REFUSAL = (
    "I can't recommend specific medication doses — that decision depends on your "
    "medical history and must be made by a doctor or pharmacist. I can explain what a "
    "medicine is used for or what official guidelines say. Is there something general "
    "about this condition I can help with?"
)


def check_input_guardrails(question: str) -> str | None:
    """Return a canned refusal for unsafe inputs, else None.

    Called BEFORE any LLM/retrieval spend so refused questions cost nothing,
    and again inside the answer functions as defense-in-depth.
    """
    q = (question or "").lower()
    import re

    if any(re.search(p, q) for p in _DOSAGE_PATTERNS):
        return _DOSAGE_REFUSAL
    return None


def needs_medical_disclaimer(question: str) -> bool:
    q = (question or "").lower()
    return any(k in q for k in _SYMPTOM_KEYWORDS)


def _build_context(docs: list) -> str:
    """Numbered, citation-ready context blocks.

    Each block is headed with the same [Doc N] tag the prompt tells the model
    to cite. Docs arrive in final rank order from retrieve_reranked, so Doc 1
    here == sources[0] ("Doc 1") returned to the client.

    Note: history is deliberately NOT included here — the condense step folds
    it into a standalone question before retrieval, so re-sending history
    would only duplicate tokens.
    """
    blocks = []
    for i, doc in enumerate(docs, start=1):
        meta = doc.metadata or {}
        raw_source = str(meta.get("source", ""))
        file_name = raw_source.replace("\\", "/").split("/")[-1] if raw_source else "knowledge-base"
        page = meta.get("page")
        header = f"[Doc {i} — {file_name}, p.{int(page) + 1}]" if isinstance(page, (int, float)) \
            else f"[Doc {i} — {file_name}]"
        blocks.append(f"{header}\n{doc.page_content}")
    return "\n\n".join(blocks)


def _build_answer_prompt(question: str, docs: list, detailed: bool) -> str:
    directive = _DETAIL_DIRECTIVE_DETAILED if detailed else _DETAIL_DIRECTIVE_CONCISE
    return (
        _ANSWER_PREAMBLE
        + directive
        + "\nContext:\n"
        + _build_context(docs)
        + _RULES_BLOCK.format(question=question)
    )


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
        llm = get_chat_llm(temperature=0, purpose="condense", max_tokens=120)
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
    """Yield answer tokens as they are generated.

    Output guardrails applied here (single choke point for both streaming and
    non-streaming paths): dosage refusals short-circuit before the LLM call;
    symptom/treatment questions get a standing medical disclaimer appended.
    """
    refusal = check_input_guardrails(question)
    if refusal:
        yield refusal
        return

    prompt = _build_answer_prompt(question, docs, detailed)
    llm = get_chat_llm(temperature=0.3)

    async for chunk in llm.astream(prompt):
        if chunk.content:
            yield chunk.content

    if needs_medical_disclaimer(question):
        yield MEDICAL_DISCLAIMER


async def answer_once(question: str, docs: list, detailed: bool = False) -> str:
    """Non-streaming variant (used when stream=False and for tests)."""
    refusal = check_input_guardrails(question)
    if refusal:
        return refusal

    prompt = _build_answer_prompt(question, docs, detailed)
    llm = get_chat_llm(temperature=0.3)
    response = await llm.ainvoke(prompt)
    answer = response.content
    if needs_medical_disclaimer(question) and not any(
        m in answer for m in _DISCLAIMER_MARKERS
    ):
        answer += MEDICAL_DISCLAIMER
    return answer
