"""Post-generation parsing, normalization, and validation."""

from __future__ import annotations

import math
import re
from dataclasses import dataclass

from david_cite.constants import FALLBACK_MESSAGE

CITATION_VARIANT_RE = re.compile(r"\[([sS]\d+)\]|\(([sS]\d+)\)|\b([sS]\d+)\b")
CANONICAL_CITATION_RE = re.compile(r"\[(S\d+)\]")
SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")
LEADING_CITATIONS_RE = re.compile(r"^\s*(?:\[(?:S\d+)\]\s*)+")
FIRST_PERSON_RE = re.compile(r"\b(i|me|my|mine|i'm|i’d|i'll|i’ve|i am|myself)\b", re.IGNORECASE)
DONT_KNOW_RE = re.compile(
    r"\b(i\s+don['’]?t\s+know|i\s+do\s+not\s+know|not\s+sure|uncertain|no\s+idea)\b",
    re.IGNORECASE,
)
STOCK_ASSISTANT_STYLE_RE = re.compile(
    r"\b(?:"
    r"i\s+dive\s+into|"
    r"keeps?\s+me\s+engaged|"
    r"there(?:'s|\s+is)\s+something\s+satisfying\s+about|"
    r"constant\s+companions?|"
    r"adds?\s+(?:a|the)\s+\w+\s+note|"
    r"i(?:'m|\s+am)\s+passionate\s+about|"
    r"what\s+excites\s+me\s+most"
    r")\b",
    re.IGNORECASE,
)
REPAIRABLE_REASON_PREFIXES = (
    "Answer missing inline citations",
    "Answer citation density too low",
    "Answer uses stock assistant phrasing",
)
INFORMATIVE_STOPWORDS = {
    "about",
    "because",
    "where",
    "which",
    "their",
    "there",
    "while",
    "these",
    "those",
    "would",
    "could",
    "should",
    "attend",
    "currently",
    "working",
}


@dataclass
class ParsedOutput:
    answer_text: str
    sources_section: str


@dataclass
class ValidationResult:
    valid: bool
    reasons: list[str]
    labels_used: set[str]
    normalized_answer: str
    normalized_sources: str = ""
    answer_has_citations: bool = False
    sources_has_citations: bool = False
    repairable: bool = False
    failure_reason: str = ""


def normalize_citations(text: str) -> str:
    def repl(match: re.Match[str]) -> str:
        label = match.group(1) or match.group(2) or match.group(3)
        return f"[{label.upper()}]"

    return CITATION_VARIANT_RE.sub(repl, text)


def parse_model_output(text: str) -> ParsedOutput:
    stripped = text.strip()
    if not stripped:
        return ParsedOutput(answer_text="", sources_section="")

    if stripped == FALLBACK_MESSAGE:
        return ParsedOutput(answer_text=FALLBACK_MESSAGE, sources_section="")

    answer_match = re.search(r"(?is)\banswer\s*:\s*(.*?)\n\s*sources\s*:\s*(.*)$", stripped)
    if answer_match:
        return ParsedOutput(
            answer_text=answer_match.group(1).strip(),
            sources_section=answer_match.group(2).strip(),
        )

    return ParsedOutput(answer_text=stripped, sources_section="")


def _extract_labels(text: str) -> set[str]:
    labels: set[str] = set()
    for match in CANONICAL_CITATION_RE.finditer(text):
        labels.add(match.group(1))
    return labels


def _has_real_text_without_citations(text: str) -> bool:
    non_citation = CANONICAL_CITATION_RE.sub(" ", text)
    return bool(re.search(r"[A-Za-z0-9]", non_citation))


def _informative_tokens(sentence: str) -> list[str]:
    tokens = re.findall(r"[A-Za-z0-9@._-]+", sentence.lower())
    result: list[str] = []
    for token in tokens:
        token = token.strip(".,;:!?")
        if not token:
            continue
        if token in INFORMATIVE_STOPWORDS:
            continue
        if len(token) >= 6 or "@" in token:
            result.append(token)
    return result


def _split_sentences(text: str) -> list[str]:
    pieces = [piece.strip() for piece in SENTENCE_RE.split(text.strip()) if piece.strip()]
    merged: list[str] = []
    idx = 0
    while idx < len(pieces):
        sentence = pieces[idx]
        while re.search(r"\b[A-Z]\.$", sentence) and idx + 1 < len(pieces):
            idx += 1
            sentence = f"{sentence} {pieces[idx]}".strip()
        merged.append(sentence)
        idx += 1
    return merged


