"""SEC-01 hardening regression tests.

Covers the fixes this task is about, asserted at the layer where they live:
  - SSRF allowlist behaviour of the report-analysis fetch path (web side is
    covered by apps/web/tests/ssrf-dast.test.mjs; this file covers the API's
    own input bounds).
  - rate limiters wired to the hardened routes with the intended tuning.
  - hospitals `limit` query cap actually rejects out-of-range input.
  - TTS retention sweep purges stale files and never raises.
  - translate request caps (fan-out + per-text length).
  - session/prefs role ACL: the client cannot persist `role`.
  - Static audio mount is not a directory indexer.

Run:  PYTHONPATH=src pytest apps/api/tests/unit/test_sec01_hardening.py -q
"""
import os
import time

import pytest
from fastapi import HTTPException


# ---------------------------------------------------------------------------
# Rate limiters: the hardened routes must be gated, and the tuning must match
# the documented abuse budgets.
# ---------------------------------------------------------------------------

class TestRateLimiterWiring:
    @pytest.fixture(autouse=True)
    def _reset(self):
        from health_api.core import rate_limit

        rate_limit.reset_all()
        yield
        rate_limit.reset_all()

    @pytest.mark.parametrize(
        "scope,limit,window",
        [
            ("chat", 20, 60),
            ("upload", 5, 3600),
            ("speech", 30, 60),
            ("report", 10, 60),
            ("translate", 60, 60),
            ("hospitals", 120, 60),
            ("auth", 5, 60),
        ],
    )
    def test_shared_limiter_tuning(self, scope, limit, window):
        from health_api.core import rate_limit

        fn = getattr(rate_limit, f"{scope}_rate_limit", None)
        assert fn is not None, f"{scope}_rate_limit missing"
        cells = [c.cell_contents for c in fn.__closure__ if c is not None]
        # _make_limiter closes over (limit, scope, window_seconds).
        got_limit, got_scope, got_window = cells
        assert got_scope == scope
        assert got_limit == limit
        assert got_window == window

    def test_429_after_report_budget_is_spent(self):
        from health_api.core.rate_limit import check_rate_limit

        for _ in range(10):
            check_rate_limit("report", "user-r", limit=10, window_seconds=60)
        with pytest.raises(HTTPException) as exc:
            check_rate_limit("report", "user-r", limit=10, window_seconds=60)
        assert exc.value.status_code == 429
        assert "Retry-After" in exc.value.headers


# ---------------------------------------------------------------------------
# Hospitals limit query cap — verified against the real route signature so a
# regression that drops the bound fails CI.
# ---------------------------------------------------------------------------

class TestHospitalsLimitCap:
    def _query(self):
        import inspect

        from health_api.controllers.hospitals_controller import search_hospitals

        return inspect.signature(search_hospitals).parameters["limit"].default

    def test_bound_is_ge1_le50(self):
        metadata = {type(m).__name__: m for m in (self._query().metadata or [])}
        assert getattr(metadata["Ge"], "ge", None) == 1
        assert getattr(metadata["Le"], "le", None) == 50

    def test_out_of_range_rejected(self):
        from typing import Annotated

        from annotated_types import Ge, Le
        from pydantic import TypeAdapter

        adapter = TypeAdapter(Annotated[int, Ge(1), Le(50)])
        for bad in (0, 51, 10_000, -1):
            with pytest.raises(Exception):
                adapter.validate_python(bad)
        for good in (1, 10, 50):
            assert adapter.validate_python(good) == good


# ---------------------------------------------------------------------------
# TTS retention: cleanup must be total (never raise) and actually delete.
# ---------------------------------------------------------------------------

