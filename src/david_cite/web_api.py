"""Unified FastAPI server for david_cite API + static web assets."""

from __future__ import annotations

import asyncio
import hashlib
import json
import os
import re
import threading
import time
from collections import defaultdict, deque
from collections.abc import AsyncIterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from fastapi import BackgroundTasks, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from david_cite.config import AppConfig, ConfigError, RateLimitConfig, load_config
from david_cite.engine import ChatEngine, PreparedAnswerRun, stream_text
from david_cite.models import ChatAnswer
from david_cite.notifications import FallbackEmailNotifier
from david_cite.validation import parse_model_output
from david_cite.vector_store import SQLiteVectorStore

FALLBACK_MESSAGE = (
    "I don't have enough in my notes to answer that confidently. "
    "If this matters, contact me at dmj68@cornell.edu."
)
STREAM_LABEL_RE = re.compile(r"\[(S\d+)\]")


class ChatHistoryItem(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    history: list[ChatHistoryItem] = Field(default_factory=list, max_length=12)
    debug: bool = False


class SourceItem(BaseModel):
    label: str
    path: str
    section: str
    chunk_id: str
    score: float
    snippet: str


class ChatResponse(BaseModel):
    answer: str
    used_fallback: bool
    sources: list[SourceItem]
    trace_id: str


@dataclass(frozen=True)
class RateLimitDecision:
    allowed: bool
    retry_after: int
    reason: str
    headers: dict[str, str]


def _ip_hash(ip: str) -> str:
    return hashlib.sha256(ip.encode("utf-8")).hexdigest()[:12]


class InMemoryRateLimiter:
    def __init__(
        self,
        *,
        burst_max_requests: int,
        burst_window_seconds: int,
        sustained_max_requests: int,
        sustained_window_seconds: int,
        max_in_flight: int,
    ) -> None:
        self.burst_max_requests = burst_max_requests
        self.burst_window_seconds = burst_window_seconds
        self.sustained_max_requests = sustained_max_requests
        self.sustained_window_seconds = sustained_window_seconds
        self.max_in_flight = max_in_flight
        self._burst_hits: dict[str, deque[float]] = defaultdict(deque)
        self._sustained_hits: dict[str, deque[float]] = defaultdict(deque)
        self._in_flight: dict[str, int] = defaultdict(int)
        self._lock = threading.Lock()

    @staticmethod
    def _prune(bucket: deque[float], *, now: float, window_seconds: int) -> None:
        while bucket and bucket[0] <= now - window_seconds:
            bucket.popleft()

    def _headers(
        self,
        *,
        burst_remaining: int,
        sustained_remaining: int,
        in_flight_remaining: int,
    ) -> dict[str, str]:
        return {
            "X-RateLimit-Limit-Burst": str(self.burst_max_requests),
            "X-RateLimit-Remaining-Burst": str(max(0, burst_remaining)),
            "X-RateLimit-Window-Burst": str(self.burst_window_seconds),
            "X-RateLimit-Limit-Sustained": str(self.sustained_max_requests),
            "X-RateLimit-Remaining-Sustained": str(max(0, sustained_remaining)),
            "X-RateLimit-Window-Sustained": str(self.sustained_window_seconds),
            "X-RateLimit-Limit-Concurrent": str(self.max_in_flight),
            "X-RateLimit-Remaining-Concurrent": str(max(0, in_flight_remaining)),
        }

    def acquire(self, key: str) -> RateLimitDecision:
        now = time.time()
        with self._lock:
            burst_bucket = self._burst_hits[key]
            sustained_bucket = self._sustained_hits[key]
            self._prune(burst_bucket, now=now, window_seconds=self.burst_window_seconds)
            self._prune(sustained_bucket, now=now, window_seconds=self.sustained_window_seconds)

            in_flight = self._in_flight[key]
            if in_flight >= self.max_in_flight:
                headers = self._headers(
                    burst_remaining=self.burst_max_requests - len(burst_bucket),
                    sustained_remaining=self.sustained_max_requests - len(sustained_bucket),
                    in_flight_remaining=0,
                )
                headers["Retry-After"] = "1"
                return RateLimitDecision(False, 1, "concurrent", headers)

            if len(burst_bucket) >= self.burst_max_requests:
                retry_after = int(max(1.0, burst_bucket[0] + self.burst_window_seconds - now))
                headers = self._headers(
                    burst_remaining=0,
                    sustained_remaining=self.sustained_max_requests - len(sustained_bucket),
                    in_flight_remaining=self.max_in_flight - in_flight,
                )
                headers["Retry-After"] = str(retry_after)
                return RateLimitDecision(False, retry_after, "burst", headers)

            if len(sustained_bucket) >= self.sustained_max_requests:
                retry_after = int(max(1.0, sustained_bucket[0] + self.sustained_window_seconds - now))
                headers = self._headers(
                    burst_remaining=self.burst_max_requests - len(burst_bucket),
                    sustained_remaining=0,
                    in_flight_remaining=self.max_in_flight - in_flight,
                )
                headers["Retry-After"] = str(retry_after)
                return RateLimitDecision(False, retry_after, "sustained", headers)

            burst_bucket.append(now)
            sustained_bucket.append(now)
            self._in_flight[key] += 1
            headers = self._headers(
                burst_remaining=self.burst_max_requests - len(burst_bucket),
                sustained_remaining=self.sustained_max_requests - len(sustained_bucket),
                in_flight_remaining=self.max_in_flight - self._in_flight[key],
            )
            return RateLimitDecision(True, 0, "ok", headers)

    def release(self, key: str) -> None:
        with self._lock:
            current = self._in_flight.get(key, 0)
            if current <= 1:
                self._in_flight.pop(key, None)
            else:
                self._in_flight[key] = current - 1


@dataclass
class ServerState:
    config: AppConfig
    rate_limit: RateLimitConfig
    limiter: InMemoryRateLimiter
    static_dir: Path
    log_path: Path
    notifier: FallbackEmailNotifier
    _engine: ChatEngine | None = None

    def get_engine(self) -> ChatEngine:
        if self._engine is None:
            self._engine = ChatEngine(self.config)
        return self._engine


def _resolve_config(config: AppConfig | None) -> AppConfig:
    if config is not None:
        return config
    config_path = os.getenv("DAVID_CITE_CONFIG", "config.yaml")
    cfg = load_config(config_path)

    env_db = os.getenv("DAVID_CITE_DB_PATH", "").strip()
    env_corpus = os.getenv("DAVID_CITE_CORPUS_DIR", "").strip()
    if env_db:
        cfg.db_path = env_db
    if env_corpus:
        cfg.corpus_dir = env_corpus
    return cfg


def _resolve_static_dir(static_dir: Path | None) -> Path:
    if static_dir is not None:
        return static_dir
    env_static = os.getenv("DAVID_CITE_STATIC_DIR", "").strip()
    if env_static:
        return Path(env_static)
    return Path("apps/web/out")


def _env_int(name: str, default: int, *, min_value: int = 1) -> int:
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


def _resolve_cors_origins() -> list[str]:
    raw = os.getenv("DAVID_CITE_CORS_ORIGINS", "").strip()
    if not raw:
        raw = os.getenv("DAVID_CITE_DEV_CORS_ORIGINS", "").strip()

    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def _resolve_rate_limit_config(config: RateLimitConfig) -> RateLimitConfig:
    legacy_sustained_max = _env_int(
        "DAVID_CITE_RATE_LIMIT_MAX_REQUESTS",
        config.sustained_max_requests,
    )
    legacy_sustained_window = _env_int(
        "DAVID_CITE_RATE_LIMIT_WINDOW_SECONDS",
        config.sustained_window_seconds,
    )

    return RateLimitConfig(
        burst_max_requests=_env_int(
            "DAVID_CITE_RATE_LIMIT_BURST_MAX_REQUESTS",
            config.burst_max_requests,
        ),
        burst_window_seconds=_env_int(
            "DAVID_CITE_RATE_LIMIT_BURST_WINDOW_SECONDS",
            config.burst_window_seconds,
        ),
        sustained_max_requests=_env_int(
            "DAVID_CITE_RATE_LIMIT_SUSTAINED_MAX_REQUESTS",
            legacy_sustained_max,
        ),
        sustained_window_seconds=_env_int(
            "DAVID_CITE_RATE_LIMIT_SUSTAINED_WINDOW_SECONDS",
            legacy_sustained_window,
        ),
        max_in_flight=_env_int(
            "DAVID_CITE_RATE_LIMIT_MAX_IN_FLIGHT",
            config.max_in_flight,
        ),
        trust_x_forwarded_for=_env_bool(
            "DAVID_CITE_RATE_LIMIT_TRUST_X_FORWARDED_FOR",
            config.trust_x_forwarded_for,
        ),
    )


def _ensure_index_ready(config: AppConfig) -> None:
    db_path = config.resolve_db_path()
    if not db_path.exists():
        raise HTTPException(status_code=503, detail="Index not built; run david-cite ingest")
    stats = SQLiteVectorStore(db_path).stats()
    if stats["chunks"] <= 0:
        raise HTTPException(status_code=503, detail="Index not built; run david-cite ingest")


def _log_event(log_path: Path, payload: dict) -> None:
    log_path.parent.mkdir(parents=True, exist_ok=True)
    line = json.dumps(payload, ensure_ascii=True)
    with log_path.open("a", encoding="utf-8") as handle:
        handle.write(line + "\n")


def _queue_fallback_notification(
    background_tasks: BackgroundTasks,
    *,
    state: ServerState,
    question: str,
    answer: ChatAnswer,
    endpoint: str,
    ip_hash: str,
) -> None:
    if not answer.used_fallback:
        return

    background_tasks.add_task(
        state.notifier.notify_unanswered,
        question=question,
        trace_id=answer.trace_id or "",
        reasons=list(answer.reasons),
        endpoint=endpoint,
        ip_hash=ip_hash,
    )


def _dispatch_fallback_notification_from_holder(
    notifier: FallbackEmailNotifier,
    holder: dict[str, Any],
) -> None:
    if not holder.get("should_notify"):
        return

    notifier.notify_unanswered(
        question=str(holder.get("question", "")),
        trace_id=str(holder.get("trace_id", "")),
        reasons=list(holder.get("reasons", [])),
        endpoint=str(holder.get("endpoint", "")),
        ip_hash=str(holder.get("ip_hash", "")),
    )


def _best_client_ip(request: Request, *, trust_x_forwarded_for: bool) -> str:
    if trust_x_forwarded_for:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            first = forwarded.split(",")[0].strip()
            if first:
                return first

        real_ip = request.headers.get("x-real-ip", "").strip()
        if real_ip:
            return real_ip

    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def _extract_answer_text(answer: ChatAnswer) -> str:
    if answer.used_fallback:
        return FALLBACK_MESSAGE
    return answer.answer_section or answer.text


def _source_snippet(text: str, *, max_chars: int = 220) -> str:
    compact = " ".join(text.split())
    return compact[:max_chars]


def _to_source_items(answer: ChatAnswer) -> list[SourceItem]:
    if answer.used_fallback:
        return []

    return [
        SourceItem(
            label=chunk.label,
            path=chunk.source_path,
            section=chunk.section,
            chunk_id=chunk.chunk_id,
            score=round(chunk.score, 4),
            snippet=_source_snippet(chunk.text),
        )
        for chunk in answer.chunks
    ]


def _commit_streamed_answer(
    prepared: PreparedAnswerRun,
    generated: str,
    fallback_result: ChatAnswer,
) -> ChatAnswer:
    generated_text = generated.strip()
    if not generated_text or generated_text == FALLBACK_MESSAGE:
        return fallback_result

    parsed = parse_model_output(generated_text)
    answer_text = parsed.answer_text.strip() or generated_text
    if answer_text == FALLBACK_MESSAGE:
        return fallback_result

    labels = set(STREAM_LABEL_RE.findall(f"{parsed.answer_text}\n{parsed.sources_section}"))
    valid_labels = {chunk.label for chunk in prepared.selected_chunks}
    unknown_labels = sorted(labels - valid_labels)

    if unknown_labels:
        debug_payload = dict(fallback_result.debug) if fallback_result.debug else {}
        debug_payload["stream_commit"] = {
            "preserved_streamed_text": False,
            "rejected_unknown_labels": unknown_labels,
            "original_fallback_reasons": list(fallback_result.reasons),
        }
        return ChatAnswer(
            text=fallback_result.text,
            answer_section=fallback_result.answer_section,
            used_fallback=fallback_result.used_fallback,
            reasons=list(fallback_result.reasons),
            chunks=list(fallback_result.chunks),
            trace_id=fallback_result.trace_id or prepared.trace_id,
            debug=debug_payload,
        )

    cited_chunks = [chunk for chunk in prepared.selected_chunks if chunk.label in labels]

    debug_payload = dict(fallback_result.debug) if fallback_result.debug else {}
    fallback_debug = debug_payload.get("fallback")
    if isinstance(fallback_debug, dict):
        fallback_debug = dict(fallback_debug)
    else:
        fallback_debug = {}
    fallback_debug["triggered"] = False
    fallback_debug["stream_commit_override"] = True
    if fallback_result.reasons:
        fallback_debug["original_reasons"] = list(fallback_result.reasons)
    debug_payload["fallback"] = fallback_debug
    debug_payload["stream_commit"] = {
        "preserved_streamed_text": True,
        "original_fallback_reasons": list(fallback_result.reasons),
    }

    return ChatAnswer(
        text=generated_text,
        answer_section=answer_text,
        used_fallback=False,
        chunks=cited_chunks,
        trace_id=fallback_result.trace_id or prepared.trace_id,
        debug=debug_payload,
    )


def _sse_event(event: str, payload: dict[str, Any]) -> bytes:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n".encode()


def _apply_headers(response: Response, headers: dict[str, str]) -> None:
    for key, value in headers.items():
        response.headers[key] = value


def _rate_limit_detail(reason: str, retry_after: int) -> str:
    if reason == "concurrent":
        return "Too many concurrent chat requests from this network. Please wait a moment and try again."
    if retry_after > 0:
        return f"Rate limit exceeded. Please wait {retry_after} seconds and try again."
    return "Rate limit exceeded. Please wait and try again."


def _acquire_rate_limit(state: ServerState, request: Request, *, endpoint: str) -> tuple[str, RateLimitDecision]:
    ip = _best_client_ip(
        request,
        trust_x_forwarded_for=state.rate_limit.trust_x_forwarded_for,
    )
    ip_key = _ip_hash(ip)
    decision = state.limiter.acquire(ip_key)
    if decision.allowed:
        return ip_key, decision

    _log_event(
        state.log_path,
        {
            "ts": int(time.time()),
            "ip_hash": ip_key,
            "rate_limited": True,
            "endpoint": endpoint,
            "reason": decision.reason,
            "retry_after": decision.retry_after,
        },
    )
    raise HTTPException(
        status_code=429,
        detail=_rate_limit_detail(decision.reason, decision.retry_after),
        headers=decision.headers,
    )


def create_app(config: AppConfig | None = None, *, static_dir: Path | None = None) -> FastAPI:
    cfg = _resolve_config(config)
    rate_limit_cfg = _resolve_rate_limit_config(cfg.rate_limit)
    static_root = _resolve_static_dir(static_dir)
    log_path = Path(".david_cite/logs/api.log")
    cors_origins = _resolve_cors_origins()

    state = ServerState(
        config=cfg,
        rate_limit=rate_limit_cfg,
        limiter=InMemoryRateLimiter(
            burst_max_requests=rate_limit_cfg.burst_max_requests,
            burst_window_seconds=rate_limit_cfg.burst_window_seconds,
            sustained_max_requests=rate_limit_cfg.sustained_max_requests,
            sustained_window_seconds=rate_limit_cfg.sustained_window_seconds,
            max_in_flight=rate_limit_cfg.max_in_flight,
        ),
        static_dir=static_root,
        log_path=log_path,
        notifier=FallbackEmailNotifier.from_env(log_path=log_path),
    )

    app = FastAPI(title="david_cite web API")
    app.state.server_state = state
    if cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=cors_origins,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    @app.get("/api/health")
    async def health() -> dict[str, bool]:
        return {"ok": True}

    @app.get("/api/stream_test")
    async def stream_test(request: Request) -> StreamingResponse:
        ip_key, decision = _acquire_rate_limit(state, request, endpoint="/api/stream_test")

        async def event_stream() -> AsyncIterator[bytes]:
            try:
                started = time.perf_counter()
                yield _sse_event(
                    "meta",
                    {"ts_ms": int(time.time() * 1000), "message": "stream_test_start"},
                )
                await asyncio.sleep(0)

                for index in range(40):
                    if await request.is_disconnected():
                        return
                    yield _sse_event(
                        "token",
                        {
                            "delta": f"tok-{index + 1} ",
                            "token_index": index + 1,
                            "ts_ms": int(time.time() * 1000),
                            "elapsed_ms": int((time.perf_counter() - started) * 1000),
                        },
                    )
                    await asyncio.sleep(0.05)

                if await request.is_disconnected():
                    return
                yield _sse_event(
                    "done",
                    {
                        "ts_ms": int(time.time() * 1000),
                        "elapsed_ms": int((time.perf_counter() - started) * 1000),
                    },
                )
            finally:
                state.limiter.release(ip_key)

        return StreamingResponse(
            event_stream(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
                **decision.headers,
            },
        )

    @app.post("/api/chat", response_model=ChatResponse)
    async def chat(
        request: Request,
        payload: ChatRequest,
        response: Response,
        background_tasks: BackgroundTasks,
    ) -> ChatResponse:
        started = time.perf_counter()
        ip_key, decision = _acquire_rate_limit(state, request, endpoint="/api/chat")

        try:
            _apply_headers(response, decision.headers)
            _ensure_index_ready(state.config)
            engine = state.get_engine()
            result = engine.answer(payload.message, debug=False)
        except HTTPException:
            raise
        except ConfigError as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc
        except RuntimeError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        finally:
            state.limiter.release(ip_key)

        latency_ms = int((time.perf_counter() - started) * 1000)
        _log_event(
            state.log_path,
            {
                "ts": int(time.time()),
                "trace_id": result.trace_id,
                "ip_hash": ip_key,
                "latency_ms": latency_ms,
                "fallback": result.used_fallback,
            },
        )
        _queue_fallback_notification(
            background_tasks,
            state=state,
            question=payload.message,
            answer=result,
            endpoint="/api/chat",
            ip_hash=ip_key,
        )

        sources = _to_source_items(result)
        return ChatResponse(
            answer=_extract_answer_text(result),
            used_fallback=result.used_fallback,
            sources=sources,
            trace_id=result.trace_id,
        )

    @app.post("/api/chat/stream")
    async def chat_stream(
        request: Request,
        payload: ChatRequest,
        response: Response,
        background_tasks: BackgroundTasks,
    ) -> StreamingResponse:
        started = time.perf_counter()
        ip_key, decision = _acquire_rate_limit(state, request, endpoint="/api/chat/stream")
        notification_holder: dict[str, Any] = {
            "should_notify": False,
            "question": payload.message,
            "trace_id": "",
            "reasons": [],
            "endpoint": "/api/chat/stream",
            "ip_hash": ip_key,
        }
        background_tasks.add_task(_dispatch_fallback_notification_from_holder, state.notifier, notification_holder)

        try:
            _ensure_index_ready(state.config)
            engine = state.get_engine()
            prepared = engine.prepare_answer(payload.message, debug=payload.debug)
        except HTTPException:
            state.limiter.release(ip_key)
            raise
        except ConfigError as exc:
            state.limiter.release(ip_key)
            raise HTTPException(status_code=500, detail=str(exc)) from exc
        except RuntimeError as exc:
            state.limiter.release(ip_key)
            raise HTTPException(status_code=503, detail=str(exc)) from exc

        async def event_stream() -> AsyncIterator[bytes]:
            trace_id = prepared.trace_id
            stream_started = time.perf_counter()
            token_count = 0
            first_token_ms: int | None = None
            yield _sse_event(
                "meta",
                {"trace_id": trace_id, "model": engine.llm_backend.name, "ts_ms": int(time.time() * 1000)},
            )
            await asyncio.sleep(0)

            final_result: ChatAnswer | None = None
            try:
                if prepared.fallback is not None:
                    final_result = prepared.fallback
                    for token in stream_text(FALLBACK_MESSAGE):
                        if await request.is_disconnected():
                            return
                        token_count += 1
                        now_ms = int(time.time() * 1000)
                        if first_token_ms is None:
                            first_token_ms = int((time.perf_counter() - stream_started) * 1000)
                        yield _sse_event(
                            "token",
                            {
                                "delta": token,
                                "token_index": token_count,
                                "ts_ms": now_ms,
                                "elapsed_ms": int((time.perf_counter() - stream_started) * 1000),
                            },
                        )
                        await asyncio.sleep(0)
                else:
                    stream_iter = engine.llm_backend.stream_generate(
                        prepared.messages,
                        max_new_tokens=engine.config.llm.max_new_tokens,
                        temperature=engine.config.llm.temperature,
                    )
                    generated_parts: list[str] = []
                    try:
                        for token in stream_iter:
                            if await request.is_disconnected():
                                return
                            if not token:
                                continue
                            generated_parts.append(token)
                            token_count += 1
                            now_ms = int(time.time() * 1000)
                            if first_token_ms is None:
                                first_token_ms = int((time.perf_counter() - stream_started) * 1000)
                            yield _sse_event(
                                "token",
                                {
                                    "delta": token,
                                    "token_index": token_count,
                                    "ts_ms": now_ms,
                                    "elapsed_ms": int((time.perf_counter() - stream_started) * 1000),
                                },
                            )
                            await asyncio.sleep(0)
                    finally:
                        close_fn = getattr(stream_iter, "close", None)
                        if callable(close_fn):
                            close_fn()

                    generated = "".join(generated_parts).strip()
                    final_result = engine.finalize_answer(prepared, generated, debug=payload.debug)
                    if token_count > 0 and final_result.used_fallback:
                        final_result = _commit_streamed_answer(prepared, generated, final_result)
                    final_text = _extract_answer_text(final_result)
                    if generated.strip() != final_text.strip():
                        if await request.is_disconnected():
                            return
                        yield _sse_event("replace", {"text": final_text, "ts_ms": int(time.time() * 1000)})
                        await asyncio.sleep(0)

                assert final_result is not None
                sources = _to_source_items(final_result)
                if await request.is_disconnected():
                    return
                serialized_sources = [
                    item.model_dump() if hasattr(item, "model_dump") else item.dict()
                    for item in sources
                ]
                yield _sse_event("sources", {"sources": serialized_sources})
                yield _sse_event(
                    "done",
                    {
                        "final_text": _extract_answer_text(final_result),
                        "used_fallback": final_result.used_fallback,
                        "trace_id": final_result.trace_id,
                        "token_count": token_count,
                        "first_token_ms": first_token_ms,
                        "ts_ms": int(time.time() * 1000),
                    },
                )

                latency_ms = int((time.perf_counter() - started) * 1000)
                _log_event(
                    state.log_path,
                    {
                        "ts": int(time.time()),
                        "trace_id": final_result.trace_id,
                        "ip_hash": ip_key,
                        "latency_ms": latency_ms,
                        "fallback": final_result.used_fallback,
                        "stream": True,
                        "stream_token_count": token_count,
                        "stream_first_token_ms": first_token_ms,
                    },
                )
                if final_result.used_fallback:
                    notification_holder["should_notify"] = True
                    notification_holder["trace_id"] = final_result.trace_id or ""
                    notification_holder["reasons"] = list(final_result.reasons)
            except Exception as exc:  # noqa: BLE001
                if await request.is_disconnected():
                    return
                yield _sse_event("error", {"detail": str(exc)})
            finally:
                state.limiter.release(ip_key)

        return StreamingResponse(
            event_stream(),
            media_type="text/event-stream",
            background=background_tasks,
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
                **decision.headers,
            },
        )

    @app.get("/{full_path:path}", include_in_schema=False)
    async def web(full_path: str) -> Response:
        if full_path.startswith("api/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)

        root = state.static_dir
        if not root.exists():
            return JSONResponse(
                {
                    "detail": "Static site not built. Run `make build` to generate apps/web/out."
                },
                status_code=503,
            )

        target = (root / full_path).resolve()
        try:
            target.relative_to(root.resolve())
        except ValueError:
            return JSONResponse({"detail": "Not found"}, status_code=404)

        if full_path == "" and (root / "index.html").exists():
            return FileResponse(root / "index.html")

        if target.is_file():
            return FileResponse(target)
        if target.is_dir() and (target / "index.html").exists():
            return FileResponse(target / "index.html")

        if full_path and (root / f"{full_path}.html").exists():
            return FileResponse(root / f"{full_path}.html")

        index_file = root / "index.html"
        if index_file.exists():
            return FileResponse(index_file)
        return JSONResponse({"detail": "Not found"}, status_code=404)

    return app


app = create_app()