def validate_answer(
    answer_text: str,
    *,
    valid_labels: set[str],
    label_to_text: dict[str, str],
    sources_section: str = "",
    citation_sentences_window: int = 2,
) -> ValidationResult:
    reasons: list[str] = []
    repairable = False

    normalized = normalize_citations(answer_text)
    normalized_sources = normalize_citations(sources_section)
    if normalized.strip() == FALLBACK_MESSAGE:
        return ValidationResult(
            valid=False,
            reasons=["Model returned fallback in answer section."],
            labels_used=set(),
            normalized_answer=FALLBACK_MESSAGE,
            normalized_sources=normalized_sources,
            failure_reason="Model returned fallback in answer section.",
        )

    if DONT_KNOW_RE.search(normalized):
        reasons.append("Model used uncertainty wording instead of exact fallback.")

    stock_style_match = STOCK_ASSISTANT_STYLE_RE.search(normalized)
    if stock_style_match:
        reasons.append(
            f"Answer uses stock assistant phrasing: {stock_style_match.group(0)!r}."
        )

    answer_labels = _extract_labels(normalized)
    source_labels = _extract_labels(normalized_sources)
    labels_used = answer_labels | source_labels
    answer_has_citations = bool(answer_labels)
    sources_has_citations = bool(source_labels)

    if not answer_has_citations:
        if sources_has_citations:
            repairable = True
            reasons.append("Answer missing inline citations; Sources has valid labels.")
        else:
            reasons.append("No citations found in answer.")

    unknown = labels_used - valid_labels
    if unknown:
        reasons.append(f"Unknown citation labels: {', '.join(sorted(unknown))}")

    if answer_has_citations and not _has_real_text_without_citations(normalized):
        reasons.append("Citation-only answer with no textual content.")

    if not FIRST_PERSON_RE.search(normalized):
        reasons.append("Answer is not written from first-person perspective.")

    citation_only_re = re.compile(r"^(?:\[(?:S\d+)\]\s*)+\.?$")
    raw_sentences = _split_sentences(normalized)

    processed_sentences: list[tuple[str, set[str]]] = []
    for sentence in raw_sentences:
        labels = _extract_labels(sentence)
        if citation_only_re.fullmatch(sentence):
            if processed_sentences and labels:
                prev_sentence, prev_labels = processed_sentences[-1]
                processed_sentences[-1] = (prev_sentence, prev_labels | labels)
            continue
        leading = LEADING_CITATIONS_RE.match(sentence)
        if leading and processed_sentences:
            prev_sentence, prev_labels = processed_sentences[-1]
            processed_sentences[-1] = (prev_sentence, prev_labels | _extract_labels(leading.group(0)))
        processed_sentences.append((sentence, labels))

    # For multi-sentence answers, enforce at least one citation per N sentences.
    # Single-sentence answers are not subject to this density rule.
    window = max(1, int(citation_sentences_window))
    paragraphs = [piece.strip() for piece in normalized.split("\n\n") if piece.strip()]
    if answer_has_citations:
        for paragraph in paragraphs:
            sentences = [s for s in _split_sentences(paragraph) if any(ch.isalpha() for ch in s)]
            if len(sentences) <= 1:
                continue
            required = math.ceil(len(sentences) / window)
            present = len(CANONICAL_CITATION_RE.findall(paragraph))
            if present < required:
                reasons.append(
                    "Answer citation density too low: expected at least one citation per "
                    f"{window} sentences."
                )
                break

    if answer_has_citations:
        answer_label_fallback = answer_labels if answer_labels else source_labels
        for sentence, sentence_labels in processed_sentences:
            if sentence == FALLBACK_MESSAGE:
                continue
            if not any(ch.isalpha() for ch in sentence):
                continue
            if not FIRST_PERSON_RE.search(sentence):
                continue
            active_labels = sentence_labels or answer_label_fallback
            if not active_labels:
                continue
            informative = _informative_tokens(CANONICAL_CITATION_RE.sub("", sentence))
            if len(informative) >= 2:
                cited_text = " ".join(label_to_text.get(label, "") for label in active_labels).lower()
                overlap = sum(1 for token in informative if token in cited_text)
                if overlap == 0:
                    reasons.append("First-person claim appears unsupported by cited snippets.")
                    break

    failure_reason = reasons[0] if reasons else ""
    repairable = (
        bool(reasons)
        and not unknown
        and all(reason.startswith(REPAIRABLE_REASON_PREFIXES) for reason in reasons)
    )

    return ValidationResult(
        valid=not reasons,
        reasons=reasons,
        labels_used=labels_used,
        normalized_answer=normalized,
        normalized_sources=normalized_sources,
        answer_has_citations=answer_has_citations,
        sources_has_citations=sources_has_citations,
        repairable=repairable,
        failure_reason=failure_reason,
    )
