from __future__ import annotations

import json
from pathlib import Path

from david_cite.config import AppConfig
from david_cite.eval_runner import run_eval
from david_cite.ingest import run_ingest


def test_eval_writes_latest_json(tmp_path: Path, patch_backends: tuple) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "identity").mkdir(parents=True)
    (corpus / "identity" / "about.md").write_text(
        "# About\n\nI am David M. Johnson and I attend Cornell University.\n",
        encoding="utf-8",
    )

    cases = tmp_path / "cases.yaml"
    cases.write_text(
        "cases:\n"
        "  - id: college\n"
        "    query: Where do you go to college?\n"
        "    expected: answer\n",
        encoding="utf-8",
    )

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    cfg.debug.eval_dir = str(tmp_path / ".david_cite" / "eval")
    run_ingest(cfg)

    report = run_eval(cfg, cases_path=str(cases))
    assert report.output_path.exists()
    assert report.total == 1

    payload = json.loads(report.output_path.read_text(encoding="utf-8"))
    assert payload["summary"]["total"] == 1
    assert payload["rows"][0]["id"] == "college"
