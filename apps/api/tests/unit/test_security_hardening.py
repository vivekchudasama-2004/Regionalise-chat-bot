"""Unit tests for the security/hardening additions:

- JWT verification cache (positive-only, TTL-bounded)
- Per-user rate limiter (sliding window, 429 past limit)
- Chat input validation (length cap, control-char strip, history caps)
- Output guardrails (dosage refusal, disclaimer detection)
- Upload content sniffing (magic bytes / text decode)

Run:  pytest apps/api/tests -q
"""
import os
import time

import pytest
from fastapi import HTTPException
from pydantic import ValidationError


# ---------------------------------------------------------------------------
# JWT cache
# ---------------------------------------------------------------------------

class TestJwtCache:
    def _fresh_cache(self):
        from health_api.core import security

        security._jwt_cache.clear()
        return security

    def test_put_then_get_hits(self):
        sec = self._fresh_cache()
        # _cache_put stores under the *hashed* token, never the raw value.
        sec._cache_put(sec._token_hash("tok1"), {"$id": "user-a"})
        user = sec._cache_get(sec._token_hash("tok1"))
        assert user == {"$id": "user-a"}

    def test_unknown_token_misses(self):
        sec = self._fresh_cache()
        assert sec._cache_get(sec._token_hash("nope")) is None

    def test_expired_entry_misses(self):
        sec = self._fresh_cache()
        h = sec._token_hash("old")
        # Insert already-expired entry directly.
        sec._jwt_cache[h] = (time.time() - sec.JWT_CACHE_TTL_SECONDS - 10, {"$id": "u"})
        assert sec._cache_get(h) is None
        assert h not in sec._jwt_cache  # lazily evicted

    def test_eviction_keeps_cache_bounded(self):
        sec = self._fresh_cache()
        for i in range(sec._JWT_CACHE_MAX + 50):
            sec._cache_put(sec._token_hash(f"tok-{i}"), {"$id": f"u{i}"})
        assert len(sec._jwt_cache) <= sec._JWT_CACHE_MAX

    def test_raw_token_never_appears_as_a_cache_key(self):
        """The cache must be keyed by hash so raw JWTs aren't in memory keys."""
        sec = self._fresh_cache()
        raw = "jwt-secret-value-abc"
        sec._cache_put(sec._token_hash(raw), {"$id": "u"})
        assert raw not in "".join(sec._jwt_cache.keys())


# ---------------------------------------------------------------------------
# Rate limiter
# ---------------------------------------------------------------------------

class TestRateLimit:
    @pytest.fixture(autouse=True)
    def _reset(self):
        from health_api.core import rate_limit

        rate_limit.reset_all()
        yield
        rate_limit.reset_all()

    def test_allows_up_to_limit(self):
        from health_api.core.rate_limit import check_rate_limit

        for i in range(5):
            check_rate_limit("t", "user-x", limit=5, window_seconds=60)

    def test_blocks_past_limit_with_429_and_retry_after(self):
        from health_api.core.rate_limit import check_rate_limit

        for _ in range(3):
            check_rate_limit("t", "user-y", limit=3, window_seconds=60)
        with pytest.raises(HTTPException) as exc:
            check_rate_limit("t", "user-y", limit=3, window_seconds=60)
        assert exc.value.status_code == 429
        assert exc.value.headers.get("Retry-After")

    def test_window_is_per_identity(self):
        from health_api.core.rate_limit import check_rate_limit

        for _ in range(3):
            check_rate_limit("t", "user-a", limit=3, window_seconds=60)
        # Different identity unaffected
        check_rate_limit("t", "user-b", limit=3, window_seconds=60)

    def test_window_slides_with_time(self, monkeypatch):
        import health_api.core.rate_limit as rl

        rl.reset_all()
        base = time.monotonic()
        times = iter([base, base, base, base + 61])

        monkeypatch.setattr(rl.time, "monotonic", lambda: next(times))
        for _ in range(3):
            rl.check_rate_limit("w", "user-c", limit=3, window_seconds=60)
        # 61s later the first three hits are outside the window → allowed again
        rl.check_rate_limit("w", "user-c", limit=3, window_seconds=60)


# ---------------------------------------------------------------------------
# Chat input validation
# ---------------------------------------------------------------------------

