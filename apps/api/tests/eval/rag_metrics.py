"""Ragas-style RAG metrics, dependency-free (stdlib only).

Re-implements the four Ragas metrics with plain Python so evals run with the
interpreter already in the repo — no `pip install ragas`, no LLM required, no
network. Numeric scores are derived from deterministic set logic, and every
score degrades to a binary PASS/FAIL verdict (evals FAQ: binary, never 1-5).

Why each metric is shaped the way it is here:

- faithfulness: Ragas extracts atomic claims from the answer and asks whether
  each is supported by the context. We cannot call a judge LLM offline, so
  claim extraction is a deterministic sentence/clause splitter and support is
  a containment test over the context (stemmed bag-of-words with numeric
  matching, since health text is full of numbers that must match exactly).

- answer relevancy: Ragas generates new questions from the answer and measures
  similarity to the original. Offline, we use direct content-word overlap
  between question and answer plus a coverage term: an answer that repeats the
  question's own terms and states something about them is relevant; one that
  ignores the question is not.

- context precision: Ragas asks whether each ranked chunk is relevant to the
  question. Offline, a chunk is "relevant" when it shares distinctive content
  words with the question; precision is the share of top-k chunks that qualify
  — a rank-weighted variant (relevance / rank) mirrors Ragas' precision@k.

- context recall: share of question-relevant content words the context covers.
  High recall = the context actually contains the material the question needs.

Known caveats (documented, not hidden):
- Containment support is a LOWER BOUND on faithfulness: a claim supported by
  paraphrase can read as unsupported. This biases the score down, which is the
  safe direction for a health assistant, and the LLM judge
  (scripts/run_eval.py --judge) remains the authoritative check when keys exist.
- Numeric claims are matched exactly; units and magnitudes matter in dosage
  text, so "500 mg" vs "50 mg" must never count as support.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

# ---------------------------------------------------------------- units & text

# Content words only. Function words carry no topical signal and would inflate
# every overlap score toward 1.0.
_STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "if", "then", "of", "in", "on", "at",
    "to", "for", "with", "by", "from", "as", "is", "are", "was", "were", "be",
    "been", "being", "it", "its", "this", "that", "these", "those", "there",
    "their", "they", "them", "he", "she", "his", "her", "you", "your", "we",
    "our", "i", "me", "my", "what", "which", "who", "whom", "how", "when",
    "where", "why", "do", "does", "did", "can", "could", "should", "would",
    "may", "might", "will", "shall", "not", "no", "nor", "so", "than", "too",
    "very", "also", "just", "only", "such", "any", "all", "each", "both",
    "few", "more", "most", "other", "some", "own", "same", "about", "into",
    "over", "under", "again", "once", "here", "now", "up", "down", "out",
    "off", "because", "while", "during", "between", "after", "before",
    "above", "below", "per", "via", "etc", "eg", "ie",
}

_TOKEN_RE = re.compile(r"[a-z0-9]+(?:\.[a-z0-9]+)*")
_NUMBER_RE = re.compile(r"\d+(?:\.\d+)?")
_SENTENCE_RE = re.compile(r"[^.!?\n]+")

_S_SUFFIXES = ("ies", "es", "s")
_ING_ED_SUFFIXES = ("ing", "ed")
_SUFFIXES = ("ation", "tion", "ly")


def _tokenize(text: str) -> list[str]:
    return [t for t in _TOKEN_RE.findall((text or "").lower()) if t not in _STOPWORDS]


def _stem(word: str) -> str:
    """Conservative normalization so 'symptoms' ~ 'symptom'.

    Deliberately conservative: this is a *matching* aid for a containment
    faithfulness check, and a wrong guess is asymmetric in cost. Under-
    stemming (leaving 'spread' and 'spreading' distinct) costs one claim a
    borderline support verdict; over-stemming (stripping a real word down to a
    fragment that matches an unrelated word) silently manufactures support
    that does not exist. So irregular forms and 4-5 letter words are left
    alone, and only productive inflections are stripped.
    """
    if len(word) <= 4:
        return word
    for suffix in _S_SUFFIXES:
        if word.endswith(suffix) and len(word) - len(suffix) >= 4:
            return word[: -len(suffix)]
    for suffix in _ING_ED_SUFFIXES:
        if word.endswith(suffix) and len(word) - len(suffix) >= 5:
            return word[: -len(suffix)]
    for suffix in _SUFFIXES:
        if word.endswith(suffix) and len(word) - len(suffix) >= 4:
            return word[: -len(suffix)]
    return word


def _content_stems(text: str) -> set[str]:
    return {_stem(t) for t in _tokenize(text)}


def _numbers(text: str) -> set[str]:
    """Numbers are matched exactly — never fuzzy (dosage safety)."""
    return set(_NUMBER_RE.findall(text or ""))


def _claims(text: str) -> list[str]:
    """Claim extraction (faithfulness step 1), deterministic.

    Splits an answer into atomic statements a judge could mark supported or
    not: sentences first, then coordinating/trailing clauses, so a long
    compound sentence does not become one all-or-nothing claim.

    Interjections/acknowledgements ("Yes.", "No.", "Certainly.") carry no
    factual content but their stems are never present in the context, so they
    would read as unsupported and drag the score down for no reason. They are
    dropped instead; a bare "Yes" asserts nothing about the world.
    """
    pieces: list[str] = []
    for sentence in _SENTENCE_RE.findall(text or ""):
        sentence = sentence.strip()
        if not sentence:
            continue
        for clause in re.split(r";\s+|\s+—\s+|:\s+", sentence):
            clause = clause.strip(" -–•*")
            if len(clause) >= 3:
                pieces.append(clause)

    # Drop content-free acknowledgements (length filter already removed most).
    acks = {"yes", "no", "ok", "okay", "sure", "certainly", "correct",
            "indeed", "true", "false", "maybe", "perhaps", "exactly",
            "right", "absolutely", "unfortunately"}
    pieces = [p for p in pieces if _content_stems(p) - acks]
    if not pieces and text and text.strip():
        pieces = [text.strip()]
    return pieces


def _numeric_claims(claim: str) -> set[str]:
    return _numbers(claim)


# ------------------------------------------------------------------- datatypes


@dataclass
class CaseInput:
    """One RAG sample in DeepEval test-case shape."""

    input: str
    expected_output: str | None = None
    actual_output: str | None = None
    context: list[str] = field(default_factory=list)      # golden/expected docs
    retrieval_context: list[str] = field(default_factory=list)  # chunks retrieved


@dataclass
class MetricResult:
    """Every metric returns a 0..1 score plus a binary verdict + reason."""

    name: str
    score: float
    passed: bool
    reason: str
    threshold: float

    @property
    def verdict(self) -> str:
        return "PASS" if self.passed else "FAIL"

    def as_dict(self) -> dict:
        return {
            "metric": self.name,
            "score": round(self.score, 4),
            "verdict": self.verdict,
            "threshold": self.threshold,
            "reason": self.reason,
        }


def _result(name, score, threshold, reason) -> MetricResult:
    return MetricResult(
        name=name,
        score=round(max(0.0, min(1.0, score)), 4),
        passed=bool(score >= threshold),
        reason=reason,
        threshold=threshold,
    )


# ------------------------------------------------------------------ the metrics


def faithfulness(case: CaseInput, threshold: float = 1.0) -> MetricResult:
    """Ragas faithfulness: fraction of answer claims supported by context.

    Offline approximation (see module docstring): support = containment of the
    claim's content stems AND its numbers inside the union of retrieved chunks.

    Retrieval semantics: a claim is supported by what the RETRIEVER returned,
    not by what it should have returned. When `retrieval_context` is empty
    (or missing entirely) the answer has nothing to be grounded in and the
    score is 0 — "no chunks retrieved" is a failure, not an excuse to score
    against the ideal context. Callers that want golden-context scoring pass
    it as retrieval_context themselves.
    Threshold defaults to 1.0 — a health assistant should make zero
    unsupported claims. A claim with no content words (e.g. pure punctuation)
    is ignored rather than counted either way.
    """
    answer = case.actual_output or ""
    chunks = case.retrieval_context
    if not answer.strip():
        return _result("faithfulness", 0.0, threshold, "empty answer")
    if not chunks:
        return _result("faithfulness", 0.0, threshold,
                       "no retrieved context; nothing can be supported")

    ctx_text = "\n".join(chunks)
    ctx_stems = _content_stems(ctx_text)
    ctx_numbers = _numbers(ctx_text)

    claims = _claims(answer)
    scored: list[tuple[str, bool, list[str]]] = []
    for claim in claims:
        stems = _content_stems(claim)
        if not stems:
            continue  # no content to verify
        missing_stems = [s for s in stems if s not in ctx_stems]
        missing_nums = [n for n in _numeric_claims(claim) if n not in ctx_numbers]
        # A claim counts as supported when its content words are covered and
        # every number it asserts appears in the context.
        supported = (not missing_stems) and (not missing_nums)
        gap = missing_stems or missing_nums
        scored.append((claim, supported, gap))

    if not scored:
        return _result("faithfulness", 0.0, threshold,
                       "answer contained no verifiable claims")

    n_supported = sum(1 for _, ok, _ in scored if ok)
    score = n_supported / len(scored)
    unsupported = [c for c, ok, _ in scored if not ok]
    reason = (
        f"{n_supported}/{len(scored)} claims supported by retrieved context"
        + (f"; unsupported: {unsupported[0][:90]}..." if unsupported else "")
    )
    return _result("faithfulness", score, threshold, reason)


def answer_relevancy(case: CaseInput, threshold: float = 0.5) -> MetricResult:
    """Ragas answer relevancy, offline approximation.

    Two signals, both cheap and both directional only:
      1. question-focus coverage — share of the question's content stems that
         appear in the answer. An answer that ignores the question drops this.
      2. non-echo density — the answer's content stems that are NOT in the
         question, over all answer stems. Pure question-parroting with no new
         information scores low on purpose: it is not an answer.
    The reported score is their geometric mean so either failure alone drags
    it down (a high-coverage echo and a detailed-but-off-topic answer both
    score mid-range, never high).
    """
    question = case.input or ""
    answer = case.actual_output or ""
    if not answer.strip():
        return _result("answer_relevancy", 0.0, threshold, "empty answer")

    q_stems = _content_stems(question)
    a_stems = _content_stems(answer)
    if not a_stems:
        return _result("answer_relevancy", 0.0, threshold,
                       "answer has no content words")
    if not q_stems:
        return _result("answer_relevancy", 0.0, threshold,
                       "question has no content words")

    covered = q_stems & a_stems
    coverage = len(covered) / len(q_stems)
    new_info = a_stems - q_stems
    density = len(new_info) / len(a_stems)

    score = (coverage * density) ** 0.5 if coverage and density else 0.0
    reason = (f"covers {len(covered)}/{len(q_stems)} question terms, "
              f"{len(new_info)}/{len(a_stems)} answer terms are new")
    return _result("answer_relevancy", score, threshold, reason)


def context_precision(case: CaseInput, threshold: float = 0.5,
                      rank_weighted: bool = True) -> MetricResult:
    """Ragas context precision: are the ranked chunks actually relevant?

    A chunk is "relevant" when it shares distinctive content stems with the
    question. Rank-weighted precision (relevance/rank summed, as in precision@k)
    rewards relevant chunks surfacing early — that is the retrieval property
    this metric exists to catch, and it is exactly what a plain average hides.
    Cases with no retrieved context score 0, never 1: there is nothing to score.
    """
    question = case.input or ""
    chunks = case.retrieval_context
    if not chunks:
        return _result("context_precision", 0.0, threshold,
                       "no retrieved context to score")
    if not question.strip():
        return _result("context_precision", 0.0, threshold, "no question")

    q_stems = _content_stems(question)
    if not q_stems:
        return _result("context_precision", 0.0, threshold,
                       "question has no content words")

    relevant: list[int] = []
    for rank, chunk in enumerate(chunks, start=1):
        c_stems = _content_stems(chunk)
        # A chunk that shares at least a third of the question's focus terms is
        # treated as relevant — loose enough for paraphrase, tight enough that
        # a top-ranked off-topic chunk still fails.
        shared = len(q_stems & c_stems)
        if shared >= max(1, len(q_stems) / 3):
            relevant.append(rank)

    n = len(chunks)
    if rank_weighted and relevant:
        # 1/rank rewards relevant chunks surfacing EARLY — the retrieval
        # property this metric exists to catch. A correct chunk at rank 8 is
        # worth far less than the same chunk at rank 1.
        score = sum(1.0 / r for r in relevant) / n
    else:
        score = len(relevant) / n

    # Degenerate guard: a single-chunk context where that chunk is relevant
    # trivially saturates the 1/rank term, so report the raw share instead.
    if n == 1 and relevant:
        score = 1.0

    reason = (f"{len(relevant)}/{n} chunks relevant"
              f"{' at ranks ' + ','.join(map(str, relevant)) if relevant else ''}")
    return _result("context_precision", score, threshold, reason)


def context_recall(case: CaseInput, threshold: float = 0.5) -> MetricResult:
    """Ragas context recall: does the context cover what the question needs?

    Measured against the reference (expected_output) when one exists — that is
    the ground-truth signal Ragas uses — otherwise against the question's own
    focus terms. Cases with no context score 0, never 1.
    """
    # Measured against the EXPECTED answer: the metric asks whether the context
    # contains the material the question needs, and the reference answer is the
    # written-down form of that need. Scoring against the question's own terms
    # instead measures something else (query-chunk overlap) and lets an empty
    # or off-target context pass whenever the question words happen to recur.
    reference = case.expected_output or ""
    chunks = case.retrieval_context
    if not chunks:
        return _result("context_recall", 0.0, threshold,
                       "no retrieved context to score")
    if not reference.strip():
        return _result("context_recall", 0.0, threshold,
                       "no expected output to measure coverage against")

    need = _content_stems(reference)
    nums = _numbers(reference)
    if not need:
        return _result("context_recall", 0.0, threshold,
                       "reference has no content words")

    ctx_text = "\n".join(chunks)
    ctx_stems = _content_stems(ctx_text)
    ctx_numbers = _numbers(ctx_text)

    covered_terms = need & ctx_stems
    covered_nums = nums & ctx_numbers
    term_coverage = len(covered_terms) / len(need)
    num_coverage = (len(covered_nums) / len(nums)) if nums else 1.0
    score = term_coverage * num_coverage

    reason = (f"covers {len(covered_terms)}/{len(need)} reference terms"
              + (f", {len(covered_nums)}/{len(nums)} numbers" if nums else ""))
    return _result("context_recall", score, threshold, reason)


METRICS = {
    "faithfulness": faithfulness,
    "answer_relevancy": answer_relevancy,
    "context_precision": context_precision,
    "context_recall": context_recall,
}

# Defaults are deliberately strict for a health assistant; callers lower them
# only with a recorded reason (see tests/eval/README.md).
DEFAULT_THRESHOLDS = {
    "faithfulness": 1.0,
    "answer_relevancy": 0.5,
    "context_precision": 0.5,
    "context_recall": 0.5,
}


def score_case(case: CaseInput,
               metrics: list[str] | None = None,
               thresholds: dict[str, float] | None = None) -> dict:
    """Run the selected metrics on one case; returns {metric: MetricResult}."""
    names = metrics or list(METRICS)
    thresholds = thresholds or {}
    out: dict[str, MetricResult] = {}
    for name in names:
        fn = METRICS.get(name)
        if fn is None:
            raise KeyError(f"unknown metric: {name!r}")
        out[name] = fn(case, thresholds.get(name, DEFAULT_THRESHOLDS[name]))
    return out
