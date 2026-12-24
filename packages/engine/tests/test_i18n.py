"""Langue des textes : la phrase change, jamais la valeur (ADR 0028)."""

from __future__ import annotations

import pytest

from engine import i18n
from engine.provenance import extract_numbers


@pytest.fixture(autouse=True)
def _french_again():
    yield
    i18n.set_language("fr")


@pytest.mark.parametrize(
    ("language", "number", "percent"),
    [
        ("en", "1,234,567.8", "12.5%"),
        ("es", "1.234.567,8", "12,5 %"),
        ("de", "1.234.567,8", "12,5 %"),
        ("pt-BR", "1.234.567,8", "12,5%"),
    ],
)
def test_numbers_follow_the_language_and_read_back(language, number, percent) -> None:
    i18n.set_language(language)
    assert i18n.format_number(1234567.8, 1) == number
    assert i18n.format_percent(0.125) == percent
    assert 1234567.8 in [value for value, *_ in extract_numbers(f"x {number} y")]


@pytest.mark.parametrize("language", list(i18n.LANGUAGES))
def test_small_decimals_are_never_read_as_thousands(language) -> None:
    i18n.set_language(language)
    text = i18n.format_number(0.125, 3)
    assert [value for value, *_ in extract_numbers(text)] == [0.125]


def test_missing_translation_falls_back_to_english_then_french() -> None:
    i18n.register_catalog("en", {"texte de test {n}": "test text {n}"})
    i18n.set_language("de")
    assert i18n.t("texte de test {n}", n=3) == "test text 3"
    assert i18n.t("texte inconnu") == "texte inconnu"


def test_unknown_language_is_refused() -> None:
    with pytest.raises(ValueError):
        i18n.set_language("zh")
