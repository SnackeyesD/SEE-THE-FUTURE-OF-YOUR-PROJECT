"""Outils de simulation et d'analyse des agents externes (plan V4, phase 04).

Les calculs d'un agent ne passent pas par la file du cockpit : elle n'exécute
qu'un job à la fois et un nouveau calcul y remplace celui du même projet. Ils
tournent sur le worker de la passerelle, avec leur propre jeton d'annulation,
un seul à la fois pour tous les agents. Le cockpit garde ainsi la priorité :
un draft de l'utilisateur n'attend jamais un calcul externe.

Seul un run ``final`` est enregistré, sur le thread propriétaire du store, et
seulement s'il n'a pas été annulé entre-temps.
"""

from __future__ import annotations

import threading
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from typing import Any, TypeVar

from engine import (
    AxisSpec,
    EngineError,
    Lever,
    Objective,
    Scenario,
    SimulationCancelled,
    SimulationConfig,
    goal_seek,
    simulate,
    surface,
)
from pydantic import ValidationError
from see_storage import ProjectStore, StorageError
from see_storage.models import ScenarioRecord, SimulationRun

from . import agent_service, project_service
from .gateway_tools import (
    UNAVAILABLE,
    _final_runs,
    _notice,
    _parse,
    _read,
    _run_item,
    figures,
)
from .gateway_ui import RUN_RESULTS_URI
from .mcp_server import CallCancelled, CallContext, Tool, ToolError
from .protocol_models import (
    GATEWAY_TOOL_SCHEMAS,
    GatewayToolCompareRunsInput,
    GatewayToolGoalSeekInput,
    GatewayToolRunSimulationInput,
    GatewayToolSensitivityInput,
)
from .storage_service import with_store

DEFAULT_SEED = 42
GOAL_SEEK_RUNS = 500
GOAL_SEEK_EVALUATIONS = 40
SURFACE_GRID = 15
SURFACE_RUNS = 200

_compute_lock = threading.Lock()
T = TypeVar("T")


@contextmanager
def _exclusive() -> Iterator[None]:
    if not _compute_lock.acquire(blocking=False):
        raise ToolError(
            "un calcul lancé par un agent est déjà en cours ; réessayez à sa fin"
        )
    try:
        yield
    finally:
        _compute_lock.release()


def _engine(context: CallContext, function: Callable[[], T]) -> T:
    context.check_cancelled()
    try:
        value = function()
    except SimulationCancelled as error:
        raise CallCancelled() from error
    except EngineError as error:
        # Message métier du moteur (borne, hypothèse manquante) : l'agent peut se corriger.
        raise ToolError(f"calcul refusé par le moteur : {error}") from error
    context.check_cancelled()
    return value


def _branch(store: ProjectStore, project_id: str, scenario_id: str | None) -> ScenarioRecord:
    store.projects.require(project_id)
    if scenario_id is not None:
        record = store.scenarios.get(scenario_id)
        if record is None or record.project_id != project_id:
            raise ToolError(f"branche introuvable : {scenario_id}")
        if record.archived_at is not None:
            raise ToolError("cette branche est archivée")
        return record
    record = store.scenarios.default(project_id)
    if record is None:
        raise ToolError("ce projet n'a pas encore de scénario : hypothèses non disponibles")
    return record


def _scenario(record: ScenarioRecord) -> Scenario:
    try:
        return Scenario.model_validate(record.scenario)
    except ValidationError as error:
        raise ToolError("scénario illisible : corrigez-le dans l'application") from error


def _branch_seed(store: ProjectStore, record: ScenarioRecord) -> int:
    """Graine de la branche : son dernier run final, sinon sa dernière version."""

    for run in _final_runs(store, record.project_id):
        if run.scenario_id == record.id and run.seed is not None:
            return run.seed
    for version in store.versions.list(record.project_id):
        if version.scenario_id == record.id and version.seed is not None:
            return version.seed
    return DEFAULT_SEED


def _prepare(project_id: str, scenario_id: str | None) -> tuple[ScenarioRecord, Scenario, int]:
    def read(store: ProjectStore) -> tuple[ScenarioRecord, Scenario, int]:
        record = _branch(store, project_id, scenario_id)
        return record, _scenario(record), _branch_seed(store, record)

    return _read(read)


def _progress(context: CallContext, label: str) -> Callable[[float], None]:
    def report(fraction: float) -> None:
        context.progress(round(min(1.0, max(0.0, fraction)) * 100, 1), 100, label)

    return report


