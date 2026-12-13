"""LLM interface."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Iterator


@dataclass
class Message:
    role: str
    content: str


class LLMBackend(ABC):
    @property
    @abstractmethod
    def name(self) -> str:
        raise NotImplementedError

    @abstractmethod
    def generate(
        self,
        messages: list[Message],
        *,
        max_new_tokens: int,
        temperature: float,
    ) -> str:
        raise NotImplementedError

    @abstractmethod
    def stream_generate(
        self,
        messages: list[Message],
        *,
        max_new_tokens: int,
        temperature: float,
    ) -> Iterator[str]:
        raise NotImplementedError
