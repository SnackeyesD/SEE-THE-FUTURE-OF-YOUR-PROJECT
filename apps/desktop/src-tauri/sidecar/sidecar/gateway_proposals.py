"""Propositions des agents externes, validées dans l'application (plan V4, phase 05).

Un agent ne modifie jamais un projet directement. Chaque outil valide sa
proposition avec les validateurs du moteur, puis la soumet à l'utilisateur :
le résumé et le diff affichés sont calculés par l'application à partir des
scénarios avant/après, jamais rédigés par l'agent. Sans réponse en deux
minutes, la proposition est refusée.

Acceptée, une modification de scénario crée une branche ``agent/<client>/…``
depuis la branche source, en une seule transaction ; la branche active ne
change pas (``ScenarioRepository.default`` ignore ces branches). Refusée, rien
n'est écrit dans le projet : seul le journal de la passerelle garde l'appel.
"""

from __future__ import annotations

import copy
import math
import re
import threading
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from agent_core.guardrails import scrub_secrets
from agent_core.models import BriefDraft
from engine import EngineError, Scenario, get_model
from engine.i18n import t
from engine.models import MODELS, carry_over
from pydantic import ValidationError
from see_storage import AGENT_BRANCH_PREFIX, Brief, ProjectStore, StorageError

from . import agent_service, project_service, template_service
from .gateway_compute import _branch, _scenario
from .gateway_journey import JOURNEY_TOOLS, ONE_SHOT_CLIENTS, JourneyBook, journeys
from .gateway_tools import _parse, _read, _require_run
from .mcp_server import AppNotifier, CallCancelled, CallContext, Tool, ToolError, clean_output
from .protocol_models import (
    GATEWAY_TOOL_SCHEMAS,
    GatewayToolCreateProjectFromTemplateInput,
    GatewayToolCreateProjectInput,
    GatewayToolExportReportInput,
    GatewayToolProposeBriefInput,
    GatewayToolProposeEventsInput,
    GatewayToolProposeHypothesesInput,
)
from .storage_service import with_store

APPROVAL_TIMEOUT = 120.0
_POLL = 0.2
_CLIENT_SLUG = re.compile(r"[^a-z0-9-]+")
# Paramètres de loi proportionnels à la valeur centrale (la loi lognormale est à part).
_SCALED_PARAMETERS = ("mean", "std", "low", "mode", "high")
AGENT_ESTIMATE = "estimation de l'agent"
_ESTIMATE_CONFIDENCE = 0.3
DEFAULT_HORIZON_MONTHS = 12


@dataclass
class _Pending:
    request: dict[str, Any]
    client: str
    tool: str
    event: threading.Event = field(default_factory=threading.Event)
    decision: str | None = None
    remember: bool = False
    journey: bool = False
    model: str | None = None


class ModelChosen(Exception):
    """L'utilisateur garde le projet mais préfère un autre modèle : rien n'est écrit."""

    def __init__(self, model: str) -> None:
        super().__init__(model)
        self.model = model


