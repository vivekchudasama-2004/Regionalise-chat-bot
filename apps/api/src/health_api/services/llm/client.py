"""Shared LLM client factory.

Primary:  NVIDIA NIM (https://integrate.api.nvidia.com/v1) — hosted NIM exposes
          an OpenAI-compatible /v1/chat/completions, so ChatOpenAI speaks it natively.
Fallback: Lightning AI (also OpenAI-compatible).

Env:
  LLM_PROVIDER        nim (default) | lightning   — which provider goes FIRST
  NIM_API_KEY         nvapi-...
  NIM_BASE_URL        https://integrate.api.nvidia.com/v1
  NIM_MODEL           meta/llama-3.3-70b-instruct
  NIM_CONDENSE_MODEL  meta/llama-3.1-8b-instruct  — cheap model for rewrites only
  LIGHTNING_API_KEY   ...

Model failover ("one model down → use another"): get_chat_llm returns a thin
FallbackChatLLM that walks a candidate chain —

    [NIM_MODEL or NIM_CONDENSE_MODEL] → nemotron-70b → llama-3.1-8b → Lightning

— sticking to whichever candidate answered last. A candidate that fails BEFORE
producing output is skipped; a mid-stream failure is raised as-is (tokens
already yielded cannot be replayed safely).

raw=True bypasses the wrapper and returns the plain first-choice ChatOpenAI,
for callers (pandas agent) that compose the LLM with LangChain internals.
"""
import os

from langchain_openai import ChatOpenAI

NIM_BASE_URL_DEFAULT = "https://integrate.api.nvidia.com/v1"
NIM_MODEL_DEFAULT = "meta/llama-3.3-70b-instruct"
NIM_CONDENSE_MODEL_DEFAULT = "meta/llama-3.1-8b-instruct"

# In-chain backups when the configured NIM model errors out (quota, capacity,
# deprecation). Nemotron is NVIDIA-tuned and strong at strict context-only
# behavior; the 8b is a last-resort small model.
NIM_BACKUP_MODELS = [
    "nvidia/llama-3.1-nemotron-70b-instruct",
    "meta/llama-3.1-8b-instruct",
]

LIGHTNING_BASE_URL = "https://lightning.ai/api/v1"
LIGHTNING_MODEL = "lightning-ai/llama-3.3-70b"


class FallbackChatLLM:
    """invoke/ainvoke/astream over an ordered candidate chain with sticky failover."""

    def __init__(self, candidates: list[tuple[str, ChatOpenAI]]):
        self._candidates = candidates  # [(label, llm), ...] in try order
        self._index = 0                # sticks to the last candidate that worked

    @property
    def active(self) -> str:
        return self._candidates[min(self._index, len(self._candidates) - 1)][0]

    def _next(self, start: int):
        """Yields (index, label, llm) from start onward."""
        for i in range(start, len(self._candidates)):
            yield i, self._candidates[i][0], self._candidates[i][1]

    def invoke(self, *args, **kwargs):
        last_err: Exception | None = None
        for i, label, llm in self._next(self._index):
            try:
                result = llm.invoke(*args, **kwargs)
                self._index = i
                return result
            except Exception as e:
                last_err = e
                print(f"[llm-fallback] {label} failed ({e}); trying next candidate")
        raise RuntimeError(f"All LLM candidates failed; last error: {last_err}")

    async def ainvoke(self, *args, **kwargs):
        last_err: Exception | None = None
        for i, label, llm in self._next(self._index):
            try:
                result = await llm.ainvoke(*args, **kwargs)
                self._index = i
                return result
            except Exception as e:
                last_err = e
                print(f"[llm-fallback] {label} failed ({e}); trying next candidate")
        raise RuntimeError(f"All LLM candidates failed; last error: {last_err}")

    async def astream(self, *args, **kwargs):
        started = False
        last_err: Exception | None = None
        for i, label, llm in self._next(self._index):
            try:
                async for chunk in llm.astream(*args, **kwargs):
                    started = True
                    yield chunk
                self._index = i
                return
            except Exception as e:
                if started:
                    raise  # mid-stream: tokens already sent, cannot replay
                last_err = e
                print(f"[llm-fallback] {label} failed before streaming ({e}); trying next candidate")
        if last_err:
            raise RuntimeError(f"All LLM candidates failed; last error: {last_err}")

    def __getattr__(self, name):
        # Delegate anything else (content-shaped results, token counting, ...)
        # to the currently-active underlying ChatOpenAI.
        return getattr(self._candidates[min(self._index, len(self._candidates) - 1)][1], name)


def _nim_candidates(temperature: float, max_tokens: int | None, purpose: str) -> list[tuple[str, ChatOpenAI]]:
    api_key = (os.getenv("NIM_API_KEY") or "").strip()
    if not api_key:
        return []

    base_url = os.getenv("NIM_BASE_URL", NIM_BASE_URL_DEFAULT)
    models: list[str] = []
    if purpose == "condense":
        # Rewriting a follow-up into a standalone question is trivial — the
        # small model cuts this leg from ~1.5s to ~300ms at equal quality.
        models.append(os.getenv("NIM_CONDENSE_MODEL", NIM_CONDENSE_MODEL_DEFAULT))
    models.append(os.getenv("NIM_MODEL", NIM_MODEL_DEFAULT))
    models.extend(NIM_BACKUP_MODELS)

    seen: set[str] = set()
    candidates = []
    kwargs = dict(openai_api_base=base_url, api_key=api_key, temperature=temperature)
    if max_tokens is not None:
        kwargs["max_tokens"] = max_tokens
    for m in models:
        if m and m not in seen:
            seen.add(m)
            candidates.append((f"nim:{m}", ChatOpenAI(model_name=m, **kwargs)))
    return candidates


def _lightning_candidate(temperature: float, max_tokens: int | None) -> tuple[str, ChatOpenAI] | None:
    api_key = (os.getenv("LIGHTNING_API_KEY") or "").strip()
    if not api_key:
        return None
    kwargs = dict(openai_api_base=LIGHTNING_BASE_URL, api_key=api_key, temperature=temperature)
    if max_tokens is not None:
        kwargs["max_tokens"] = max_tokens
    return (f"lightning:{LIGHTNING_MODEL}", ChatOpenAI(model_name=LIGHTNING_MODEL, **kwargs))


def get_chat_llm(
    temperature: float = 0.3,
    purpose: str = "answer",
    max_tokens: int | None = None,
    raw: bool = False,
):
    """Chat model used across chat / analytics / insights endpoints.

    purpose: "answer" (full chain, default) | "condense" (small NIM model first)
    raw:     return the plain first-choice ChatOpenAI instead of the failover
             wrapper — required for LangChain agents that compose the LLM via
             LCEL (`llm | prompt`), whose dunders don't pass through wrappers.
    """
    provider = (os.getenv("LLM_PROVIDER") or "nim").strip().lower()

    nim = _nim_candidates(temperature, max_tokens, purpose)
    lightning = _lightning_candidate(temperature, max_tokens)

    if provider == "lightning":
        candidates = ([lightning] if lightning else []) + nim
    else:
        candidates = nim + ([lightning] if lightning else [])

    if not candidates:
        raise RuntimeError("No LLM providers configured (set NIM_API_KEY and/or LIGHTNING_API_KEY)")

    if provider not in {"nim", "lightning"}:
        print(f"[llm] Unknown LLM_PROVIDER '{provider}', defaulting to nim-first order")

    if raw:
        label, llm = candidates[0]
        if len(candidates) > 1:
            print(f"[llm] raw mode: no automatic failover, using {label}")
        return llm

    return FallbackChatLLM(candidates)
