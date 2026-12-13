"""Persistent local vector store using SQLite + optional FTS5 lexical index."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from david_cite.models import Chunk


@dataclass
class StoredChunk:
    source_path: str
    folder: str
    title: str
    section: str
    chunk_id: str
    text: str
    start_line: int | None
    end_line: int | None
    content_hash: str
    embedding: np.ndarray


class SQLiteVectorStore:
    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.fts_enabled = False
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.db_path)
        connection.row_factory = sqlite3.Row
        return connection

    def _init_schema(self) -> None:
        with self._connect() as connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS files (
                    source_path TEXT PRIMARY KEY,
                    folder TEXT NOT NULL,
                    title TEXT NOT NULL,
                    file_hash TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS chunks (
                    chunk_pk INTEGER PRIMARY KEY AUTOINCREMENT,
                    source_path TEXT NOT NULL,
                    folder TEXT NOT NULL,
                    title TEXT NOT NULL,
                    section TEXT NOT NULL,
                    chunk_id TEXT NOT NULL,
                    text TEXT NOT NULL,
                    start_line INTEGER,
                    end_line INTEGER,
                    content_hash TEXT NOT NULL,
                    embedding BLOB NOT NULL,
                    embedding_dim INTEGER NOT NULL,
                    UNIQUE(source_path, chunk_id)
                )
                """
            )
            connection.execute(
                "CREATE INDEX IF NOT EXISTS idx_chunks_source_path ON chunks(source_path)"
            )
            connection.execute(
                "CREATE INDEX IF NOT EXISTS idx_chunks_chunk_id ON chunks(chunk_id)"
            )

            try:
                connection.execute(
                    """
                    CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts
                    USING fts5(source_path, chunk_id, text)
                    """
                )
                self.fts_enabled = True
            except sqlite3.OperationalError:
                self.fts_enabled = False

    @staticmethod
    def _to_blob(vector: list[float]) -> tuple[bytes, int]:
        arr = np.array(vector, dtype=np.float32)
        norm = float(np.linalg.norm(arr))
        if norm > 0:
            arr = arr / norm
        return arr.tobytes(), int(arr.shape[0])

    @staticmethod
    def _from_blob(blob: bytes, dim: int) -> np.ndarray:
        arr = np.frombuffer(blob, dtype=np.float32)
        if arr.shape[0] != dim:
            raise RuntimeError("Invalid embedding dimension in vector store.")
        return arr

    def file_hashes(self) -> dict[str, str]:
        with self._connect() as connection:
            rows = connection.execute("SELECT source_path, file_hash FROM files").fetchall()
        return {str(row["source_path"]): str(row["file_hash"]) for row in rows}

    def upsert_file_chunks(
        self,
        *,
        source_path: str,
        folder: str,
        title: str,
        file_hash: str,
        chunks: list[Chunk],
        embeddings: list[list[float]],
    ) -> None:
        if len(chunks) != len(embeddings):
            raise ValueError("chunks and embeddings lengths differ")

        now = datetime.now(timezone.utc).isoformat()

        with self._connect() as connection:
            connection.execute("DELETE FROM chunks WHERE source_path = ?", (source_path,))
            if self.fts_enabled:
                connection.execute("DELETE FROM chunks_fts WHERE source_path = ?", (source_path,))

            for chunk, embedding in zip(chunks, embeddings):
                blob, dim = self._to_blob(embedding)
                connection.execute(
                    """
                    INSERT INTO chunks (
                        source_path, folder, title, section, chunk_id,
                        text, start_line, end_line, content_hash, embedding, embedding_dim
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        chunk.source_path,
                        chunk.folder,
                        chunk.title,
                        chunk.section,
                        chunk.chunk_id,
                        chunk.text,
                        chunk.start_line,
                        chunk.end_line,
                        chunk.content_hash,
                        blob,
                        dim,
                    ),
                )
                if self.fts_enabled:
                    connection.execute(
                        "INSERT INTO chunks_fts(source_path, chunk_id, text) VALUES (?, ?, ?)",
                        (chunk.source_path, chunk.chunk_id, chunk.text),
                    )

            connection.execute(
                """
                INSERT INTO files(source_path, folder, title, file_hash, updated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(source_path) DO UPDATE SET
                    folder=excluded.folder,
                    title=excluded.title,
                    file_hash=excluded.file_hash,
                    updated_at=excluded.updated_at
                """,
                (source_path, folder, title, file_hash, now),
            )

    def remove_deleted_sources(self, active_sources: set[str]) -> list[str]:
        with self._connect() as connection:
            rows = connection.execute("SELECT source_path FROM files").fetchall()
            existing_sources = {str(row["source_path"]) for row in rows}
            to_delete = sorted(existing_sources - active_sources)
            for source_path in to_delete:
                connection.execute("DELETE FROM chunks WHERE source_path = ?", (source_path,))
                connection.execute("DELETE FROM files WHERE source_path = ?", (source_path,))
                if self.fts_enabled:
                    connection.execute("DELETE FROM chunks_fts WHERE source_path = ?", (source_path,))
        return to_delete

    def _row_to_chunk(self, row: sqlite3.Row) -> StoredChunk:
        return StoredChunk(
            source_path=str(row["source_path"]),
            folder=str(row["folder"]),
            title=str(row["title"]),
            section=str(row["section"]),
            chunk_id=str(row["chunk_id"]),
            text=str(row["text"]),
            start_line=row["start_line"],
            end_line=row["end_line"],
            content_hash=str(row["content_hash"]),
            embedding=self._from_blob(row["embedding"], int(row["embedding_dim"])),
        )

    def load_all_chunks(self) -> list[StoredChunk]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                SELECT source_path, folder, title, section, chunk_id,
                       text, start_line, end_line, content_hash, embedding, embedding_dim
                FROM chunks
                """
            ).fetchall()
        return [self._row_to_chunk(row) for row in rows]

    def load_chunks_by_source(self, source_path: str) -> list[StoredChunk]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                SELECT source_path, folder, title, section, chunk_id,
                       text, start_line, end_line, content_hash, embedding, embedding_dim
                FROM chunks
                WHERE source_path = ?
                ORDER BY chunk_id ASC
                """,
                (source_path,),
            ).fetchall()
        return [self._row_to_chunk(row) for row in rows]

    def lexical_scores(self, query: str, limit: int) -> dict[tuple[str, str], float]:
        scores: dict[tuple[str, str], float] = {}
        if not query.strip():
            return scores

        if self.fts_enabled:
            try:
                with self._connect() as connection:
                    rows = connection.execute(
                        """
                        SELECT source_path, chunk_id, bm25(chunks_fts) AS rank
                        FROM chunks_fts
                        WHERE chunks_fts MATCH ?
                        LIMIT ?
                        """,
                        (query, limit),
                    ).fetchall()
                for row in rows:
                    rank = float(row["rank"])
                    # BM25 lower is better; invert to higher-better lexical relevance.
                    scores[(str(row["source_path"]), str(row["chunk_id"]))] = -rank
                return scores
            except sqlite3.OperationalError:
                pass

        # Fallback lexical scoring if FTS5 is unavailable.
        terms = [term.lower() for term in query.replace("OR", " ").replace("*", " ").split() if term]
        if not terms:
            return scores
        with self._connect() as connection:
            rows = connection.execute("SELECT source_path, chunk_id, text FROM chunks").fetchall()
        for row in rows:
            text = str(row["text"]).lower()
            score = sum(text.count(term) for term in terms)
            if score > 0:
                scores[(str(row["source_path"]), str(row["chunk_id"]))] = float(score)

        return dict(sorted(scores.items(), key=lambda item: item[1], reverse=True)[:limit])

    def index_metadata(self) -> dict[str, int | bool]:
        with self._connect() as connection:
            row = connection.execute(
                "SELECT embedding_dim, COUNT(*) as c FROM chunks GROUP BY embedding_dim ORDER BY c DESC LIMIT 1"
            ).fetchone()
        embedding_dim = int(row["embedding_dim"]) if row else 0
        return {
            "embedding_dim": embedding_dim,
            "fts_enabled": self.fts_enabled,
        }

    def stats(self) -> dict[str, int]:
        with self._connect() as connection:
            file_count = int(connection.execute("SELECT COUNT(*) FROM files").fetchone()[0])
            chunk_count = int(connection.execute("SELECT COUNT(*) FROM chunks").fetchone()[0])
        return {"files": file_count, "chunks": chunk_count}
