"""Factory for selecting embedding backend."""

from __future__ import annotations

from david_cite.config import EmbeddingConfig
from david_cite.embeddings.base import EmbeddingBackend
from david_cite.embeddings.ollama_backend import OllamaEmbeddingBackend
from david_cite.embeddings.openai_backend import OpenAIEmbeddingBackend


def create_embedding_backend(config: EmbeddingConfig) -> EmbeddingBackend:
    backend = config.backend.lower()

    if backend in {"openai", "openai-compatible", "openai_compatible"}:
        return OpenAIEmbeddingBackend(
            model=config.model,
            api_key_env=config.api_key_env,
            base_url=config.openai_base_url,
            timeout_seconds=config.timeout_seconds,
        )

    if backend == "ollama":
        return OllamaEmbeddingBackend(model=config.ollama_model, base_url=config.ollama_url)

    raise RuntimeError(
        "Unknown embedding backend. Supported: openai, openai-compatible, ollama. "
        f"Received: {config.backend}"
    )

