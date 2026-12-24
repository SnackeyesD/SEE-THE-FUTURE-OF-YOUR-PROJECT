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

from engine import EngineError, Scenario, get_model
from pydantic import ValidationError
from see_storage import AGENT_BRANCH_PREFIX, ProjectStore, StorageError

from . import agent_service, project_service, template_service
from .gateway_compute import _branch, _scenario
from .gateway_tools import _parse, _read, _require_run
from .mcp_server import AppNotifier, CallCancelled, CallContext, Tool, ToolError
from .protocol_models import (
    GATEWAY_TOOL_SCHEMAS,
    GatewayToolCreateProjectFromTemplateInput,
    GatewayToolExportReportInput,
    GatewayToolProposeEventsInput,
    GatewayToolProposeHypothesesInput,
)
from .storage_service import with_store

APPROVAL_TIMEOUT = 120.0
_POLL = 0.2
_CLIENT_SLUG = re.compile(r"[^a-z0-9-]+")
# Paramètres de loi proportionnels à la valeur centrale (la loi lognormale est à part).
_SCALED_PARAMETERS = ("mean", "std", "low", "mode", "high")


@dataclass
class _Pending:
    request: dict[str, Any]
    client: str
    tool: str
    event: threading.Event = field(default_factory=threading.Event)
    decision: str | None = None
    remember: bool = False


class ApprovalBroker:
    """Demandes de validation en attente d'une réponse de l'application."""

    def __init__(self, *, timeout: float = APPROVAL_TIMEOUT,
                 clock: Callable[[], float] = time.monotonic,
                 remember: Callable[[str, str], None] | None = None) -> None:
        self.timeout = timeout
        self.clock = clock
        self._remember = remember
        self._pending: dict[str, _Pending] = {}
        self._lock = threading.Lock()

    def request(self, context: CallContext, tool: str, request: dict[str, Any]) -> str:
        """Bloque jusqu'à la réponse : ``accept``, ``refuse``, ``failed`` ou ``timeout``."""

        if not context.approval_required:
            return "accept"
        notify = context.notify_app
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
            reason = {"accept": "accepted", "refuse": "refused"}.get(decision, "failed")
            if decision == "accept" and pending.remember and self._remember is not None:
                self._remember(context.client, tool)
            return decision
        finally:
            with self._lock:
                self._pending.pop(approval_id, None)
            _safe_notify(notify, "gateway.approval.closed",
                         {"approvalId": approval_id, "reason": reason})

    def respond(self, approval_id: str, decision: str, remember: bool = False) -> bool:
        with self._lock:
            pending = self._pending.get(approval_id)
            if pending is None or pending.event.is_set():
                return False
            pending.decision = decision
            pending.remember = remember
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


broker = ApprovalBroker(remember=_remember_allow)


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


def _propose_branch(context: CallContext, tool: str, project_id: str,
                    scenario_id: str | None,
                    change: Callable[[dict[str, Any]], dict[str, Any]]) -> dict[str, Any]:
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
    decision = broker.request(context, tool, {
        "kind": "scenario",
        "title": f"Nouvelle branche proposée depuis « {source} »",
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

    merged = {**previous, **proposal}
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


def _scaled(value: float, ratio: float) -> float:
    return float(f"{value * ratio:.10g}")


def propose_hypotheses(arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolProposeHypothesesInput, arguments)

    def change(scenario: dict[str, Any]) -> dict[str, Any]:
        assumptions = scenario.setdefault("assumptions", {})
        for key, proposal in params.changes.items():
            assumptions[key] = _merge_hypothesis(key, assumptions.get(key) or {}, proposal)
        return scenario

    return _propose_branch(context, "propose_hypotheses", params.projectId,
                           params.scenarioId, change)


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


def create_project_from_template(arguments: dict[str, Any],
                                 context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolCreateProjectFromTemplateInput, arguments)
    service = template_service.get_service()
    try:
        template = service.load(params.templateId)
    except StorageError as error:
        raise ToolError(f"modèle introuvable : {params.templateId} (list_templates)") from error
    name = params.name or template.name
    decision = broker.request(context, "create_project_from_template", {
        "kind": "project",
        "title": f"Nouveau projet « {name} » depuis le modèle « {template.name} »",
        "projectName": name,
        "templateId": template.id,
        "templateName": template.name,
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


def export_report(arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
    params = _parse(GatewayToolExportReportInput, arguments)
    report_format = params.format or "markdown"

    def check(store: ProjectStore) -> tuple[str, str]:
        project = store.projects.require(params.projectId)
        return project.name, _require_run(store, params.projectId, params.runId).id

    project_name, run_id = _read(check)
    decision = broker.request(context, "export_report", {
        "kind": "export",
        "title": f"Exporter le dossier {'PDF' if report_format == 'pdf' else 'Markdown'} "
                 f"de « {project_name} »",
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
        "propose_hypotheses", "Proposer des hypothèses",
        "Propose de nouvelles valeurs d'hypothèses, validées dans l'application : crée une "
        "branche agent/…. Une valeur seule déplace la loi et ses bornes en proportion.",
        "GatewayToolProposeHypothesesInput", propose_hypotheses,
    ),
    _proposal(
        "propose_events", "Proposer des événements",
        "Propose d'ajouter, remplacer ou retirer des événements (catalogue du moteur). Validée "
        "dans l'application, elle crée une branche agent/….",
        "GatewayToolProposeEventsInput", propose_events,
    ),
    _proposal(
        "create_project_from_template", "Créer un projet depuis un modèle",
        "Propose de créer un projet à partir d'un modèle (list_templates), après validation "
        "dans l'application.",
        "GatewayToolCreateProjectFromTemplateInput", create_project_from_template,
    ),
    _proposal(
        "export_report", "Exporter le dossier",
        "Demande à l'utilisateur d'exporter le dossier du projet. Il choisit l'emplacement "
        "dans l'application ; l'agent ne reçoit ni chemin ni contenu.",
        "GatewayToolExportReportInput", export_report,
    ),
)
