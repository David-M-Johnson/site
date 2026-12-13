"""Adaptive confidence gating logic."""

from __future__ import annotations

from dataclasses import dataclass

from david_cite.config import AnswerConfig
from david_cite.models import RetrievalResult
from david_cite.query_analysis import QueryAnalysis


@dataclass
class ConfidenceMetrics:
    s1: float
    s_mean: float
    e_chars: int
    e_tokens: int
    answer_span_hits: bool
    query_type: str


@dataclass
class ConfidenceDecision:
    low_confidence: bool
    reasons: list[str]
    metrics: ConfidenceMetrics
    gray_zone: bool = False
    authoring_hint: str = ""


def _trimmed_chars(text: str) -> int:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    cleaned = " ".join(lines)
    return len(cleaned)


def _answer_span_hits(result: RetrievalResult, key_terms: list[str]) -> bool:
    if not key_terms:
        return False
    top_chunks = result.chunks[:4]
    lowered_terms = [term.lower() for term in key_terms[:8]]
    for chunk in top_chunks:
        text = chunk.text.lower()
        if any(term in text for term in lowered_terms):
            return True
    return False


def _authoring_hint(query_type: str) -> str:
    if query_type == "identity_fact":
        return "Not found. Consider adding this fact to identity/personal_faq.md, identity/about.md, or identity/now.md."
    if query_type == "career_fact":
        return "Not found. Consider adding this to career/resume.md or career/fusion_research_motivation.md."
    if query_type == "open_ended_personal":
        return "Not found. Consider adding this to identity/personal_faq.md or identity/about.md."
    return "Not found. Consider adding this information to the corpus."


def evaluate_retrieval_confidence(
    result: RetrievalResult,
    analysis: QueryAnalysis,
    config: AnswerConfig,
) -> ConfidenceDecision:
    if not result.chunks:
        metrics = ConfidenceMetrics(
            s1=0.0,
            s_mean=0.0,
            e_chars=0,
            e_tokens=0,
            answer_span_hits=False,
            query_type=analysis.query_type,
        )
        return ConfidenceDecision(
            low_confidence=True,
            reasons=["No retrieved evidence."],
            metrics=metrics,
            gray_zone=False,
            authoring_hint=_authoring_hint(analysis.query_type),
        )

    s1 = result.top_score
    s_mean = result.mean_score
    e_chars = sum(_trimmed_chars(chunk.text) for chunk in result.chunks)
    e_tokens = result.evidence_tokens
    span_hits = _answer_span_hits(result, analysis.key_terms)

    metrics = ConfidenceMetrics(
        s1=s1,
        s_mean=s_mean,
        e_chars=e_chars,
        e_tokens=e_tokens,
        answer_span_hits=span_hits,
        query_type=analysis.query_type,
    )

    reasons: list[str] = []
    gray_zone = False

    qtype = analysis.query_type
    passed = False

    if qtype == "identity_fact":
        score_pass = s1 >= config.identity_min_top
        score_hit_pass = s1 >= config.identity_hit_min_top and span_hits
        evidence_pass = e_chars >= config.identity_min_chars
        passed = (score_pass or score_hit_pass) and evidence_pass
        if not passed:
            reasons.append(
                "identity_fact threshold not met: requires s1>=identity_min_top OR "
                "(s1>=identity_hit_min_top and answer_span_hits), plus minimal evidence chars."
            )
            gray_zone = (
                abs(s1 - config.identity_min_top) <= config.verifier_gray_zone_margin
                or abs(s1 - config.identity_hit_min_top) <= config.verifier_gray_zone_margin
            )

    elif qtype == "career_fact":
        top_pass = s1 >= config.career_min_top
        mean_pass = s_mean >= config.career_min_mean and e_chars >= config.career_min_chars_for_mean
        passed = top_pass or mean_pass
        if not passed:
            reasons.append(
                "career_fact threshold not met: requires s1>=career_min_top OR "
                "(s_mean>=career_min_mean and e_chars>=career_min_chars_for_mean)."
            )
            gray_zone = abs(s1 - config.career_min_top) <= config.verifier_gray_zone_margin

    elif qtype == "open_ended_personal":
        strong_pass = s1 >= config.open_personal_min_top and e_chars >= config.open_personal_min_chars
        partial_pass = (
            s1 >= config.open_personal_partial_min_top
            and e_chars >= config.open_personal_partial_min_chars
        )
        passed = strong_pass or partial_pass
        if not passed:
            reasons.append(
                "open_ended_personal threshold not met: requires broad evidence and at least moderate retrieval strength."
            )
            gray_zone = abs(s1 - config.open_personal_min_top) <= config.verifier_gray_zone_margin

    elif qtype == "writing_summary":
        passed = e_chars >= config.writing_summary_min_chars
        if not passed:
            reasons.append(
                "writing_summary threshold not met: needs evidence chars >= writing_summary_min_chars."
            )
            gray_zone = abs(e_chars - config.writing_summary_min_chars) <= 150

    else:
        top_pass = s1 >= config.general_min_top
        mean_pass = s_mean >= config.general_min_mean and e_chars >= config.general_min_chars
        passed = top_pass or mean_pass
        if not passed:
            reasons.append(
                "general threshold not met: requires s1>=general_min_top OR "
                "(s_mean>=general_min_mean and e_chars>=general_min_chars)."
            )
            gray_zone = abs(s1 - config.general_min_top) <= config.verifier_gray_zone_margin

    # Soft floors only apply when threshold logic already failed.
    if not passed:
        if e_chars < config.min_evidence_chars:
            reasons.append(
                f"evidence chars {e_chars} below min_evidence_chars {config.min_evidence_chars}."
            )
        if e_tokens < config.min_evidence_tokens:
            reasons.append(
                f"evidence tokens {e_tokens} below min_evidence_tokens {config.min_evidence_tokens}."
            )

    low_confidence = not passed or bool(reasons)
    hint = _authoring_hint(qtype) if low_confidence else ""

    return ConfidenceDecision(
        low_confidence=low_confidence,
        reasons=reasons,
        metrics=metrics,
        gray_zone=gray_zone,
        authoring_hint=hint,
    )
