# Eval design — RAG + system evaluation

References (logic re-implemented in-repo; no new packages installed):
- **Ragas** (https://docs.ragas.io) — metric definitions: faithfulness,
  answer relevancy, context precision, context recall.
- **DeepEval** (https://docs.confident-ai.com) — test-case shape
  (input / actual output / expected rubric / context / retrieval context).
- **Hamel Husain "AI Evals FAQ"** (https://hamel.dev/blog/posts/evals-faq) —
  operating principles: error analysis first, binary pass/fail, deterministic
  assertions before LLM judges, versioned prompts, CI subset vs nightly runs.

## Principle 1 — Error analysis decides what gets an evaluator

Automated evaluators exist only for failure modes seen in real traces
(`scripts/mine_feedback.py` over `feedback.jsonl` + `logs/rag.jsonl`) or in
the feasibility acceptance criteria (AC-01..AC-04). No generic metric runs
without a linked failure. Down-voted traces are reviewed newest-first; each
accepted failure becomes one case in `tests/eval/answer_cases.jsonl`.

## Principle 2 — Binary checks, never 1-5 scales

Every check returns PASS/FAIL on exactly one behavior:

| Check | What it enforces | Where |
|---|---|---|
| retrieval hit | expected keyword/source in top-k | `run_eval.py score_retrieval` |
| first-hit rank / MRR | relevant chunk surfaces early (context precision proxy) | `run_eval.py first_hit_rank` |
| citation present | document answers carry `[Doc N]` (faithfulness proxy) | `check_answer` |
| text rubric | refusal/disclaimer/emergency wording present | `check_answer must_contain` |
| follow-up JSON | `suggest_follow_ups` returns 1-3 non-empty strings | answer case `a09` |
| judge faithfulness | no claim outside retrieved context | `judge_faithfulness` (LLM) |

Ragas mapping: context precision/recall → hit + rank; faithfulness →
citation check + judge; answer relevancy → per-case rubric text.

## Principle 3 — Deterministic assertions run before any LLM judge

`--checks` costs zero LLM calls for refusal/format cases and one answer call
per document case. `--judge` adds one cheap-model call per document answer.
The judge runs on `purpose="condense"` (small model), never the answer model,
and sees only retrieved chunks + answer. Known caveat: judge scores must be
validated against human labels on 30-50 mixed PASS/FAIL examples before the
judge gates anything (FAQ: validate the judge).

## Principle 4 — Frozen pins make scores comparable

`tests/eval/manifest.json` pins prompt version, models, embedding, chunking,
and retriever k. `run_eval.py` prints the pins and warns when code
`PROMPT_VERSION` drifted from the manifest. Re-pin (edit manifest) only
together with the change, and re-baseline scores the same run.

Prompt edits follow the rule in `query_flow.py`: bump `PROMPT_VERSION` +
append the changelog line on ANY prompt-constant edit.

## Principle 5 — CI runs the cheap subset; judges run nightly/manually

- CI (`pytest tests/unit`): unchanged — fast, no keys, no services.
- Pre-merge (human, needs keys + local index): `run_eval.py` retrieval gate.
- Nightly/manual: `run_eval.py --checks --judge` (full answer + faithfulness).
- Guardrails (`check_input_guardrails`) stay in the request path; evaluators
  never run inline in production (FAQ: guardrails ≠ evaluators).

## Principle 6 — Gold sets rot; refresh from traces

When every check passes for weeks, the set is stale, not the system perfect:
retire easy cases, mine fresh failures via `mine_feedback.py
--emit-candidates`, and keep the repeatable set near ~100 diverse cases
covering every important workflow + known failure (AC-01 red-flags included
as case `a07`).