class ApprovalBroker:
    """Demandes de validation en attente d'une réponse de l'application."""

    def __init__(self, *, timeout: float = APPROVAL_TIMEOUT,
                 clock: Callable[[], float] = time.monotonic,
                 remember: Callable[[str, str], None] | None = None,
                 journeys: JourneyBook | None = None) -> None:
        self.timeout = timeout
        self.clock = clock
        self._remember = remember
        self.journeys = journeys if journeys is not None else JourneyBook()
        self._pending: dict[str, _Pending] = {}
        self._lock = threading.Lock()

    def request(self, context: CallContext, tool: str, request: dict[str, Any]) -> str:
        """Bloque jusqu'à la réponse : ``accept``, ``refuse``, ``failed`` ou ``timeout``.

        Lève ``ModelChosen`` si l'utilisateur choisit un autre modèle de calcul.
        """

        # Le choix d'un modèle revient à l'utilisateur : ni « toujours autoriser » ni un
        # accord de parcours ne le remplacent (ADR 0027).
        model_choice = request.get("modelChoice")
        if not context.approval_required and model_choice is None:
            return "accept"
        context.decision = "ask"
        notify = context.notify_app
        project_id = str(request.get("projectId") or "")
        # Un brief que l'utilisateur a validé ne repasse jamais en brouillon sans lui.
        if model_choice is None and not request.get("briefWasValidated") and self.journeys.consume(
                connection_id=context.connection_id, client=context.client,
                project_id=project_id, tool=tool):
            context.decision = "journey"
            self._announce(notify)
            return "accept"
        if notify is None:
            raise ToolError("validation impossible : l'application n'est pas joignable")
        approval_id = uuid.uuid4().hex
        payload = {
            "approvalId": approval_id,
            "client": context.client or "agent",
            "tool": tool,
            "expiresInMs": int(self.timeout * 1000),
            **request,
        }
        can_journey = (tool in JOURNEY_TOOLS and bool(project_id and context.connection_id)
                       and context.client not in ONE_SHOT_CLIENTS)
        if can_journey:
            payload["journeyAvailable"] = True
        pending = _Pending(request=payload, client=context.client, tool=tool)
        with self._lock:
            self._pending[approval_id] = pending
        reason = "timeout"
        try:
            notify("gateway.approval.request", payload)
            deadline = self.clock() + self.timeout
            while not pending.event.wait(_POLL):
                if context.cancel.is_cancelled():
                    reason = "cancelled"
                    raise CallCancelled()
                if self.clock() >= deadline:
                    return "timeout"
            decision = pending.decision or "refuse"
            if (decision == "refuse" and model_choice is not None and pending.model is not None
                    and pending.model != model_choice["model"]):
                reason = "refused"
                raise ModelChosen(pending.model)
            reason = {"accept": "accepted", "refuse": "refused"}.get(decision, "failed")
            if decision == "accept" and pending.remember and self._remember is not None:
                self._remember(context.client, tool)
            if (decision == "accept" and pending.journey and can_journey
                    and not context.cancel.is_cancelled()):
                self.journeys.grant(
                    connection_id=context.connection_id, client=context.client,
                    project_id=project_id, project_name=str(request.get("projectName") or ""))
                self._announce(notify)
            return decision
        finally:
            with self._lock:
                self._pending.pop(approval_id, None)
            _safe_notify(notify, "gateway.approval.closed",
                         {"approvalId": approval_id, "reason": reason})

    def _announce(self, notify: AppNotifier | None) -> None:
        if notify is not None:
            _safe_notify(notify, "gateway.journey.changed", self.journeys.list())

    def respond(self, approval_id: str, decision: str, remember: bool = False,
                journey: bool = False, model: str | None = None) -> bool:
        with self._lock:
            pending = self._pending.get(approval_id)
            if pending is None or pending.event.is_set():
                return False
            pending.decision = decision
            pending.remember = remember
            pending.journey = journey
            pending.model = model
            pending.event.set()
        return True

    def pending(self) -> list[dict[str, Any]]:
        with self._lock:
            return [copy.deepcopy(item.request) for item in self._pending.values()
                    if not item.event.is_set()]


def _safe_notify(notify: AppNotifier, method: str, params: dict[str, Any]) -> None:
    try:
        notify(method, params)
    except Exception:  # noqa: BLE001 - l'application a pu se fermer entre-temps.
        pass


def _remember_allow(client: str, tool: str) -> None:
    with_store(lambda store: store.gateway_permissions.set(client or "agent", tool, "allow"))


broker = ApprovalBroker(remember=_remember_allow, journeys=journeys)


def _declined(decision: str) -> ToolError:
    if decision == "timeout":
        return ToolError("proposition refusée : pas de réponse dans l'application en "
                         f"{int(APPROVAL_TIMEOUT)} s", outcome="délai dépassé")
    if decision == "failed":
        return ToolError("proposition acceptée mais l'application n'a pas pu l'exécuter",
                         outcome="échec")
    return ToolError("proposition refusée par l'utilisateur", outcome="refusé")


def _ensure_idle(project_id: str) -> None:
    if agent_service.turn_running(project_id):
        raise ToolError("agent_busy : l'assistant de l'application travaille sur ce projet ; "
                        "réessayez à la fin de son tour")


