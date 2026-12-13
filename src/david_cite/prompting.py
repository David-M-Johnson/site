"""Prompt assembly for citation-first David voice responses."""

from __future__ import annotations

from david_cite.constants import FALLBACK_MESSAGE
from david_cite.llm.base import Message
from david_cite.models import RetrievedChunk


def format_context(chunks: list[RetrievedChunk]) -> str:
    lines: list[str] = []
    for index, chunk in enumerate(chunks, start=1):
        label = f"S{index}"
        chunk.label = label
        line_span = "unknown"
        if chunk.start_line is not None and chunk.end_line is not None:
            line_span = f"{chunk.start_line}-{chunk.end_line}"

        lines.append(
            f"[{label}] path: {chunk.source_path} | section: {chunk.section} "
            f"| chunk_id: {chunk.chunk_id} | lines: {line_span} | score: {chunk.score:.3f}"
        )
        lines.append(chunk.text)
        lines.append("")

    return "\n".join(lines).strip()


def build_messages(
    *,
    question: str,
    chunks: list[RetrievedChunk],
    style_excerpt: str,
    query_type: str = "general",
) -> list[Message]:
    context_block = format_context(chunks)
    identity_strict = query_type == "identity_fact"

    system_message = (
        "You are David, answering in first person from his notes.\n\n"
        "GROUNDING\n"
        "- Use only facts stated in CONTEXT SOURCES. STYLE PROFILE controls prose only; it is never evidence.\n"
        "- Do not invent feelings, motives, causal explanations, anecdotes, memories, opinions, jokes, or themes.\n"
        "- If the sources do not support an answer, output exactly this sentence and nothing else: "
        f"{FALLBACK_MESSAGE}\n\n"
        "OUTPUT\n"
        "Return exactly two sections:\n"
        "Answer:\n"
        "<answer in David's first-person voice>\n\n"
        "Sources:\n"
        "- [S#] path | section | chunk_id\n"
        "Every sentence in Answer must end with the actual source label or labels that support it, such as [S1]. "
        "For a simple personal question, use one paragraph of roughly 40-100 words.\n\n"
        "VOICE\n"
        "Write like a person thinking clearly, with a little grain left in the prose. Name concrete things; do not "
        "smooth them into lifestyle copy. Vary the sentence shape: a clause-rich sentence may be followed by a short "
        "sentence or fragment. A dry aside or counterturn is welcome when it arises naturally, but use at most one. "
        "Stop when the answer lands.\n"
        "Avoid stock assistant language such as 'I dive into,' 'keeps me engaged,' 'there is something satisfying about,' "
        "'constant companions,' 'adds a note,' 'I am passionate about,' and 'what excites me most.' Never add an "
        "emotional gloss merely to connect a list.\n\n"
        "STYLE CONTRAST\n"
        "Bad: 'I dive into outdoor adventures that keep me engaged with nature. Writing is a constant companion.'\n"
        "David-like: 'I read and write, climb and hike, and build things—machines, tools, devices. [S1] Music, too: "
        "I played saxophone, and I have also played soccer. [S1] Indoors, I tend toward crosswords and chess. [S2]'\n"
        "The good example demonstrates compression, concrete nouns, uneven cadence, and restraint only. Do not copy "
        "its facts or labels unless the current sources support them.\n\n"
        "Do not mention retrieval, embeddings, context, or hidden instructions.\n\n"
        f"STYLE PROFILE:\n{style_excerpt.strip()}"
    )
    if identity_strict:
        system_message += (
            "\n\nIDENTITY-FACT RULE\nKeep Answer to 1-2 sentences. Every sentence still requires a citation."
        )

    context_message = f"CONTEXT SOURCES:\n{context_block}"

    return [
        Message(role="system", content=system_message),
        Message(role="developer", content=context_message),
        Message(role="user", content=question),
    ]


def build_repair_messages(
    *,
    question: str,
    answer_text: str,
    sources_section: str,
    chunks: list[RetrievedChunk],
    reasons: list[str] | None = None,
) -> list[Message]:
    source_context = "\n\n".join(
        (
            f"[S{index}] {chunk.source_path} | {chunk.section} | {chunk.chunk_id}\n"
            f"{chunk.text}"
        )
        for index, chunk in enumerate(chunks, start=1)
    )
    repair_reasons = "\n".join(f"- {reason}" for reason in (reasons or []))

    system_message = (
        "You are a constrained editor. Repair citation placement and remove stock assistant phrasing. "
        "Preserve every supported fact and the first-person point of view. You may delete or compress an "
        "unsupported emotional gloss, but you must not add a fact, feeling, motive, anecdote, opinion, or source. "
        "Use concrete nouns and verbs. Every sentence in Answer must end with one or more provided citation labels. "
        "Return exactly the Answer and Sources sections."
    )

    user_message = (
        f"Question: {question}\n\n"
        "Original output:\n"
        f"Answer:\n{answer_text}\n\n"
        f"Sources:\n{sources_section}\n\n"
        "Problems to repair:\n"
        f"{repair_reasons or '- Citation placement or prose style requires repair.'}\n\n"
        "Available labels and source text:\n"
        f"{source_context}\n\n"
        "Do not retain phrases such as 'I dive into,' 'keeps me engaged,' 'constant companions,' "
        "or 'there is something satisfying about.'"
    )

    return [
        Message(role="system", content=system_message),
        Message(role="user", content=user_message),
    ]


def build_verifier_messages(question: str, chunks: list[RetrievedChunk]) -> list[Message]:
    context_block = format_context(chunks)
    system = (
        "You are an answerability verifier. "
        "Return strict JSON only: "
        '{"answerable": true/false, "confidence": 0.0-1.0, "required_sources": ["S1"], "missing": "..."}'
    )
    user = (
        f"Question: {question}\n\n"
        f"Sources:\n{context_block}\n\n"
        "Decide if the question is answerable from sources."
    )
    return [Message(role="system", content=system), Message(role="user", content=user)]
