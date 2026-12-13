from __future__ import annotations

from pathlib import Path

from david_cite.config import load_config
from david_cite.corpus import chunk_markdown, load_markdown_file
from david_cite.models import RetrievedChunk
from david_cite.prompting import build_messages

PROJECT_ROOT = Path(__file__).resolve().parents[1]


def test_operational_style_guide_is_the_first_prompt_excerpt() -> None:
    config = load_config(PROJECT_ROOT / "config.yaml")
    corpus_dir = PROJECT_ROOT / "corpus"
    markdown = load_markdown_file(corpus_dir / "identity" / "style_profile.md", corpus_dir)
    chunks = chunk_markdown(
        markdown,
        max_chars=config.chunk_chars,
        overlap_chars=config.chunk_overlap_chars,
    )

    first_excerpt = chunks[0].text[: config.prompt.style_chunk_char_limit]

    assert len(chunks[0].text) <= config.prompt.style_chunk_char_limit
    assert "sound like David thinking aloud" in first_excerpt
    assert "style never licenses content" in first_excerpt
    assert "do not invent why they are invigorating" in first_excerpt


def test_chat_prompt_treats_style_as_voice_without_inviting_invention() -> None:
    source = RetrievedChunk(
        source_path="identity/about.md",
        folder="identity",
        title="About",
        section="About",
        chunk_id="about-0001",
        text="I care about physics and optimization.",
        start_line=1,
        end_line=1,
        content_hash="test",
        score=1.0,
        rank=1,
    )

    messages = build_messages(
        question="What interests you?",
        chunks=[source],
        style_excerpt="Sound like David thinking aloud.",
        query_type="open_ended_personal",
    )

    assert "STYLE PROFILE controls prose only" in messages[0].content
    assert "Do not invent feelings" in messages[0].content
    assert "40-100 words" in messages[0].content
    assert "Every sentence in Answer" in messages[0].content
    assert "I read and write, climb and hike" in messages[0].content
    assert "I dive into" in messages[0].content
    assert len(messages) == 3
    assert messages[1].content.startswith("CONTEXT SOURCES:")
    assert messages[-1].content == "What interests you?"
