"""Chainlit app for david_cite."""

from __future__ import annotations

import os

import chainlit as cl

from david_cite.config import load_config
from david_cite.engine import ChatEngine, stream_text

_ENGINE: ChatEngine | None = None


def _engine() -> ChatEngine:
    global _ENGINE
    if _ENGINE is None:
        cfg_path = os.getenv("DAVID_CITE_CONFIG", "config.yaml")
        _ENGINE = ChatEngine(load_config(cfg_path))
    return _ENGINE


def _sources_markdown(chunks: list) -> str:
    if not chunks:
        return "No cited snippets returned."

    lines: list[str] = []
    for chunk in chunks:
        line_span = "unknown"
        if chunk.start_line is not None and chunk.end_line is not None:
            line_span = f"{chunk.start_line}-{chunk.end_line}"
        preview = chunk.text.replace("\n", " ")[:220]
        lines.append(
            f"- [{chunk.label}] `{chunk.source_path}` | `{chunk.section}` | `{chunk.chunk_id}` | "
            f"lines `{line_span}` | score `{chunk.score:.3f}`\n"
            f"  - {preview}"
        )
    return "\n".join(lines)


@cl.on_chat_start
async def on_chat_start() -> None:
    engine = _engine()
    await cl.Message(
        content=(
            "David GPT wrapper is ready. "
            f"Embeddings: `{engine.diagnostics.embedding_backend}` | LLM: `{engine.diagnostics.llm_backend}`"
        )
    ).send()


@cl.on_message
async def on_message(message: cl.Message) -> None:
    engine = _engine()
    result = engine.answer(message.content)

    response = cl.Message(content="")
    await response.send()
    for token in stream_text(result.text):
        await response.stream_token(token)
    await response.update()

    if result.used_fallback:
        return

    sources = cl.Text(name="Sources", content=_sources_markdown(result.chunks), display="side")
    await cl.Message(content="Sources", elements=[sources]).send()

