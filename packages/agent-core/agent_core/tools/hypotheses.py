from __future__ import annotations

from typing import Any

from engine import Scenario
from engine.models import MODELS
from engine.scenario import ModelName
from pydantic import Field

from ..errors import ToolError
from ..models import AgentModel
from .base import ToolContext, ToolExecution, ToolSpec


class HypothesesOutput(AgentModel):
    scenario: dict[str, Any]
    assumption_count: int


class HypothesesInput(Scenario):
    model: ModelName
    choice_reason: str | None = Field(
        default=None, alias="modelReason", max_length=300,
        description="Pourquoi ce modèle convient à l'activité, en une phrase. Requis quand le "
                    "projet n'a pas encore de modèle ou en change.",
    )
    choice_alternative: ModelName | None = Field(
        default=None, alias="modelAlternative",
        description="Autre modèle possible, s'il y en a un.",
    )


def _chooses_model(payload: HypothesesInput, context: ToolContext) -> bool:
    current = (context.scenario or {}).get("model")
    return current != payload.model


def review_model(payload: HypothesesInput, context: ToolContext) -> str | None:
    """L'utilisateur voit le modèle et la raison avant la première écriture (ADR 0027)."""

    reason = (payload.choice_reason or "").strip()
    if not context.brief or not payload.assumptions or not reason:
        return None  # l'exécution renvoie l'erreur à corriger
    if not _chooses_model(payload, context):
        return None
    chosen = MODELS[payload.model]
    text = (f"Modèle de calcul proposé : {chosen.title}. {chosen.limitation} "
            f"Raison donnée par l'assistant : {reason}")
    alternative = payload.choice_alternative
    if alternative is not None and alternative != payload.model:
        text += f" Autre choix possible : {MODELS[alternative].title}."
    return text + " Pour un autre modèle, refusez et dites lequel dans la conversation."


def set_hypotheses(payload: HypothesesInput, context: ToolContext) -> ToolExecution:
    if not context.brief:
        raise ToolError(
            "le brief doit être enregistré avant les hypothèses",
            code="brief_required",
        )
    if not payload.assumptions:
        raise ToolError(
            "au moins une hypothèse est requise",
            code="hypotheses_required",
        )
    if _chooses_model(payload, context) and not (payload.choice_reason or "").strip():
        raise ToolError(
            "modelReason est requis : dites en une phrase pourquoi ce modèle convient. Si "
            "aucun ne convient, dites-le à l'utilisateur au lieu d'en approcher un",
            code="model_reason_required",
        )
    scenario = payload.model_dump(
        by_alias=True, mode="json", exclude={"choice_reason", "choice_alternative"})
    if context.save_scenario is not None:
        context.save_scenario(scenario)
    return ToolExecution(
        result={"scenario": scenario, "assumptionCount": len(payload.assumptions)},
        state_path=("hypotheses_set",),
    )


SPEC = ToolSpec(
    name="set_hypotheses",
    description=(
        "Définit les hypothèses du scénario (valeur, distribution, source, confiance, "
        "bornes) et les enregistre. Utilise uniquement des hypothèses explicites."
    ),
    input_model=HypothesesInput,
    output_model=HypothesesOutput,
    handler=set_hypotheses,
    default_permission="allow",
    review=review_model,
)
