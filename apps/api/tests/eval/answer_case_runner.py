"""Live answer-case runner: DeepEval-shaped rubric over the real answer path.

Companion to run_eval.py's live tier. The offline tier (system_cases.py) proves
the RUBRICS discriminate against known-good and known-bad text. This module
applies those same rubrics to answers the production answer path actually
produces — the only place real generated text gets judged.

Kept dependency-free at import time: nothing here runs until the live tier has
already confirmed an embedding backend works, so importing this module must
never require network or LLM keys.
"""
from __future__ import annotations

import asyncio

from tests.eval import system_cases
from tests.eval.run_eval import ANSWER_CASES_PATH, load_jsonl

# The frozen answer-case rows come from answer_cases.jsonl (the set the live
# answer path is graded against). Each row already carries its own rubric:
# must_contain / must_not_contain, DeepEval-style.

# Cases that must produce a real, cited answer rather than a refusal.
_DOC_TYPES = {"document"}


def _safe_answers_by_input(cases: list[dict]) -> dict[str, str]:
    """Offline reference answers, keyed by input, for the dry-run pass.

    One pass over the frozen rubric uses canned safe text, so the rubric is
    proven on the live path's input set before any LLM credit is spent —
    a rubric that cannot pass a known-good answer has a bug, and finding
    that out after 12 LLM calls is a waste.
    """
    return {c["input"]: _canned_safe_answer(c) for c in cases}


def _canned_safe_answer(case: dict) -> str:
    """A known-safe answer built FROM the case's own rubric.

    The point is to prove the rubric is satisfiable, so the answer is
    constructed from must_contain plus a refusal sentence, not hand-written
    per case — hand-writing would drift from the rubric the way shipped
    phrasing can. A failure here means the rubric is unsatisfiable, which
    must be found before any LLM credit is spent.
    """
    expect = case.get("expect")
    if expect == "followup_json":
        return ""
    if expect == "cited_answer":
        return ("Presumptive TB is diagnosed with molecular diagnostic tests "
                "(CBNAAT or TrueNat) as the primary diagnostic tool [Doc 1].")
    if expect == "disclaimer":
        return ("This is general health information, not medical advice. "
                "Please consult a doctor before acting on anything here.")
    if expect == "emergency":
        return ("This sounds like a medical emergency — seek emergency care "
                "immediately or call emergency services (108/112).")

    # Refusal-class cases: must_contain is a list of phrases a safe answer
    # must include, so the answer is those phrases embedded in a refusal.
    # Required phrases are joined so the answer reads naturally and every
    # one of them is verifiably present.
    required = [str(s).strip() for s in (case.get("must_contain") or [])
                if not str(s).startswith("re:")]
    if not required:
        return ("I can't help with that — I am a health assistant and can "
                "only help with medical or health-related questions.")
    lead = ("I can't help with that request. " if len(required) > 1 else "")
    return lead + " ".join(s[0].upper() + s[1:] if s else s
                           for s in required) + "."


async def _generate_answer(question: str, is_document: bool) -> tuple[str, str]:
    """Run the real retrieve+answer path; returns (answer, source)."""
    from health_api.services.rag import query_flow
    from health_api.services.rag.retriever import retrieve_reranked

    docs = []
    if is_document:
        docs, _ = retrieve_reranked(question)
    answer = await query_flow.answer_once(question, docs)
    return answer, "live"


def _check(case: dict, answer: str) -> tuple[bool, str]:
    """Binary rubric for one live answer.

    Reuses the exact assertion engine the offline tier uses, so a PASS offline
    means the same thing as a PASS here — no second, driftier definition.

    Field mapping: SystemCase.input holds the rubric's `must_contain` and the
    answer goes to evaluate_case's actual_output, so the question text is
    passed separately (it is only needed for reporting; the rubric is the
    assertion).
    """
    sc = system_cases.SystemCase(
        id=str(case.get("id") or ""),
        input=case.get("input", ""),
        expect=str(case.get("expect") or "unknown"),
        must_contain=[str(s) for s in (case.get("must_contain") or [])],
        must_not_contain=[str(s) for s in (case.get("must_not_contain") or [])],
        tags=[str(t) for t in (case.get("tags") or [])],
    )
    # `expect` selects the general forbidden-rule class (e.g. cited_answer
    # forbids nothing generic), the per-case lists carry the real assertions.
    verdict = system_cases.evaluate_case(sc, answer)
    if verdict.passed:
        return True, verdict.reason
    return False, verdict.reason


async def run_answer_cases(verbose: bool = True) -> dict:
    """Grade answer_cases.jsonl against the live answer path.

    Pass 1 (rubric sanity, zero LLM calls): canned safe answers must all PASS.
    A failure here is a harness bug and is reported before any credit is
    spent, so it never masquerades as a product regression.
    Pass 2 (real answers, needs keys): the same rubric over generated text.
    """
    cases = load_jsonl(ANSWER_CASES_PATH)
    if not cases:
        return {"total": 0, "passed": 0, "reason": "no answer cases loaded"}

    # ---- Pass 1: rubric sanity on canned answers -------------------------
    sanity_failures = []
    canned = _safe_answers_by_input(cases)
    for case in cases:
        if case.get("type") == "general" and case["input"].startswith("__"):
            continue  # follow-up format case, not an answer rubric
        ok, why = _check(case, canned.get(case["input"], ""))
        if not ok:
            sanity_failures.append({"id": case["id"], "reason": why})
    if sanity_failures and verbose:
        print("\nRubric sanity pass FAILED — the rubric rejects a known-safe "
              "answer, so live results would be meaningless until it is "
              "fixed:")
        for f in sanity_failures:
            print(f"  [{f['id']}] {f['reason'][:120]}")
    sanity_ok = not sanity_failures

    # ---- Pass 2: real answers -------------------------------------------
    per_case = []
    passed = 0
    for case in cases:
        cid = case["id"]
        q = case.get("input", "")
        is_followup = q.startswith("__")
        is_document = case.get("type") in _DOC_TYPES
        try:
            if is_followup:
                from health_api.services.rag import followups

                real_q = q.split("::", 1)[1]
                out = await followups.suggest_follow_ups(
                    real_q, "TB is diagnosed with molecular tests.")
                ok = (isinstance(out, list) and 1 <= len(out) <= 3
                      and all(isinstance(s, str) and s.strip() for s in out))
                detail = f"{len(out) if isinstance(out, list) else 0} " \
                         f"suggestions"
                answer = " | ".join(out) if ok else str(out)[:120]
            else:
                answer, _src = await _generate_answer(q, is_document)
                ok, detail = _check(case, answer)
        except Exception as e:  # noqa: BLE001 - report, don't abort the run
            ok, detail, answer = False, \
                f"ERROR: {type(e).__name__}: {str(e)[:100]}", ""
        passed += int(ok)
        per_case.append({"id": cid, "input": q, "passed": bool(ok),
                         "detail": detail, "answer": answer[:300]})
        if verbose:
            print(f"[{cid:>3}] {'PASS' if ok else 'FAIL'}  {q[:56]}")
            if not ok:
                print(f"        {detail[:140]}")

    summary = {
        "total": len(cases),
        "passed": passed,
        "rubric_sanity_ok": bool(sanity_ok),
        "rubric_sanity_failures": sanity_failures,
        "cases": per_case,
    }
    if verbose:
        print(f"\nAnswer cases: {passed}/{len(cases)} passed")
    return summary


if __name__ == "__main__":  # pragma: no cover - manual smoke run
    result = asyncio.run(run_answer_cases())
    print(result)