def _client_slug(client: str) -> str:
    slug = _CLIENT_SLUG.sub("-", client.lower()).strip("-")[:32]
    return slug or "agent"


def _branch_label(store: ProjectStore, project_id: str, client: str) -> str:
    base = f"{AGENT_BRANCH_PREFIX}{_client_slug(client)}/{datetime.now():%Y-%m-%d-%H%M}"
    taken = {record.branch_label for record in
             store.scenarios.list(project_id, limit=1000, include_archived=True)}
    label, index = base, 2
    while label in taken:
        label, index = f"{base}-{index}", index + 1
    return label


def _validate(payload: dict[str, Any]) -> Scenario:
    try:
        scenario = Scenario.model_validate(payload)
        get_model(scenario.model).resolve(scenario)
    except ValidationError as error:
        details = "; ".join(
            f"{'.'.join(str(part) for part in item['loc']) or 'scénario'} : {item['msg']}"
            for item in error.errors(include_url=False)[:5]
        )
        raise ToolError(f"proposition invalide : {details}") from error
    except EngineError as error:
        raise ToolError(f"proposition invalide : {error}") from error
    return scenario


def _model_choice(params: GatewayToolProposeHypothesesInput) -> dict[str, Any]:
    """Modèle, raison et autre choix montrés à l'utilisateur avant toute écriture."""

    reason = str(clean_output((params.modelReason or "").strip()))
    if not reason:
        raise ToolError("modelReason requis : dites en une phrase pourquoi ce modèle convient. "
                        "Si aucun ne convient, dites-le à l'utilisateur au lieu d'en approcher un.",
                        outcome="arguments invalides")
    choice = {"model": params.model, "reason": reason}
    if params.modelAlternative is not None and params.modelAlternative != params.model:
        choice["alternative"] = params.modelAlternative
    return choice


def _other_model(context: CallContext, name: str) -> dict[str, Any]:
    context.outcome = "autre modèle choisi"
    model = MODELS[name]
    return {
        "status": "autre modèle choisi",
        "model": name,
        "requiredInputs": [{"key": spec.key, "label": spec.label}
                           for spec in model.inputs if spec.required],
        "notice": f"Rien n'a été écrit. L'utilisateur a choisi le modèle « {model.title} » "
                  f"({name}) dans l'application : demandez-lui les hypothèses qui manquent, puis "
                  f"rappelez propose_hypotheses avec model={name}.",
    }


def _changed_model(scenario: dict[str, Any],
                   params: GatewayToolProposeHypothesesInput) -> dict[str, Any]:
    """Passe un scénario à un autre modèle ; ce qui n'a pas le même sens est à fournir."""

    target = MODELS[str(params.model)]
    source = MODELS[scenario["model"]]
    carried = carry_over(Scenario.model_validate(scenario), target, source)
    kept = {key: item.model_dump(by_alias=True, mode="json")
            for key, item in carried.assumptions.items()}
    fresh = {key: item for key, item in params.changes.items() if key not in kept}
    assumptions = kept | _first_hypotheses(target.name, fresh, known=set(kept))
    for key, item in params.changes.items():
        if key in kept:
            merged = _merge_hypothesis(key, kept[key], item)
            moved = item["value"] != kept[key].get("value")
            assumptions[key] = _mark_estimate(merged) if moved else merged
    return {**scenario, "model": target.name, "assumptions": assumptions,
            "events": [event.model_dump(by_alias=True, mode="json") for event in carried.events]}


