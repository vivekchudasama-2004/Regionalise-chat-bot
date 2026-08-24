"""Tests for OTP hashing and the in-memory rate limiter (health_api.controllers.auth_controller)."""

import time

from health_api.controllers.auth_controller import _hash_otp, _rate_limit_ok  # noqa: E402


class TestHashOtp:
    def test_deterministic(self):
        assert _hash_otp("a@b.com", "123456") == _hash_otp("a@b.com", "123456")

    def test_differs_per_email(self):
        # same code for a different email must produce a different hash
        assert _hash_otp("a@b.com", "123456") != _hash_otp("c@d.com", "123456")

    def test_differs_per_code(self):
        assert _hash_otp("a@b.com", "123456") != _hash_otp("a@b.com", "654321")

    def test_case_insensitive_email(self):
        assert _hash_otp("A@B.com", "123456") == _hash_otp("a@b.com", "123456")

    def test_output_is_hex_digest(self):
        h = _hash_otp("a@b.com", "123456")
        assert len(h) == 64
        int(h, 16)  # must parse as hex


class TestRateLimiter:
    def test_allows_under_limit(self):
        key = f"test:{time.time()}"
        results = [_rate_limit_ok(key, max_attempts=3, window_seconds=60) for _ in range(3)]
        assert all(results)

    def test_blocks_over_limit(self):
        key = f"test:{time.time()}"
        for _ in range(3):
            _rate_limit_ok(key, max_attempts=3, window_seconds=60)
        assert not _rate_limit_ok(key, max_attempts=3, window_seconds=60)

    def test_window_expiry_restores_access(self, monkeypatch):
        now = time.time()
        monkeypatch.setattr(time, "time", lambda: now)
        key = f"test:{now}"
        for _ in range(3):
            _rate_limit_ok(key, max_attempts=3, window_seconds=60)
        assert not _rate_limit_ok(key, max_attempts=3, window_seconds=60)

        # advance past the window
        monkeypatch.setattr(time, "time", lambda: now + 61)
        assert _rate_limit_ok(key, max_attempts=3, window_seconds=60)
