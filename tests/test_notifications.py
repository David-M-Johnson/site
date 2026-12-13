from __future__ import annotations

from pathlib import Path

import pytest

from david_cite.notifications import EmailNotificationConfig, FallbackEmailNotifier


def test_fallback_email_notifier_sends_message(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    notifier = FallbackEmailNotifier(
        EmailNotificationConfig(
            enabled=True,
            to_address="dmj68@cornell.edu",
            from_address="dmj68@cornell.edu",
            smtp_host="smtp.example.com",
            smtp_port=587,
        ),
        log_path=tmp_path / "api.log",
    )

    delivered: list[tuple[str, str, str]] = []

    def fake_send(message) -> None:
        delivered.append((message["To"], message["From"], message.get_content()))

    monkeypatch.setattr(notifier, "_send_message", fake_send)

    notifier.notify_unanswered(
        question="what is your zodiac sign?",
        trace_id="trace-123",
        reasons=["Insufficient evidence."],
        endpoint="/api/chat",
        ip_hash="abc123",
    )

    assert len(delivered) == 1
    assert delivered[0][0] == "dmj68@cornell.edu"
    assert delivered[0][1] == "dmj68@cornell.edu"
    assert "what is your zodiac sign?" in delivered[0][2]
    assert "trace-123" in delivered[0][2]


def test_fallback_email_notifier_dedupes_identical_questions(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    notifier = FallbackEmailNotifier(
        EmailNotificationConfig(
            enabled=True,
            to_address="dmj68@cornell.edu",
            from_address="dmj68@cornell.edu",
            smtp_host="smtp.example.com",
            smtp_port=587,
            dedupe_window_seconds=900,
            max_per_hour=10,
        ),
        log_path=tmp_path / "api.log",
    )

    sent: list[str] = []
    monkeypatch.setattr(notifier, "_send_message", lambda message: sent.append(message["Subject"]))

    notifier.notify_unanswered(
        question="What is your zodiac sign?",
        trace_id="trace-1",
        reasons=["Insufficient evidence."],
        endpoint="/api/chat",
        ip_hash="hash-1",
    )
    notifier.notify_unanswered(
        question="  what   is your zodiac sign? ",
        trace_id="trace-2",
        reasons=["Insufficient evidence."],
        endpoint="/api/chat",
        ip_hash="hash-2",
    )

    assert sent == ["[DAVID] Unanswered chatbot question"]


def test_load_email_notification_config_requires_essential_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DAVID_CITE_NOTIFY_EMAIL_ENABLED", "1")
    monkeypatch.delenv("DAVID_CITE_NOTIFY_EMAIL_TO", raising=False)
    monkeypatch.delenv("DAVID_CITE_NOTIFY_EMAIL_FROM", raising=False)
    monkeypatch.delenv("DAVID_CITE_NOTIFY_EMAIL_SMTP_HOST", raising=False)

    with pytest.raises(RuntimeError):
        FallbackEmailNotifier.from_env(log_path=Path("api.log"))