def run_simulation(arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolRunSimulationInput, arguments)
    quality = params.quality or "final"
    if quality == "final" and params.seed is not None:
        raise ToolError("la graine d'un run final est celle de la branche ; retirez seed")
    if quality == "final" and agent_service.turn_running(params.projectId):
        raise ToolError(
            "l'assistant de l'application travaille sur ce projet ; réessayez à la fin de son tour"
        )
    record, scenario, branch_seed = _prepare(params.projectId, params.scenarioId)
    seed = params.seed if params.seed is not None else branch_seed
    config = SimulationConfig(seed=seed, include_monthly_histograms=quality == "final")

    with _exclusive():
        result = _engine(context, lambda: simulate(
            scenario,
            config,
            quality=quality,
            on_progress=_progress(context, f"simulation {quality}"),
            cancel=context.cancel,
        ))
        context.progress(100, 100, "terminé", force=True)
        if quality == "draft":
            return {
                "run": {"runId": None, "scenarioId": record.id, "seed": result.seed,
                        "engineVersion": result.engine_version, "runs": result.runs,
                        "quality": "draft", "persisted": False},
                **figures(result.metrics.model_dump(by_alias=True, mode="json"), result,
                          result.currency),
                "notice": (
                    f"Aperçu draft du moteur {result.engine_version} ({result.runs} tirages, "
                    f"graine {result.seed}), non enregistré : lancez un run final pour un "
                    "chiffre de référence."
                ),
            }

        context.check_cancelled()

        def persist(store: ProjectStore) -> SimulationRun:
            payload = project_service.persist_result(
                store, params.projectId, scenario, result, scenario_id=record.id
            )
            run = store.runs.get(payload["run"]["id"])
            if run is None:  # pragma: no cover - défense
                raise ToolError("run enregistré introuvable")
            return run

        try:
            run = with_store(persist)
        except StorageError as error:
            raise ToolError(str(error)) from error
    context.project_changed(params.projectId, "run", scenario_id=record.id, run_id=run.id)
    return {
        "run": {**_run_item(run), "quality": "final", "persisted": True},
        **figures(dict(run.summary or {}), result, result.currency),
        "notice": _notice(run),
    }


def compare_runs(arguments: dict[str, Any], _context: CallContext | None = None) -> dict[str, Any]:
    params = _parse(GatewayToolCompareRunsInput, arguments)
    if params.runIdA == params.runIdB:
        raise ToolError("choisissez deux runs différents")

    def read(store: ProjectStore) -> dict[str, Any]:
        finals = {run.id: run for run in _final_runs(store, params.projectId)}
        runs: list[SimulationRun] = []
        for run_id in (params.runIdA, params.runIdB):
            if run_id not in finals:
                raise ToolError(f"run final introuvable : {run_id}")
            runs.append(finals[run_id])
        first, second = runs
        same_seed = first.seed == second.seed
        same_engine = first.engine_version == second.engine_version
        warnings = []
        if not same_seed:
            warnings.append("graines différentes : l'écart mêle hasard et hypothèses")
        if not same_engine:
            warnings.append("versions de moteur différentes : comparaison non fiable")
        models = [str((run.result or {}).get("model") or "") for run in runs]
        same_model = models[0] == models[1]
        if not same_model:
            warnings.append(
                "modèles de calcul différents : les chiffres ne reposent pas sur le même calcul"
            )
        a = dict(first.summary or {})
        b = dict(second.summary or {})

        def delta(key: str) -> dict[str, Any]:
            left, right = a.get(key), b.get(key)
            if left is None or right is None:
                return {"a": left, "b": right, "delta": None, "status": UNAVAILABLE}
            return {"a": left, "b": right, "delta": right - left, "status": "disponible"}

        return {
            "runs": [_run_item(first), _run_item(second)],
            "sameSeed": same_seed,
            "sameEngineVersion": same_engine,
            "sameModel": same_model,
            "warnings": warnings,
            "comparable": same_seed and same_engine and same_model,
            "profit": {key: delta(key) for key in ("p10", "p50", "p90")},
            "minCashP50": delta("minCashP50"),
            "lossProbability": delta("lossProbability"),
            "breakEvenProbability": delta("breakEvenProbability"),
            "notice": "Écarts calculés entre deux runs finaux du moteur (b − a). "
            + (" ; ".join(warnings) if warnings else "Même graine et même moteur."),
        }

    return _read(read)


