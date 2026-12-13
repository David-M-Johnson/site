"""End-to-end citation-first GPT wrapper engine with observability."""

from __future__ import annotations

import json
import time
import uuid
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from david_cite.confidence import ConfidenceDecision, evaluate_retrieval_confidence
from david_cite.config import AppConfig
from david_cite.constants import FALLBACK_MESSAGE
from david_cite.embeddings.factory import create_embedding_backend
from david_cite.llm.base import Message
from david_cite.llm.factory import create_llm_backend
from david_cite.models import ChatAnswer, RetrievalResult, RetrievedChunk
from david_cite.prompting import build_messages, build_repair_messages, build_verifier_messages
from david_cite.query_analysis import QueryAnalysis, analyze_query
from david_cite.retriever import Retriever
from david_cite.validation import parse_model_output, validate_answer
from david_cite.vector_store import SQLiteVectorStore

STYLE_PROFILE_SOURCE = "identity/style_profile.md"


@dataclass
class EngineDiagnostics:
    embedding_backend: str
    llm_backend: str


@dataclass
class PreparedAnswerRun:
    trace_id: str
    question: str
    analysis: QueryAnalysis
    confidence: ConfidenceDecision
    selected_chunks: list[RetrievedChunk]
    messages: list[Message]
    debug_payload: dict[str, Any]
    fallback: ChatAnswer | None = None


