"""Mise en forme pure, sans calcul métier.

Les fonctions ci-dessous ne produisent aucun agrégat : elles arrondissent et
séparent les chiffres déjà calculés par le moteur. Une valeur absente reste
explicitement « non disponible », jamais zéro (règle produit V3).
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import date, datetime
from typing import TypeVar

from engine.i18n import format_date as write_date
from engine.i18n import format_number, format_percent, t

T = TypeVar("T")


def format_money(value: float, currency: str, decimals: int = 0) -> str:
    return f"{format_number(value, decimals)} {currency}"


def format_ratio(value: float, decimals: int = 1) -> str:
    return format_percent(value, decimals)


def format_signed(value: float, currency: str) -> str:
    sign = "+" if value > 0 else ""
    return f"{sign}{format_money(value, currency)}"


def format_date(value: str | None) -> str:
    if not value:
        return t("non disponible")
    try:
        if "T" in value:
            return write_date(datetime.fromisoformat(value).date())
        return write_date(date.fromisoformat(value))
    except ValueError:
        return value


def format_optional(value: T | None, render: Callable[[T], str]) -> str:
    if value is None:
        return t("non disponible")
    return render(value)
