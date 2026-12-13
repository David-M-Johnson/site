"""Hybrid retriever (vector + lexical) with optional MMR."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from david_cite.config import RetrievalConfig
from david_cite.embeddings.base import EmbeddingBackend
from david_cite.models import RetrievedChunk, RetrievalResult
from david_cite.query_analysis import QueryAnalysis, analyze_query
from david_cite.vector_store import SQLiteVectorStore


@dataclass
class Retriever:
    store: SQLiteVectorStore
    embedding_backend: EmbeddingBackend
    config: RetrievalConfig

    @staticmethod
    def _normalize(vector: np.ndarray) -> np.ndarray:
        norm = float(np.linalg.norm(vector))
        if norm == 0:
            return vector
        return vector / norm

    @staticmethod
    def _minmax(values: np.ndarray) -> np.ndarray:
        if values.size == 0:
            return values
        min_v = float(values.min())
        max_v = float(values.max())
        if abs(max_v - min_v) < 1e-9:
            return np.ones_like(values) * 0.5
        return (values - min_v) / (max_v - min_v)

    def _is_pinned(self, source_path: str) -> bool:
        for entry in self.config.pinned_sources:
            if entry.endswith("/") and source_path.startswith(entry):
                return True
            if source_path == entry:
                return True
        return False

    def _rank_indices(self, matrix: np.ndarray, relevance: np.ndarray) -> list[int]:
        if not self.config.mmr:
            return relevance.argsort()[::-1][: self.config.top_k].tolist()

        candidate_count = min(
            matrix.shape[0],
            max(self.config.top_k, self.config.top_k * max(1, self.config.candidate_multiplier)),
        )
        candidates = relevance.argsort()[::-1][:candidate_count].tolist()

        chosen: list[int] = []
        lambda_mult = float(self.config.mmr_lambda)

        while candidates and len(chosen) < self.config.top_k:
            best_idx = None
            best_value = -1e9
            for idx in candidates:
                redundancy = 0.0
                if chosen:
                    redundancy = float(np.max(matrix[chosen] @ matrix[idx]))
                mmr_value = lambda_mult * float(relevance[idx]) - (1 - lambda_mult) * redundancy
                if mmr_value > best_value:
                    best_value = mmr_value
                    best_idx = idx
            if best_idx is None:
                break
            chosen.append(best_idx)
            candidates.remove(best_idx)

        return chosen

    def retrieve(self, query: str, analysis: QueryAnalysis | None = None) -> RetrievalResult:
        query_analysis = analysis or analyze_query(query)

        stored = self.store.load_all_chunks()
        if not stored:
            return RetrievalResult(query=query, chunks=[])

        query_vector = np.array(self.embedding_backend.embed_query(query), dtype=np.float32)
        query_vector = self._normalize(query_vector)

        matrix = np.vstack([item.embedding for item in stored]).astype(np.float32)
        if matrix.shape[1] != query_vector.shape[0]:
            raise RuntimeError(
                "Embedding dimension mismatch between query and index. "
                "Run `david-cite doctor` and re-run ingest with the current embedding model."
            )

        vec_raw = matrix @ query_vector
        vec_norm = self._minmax(vec_raw)

        lex_scores_map = self.store.lexical_scores(
            query_analysis.normalized_query,
            limit=max(self.config.max_candidates, self.config.top_k * 2),
        )
        lex_raw = np.zeros(matrix.shape[0], dtype=np.float32)

        row_lookup = {(row.source_path, row.chunk_id): idx for idx, row in enumerate(stored)}
        for key, value in lex_scores_map.items():
            idx = row_lookup.get(key)
            if idx is not None:
                lex_raw[idx] = float(value)
        lex_norm = self._minmax(lex_raw)

        if len(query_analysis.tokens) < 5:
            w_lex = float(self.config.short_query_lex_weight)
            w_vec = 1.0 - w_lex
        else:
            w_vec = float(self.config.hybrid_vec_weight)
            w_lex = float(self.config.hybrid_lex_weight)

        combined = (w_vec * vec_norm) + (w_lex * lex_norm)

        if query_analysis.query_type in {"identity_fact", "career_fact"}:
            for idx, row in enumerate(stored):
                if self._is_pinned(row.source_path):
                    combined[idx] = min(1.0, combined[idx] + float(self.config.pin_boost))

        ranked_indices = self._rank_indices(matrix=matrix, relevance=combined)
        if query_analysis.query_type in {"identity_fact", "career_fact"}:
            pinned_by_score = sorted(
                (
                    idx
                    for idx, row in enumerate(stored)
                    if self._is_pinned(row.source_path)
                ),
                key=lambda idx: combined[idx],
                reverse=True,
            )
            if pinned_by_score:
                best_pinned = pinned_by_score[0]
                if best_pinned not in ranked_indices:
                    if ranked_indices:
                        ranked_indices[-1] = best_pinned
                    else:
                        ranked_indices.append(best_pinned)

        chunks: list[RetrievedChunk] = []
        for rank, idx in enumerate(ranked_indices, start=1):
            row = stored[idx]
            combined_score = float(combined[idx])
            is_pinned = self._is_pinned(row.source_path)
            if (
                combined_score < self.config.min_score_threshold
                and rank > 1
                and not (query_analysis.query_type in {"identity_fact", "career_fact"} and is_pinned)
            ):
                continue
            chunks.append(
                RetrievedChunk(
                    source_path=row.source_path,
                    folder=row.folder,
                    title=row.title,
                    section=row.section,
                    chunk_id=row.chunk_id,
                    text=row.text,
                    start_line=row.start_line,
                    end_line=row.end_line,
                    content_hash=row.content_hash,
                    score=combined_score,
                    vec_score=float(vec_norm[idx]),
                    lex_score=float(lex_norm[idx]),
                    rank=rank,
                )
            )

        if not chunks and ranked_indices:
            idx = ranked_indices[0]
            row = stored[idx]
            chunks = [
                RetrievedChunk(
                    source_path=row.source_path,
                    folder=row.folder,
                    title=row.title,
                    section=row.section,
                    chunk_id=row.chunk_id,
                    text=row.text,
                    start_line=row.start_line,
                    end_line=row.end_line,
                    content_hash=row.content_hash,
                    score=float(combined[idx]),
                    vec_score=float(vec_norm[idx]),
                    lex_score=float(lex_norm[idx]),
                    rank=1,
                )
            ]

        return RetrievalResult(query=query, chunks=chunks)
