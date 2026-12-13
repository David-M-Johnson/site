"""Factory for LLM backend selection."""

from __future__ import annotations

from david_cite.config import LLMConfig
from david_cite.llm.base import LLMBackend
from david_cite.llm.openai_compat_backend import OpenAICompatBackend


def create_llm_backend(config: LLMConfig) -> LLMBackend:
    backend = config.backend.lower()

    if backend in {"openai", "openai-compatible", "openai_compatible"}:
        return OpenAICompatBackend(
            model_name=config.model_name,
            base_url=config.openai_base_url,
            api_key_env=config.api_key_env,
            timeout_seconds=config.timeout_seconds,
            max_retries=config.max_retries,
            retry_base_delay_seconds=config.retry_base_delay_seconds,
        )

    raise RuntimeError(
        "Unsupported llm backend. This build expects an OpenAI-compatible backend. "
        f"Received: {config.backend}"
    )

