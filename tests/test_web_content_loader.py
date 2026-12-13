from __future__ import annotations

from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]


def _writing_slug(source_path: str) -> str:
    return source_path.replace("writing/", "").replace(".md", "").replace("/", "--")


def test_web_content_loader_slug_contract() -> None:
    writing_files = sorted((REPO_ROOT / "corpus" / "writing").glob("**/*.md"))
    assert writing_files, "Expected writing markdown files in corpus/writing"

    slugs = {
        _writing_slug(path.as_posix().replace(f"{(REPO_ROOT / 'corpus').as_posix()}/", ""))
        for path in writing_files
    }

    assert "college_applications" in slugs
    assert "poetry" in slugs


def test_web_site_config_defaults_private_biography() -> None:
    text = (REPO_ROOT / "apps/web/site.config.ts").read_text(encoding="utf-8")
    assert "includeBiography: false" in text
    assert "biography/**" in text
