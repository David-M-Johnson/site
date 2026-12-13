"""OpenAI-compatible chat backend with retry/backoff and streaming."""

from __future__ import annotations

import json
import os
import time
from typing import Any, Iterator

import httpx

from david_cite.llm.base import LLMBackend, Message


class OpenAICompatBackend(LLMBackend):
    def __init__(
        self,
        *,
        model_name: str,
        base_url: str,
        api_key_env: str,
        timeout_seconds: int,
        max_retries: int,
        retry_base_delay_seconds: float,
    ) -> None:
        self.model_name = model_name or os.getenv("OPENAI_MODEL", "gpt-4o-mini")
        self.base_url = (base_url or os.getenv("OPENAI_BASE_URL") or "https://api.openai.com/v1").rstrip("/")
        self.api_key = os.getenv(api_key_env, "")
        self.timeout_seconds = timeout_seconds
        self.max_retries = max_retries
        self.retry_base_delay_seconds = retry_base_delay_seconds

        if not self.api_key:
            raise RuntimeError(
                f"Missing API key. Set {api_key_env} before chat/serve."
            )

    @property
    def name(self) -> str:
        return f"openai-compatible:{self.model_name}"

    def _payload(self, messages: list[Message], *, max_new_tokens: int, temperature: float, stream: bool) -> dict[str, Any]:
        return {
            "model": self.model_name,
            "messages": [{"role": msg.role, "content": msg.content} for msg in messages],
            "temperature": temperature,
            "max_tokens": max_new_tokens,
            "stream": stream,
        }

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

    @staticmethod
    def _format_status_error(status_code: int, body_text: str) -> RuntimeError:
        if status_code == 401:
            return RuntimeError("Auth failed (401). Check OPENAI_API_KEY.")
        if status_code == 404:
            return RuntimeError(
                "Model or endpoint not found (404). Check OPENAI_BASE_URL and OPENAI_MODEL."
            )
        return RuntimeError(
            f"Chat request failed ({status_code}): {body_text[:400]}"
        )

    def _post_json_with_retries(self, payload: dict[str, Any]) -> dict[str, Any]:
        retryable_status = {429, 500, 502, 503, 504}

        for attempt in range(self.max_retries + 1):
            try:
                with httpx.Client(timeout=self.timeout_seconds) as client:
                    response = client.post(
                        f"{self.base_url}/chat/completions",
                        json=payload,
                        headers=self._headers(),
                    )
            except httpx.RequestError as exc:
                if attempt >= self.max_retries:
                    raise RuntimeError(
                        "Failed to reach OpenAI-compatible endpoint. Check OPENAI_BASE_URL/network."
                    ) from exc
                time.sleep(self.retry_base_delay_seconds * (2**attempt))
                continue

            if response.status_code in retryable_status and attempt < self.max_retries:
                time.sleep(self.retry_base_delay_seconds * (2**attempt))
                continue

            if response.status_code >= 400:
                raise self._format_status_error(response.status_code, response.text)

            return response.json()

        raise RuntimeError("Chat request failed after retries.")

    def generate(
        self,
        messages: list[Message],
        *,
        max_new_tokens: int,
        temperature: float,
    ) -> str:
        payload = self._payload(
            messages,
            max_new_tokens=max_new_tokens,
            temperature=temperature,
            stream=False,
        )
        body = self._post_json_with_retries(payload)

        choices = body.get("choices")
        if not isinstance(choices, list) or not choices:
            raise RuntimeError("Chat response missing choices.")

        message = choices[0].get("message", {})
        content = message.get("content") if isinstance(message, dict) else None
        if not isinstance(content, str):
            raise RuntimeError("Chat response missing text content.")
        return content.strip()

    def stream_generate(
        self,
        messages: list[Message],
        *,
        max_new_tokens: int,
        temperature: float,
    ) -> Iterator[str]:
        payload = self._payload(
            messages,
            max_new_tokens=max_new_tokens,
            temperature=temperature,
            stream=True,
        )
        retryable_status = {429, 500, 502, 503, 504}

        for attempt in range(self.max_retries + 1):
            try:
                with httpx.Client(timeout=None) as client:
                    with client.stream(
                        "POST",
                        f"{self.base_url}/chat/completions",
                        json=payload,
                        headers={**self._headers(), "Accept": "text/event-stream"},
                    ) as response:
                        if response.status_code in retryable_status and attempt < self.max_retries:
                            time.sleep(self.retry_base_delay_seconds * (2**attempt))
                            continue
                        if response.status_code >= 400:
                            body_text = response.read().decode("utf-8", errors="ignore")
                            raise self._format_status_error(response.status_code, body_text)

                        for line in response.iter_lines():
                            if not line:
                                continue
                            if not line.startswith("data:"):
                                continue
                            data = line[len("data:") :].strip()
                            if data == "[DONE]":
                                return
                            try:
                                body = json.loads(data)
                            except json.JSONDecodeError:
                                continue
                            choices = body.get("choices")
                            if not isinstance(choices, list) or not choices:
                                continue
                            delta = choices[0].get("delta", {})
                            token = delta.get("content") if isinstance(delta, dict) else None
                            if isinstance(token, str) and token:
                                yield token
                        return
            except httpx.RequestError as exc:
                if attempt >= self.max_retries:
                    raise RuntimeError(
                        "Failed to reach OpenAI-compatible endpoint. Check OPENAI_BASE_URL/network."
                    ) from exc
                time.sleep(self.retry_base_delay_seconds * (2**attempt))
                continue
        raise RuntimeError("Chat stream request failed after retries.")
