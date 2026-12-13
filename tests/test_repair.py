from __future__ import annotations

import re
from pathlib import Path

from david_cite.config import AppConfig
from david_cite.engine import ChatEngine
from david_cite.ingest import run_ingest
from david_cite.llm.base import LLMBackend, Message


class RepairLLMBackend(LLMBackend):
    def __init__(self) -> None:
        self.calls = 0

    @property
    def name(self) -> str:
        return "repair-llm"

    def generate(
        self,
        messages: list[Message],
        *,
        max_new_tokens: int,
        temperature: float,
    ) -> str:
        self.calls += 1
        if len(messages) >= 3:
            return (
                "Answer:\n"
                "I'm David M. (McQueston) Johnson.\n\n"
                "Sources:\n"
                "- [S1] identity/about.md | About | about-0001"
            )
        return (
            "Answer:\n"
            "I'm David M. (McQueston) Johnson. [S1]\n\n"
            "Sources:\n"
            "- [S1] identity/about.md | About | about-0001"
        )

    def stream_generate(
        self,
        messages: list[Message],
        *,
        max_new_tokens: int,
        temperature: float,
    ) -> list[str]:
        return self.generate(
            messages,
            max_new_tokens=max_new_tokens,
            temperature=temperature,
        ).split(" ")


def test_repair_passes_when_answer_missing_inline_citations(
    tmp_path: Path,
    patch_backends: tuple,
    monkeypatch,
) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "identity").mkdir(parents=True)
    (corpus / "identity" / "about.md").write_text(
        "# About\n\nI am David M. (McQueston) Johnson, an engineering physics student at Cornell University.\n",
        encoding="utf-8",
    )

    repair_llm = RepairLLMBackend()
    monkeypatch.setattr("david_cite.engine.create_llm_backend", lambda _cfg: repair_llm)

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    run_ingest(cfg)
    engine = ChatEngine(cfg)

    result = engine.answer("what is your name?", debug=True)

    assert result.used_fallback is False
    assert repair_llm.calls >= 2
    assert result.debug["validation"]["repair_attempted"] is True
    assert result.debug["validation"]["repair_succeeded"] is True
    match = re.search(r"(?is)answer:\s*(.*?)\n\s*sources:", result.text)
    assert match
    answer_section = match.group(1)
    assert "David" in answer_section
    assert "[S1]" in answer_section