def _propose_branch(context: CallContext, tool: str, project_id: str,
                    scenario_id: str | None,
                    change: Callable[[dict[str, Any]], dict[str, Any]],
                    model_choice: Callable[[], dict[str, Any]] | None = None) -> dict[str, Any]:
    _ensure_idle(project_id)

    def prepare(store: ProjectStore) -> dict[str, Any]:
        project = store.projects.require(project_id)
        record = _branch(store, project_id, scenario_id)
        before = _scenario(record).model_dump(by_alias=True, mode="json")
        after = _validate(change(copy.deepcopy(before))).model_dump(by_alias=True, mode="json")
        if after == before:
            raise ToolError("la proposition ne change rien au scénario")
        active = store.scenarios.list(project_id, limit=project_service.MAX_ACTIVE_BRANCHES)
        if len(active) >= project_service.MAX_ACTIVE_BRANCHES:
            raise ToolError(f"limite de {project_service.MAX_ACTIVE_BRANCHES} branches actives "
                            "atteinte : l'utilisateur doit en archiver une")
        return {"project": project.name, "record": record, "before": before, "after": after}

    prepared = _read(prepare)
    record = prepared["record"]
    source = record.branch_label or record.name
    new_model = model_choice is not None and prepared["after"]["model"] != prepared["before"][
        "model"]
    decision = broker.request(context, tool, {
        "kind": "scenario",
        "title": t("Changement de modèle proposé depuis « {source} »", source=source) if new_model
        else t("Nouvelle branche proposée depuis « {source} »", source=source),
        **({"modelChoice": model_choice()} if new_model and model_choice else {}),
        "projectId": project_id,
        "projectName": prepared["project"],
        "sourceBranch": source,
        "before": prepared["before"],
        "after": prepared["after"],
    })
    if decision != "accept":
        raise _declined(decision)
    _ensure_idle(project_id)

    def apply(store: ProjectStore) -> dict[str, Any]:
        label = _branch_label(store, project_id, context.client)
        with store.db.transaction(immediate=True):
            created = project_service.branch_scenario(store, {
                "projectId": project_id,
                "scenarioId": record.id,
                "label": label,
                "scenario": prepared["after"],
            })["scenario"]
        return created

    try:
        created = with_store(apply)
    except StorageError as error:
        raise ToolError(str(error)) from error
    context.project_changed(project_id, "scenario", scenario_id=created["id"])
    return {
        "status": "accepté",
        "branch": {"id": created["id"], "label": created.get("branchLabel")},
        "sourceBranchId": record.id,
        "activeBranchUnchanged": True,
        "notice": "Proposition acceptée : nouvelle branche créée, la branche active n'a pas "
                  "changé. Chiffrez-la avec run_simulation et ce scenarioId.",
    }


def _merge_hypothesis(key: str, previous: dict[str, Any],
                      proposal: dict[str, Any]) -> dict[str, Any]:
    """Applique une proposition sans perdre l'incertitude de l'hypothèse.

    Le moteur tire la loi, pas ``value`` : une valeur seule doit donc déplacer la
    loi et ses bornes en proportion, sinon l'hypothèse deviendrait certaine ou la
    valeur resterait sans effet. La source, la confiance et la provenance d'un
    ancien chiffre ne valent plus pour le nouveau.
    """

    proposal = dict(proposal)
    certain = proposal.pop("certain", False)
    if certain and "distribution" in proposal:
        raise ToolError(f"arguments invalides : {key} ne peut pas être certaine et suivre une loi",
                        outcome="arguments invalides")
    merged = {**previous, **proposal}
    if certain:
        merged.pop("distribution", None)
        for name in ("min", "max"):
            if name not in proposal:
                merged.pop(name, None)
        if proposal["value"] != previous.get("value"):
            for name in ("source", "confidence", "provenance"):
                if name not in proposal:
                    merged.pop(name, None)
        return merged
    if proposal["value"] == previous.get("value") and "distribution" not in proposal:
        return merged
    for name in ("source", "confidence", "provenance"):
        if name not in proposal:
            merged.pop(name, None)
    if "distribution" in proposal:
        for name in ("min", "max"):
            if name not in proposal:
                merged.pop(name, None)
        return merged
    distribution = previous.get("distribution")
    has_bounds = any(previous.get(name) is not None for name in ("min", "max"))
    if distribution is None and not has_bounds:
        return merged
    old = previous.get("value")
    if not old or proposal["value"] / old <= 0:
        raise ToolError(f"arguments invalides : {key} ne peut pas être déplacée en proportion ; "
                        "précisez distribution (et min/max)", outcome="arguments invalides")
    ratio = proposal["value"] / old
    for name in ("min", "max"):
        if name not in proposal and previous.get(name) is not None:
            merged[name] = _scaled(previous[name], ratio)
    if distribution is not None:
        moved = dict(distribution)
        if moved.get("kind") == "lognormal":
            moved["mean"] = moved["mean"] + math.log(ratio)
        else:
            for name in _SCALED_PARAMETERS:
                if moved.get(name) is not None:
                    moved[name] = _scaled(moved[name], ratio)
            if moved.get("values"):
                moved["values"] = [_scaled(item, ratio) for item in moved["values"]]
        merged["distribution"] = moved
    return merged


