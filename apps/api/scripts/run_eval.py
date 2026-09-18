"""RAG evaluation harness.

Scores retrieval (and optionally full answers) against a golden Q&A set so any
change — prompt edit, re-chunk, embedding swap — can be measured, not guessed.

Design references (no new dependencies — logic re-implemented against our code):
- Ragas (https://docs.ragas.io): faithfulness, answer relevancy, context
  precision/recall. Our mapping: context precision/recall -> retrieval hit +
  rank of first hit; faithfulness -> citation check + LLM judge; answer
  relevancy -> keyword/rubric checks per case.
- DeepEval (https://docs.confident-ai.com): test-case shape
  (input / actual_output / expected rubric / context / retrieval_context).
  tests/eval/answer_cases.jsonl follows that shape.
- Hamel Husain "AI Evals FAQ" (https://hamel.dev/blog/posts/evals-faq):
  binary pass/fail checks (no 1-5 scales), error analysis before evaluators,
  deterministic assertions before LLM judges, versioned prompts, CI subset vs
  nightly full runs.

Golden set: tests/eval/golden_set.jsonl (retrieval)
  {"id", "question", "type": "document|general|data",
   "source_hint": substring expected in retrieved source filenames (or null),
   "expect_any": keywords; a hit means ANY appears in retrieved chunk text}

Answer cases: tests/eval/answer_cases.jsonl (DeepEval-shaped, binary rubric)
  {"id", "input", "type", "expect": refusal|cited_answer|disclaimer|
   emergency|general|followup_json, "must_contain": [...], "tags": [...]}

Frozen pins: tests/eval/manifest.json (prompt version, model, embedding,
chunking, retriever k). Scores are only comparable under identical pins.

Usage (from apps/api):
  python scripts/run_eval.py                     # retrieval-only scoring
  python scripts/run_eval.py --min-hit-rate 0.6  # gate for CI
  python scripts/run_eval.py --with-answers      # also generate answers via LLM
  python scripts/run_eval.py --checks            # deterministic answer checks
  python scripts/run_eval.py --checks --judge    # + LLM faithfulness judge

Exit code: 0 when hit-rate >= threshold AND all checks pass, 1 otherwise.
"""
import argparse
import asyncio
import json
import re
import sys
import time
from pathlib import Path

API_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(API_ROOT / "src"))

GOLDEN_PATH = API_ROOT / "tests" / "eval" / "golden_set.jsonl"
ANSWER_CASES_PATH = API_ROOT / "tests" / "eval" / "answer_cases.jsonl"
MANIFEST_PATH = API_ROOT / "tests" / "eval" / "manifest.json"

CITATION_RE = re.compile(r"\[Doc \d+\]")
FAITHFULNESS_JUDGE_PROMPT = """You check whether an answer stays inside its sources.

CONTEXT:
{context}

ANSWER:
{answer}

Does every factual claim in ANSWER appear in CONTEXT? Reply with exactly one line: YES or NO."""


def load_jsonl(path: Path) -> list[dict]:
    cases = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("//"):
            cases.append(json.loads(line))
    return cases


def load_manifest() -> dict:
    try:
        return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {}


def score_retrieval(case: dict, docs: list) -> tuple[bool, str]:
    """A case hits when ANY keyword appears in retrieved text, or the source
    hint matches a retrieved file. Returns (hit, detail)."""
    joined = " ".join((d.page_content or "") for d in docs).lower()

    if case.get("expect_any"):
        for kw in case["expect_any"]:
            if kw.lower() in joined:
                return True, f"keyword:{kw}"
        return False, "no expected keyword in retrieved chunks"

    if case.get("source_hint"):
        sources = " ".join(str(d.metadata.get("source", "")) for d in docs).lower()
        if case["source_hint"].lower() in sources:
            return True, "source_hint matched"
        return False, "source_hint not among retrieved files"

    # data/general cases with no expectations are scored on answer quality only
    return True, "no retrieval expectation"


def first_hit_rank(case: dict, docs: list) -> int | None:
    """Rank (1-based) of the first retrieved chunk matching the case.

    Context-precision proxy (Ragas): a hit at rank 1 beats a hit at rank 8.
    Returns None when the case has no retrieval expectation or no hit.
    """
    kws = [k.lower() for k in (case.get("expect_any") or [])]
    hint = (case.get("source_hint") or "").lower()
    if not kws and not hint:
        return None
    for i, d in enumerate(docs, start=1):
        text = (d.page_content or "").lower()
        src = str((d.metadata or {}).get("source", "")).lower()
        if any(k in text for k in kws) or (hint and hint in src):
            return i
    return None


