"""Langue des textes produits en Python (ADR 0028).

Le texte français du code est la clé ; les traductions viennent des mêmes
catalogues que l'interface, chargés par l'appelant. Ce module ne lit aucun
fichier : sans catalogue enregistré, les textes restent en français. La langue
change la phrase et l'écriture d'un nombre, jamais sa valeur.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from datetime import date

SOURCE_LANGUAGE = "fr"
FALLBACK_LANGUAGE = "en"
LANGUAGES: dict[str, str] = {
    "en": "English",
    "es": "español",
    "fr": "français",
    "de": "Deutsch",
    "pt-BR": "português do Brasil",
}

# Séparateur de milliers, séparateur décimal, espace avant « % ».
_NUMBER_STYLE: dict[str, tuple[str, str, str]] = {
    "en": (",", ".", ""),
    "es": (".", ",", " "),
    "fr": (" ", ",", " "),
    "de": (".", ",", " "),
    "pt-BR": (".", ",", ""),
}
_DATE_STYLE = {"en": "%Y-%m-%d", "de": "%d.%m.%Y"}
_VARIABLE = re.compile(r"\{(\w+)\}")

_catalogs: dict[str, dict[str, str]] = {}
_language = SOURCE_LANGUAGE


def register_catalog(language: str, texts: Mapping[str, str]) -> None:
    _catalogs.setdefault(language, {}).update(texts)


def set_language(language: str) -> None:
    global _language
    if language not in LANGUAGES:
        raise ValueError(f"langue inconnue: {language}")
    _language = language


def get_language() -> str:
    return _language


def msg(text: str) -> str:
    """Marque un texte à traduire plus tard, avec ``t``, là où il est écrit."""

    return text


def t(text: str, **variables: object) -> str:
    translated = text
    if _language != SOURCE_LANGUAGE:
        fallback = _catalogs.get(FALLBACK_LANGUAGE, {}).get(text, text)
        translated = _catalogs.get(_language, {}).get(text, fallback)
    if not variables:
        return translated
    return _VARIABLE.sub(
        lambda match: str(variables.get(match.group(1), match.group(0))), translated
    )


def format_number(value: float, decimals: int = 0) -> str:
    group, decimal, _ = _NUMBER_STYLE[_language]
    text = f"{value:,.{max(decimals, 0)}f}"
    return text.translate(str.maketrans({",": group, ".": decimal}))


def format_percent(ratio: float, decimals: int = 1) -> str:
    return f"{format_number(ratio * 100, decimals)}{_NUMBER_STYLE[_language][2]}%"


def format_date(value: date) -> str:
    return value.strftime(_DATE_STYLE.get(_language, "%d/%m/%Y"))


def normalize_numbers(text: str) -> str:
    """Retire les séparateurs de milliers et écrit les décimales avec un point.

    Un point ou une virgule n'est un séparateur de milliers que dans la langue
    courante et devant des groupes de trois chiffres : « 0,125 » reste 0,125.
    """

    group, _, _ = _NUMBER_STYLE[_language]
    cleaned = text
    if group in ",.":
        escaped = re.escape(group)
        cleaned = re.sub(
            rf"(?<![\d.,])[1-9]\d{{0,2}}(?:{escaped}\d{{3}})+(?!\d)",
            lambda match: match.group(0).replace(group, ""),
            cleaned,
        )
    return re.sub(r"(?<=\d),(?=\d)", ".", cleaned)


def format_months(value: float) -> str:
    months = format_number(value, 1).removesuffix(_NUMBER_STYLE[_language][1] + "0")
    if months == "1":
        return t("{month} mois", month=months)
    return t("{months} mois", months=months)
