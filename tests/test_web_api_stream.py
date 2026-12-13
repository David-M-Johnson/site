from __future__ import annotations

import json
from pathlib import Path

import pytest

fastapi = pytest.importorskip("fastapi")
from fastapi.testclient import TestClient

from david_cite.config import AppConfig
from david_cite.constants import FALLBACK_MESSAGE
from david_cite.ingest import run_ingest
from david_cite.llm.base import LLMBackend, Message
from david_cite.web_api import create_app


def _collect_sse_events(response) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    current_event = ""
    data_lines: list[str] = []

    for raw_line in response.iter_lines():
        line = raw_line.decode("utf-8") if isinstance(raw_line, bytes) else raw_line
        if not line:
            if current_event and data_lines:
                payload = json.loads("\n".join(data_lines))
                events.append((current_event, payload))
            current_event = ""
            data_lines = []
            continue
        if line.startswith("event:"):
            current_event = line.split(":", 1)[1].strip()
        elif line.startswith("data:"):
            data_lines.append(line.split(":", 1)[1].strip())

    if current_event and data_lines:
        payload = json.loads("\n".join(data_lines))
        events.append((current_event, payload))
    return events


def test_api_chat_stream_returns_fallback_when_confidence_forced_low(
    tmp_path: Path,
    patch_backends: tuple,
) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "writing").mkdir(parents=True)
    (corpus / "writing" / "essay.md").write_text(
        "# Essay\n\nThis is a note about architecture and systems.\n",
        encoding="utf-8",
    )

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    cfg.answer.general_min_top = 0.99
    cfg.answer.general_min_mean = 0.99
    run_ingest(cfg)

    static_dir = tmp_path / "out"
    static_dir.mkdir(parents=True)
    (static_dir / "index.html").write_text("<html><body>ok</body></html>", encoding="utf-8")

    app = create_app(cfg, static_dir=static_dir)
    client = TestClient(app)

    with client.stream("POST", "/api/chat/stream", json={"message": "what is your zodiac sign?"}) as response:
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        events = _collect_sse_events(response)

    assert any(event == "meta" for event, _ in events)
    assert any(event == "token" for event, _ in events)

    sources = next(payload for event, payload in events if event == "sources")
    done = next(payload for event, payload in events if event == "done")
    assert done["used_fallback"] is True
    assert done["final_text"] == FALLBACK_MESSAGE
    assert sources["sources"] == []


def test_api_chat_stream_fallback_queues_email_notification(
    tmp_path: Path,
    patch_backends: tuple,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "writing").mkdir(parents=True)
    (corpus / "writing" / "essay.md").write_text(
        "# Essay\n\nThis is a note about architecture and systems.\n",
        encoding="utf-8",
    )

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    cfg.answer.general_min_top = 0.99
    cfg.answer.general_min_mean = 0.99
    run_ingest(cfg)

    static_dir = tmp_path / "out"
    static_dir.mkdir(parents=True)
    (static_dir / "index.html").write_text("<html><body>ok</body></html>", encoding="utf-8")

    monkeypatch.setenv("DAVID_CITE_NOTIFY_EMAIL_ENABLED", "1")
    monkeypatch.setenv("DAVID_CITE_NOTIFY_EMAIL_TO", "dmj68@cornell.edu")
    monkeypatch.setenv("DAVID_CITE_NOTIFY_EMAIL_FROM", "dmj68@cornell.edu")
    monkeypatch.setenv("DAVID_CITE_NOTIFY_EMAIL_SMTP_HOST", "smtp.example.com")

    app = create_app(cfg, static_dir=static_dir)
    calls: list[dict[str, object]] = []

    def fake_notify_unanswered(*, question: str, trace_id: str, reasons: list[str], endpoint: str, ip_hash: str) -> None:
        calls.append(
            {
                "question": question,
                "trace_id": trace_id,
                "reasons": reasons,
                "endpoint": endpoint,
                "ip_hash": ip_hash,
            }
        )

    monkeypatch.setattr(app.state.server_state.notifier, "notify_unanswered", fake_notify_unanswered)
    client = TestClient(app)

    with client.stream("POST", "/api/chat/stream", json={"message": "what is your zodiac sign?"}) as response:
        assert response.status_code == 200
        events = _collect_sse_events(response)

    done = next(payload for event, payload in events if event == "done")
    assert done["used_fallback"] is True
    assert len(calls) == 1
    assert calls[0]["question"] == "what is your zodiac sign?"
    assert calls[0]["endpoint"] == "/api/chat/stream"
    assert isinstance(calls[0]["trace_id"], str)
    assert calls[0]["trace_id"]