def _mark_estimate(hypothesis: dict[str, Any]) -> dict[str, Any]:
    """Une valeur d'agent sans source est une estimation, et le dit."""

    source = str(hypothesis.get("source") or "").strip()
    if source and source != AGENT_ESTIMATE:
        return hypothesis
    confidence = hypothesis.get("confidence")
    return {**hypothesis, "source": AGENT_ESTIMATE,
            "confidence": min(_ESTIMATE_CONFIDENCE if confidence is None else confidence,
                              _ESTIMATE_CONFIDENCE)}


def _check_law(key: str, hypothesis: dict[str, Any]) -> None:
    """Refuse une loi qui ne correspond pas à la valeur affichée.

    Le moteur tire la loi : si elle ignore la valeur, l'utilisateur validerait
    un chiffre qui n'est pas celui simulé.
    """

    law = hypothesis.get("distribution")
    if not isinstance(law, dict):
        return
    value, kind = float(hypothesis["value"]), law.get("kind")
    expected: float | None = None
    try:
        if kind in ("triangular", "uniform"):
            if not float(law["low"]) <= value <= float(law["high"]):
                raise ToolError(f"proposition invalide : {key}, la valeur {value:g} est hors de "
                                f"la loi ({law['low']:g} à {law['high']:g})")
            expected = float(law["mode"]) if kind == "triangular" else None
        elif kind in ("normal", "poisson"):
            expected = float(law["mean"])
        elif kind == "lognormal":
            expected = math.exp(min(float(law["mean"]), 700.0))
    except (KeyError, TypeError):
        return  # paramètre manquant : le moteur renvoie le message exact
    if expected is not None and abs(expected - value) > 0.1 * max(abs(value), abs(expected)):
        hint = " (mean = ln(value))" if kind == "lognormal" else ""
        raise ToolError(f"proposition invalide : {key}, la loi est centrée sur {expected:g} et "
                        f"non sur {value:g}{hint}")


def _scaled(value: float, ratio: float) -> float:
    return float(f"{value * ratio:.10g}")


def propose_hypotheses(arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolProposeHypothesesInput, arguments)
    for key, proposal in params.changes.items():
        _check_law(key, proposal)
    if params.scenarioId is None and _read(
            lambda store: store.projects.require(params.projectId)
            and store.scenarios.default(params.projectId)) is None:
        try:
            return _propose_first_scenario(context, params)
        except ModelChosen as chosen:
            return _other_model(context, chosen.model)

    def change(scenario: dict[str, Any]) -> dict[str, Any]:
        if params.model is not None and params.model != scenario["model"]:
            _model_choice(params)
            return _changed_model(scenario, params)
        assumptions = scenario.setdefault("assumptions", {})
        for key, proposal in params.changes.items():
            previous = assumptions.get(key) or {}
            merged = _merge_hypothesis(key, previous, proposal)
            moved = proposal["value"] != previous.get("value")
            assumptions[key] = _mark_estimate(merged) if moved else merged
        return scenario

    try:
        return _propose_branch(context, "propose_hypotheses", params.projectId,
                               params.scenarioId, change, lambda: _model_choice(params))
    except ModelChosen as chosen:
        return _other_model(context, chosen.model)