def goal_seek_tool(arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolGoalSeekInput, arguments)
    try:
        lever = Lever.model_validate(params.lever)
        objective = Objective(metric=params.metric, comparator=params.comparator,
                              target=params.target)
    except ValidationError as error:
        raise ToolError("levier ou objectif invalide : minimum < maximum attendu") from error
    record, scenario, seed = _prepare(params.projectId, params.scenarioId)
    if lever.key not in scenario.assumptions:
        raise ToolError(f"hypothèse inconnue pour ce scénario : {lever.key}")
    budget = params.maxEvaluations or GOAL_SEEK_EVALUATIONS

    with _exclusive():
        result = _engine(context, lambda: goal_seek(
            scenario,
            objective,
            [lever],
            seed=seed,
            max_evaluations=budget,
            runs=GOAL_SEEK_RUNS,
            cancel=context.cancel,
            on_progress=lambda done, total: context.progress(done, total, "recherche d'objectif"),
            confirm_quality="final",
        ))
    return {
        "scenarioId": record.id,
        "seed": seed,
        "status": "atteint" if result.feasible else "non atteint",
        "lever": lever.key,
        "best": result.best,
        "achieved": result.achieved,
        "target": result.target,
        "gap": result.gap,
        "evaluations": result.evaluations,
        "budgetExhausted": result.budget_exhausted,
        "metric": result.metric,
        "comparator": result.comparator,
        "message": result.message,
        "notice": (
            f"Recherche du moteur sur {result.evaluations} évaluations, graine {seed} ; "
            + ("objectif atteint." if result.feasible
               else "objectif non atteint : « best » est le meilleur compromis trouvé.")
        ),
    }


def sensitivity(arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolSensitivityInput, arguments)
    try:
        axis_x = AxisSpec.model_validate(params.axisX)
        axis_y = AxisSpec.model_validate(params.axisY)
    except ValidationError as error:
        raise ToolError("axe invalide : minimum < maximum attendu") from error
    if axis_x.key == axis_y.key:
        raise ToolError("choisissez deux hypothèses différentes")
    record, scenario, seed = _prepare(params.projectId, params.scenarioId)
    for key in (axis_x.key, axis_y.key):
        if key not in scenario.assumptions:
            raise ToolError(f"hypothèse inconnue pour ce scénario : {key}")
    size = params.grid or SURFACE_GRID
    runs = params.runs or SURFACE_RUNS

    with _exclusive():
        result = _engine(context, lambda: surface(
            scenario,
            axis_x=axis_x,
            axis_y=axis_y,
            metric=params.metric,
            grid=(size, size),
            runs=runs,
            seed=seed,
            on_progress=_progress(context, "sensibilité"),
            cancel=context.cancel,
        ))
    return {
        "scenarioId": record.id,
        "metric": result.metric,
        "seed": result.seed,
        "runsPerPoint": result.runs,
        "axisX": {"key": axis_x.key, "values": result.x_values},
        "axisY": {"key": axis_y.key, "values": result.y_values},
        "p50": result.z_p50,
        "current": list(result.current),
        "notice": (
            f"Grille {size}×{size} du moteur, {result.runs} tirages par point, graine "
            f"{result.seed} ; p50[ligne][colonne], ligne = {axis_y.key}, colonne = {axis_x.key}."
        ),
    }


def _schema(name: str) -> dict[str, Any]:
    schema = dict(GATEWAY_TOOL_SCHEMAS[name])
    schema.pop("description", None)
    return schema


COMPUTE_TOOLS: tuple[Tool, ...] = (
    Tool(
        name="run_simulation",
        title="Lancer une simulation",
        description="Simule une branche : final (5 000 tirages, enregistré, graine de la "
        "branche) ou draft (aperçu non enregistré). Progression et annulation.",
        input_schema=_schema("GatewayToolRunSimulationInput"),
        handler=run_simulation,
        read_only=False,
        idempotent=False,
        ui_resource=RUN_RESULTS_URI,
    ),
    Tool(
        name="compare_runs",
        title="Comparer deux runs",
        description="Écarts entre deux runs finaux ; avertit si la graine ou le moteur "
        "diffèrent.",
        input_schema=_schema("GatewayToolCompareRunsInput"),
        handler=compare_runs,
    ),
    Tool(
        name="goal_seek",
        title="Chercher un objectif",
        description="Valeur d'une hypothèse qui atteint un objectif (ex. profit P50 ≥ 0), "
        "avec un budget d'évaluations ; sinon le meilleur compromis.",
        input_schema=_schema("GatewayToolGoalSeekInput"),
        handler=goal_seek_tool,
    ),
    Tool(
        name="sensitivity",
        title="Analyse de sensibilité",
        description="Grille d'une métrique selon deux hypothèses (15×15, 200 tirages par "
        "point par défaut). Rien n'est enregistré.",
        input_schema=_schema("GatewayToolSensitivityInput"),
        handler=sensitivity,
    ),
)


__all__ = ["COMPUTE_TOOLS"]