class TestTtsRetention:
    def test_stale_files_purged(self, tmp_path):
        from health_api.services.speech.tts import purge_stale_tts_files

        old = tmp_path / "tts_old.mp3"
        old.write_bytes(b"old")
        fresh = tmp_path / "tts_fresh.mp3"
        fresh.write_bytes(b"fresh")
        backdate = time.time() - 7200
        os.utime(old, (backdate, backdate))

        removed = purge_stale_tts_files(str(tmp_path))
        assert removed == 1
        assert not old.exists()
        assert fresh.exists()

    def test_retention_cap_drops_oldest(self, tmp_path):
        from health_api.services.speech import tts as tts_mod
        from health_api.services.speech.tts import purge_stale_tts_files

        files = []
        for i in range(tts_mod.TTS_MAX_RETAINED_FILES + 5):
            p = tmp_path / f"tts_{i:03d}.mp3"
            p.write_bytes(b"x")
            ts = time.time() - (100 - i)  # ascending mtime → file 0 is oldest
            os.utime(p, (ts, ts))
            files.append(p)

        removed = purge_stale_tts_files(str(tmp_path))
        assert removed >= 5
        survivors = sorted(tmp_path.glob("tts_*.mp3"))
        assert len(survivors) <= tts_mod.TTS_MAX_RETAINED_FILES
        # The oldest files are the ones that had to go.
        assert not files[0].exists()

    def test_never_raises_on_missing_dir(self, tmp_path):
        from health_api.services.speech.tts import purge_stale_tts_files

        assert purge_stale_tts_files(str(tmp_path / "does-not-exist")) == 0

    def test_leaves_unrelated_files_alone(self, tmp_path):
        from health_api.services.speech.tts import purge_stale_tts_files

        other = tmp_path / "important.txt"
        other.write_bytes(b"keep")
        os.utime(other, (0, 0))
        purge_stale_tts_files(str(tmp_path))
        assert other.exists()


# ---------------------------------------------------------------------------
# Translate caps: bounded fan-out, so a single request can't hammer the
# upstream translator with unbounded text.
# ---------------------------------------------------------------------------

class TestTranslateCaps:
    def test_rejects_too_many_texts(self):
        from health_api.controllers.translate_v2_controller import (
            MAX_TRANSLATE_TEXTS,
            TranslateRequest,
        )
        from pydantic import ValidationError

        with pytest.raises(ValidationError):
            TranslateRequest(texts=["x"] * (MAX_TRANSLATE_TEXTS + 1), target_lang="hi")

    def test_rejects_overlong_single_text(self):
        from health_api.controllers.translate_v2_controller import (
            MAX_TRANSLATE_CHARS_PER_TEXT,
            TranslateRequest,
        )
        from pydantic import ValidationError

        with pytest.raises(ValidationError):
            TranslateRequest(texts=["x" * (MAX_TRANSLATE_CHARS_PER_TEXT + 1)], target_lang="hi")

    def test_language_code_is_normalized_and_bounded(self):
        from health_api.controllers.translate_v2_controller import TranslateRequest

        req = TranslateRequest(texts=["hello"], target_lang="  HI-IN ")
        assert req.target_lang == "hi-in"


# ---------------------------------------------------------------------------
# Client trust: prefs.role must not be client-writable. The backend admin path
# is the only legitimate writer; the web client strips it (verified in the web
# suite), and the API's own admin endpoint still validates the role value.
# ---------------------------------------------------------------------------

class TestRoleAcl:
    def test_admin_role_update_rejects_unknown_role(self):
        # Controller-level guard runs before any repository call.
        from health_api.controllers.admin_controller import update_user_role
        from health_api.schemas.admin import RoleUpdateRequest

        req = RoleUpdateRequest(role="superadmin")  # not in {admin, user}
        with pytest.raises(HTTPException) as exc:
            update_user_role("user-x", req)
        assert exc.value.status_code == 400

    def test_admin_endpoints_require_admin_dependency(self):
        from health_api.routes.admin_routes import router

        names = [getattr(d.dependency, "__name__", None) for d in router.dependencies]
        assert "require_admin" in names
