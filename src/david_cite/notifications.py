"""Best-effort email notifications for unanswered chatbot queries."""

from __future__ import annotations

import json
import os
import smtplib
import threading
import time
from collections import deque
from dataclasses import dataclass
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path

from david_cite.config import ConfigError


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default

    normalized = raw.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise ConfigError(f"{name} must be one of 1/0, true/false, yes/no, or on/off")


def _env_int(name: str, default: int, *, min_value: int = 0) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default

    try:
        value = int(raw)
    except ValueError as exc:
        raise ConfigError(f"{name} must be an integer") from exc

    if value < min_value:
        raise ConfigError(f"{name} must be >= {min_value}")
    return value


def _append_json_log(log_path: Path, payload: dict[str, object]) -> None:
    log_path.parent.mkdir(parents=True, exist_ok=True)
    with log_path.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(payload, ensure_ascii=True) + "\n")


@dataclass(frozen=True)
class EmailNotificationConfig:
    enabled: bool = False
    to_address: str = ""
    from_address: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True
    smtp_ssl: bool = False
    connect_timeout_seconds: int = 20
    dedupe_window_seconds: int = 900
    max_per_hour: int = 10
    subject_prefix: str = "[DAVID]"

    @property
    def configured(self) -> bool:
        if not self.enabled:
            return False
        return bool(self.to_address and self.from_address and self.smtp_host)


def load_email_notification_config_from_env() -> EmailNotificationConfig:
    enabled = _env_bool("DAVID_CITE_NOTIFY_EMAIL_ENABLED", False)
    config = EmailNotificationConfig(
        enabled=enabled,
        to_address=os.getenv("DAVID_CITE_NOTIFY_EMAIL_TO", "").strip(),
        from_address=os.getenv("DAVID_CITE_NOTIFY_EMAIL_FROM", "").strip(),
        smtp_host=os.getenv("DAVID_CITE_NOTIFY_EMAIL_SMTP_HOST", "").strip(),
        smtp_port=_env_int("DAVID_CITE_NOTIFY_EMAIL_SMTP_PORT", 587, min_value=1),
        smtp_username=os.getenv("DAVID_CITE_NOTIFY_EMAIL_SMTP_USERNAME", "").strip(),
        smtp_password=os.getenv("DAVID_CITE_NOTIFY_EMAIL_SMTP_PASSWORD", ""),
        smtp_starttls=_env_bool("DAVID_CITE_NOTIFY_EMAIL_SMTP_STARTTLS", True),
        smtp_ssl=_env_bool("DAVID_CITE_NOTIFY_EMAIL_SMTP_SSL", False),
        connect_timeout_seconds=_env_int("DAVID_CITE_NOTIFY_EMAIL_CONNECT_TIMEOUT_SECONDS", 20, min_value=1),
        dedupe_window_seconds=_env_int("DAVID_CITE_NOTIFY_EMAIL_DEDUPE_WINDOW_SECONDS", 900, min_value=0),
        max_per_hour=_env_int("DAVID_CITE_NOTIFY_EMAIL_MAX_PER_HOUR", 10, min_value=1),
        subject_prefix=os.getenv("DAVID_CITE_NOTIFY_EMAIL_SUBJECT_PREFIX", "[DAVID]").strip() or "[DAVID]",
    )

    if enabled and not config.configured:
        raise ConfigError(
            "Email notifications are enabled, but DAVID_CITE_NOTIFY_EMAIL_TO, "
            "DAVID_CITE_NOTIFY_EMAIL_FROM, and DAVID_CITE_NOTIFY_EMAIL_SMTP_HOST must be set."
        )

    return config


