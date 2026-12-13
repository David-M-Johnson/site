from __future__ import annotations

from pathlib import Path

from david_cite.corpus import chunk_markdown, load_markdown_file, parse_sections


def test_chunking_preserves_heading_hierarchy(tmp_path: Path) -> None:
    corpus_dir = tmp_path / "corpus"
    folder = corpus_dir / "identity"
    folder.mkdir(parents=True)

    file = folder / "sample.md"
    file.write_text(
        "# Root\n\n"
        "Root paragraph.\n\n"
        "## Section A\n\n"
        "Section paragraph.\n\n"
        "### Detail\n\n"
        "Detail paragraph.\n",
        encoding="utf-8",
    )

    markdown = load_markdown_file(file, corpus_dir)
    chunks = chunk_markdown(markdown, max_chars=800, overlap_chars=0)

    sections = {chunk.section for chunk in chunks}
    assert "Root" in sections
    assert "Root > Section A" in sections
    assert "Root > Section A > Detail" in sections


def test_chunker_keeps_question_answer_pair_together(tmp_path: Path) -> None:
    corpus_dir = tmp_path / "corpus"
    folder = corpus_dir / "identity"
    folder.mkdir(parents=True)

    file = folder / "faq.md"
    file.write_text(
        "# FAQ\n\n"
        "Q: What is your name?\n\n"
        "A: My name is David M. Johnson.\n",
        encoding="utf-8",
    )

    markdown = load_markdown_file(file, corpus_dir)
    sections = parse_sections(markdown)
    merged_text = "\n".join(par.text for sec in sections for par in sec.paragraphs)

    assert "Q: What is your name?" in merged_text
    assert "A: My name is David M. Johnson." in merged_text
    assert "\n\nA: My name is David M. Johnson." in merged_text
