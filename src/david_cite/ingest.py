"""Ingestion pipeline: chunk, embed, and persist."""

from __future__ import annotations

from dataclasses import dataclass

from david_cite.config import AppConfig
from david_cite.corpus import chunk_markdown, load_corpus
from david_cite.embeddings.factory import create_embedding_backend
from david_cite.vector_store import SQLiteVectorStore


@dataclass
class IngestReport:
    indexed_files: int
    skipped_files: int
    removed_files: int
    chunk_count: int
    embedding_backend: str


def run_ingest(config: AppConfig) -> IngestReport:
    corpus_dir = config.resolve_corpus_dir()
    store = SQLiteVectorStore(config.resolve_db_path())
    embedding_backend = create_embedding_backend(config.embedding)

    files = load_corpus(corpus_dir, publication=config.publication)
    existing_hashes = store.file_hashes()

    indexed_files = 0
    skipped_files = 0
    chunk_count = 0

    for markdown in files:
        if existing_hashes.get(markdown.source_path) == markdown.file_hash:
            skipped_files += 1
            continue

        chunks = chunk_markdown(
            markdown,
            max_chars=config.chunk_chars,
            overlap_chars=config.chunk_overlap_chars,
        )
        if not chunks:
            skipped_files += 1
            continue

        vectors = embedding_backend.embed_documents([chunk.text for chunk in chunks])
        store.upsert_file_chunks(
            source_path=markdown.source_path,
            folder=markdown.folder,
            title=markdown.title,
            file_hash=markdown.file_hash,
            chunks=chunks,
            embeddings=vectors,
        )
        indexed_files += 1
        chunk_count += len(chunks)

    deleted = store.remove_deleted_sources({file.source_path for file in files})

    return IngestReport(
        indexed_files=indexed_files,
        skipped_files=skipped_files,
        removed_files=len(deleted),
        chunk_count=chunk_count,
        embedding_backend=embedding_backend.name,
    )
