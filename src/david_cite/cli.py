"""CLI entrypoint."""

from __future__ import annotations

import os
from pathlib import Path

import typer
from rich.console import Console
from rich.table import Table

from david_cite.chat_terminal import run_terminal_chat
from david_cite.config import ConfigError, load_config, write_example_config
from david_cite.doctor import run_doctor
from david_cite.engine import ChatEngine
from david_cite.eval_runner import run_eval
from david_cite.ingest import run_ingest
from david_cite.web import run_chainlit

app = typer.Typer(no_args_is_help=True, help="Citation-first GPT wrapper over David's markdown corpus.")
console = Console()


@app.command("init-config")
def init_config(path: str = typer.Option("config.yaml", help="Path to write example config.")) -> None:
    out_path = Path(path)
    if out_path.exists():
        raise typer.BadParameter(f"{path} already exists")
    write_example_config(out_path)
    console.print(f"Wrote config: {out_path}")


@app.command("ingest")
def ingest(config: str = typer.Option("config.yaml", help="Config path.")) -> None:
    cfg = load_config(config)
    try:
        report = run_ingest(cfg)
    except (ConfigError, RuntimeError) as exc:
        raise typer.BadParameter(str(exc)) from exc

    table = Table(title="Ingest Report")
    table.add_column("Metric")
    table.add_column("Value")
    table.add_row("Indexed files", str(report.indexed_files))
    table.add_row("Skipped files", str(report.skipped_files))
    table.add_row("Removed files", str(report.removed_files))
    table.add_row("New chunks", str(report.chunk_count))
    table.add_row("Embedding backend", report.embedding_backend)
    console.print(table)


@app.command("chat")
def chat(
    config: str = typer.Option("config.yaml", help="Config path."),
    debug: bool = typer.Option(False, "--debug", "--explain", help="Show retrieval/confidence/validator details."),
) -> None:
    cfg = load_config(config)
    try:
        engine = ChatEngine(cfg)
    except (ConfigError, RuntimeError) as exc:
        raise typer.BadParameter(str(exc)) from exc

    run_terminal_chat(engine, debug=(debug or cfg.debug.default_debug))


@app.command("serve")
def serve(
    config: str = typer.Option("config.yaml", help="Config path."),
    host: str = typer.Option("127.0.0.1", help="Host."),
    port: int = typer.Option(8000, help="Port."),
) -> None:
    try:
        code = run_chainlit(config_path=config, host=host, port=port)
    except RuntimeError as exc:
        raise typer.BadParameter(str(exc)) from exc
    raise typer.Exit(code=code)


@app.command("serve-web")
def serve_web(
    config: str = typer.Option("config.yaml", help="Config path."),
    host: str = typer.Option("0.0.0.0", help="Host."),
    port: int = typer.Option(8000, help="Port."),
    reload: bool = typer.Option(False, "--reload", help="Enable autoreload for development."),
) -> None:
    try:
        load_config(config)
    except (ConfigError, RuntimeError) as exc:
        raise typer.BadParameter(str(exc)) from exc

    os.environ["DAVID_CITE_CONFIG"] = config

    try:
        import uvicorn
    except ModuleNotFoundError as exc:
        raise typer.BadParameter("uvicorn is not installed. Install project dependencies first.") from exc

    uvicorn.run(
        "david_cite.web_api:app",
        host=host,
        port=port,
        reload=reload,
        log_level="info",
    )


@app.command("doctor")
def doctor(config: str = typer.Option("config.yaml", help="Config path.")) -> None:
    cfg = load_config(config)
    report = run_doctor(cfg)

    table = Table(title="Doctor Report")
    table.add_column("Check")
    table.add_column("Status")
    table.add_row("Corpus path", f"{report.corpus_dir} ({'ok' if report.corpus_exists else 'missing'})")
    table.add_row("DB path", f"{report.db_path} ({'ok' if report.db_exists else 'missing'})")
    table.add_row("Indexed files", str(report.db_files))
    table.add_row("Indexed chunks", str(report.db_chunks))
    table.add_row("Embedding backend", report.embedding_backend)
    table.add_row("Embedding model", report.embedding_model)
    table.add_row("Index embedding dim", str(report.index_embedding_dim))
    table.add_row("Index FTS5 enabled", "yes" if report.index_fts_enabled else "no")
    table.add_row("LLM backend", report.llm_backend)
    table.add_row("OPENAI_API_KEY set", "yes" if report.openai_api_key_set else "no")
    table.add_row("OPENAI_BASE_URL", report.openai_base_url)
    table.add_row("OPENAI_MODEL", report.openai_model)
    console.print(table)


@app.command("eval")
def eval_command(
    config: str = typer.Option("config.yaml", help="Config path."),
    cases: str = typer.Option("", help="Optional YAML/JSON file of eval testcases."),
) -> None:
    cfg = load_config(config)
    try:
        report = run_eval(cfg, cases_path=cases or None)
    except (ConfigError, RuntimeError) as exc:
        raise typer.BadParameter(str(exc)) from exc

    table = Table(title="Eval Results")
    table.add_column("ID")
    table.add_column("Outcome")
    table.add_column("Citations")
    table.add_column("Top Score")
    table.add_column("Mean")
    table.add_column("Evidence Chars")
    table.add_column("Query Type")
    table.add_column("Trace")
    for row in report.rows:
        table.add_row(
            row.id,
            row.outcome,
            "valid" if row.citation_valid else "n/a" if row.used_fallback else "invalid",
            f"{row.top_score:.3f}",
            f"{row.mean_score:.3f}",
            str(row.evidence_chars),
            row.query_type,
            row.trace_id,
        )
    console.print(table)
    console.print(
        f"Summary: answered={report.answered}/{report.total} "
        f"fallback={report.fallback} citations_valid={report.citations_valid}"
    )
    console.print(f"Wrote JSON: {report.output_path}")


if __name__ == "__main__":
    app()
