from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import TYPE_CHECKING, Protocol

import numpy as np

from ..errors import EngineError
from ..events import EventModifiers
from ..scenario import BreakEven, Hypothesis, Scenario

if TYPE_CHECKING:
    from .financing import Financing

DEFAULT_SEASONALITY = np.ones(12, dtype=np.float64)

INPUT_GROUPS: dict[str, str] = {
    "prix": "Prix",
    "couts": "Coûts",
    "demande": "Demande",
    "capacite": "Capacité",
    "stock": "Stock",
    "finance": "Finance",
}
"""Groupes d'hypothèses, dans l'ordre d'affichage."""

STOCK_METRICS: tuple[str, ...] = (
    "units_lost",
    "stockout_months",
    "end_stock",
    "inventory_value",
)

CAPACITY_METRICS: tuple[str, ...] = ("unmet_demand", "occupancy", "capacity")

SUBSCRIPTION_METRICS: tuple[str, ...] = ("clients", "recurring_revenue", "acquisition_costs")

FINANCING_METRICS: tuple[str, ...] = ("loan_balance", "receivables", "payables")
"""Produites par tous les modèles, seulement si l'option correspondante est saisie."""

OPTIONAL_METRICS: tuple[str, ...] = (
    STOCK_METRICS + CAPACITY_METRICS + SUBSCRIPTION_METRICS + FINANCING_METRICS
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
    option: bool = False
    """Option commune : neutre par défaut, absente des résultats si elle n'est pas saisie."""
    warn_above: float | None = None
    """Valeur permise mais douteuse au-delà : ``warning`` est alors montré."""
    warning: str | None = None
    needs: tuple[str, ...] = ()
    """Options à saisir avec celle-ci : leur valeur neutre serait trompeuse."""
    refines: str | None = None
    """Option principale sans laquelle celle-ci n'a pas de sens."""


COMMON_OPTIONS: tuple[InputSpec, ...] = (
    InputSpec(
        "investment",
        "Investissement de départ",
        "currency",
        minimum=0.0,
        default=0.0,
        required=False,
        group="finance",
        option=True,
    ),
    InputSpec(
        "investment_life_months",
        "Durée d'amortissement de l'investissement",
        "mois",
        minimum=1.0,
        maximum=600.0,
        default=60.0,
        required=False,
        group="finance",
        option=True,
    ),
    InputSpec(
        "ramp_start_share",
        "Part de la demande atteinte le premier mois",
        "fraction",
        minimum=0.0,
        maximum=1.0,
        default=1.0,
        required=False,
        group="demande",
        option=True,
    ),
    InputSpec(
        "ramp_months",
        "Mois où la demande atteint 100 %",
        "mois",
        minimum=1.0,
        maximum=120.0,
        default=6.0,
        required=False,
        group="demande",
        option=True,
    ),
    InputSpec(
        "loan_amount",
        "Montant emprunté",
        "currency",
        minimum=0.0,
        default=0.0,
        required=False,
        group="finance",
        option=True,
        needs=("loan_annual_rate", "loan_months"),
    ),
    InputSpec(
        "loan_annual_rate",
        "Taux d'intérêt annuel de l'emprunt",
        "fraction",
        minimum=0.0,
        maximum=1.0,
        default=0.0,
        required=False,
        group="finance",
        option=True,
        refines="loan_amount",
    ),
    InputSpec(
        "loan_months",
        "Durée de remboursement de l'emprunt",
        "mois",
        minimum=1.0,
        maximum=600.0,
        default=36.0,
        required=False,
        group="finance",
        option=True,
        refines="loan_amount",
    ),
    InputSpec(
        "late_payment_share",
        "Part des ventes payées en retard",
        "fraction",
        minimum=0.0,
        maximum=1.0,
        default=0.0,
        required=False,
        group="finance",
        option=True,
        needs=("late_payment_delay_months",),
    ),
    InputSpec(
        "late_payment_delay_months",
        "Retard de paiement des clients",
        "mois",
        minimum=0.0,
        maximum=24.0,
        default=1.0,
        required=False,
        group="finance",
        option=True,
        refines="late_payment_share",
    ),
    InputSpec(
        "unpaid_share",
        "Part des ventes jamais payées",
        "fraction",
        minimum=0.0,
        maximum=1.0,
        default=0.0,
        required=False,
        group="finance",
        option=True,
    ),
    InputSpec(
        "supplier_delay_months",
        "Délai de paiement accordé par les fournisseurs",
        "mois",
        minimum=0.0,
        maximum=24.0,
        default=0.0,
        required=False,
        group="finance",
        option=True,
    ),
)
"""Investissement, démarrage, emprunt et délais, partagés par tous les modèles (ADR 0026)."""


def event_matrix(
    base: np.ndarray, target: str, modifiers: EventModifiers | None
) -> np.ndarray | None:
    """Prépare ``base × facteur + décalage`` pour toute la durée, un mois par ligne.

    ``None`` signifie « aucun modificateur » : le tableau d'origine reste alors
    utilisé tel quel, ce qui garde le chemin sans événement identique au bit près.
    """

    factor = modifiers.factors.get(target) if modifiers is not None else None
    offset = modifiers.offsets.get(target) if modifiers is not None else None
    if factor is None and offset is None:
        return None
    matrix = base[:, None] if factor is None else base[:, None] * factor
    if offset is not None:
        matrix = matrix + offset
    # Transposée pour que ``matrix[month]`` soit un vecteur contigu : les
    # opérations mensuelles d'un modèle restent séquentielles.
    return matrix.T


def ramped_demand(
    inputs: Mapping[str, np.ndarray],
    demand_mean: np.ndarray,
    demand_matrix: np.ndarray | None,
    horizon: int,
) -> np.ndarray | None:
    """Demande de base après démarrage progressif, un mois par ligne.

    La demande part de ``ramp_start_share`` au mois 1 et atteint 100 % au mois
    ``ramp_months``, en ligne droite. Sans démarrage, l'entrée est rendue telle quelle.
    """

    start = inputs.get("ramp_start_share")
    if start is None or bool(np.all(start >= 1.0)):
        return demand_matrix
    span = np.maximum(inputs["ramp_months"] - 1.0, 0.0)
    elapsed = np.arange(horizon, dtype=np.float64)[:, None]
    progress = np.where(
        span > 0.0, np.minimum(elapsed / np.where(span > 0.0, span, 1.0), 1.0), 1.0
    )
    share = start + (1.0 - start) * progress
    return (demand_mean if demand_matrix is None else demand_matrix) * share


def depreciation(inputs: Mapping[str, np.ndarray], horizon: int) -> np.ndarray | None:
    """Amortissement mensuel en ligne droite, un mois par ligne ; ``None`` sans investissement.

    Le dernier mois peut être partiel : la somme ne dépasse jamais l'investissement.
    """

    investment = inputs.get("investment")
    if investment is None or not bool(np.any(investment)):
        return None
    life = inputs["investment_life_months"]
    elapsed = np.arange(horizon, dtype=np.float64)[:, None]
    return investment / life * np.clip(life - elapsed, 0.0, 1.0)


def monthly_depreciation(samples: Mapping[str, np.ndarray]) -> float:
    """Amortissement mensuel moyen pendant la durée de vie, pour le point mort."""

    investment = samples.get("investment")
    if investment is None:
        return 0.0
    return float((investment / samples["investment_life_months"]).mean())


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
    unmet_demand: np.ndarray | None = None
    occupancy: np.ndarray | None = None
    capacity: np.ndarray | None = None
    clients_monthly: np.ndarray | None = None
    acquisition_costs: np.ndarray | None = None
    financing: Financing | None = None


class SimulationModel(Protocol):
    name: str
    title: str
    summary: str
    inputs: tuple[InputSpec, ...]
    event_targets: tuple[str, ...]
    metrics: tuple[str, ...]
    sold_label: str
    limitation: str
    fits: Mapping[str, tuple[str, ...]]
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
    sold_label: str = "unités"
    """Nom de ce qui est vendu, au pluriel."""
    limitation: str = ""
    """Limite principale, en une phrase, montrée avant de choisir le modèle."""
    fits: Mapping[str, tuple[str, ...]] = {}
    """Réponses du questionnaire (`FIT_QUESTIONS`) auxquelles le modèle convient."""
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
        if "ramp_months" in scenario.assumptions and "ramp_start_share" not in scenario.assumptions:
            raise EngineError(
                "démarrage progressif incomplet: précisez aussi ramp_start_share, la part de "
                "la demande atteinte le premier mois"
            )
        for spec in self.inputs:
            related = (*spec.needs, *((spec.refines,) if spec.refines else ()))
            absent = [key for key in related if key not in scenario.assumptions]
            if spec.key in scenario.assumptions and absent:
                raise EngineError(
                    f"hypothèses incomplètes: {spec.key} demande aussi " + ", ".join(absent)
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
