"""Configuration loader and validation."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

from david_cite.constants import (
    DEFAULT_CONFIG_PATH,
    DEFAULT_CORPUS_DIR,
    DEFAULT_DB_PATH,
    ENV_CORPUS_DIR,
)


class ConfigError(RuntimeError):
    """Raised when configuration is invalid."""


def _load_dotenv(dotenv_path: Path) -> None:
    """Load simple KEY=VALUE pairs from a local .env file without overriding real env."""
    if not dotenv_path.exists() or not dotenv_path.is_file():
        return

    for raw_line in dotenv_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[len("export ") :].strip()
        if "=" not in line:
            continue

        key, value = line.split("=", 1)
        key = key.strip()
        if not key:
            continue

        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
            value = value[1:-1]
        elif " #" in value:
            value = value.split(" #", 1)[0].rstrip()

        if not os.getenv(key):
            os.environ[key] = value


@dataclass
class EmbeddingConfig:
    backend: str = "openai"
    model: str = "text-embedding-3-small"
    openai_base_url: str = ""
    api_key_env: str = "OPENAI_API_KEY"
    timeout_seconds: int = 60
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "nomic-embed-text"


@dataclass
class LLMConfig:
    backend: str = "openai-compatible"
    model_name: str = "gpt-4o-mini"
    openai_base_url: str = ""
    api_key_env: str = "OPENAI_API_KEY"
    context_window: int = 128000
    max_new_tokens: int = 700
    temperature: float = 0.2
    timeout_seconds: int = 120
    max_retries: int = 4
    retry_base_delay_seconds: float = 1.0


@dataclass
class RetrievalConfig:
    top_k: int = 12
    max_candidates: int = 80
    min_score_threshold: float = 0.18
    mmr: bool = False
    mmr_lambda: float = 0.72
    candidate_multiplier: int = 4
    hybrid_vec_weight: float = 0.65
    hybrid_lex_weight: float = 0.35
    short_query_lex_weight: float = 0.55
    pin_boost: float = 0.08
    pinned_sources: list[str] = field(
        default_factory=lambda: ["identity/", "career/resume.md", "career/"]
    )


@dataclass
class AnswerConfig:
    # Backward-compatible legacy knobs.
    min_similarity: float = 0.18
    mean_min_similarity: float = 0.12
    hedge_mean_score_threshold: float = 0.45

    # Adaptive confidence thresholds by query type.
    identity_min_top: float = 0.35
    identity_hit_min_top: float = 0.28
    identity_min_chars: int = 60
    career_min_top: float = 0.32
    career_min_mean: float = 0.26
    career_min_chars_for_mean: int = 800
    open_personal_min_top: float = 0.28
    open_personal_min_chars: int = 1200
    open_personal_partial_min_top: float = 0.24
    open_personal_partial_min_chars: int = 900
    writing_summary_min_chars: int = 1200
    general_min_top: float = 0.30
    general_min_mean: float = 0.24
    general_min_chars: int = 700

    # Soft global floors (kept intentionally low to avoid brittle fallback).
    min_evidence_tokens: int = 8
    min_evidence_chars: int = 80
    citation_sentences_window: int = 2
    repair_min_top_score: float = 0.35
    enable_citation_repair: bool = True
    enable_verifier: bool = False
    verifier_gray_zone_margin: float = 0.03


@dataclass
class PromptConfig:
    context_token_budget: int = 7000
    style_chunk_char_limit: int = 2300


@dataclass
class DebugConfig:
    log_dir: str = ".david_cite/logs"
    eval_dir: str = ".david_cite/eval"
    default_debug: bool = False
    snippet_preview_chars: int = 180
    include_prompt_in_logs: bool = True


@dataclass
class RateLimitConfig:
    burst_max_requests: int = 8
    burst_window_seconds: int = 60
    sustained_max_requests: int = 30
    sustained_window_seconds: int = 3600
    max_in_flight: int = 2
    trust_x_forwarded_for: bool = False


@dataclass
class PublicationConfig:
    public_only: bool = False
    include_biography: bool = False
    public_globs: list[str] = field(
        default_factory=lambda: [
            "identity/about.md",
            "identity/now.md",
            "career/resume.md",
            "writing/*.md",
            "writing/**/*.md",
        ]
    )
    private_globs: list[str] = field(default_factory=lambda: ["biography/**"])


@dataclass
class AppConfig:
    corpus_dir: str = DEFAULT_CORPUS_DIR
    db_path: str = DEFAULT_DB_PATH
    chunk_chars: int = 4200
    chunk_overlap_chars: int = 500
    embedding: EmbeddingConfig = field(default_factory=EmbeddingConfig)
    llm: LLMConfig = field(default_factory=LLMConfig)
    retrieval: RetrievalConfig = field(default_factory=RetrievalConfig)
    answer: AnswerConfig = field(default_factory=AnswerConfig)
    prompt: PromptConfig = field(default_factory=PromptConfig)
    debug: DebugConfig = field(default_factory=DebugConfig)
    rate_limit: RateLimitConfig = field(default_factory=RateLimitConfig)
    publication: PublicationConfig = field(default_factory=PublicationConfig)

    def resolve_corpus_dir(self) -> Path:
        configured = Path(self.corpus_dir)
        if configured.exists() and configured.is_dir():
            return configured

        env_value = os.getenv(ENV_CORPUS_DIR)
        if env_value:
            env_path = Path(env_value)
            if env_path.exists() and env_path.is_dir():
                return env_path

        raise ConfigError(
            "Could not locate corpus directory. Tried "
            f"config corpus_dir='{self.corpus_dir}' and env {ENV_CORPUS_DIR}. "
            "Set DAVID_AI_CORPUS_DIR to a valid directory or update config.yaml."
        )

    def resolve_db_path(self) -> Path:
        db_path = Path(self.db_path)
        db_path.parent.mkdir(parents=True, exist_ok=True)
        return db_path


def _merge_dict(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    merged = dict(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = _merge_dict(merged[key], value)
        else:
            merged[key] = value
    return merged


def default_config_dict() -> dict[str, Any]:
    cfg = AppConfig()
    return {
        "corpus_dir": cfg.corpus_dir,
        "db_path": cfg.db_path,
        "chunk_chars": cfg.chunk_chars,
        "chunk_overlap_chars": cfg.chunk_overlap_chars,
        "embedding": vars(cfg.embedding),
        "llm": vars(cfg.llm),
        "retrieval": vars(cfg.retrieval),
        "answer": vars(cfg.answer),
        "prompt": vars(cfg.prompt),
        "debug": vars(cfg.debug),
        "rate_limit": vars(cfg.rate_limit),
        "publication": vars(cfg.publication),
    }


def load_config(path: str | Path | None = None) -> AppConfig:
    config_path = Path(path) if path else Path(DEFAULT_CONFIG_PATH)
    _load_dotenv(config_path.parent / ".env")
    data: dict[str, Any] = {}
    if config_path.exists():
        loaded = yaml.safe_load(config_path.read_text(encoding="utf-8"))
        if isinstance(loaded, dict):
            data = loaded

    merged = _merge_dict(default_config_dict(), data)
    publication = dict(merged.get("publication", {}))

    env_public_only = os.getenv("DAVID_CITE_PUBLIC_ONLY")
    if env_public_only and env_public_only.strip():
        normalized = env_public_only.strip().lower()
        if normalized in {"1", "true", "yes", "on"}:
            publication["public_only"] = True
        elif normalized in {"0", "false", "no", "off"}:
            publication["public_only"] = False
        else:
            raise ConfigError("DAVID_CITE_PUBLIC_ONLY must be one of 1/0, true/false, yes/no, or on/off")

    return AppConfig(
        corpus_dir=str(merged.get("corpus_dir", DEFAULT_CORPUS_DIR)),
        db_path=str(merged.get("db_path", DEFAULT_DB_PATH)),
        chunk_chars=int(merged.get("chunk_chars", 4200)),
        chunk_overlap_chars=int(merged.get("chunk_overlap_chars", 500)),
        embedding=EmbeddingConfig(**merged.get("embedding", {})),
        llm=LLMConfig(**merged.get("llm", {})),
        retrieval=RetrievalConfig(**merged.get("retrieval", {})),
        answer=AnswerConfig(**merged.get("answer", {})),
        prompt=PromptConfig(**merged.get("prompt", {})),
        debug=DebugConfig(**merged.get("debug", {})),
        rate_limit=RateLimitConfig(**merged.get("rate_limit", {})),
        publication=PublicationConfig(**publication),
    )


def write_example_config(path: str | Path) -> None:
    output_path = Path(path)
    output_path.write_text(yaml.safe_dump(default_config_dict(), sort_keys=False), encoding="utf-8")
