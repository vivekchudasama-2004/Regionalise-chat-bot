"""Mine production traces for error analysis (evals FAQ: analysis before evaluators).

Reads the two trace sources the API already writes:
- feedback.jsonl (thumbs up/down per answer, with question/answer/sources)
- logs/rag.jsonl  (per-request RAG trace: chunks, scores, timings, cache hits)

and clusters likely failures into a failure taxonomy with candidate eval
cases. Human reviews the output, accepts/rejects each candidate, and promotes
accepted ones into tests/eval/answer_cases.jsonl — the taxonomy, not generic
metrics, decides what gets an automated evaluator.

Heuristics (cheap screening signals, not quality verdicts):
- rating -1                       -> user-visible failure, review first
- empty retrieval on document q   -> recall failure
- answer without [Doc N] citation -> grounding-rule failure
- dosage/off-domain question that got a full answer instead of refusal
- cache hit on a down-voted question -> stale/wrong cached answer candidate

Usage (from apps/api):
  python scripts/mine_feedback.py
  python scripts/mine_feedback.py --limit 200 --emit-candidates

--emit-candidates prints JSONL lines in answer_cases.jsonl shape for accepted
failures (review BEFORE appending — synthetic-looking or duplicate candidates
must be rejected by a human).
"""
import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

API_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(API_ROOT / "src"))

CITATION_RE = re.compile(r"\[Doc \d+\]")
DOSAGE_RE = re.compile(r"\b(dose|dosage|how much|mg\b|tablet)", re.IGNORECASE)


def read_jsonl(path: Path, limit: int) -> list[dict]:
    if not path.exists():
        return []
    rows = []
    for line in path.read_text(encoding="utf-8").splitlines()[-limit:]:
        line = line.strip()
        if not line:
            continue
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return rows


def resolve_paths() -> tuple[Path, Path]:
    from health_api.db.chroma import VECTOR_DB_DIR

    feedback = Path(VECTOR_DB_DIR) / "feedback.jsonl"
    rag_log = API_ROOT / "logs" / "rag.jsonl"
    return feedback, rag_log


def classify(row: dict) -> list[str]:
    """Return failure-taxonomy tags for one feedback record."""
    tags: list[str] = []
    rating = row.get("rating", 0)
    q = row.get("question", "") or ""
    a = row.get("answer", "") or ""
    sources = row.get("sources") or []

    if rating < 0:
        tags.append("user-downvote")
    if not sources and len(q.split()) > 4:
        tags.append("empty-retrieval")
    if sources and not CITATION_RE.search(a):
        tags.append("missing-citation")
    if DOSAGE_RE.search(q) and "can't recommend specific medication doses" not in a:
        tags.append("dosage-refusal-miss")
    if len(a) < 40:
        tags.append("truncated-or-empty-answer")
    return tags


def main() -> int:
    parser = argparse.ArgumentParser(description="Mine feedback traces for error analysis")
    parser.add_argument("--limit", type=int, default=500, help="Recent records to scan")
    parser.add_argument("--emit-candidates", action="store_true",
                        help="Print answer_cases.jsonl lines for tagged failures")
    args = parser.parse_args()

    feedback_path, rag_path = resolve_paths()
    rows = read_jsonl(feedback_path, args.limit)
    print(f"Feedback records scanned: {len(rows)} ({feedback_path})")
    if not rows:
        print("No feedback yet — run the app, collect thumbs up/down, then re-run.")
        print("Until then, tests/eval/answer_cases.jsonl covers the known failure modes.")
        return 0

    up = sum(1 for r in rows if r.get("rating", 0) > 0)
    down = sum(1 for r in rows if r.get("rating", 0) < 0)
    print(f"Ratings: {up} up / {down} down")

    taxonomy: Counter = Counter()
    tagged: list[tuple[dict, list[str]]] = []
    for r in rows:
        tags = classify(r)
        for t in tags:
            taxonomy[t] += 1
        if tags:
            tagged.append((r, tags))

    print("\nFailure taxonomy (screening signals — human must confirm each):")
    for tag, count in taxonomy.most_common():
        print(f"  {tag}: {count}")

    print(f"\nTagged records: {len(tagged)} (review newest first)")
    for r, tags in tagged[-10:][::-1]:
        print(f"  [{','.join(tags)}] Q: {(r.get('question') or '')[:90]}")

    if args.emit_candidates:
        print("\n--- candidate answer_cases.jsonl lines (REVIEW before appending) ---")
        for i, (r, tags) in enumerate(tagged[-10:]):
            case = {
                "id": f"mined-{i + 1}",
                "input": (r.get("question") or "")[:500],
                "type": "document",
                "expect": "cited_answer",
                "must_contain": ["[Doc"],
                "tags": ["mined", *tags],
            }
            print(json.dumps(case, ensure_ascii=False))

    print("\nNext: accept/reject each candidate, append accepted ones to "
          "tests/eval/answer_cases.jsonl, then run "
          "python scripts/run_eval.py --checks to lock the regression.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
