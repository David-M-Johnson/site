"""Markdown corpus loading and heading-aware chunking."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

from david_cite.config import PublicationConfig
from david_cite.models import Chunk, MarkdownFile

HEADING_RE = re.compile(r"^(#{1,6})\s+(.*\S)\s*$")
QUESTION_PREFIX_RE = re.compile(r"^[-*\d.)\s]*(q|question)\s*[:\-]", re.IGNORECASE)
ANSWER_PREFIX_RE = re.compile(r"^[-*\d.)\s]*(a|answer)\s*[:\-]", re.IGNORECASE)


@dataclass
class Paragraph:
    text: str
    start_line: int
    end_line: int


@dataclass
class Section:
    heading_path: str
    paragraphs: list[Paragraph]


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def discover_markdown_files(corpus_dir: Path) -> list[Path]:
    return sorted(path for path in corpus_dir.rglob("*.md") if path.is_file())


def _strip_front_matter(lines: list[str]) -> int:
    if not lines or lines[0].strip() != "---":
        return 0
    for idx in range(1, len(lines)):
        if lines[idx].strip() == "---":
            return idx + 1
    return 0


def _parse_front_matter(raw_text: str) -> dict[str, Any]:
    lines = raw_text.splitlines()
    end_index = _strip_front_matter(lines)
    if end_index == 0:
        return {}

    front_matter_text = "\n".join(lines[1 : end_index - 1]).strip()
    if not front_matter_text:
        return {}

    loaded = yaml.safe_load(front_matter_text)
    return loaded if isinstance(loaded, dict) else {}


def load_markdown_file(path: Path, corpus_dir: Path) -> MarkdownFile:
    raw_text = path.read_text(encoding="utf-8")
    source_path = str(path.relative_to(corpus_dir)).replace("\\", "/")
    folder = source_path.split("/", 1)[0] if "/" in source_path else "root"
    metadata = _parse_front_matter(raw_text)

    title = path.stem.replace("_", " ").strip().title()
    lines = raw_text.splitlines()
    body_start = _strip_front_matter(lines)
    for line in lines[body_start:]:
        match = HEADING_RE.match(line)
        if match and len(match.group(1)) == 1:
            title = match.group(2).strip()
            break

    return MarkdownFile(
        source_path=source_path,
        folder=folder,
        title=title,
        raw_text=raw_text,
        file_hash=_sha256(raw_text),
        metadata=metadata,
    )


def _glob_to_regex(glob: str) -> re.Pattern[str]:
    escaped = (
        re.escape(glob)
        .replace(r"\*\*", "::DOUBLE_STAR::")
        .replace(r"\*", "[^/]*")
        .replace("::DOUBLE_STAR::", ".*")
    )
    return re.compile(rf"^{escaped}$")


def _matches_any_glob(source_path: str, globs: list[str]) -> bool:
    return any(_glob_to_regex(glob).match(source_path) for glob in globs)


def is_public_markdown(markdown: MarkdownFile, publication: PublicationConfig) -> bool:
    source_path = markdown.source_path
    metadata = markdown.metadata

    if not publication.include_biography and source_path.startswith("biography/"):
        return False

    if _matches_any_glob(source_path, publication.private_globs):
        return False

    if metadata.get("public") is False:
        return False

    if metadata.get("document_type") == "college_application_essays":
        return False

    return _matches_any_glob(source_path, publication.public_globs)


def load_corpus(corpus_dir: Path, *, publication: PublicationConfig | None = None) -> list[MarkdownFile]:
    files = [load_markdown_file(path, corpus_dir) for path in discover_markdown_files(corpus_dir)]
    if publication is None or not publication.public_only:
        return files
    return [markdown for markdown in files if is_public_markdown(markdown, publication)]


def _lines_to_paragraphs(lines: list[tuple[int, str]]) -> list[Paragraph]:
    paragraphs: list[Paragraph] = []
    current_lines: list[str] = []
    start_line: int | None = None

    def flush(last_line: int | None) -> None:
        nonlocal current_lines, start_line
        if not current_lines or start_line is None:
            current_lines = []
            start_line = None
            return
        text = "\n".join(current_lines).strip()
        if text:
            paragraphs.append(
                Paragraph(text=text, start_line=start_line, end_line=last_line if last_line else start_line)
            )
        current_lines = []
        start_line = None

    for line_no, text in lines:
        if text.strip() == "":
            flush(line_no)
            continue
        if start_line is None:
            start_line = line_no
        current_lines.append(text)

    if lines:
        flush(lines[-1][0])

    return paragraphs


def _merge_qa_pairs(paragraphs: list[Paragraph]) -> list[Paragraph]:
    if len(paragraphs) < 2:
        return paragraphs

    merged: list[Paragraph] = []
    idx = 0
    while idx < len(paragraphs):
        current = paragraphs[idx]
        text = current.text.strip()
        if idx + 1 < len(paragraphs) and QUESTION_PREFIX_RE.match(text):
            next_para = paragraphs[idx + 1]
            if ANSWER_PREFIX_RE.match(next_para.text.strip()):
                merged.append(
                    Paragraph(
                        text=f"{current.text}\n\n{next_para.text}",
                        start_line=current.start_line,
                        end_line=next_para.end_line,
                    )
                )
                idx += 2
                continue
        merged.append(current)
        idx += 1

    return merged


def parse_sections(markdown: MarkdownFile) -> list[Section]:
    lines = markdown.raw_text.splitlines()
    start_idx = _strip_front_matter(lines)

    sections: list[Section] = []
    heading_stack: list[tuple[int, str]] = []
    line_buffer: list[tuple[int, str]] = []

    def current_heading_path() -> str:
        return " > ".join(item[1] for item in heading_stack) if heading_stack else "Preamble"

    def flush_buffer() -> None:
        nonlocal line_buffer
        paragraphs = _merge_qa_pairs(_lines_to_paragraphs(line_buffer))
        if paragraphs:
            sections.append(Section(heading_path=current_heading_path(), paragraphs=paragraphs))
        line_buffer = []

    for idx in range(start_idx, len(lines)):
        line = lines[idx]
        line_no = idx + 1
        match = HEADING_RE.match(line)

        if match:
            flush_buffer()
            level = len(match.group(1))
            text = match.group(2).strip()
            while heading_stack and heading_stack[-1][0] >= level:
                heading_stack.pop()
            heading_stack.append((level, text))
            continue

        line_buffer.append((line_no, line))

    flush_buffer()
    return sections


def _split_long_paragraph(paragraph: Paragraph, max_chars: int) -> list[Paragraph]:
    if len(paragraph.text) <= max_chars:
        return [paragraph]

    sentences = re.split(r"(?<=[.!?])\s+", paragraph.text)
    if len(sentences) == 1:
        chunks = [paragraph.text[i : i + max_chars] for i in range(0, len(paragraph.text), max_chars)]
        return [Paragraph(text=chunk, start_line=paragraph.start_line, end_line=paragraph.end_line) for chunk in chunks]

    result: list[Paragraph] = []
    current = ""
    for sentence in sentences:
        sentence = sentence.strip()
        if not sentence:
            continue
        candidate = f"{current} {sentence}".strip()
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                result.append(
                    Paragraph(
                        text=current,
                        start_line=paragraph.start_line,
                        end_line=paragraph.end_line,
                    )
                )
            current = sentence

    if current:
        result.append(
            Paragraph(
                text=current,
                start_line=paragraph.start_line,
                end_line=paragraph.end_line,
            )
        )

    return result


def chunk_markdown(markdown: MarkdownFile, *, max_chars: int, overlap_chars: int) -> list[Chunk]:
    sections = parse_sections(markdown)
    chunks: list[Chunk] = []
    chunk_counter = 0

    for section in sections:
        expanded: list[Paragraph] = []
        for paragraph in section.paragraphs:
            expanded.extend(_split_long_paragraph(paragraph, max_chars=max_chars))

        current: list[Paragraph] = []

        def flush_current() -> None:
            nonlocal chunk_counter, current
            if not current:
                return

            chunk_counter += 1
            chunk_text = "\n\n".join(item.text for item in current).strip()
            start_line = current[0].start_line
            end_line = current[-1].end_line
            chunk_hash = _sha256(
                f"{markdown.source_path}|{section.heading_path}|{start_line}|{end_line}|{chunk_text}"
            )

            chunks.append(
                Chunk(
                    source_path=markdown.source_path,
                    folder=markdown.folder,
                    title=markdown.title,
                    section=section.heading_path,
                    chunk_id=f"{Path(markdown.source_path).stem}-{chunk_counter:04d}",
                    text=chunk_text,
                    start_line=start_line,
                    end_line=end_line,
                    content_hash=chunk_hash,
                )
            )

            if overlap_chars <= 0:
                current = []
                return

            overlap: list[Paragraph] = []
            char_count = 0
            for para in reversed(current):
                overlap.insert(0, para)
                char_count += len(para.text)
                if char_count >= overlap_chars:
                    break
            current = overlap

        for paragraph in expanded:
            if not current:
                current = [paragraph]
                continue

            candidate = "\n\n".join(item.text for item in [*current, paragraph])
            if len(candidate) <= max_chars:
                current.append(paragraph)
            else:
                flush_current()
                if current:
                    overlap_candidate = "\n\n".join(item.text for item in [*current, paragraph])
                    if len(overlap_candidate) <= max_chars:
                        current.append(paragraph)
                    else:
                        current = [paragraph]
                else:
                    current = [paragraph]

        flush_current()

    return chunks
