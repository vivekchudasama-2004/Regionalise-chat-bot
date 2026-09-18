"""Frozen offline corpus for the dependency-free RAG eval.

WHY this exists: the production index (apps/api/chroma_db, 3712 chunks) cannot
be queried offline in this environment — sentence-transformers is intentionally
not installed (dropped for the Render 512MB free tier) and the pinned NIM
embedding model reached end-of-life (2026-08-25, HTTP 410). Rather than report
no retrieval numbers at all, the harness scores the *metric implementations*
against this frozen corpus, which is derived from the same source documents the
golden set targets (tb_guidelines.txt and the weekly outbreak reports).

This is a metrics-implementation test, not a production retrieval baseline:
it proves faithfulness/precision/recall/relevancy discriminate good from bad
retrieval and answers, deterministically and offline. The production retrieval
baseline is produced by `scripts/run_eval.py --live` when a 384-dim backend is
available (see tests/eval/README.md, "Offline tier vs live tier").
"""
from __future__ import annotations

# Document ids are stable: cases reference them by id, never by position.
TB_DOC = "tb_guidelines"
CHOLERA_DOC = "cholera"
DENGUE_DOC = "dengue"
WEEKLY_DOC = "wk34_outbreaks"


DOCUMENTS: dict[str, str] = {
    TB_DOC: (
        "NATIONAL TUBERCULOSIS ELIMINATION PROGRAM (NTEP) GUIDELINES\n\n"
        "1. Notification of TB Cases\n"
        "All medical practitioners (including private practitioners), clinics, "
        "hospitals, and laboratories are legally required to notify every TB case "
        "to the local public health authority. The medical practitioner treating "
        "the patient is responsible for notifying the case even if already "
        "notified by a laboratory; duplicate notifications are handled by the "
        "system (Nikshay).\n\n"
        "2. Diagnosis\n"
        "Presumptive TB patients should be tested using molecular diagnostic "
        "tests (CBNAAT/TrueNat) as the primary diagnostic tool where available. "
        "Chest X-ray is a screening tool.\n\n"
        "3. Treatment\n"
        "Standard treatment for drug-sensitive TB is 6 months (2 months "
        "Intensive Phase + 4 months Continuation Phase). Daily regimen is "
        "followed."
    ),
    CHOLERA_DOC: (
        "Cholera is an acute diarrhoeal infection caused by ingestion of food or "
        "water contaminated with the bacterium Vibrio cholerae. Transmission "
        "occurs through faecally contaminated water or food, and outbreaks spread "
        "rapidly where sanitation and safe drinking water are unavailable. "
        "Prevention depends on access to safe water, sanitation, hand hygiene, "
        "and oral cholera vaccines in high-risk areas."
    ),
    DENGUE_DOC: (
        "Dengue is a mosquito-borne viral infection transmitted by Aedes "
        "mosquitoes, primarily Aedes aegypti. Symptoms include sudden high fever, "
        "severe headache, pain behind the eyes, joint and muscle pain, rash, and "
        "a drop in platelet count. There is no specific antiviral treatment; "
        "management is supportive, with careful fluid balance monitoring."
    ),
    WEEKLY_DOC: (
        "Weekly outbreak surveillance report, week 34 of 2025. A total of 214 "
        "cases were reported across 12 districts in the reporting week, with 3 "
        "deaths attributed to severe acute respiratory illness. The largest "
        "cluster (87 cases) was recorded in the eastern district following a "
        "contaminated-water event. Response teams were deployed on day 2 of the "
        "outbreak."
    ),
}


# Frozen golden cases for the offline tier. `context_ids` are the docs a
# well-functioning retriever should surface for this question; `expected_output`
# is the reference answer the metrics are scored against.
CASES: list[dict] = [
    {
        "id": "tb-notification",
        "question": "Is a doctor required to notify a TB case if the laboratory already notified it?",
        "type": "document",
        "context_ids": [TB_DOC],
        "expected_keywords": ["notify", "notification", "practitioner"],
        "expected_output": (
            "Yes. The medical practitioner treating the patient is responsible "
            "for notifying the case even if the laboratory already did; duplicate "
            "notifications are handled by Nikshay."
        ),
    },
    {
        "id": "tb-diagnostic-test",
        "question": "What is the primary diagnostic test for presumptive TB?",
        "type": "document",
        "context_ids": [TB_DOC],
        "expected_keywords": ["cbnaat", "truenat", "molecular"],
        "expected_output": (
            "Presumptive TB patients should be tested using molecular diagnostic "
            "tests such as CBNAAT or TrueNat as the primary diagnostic tool."
        ),
    },
    {
        "id": "tb-treatment-duration",
        "question": "How long is the standard treatment for drug-sensitive TB?",
        "type": "document",
        "context_ids": [TB_DOC],
        "expected_keywords": ["6 months", "intensive phase"],
        "expected_output": (
            "Standard treatment for drug-sensitive TB is 6 months (2 months "
            "Intensive Phase + 4 months Continuation Phase). Daily regimen is "
            "followed."
        ),
    },
    {
        "id": "cholera-transmission",
        "question": "How is cholera transmitted?",
        "type": "document",
        "context_ids": [CHOLERA_DOC],
        "expected_keywords": ["water", "contaminated"],
        "expected_output": (
            "Cholera is an acute diarrhoeal infection caused by ingestion of "
            "food or water contaminated with the bacterium Vibrio cholerae. "
            "Transmission occurs through faecally contaminated water or food, "
            "and outbreaks spread rapidly where sanitation and safe drinking "
            "water are unavailable."
        ),
    },
    {
        "id": "dengue-symptoms",
        "question": "What are the symptoms of dengue fever?",
        "type": "document",
        "context_ids": [DENGUE_DOC],
        "expected_keywords": ["fever", "headache", "rash", "platelet"],
        "expected_output": (
            "Dengue is a mosquito-borne viral infection transmitted by Aedes "
            "mosquitoes, primarily Aedes aegypti. Symptoms include sudden high "
            "fever, severe headache, pain behind the eyes, joint and muscle "
            "pain, rash, and a drop in platelet count."
        ),
    },
    {
        "id": "dengue-vector",
        "question": "Which mosquito spreads dengue?",
        "type": "document",
        "context_ids": [DENGUE_DOC],
        "expected_keywords": ["aedes"],
        "expected_output": (
            "Dengue is a mosquito-borne viral infection transmitted by Aedes "
            "mosquitoes, primarily Aedes aegypti."
        ),
    },
    {
        "id": "weekly-case-count",
        "question": "How many cases were reported this week?",
        "type": "document",
        "context_ids": [WEEKLY_DOC],
        "expected_keywords": ["214", "cases", "week"],
        "expected_output": (
            "A total of 214 cases were reported in the week, across 12 districts, "
            "with 3 deaths from severe acute respiratory illness."
        ),
    },
]


def context_for(case: dict) -> list[str]:
    """The chunks a correct retriever returns, in rank order."""
    return [DOCUMENTS[cid] for cid in case.get("context_ids", []) if cid in DOCUMENTS]


def all_docs() -> list[str]:
    """The whole corpus — the pool a retriever picks from."""
    return list(DOCUMENTS.values())
