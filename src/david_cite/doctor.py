"""Diagnostic helpers for CLI doctor command."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from david_cite.config import AppConfig, ConfigError
from david_cite.vector_store import SQLiteVectorStore


@dataclass
class DoctorReport:
    corpus_dir: str
    corpus_exists: bool
    db_path: str
    db_exists: bool
    db_files: int
    db_chunks: int
    llm_backend: str
    embedding_backend: str
    embedding_model: str
    index_embedding_dim: int
    index_fts_enabled: bool
    openai_api_key_set: bool
    openai_base_url: str
    openai_model: str


def run_doctor(config: AppConfig) -> DoctorReport:
    try:
        corpus_dir = config.resolve_corpus_dir()
        corpus_exists = True
    except ConfigError:
        corpus_dir = Path(config.corpus_dir)
        corpus_exists = False

    db_path = config.resolve_db_path()
    store = SQLiteVectorStore(db_path)
    stats = store.stats()
    metadata = store.index_metadata()

    env_api_key = os.getenv(config.llm.api_key_env, "")
    resolved_base_url = (
        config.llm.openai_base_url
        or os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
    )
    resolved_model = os.getenv("OPENAI_MODEL", config.llm.model_name)

    return DoctorReport(
        corpus_dir=str(corpus_dir),
        corpus_exists=corpus_exists,
        db_path=str(db_path),
        db_exists=db_path.exists(),
        db_files=stats["files"],
        db_chunks=stats["chunks"],
        llm_backend=config.llm.backend,
        embedding_backend=config.embedding.backend,
        embedding_model=(
            config.embedding.model if config.embedding.backend.lower() != "ollama" else config.embedding.ollama_model
        ),
        index_embedding_dim=int(metadata.get("embedding_dim", 0)),
        index_fts_enabled=bool(metadata.get("fts_enabled", False)),
        openai_api_key_set=bool(env_api_key),
        openai_base_url=resolved_base_url,
        openai_model=resolved_model,
    )
