"""Optional Ollama embeddings backend."""

from __future__ import annotations

from typing import Any

import requests

from david_cite.embeddings.base import EmbeddingBackend


class OllamaEmbeddingBackend(EmbeddingBackend):
    def __init__(self, model: str, base_url: str = "http://localhost:11434") -> None:
        self.model = model
        self.base_url = base_url.rstrip("/")

    @property
    def name(self) -> str:
        return f"ollama-embeddings:{self.model}"

    @staticmethod
    def is_available(base_url: str = "http://localhost:11434") -> bool:
        try:
            response = requests.get(f"{base_url.rstrip('/')}/api/tags", timeout=2)
            return response.status_code == 200
        except requests.RequestException:
            return False

    def _embed_one(self, text: str) -> list[float]:
        payload = {"model": self.model, "prompt": text}
        response = requests.post(
            f"{self.base_url}/api/embeddings",
            json=payload,
            timeout=120,
        )
        if response.status_code >= 400:
            raise RuntimeError(
                f"Ollama embeddings request failed ({response.status_code}): {response.text[:300]}"
            )
        body: dict[str, Any] = response.json()
        vector = body.get("embedding")
        if not isinstance(vector, list):
            raise RuntimeError("Ollama embeddings response missing 'embedding'.")
        return [float(value) for value in vector]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._embed_one(text) for text in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._embed_one(text)

