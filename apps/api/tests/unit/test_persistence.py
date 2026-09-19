"""DB-01 persistence test: seed N -> down/up -> count N.

Covers the file-backed stores that must survive a process restart:
  - feedback_store (JSONL next to the vector store)
  - ingest_state dedup sidecar (JSON next to the vector store)

"Down/up" is simulated with importlib.reload (drops all in-memory module
state, exactly what a restart does); the files live in tmp_path so the test
is hermetic — no Appwrite, no Chroma, no network.

Run:  pytest tests/unit/test_persistence.py -q
"""
import importlib

import health_api.services.rag.feedback_store as feedback_store
import health_api.services.rag.ingest_state as ingest_state

N_SEEDED = 25


def _repoint_feedback(tmp_path, monkeypatch):
    monkeypatch.setattr(feedback_store, "FEEDBACK_PATH", tmp_path / "feedback.jsonl")


def _repoint_sidecar(tmp_path, monkeypatch):
    monkeypatch.setattr(ingest_state, "SIDECAR_PATH", tmp_path / "ingested_files.json")


def _restart(module, repoint):
    """Simulate process down/up: reload drops module state, files persist."""
    reloaded = importlib.reload(module)
    repoint(reloaded)
    return reloaded


class TestFeedbackPersistence:
    def test_seed_N_down_up_count_N(self, tmp_path, monkeypatch):
        _repoint_feedback(tmp_path, monkeypatch)

        for i in range(N_SEEDED):
            feedback_store.record_feedback(
                user_id=f"user-{i % 5}",
                question=f"persistence probe question {i}",
                answer=f"persistence probe answer {i}",
                rating=1 if i % 2 == 0 else -1,
                sources=[{"label": "Doc 1", "file": "wk34.pdf", "page": 3}],
            )
        assert feedback_store.summary()["total"] == N_SEEDED

        # --- process down/up ---
        fb = _restart(
            feedback_store, lambda mod: monkeypatch.setattr(mod, "FEEDBACK_PATH", tmp_path / "feedback.jsonl")
        )

        records = fb.load_feedback()
        assert len(records) == N_SEEDED
        assert fb.summary() == {
            "total": N_SEEDED,
            "up": (N_SEEDED + 1) // 2,
            "down": N_SEEDED // 2,
        }
        # Spot-check content survived, oldest-first.
        assert records[0]["question"] == "persistence probe question 0"
        assert records[-1]["question"] == f"persistence probe question {N_SEEDED - 1}"
        assert records[7]["sources"] == [{"label": "Doc 1", "file": "wk34.pdf", "page": 3}]

    def test_empty_store_counts_zero(self, tmp_path, monkeypatch):
        _repoint_feedback(tmp_path, monkeypatch)
        assert feedback_store.load_feedback() == []
        assert feedback_store.summary() == {"total": 0, "up": 0, "down": 0}


class TestIngestStatePersistence:
    def test_hashes_survive_restart(self, tmp_path, monkeypatch):
        _repoint_sidecar(tmp_path, monkeypatch)

        hashes = {f"doc-{i}.pdf": ("ab12" * 16)[:64] for i in range(N_SEEDED)}
        ingest_state.save_hashes(hashes)
        assert ingest_state.load_hashes() == hashes

        # --- process down/up ---
        reloaded_state = _restart(
            ingest_state, lambda mod: monkeypatch.setattr(mod, "SIDECAR_PATH", tmp_path / "ingested_files.json")
        )

        reloaded = reloaded_state.load_hashes()
        assert len(reloaded) == N_SEEDED
        assert reloaded == hashes

        reloaded_state.forget_file("doc-0.pdf")
        assert len(reloaded_state.load_hashes()) == N_SEEDED - 1
