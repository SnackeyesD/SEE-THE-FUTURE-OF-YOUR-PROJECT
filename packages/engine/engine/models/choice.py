"""Choix et changement de modèle de calcul (ADR 0027).

Ces données guident un choix ; aucune ne participe au calcul.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from ..events import ScenarioEvent
    from ..scenario import Hypothesis, Scenario
    from .base import SimulationModel


@dataclass(frozen=True)
class FitQuestion:
    id: str
    label: str
    options: tuple[tuple[str, str], ...]


FIT_QUESTIONS: tuple[FitQuestion, ...] = (
    FitQuestion("sells", "Que vendez-vous ?", (
        ("goods", "Des produits achetés puis revendus"),
        ("service", "Du temps, un savoir-faire ou des prestations"),
        ("made", "Des produits que je fabrique ou cuisine"),
        ("other", "Autre chose"),
    )),
    FitQuestion("limit", "Qu'est-ce qui limite vos ventes ?", (
        ("stock", "Le stock disponible"),
        ("capacity", "Les personnes, les machines ou les horaires"),
        ("demand", "Seulement le nombre de clients"),
    )),
    FitQuestion("billing", "Comment vos clients paient-ils ?", (
        ("purchase", "À chaque achat ou prestation"),
        ("subscription", "Par abonnement"),
    )),
)
"""Trois questions au plus, pour choisir sans IA."""


@dataclass(frozen=True)
class CarriedScenario:
    """Ce qu'un scénario garde en changeant de modèle, et ce qu'il faut compléter."""

    assumptions: dict[str, Hypothesis] = field(default_factory=dict)
    events: list[ScenarioEvent] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)


def carry_over(scenario: Scenario, target: SimulationModel,
               source: SimulationModel) -> CarriedScenario:
    """Reprend les hypothèses de même sens : même clé, même libellé, même unité.

    Une hypothèse au sens différent (les charges fixes d'un dépôt comprennent les
    salaires, pas celles d'un service) est à compléter, jamais devinée.
    """

    kept: dict[str, Hypothesis] = {}
    for spec in target.inputs:
        before = source.input(spec.key)
        if (before is not None and spec.key in scenario.assumptions
                and (before.label, before.unit) == (spec.label, spec.unit)):
            kept[spec.key] = scenario.assumptions[spec.key]
    return CarriedScenario(
        assumptions=kept,
        events=[event for event in scenario.events if event.target in target.event_targets],
        missing=[spec.key for spec in target.inputs if spec.required and spec.key not in kept],
    )
