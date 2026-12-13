from __future__ import annotations

from david_cite.validation import validate_answer


def test_validator_rejects_uncited_answer() -> None:
    result = validate_answer(
        "I am an engineering physics student at Cornell University.",
        valid_labels={"S1"},
        label_to_text={"S1": "I am an engineering physics student at Cornell University."},
    )
    assert result.valid is False
    assert any("citation" in reason.lower() for reason in result.reasons)


def test_validator_accepts_sentence_with_following_citation_token() -> None:
    result = validate_answer(
        "My email is dmj68@cornell.edu. [S1]",
        valid_labels={"S1"},
        label_to_text={"S1": "Email: dmj68@cornell.edu"},
    )
    assert result.valid is True


def test_validator_accepts_parenthesized_citation_variant() -> None:
    result = validate_answer(
        "I attend Cornell University. (S1)",
        valid_labels={"S1"},
        label_to_text={"S1": "I attend Cornell University."},
    )
    assert result.valid is True


def test_validator_allows_claim_cluster_with_single_citation() -> None:
    result = validate_answer(
        "I attend Cornell University and study engineering physics. [S1] "
        "I am in the College of Engineering.",
        valid_labels={"S1"},
        label_to_text={
            "S1": (
                "I attend Cornell University. "
                "I study engineering physics in the College of Engineering."
            )
        },
    )
    assert result.valid is True


def test_validator_marks_repairable_when_only_sources_have_citations() -> None:
    result = validate_answer(
        "I'm David M. (McQueston) Johnson.",
        valid_labels={"S1"},
        label_to_text={"S1": "I am David M. (McQueston) Johnson."},
        sources_section="- [S1] identity/about.md | About | about-0001",
    )
    assert result.valid is False
    assert result.repairable is True
    assert result.answer_has_citations is False
    assert result.sources_has_citations is True


def test_validator_marks_stock_assistant_prose_for_repair() -> None:
    result = validate_answer(
        "I dive into climbing and hiking. [S1]",
        valid_labels={"S1"},
        label_to_text={"S1": "I enjoy climbing and hiking."},
        sources_section="- [S1] identity/about.md | Outside of Work | about-0006",
    )

    assert result.valid is False
    assert result.repairable is True
    assert any("stock assistant phrasing" in reason for reason in result.reasons)


def test_validator_does_not_repair_stock_prose_with_unsupported_claims() -> None:
    result = validate_answer(
        "I dive into luminous wilderness expeditions. [S1]",
        valid_labels={"S1"},
        label_to_text={"S1": "I enjoy climbing and hiking."},
        sources_section="- [S1] identity/about.md | Outside of Work | about-0006",
    )

    assert result.valid is False
    assert result.repairable is False
    assert any("unsupported" in reason.lower() for reason in result.reasons)