def _first_hypotheses(model_name: str, changes: dict[str, Any],
                      known: set[str] | None = None) -> dict[str, Any]:
    specs = {spec.key: spec for spec in MODELS[model_name].inputs}
    missing = [f"{spec.key} ({spec.label})" for spec in specs.values()
               if spec.required and spec.key not in changes and spec.key not in (known or ())]
    if missing:
        raise ToolError("hypothèses requises manquantes : " + ", ".join(missing)
                        + ". Demandez-les à l'utilisateur ou proposez une estimation.")
    undecided = [key for key, proposal in changes.items()
                 if "distribution" not in proposal and not proposal.get("certain")]
    if undecided:
        raise ToolError("incertitude non précisée : " + ", ".join(undecided)
                        + ". Donnez une distribution (list_models), ou certain: true.")
    assumptions = {}
    for key, proposal in changes.items():
        hypothesis = _merge_hypothesis(key, {}, proposal)
        assumptions[key] = _mark_estimate(hypothesis)
    return assumptions


def _propose_first_scenario(context: CallContext,
                            params: GatewayToolProposeHypothesesInput) -> dict[str, Any]:
    """Premier scénario d'un projet : rien à comparer, tout est montré à l'utilisateur."""

    project_id = params.projectId
    _ensure_idle(project_id)
    if params.model is None:
        known = " ; ".join(f"{model.name} : {model.summary}" for model in MODELS.values())
        raise ToolError("ce projet n'a pas encore de scénario : précisez model. " + known
                        + " Si aucun ne convient, dites-le à l'utilisateur.")
    choice = _model_choice(params)
    assumptions = _first_hypotheses(params.model, params.changes)

    def prepare(store: ProjectStore) -> tuple[str, dict[str, Any]]:
        project = store.projects.require(project_id)
        brief = store.briefs.latest(project_id)
        horizon = brief.content.get("horizonMonths") if brief is not None else None
        scenario = _validate({
            "name": f"{project.name} — base"[:200],
            "model": params.model,
            "currency": project.currency,
            "horizonMonths": horizon or DEFAULT_HORIZON_MONTHS,
            "assumptions": assumptions,
            "notes": t("Premières hypothèses proposées par un agent."),
        })
        return project.name, scenario.model_dump(by_alias=True, mode="json")

    project_name, after = _read(prepare)
    decision = broker.request(context, "propose_hypotheses", {
        "kind": "scenario",
        "title": t("Premières hypothèses pour « {project} »", project=project_name),
        "projectId": project_id,
        "projectName": project_name,
        "modelChoice": choice,
        "after": after,
    })
    if decision != "accept":
        raise _declined(decision)
    _ensure_idle(project_id)

    def apply(store: ProjectStore) -> dict[str, Any]:
        with store.db.transaction(immediate=True):
            if store.scenarios.default(project_id) is not None:
                raise ToolError("un scénario a été créé pendant la validation : relisez le "
                                "projet avant de proposer")
            label = _branch_label(store, project_id, context.client)
            record = store.scenarios.add(project_id, after["name"], after["model"], after,
                                         branch_label=label)
            project_service.mark_hypotheses_set(store, project_id)
        return {"id": record.id, "label": label}

    try:
        branch = with_store(apply)
    except StorageError as error:
        raise ToolError(str(error)) from error
    context.project_changed(project_id, "scenario", scenario_id=branch["id"])
    return {
        "status": "accepté",
        "branch": branch,
        "horizonMonths": after["horizonMonths"],
        "estimated": sorted(key for key, item in assumptions.items()
                            if item["source"] == AGENT_ESTIMATE),
        "notice": "Premier scénario créé. Chiffrez-le avec run_simulation, et rappelez quelles "
                  "hypothèses sont des estimations.",
    }


def propose_events(arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolProposeEventsInput, arguments)
    if not params.add and not params.remove:
        raise ToolError("arguments invalides : add ou remove requis",
                        outcome="arguments invalides")

    def change(scenario: dict[str, Any]) -> dict[str, Any]:
        events = {event["id"]: event for event in scenario.get("events") or []}
        for event_id in params.remove or []:
            if event_id not in events:
                raise ToolError(f"événement introuvable : {event_id}")
            events.pop(event_id)
        for event in params.add or []:
            events[event["id"]] = event
        scenario["events"] = list(events.values())
        return scenario

    return _propose_branch(context, "propose_events", params.projectId,
                           params.scenarioId, change)


