from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Protocol

import numpy as np

from ..errors import EngineError
from ..events import EventModifiers
from ..scenario import BreakEven, Hypothesis, Scenario

DEFAULT_SEASONALITY = np.ones(12, dtype=np.float64)

INPUT_GROUPS: dict[str, str] = {
    "prix": "Prix",
    "couts": "Coûts",
    "demande": "Demande",
    "stock": "Stock",
    "finance": "Finance",
}
"""Groupes d'hypothèses, dans l'ordre d'affichage."""

OPTIONAL_METRICS: tuple[str, ...] = (
    "units_lost",
    "stockout_months",
    "end_stock",
    "inventory_value",
)
"""Métriques qu'un modèle peut ne pas produire : elles valent alors ``None``."""

_MONEY_UNITS = {
    "currency": "{currency}",
    "currency/unit": "{currency}/unité",
    "currency/month": "{currency}/mois",
}


def is_money(unit: str) -> bool:
    return unit in _MONEY_UNITS


def unit_label(unit: str, currency: str) -> str:
    """Unité lisible : la devise vient du projet, jamais du modèle."""

    template = _MONEY_UNITS.get(unit)
    return unit if template is None else template.format(currency=currency)


@dataclass(frozen=True)
class InputSpec:
    key: str
    label: str
    unit: str
    minimum: float
    maximum: float | None = None
    default: float | None = None
    required: bool = True
    group: str = "finance"


@dataclass
class BatchResult:
    """Sorties d'un lot. Une série de stock absente reste ``None``, jamais 0."""

    profit: np.ndarray
    revenue_monthly: np.ndarray
    profit_monthly: np.ndarray
    demand_monthly: np.ndarray
    sold_monthly: np.ndarray
    tax_monthly: np.ndarray
    costs_monthly: np.ndarray
    cash_monthly: np.ndarray
    cash_end: np.ndarray
    units_sold: np.ndarray
    stock_end_monthly: np.ndarray | None = None
    stockout_monthly: np.ndarray | None = None
    lost_monthly: np.ndarray | None = None
    inventory_value_end: np.ndarray | None = None
    units_lost: np.ndarray | None = None


class SimulationModel(Protocol):
    name: str
    title: str
    summary: str
    inputs: tuple[InputSpec, ...]
    event_targets: tuple[str, ...]
    metrics: tuple[str, ...]
    benchmark_sector: str | None
    benchmark_subsector: str | None

    def input(self, key: str) -> InputSpec | None: ...

    def resolve(self, scenario: Scenario) -> dict[str, Hypothesis]: ...

    def bounds(self, key: str) -> tuple[float, float | None]: ...

    def break_even(self, samples: Mapping[str, np.ndarray]) -> BreakEven: ...

    def simulate_batch(
        self,
        inputs: dict[str, np.ndarray],
        noise: np.ndarray,
        seasonality: np.ndarray,
        modifiers: EventModifiers | None = None,
    ) -> BatchResult: ...


class DeclaredModel:
    """Validation commune d'un scénario contre la déclaration d'un modèle."""

    name: str
    title: str
    summary: str
    inputs: tuple[InputSpec, ...]
    event_targets: tuple[str, ...] = ()
    metrics: tuple[str, ...] = ()
    benchmark_sector: str | None = None
    benchmark_subsector: str | None = None

    def input(self, key: str) -> InputSpec | None:
        return next((spec for spec in self.inputs if spec.key == key), None)

    def resolve(self, scenario: Scenario) -> dict[str, Hypothesis]:
        unknown = sorted(set(scenario.assumptions) - {spec.key for spec in self.inputs})
        if unknown:
            raise EngineError(
                f"hypothèses inconnues pour le modèle {self.name}: " + ", ".join(unknown)
            )
        for event in scenario.events:
            if event.target not in self.event_targets:
                allowed = ", ".join(self.event_targets) or "aucune"
                raise EngineError(
                    f"événement {event.id!r}: le modèle {self.name} n'a pas de cible "
                    f"{event.target!r}; cibles possibles: {allowed}"
                )

        resolved: dict[str, Hypothesis] = {}
        for spec in self.inputs:
            hypothesis = scenario.assumptions.get(spec.key)
            if hypothesis is None:
                if spec.required:
                    raise EngineError(f"hypothèse requise manquante: {spec.key}")
                assert spec.default is not None
                hypothesis = Hypothesis(value=spec.default)

            self._check_value(spec, hypothesis)
            resolved[spec.key] = hypothesis

        return resolved

    @staticmethod
    def _check_value(spec: InputSpec, hypothesis: Hypothesis) -> None:
        value = hypothesis.value
        if value < spec.minimum:
            raise EngineError(f"{spec.key}: la valeur {value} est inférieure à {spec.minimum}")
        if spec.maximum is not None and value > spec.maximum:
            raise EngineError(f"{spec.key}: la valeur {value} est supérieure à {spec.maximum}")
        if hypothesis.min is not None and value < hypothesis.min:
            raise EngineError(f"{spec.key}: la valeur {value} est inférieure à min")
        if hypothesis.max is not None and value > hypothesis.max:
            raise EngineError(f"{spec.key}: la valeur {value} est supérieure à max")

    def bounds(self, key: str) -> tuple[float, float | None]:
        spec = self.input(key)
        if spec is None:
            raise KeyError(key)
        return spec.minimum, spec.maximum