def test_stream_test_endpoint_emits_incremental_events(
    tmp_path: Path,
    patch_backends: tuple,
) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "writing").mkdir(parents=True)
    (corpus / "writing" / "essay.md").write_text("# Essay\n\nHello.\n", encoding="utf-8")

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    run_ingest(cfg)

    static_dir = tmp_path / "out"
    static_dir.mkdir(parents=True)
    (static_dir / "index.html").write_text("<html><body>ok</body></html>", encoding="utf-8")

    app = create_app(cfg, static_dir=static_dir)
    client = TestClient(app)

    with client.stream("GET", "/api/stream_test") as response:
        assert response.status_code == 200
        events = _collect_sse_events(response)

    token_events = [payload for event, payload in events if event == "token"]
    done = next(payload for event, payload in events if event == "done")
    assert len(token_events) == 40
    assert all("ts_ms" in payload for payload in token_events)
    assert "elapsed_ms" in done


def test_api_chat_stream_returns_answer_and_sources(
    tmp_path: Path,
    patch_backends: tuple,
) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "identity").mkdir(parents=True)
    (corpus / "identity" / "about.md").write_text(
        "# About\n\nMy name is David M. Johnson.\n",
        encoding="utf-8",
    )

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    cfg.answer.identity_min_chars = 20
    cfg.answer.min_evidence_chars = 20
    cfg.answer.min_evidence_tokens = 4
    run_ingest(cfg)

    static_dir = tmp_path / "out"
    static_dir.mkdir(parents=True)
    (static_dir / "index.html").write_text("<html><body>ok</body></html>", encoding="utf-8")

    app = create_app(cfg, static_dir=static_dir)
    client = TestClient(app)

    with client.stream("POST", "/api/chat/stream", json={"message": "what is your name?"}) as response:
        assert response.status_code == 200
        events = _collect_sse_events(response)

    done = next(payload for event, payload in events if event == "done")
    sources = next(payload for event, payload in events if event == "sources")

    assert done["used_fallback"] is False
    assert "David" in done["final_text"]
    assert isinstance(sources["sources"], list)
    assert sources["sources"]
    assert sources["sources"][0]["path"].endswith(".md")


class InvalidCitationStreamingLLMBackend(LLMBackend):
    @property
    def name(self) -> str:
        return "invalid-stream-llm"

    def generate(
        self,
        messages: list[Message],
        *,
        max_new_tokens: int,
        temperature: float,
    ) -> str:
        return (
            "Answer:\n"
            "My name is David M. Johnson.\n\n"
            "Sources:\n"
            "- [S1] identity/about.md | About | about-0001"
        )

    def stream_generate(
        self,
        messages: list[Message],
        *,
        max_new_tokens: int,
        temperature: float,
    ) -> list[str]:
        generated = self.generate(
            messages,
            max_new_tokens=max_new_tokens,
            temperature=temperature,
        )
        chunk_size = 10
        return [generated[index : index + chunk_size] for index in range(0, len(generated), chunk_size)]


class UnknownCitationStreamingLLMBackend(LLMBackend):
    @property
    def name(self) -> str:
        return "unknown-citation-stream-llm"

    def generate(
        self,
        messages: list[Message],
        *,
        max_new_tokens: int,
        temperature: float,
    ) -> str:
        return (
            "Answer:\n"
            "I live in Ithaca, New York. [S99]\n\n"
            "Sources:\n"
            "- [S99] path | section | chunk_id"
        )

    def stream_generate(
        self,
        messages: list[Message],
        *,
        max_new_tokens: int,
        temperature: float,
    ) -> list[str]:
        generated = self.generate(
            messages,
            max_new_tokens=max_new_tokens,
            temperature=temperature,
        )
        chunk_size = 10
        return [generated[index : index + chunk_size] for index in range(0, len(generated), chunk_size)]


