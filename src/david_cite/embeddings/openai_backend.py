"""OpenAI-compatible embeddings backend."""

from __future__ import annotations

import os
import time
from typing import Any

import requests

from david_cite.embeddings.base import EmbeddingBackend


class OpenAIEmbeddingBackend(EmbeddingBackend):
    def __init__(
        self,
        *,
        model: str,
        api_key_env: str,
        base_url: str = "",
        timeout_seconds: int = 60,
        max_retries: int = 4,
        retry_base_delay_seconds: float = 1.0,
    ) -> None:
        self.model = model
        self.api_key = os.getenv(api_key_env, "")
        self.base_url = (base_url or os.getenv("OPENAI_BASE_URL") or "https://api.openai.com/v1").rstrip("/")
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.retry_base_delay_seconds = retry_base_delay_seconds

        if not self.api_key:
            raise RuntimeError(
                f"Missing API key. Set {api_key_env} before running ingest/chat/serve."
            )

    @property
    def name(self) -> str:
        return f"openai-embeddings:{self.model}"

    def _request(self, texts: list[str]) -> list[list[float]]:
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.model,
            "input": texts,
        }

        retryable_status = {429, 500, 502, 503, 504}

        for attempt in range(self.max_retries + 1):
            try:
                response = requests.post(
                    f"{self.base_url}/embeddings",
                    json=payload,
                    headers=headers,
                    timeout=self.timeout_seconds,
                )
            except requests.RequestException as exc:
                if attempt >= self.max_retries:
                    raise RuntimeError(
                        "Failed to reach embeddings endpoint. Check OPENAI_BASE_URL/network."
                    ) from exc
                time.sleep(self.retry_base_delay_seconds * (2**attempt))
                continue

            if response.status_code in retryable_status and attempt < self.max_retries:
                time.sleep(self.retry_base_delay_seconds * (2**attempt))
                continue

            if response.status_code == 401:
                raise RuntimeError("Embeddings auth failed (401). Check OPENAI_API_KEY.")
            if response.status_code >= 400:
                raise RuntimeError(
                    f"Embeddings request failed ({response.status_code}): {response.text[:300]}"
                )

            body: dict[str, Any] = response.json()
            data = body.get("data")
            if not isinstance(data, list):
                raise RuntimeError("Embeddings endpoint returned invalid payload.")

            vectors: list[list[float]] = []
            for item in data:
                embedding = item.get("embedding") if isinstance(item, dict) else None
                if not isinstance(embedding, list):
                    raise RuntimeError("Embeddings response item missing 'embedding'.")
                vectors.append([float(value) for value in embedding])
            return vectors

        raise RuntimeError("Embeddings request failed after retries.")

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        return self._request(texts)

    def embed_query(self, text: str) -> list[float]:
        vectors = self._request([text])
        return vectors[0]