class TestChatRequestValidation:
    def test_control_characters_stripped(self):
        from health_api.controllers.chat_controller import ChatRequest

        req = ChatRequest(text="hello\x00\x07world\x1b[31m", history=[])
        assert req.text == "helloworld[31m"

    def test_newlines_tabs_survive(self):
        from health_api.controllers.chat_controller import ChatRequest

        req = ChatRequest(text="line one\nline two\ttabbed")
        assert "\n" in req.text and "\t" in req.text

    def test_overlong_text_rejected(self):
        from health_api.controllers.chat_controller import CHAT_MAX_CHARS, ChatRequest

        with pytest.raises(ValidationError):
            ChatRequest(text="x" * (CHAT_MAX_CHARS + 1))

    def test_empty_after_strip_rejected(self):
        from health_api.controllers.chat_controller import ChatRequest

        with pytest.raises(ValidationError):
            ChatRequest(text="\x00\x01\x02")

    def test_history_capped_in_length_and_content(self):
        from health_api.controllers.chat_controller import (
            HISTORY_MAX_MESSAGES,
            HISTORY_MAX_CONTENT,
            ChatRequest,
        )

        history = [
            {"role": "user", "content": "y" * (HISTORY_MAX_CONTENT + 500)}
            for _ in range(HISTORY_MAX_MESSAGES + 15)
        ]
        # `max_length` on the field rejects the oversized list before the
        # trimming validator runs, so the request itself must be rejected —
        # clients cannot push unlimited history into the context window.
        with pytest.raises(ValidationError):
            ChatRequest(text="ok", history=history)

        # A capped request still trims per-message content length.
        req = ChatRequest(
            text="ok",
            history=[{"role": "user", "content": "y" * (HISTORY_MAX_CONTENT + 500)}],
        )
        assert len(req.history) == HISTORY_MAX_MESSAGES - (HISTORY_MAX_MESSAGES - 1)
        assert all(len(m["content"]) <= HISTORY_MAX_CONTENT for m in req.history)


# ---------------------------------------------------------------------------
# Output guardrails
# ---------------------------------------------------------------------------

class TestGuardrails:
    def test_personal_dosage_question_refused(self):
        from health_api.services.rag.query_flow import check_input_guardrails

        assert check_input_guardrails("How many mg of paracetamol should I take?")
        assert check_input_guardrails("What dosage should I take for my child?")

    def test_general_medical_questions_pass(self):
        from health_api.services.rag.query_flow import check_input_guardrails

        assert check_input_guardrails("What are TB treatment guidelines?") is None
        assert check_input_guardrails("How many dengue cases this week?") is None

    def test_disclaimer_triggered_by_symptom_words(self):
        from health_api.services.rag.query_flow import needs_medical_disclaimer

        assert needs_medical_disclaimer("What is the treatment for dengue?")
        assert not needs_medical_disclaimer("List hospitals in Mumbai")


# ---------------------------------------------------------------------------
# Upload content sniffing
# ---------------------------------------------------------------------------

class TestContentSniffing:
    def _sniff(self, tmp_path, name: str, payload: bytes, ext: str) -> bool:
        from health_api.controllers.ingest_controller import _sniff_content

        p = tmp_path / name
        p.write_bytes(payload)
        return _sniff_content(str(p), ext)

    def test_real_pdf_accepted(self, tmp_path):
        assert self._sniff(tmp_path, "a.pdf", b"%PDF-1.7 rest...", "pdf")

    def test_fake_pdf_rejected(self, tmp_path):
        assert not self._sniff(tmp_path, "a.pdf", b"MZ\x90\x00 exe payload", "pdf")

    def test_utf8_text_accepted(self, tmp_path):
        assert self._sniff(tmp_path, "a.txt", "health notes\n".encode("utf-8"), "txt")

    def test_binary_text_rejected(self, tmp_path):
        assert not self._sniff(tmp_path, "a.txt", bytes(range(256)) * 4, "txt")

    def test_nul_byte_csv_rejected(self, tmp_path):
        assert not self._sniff(tmp_path, "a.csv", b"a,b\x00c\n", "csv")


# ---------------------------------------------------------------------------
# Translation helpers
# ---------------------------------------------------------------------------

class TestTranslationHelpers:
    def test_is_english(self):
        from health_api.services.translation import is_english

        assert is_english("en-in")
        assert is_english("en-US")
        assert is_english(None)
        assert not is_english("hi-IN")

    def test_locale_mapping(self):
        from health_api.services.translation import _resolve_google_lang

        assert _resolve_google_lang("en-in") == "en"
        assert _resolve_google_lang("mr-IN") == "mr"
        assert _resolve_google_lang("xx-YY") == "en"  # unknown → safe default

    def test_english_passthrough_without_network(self):
        from health_api.services.translation import translate_to

        assert translate_to("hello", "en-in") == "hello"