def test_api_chat_stream_preserves_streamed_answer_after_tokens_start(
    tmp_path: Path,
    patch_backends: tuple,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "identity").mkdir(parents=True)
    (corpus / "identity" / "about.md").write_text(
        "# About\n\nMy name is David M. Johnson.\n",
        encoding="utf-8",
    )

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    cfg.answer.identity_min_chars = 1
    cfg.answer.min_evidence_chars = 1
    cfg.answer.min_evidence_tokens = 1
    run_ingest(cfg)

    static_dir = tmp_path / "out"
    static_dir.mkdir(parents=True)
    (static_dir / "index.html").write_text("<html><body>ok</body></html>", encoding="utf-8")

    monkeypatch.setattr(
        "david_cite.engine.create_llm_backend",
        lambda _cfg: InvalidCitationStreamingLLMBackend(),
    )

    app = create_app(cfg, static_dir=static_dir)
    client = TestClient(app)

    with client.stream("POST", "/api/chat/stream", json={"message": "what is your name?"}) as response:
        assert response.status_code == 200
        events = _collect_sse_events(response)

    token_events = [payload for event, payload in events if event == "token"]
    replace_events = [payload for event, payload in events if event == "replace"]
    sources = next(payload for event, payload in events if event == "sources")
    done = next(payload for event, payload in events if event == "done")

    assert token_events
    assert done["used_fallback"] is False
    assert done["final_text"] == "My name is David M. Johnson."
    assert all(payload["text"] != FALLBACK_MESSAGE for payload in replace_events)
    assert isinstance(sources["sources"], list)
    assert sources["sources"]
    assert sources["sources"][0]["path"] == "identity/about.md"


def test_api_chat_stream_rejects_unknown_streamed_citation_labels(
    tmp_path: Path,
    patch_backends: tuple,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "identity").mkdir(parents=True)
    (corpus / "identity" / "about.md").write_text(
        "# About\n\nI live in Ithaca, New York.\n",
        encoding="utf-8",
    )

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    cfg.answer.identity_min_chars = 1
    cfg.answer.min_evidence_chars = 1
    cfg.answer.min_evidence_tokens = 1
    run_ingest(cfg)

    static_dir = tmp_path / "out"
    static_dir.mkdir(parents=True)
    (static_dir / "index.html").write_text("<html><body>ok</body></html>", encoding="utf-8")

    monkeypatch.setattr(
        "david_cite.engine.create_llm_backend",
        lambda _cfg: UnknownCitationStreamingLLMBackend(),
    )

    app = create_app(cfg, static_dir=static_dir)
    client = TestClient(app)

    with client.stream("POST", "/api/chat/stream", json={"message": "where do you live?"}) as response:
        assert response.status_code == 200
        events = _collect_sse_events(response)

    token_events = [payload for event, payload in events if event == "token"]
    replace_events = [payload for event, payload in events if event == "replace"]
    sources = next(payload for event, payload in events if event == "sources")
    done = next(payload for event, payload in events if event == "done")

    assert token_events
    assert replace_events
    assert replace_events[-1]["text"] == FALLBACK_MESSAGE
    assert done["used_fallback"] is True
    assert done["final_text"] == FALLBACK_MESSAGE
    assert sources["sources"] == []


def test_api_chat_stream_rate_limit_returns_429_with_retry_after(
    tmp_path: Path,
    patch_backends: tuple,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "identity").mkdir(parents=True)
    (corpus / "identity" / "about.md").write_text(
        "# About\n\nMy name is David M. Johnson.\n",
        encoding="utf-8",
    )

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    run_ingest(cfg)

    static_dir = tmp_path / "out"
    static_dir.mkdir(parents=True)
    (static_dir / "index.html").write_text("<html><body>ok</body></html>", encoding="utf-8")

    monkeypatch.setenv("DAVID_CITE_RATE_LIMIT_BURST_MAX_REQUESTS", "1")
    monkeypatch.setenv("DAVID_CITE_RATE_LIMIT_BURST_WINDOW_SECONDS", "60")
    monkeypatch.setenv("DAVID_CITE_RATE_LIMIT_SUSTAINED_MAX_REQUESTS", "10")
    monkeypatch.setenv("DAVID_CITE_RATE_LIMIT_SUSTAINED_WINDOW_SECONDS", "3600")
    monkeypatch.setenv("DAVID_CITE_RATE_LIMIT_MAX_IN_FLIGHT", "2")

    app = create_app(cfg, static_dir=static_dir)
    client = TestClient(app)

    with client.stream("POST", "/api/chat/stream", json={"message": "what is your name?"}) as first:
        assert first.status_code == 200
        _collect_sse_events(first)

    with client.stream("POST", "/api/chat/stream", json={"message": "what is your name?"}) as second:
        assert second.status_code == 429
        second.read()
        payload = second.json()

    assert "Retry-After" in second.headers
    assert "Rate limit exceeded" in payload["detail"]
