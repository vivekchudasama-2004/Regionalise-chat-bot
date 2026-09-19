"""PERF-03 runtime measurements: report p50/p95 where feasible.

What is measured (all local, no network/LLM):
  - hospital text search latency (cached CSV + precomputed coords)
  - hospital geo search latency (vectorized Haversine over materialized numerics)
  - query_cache put/get roundtrip
  - DF_CACHE (chat LRU) put/get roundtrip

The timings print as a small report (visible with `pytest -s`); the asserts
are deliberately loose upper bounds — they catch pathological regressions
(e.g. re-reading the 10MB CSV per request), not 10% jitter.

Run:  pytest tests/unit/test_perf.py -q
"""
import statistics
import time

ITERATIONS = 21  # odd: exact median; keeps the 10MB-CSV suite to seconds


def _percentile(sorted_vals: list[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    rank = (len(sorted_vals) - 1) * (pct / 100.0)
    low, high = int(rank), min(int(rank) + 1, len(sorted_vals) - 1)
    frac = rank - low
    return sorted_vals[low] * (1 - frac) + sorted_vals[high] * frac


def _timeit(fn, n: int = ITERATIONS) -> tuple[float, float]:
    samples = []
    for _ in range(n):
        start = time.perf_counter()
        fn()
        samples.append((time.perf_counter() - start) * 1000.0)
    samples.sort()
    return _percentile(samples, 50), _percentile(samples, 95)


def _report(name: str, p50: float, p95: float, bound_ms: float) -> None:
    print(f"[perf] {name}: p50={p50:.2f}ms p95={p95:.2f}ms (bound {bound_ms:.0f}ms)")
    assert p95 < bound_ms, f"{name} p95 {p95:.2f}ms exceeded {bound_ms:.0f}ms"


class TestHospitalSearchPerf:
    def test_text_search_p50_p95(self):
        from health_api.repositories.hospital_repository import hospital_repository

        p50, p95 = _timeit(lambda: hospital_repository.search(query="hospital", limit=10))
        _report("hospital text search", p50, p95, bound_ms=5000)

    def test_geo_search_p50_p95(self):
        from health_api.repositories.hospital_repository import hospital_repository

        # Andheri West, Mumbai — exercises the vectorized Haversine path.
        p50, p95 = _timeit(
            lambda: hospital_repository.search(lat=19.13, lng=72.81, limit=10)
        )
        _report("hospital geo search", p50, p95, bound_ms=5000)

    def test_cities_cached(self, tmp_path):
        import pandas as pd

        from health_api.repositories.hospital_repository import HospitalRepository

        csv = tmp_path / "hosp.csv"
        pd.DataFrame(
            {
                "Hospital_Name": ["A General", "B Care", "C Clinic"],
                "City": ["Mumbai", "Pune", "Mumbai"],
                "Location_Coordinates": ["19.07, 72.87", "18.52, 73.85", "19.07, 72.88"],
            }
        ).to_csv(csv, index=False)
        repo = HospitalRepository(csv_path=str(csv))

        first = repo.cities()
        assert first == ["Mumbai", "Pune"]
        p50, p95 = _timeit(repo.cities, n=101)
        _report("hospital cities (cached)", p50, p95, bound_ms=100)
        assert repo.cities() == first
        # Cached copy is defensive: mutating the result can't corrupt the cache.
        first.append("Bogus")
        assert repo.cities() == ["Mumbai", "Pune"]

    def test_precomputed_coordinates(self, tmp_path):
        import numpy as np
        import pandas as pd

        from health_api.repositories.hospital_repository import HospitalRepository

        csv = tmp_path / "geo.csv"
        pd.DataFrame(
            {
                "Hospital_Name": ["Near One", "Far Away"],
                "City": ["Mumbai", "Delhi"],
                "Location_Coordinates": ["19.13, 72.81", "28.61, 77.20"],
            }
        ).to_csv(csv, index=False)
        repo = HospitalRepository(csv_path=str(csv))

        # DB-01 equivalent fix: parsed once at load, not split per request.
        assert np.isfinite(repo._df["_lat"]).all()
        assert np.isfinite(repo._df["_lng"]).all()
        hits = repo.search(lat=19.13, lng=72.81, limit=10)
        names = [h.get("Hospital_Name") or h.get("name") for h in hits]
        assert any("Near One" in str(n) for n in names)
        assert not any("Far Away" in str(n) for n in names)


class TestCachePerf:
    def test_query_cache_roundtrip(self):
        from health_api.services.rag import query_cache

        query_cache.clear()
        query_cache.put("perf probe?", "en-in", "probe answer", [])
        p50, p95 = _timeit(lambda: query_cache.get("perf probe?", "en-in"), n=501)
        _report("query_cache get (hit)", p50, p95, bound_ms=50)
        query_cache.clear()

    def test_df_cache_lru_bound(self):
        from health_api.controllers import chat_controller

        assert chat_controller._DF_CACHE_MAX_ENTRIES == 10
        for i in range(15):
            chat_controller._df_cache_put(f"probe-{i}", object())
        assert len(chat_controller.DF_CACHE) <= 10
        # Most-recently-used key survives eviction pressure.
        assert chat_controller._df_cache_get("probe-14") is not None
        assert chat_controller._df_cache_get("probe-0") is None


class TestTtsRetentionPerf:
    def test_purge_is_fast_and_safe(self, tmp_path):
        from health_api.services.speech.tts import purge_stale_tts_files

        (tmp_path / "keep.txt").write_text("not ours")
        p50, p95 = _timeit(lambda: purge_stale_tts_files(str(tmp_path)), n=11)
        _report("tts purge sweep", p50, p95, bound_ms=1000)
        assert (tmp_path / "keep.txt").exists()  # never touches foreign files

    def test_statistics_median_sanity(self):
        assert statistics.median([3, 1, 2]) == 2
