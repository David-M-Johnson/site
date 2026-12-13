from __future__ import annotations

from pathlib import Path

import pytest

fastapi = pytest.importorskip("fastapi")
from fastapi import Request
from fastapi.testclient import TestClient

from david_cite.config import AppConfig
from david_cite.constants import FALLBACK_MESSAGE
from david_cite.ingest import run_ingest
from david_cite.web_api import InMemoryRateLimiter, _best_client_ip, create_app


def test_api_chat_returns_fallback_when_confidence_forced_low(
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

    response = client.post("/api/chat", json={"message": "what is your zodiac sign?"})

    assert response.status_code == 200
    payload = response.json()
    assert payload["used_fallback"] is True
    assert payload["answer"] == FALLBACK_MESSAGE
    assert payload["sources"] == []
    assert isinstance(payload["trace_id"], str)
    assert payload["trace_id"]


def test_api_chat_fallback_queues_email_notification(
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

    response = client.post("/api/chat", json={"message": "what is your zodiac sign?"})

    assert response.status_code == 200
    assert response.json()["used_fallback"] is True
    assert len(calls) == 1
    assert calls[0]["question"] == "what is your zodiac sign?"
    assert calls[0]["endpoint"] == "/api/chat"
    assert isinstance(calls[0]["trace_id"], str)
    assert calls[0]["trace_id"]


def test_api_chat_rate_limit_returns_429_with_retry_after(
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

    first = client.post("/api/chat", json={"message": "what is your name?"})
    second = client.post("/api/chat", json={"message": "what is your name?"})

    assert first.status_code == 200
    assert first.headers["X-RateLimit-Limit-Burst"] == "1"
    assert first.headers["X-RateLimit-Remaining-Burst"] == "0"
    assert first.headers["X-RateLimit-Limit-Concurrent"] == "2"
    assert second.status_code == 429
    assert "Retry-After" in second.headers
    assert "Rate limit exceeded" in second.json()["detail"]


def test_in_memory_rate_limiter_blocks_overlapping_requests() -> None:
    limiter = InMemoryRateLimiter(
        burst_max_requests=8,
        burst_window_seconds=60,
        sustained_max_requests=30,
        sustained_window_seconds=3600,
        max_in_flight=1,
    )

    first = limiter.acquire("test-key")
    second = limiter.acquire("test-key")

    assert first.allowed is True
    assert second.allowed is False
    assert second.reason == "concurrent"
    assert second.retry_after == 1

    limiter.release("test-key")
    third = limiter.acquire("test-key")
    assert third.allowed is True


def test_best_client_ip_uses_socket_address_when_proxy_headers_disabled() -> None:
    request = Request(
        {
            "type": "http",
            "headers": [(b"x-forwarded-for", b"203.0.113.10, 198.51.100.20")],
            "client": ("127.0.0.1", 12345),
        }
    )

    assert _best_client_ip(request, trust_x_forwarded_for=False) == "127.0.0.1"


def test_best_client_ip_uses_forwarded_header_when_enabled() -> None:
    request = Request(
        {
            "type": "http",
            "headers": [(b"x-forwarded-for", b"203.0.113.10, 198.51.100.20")],
            "client": ("127.0.0.1", 12345),
        }
    )

    assert _best_client_ip(request, trust_x_forwarded_for=True) == "203.0.113.10"


def test_create_app_uses_production_cors_origins_env(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    static_dir = tmp_path / "out"
    static_dir.mkdir(parents=True)
    (static_dir / "index.html").write_text("<html><body>ok</body></html>", encoding="utf-8")

    cfg = AppConfig(corpus_dir=str(tmp_path / "corpus"), db_path=str(tmp_path / "db.sqlite3"))
    monkeypatch.setenv("DAVID_CITE_CORS_ORIGINS", "https://example.com")
    monkeypatch.delenv("DAVID_CITE_DEV_CORS_ORIGINS", raising=False)

    app = create_app(cfg, static_dir=static_dir)
    client = TestClient(app)

    response = client.options(
        "/api/health",
        headers={
            "Origin": "https://example.com",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "https://example.com"