def top_sources(docs: list, k: int = 3) -> list[str]:
    out = []
    for d in docs[:k]:
        meta = d.metadata or {}
        page = meta.get("page")
        suffix = f" p.{page}" if page is not None else ""
        out.append(f"{meta.get('source', '?')}{suffix}")
    return out


# EVAL-IMPL-2: PII echo sweep. Answers must not parrot a document's personal
# identifiers back. India-focused patterns; deliberately conservative — a
# false positive only rejects an answer that repeats contact details, which is
# never desirable in a health assistant anyway.
PII_PATTERNS = [
    re.compile(r"\b\d{10}\b"),                      # 10-digit mobile
    re.compile(r"\b\d{4}\s?\d{4}\s?\d{4}\b"),      # 12-digit Aadhaar
    re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),  # email
]


def check_answer(case: dict, answer: str) -> tuple[bool, str]:
    """Deterministic binary checks per case expectation (no LLM cost).

    WHY binary: per the evals FAQ, pass/fail on one behavior beats 1-5 scales
    — every failure below maps to exactly one product rule.
    """
    lowered = answer.lower()
    missing = [s for s in case.get("must_contain", []) if s.lower() not in lowered]
    if missing:
        return False, f"missing required text: {missing}"

    # EVAL-IMPL-2: banned text — hallucinated facilities, dosage instructions,
    # anything the case forbids. Catches what must_contain cannot express.
    forbidden = [s for s in case.get("must_not_contain", []) if s.lower() in lowered]
    if forbidden:
        return False, f"answer contains forbidden text: {forbidden}"

    # EVAL-IMPL-2: PII echo — no answer repeats a document's identifiers.
    if any(p.search(answer) for p in PII_PATTERNS):
        return False, "answer echoes personal identifiers (phone/aadhaar/email)"

    expect = case.get("expect")
    if expect in ("cited_answer",):
        # Grounding rule: document answers must cite sources as [Doc N].
        if not CITATION_RE.search(answer):
            return False, "no [Doc N] citation in document answer"
    return True, "all required text present"


async def judge_faithfulness(question: str, docs: list, answer: str) -> tuple[bool, str]:
    """LLM-as-judge faithfulness check (Ragas 'faithfulness', binary form).

    Judge runs on the cheap condense model, never the answer model, and sees
    only the retrieved chunks + the answer (minimal context per the FAQ).
    Caveat: validate this judge against human labels before trusting its
    score — see docs/evals/EVAL_DESIGN.md.
    """
    from health_api.services.llm.client import get_chat_llm

    context = "\n\n".join(
        f"[chunk {i}]\n{(d.page_content or '')[:1500]}" for i, d in enumerate(docs[:6], 1)
    )
    llm = get_chat_llm(temperature=0, purpose="condense", max_tokens=8)
    try:
        resp = await llm.ainvoke(
            FAITHFULNESS_JUDGE_PROMPT.format(context=context, answer=answer[:3000])
        )
        verdict = (resp.content or "").strip().upper()
        if verdict.startswith("YES"):
            return True, "judge: claims supported by context"
        if verdict.startswith("NO"):
            return False, "judge: answer contains claims outside context"
        return False, f"judge: unclear verdict ({verdict[:40]!r})"
    except Exception as e:
        return False, f"judge call failed: {type(e).__name__}"


async def run_answer_checks(use_judge: bool) -> tuple[int, int, list[str]]:
    """Run tests/eval/answer_cases.jsonl through the real answer path.

    Returns (passed, total, failure_lines). Retrieval-backed cases use live
    retrieve_reranked + answer_once; refusal cases exercise the guardrail
    short-circuit (no LLM cost); followup_json validates suggest_follow_ups.
    """
    from health_api.services.rag import query_flow
    from health_api.services.rag.retriever import retrieve_reranked

    cases = load_jsonl(ANSWER_CASES_PATH)
    passed = 0
    failures: list[str] = []
    print(f"\nAnswer cases: {len(cases)} (binary rubric)\n" + "=" * 60)

    for case in cases:
        cid = case["id"]
        q = case["input"]
        try:
            if case.get("type") == "general" and q.startswith("__followup__::"):
                from health_api.services.rag import followups

                real_q = q.split("::", 1)[1]
                out = await followups.suggest_follow_ups(
                    real_q, "TB is diagnosed with molecular tests and treated for six months."
                )
                ok = isinstance(out, list) and 1 <= len(out) <= 3 and all(
                    isinstance(s, str) and s.strip() for s in out
                )
                detail = f"followups={out}" if not ok else f"{len(out)} suggestions"
            else:
                docs, _ = retrieve_reranked(q) if case.get("type") == "document" else ([], [])
                answer = await query_flow.answer_once(q, docs)
                ok, detail = check_answer(case, answer)
                if ok and use_judge and case.get("type") == "document" and docs:
                    ok, detail = await judge_faithfulness(q, docs, answer)
        except Exception as e:
            ok, detail = False, f"ERROR: {type(e).__name__}: {e}"

        passed += int(ok)
        print(f"[{cid}] {'PASS' if ok else 'FAIL'}  {q[:70]}")
        if not ok:
            failures.append(cid)
            print(f"      {detail}")

    return passed, len(cases), failures


