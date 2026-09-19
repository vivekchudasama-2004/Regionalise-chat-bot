"""Unit tests for retention helpers (COMP-H2).

Hermetic by design: health_api.services.retention imports nothing but the
standard library, so this module collects and runs without Appwrite
credentials — unlike controller-coupled tests that require a live .env.
"""
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "src"))

from health_api.services.retention import (
    SEARCH_LOG_RETENTION_DAYS,
    extract_storage_file_id,
)


def test_extract_file_id_from_view_url():
    url = (
        "https://nyc.cloud.appwrite.io/v1/storage/buckets/health-app-storage"
        "/files/abc123XYZ/view?project=proj"
    )
    assert extract_storage_file_id(url) == "abc123XYZ"


def test_extract_file_id_from_download_url():
    url = "https://host/v1/storage/buckets/b/files/file_9/download"
    assert extract_storage_file_id(url) == "file_9"


def test_extract_file_id_rejects_garbage():
    assert extract_storage_file_id(None) is None
    assert extract_storage_file_id("") is None
    assert extract_storage_file_id("not a url") is None
    assert extract_storage_file_id("https://host/v1/storage/buckets/b/view") is None
    assert extract_storage_file_id("https://evil.example/filesabc/view") is None


def test_retention_schedule_constant():
    # Mirrors docs/RETENTION.md: search analytics rows live 90 days.
    assert SEARCH_LOG_RETENTION_DAYS == 90