class ChatEngine:
    def __init__(self, config: AppConfig) -> None:
        self.config = config
        self.embedding_backend = create_embedding_backend(config.embedding)
        self.llm_backend = create_llm_backend(config.llm)
        self.store = SQLiteVectorStore(config.resolve_db_path())
        self.retriever = Retriever(
            store=self.store,
            embedding_backend=self.embedding_backend,
            config=config.retrieval,
        )

    @property
    def diagnostics(self) -> EngineDiagnostics:
        return EngineDiagnostics(
            embedding_backend=self.embedding_backend.name,
            llm_backend=self.llm_backend.name,
        )

    @staticmethod
    def _estimate_tokens(text: str) -> int:
        return max(1, int(len(text) / 4))

    def _compute_context_budget(self) -> int:
        llm_budget = max(1024, self.config.llm.context_window - self.config.llm.max_new_tokens - 1800)
        return min(self.config.prompt.context_token_budget, llm_budget)

    def _is_pinned(self, source_path: str) -> bool:
        for entry in self.config.retrieval.pinned_sources:
            if entry.endswith("/") and source_path.startswith(entry):
                return True
            if source_path == entry:
                return True
        return False

    def _select_context_chunks(self, retrieval: RetrievalResult) -> list[RetrievedChunk]:
        budget = self._compute_context_budget()
        selected: list[RetrievedChunk] = []
        used = 0

        for chunk in retrieval.chunks:
            chunk_tokens = self._estimate_tokens(chunk.text)
            if selected and used + chunk_tokens > budget:
                continue
            selected.append(chunk)
            used += chunk_tokens

        # Ensure at least one pinned chunk appears if query concerns identity/career and one exists.
        if selected:
            pinned_included = any(self._is_pinned(chunk.source_path) for chunk in selected)
            if not pinned_included:
                for chunk in retrieval.chunks:
                    if self._is_pinned(chunk.source_path):
                        selected.append(chunk)
                        break

        if not selected and retrieval.chunks:
            selected = [retrieval.chunks[0]]

        return selected

    def _style_excerpt(self) -> str:
        style_chunks = self.store.load_chunks_by_source(STYLE_PROFILE_SOURCE)
        if not style_chunks:
            return ""
        text = style_chunks[0].text.strip()
        limit = self.config.prompt.style_chunk_char_limit
        if len(text) > limit:
            return text[:limit].rstrip() + "..."
        return text

    @staticmethod
    def _labels_and_text(chunks: list[RetrievedChunk]) -> tuple[set[str], dict[str, str]]:
        labels: set[str] = set()
        label_to_text: dict[str, str] = {}
        for index, chunk in enumerate(chunks, start=1):
            label = f"S{index}"
            chunk.label = label
            labels.add(label)
            label_to_text[label] = chunk.text
        return labels, label_to_text

    def _chunks_for_labels(self, labels: set[str], chunks: list[RetrievedChunk]) -> list[RetrievedChunk]:
        return [chunk for chunk in chunks if chunk.label in labels]

    @staticmethod
    def _render_sources(chunks: list[RetrievedChunk]) -> str:
        lines: list[str] = []
        for chunk in chunks:
            lines.append(f"- [{chunk.label}] {chunk.source_path} | {chunk.section} | {chunk.chunk_id}")
        return "\n".join(lines)

    def _trace_log_path(self, trace_id: str) -> Path:
        directory = Path(self.config.debug.log_dir)
        directory.mkdir(parents=True, exist_ok=True)
        return directory / f"{trace_id}.json"

    @staticmethod
    def _authoring_hint_for_query_type(query_type: str) -> str:
        if query_type == "identity_fact":
            return "Not found. Consider adding this fact to identity/personal_faq.md, identity/about.md, or identity/now.md."
        if query_type == "career_fact":
            return "Not found. Consider adding this to career/resume.md or career/fusion_research_motivation.md."
        if query_type == "open_ended_personal":
            return "Not found. Consider adding this to identity/personal_faq.md or identity/about.md."
        return "Not found. Consider adding this information to the corpus."

    def _write_trace(self, trace_id: str, payload: dict[str, Any]) -> None:
        payload = dict(payload)
        payload["trace_id"] = trace_id
        payload["timestamp_utc"] = datetime.now(timezone.utc).isoformat()
        self._trace_log_path(trace_id).write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def _prompt_debug_payload(self, messages: list[Message], include_prompt: bool) -> dict[str, Any]:
        token_counts = [self._estimate_tokens(msg.content) for msg in messages]
        payload: dict[str, Any] = {
            "message_token_estimates": token_counts,
            "prompt_token_estimate": sum(token_counts),
            "max_new_tokens": self.config.llm.max_new_tokens,
        }
        if include_prompt:
            payload["messages"] = [{"role": msg.role, "content": msg.content} for msg in messages]
        return payload

    def _retrieval_debug_payload(self, retrieval: RetrievalResult) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        preview_limit = self.config.debug.snippet_preview_chars
        for chunk in retrieval.chunks[:10]:
            items.append(
                {
                    "rank": chunk.rank,
                    "score": round(chunk.score, 4),
                    "vec_score": round(chunk.vec_score, 4),
                    "lex_score": round(chunk.lex_score, 4),
                    "source_path": chunk.source_path,
                    "section": chunk.section,
                    "chunk_id": chunk.chunk_id,
                    "snippet": chunk.text.replace("\n", " ")[:preview_limit],
                }
            )
        return items

    def _fallback(
        self,
        *,
        trace_id: str,
        reasons: list[str],
        debug_payload: dict[str, Any],
        authoring_hint: str = "",
        debug: bool,
    ) -> ChatAnswer:
        out_reasons = list(reasons)
        if authoring_hint:
            out_reasons.append(authoring_hint)
        debug_payload["fallback"] = {
            "triggered": True,
            "reasons": out_reasons,
        }
        self._write_trace(trace_id, debug_payload)
        return ChatAnswer(
            text=FALLBACK_MESSAGE,
            used_fallback=True,
            reasons=out_reasons,
            trace_id=trace_id,
            debug=debug_payload if debug else {},
        )

    def _run_verifier(self, question: str, chunks: list[RetrievedChunk]) -> tuple[bool, dict[str, Any]]:
        try:
            messages = build_verifier_messages(question, chunks)
            raw = self.llm_backend.generate(
                messages,
                max_new_tokens=220,
                temperature=0.0,
            )
            start = raw.find("{")
            end = raw.rfind("}")
            if start == -1 or end == -1:
                return False, {"raw": raw, "error": "verifier JSON not found"}
            parsed = json.loads(raw[start : end + 1])
            answerable = bool(parsed.get("answerable", False))
            confidence = float(parsed.get("confidence", 0.0))
            return answerable and confidence >= 0.5, parsed
        except Exception as exc:  # noqa: BLE001
            return False, {"error": str(exc)}

    def prepare_answer(self, question: str, *, debug: bool = False) -> PreparedAnswerRun:
        trace_id = uuid.uuid4().hex[:12]
        analysis: QueryAnalysis = analyze_query(question)

        debug_payload: dict[str, Any] = {
            "question": question,
            "query_analysis": {
                "query_type": analysis.query_type,
                "tokens": analysis.tokens,
                "expanded_terms": analysis.expanded_terms,
                "normalized_query": analysis.normalized_query,
                "key_terms": analysis.key_terms,
            },
        }

        retrieval = self.retriever.retrieve(question, analysis)
        debug_payload["retrieval_top"] = self._retrieval_debug_payload(retrieval)

        confidence: ConfidenceDecision = evaluate_retrieval_confidence(retrieval, analysis, self.config.answer)
        debug_payload["confidence"] = {
            "low_confidence": confidence.low_confidence,
            "gray_zone": confidence.gray_zone,
            "reasons": confidence.reasons,
            "metrics": {
                "s1": round(confidence.metrics.s1, 4),
                "s_mean": round(confidence.metrics.s_mean, 4),
                "e_chars": confidence.metrics.e_chars,
                "e_tokens": confidence.metrics.e_tokens,
                "answer_span_hits": confidence.metrics.answer_span_hits,
                "query_type": confidence.metrics.query_type,
            },
        }

        selected_chunks = self._select_context_chunks(retrieval)
        debug_payload["selected_chunks"] = [chunk.chunk_id for chunk in selected_chunks]

        if confidence.low_confidence:
            if self.config.answer.enable_verifier and confidence.gray_zone and selected_chunks:
                verifier_ok, verifier_payload = self._run_verifier(question, selected_chunks)
                debug_payload["verifier"] = verifier_payload
                if not verifier_ok:
                    fallback = self._fallback(
                        trace_id=trace_id,
                        reasons=confidence.reasons,
                        debug_payload=debug_payload,
                        authoring_hint=confidence.authoring_hint,
                        debug=debug,
                    )
                    return PreparedAnswerRun(
                        trace_id=trace_id,
                        question=question,
                        analysis=analysis,
                        confidence=confidence,
                        selected_chunks=selected_chunks,
                        messages=[],
                        debug_payload=debug_payload,
                        fallback=fallback,
                    )
            else:
                fallback = self._fallback(
                    trace_id=trace_id,
                    reasons=confidence.reasons,
                    debug_payload=debug_payload,
                    authoring_hint=confidence.authoring_hint,
                    debug=debug,
                )
                return PreparedAnswerRun(
                    trace_id=trace_id,
                    question=question,
                    analysis=analysis,
                    confidence=confidence,
                    selected_chunks=selected_chunks,
                    messages=[],
                    debug_payload=debug_payload,
                    fallback=fallback,
                )

        if not selected_chunks:
            fallback = self._fallback(
                trace_id=trace_id,
                reasons=["No context chunks selected."],
                debug_payload=debug_payload,
                authoring_hint=confidence.authoring_hint,
                debug=debug,
            )
            return PreparedAnswerRun(
                trace_id=trace_id,
                question=question,
                analysis=analysis,
                confidence=confidence,
                selected_chunks=selected_chunks,
                messages=[],
                debug_payload=debug_payload,
                fallback=fallback,
            )

        messages = build_messages(
            question=question,
            chunks=selected_chunks,
            style_excerpt=self._style_excerpt(),
            query_type=analysis.query_type,
        )
        debug_payload["prompt"] = self._prompt_debug_payload(
            messages,
            include_prompt=self.config.debug.include_prompt_in_logs,
        )

        return PreparedAnswerRun(
            trace_id=trace_id,
            question=question,
            analysis=analysis,
            confidence=confidence,
            selected_chunks=selected_chunks,
            messages=messages,
            debug_payload=debug_payload,
        )

    def finalize_answer(
        self,
        prepared: PreparedAnswerRun,
        generated: str,
        *,
        debug: bool = False,
    ) -> ChatAnswer:
        trace_id = prepared.trace_id
        question = prepared.question
        analysis = prepared.analysis
        confidence = prepared.confidence
        selected_chunks = prepared.selected_chunks
        debug_payload = prepared.debug_payload

        parsed = parse_model_output(generated)
        debug_payload["model_output"] = {
            "raw": generated,
            "parsed_answer": parsed.answer_text,
            "parsed_sources": parsed.sources_section,
            "answer_token_estimate": self._estimate_tokens(parsed.answer_text),
        }

        if parsed.answer_text.strip() == FALLBACK_MESSAGE:
            return self._fallback(
                trace_id=trace_id,
                reasons=["Model emitted fallback sentence."],
                debug_payload=debug_payload,
                debug=debug,
            )

        valid_labels, label_to_text = self._labels_and_text(selected_chunks)
        validation = validate_answer(
            parsed.answer_text,
            valid_labels=valid_labels,
            label_to_text=label_to_text,
            sources_section=parsed.sources_section,
            citation_sentences_window=self.config.answer.citation_sentences_window,
        )

        debug_payload["validation"] = {
            "valid": validation.valid,
            "reasons": validation.reasons,
            "failure_reason": validation.failure_reason,
            "labels_used": sorted(validation.labels_used),
            "answer_has_citations": validation.answer_has_citations,
            "sources_has_citations": validation.sources_has_citations,
            "repair_attempted": False,
            "repair_succeeded": False,
        }

        repaired_text = ""
        strong_confidence_for_repair = (
            confidence.metrics.s1 >= self.config.answer.repair_min_top_score
            or confidence.metrics.answer_span_hits
        )
        if (
            not validation.valid
            and self.config.answer.enable_citation_repair
            and validation.repairable
            and strong_confidence_for_repair
        ):
            repair_messages = build_repair_messages(
                question=question,
                answer_text=parsed.answer_text,
                sources_section=parsed.sources_section,
                chunks=selected_chunks,
                reasons=validation.reasons,
            )
            repaired_raw = self.llm_backend.generate(
                repair_messages,
                max_new_tokens=min(300, self.config.llm.max_new_tokens),
                temperature=0.0,
            )
            repaired_parsed = parse_model_output(repaired_raw)
            repaired_text = repaired_parsed.answer_text
            repaired_validation = validate_answer(
                repaired_text,
                valid_labels=valid_labels,
                label_to_text=label_to_text,
                sources_section=repaired_parsed.sources_section,
                citation_sentences_window=self.config.answer.citation_sentences_window,
            )
            debug_payload["repair"] = {
                "attempted": True,
                "repaired_raw": repaired_raw,
                "repaired_text": repaired_text,
                "valid": repaired_validation.valid,
                "reasons": repaired_validation.reasons,
                "failure_reason": repaired_validation.failure_reason,
                "answer_has_citations": repaired_validation.answer_has_citations,
                "sources_has_citations": repaired_validation.sources_has_citations,
                "labels_used": sorted(repaired_validation.labels_used),
            }
            debug_payload["validation"]["repair_attempted"] = True
            if repaired_validation.valid:
                validation = repaired_validation
                parsed.answer_text = repaired_validation.normalized_answer
                parsed.sources_section = repaired_validation.normalized_sources
                debug_payload["validation"]["repair_succeeded"] = True
            else:
                validation = repaired_validation

        if not validation.valid:
            hint = ""
            if any("unsupported" in reason.lower() for reason in validation.reasons):
                hint = self._authoring_hint_for_query_type(analysis.query_type)
            return self._fallback(
                trace_id=trace_id,
                reasons=validation.reasons,
                debug_payload=debug_payload,
                authoring_hint=hint,
                debug=debug,
            )

        final_answer = validation.normalized_answer
        cited_chunks = self._chunks_for_labels(validation.labels_used, selected_chunks)
        sources_block = self._render_sources(cited_chunks)
        final_text = f"Answer:\n{final_answer}\n\nSources:\n{sources_block}"

        debug_payload["fallback"] = {"triggered": False}
        self._write_trace(trace_id, debug_payload)

        return ChatAnswer(
            text=final_text,
            answer_section=final_answer,
            used_fallback=False,
            chunks=cited_chunks,
            trace_id=trace_id,
            debug=debug_payload if debug else {},
        )

    def answer(self, question: str, *, debug: bool = False) -> ChatAnswer:
        prepared = self.prepare_answer(question, debug=debug)
        if prepared.fallback is not None:
            return prepared.fallback

        generated = self.llm_backend.generate(
            prepared.messages,
            max_new_tokens=self.config.llm.max_new_tokens,
            temperature=self.config.llm.temperature,
        )
        return self.finalize_answer(prepared, generated, debug=debug)


def stream_text(text: str, delay: float = 0.0) -> Iterator[str]:
    for token in text.split(" "):
        yield token + " "
        if delay > 0:
            time.sleep(delay)
