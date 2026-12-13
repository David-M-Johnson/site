"""Evaluation harness for david_cite."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import yaml

from david_cite.config import AppConfig
from david_cite.constants import FALLBACK_MESSAGE
from david_cite.engine import ChatEngine


@dataclass
class EvalCase:
    id: str
    query: str
    expected: str = "auto"


@dataclass
class EvalRow:
    id: str
    query: str
    expected: str
    outcome: str
    used_fallback: bool
    citation_valid: bool
    top_score: float
    mean_score: float
    evidence_chars: int
    query_type: str
    trace_id: str
    fallback_reasons: list[str]


@dataclass
class EvalReport:
    rows: list[EvalRow]
    output_path: Path

    @property
    def total(self) -> int:
        return len(self.rows)

    @property
    def answered(self) -> int:
        return sum(1 for row in self.rows if not row.used_fallback)

    @property
    def fallback(self) -> int:
        return sum(1 for row in self.rows if row.used_fallback)

    @property
    def citations_valid(self) -> int:
        return sum(1 for row in self.rows if row.citation_valid)


def default_eval_cases() -> list[EvalCase]:
    return [
        EvalCase(id="name", query="what is your name?"),
        EvalCase(id="email", query="What is your email?", expected="answer"),
        EvalCase(id="college", query="where do you go to college?", expected="answer"),
        EvalCase(id="working_now", query="Where are you working right now?"),
        EvalCase(id="live", query="Where do you live?"),
        EvalCase(id="hobbies", query="What are your hobbies?"),
        EvalCase(id="favorite_movie", query="What is your favorite movie?", expected="fallback"),
    ]


def _load_cases_from_file(path: Path) -> list[EvalCase]:
    raw = path.read_text(encoding="utf-8")
    if path.suffix.lower() == ".json":
        loaded = json.loads(raw)
    else:
        loaded = yaml.safe_load(raw)

    if isinstance(loaded, dict):
        loaded = loaded.get("cases", [])
    if not isinstance(loaded, list):
        raise RuntimeError("Eval file must contain a list of test cases or {cases: [...]} structure.")

    cases: list[EvalCase] = []
    for idx, item in enumerate(loaded):
        if not isinstance(item, dict):
            continue
        query = str(item.get("query", "")).strip()
        if not query:
            continue
        case_id = str(item.get("id") or f"case_{idx + 1}")
        expected = str(item.get("expected", "auto"))
        cases.append(EvalCase(id=case_id, query=query, expected=expected))
    return cases


def load_eval_cases(path: str | None) -> list[EvalCase]:
    if path:
        return _load_cases_from_file(Path(path))

    default_file_yaml = Path(".david_cite/eval/testcases.yaml")
    default_file_json = Path(".david_cite/eval/testcases.json")
    if default_file_yaml.exists():
        return _load_cases_from_file(default_file_yaml)
    if default_file_json.exists():
        return _load_cases_from_file(default_file_json)
    return default_eval_cases()


def _citation_valid(answer_debug: dict[str, Any], used_fallback: bool) -> bool:
    if used_fallback:
        return False
    validation = answer_debug.get("validation", {})
    return bool(validation.get("valid", False))


def run_eval(config: AppConfig, *, cases_path: str | None = None) -> EvalReport:
    engine = ChatEngine(config)
    cases = load_eval_cases(cases_path)

    rows: list[EvalRow] = []
    for case in cases:
        answer = engine.answer(case.query, debug=True)
        debug = answer.debug
        confidence = debug.get("confidence", {})
        metrics = confidence.get("metrics", {})

        row = EvalRow(
            id=case.id,
            query=case.query,
            expected=case.expected,
            outcome="fallback" if answer.used_fallback else "answered",
            used_fallback=answer.used_fallback,
            citation_valid=_citation_valid(debug, answer.used_fallback),
            top_score=float(metrics.get("s1", 0.0)),
            mean_score=float(metrics.get("s_mean", 0.0)),
            evidence_chars=int(metrics.get("e_chars", 0)),
            query_type=str(metrics.get("query_type", debug.get("query_analysis", {}).get("query_type", "unknown"))),
            trace_id=answer.trace_id,
            fallback_reasons=list(answer.reasons),
        )
        rows.append(row)

    out_dir = Path(config.debug.eval_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "latest.json"
    payload = {
        "summary": {
            "total": len(rows),
            "answered": sum(1 for row in rows if not row.used_fallback),
            "fallback": sum(1 for row in rows if row.used_fallback),
            "citations_valid": sum(1 for row in rows if row.citation_valid),
            "fallback_message": FALLBACK_MESSAGE,
        },
        "rows": [asdict(row) for row in rows],
    }
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    return EvalReport(rows=rows, output_path=out_path)

