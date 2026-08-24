"""Path-safety tests for the upload/delete filename sanitizer.

Contract of `_safe_join`:
  - any directory components are flattened away (basename only),
    so the resolved path can never escape the base directory;
  - empty / dot / dot-dot / hidden / NUL-containing names are rejected.

Run in CI (deps installed):  pytest backend_fastapi/tests -q
"""

import os
import sys
from pathlib import Path

import pytest
from fastapi import HTTPException

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from routers.ingest import _safe_join  # noqa: E402


def _assert_inside(result: str, base: str):
    assert os.path.abspath(result).startswith(os.path.abspath(base) + os.sep)


class TestSafeJoinContainment:
    """Whatever comes in, the result must stay inside the base directory."""

    def test_simple_filename_allowed(self, tmp_path):
        result = _safe_join(str(tmp_path), "report.pdf")
        _assert_inside(result, str(tmp_path))

    def test_parent_traversal_cannot_escape(self, tmp_path):
        result = _safe_join(str(tmp_path), "../../etc/passwd")
        _assert_inside(result, str(tmp_path))

    def test_absolute_path_cannot_escape(self, tmp_path):
        result = _safe_join(str(tmp_path), "/etc/passwd")
        _assert_inside(result, str(tmp_path))

    def test_windows_drive_path_cannot_escape(self, tmp_path):
        result = _safe_join(str(tmp_path), "C:\\Windows\\system32\\config")
        _assert_inside(result, str(tmp_path))

    def test_mixed_backslash_traversal_cannot_escape(self, tmp_path):
        result = _safe_join(str(tmp_path), "..\\..\\secret.txt")
        _assert_inside(result, str(tmp_path))


class TestSafeJoinRejections:
    def test_dot_dot_as_name_rejected(self, tmp_path):
        with pytest.raises(HTTPException) as exc:
            _safe_join(str(tmp_path), "..")
        assert exc.value.status_code == 400

    def test_hidden_file_rejected(self, tmp_path):
        with pytest.raises(HTTPException):
            _safe_join(str(tmp_path), ".env")

    def test_null_byte_rejected(self, tmp_path):
        with pytest.raises(HTTPException):
            _safe_join(str(tmp_path), "file.pdf\x00.txt")

    def test_empty_name_rejected(self, tmp_path):
        with pytest.raises(HTTPException):
            _safe_join(str(tmp_path), "")
