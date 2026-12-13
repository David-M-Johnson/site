"""Core dataclasses for ingestion, retrieval, and chat output."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class MarkdownFile:
    source_path: str
    folder: str
    title: str
    raw_text: str
    file_hash: str
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class Chunk:
    source_path: str
    folder: str
    title: str
    section: str
    chunk_id: str
    text: str
    start_line: int | None
    end_line: int | None
    content_hash: str


@dataclass
class RetrievedChunk(Chunk):
    score: float
    rank: int
    label: str = ""
    vec_score: float = 0.0
    lex_score: float = 0.0


@dataclass
class RetrievalResult:
    query: str
    chunks: list[RetrievedChunk]

    @property
    def top_score(self) -> float:
        return self.chunks[0].score if self.chunks else 0.0

    @property
    def mean_score(self) -> float:
        if not self.chunks:
            return 0.0
        return sum(chunk.score for chunk in self.chunks) / len(self.chunks)

    @property
    def evidence_tokens(self) -> int:
        return sum(len(chunk.text.split()) for chunk in self.chunks)


@dataclass
class ChatAnswer:
    text: str
    used_fallback: bool
    answer_section: str = ""
    chunks: list[RetrievedChunk] = field(default_factory=list)
    reasons: list[str] = field(default_factory=list)
    trace_id: str = ""
    debug: dict[str, Any] = field(default_factory=dict)
