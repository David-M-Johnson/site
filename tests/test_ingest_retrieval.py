from __future__ import annotations

from pathlib import Path
import re

from david_cite.config import AppConfig, RetrievalConfig
from david_cite.constants import FALLBACK_MESSAGE
from david_cite.engine import ChatEngine
from david_cite.ingest import run_ingest
from david_cite.retriever import Retriever
from david_cite.vector_store import SQLiteVectorStore


def _write_corpus(corpus_dir: Path) -> None:
    (corpus_dir / "identity").mkdir(parents=True)
    (corpus_dir / "career").mkdir(parents=True)
    (corpus_dir / "identity" / "contact.md").write_text(
        "# Contact\n\nEmail: dmj68@cornell.edu\n",
        encoding="utf-8",
    )
    (corpus_dir / "identity" / "about.md").write_text(
        "# About\n\nI am David M. Johnson, an engineering physics student at Cornell University.\n",
        encoding="utf-8",
    )
    (corpus_dir / "identity" / "now.md").write_text(
        "# Now\n\nI currently live in Ithaca, New York.\n",
        encoding="utf-8",
    )
    (corpus_dir / "career" / "resume.md").write_text(
        "# Resume\n\nI currently work at Lawrence Livermore National Laboratory (LLNL).\n",
        encoding="utf-8",
    )


def test_ingest_idempotent(tmp_path: Path, patch_backends: tuple) -> None:
    corpus = tmp_path / "corpus"
    _write_corpus(corpus)

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    first = run_ingest(cfg)
    second = run_ingest(cfg)

    assert first.indexed_files == 4
    assert first.chunk_count > 0
    assert second.indexed_files == 0
    assert second.skipped_files == 4


def test_retrieval_sanity_email(tmp_path: Path, patch_backends: tuple) -> None:
    embedding, _llm = patch_backends

    corpus = tmp_path / "corpus"
    _write_corpus(corpus)

    cfg = AppConfig(
        corpus_dir=str(corpus),
        db_path=str(tmp_path / "db.sqlite3"),
        retrieval=RetrievalConfig(top_k=4, min_score_threshold=-1.0, mmr=False),
    )
    run_ingest(cfg)

    store = SQLiteVectorStore(cfg.resolve_db_path())
    retriever = Retriever(store=store, embedding_backend=embedding, config=cfg.retrieval)
    result = retriever.retrieve("What is your email?")

    assert result.chunks
    assert any("dmj68@cornell.edu" in chunk.text for chunk in result.chunks)


def test_unknown_query_fallback(tmp_path: Path, patch_backends: tuple) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "writing").mkdir(parents=True)
    (corpus / "writing" / "essay.md").write_text(
        "# Essay\n\nThis note is about architecture and systems.\n",
        encoding="utf-8",
    )

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    run_ingest(cfg)

    # Force confidence gate to fail.
    cfg.answer.general_min_top = 0.95
    cfg.answer.general_min_mean = 0.95

    engine = ChatEngine(cfg)
    for query in ["What is your favorite movie?", "What is your zodiac sign?"]:
        answer = engine.answer(query)
        assert answer.used_fallback is True
        assert answer.text == FALLBACK_MESSAGE


def test_golden_identity_queries_answer(tmp_path: Path, patch_backends: tuple) -> None:
    corpus = tmp_path / "corpus"
    _write_corpus(corpus)

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    run_ingest(cfg)
    engine = ChatEngine(cfg)

    queries = [
        "What is your email?",
        "Where do you go to college?",
        "What is your major?",
    ]
    for query in queries:
        answer = engine.answer(query)
        assert answer.used_fallback is False
        assert "[S" in answer.text


def test_short_name_query_not_fallback_if_name_exists(tmp_path: Path, patch_backends: tuple) -> None:
    corpus = tmp_path / "corpus"
    _write_corpus(corpus)

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    run_ingest(cfg)
    engine = ChatEngine(cfg)

    answer = engine.answer("what is your name?")
    assert answer.used_fallback is False
    answer_match = re.search(r"(?is)answer:\s*(.*?)\n\s*sources:", answer.text)
    assert answer_match
    answer_section = answer_match.group(1)
    assert "David" in answer_section
    assert "[S1]" in answer_section


def test_short_name_query_fallback_with_hint_if_name_missing(tmp_path: Path, patch_backends: tuple) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "identity").mkdir(parents=True)
    (corpus / "identity" / "contact.md").write_text(
        "# Contact\n\nEmail: dmj68@cornell.edu\n",
        encoding="utf-8",
    )

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    run_ingest(cfg)
    cfg.answer.identity_min_top = 0.95
    cfg.answer.identity_hit_min_top = 0.95
    engine = ChatEngine(cfg)

    answer = engine.answer("what is your name?", debug=True)
    assert answer.used_fallback is True
    assert answer.text == FALLBACK_MESSAGE
    assert any("Consider adding" in reason for reason in answer.reasons)


def test_public_only_ingest_excludes_private_and_non_allowlisted_docs(
    tmp_path: Path,
    patch_backends: tuple,
) -> None:
    corpus = tmp_path / "corpus"
    (corpus / "identity").mkdir(parents=True)
    (corpus / "biography").mkdir(parents=True)
    (corpus / "writing").mkdir(parents=True)

    (corpus / "identity" / "about.md").write_text(
        "# About\n\nPublic bio.\n",
        encoding="utf-8",
    )
    (corpus / "identity" / "personal_faq.md").write_text(
        "# Personal FAQ\n\nPrivate details.\n",
        encoding="utf-8",
    )
    (corpus / "biography" / "story.md").write_text(
        "# Story\n\nBiography details.\n",
        encoding="utf-8",
    )
    (corpus / "writing" / "public_essay.md").write_text(
        "# Essay\n\nPublic essay.\n",
        encoding="utf-8",
    )
    (corpus / "writing" / "private_essay.md").write_text(
        "---\npublic: false\n---\n\n# Essay\n\nPrivate essay.\n",
        encoding="utf-8",
    )

    cfg = AppConfig(corpus_dir=str(corpus), db_path=str(tmp_path / "db.sqlite3"))
    cfg.publication.public_only = True
    run_ingest(cfg)

    store = SQLiteVectorStore(cfg.resolve_db_path())
    sources = {chunk.source_path for chunk in store.load_all_chunks()}

    assert "identity/about.md" in sources
    assert "writing/public_essay.md" in sources
    assert "identity/personal_faq.md" not in sources
    assert "biography/story.md" not in sources
    assert "writing/private_essay.md" not in sources
