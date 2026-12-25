"""Pays d'un lieu saisi librement (« Bangui, Centrafrique »).

Seuls des mots entiers comptent, et un lieu ambigu reste inconnu : mieux vaut
aucune référence que celle d'un autre pays. « Congo » seul désigne deux pays.
"""

from __future__ import annotations

import re
import unicodedata

_CITIES: dict[str, tuple[str, str | None]] = {
    "brazzaville": ("CG", "Brazzaville"),
    "pointe noire": ("CG", None),
    "bangui": ("CF", "Bangui"),
}

_COUNTRIES: dict[str, str] = {
    "congo brazzaville": "CG",
    "republique du congo": "CG",
    "republic of the congo": "CG",
    "republic of congo": "CG",
    "republica del congo": "CG",
    "republica do congo": "CG",
    "republik kongo": "CG",
    "centrafrique": "CF",
    "republique centrafricaine": "CF",
    "rca": "CF",
    "central african republic": "CF",
    "republica centroafricana": "CF",
    "republica centro africana": "CF",
    "zentralafrikanische republik": "CF",
}

# République démocratique du Congo : son nom contient souvent celui de sa voisine.
_OTHER_CONGO = (
    "democratique",
    "democratic",
    "democratica",
    "demokratische",
    "rdc",
    "drc",
    "dr congo",
    "rd congo",
    "dr kongo",
    "congo kinshasa",
    "kinshasa",
)


def _words(text: str) -> str:
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    return f" {re.sub(r'[^a-z0-9]+', ' ', plain.lower()).strip()} "


def resolve_place(text: str | None) -> tuple[str, str | None] | None:
    """Code pays et région du référentiel, ou `None` si le lieu est inconnu ou ambigu."""
    words = _words(text or "")
    found = {place for name, place in _CITIES.items() if f" {name} " in words}
    countries = {code for name, code in _COUNTRIES.items() if f" {name} " in words}
    if any(f" {name} " in words for name in _OTHER_CONGO):
        return None
    codes = countries | {code for code, _ in found}
    if len(codes) != 1:
        return None
    regions = {region for _, region in found}
    return codes.pop(), regions.pop() if len(regions) == 1 else None


__all__ = ["resolve_place"]
