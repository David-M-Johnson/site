"""Terminal chat loop."""

from __future__ import annotations

from pathlib import Path

from rich.console import Console
from rich.table import Table

from david_cite.engine import ChatEngine, stream_text


def _format_prompt_messages(messages: list[dict]) -> str:
    parts: list[str] = []
    for msg in messages:
        role = msg.get("role", "unknown")
        content = str(msg.get("content", "")).strip()
        parts.append(f"[{role}]\n{content}")
    return "\n\n".join(parts)


def _print_debug(console: Console, engine: ChatEngine, answer_debug: dict, trace_id: str) -> None:
    trace_path = Path(engine.config.debug.log_dir) / f"{trace_id}.json"
    console.print(f"[dim]trace_id={trace_id} | log={trace_path}[/dim]")

    qa = answer_debug.get("query_analysis", {})
    console.print(
        "[bold]Query Analysis:[/bold] "
        f"type={qa.get('query_type')} | tokens={len(qa.get('tokens', []))} | key_terms={qa.get('key_terms', [])}"
    )

    conf = answer_debug.get("confidence", {})
    metrics = conf.get("metrics", {})
    rules = conf.get("reasons", [])
    console.print(
        "[bold]Confidence:[/bold] "
        f"low={conf.get('low_confidence')} gray_zone={conf.get('gray_zone')} "
        f"s1={metrics.get('s1')} s_mean={metrics.get('s_mean')} "
        f"e_chars={metrics.get('e_chars')} e_tokens={metrics.get('e_tokens')} "
        f"span_hits={metrics.get('answer_span_hits')}"
    )
    if rules:
        for reason in rules:
            console.print(f"[yellow]- rule[/yellow] {reason}")

    table = Table(title="Top Retrieved Chunks")
    table.add_column("Rank")
    table.add_column("Score")
    table.add_column("Vec")
    table.add_column("Lex")
    table.add_column("Source")
    table.add_column("Section")
    table.add_column("Snippet")
    for item in answer_debug.get("retrieval_top", []):
        table.add_row(
            str(item.get("rank", "")),
            str(item.get("score", "")),
            str(item.get("vec_score", "")),
            str(item.get("lex_score", "")),
            str(item.get("source_path", "")),
            str(item.get("section", "")),
            str(item.get("snippet", "")),
        )
    if answer_debug.get("retrieval_top"):
        console.print(table)

    validation = answer_debug.get("validation", {})
    if validation:
        console.print(
            "[bold]Validation:[/bold] "
            f"valid={validation.get('valid')} labels={validation.get('labels_used', [])} "
            f"answer_has_citations={validation.get('answer_has_citations')} "
            f"sources_has_citations={validation.get('sources_has_citations')} "
            f"repair_attempted={validation.get('repair_attempted')} "
            f"repair_succeeded={validation.get('repair_succeeded')}"
        )
        if validation.get("failure_reason"):
            console.print(f"[yellow]- validation failure[/yellow] {validation.get('failure_reason')}")
        for reason in validation.get("reasons", []):
            console.print(f"[yellow]- validation[/yellow] {reason}")

    fallback = answer_debug.get("fallback", {})
    if fallback.get("triggered"):
        for reason in fallback.get("reasons", []):
            console.print(f"[red]- fallback[/red] {reason}")

    prompt = answer_debug.get("prompt", {})
    if prompt:
        console.print(
            "[bold]Prompt:[/bold] "
            f"estimated_prompt_tokens={prompt.get('prompt_token_estimate')} "
            f"max_new_tokens={prompt.get('max_new_tokens')}"
        )
        messages = prompt.get("messages", [])
        if messages:
            console.print(_format_prompt_messages(messages))


def run_terminal_chat(engine: ChatEngine, *, debug: bool = False) -> None:
    console = Console()
    mode = "debug" if debug else "normal"
    console.print(f"Type a question. Enter 'exit' to quit. ({mode} mode)")

    while True:
        question = console.input("\n[bold cyan]You:[/bold cyan] ").strip()
        if not question:
            continue
        if question.lower() in {"exit", "quit", ":q"}:
            break

        answer = engine.answer(question, debug=debug)

        console.print("[bold green]David:[/bold green] ", end="")
        for token in stream_text(answer.text):
            console.print(token, end="")
        console.print()

        if debug:
            _print_debug(console, engine, answer.debug, answer.trace_id)
