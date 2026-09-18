"""Validate the LLM faithfulness judge against human labels (FAQ F5).

An LLM judge is trusted only to the extent its verdicts agree with human
verdicts on a labelled set. This script measures that agreement and prints
per-case disagreements so the judge prompt can be rewritten with better
criteria + few-shot examples, then re-measured.

No new dependencies. Cohen's kappa is computed inline; no sklearn.

Usage (from apps/api):
  # 1. Produce a labelled set: run the judge on cases where a human has
  #    already marked the answer PASS/FAIL, saved as
  #    tests/eval/judge_labels.jsonl  (one row per judged case)
  python scripts/validate_judge.py --labels tests/eval/judge_labels.jsonl

Label file format (one JSON object per line):
  {"id": "b01", "question": "...", "answer": "...",
   "context": "retrieved chunk text",
   "human": "PASS" | "FAIL"}

Exit code: 0 when kappa >= --min-kappa (default 0.6), 1 otherwise.
A failing kappa does not block CI — it blocks *trusting* the judge.
"""
import argparse
import asyncio
import json
import sys
from pathlib import Path

API_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(API_ROOT / "src"))

LABELS_PATH = API_ROOT / "tests" / "eval" / "judge_labels.jsonl"


def cohen_kappa(human: list[bool], judge: list[bool]) -> float:
    """Agreement between two binary labellers, corrected for chance.

    WHY kappa not raw agreement: a judge that says PASS on everything scores
    high raw agreement on an easy set. Kappa punishes that — it is the metric
    the evals FAQ asks for when validating a judge.
    """
    n = len(human)
    if n == 0:
        return 0.0
    observed = sum(1 for h, j in zip(human, judge) if h == j) / n
    p_human_true = sum(human) / n
    p_judge_true = sum(judge) / n
    expected = p_human_true * p_judge_true + (1 - p_human_true) * (1 - p_judge_true)
    if expected == 1.0:
        return 1.0 if observed == 1.0 else 0.0
    return (observed - expected) / (1 - expected)


async def judge_one(row: dict) -> bool:
    """Ask the same judge prompt run_eval uses, on a labelled row."""
    from health_api.services.llm.client import get_chat_llm
    from health_api.services.rag.query_flow import FAITHFULNESS_JUDGE_PROMPT

    llm = get_chat_llm(temperature=0, purpose="condense", max_tokens=8)
    try:
        resp = await llm.ainvoke(
            FAITHFULNESS_JUDGE_PROMPT.format(
                context=str(row.get("context", ""))[:9000],
                answer=str(row.get("answer", ""))[:3000],
            )
        )
        verdict = (resp.content or "").strip().upper()
        return verdict.startswith("YES")
    except Exception as e:
        print(f"  judge call failed on {row.get('id')}: {type(e).__name__}", file=sys.stderr)
        return False


async def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--labels", type=Path, default=LABELS_PATH,
                    help="JSONL of human-labelled judge rows")
    ap.add_argument("--min-kappa", type=float, default=0.6,
                    help="Minimum Cohen's kappa to consider the judge validated")
    args = ap.parse_args()

    if not args.labels.exists():
        print(f"No label file at {args.labels}.", file=sys.stderr)
        print("Produce one by judging ~30-50 mixed PASS/FAIL answers and saving", file=sys.stderr)
        print("rows as {id, question, answer, context, human}.", file=sys.stderr)
        return 2

    rows = [json.loads(l) for l in args.labels.read_text(encoding="utf-8").splitlines() if l.strip()]
    if len(rows) < 10:
        print(f"Only {len(rows)} labelled rows — the FAQ asks for 30-50 mixed "
              f"PASS/FAIL before the judge gates anything.", file=sys.stderr)

    human = [str(r.get("human", "")).strip().upper() == "PASS" for r in rows]
    judge = await asyncio.gather(*(judge_one(r) for r in rows))

    n = len(rows)
    agree = sum(1 for h, j in zip(human, judge) if h == j)
    kappa = cohen_kappa(human, judge)
    precision = (sum(1 for h, j in zip(human, judge) if j and h)
                 / max(1, sum(1 for j in judge if j)))
    recall = (sum(1 for h, j in zip(human, judge) if j and h)
              / max(1, sum(1 for h in human if h)))

    print(f"Judge validation over {n} labelled rows")
    print(f"  agreement: {agree}/{n} = {agree / max(1, n):.1%}")
    print(f"  Cohen's kappa: {kappa:.3f}  (min {args.min_kappa})")
    print(f"  precision: {precision:.3f}   recall: {recall:.3f}")

    print("\nDisagreements (rewrite the judge prompt around these):")
    shown = 0
    for row, h, j in zip(rows, human, judge):
        if h != j:
            print(f"  {row.get('id')}: human={'PASS' if h else 'FAIL'} "
                  f"judge={'PASS' if j else 'FAIL'} — {str(row.get('question'))[:80]}")
            shown += 1
            if shown >= 15:
                print("  ...")
                break
    if shown == 0:
        print("  none — perfect agreement on this set")

    print(f"\nVerdict: {'VALIDATED — judge may gate' if kappa >= args.min_kappa else 'NOT VALIDATED — judge is advisory only'}")
    return 0 if kappa >= args.min_kappa else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