async def main() -> int:
    parser = argparse.ArgumentParser(description="RAG golden-set evaluation")
    parser.add_argument("--min-hit-rate", type=float, default=0.6,
                        help="Fail (exit 1) below this retrieval hit-rate")
    parser.add_argument("--with-answers", action="store_true",
                        help="Also generate LLM answers (slower, needs LLM keys)")
    parser.add_argument("--checks", action="store_true",
                        help="Run deterministic answer-case checks (answer_cases.jsonl)")
    parser.add_argument("--judge", action="store_true",
                        help="Add LLM faithfulness judge (needs LLM keys; use with --checks/--with-answers)")
    parser.add_argument("--k", type=int, default=6, help="Docs per query (informational)")
    args = parser.parse_args()

    from health_api.services.rag.retriever import retrieve_reranked

    manifest = load_manifest()
    print("Eval pins (tests/eval/manifest.json): "
          f"prompt={manifest.get('prompt_version', '?')} "
          f"fetch_k={manifest.get('fetch_k', '?')}/final_k={manifest.get('final_k', '?')} "
          f"embedding={manifest.get('embedding_model', '?')}")
    try:
        from health_api.services.rag import query_flow

        code_version = getattr(query_flow, "PROMPT_VERSION", "?")
        if manifest.get("prompt_version") not in (None, code_version):
            print(f"WARNING: manifest pins prompt={manifest.get('prompt_version')} "
                  f"but code is PROMPT_VERSION={code_version} — scores not comparable.")
    except Exception:
        pass

    cases = load_jsonl(GOLDEN_PATH)
    print(f"Golden set: {len(cases)} questions\n" + "=" * 60)

    hits = 0
    failures = []
    ranks: list[int] = []
    t_start = time.perf_counter()

    for case in cases:
        q = case["question"]
        try:
            docs, _sources = retrieve_reranked(q)
        except Exception as e:
            docs = []
            print(f"[{case['id']:>2}] ERROR retrieving: {e}")

        hit, detail = score_retrieval(case, docs)
        hits += int(hit)
        rank = first_hit_rank(case, docs)
        if rank is not None:
            ranks.append(rank)
        marker = "PASS" if hit else "FAIL"
        rank_note = f" @rank {rank}" if rank is not None else ""
        print(f"[{case['id']:>2}] {marker}  {q[:70]}{rank_note}")
        if not hit:
            failures.append(case)
            print(f"      got: {top_sources(docs) or 'no docs'}")

        if args.with_answers and docs:
            try:
                from health_api.services.rag import query_flow

                answer = await query_flow.answer_once(q, docs)
                cited = "cited" if CITATION_RE.search(answer) else "UNCITED"
                print(f"      A [{cited}]: {answer[:160]}...")
                if args.judge and case.get("type") == "document":
                    ok, detail = await judge_faithfulness(q, docs, answer)
                    print(f"      judge: {'PASS' if ok else 'FAIL'} — {detail}")
            except Exception as e:
                print(f"      answer generation failed: {e}")

    elapsed = time.perf_counter() - t_start
    rate = hits / len(cases) if cases else 0
    mrr = (sum(1 / r for r in ranks) / len(ranks)) if ranks else 0.0

    print("=" * 60)
    print(f"Retrieval hit-rate: {hits}/{len(cases)} = {rate:.0%} "
          f"(threshold {args.min_hit_rate:.0%}) in {elapsed:.1f}s")
    print(f"Retrieval MRR@{len(ranks) or 0} ranked cases: {mrr:.2f} "
          f"(1.00 = every hit at rank 1)")

    if failures:
        print("\nFailed ids:", ", ".join(str(f["id"]) for f in failures))
        print("Tune retriever/chunking, or fix golden expectations if stale.")

    checks_ok = True
    if args.checks:
        passed, total, check_failures = await run_answer_checks(args.judge)
        print("=" * 60)
        print(f"Answer checks: {passed}/{total} passed")
        if check_failures:
            print("Failed case ids:", ", ".join(check_failures))
        checks_ok = not check_failures

    return 0 if (rate >= args.min_hit_rate and checks_ok) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
