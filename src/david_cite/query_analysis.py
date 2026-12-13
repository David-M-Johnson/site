"""Rule-based query analysis for adaptive retrieval and confidence gating."""

from __future__ import annotations

import re
from dataclasses import dataclass

STOPWORDS = {
    "what",
    "where",
    "when",
    "who",
    "is",
    "are",
    "do",
    "does",
    "your",
    "you",
    "the",
    "a",
    "an",
    "to",
    "of",
    "and",
    "right",
    "now",
}


@dataclass
class QueryAnalysis:
    original_query: str
    normalized_query: str
    tokens: list[str]
    expanded_terms: list[str]
    key_terms: list[str]
    query_type: str


def _tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9@._-]+", text.lower())


def classify_query_type(tokens: list[str], text: str) -> str:
    joined = " ".join(tokens)

    if any(term in joined for term in ["name", "email", "contact", "major", "college", "university", "live", "living", "location", "where are you", "where do you"]):
        return "identity_fact"

    if any(term in joined for term in ["working", "work", "intern", "job", "project", "role", "resume", "career"]):
        return "career_fact"

    if any(term in joined for term in ["hobbies", "hobby", "interests", "like", "enjoy"]):
        return "open_ended_personal"

    if any(term in joined for term in ["summarize", "summary", "essay", "poem", "writing", "interpret"]):
        return "writing_summary"

    return "general"


def expand_terms(tokens: list[str], query_type: str) -> list[str]:
    expanded = list(tokens)

    if query_type == "identity_fact":
        extras = [
            "david",
            "johnson",
            "cornell",
            "university",
            "livermore",
            "email",
            "contact",
            "name",
            "major",
        ]
        expanded.extend(extras)

    if query_type == "career_fact":
        extras = ["career", "work", "intern", "inertia", "fusion", "lab", "llnl", "resume"]
        expanded.extend(extras)

    if query_type == "open_ended_personal":
        expanded.extend(["interests", "outside", "writing", "music", "climbing"])

    deduped: list[str] = []
    for term in expanded:
        if term not in deduped:
            deduped.append(term)
    return deduped


def extract_key_terms(tokens: list[str]) -> list[str]:
    keys = [token for token in tokens if token not in STOPWORDS and len(token) >= 3]
    return keys[:8]


def build_fts_query(expanded_terms: list[str]) -> str:
    terms = [term for term in expanded_terms if term and term.isascii()]
    if not terms:
        return ""

    clauses = []
    for term in terms[:20]:
        escaped = re.sub(r"[^a-zA-Z0-9]", "", term)
        if not escaped:
            continue
        clauses.append(f'{escaped}*')

    return " OR ".join(clauses)


def analyze_query(query: str) -> QueryAnalysis:
    tokens = _tokenize(query)
    qtype = classify_query_type(tokens, query.lower())
    expanded = expand_terms(tokens, qtype)
    key_terms = extract_key_terms(expanded)
    normalized = build_fts_query(expanded)
    return QueryAnalysis(
        original_query=query,
        normalized_query=normalized,
        tokens=tokens,
        expanded_terms=expanded,
        key_terms=key_terms,
        query_type=qtype,
    )

