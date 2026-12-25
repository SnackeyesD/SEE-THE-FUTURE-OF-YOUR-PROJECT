"""Langue choisie dans l'application, pour les textes écrits par le sidecar (ADR 0028)."""

from __future__ import annotations

import json
import logging
import os
from functools import cache
from pathlib import Path

from engine import i18n

logger = logging.getLogger("see.sidecar.language")

_DOMAINS = ("core", "report")


def bundled_locales_dir() -> Path:
    override = os.environ.get("SEE_LOCALES_DIR")
    if override:
        return Path(override).expanduser().resolve()
    return Path(__file__).resolve().parents[5] / "packages" / "i18n" / "locales"


@cache
def _load_catalogs() -> None:
    base = bundled_locales_dir()
    for language in i18n.LANGUAGES:
        if language == i18n.SOURCE_LANGUAGE:
            continue
        for domain in _DOMAINS:
            path = base / language / f"{domain}.json"
            try:
                i18n.register_catalog(language, json.loads(path.read_text(encoding="utf-8")))
            except (OSError, ValueError):
                logger.warning("traductions illisibles: %s/%s", language, domain)


def set_language(language: str) -> str:
    _load_catalogs()
    i18n.set_language(language)
    return i18n.get_language()


def answer_instruction() -> str:
    """Consigne ajoutée aux demandes faites à un modèle."""

    return f"Écris tes textes dans cette langue : {i18n.LANGUAGES[i18n.get_language()]}."