def create_project(arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolCreateProjectInput, arguments)
    name = params.name.strip()
    if not name:
        raise ToolError("arguments invalides : name est vide", outcome="arguments invalides")
    details = {"description": params.description, "currency": params.currency,
               "sector": params.sector}
    decision = broker.request(context, "create_project", {
        "kind": "project",
        "title": t("Nouveau projet « {name} »", name=name),
        "projectName": name,
        **{key: value for key, value in details.items() if value},
    })
    if decision != "accept":
        raise _declined(decision)
    try:
        project = with_store(lambda store: store.create_project(
            name, description=params.description or "", currency=params.currency,
            sector=params.sector))
    except StorageError as error:
        raise ToolError(str(error)) from error
    context.project_changed(project.id, "project")
    return {
        "status": "accepté",
        "projectId": project.id,
        "notice": "Projet vide créé : décrivez-le avec propose_brief. Il n'a ni hypothèses ni "
                  "résultats.",
    }


def propose_brief(arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
    _parse(GatewayToolProposeBriefInput, arguments)
    changes = {key: _clean(value) for key, value in arguments.items() if key != "projectId"}
    project_id = arguments["projectId"]
    if not changes:
        raise ToolError("arguments invalides : au moins un champ du brief est requis",
                        outcome="arguments invalides")
    _ensure_idle(project_id)

    def prepare(store: ProjectStore) -> tuple[str, Brief | None, dict[str, Any], dict[str, Any]]:
        project = store.projects.require(project_id)
        latest = store.briefs.latest(project_id)
        before = dict(latest.content) if latest is not None else {}
        merged = {key: value for key, value in {**before, **changes}.items()
                  if value not in ("", [], None)}
        try:
            after = BriefDraft.model_validate(merged).to_dict()
        except ValidationError as error:
            raise ToolError("le brief enregistré est illisible : corrigez-le dans "
                            "l'application") from error
        return project.name, latest, before, after

    project_name, base, before, after = _read(prepare)
    if _filled(after) == _filled(before):
        raise ToolError("la proposition ne change rien au brief")
    decision = broker.request(context, "propose_brief", {
        "kind": "brief",
        "title": t("Brief proposé pour « {project} »", project=project_name),
        "projectId": project_id,
        "projectName": project_name,
        "briefBefore": before,
        "briefWasValidated": base is not None and base.status == "validated",
        "briefAfter": after,
    })
    if decision != "accept":
        raise _declined(decision)
    _ensure_idle(project_id)

    def apply(store: ProjectStore) -> dict[str, Any]:
        latest = store.briefs.latest(project_id)
        if (latest.id if latest else None) != (base.id if base else None):
            raise ToolError("le brief a changé pendant la validation : relisez-le avec "
                            "get_project et proposez de nouveau")
        return project_service.save_brief(
            store, {"projectId": project_id, "content": after, "status": "draft"})["brief"]

    try:
        saved = with_store(apply)
    except StorageError as error:
        raise ToolError(str(error)) from error
    context.project_changed(project_id, "brief")
    return {
        "status": "accepté",
        "projectId": project_id,
        "briefVersion": saved["version"],
        "briefStatus": "draft",
        "missingFields": BriefDraft.model_validate(after).missing_fields(),
        "notice": "Brief enregistré en brouillon. Seul l'utilisateur peut le valider, dans "
                  "l'écran Brief.",
    }


def _clean(value: Any) -> Any:
    if isinstance(value, str):
        return scrub_secrets(value).strip()
    if isinstance(value, list):
        return [text for item in value if (text := _clean(item))]
    return value


def _filled(content: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in content.items() if value not in ("", [], None)}


def create_project_from_template(arguments: dict[str, Any],
                                 context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolCreateProjectFromTemplateInput, arguments)
    service = template_service.get_service()
    try:
        template = service.load(params.templateId)
    except StorageError as error:
        raise ToolError(f"modèle introuvable : {params.templateId} (list_templates)") from error
    template_name = t(template.name)
    name = params.name or template_name
    decision = broker.request(context, "create_project_from_template", {
        "kind": "project",
        "title": t("Nouveau projet « {name} » depuis le modèle « {template} »",
                   name=name, template=template_name),
        "projectName": name,
        "templateId": template.id,
        "templateName": template_name,
    })
    if decision != "accept":
        raise _declined(decision)
    try:
        created = with_store(lambda store: service.create_project(
            store, {"templateId": template.id, "name": name}))
    except StorageError as error:
        raise ToolError(str(error)) from error
    context.project_changed(created["project"]["id"], "project",
                            scenario_id=created["scenario"]["id"])
    return {
        "status": "accepté",
        "projectId": created["project"]["id"],
        "scenarioId": created["scenario"]["id"],
        "branchCount": len(created["branches"]),
        "notice": "Projet créé depuis le modèle ; aucun run n'a encore été calculé.",
    }


EXPORT_FORMATS = {"markdown": "Markdown", "pdf": "PDF", "xlsx": "Excel", "pptx": "PowerPoint"}


def export_report(arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolExportReportInput, arguments)
    report_format = params.format or "markdown"

    def check(store: ProjectStore) -> tuple[str, str]:
        project = store.projects.require(params.projectId)
        return project.name, _require_run(store, params.projectId, params.runId).id

    project_name, run_id = _read(check)
    decision = broker.request(context, "export_report", {
        "kind": "export",
        "title": t("Exporter le dossier {format} de « {project} »",
                   format=EXPORT_FORMATS[report_format], project=project_name),
        "projectId": params.projectId,
        "projectName": project_name,
        "format": report_format,
        "runId": run_id,
    })
    if decision != "accept":
        raise _declined(decision)
    return {
        "status": "exporté",
        "format": report_format,
        "runId": run_id,
        "notice": "Dossier exporté par l'utilisateur ; ni son emplacement ni son contenu ne "
                  "sont transmis à l'agent.",
    }


def _proposal(name: str, title: str, description: str, schema: str,
              handler: Callable[[dict[str, Any], CallContext], dict[str, Any]]) -> Tool:
    return Tool(
        name=name,
        title=title,
        description=description,
        input_schema=GATEWAY_TOOL_SCHEMAS[schema],
        handler=handler,
        read_only=False,
        destructive=False,
        idempotent=False,
        default_permission="ask",
        approval=True,
    )


PROPOSAL_TOOLS: tuple[Tool, ...] = (
    _proposal(
        "propose_hypotheses", "Propose assumptions",
        "Propose new assumption values, approved by the user in the app: "
        "creates an agent/… branch. A value alone shifts the distribution and "
        "its bounds proportionally. On a project without a scenario, creates "
        "the first one: model, every required assumption (list_models), and for"
        " each a distribution or certain. Without a source, it is marked as an "
        "agent's estimate.",
        "GatewayToolProposeHypothesesInput", propose_hypotheses,
    ),
    _proposal(
        "propose_events", "Propose events",
        "Propose to add, replace or remove events (engine catalog). Once "
        "approved in the app, it creates an agent/… branch.",
        "GatewayToolProposeEventsInput", propose_events,
    ),
    _proposal(
        "create_project", "Create a project",
        "Propose to create an empty project from an idea, after approval in the"
        " app. Ask for the currency if it is unknown.",
        "GatewayToolCreateProjectInput", create_project,
    ),
    _proposal(
        "propose_brief", "Propose the brief",
        "Propose all or part of the brief, approved in the app and saved as a "
        "draft. The answer lists missing required fields: ask the user, never "
        "make anything up.",
        "GatewayToolProposeBriefInput", propose_brief,
    ),
    _proposal(
        "create_project_from_template", "Create a project from a template",
        "Propose to create a project from a template (list_templates), after "
        "approval in the app.",
        "GatewayToolCreateProjectFromTemplateInput", create_project_from_template,
    ),
    _proposal(
        "export_report", "Export the report",
        "Ask the user to export the project report. They choose the location in"
        " the app; the agent receives neither path nor content.",
        "GatewayToolExportReportInput", export_report,
    ),
)
