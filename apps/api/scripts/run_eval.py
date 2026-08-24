"""RAG evaluation harness.

Scores retrieval (and optionally full answers) against a golden Q&A set so any
change — prompt edit, re-chunk, embedding swap — can be measured, not guessed.

Golden set: tests/eval/golden_set.jsonl
  {"id", "question", "type": "document|general|data",
   "source_hint": substring expected in retrieved source filenames (or null),
   "expect_any": keywords; a hit means ANY appears in retrieved chunk text}

Usage (from apps/api):
  python scripts/run_eval.py                     # retrieval-only scoring
  python scripts/run_eval.py --min-hit-rate 0.6  # gate for CI
  python scripts/run_eval.py --with-answers      # also generate answers via LLM

Exit code: 0 when hit-rate >= threshold, 1 otherwise.
"""
import argparse
import asyncio
import json
import sys
import time
from pathlib import Path

API_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(API_ROOT / "src"))

GOLDEN_PATH = API_ROOT / "tests" / "eval" / "golden_set.jsonl"


def load_golden() -> list[dict]:
    cases = []
    for line in GOLDEN_PATH.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("//"):
            cases.append(json.loads(line))
    return cases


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


def top_sources(docs: list, k: int = 3) -> list[str]:
    out = []
    for d in docs[:k]:
        meta = d.metadata or {}
        page = meta.get("page")
        suffix = f" p.{page}" if page is not None else ""
        out.append(f"{meta.get('source', '?')}{suffix}")
    return out


async def main() -> int:
    parser = argparse.ArgumentParser(description="RAG golden-set evaluation")
    parser.add_argument("--min-hit-rate", type=float, default=0.6,
                        help="Fail (exit 1) below this retrieval hit-rate")
    parser.add_argument("--with-answers", action="store_true",
                        help="Also generate LLM answers (slower, needs LLM keys)")
    parser.add_argument("--k", type=int, default=6, help="Docs per query (informational)")
    args = parser.parse_args()

    from health_api.services.rag.retriever import retrieve_reranked

    cases = load_golden()
    print(f"Golden set: {len(cases)} questions\n" + "=" * 60)

    hits = 0
    failures = []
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
        marker = "PASS" if hit else "FAIL"
        print(f"[{case['id']:>2}] {marker}  {q[:70]}")
        if not hit:
            failures.append(case)
            print(f"      got: {top_sources(docs) or 'no docs'}")

        if args.with_answers and docs:
            try:
                from health_api.services.rag import query_flow

                answer = await query_flow.answer_once(q, docs)
                print(f"      A: {answer[:160]}...")
            except Exception as e:
                print(f"      answer generation failed: {e}")

    elapsed = time.perf_counter() - t_start
    rate = hits / len(cases) if cases else 0

    print("=" * 60)
    print(f"Retrieval hit-rate: {hits}/{len(cases)} = {rate:.0%} "
          f"(threshold {args.min_hit_rate:.0%}) in {elapsed:.1f}s")

    if failures:
        print("\nFailed ids:", ", ".join(str(f["id"]) for f in failures))
        print("Tune retriever/chunking, or fix golden expectations if stale.")

    return 0 if rate >= args.min_hit_rate else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
