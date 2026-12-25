"""Avis d'acteurs simulés joués par un agent externe (ADR 0025).

Un avis n'est ni une étude ni une hypothèse : il est étiqueté « simulé » partout et
ne modifie aucun scénario. Tout nombre écrit doit venir du run final cité ou de ses
hypothèses ; sinon la proposition est refusée avant d'être montrée à l'utilisateur.
"""

from __future__ import annotations

from typing import Any

from engine import allowed_numbers, extract_numbers, number_is_allowed
from engine.i18n import t
from pydantic import ValidationError
from see_storage import ProjectStore, SimulationRun, StorageError

from .gateway_proposals import _clean, _declined, _proposal, broker
from .gateway_tools import (
    _final_runs,
    _load_result,
    _parse,
    _read,
    _require_run,
    _scenario_at_run,
    figures,
)
from .mcp_server import CallContext, Tool, ToolError
from .protocol_models import GatewayToolProposeOpinionsInput, OpinionContent
from .storage_service import with_store

# Assez pour arrondir comme à l'écran (9,36 % → 9,4 %), pas pour changer le chiffre.
_ROUNDING = 0.005


def _opinions(arguments: dict[str, Any]) -> list[OpinionContent]:
    opinions: list[OpinionContent] = []
    for item in arguments["opinions"]:
        cleaned = {key: _clean(value) for key, value in item.items()}
        try:
            opinion = OpinionContent.model_validate(
                {"questions": [], "toTest": [], **cleaned})
        except ValidationError as error:
            fields = sorted({".".join(str(part) for part in entry["loc"])
                             for entry in error.errors(include_url=False)})
            raise ToolError(f"avis invalide : {', '.join(fields)}",
                            outcome="arguments invalides") from error
        if not opinion.summary or not opinion.objections:
            raise ToolError("avis invalide : un résumé et au moins une objection sont requis",
                            outcome="arguments invalides")
        opinions.append(opinion)
    if len({opinion.actor for opinion in opinions}) != len(opinions):
        raise ToolError("avis invalide : un seul avis par acteur dans un appel",
                        outcome="arguments invalides")
    return opinions


def _known_numbers(store: ProjectStore, run: SimulationRun, currency: str) -> set[float]:
    """Nombres du run et de ses hypothèses ; le signe est toléré (« perdre 250 000 »)."""

    shown = figures(dict(run.summary or {}), _load_result(store, run), currency)
    values: list[Any] = [shown, run.seed, run.runs]
    try:
        values.append(_scenario_at_run(store, run).model_dump(mode="json"))
    except ToolError:
        pass  # hypothèses modifiées depuis : seuls les résultats du run restent citables.
    known = allowed_numbers({"value": values})
    return known | {-value for value in known}


def _unknown_numbers(opinions: list[OpinionContent], known: set[float]) -> list[str]:
    unknown: list[str] = []
    for opinion in opinions:
        for text in (opinion.summary, *opinion.objections, *opinion.questions, *opinion.toTest):
            for value, is_percent in extract_numbers(text):
                if not number_is_allowed(value, is_percent=is_percent, allowed=known,
                                         tolerance=_ROUNDING):
                    unknown.append(f"{value:g}{' %' if is_percent else ''}")
    return list(dict.fromkeys(unknown))


def propose_opinions(arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolProposeOpinionsInput, arguments)
    opinions = _opinions(arguments)
    project_id = params.projectId

    def prepare(store: ProjectStore) -> tuple[str, SimulationRun | None, set[float]]:
        project = store.projects.require(project_id)
        if params.runId is None and not _final_runs(store, project_id):
            return project.name, None, set()
        run = _require_run(store, project_id, params.runId)
        return project.name, run, _known_numbers(store, run, project.currency)

    project_name, run, known = _read(prepare)
    unknown = _unknown_numbers(opinions, known)
    if unknown:
        source = ("du run final ni de ses hypothèses" if run is not None
                  else "d'un run final (aucun pour ce projet)")
        raise ToolError(f"avis refusé : ces nombres ne viennent pas {source} : "
                        f"{', '.join(unknown[:10])}. Citez ceux du run, "
                        "arrondis à 0,5 % près, ou retirez-les.",
                        outcome="chiffre inconnu")
    contents = [opinion.model_dump(mode="json") for opinion in opinions]
    decision = broker.request(context, "propose_opinions", {
        "kind": "opinions",
        "title": t("Avis simulés pour « {project} »", project=project_name),
        "projectId": project_id,
        "projectName": project_name,
        "opinions": contents,
        **({"runId": run.id} if run is not None else {}),
    })
    if decision != "accept":
        raise _declined(decision)

    def apply(store: ProjectStore) -> int:
        if run is not None:
            _require_run(store, project_id, run.id)
        return len(store.opinions.add_many(
            project_id, [(item["actor"], item) for item in contents],
            author=context.client or "agent",
            run_id=run.id if run is not None else None,
            seed=run.seed if run is not None else None,
            engine_version=run.engine_version if run is not None else None,
        ))

    try:
        saved = with_store(apply)
    except StorageError as error:
        raise ToolError(str(error)) from error
    context.project_changed(project_id, "opinions")
    return {
        "status": "accepté",
        "projectId": project_id,
        "savedOpinions": saved,
        "runId": run.id if run is not None else None,
        "notice": "Avis simulés enregistrés ; aucune hypothèse n'a changé. Pour en tester un, "
                  "utilisez propose_hypotheses ou propose_events.",
    }


OPINION_TOOLS: tuple[Tool, ...] = (
    _proposal(
        "propose_opinions", "Propose simulated opinions",
        "Save the opinions of a simulated customer, banker or competitor, approved in the "
        "app. Read get_role_guide for the actor first. Each needs an objection; any number "
        "must come from the final run or its assumptions. Never changes an assumption.",
        "GatewayToolProposeOpinionsInput", propose_opinions,
    ),
)
