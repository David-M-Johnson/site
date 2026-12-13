from __future__ import annotations

import re
import hashlib
from pathlib import Path

import numpy as np
import pytest

from david_cite.constants import FALLBACK_MESSAGE
from david_cite.embeddings.base import EmbeddingBackend
from david_cite.llm.base import LLMBackend, Message


class HashEmbeddingBackend(EmbeddingBackend):
    def __init__(self, dim: int = 128) -> None:
        self.dim = dim

    @property
    def name(self) -> str:
        return "hash-test"

    def _embed(self, text: str) -> list[float]:
        vec = np.zeros(self.dim, dtype=np.float32)
        for token in re.findall(r"[a-z0-9@._-]+", text.lower()):
            digest = hashlib.sha256(token.encode("utf-8")).digest()
            vec[int.from_bytes(digest[:8], "big") % self.dim] += 1.0
        norm = float(np.linalg.norm(vec))
        if norm > 0:
            vec /= norm
        return [float(v) for v in vec]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._embed(text) for text in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._embed(text)


class FakeLLMBackend(LLMBackend):
    @property
    def name(self) -> str:
        return "fake-llm"

    def generate(
        self,
        messages: list[Message],
        *,
        max_new_tokens: int,
        temperature: float,
    ) -> str:
        if len(messages) < 3:
            content = messages[-1].content
            existing = re.search(
                r"existing answer:\n(.*?)\n\nadd/normalize",
                content,
                flags=re.IGNORECASE | re.DOTALL,
            )
            if existing:
                return existing.group(1).strip()
            return FALLBACK_MESSAGE

        question = messages[2].content.lower()
        if "favorite movie" in question:
            return FALLBACK_MESSAGE
        if "email" in question:
            return (
                "Answer:\n"
                "My email is dmj68@cornell.edu. [S1]\n\n"
                "Sources:\n"
                "- [S1] identity/contact.md | Contact | contact-0001"
            )
        if "name" in question:
            return (
                "Answer:\n"
                "My name is David M. Johnson. [S1]\n\n"
                "Sources:\n"
                "- [S1] identity/about.md | About | about-0001"
            )
        if "college" in question or "university" in question:
            return (
                "Answer:\n"
                "I attend Cornell University. [S1]\n\n"
                "Sources:\n"
                "- [S1] identity/about.md | About | about-0001"
            )
        if "major" in question:
            return (
                "Answer:\n"
                "I study engineering physics at Cornell University. [S1]\n\n"
                "Sources:\n"
                "- [S1] identity/about.md | About | about-0001"
            )
        return (
            "Answer:\n"
            "I am an engineering physics student at Cornell University. [S1]\n\n"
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
        generated = self.generate(
            messages,
            max_new_tokens=max_new_tokens,
            temperature=temperature,
        )
        chunk_size = 12
        return [generated[index : index + chunk_size] for index in range(0, len(generated), chunk_size)]


@pytest.fixture()
def patch_backends(monkeypatch: pytest.MonkeyPatch) -> tuple[HashEmbeddingBackend, FakeLLMBackend]:
    embedding = HashEmbeddingBackend()
    llm = FakeLLMBackend()
    monkeypatch.setattr("david_cite.ingest.create_embedding_backend", lambda _cfg: embedding)
    monkeypatch.setattr("david_cite.engine.create_embedding_backend", lambda _cfg: embedding)
    monkeypatch.setattr("david_cite.engine.create_llm_backend", lambda _cfg: llm)
    return embedding, llm


@pytest.fixture(autouse=True)
def run_in_tmpdir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.chdir(tmp_path)