class FallbackEmailNotifier:
    def __init__(self, config: EmailNotificationConfig, *, log_path: Path) -> None:
        self.config = config
        self.log_path = log_path
        self._lock = threading.Lock()
        self._recent_questions: dict[str, float] = {}
        self._sent_timestamps: deque[float] = deque()

    @classmethod
    def from_env(cls, *, log_path: Path) -> FallbackEmailNotifier:
        return cls(load_email_notification_config_from_env(), log_path=log_path)

    def notify_unanswered(
        self,
        *,
        question: str,
        trace_id: str,
        reasons: list[str],
        endpoint: str,
        ip_hash: str,
    ) -> None:
        if not self.config.enabled:
            return

        allowed, reason, reservation_key, reservation_at = self._reserve(question)
        if not allowed:
            self._log(
                {
                    "ts": int(time.time()),
                    "notification": "skipped",
                    "skip_reason": reason,
                    "trace_id": trace_id,
                    "ip_hash": ip_hash,
                    "endpoint": endpoint,
                }
            )
            return

        try:
            message = self._build_message(
                question=question,
                trace_id=trace_id,
                reasons=reasons,
                endpoint=endpoint,
                ip_hash=ip_hash,
            )
            self._send_message(message)
        except Exception as exc:  # noqa: BLE001
            self._rollback(reservation_key, reservation_at)
            self._log(
                {
                    "ts": int(time.time()),
                    "notification": "failed",
                    "trace_id": trace_id,
                    "ip_hash": ip_hash,
                    "endpoint": endpoint,
                    "error": str(exc),
                }
            )
            return

        self._log(
            {
                "ts": int(time.time()),
                "notification": "sent",
                "trace_id": trace_id,
                "ip_hash": ip_hash,
                "endpoint": endpoint,
            }
        )

    def _reserve(self, question: str) -> tuple[bool, str, str, float]:
        now = time.time()
        normalized = " ".join(question.split()).strip().lower()
        with self._lock:
            while self._sent_timestamps and self._sent_timestamps[0] <= now - 3600:
                self._sent_timestamps.popleft()

            if self.config.dedupe_window_seconds > 0:
                expired = [
                    key
                    for key, seen_at in self._recent_questions.items()
                    if seen_at <= now - self.config.dedupe_window_seconds
                ]
                for key in expired:
                    self._recent_questions.pop(key, None)

            if len(self._sent_timestamps) >= self.config.max_per_hour:
                return False, "hourly_cap", normalized, 0.0

            if normalized and normalized in self._recent_questions:
                return False, "duplicate_question", normalized, 0.0

            self._sent_timestamps.append(now)
            if normalized:
                self._recent_questions[normalized] = now
            return True, "ok", normalized, now

    def _rollback(self, normalized: str, reserved_at: float) -> None:
        if reserved_at <= 0:
            return

        with self._lock:
            if normalized and self._recent_questions.get(normalized) == reserved_at:
                self._recent_questions.pop(normalized, None)

            try:
                self._sent_timestamps.remove(reserved_at)
            except ValueError:
                pass

    def _build_message(
        self,
        *,
        question: str,
        trace_id: str,
        reasons: list[str],
        endpoint: str,
        ip_hash: str,
    ) -> EmailMessage:
        timestamp = datetime.now(timezone.utc).isoformat()
        subject_prefix = f"{self.config.subject_prefix} " if self.config.subject_prefix else ""

        message = EmailMessage()
        message["Subject"] = f"{subject_prefix}Unanswered chatbot question"
        message["From"] = self.config.from_address
        message["To"] = self.config.to_address
        body_lines = [
            "The chatbot fell back on a user question.",
            "",
            f"Time (UTC): {timestamp}",
            f"Endpoint: {endpoint}",
            f"Trace ID: {trace_id}",
            f"IP hash: {ip_hash}",
            "",
            "Question:",
            question,
            "",
            "Fallback reasons:",
            *(reasons or ["(none provided)"]),
        ]
        message.set_content("\n".join(body_lines))
        return message

    def _send_message(self, message: EmailMessage) -> None:
        if self.config.smtp_ssl:
            with smtplib.SMTP_SSL(
                self.config.smtp_host,
                self.config.smtp_port,
                timeout=self.config.connect_timeout_seconds,
            ) as server:
                self._login_and_send(server, message)
            return

        with smtplib.SMTP(
            self.config.smtp_host,
            self.config.smtp_port,
            timeout=self.config.connect_timeout_seconds,
        ) as server:
            server.ehlo()
            if self.config.smtp_starttls:
                server.starttls()
                server.ehlo()
            self._login_and_send(server, message)

    def _login_and_send(self, server: smtplib.SMTP, message: EmailMessage) -> None:
        if self.config.smtp_username:
            server.login(self.config.smtp_username, self.config.smtp_password)
        server.send_message(message)

    def _log(self, payload: dict[str, object]) -> None:
        _append_json_log(self.log_path, payload)
