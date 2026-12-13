from __future__ import annotations

import os

from david_cite.config import load_config


def test_load_config_reads_openai_api_key_from_local_dotenv(monkeypatch) -> None:
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)

    with open(".env", "w", encoding="utf-8") as handle:
        handle.write("OPENAI_API_KEY=test-key\n")
    with open("config.yaml", "w", encoding="utf-8") as handle:
        handle.write("corpus_dir: corpus\n")

    load_config("config.yaml")

    assert os.environ["OPENAI_API_KEY"] == "test-key"
