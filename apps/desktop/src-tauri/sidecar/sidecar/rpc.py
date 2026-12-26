from __future__ import annotations

import json
import logging
import os
import platform
import queue
import sys
import threading
import traceback
from collections.abc import Callable, Iterator, Mapping
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from functools import wraps
from typing import Any

from agent_core import AgentError, scrub_secrets
from engine.i18n import LANGUAGES
from engine.models import MODELS
from providers import BudgetExceeded, ProviderError
from pydantic import ValidationError
from see_benchmarks.errors import BenchmarkError
from see_sandbox import ContractError
from see_storage import ProjectNotFound, StorageError, StorageValidationError

from . import (
    __version__,
    agent_service,
    analysis_service,
    benchmark_service,
    explain_service,
    gateway_service,
    language,
    model_choice_service,
    project_service,
    provenance_service,
    provider_service,
    report_service,
    sandbox_service,
    simulation_service,
    template_service,
)
from .main_thread import MainThreadCalls
from .protocol_models import PROTOCOL_VERSION, JSONRPCRequest
from .storage_service import bind_owner_thread, close_store, get_store

logger = logging.getLogger("see.sidecar")

MAX_MESSAGE_BYTES = 1024 * 1024

# Méthodes dont la durée dépend d'un fournisseur IA : exécutées hors de la
# boucle RPC pour que les autres requêtes restent servies pendant l'attente.
BACKGROUND_METHODS = frozenset(
    {"agent.turn", "provider.chat", "provider.test", "provider.models", "gateway.message",
     "model.propose"}
)
BACKGROUND_WORKERS = 4

PARSE_ERROR = -32700
INVALID_REQUEST = -32600
METHOD_NOT_FOUND = -32601
INVALID_PARAMS = -32602
INTERNAL_ERROR = -32603
NOT_FOUND = -32001
STORAGE_ERROR = -32002
PROVIDER_ERROR = -32003
BUDGET_ERROR = -32004
AGENT_ERROR = -32005
SIMULATION_ERROR = -32006
ANALYSIS_ERROR = -32007


class RpcError(Exception):
    def __init__(self, code: int, message: str, data: Any = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.data = data


class RequestContext:
    def __init__(
        self,
        notifier: Callable[[str, dict[str, Any]], None],
        *,
        service: simulation_service.SimulationService | None = None,
        analysis: analysis_service.AnalysisService | None = None,
        explain: explain_service.ExplainService | None = None,
        diagnostics: Callable[[], dict[str, Any]] | None = None,
    ) -> None:
        self._notifier = notifier
        self.service = service
        self.analysis = analysis
        self.explain = explain
        self._diagnostics = diagnostics

    def notify(self, method: str, params: dict[str, Any]) -> None:
        self._notifier(method, params)

    def diagnostics(self) -> dict[str, Any]:
        return self._diagnostics() if self._diagnostics is not None else {}


Handler = Callable[[dict[str, Any], RequestContext], dict[str, Any]]


def _now() -> str:
    return datetime.now(UTC).isoformat()


def health(_: dict[str, Any], context: RequestContext) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "status": "ok",
        "sidecarVersion": __version__,
        "protocolVersion": PROTOCOL_VERSION,
        "pid": os.getpid(),
        "python": platform.python_version(),
    }
    payload.update(context.diagnostics())
    return payload


def ping(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    result: dict[str, Any] = {"pong": True, "timestamp": _now()}
    echo = params.get("echo")
    if isinstance(echo, str):
        result["echo"] = echo
    return result


def log(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    level = params.get("level", "info")
    message = str(params.get("message", ""))
    logger_method = getattr(logger, level, logger.info)
    logger_method(message)
    return {"logged": True}


def simulate(params: dict[str, Any], context: RequestContext) -> dict[str, Any]:
    from engine import EngineError, Scenario, SimulationConfig
    from engine import simulate as run_simulation

    try:
        scenario = Scenario.model_validate(params.get("scenario"))
        config = SimulationConfig.model_validate(params.get("config") or {})
    except ValidationError as exc:
        raise RpcError(
            INVALID_PARAMS,
            "paramètres de simulation invalides",
            exc.errors(include_url=False),
        ) from exc

    progress_callback = None
    if params.get("progress") is True:
        # Notification JSON-RPC uniquement : ne jamais exposer ce nom dans MethodName.
        progress_callback = lambda fraction: context.notify(  # noqa: E731
            "simulate.progress", {"progress": round(fraction, 4)}
        )

    try:
        result = run_simulation(scenario, config, progress=progress_callback)
    except EngineError as exc:
        raise RpcError(INVALID_PARAMS, str(exc)) from exc
    except Exception as exc:
        logger.exception("échec interne du moteur pendant simulate")
        raise RpcError(
            INTERNAL_ERROR,
            "échec interne du moteur pendant la simulation; consultez les journaux du sidecar",
        ) from exc

    return result.to_dict()


def _simulation_service(context: RequestContext) -> simulation_service.SimulationService:
    service = context.service
    if service is None:
        raise RpcError(
            INTERNAL_ERROR,
            "service de simulation indisponible",
        )
    return service


def simulation_start(
    params: dict[str, Any], context: RequestContext
) -> dict[str, Any]:
    service = _simulation_service(context)
    project_id = params.get("projectId")
    if not isinstance(project_id, str) or not project_id.strip():
        raise RpcError(
            SIMULATION_ERROR,
            "projectId doit être une chaîne non vide",
            {"code": "simulation_invalid"},
        )
    try:
        get_store().projects.require(project_id.strip())
    except ProjectNotFound as exc:
        raise RpcError(NOT_FOUND, str(exc)) from exc
    except StorageValidationError as exc:
        raise RpcError(INVALID_PARAMS, str(exc)) from exc

    try:
        return service.start(params, context.notify)
    except simulation_service.SimulationServiceError as exc:
        raise RpcError(
            SIMULATION_ERROR,
            exc.message,
            {"code": exc.code, "retryable": exc.retryable},
        ) from exc


def _analysis_service(context: RequestContext) -> analysis_service.AnalysisService:
    service = context.analysis
    if service is None:
        raise RpcError(
            INTERNAL_ERROR,
            "service d'analyse indisponible",
        )
    return service


def _require_project(params: dict[str, Any]) -> None:
    project_id = params.get("projectId")
    if not isinstance(project_id, str) or not project_id.strip():
        raise RpcError(
            ANALYSIS_ERROR,
            "projectId doit être une chaîne non vide",
            {"code": "analysis_invalid"},
        )
    try:
        get_store().projects.require(project_id.strip())
    except ProjectNotFound as exc:
        raise RpcError(NOT_FOUND, str(exc)) from exc
    except StorageValidationError as exc:
        raise RpcError(INVALID_PARAMS, str(exc)) from exc


def simulation_cancel(
    params: dict[str, Any], context: RequestContext
) -> dict[str, Any]:
    job_id = params.get("jobId")
    if isinstance(job_id, str) and job_id.strip():
        service = _analysis_service(context)
        try:
            return service.cancel(job_id.strip())
        except analysis_service.AnalysisServiceError as exc:
            code = NOT_FOUND if exc.code == "job_not_found" else ANALYSIS_ERROR
            raise RpcError(
                code,
                exc.message,
                {"code": exc.code, "retryable": exc.retryable},
            ) from exc

    service = _simulation_service(context)
    run_id = params.get("runId")
    if not isinstance(run_id, str) or not run_id.strip():
        raise RpcError(
            SIMULATION_ERROR,
            "runId ou jobId doit être une chaîne non vide",
            {"code": "simulation_invalid"},
        )
    try:
        return service.cancel(run_id.strip())
    except simulation_service.SimulationServiceError as exc:
        code = NOT_FOUND if exc.code == "run_not_found" else SIMULATION_ERROR
        raise RpcError(
            code,
            exc.message,
            {"code": exc.code, "retryable": exc.retryable},
        ) from exc


def simulation_surface(
    params: dict[str, Any], context: RequestContext
) -> dict[str, Any]:
    service = _analysis_service(context)
    _require_project(params)
    try:
        return service.start_surface(params, context.notify)
    except analysis_service.AnalysisServiceError as exc:
        raise RpcError(
            ANALYSIS_ERROR,
            exc.message,
            {"code": exc.code, "retryable": exc.retryable},
        ) from exc


def simulation_goalseek(
    params: dict[str, Any], context: RequestContext
) -> dict[str, Any]:
    service = _analysis_service(context)
    _require_project(params)
    try:
        return service.start_goal_seek(params, context.notify)
    except analysis_service.AnalysisServiceError as exc:
        raise RpcError(
            ANALYSIS_ERROR,
            exc.message,
            {"code": exc.code, "retryable": exc.retryable},
        ) from exc


def _simulation_access_error(
    exc: simulation_service.SimulationServiceError
    | provenance_service.ProvenanceServiceError,
) -> RpcError:
    code = NOT_FOUND if exc.code in {"run_not_found"} else SIMULATION_ERROR
    return RpcError(code, exc.message, {"code": exc.code, "retryable": exc.retryable})


def simulation_trajectories(
    params: dict[str, Any], context: RequestContext
) -> dict[str, Any]:
    service = _simulation_service(context)
    try:
        return service.trajectories(params)
    except simulation_service.SimulationServiceError as exc:
        raise _simulation_access_error(exc) from exc


def simulation_run_params(
    params: dict[str, Any], context: RequestContext
) -> dict[str, Any]:
    service = _simulation_service(context)
    try:
        return service.run_params(params)
    except simulation_service.SimulationServiceError as exc:
        raise _simulation_access_error(exc) from exc


def simulation_provenance(
    params: dict[str, Any], context: RequestContext
) -> dict[str, Any]:
    service = _simulation_service(context)
    try:
        return provenance_service.build(service, params)
    except provenance_service.ProvenanceServiceError as exc:
        raise _simulation_access_error(exc) from exc


def simulation_explain(
    params: dict[str, Any], context: RequestContext
) -> dict[str, Any]:
    project_id = params.get("projectId")
    if not isinstance(project_id, str) or not project_id.strip():
        raise RpcError(
            SIMULATION_ERROR,
            "projectId doit être une chaîne non vide",
            {"code": "explanation_invalid"},
        )
    try:
        get_store().projects.require(project_id.strip())
    except ProjectNotFound as exc:
        raise RpcError(NOT_FOUND, str(exc)) from exc
    except StorageValidationError as exc:
        raise RpcError(INVALID_PARAMS, str(exc)) from exc

    service = _simulation_service(context)
    explain = context.explain
    if explain is None:
        raise RpcError(INTERNAL_ERROR, "service d'explication indisponible")
    try:
        return explain.explain(get_store(), service, params)
    except provenance_service.ProvenanceServiceError as exc:
        raise _simulation_access_error(exc) from exc
    except ProjectNotFound as exc:
        raise RpcError(NOT_FOUND, str(exc)) from exc
    except StorageValidationError as exc:
        raise RpcError(INVALID_PARAMS, str(exc)) from exc


def _storage_handler(handler: Handler) -> Handler:
    @wraps(handler)
    def wrapped(params: dict[str, Any], context: RequestContext) -> dict[str, Any]:
        try:
            return handler(params, context)
        except RpcError:
            raise
        except ProjectNotFound as exc:
            raise RpcError(NOT_FOUND, str(exc)) from exc
        except StorageValidationError as exc:
            raise RpcError(INVALID_PARAMS, str(exc)) from exc
        except StorageError as exc:
            raise RpcError(STORAGE_ERROR, str(exc)) from exc

    return wrapped


def _provider_handler(handler: Handler) -> Handler:
    @wraps(handler)
    def wrapped(params: dict[str, Any], context: RequestContext) -> dict[str, Any]:
        try:
            return handler(params, context)
        except RpcError:
            raise
        except BudgetExceeded as exc:
            raise RpcError(BUDGET_ERROR, exc.message, exc.to_dict()) from exc
        except ProviderError as exc:
            raise RpcError(PROVIDER_ERROR, exc.message, exc.to_dict()) from exc
        except ProjectNotFound as exc:
            raise RpcError(NOT_FOUND, str(exc)) from exc
        except StorageValidationError as exc:
            raise RpcError(INVALID_PARAMS, str(exc)) from exc
        except StorageError as exc:
            raise RpcError(STORAGE_ERROR, str(exc)) from exc

    return wrapped


def _agent_handler(handler: Handler) -> Handler:
    @wraps(handler)
    def wrapped(params: dict[str, Any], context: RequestContext) -> dict[str, Any]:
        try:
            return handler(params, context)
        except RpcError:
            raise
        except AgentError as exc:
            raise RpcError(AGENT_ERROR, exc.message, exc.to_dict()) from exc
        except BudgetExceeded as exc:
            raise RpcError(BUDGET_ERROR, exc.message, exc.to_dict()) from exc
        except ProviderError as exc:
            raise RpcError(PROVIDER_ERROR, exc.message, exc.to_dict()) from exc
        except ProjectNotFound as exc:
            raise RpcError(NOT_FOUND, str(exc)) from exc
        except StorageValidationError as exc:
            raise RpcError(INVALID_PARAMS, str(exc)) from exc
        except StorageError as exc:
            raise RpcError(STORAGE_ERROR, str(exc)) from exc

    return wrapped


def _sandbox_handler(handler: Handler) -> Handler:
    @wraps(handler)
    def wrapped(params: dict[str, Any], context: RequestContext) -> dict[str, Any]:
        try:
            return handler(params, context)
        except RpcError:
            raise
        except ContractError as exc:
            raise RpcError(INVALID_PARAMS, str(exc)) from exc
        except ProjectNotFound as exc:
            raise RpcError(NOT_FOUND, str(exc)) from exc
        except StorageValidationError as exc:
            raise RpcError(INVALID_PARAMS, str(exc)) from exc
        except StorageError as exc:
            raise RpcError(STORAGE_ERROR, str(exc)) from exc

    return wrapped


def _benchmark_handler(handler: Handler) -> Handler:
    @wraps(handler)
    def wrapped(params: dict[str, Any], context: RequestContext) -> dict[str, Any]:
        try:
            return handler(params, context)
        except RpcError:
            raise
        except BenchmarkError as exc:
            raise RpcError(INVALID_PARAMS, str(exc)) from exc
        except ProjectNotFound as exc:
            raise RpcError(NOT_FOUND, str(exc)) from exc
        except StorageValidationError as exc:
            raise RpcError(INVALID_PARAMS, str(exc)) from exc
        except StorageError as exc:
            raise RpcError(STORAGE_ERROR, str(exc)) from exc

    return wrapped


def _require_text(params: dict[str, Any], key: str) -> str:
    value = params.get(key)
    if not isinstance(value, str) or not value.strip():
        raise RpcError(INVALID_PARAMS, f"{key} doit être une chaîne non vide")
    return value.strip()


def _optional_text(params: dict[str, Any], key: str) -> str | None:
    value = params.get(key)
    if value is None:
        return None
    if not isinstance(value, str):
        raise RpcError(INVALID_PARAMS, f"{key} doit être une chaîne")
    cleaned = value.strip()
    return cleaned or None


def _optional_bool(params: dict[str, Any], key: str) -> bool:
    value = params.get(key, False)
    if not isinstance(value, bool):
        raise RpcError(INVALID_PARAMS, f"{key} doit être un booléen")
    return value


def _project_result(project: Any) -> dict[str, Any]:
    return {"project": project.to_dict()}


@_storage_handler
def project_list(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    projects = get_store().list_projects(
        include_archived=_optional_bool(params, "includeArchived"),
        include_trashed=_optional_bool(params, "includeTrashed"),
    )
    return {"projects": [project.to_dict() for project in projects]}


@_storage_handler
def project_create(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    project = get_store().create_project(
        _require_text(params, "name"),
        description=_optional_text(params, "description") or "",
        currency=_require_text(params, "currency"),
        sector=_optional_text(params, "sector"),
    )
    return _project_result(project)


@_storage_handler
def template_list(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return template_service.get_service().list()


@_storage_handler
def project_create_from_template(
    params: dict[str, Any], _context: RequestContext
) -> dict[str, Any]:
    return template_service.get_service().create_project(get_store(), params)


@_storage_handler
def report_build(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return report_service.build(get_store(), params)


@_storage_handler
def report_build_pdf(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return report_service.build_pdf(get_store(), params)


@_storage_handler
def report_build_office(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return report_service.build_office(get_store(), params)


@_storage_handler
def project_open(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return _project_result(get_store().open_project(_require_text(params, "projectId")))


@_storage_handler
def project_rename(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    project = get_store().rename_project(
        _require_text(params, "projectId"), _require_text(params, "name")
    )
    return _project_result(project)


@_storage_handler
def project_duplicate(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    project = get_store().duplicate_project(
        _require_text(params, "projectId"), name=_optional_text(params, "name")
    )
    return _project_result(project)


@_storage_handler
def project_archive(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return _project_result(get_store().archive_project(_require_text(params, "projectId")))


@_storage_handler
def project_restore(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return _project_result(get_store().restore_project(_require_text(params, "projectId")))


@_storage_handler
def project_trash(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return _project_result(get_store().trash_project(_require_text(params, "projectId")))


@_storage_handler
def project_delete(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    deleted = get_store().delete_project(_require_text(params, "projectId"))
    return {"deleted": deleted}


@_storage_handler
def project_export(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    info = get_store().export_project(
        _require_text(params, "projectId"), _require_text(params, "destination")
    )
    return {"path": str(info.path), "checksum": info.checksum, "bytes": info.size_bytes}


@_storage_handler
def project_import(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    project = get_store().import_project(
        _require_text(params, "source"), name=_optional_text(params, "name")
    )
    return _project_result(project)


@_storage_handler
def project_size(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return get_store().project_size(_require_text(params, "projectId"))


@_storage_handler
def project_data(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return project_service.data(get_store(), params)


@_storage_handler
def project_brief_save(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return project_service.save_brief(get_store(), params)


@_storage_handler
def project_scenario_save(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return project_service.save_scenario(get_store(), params)


@_storage_handler
def project_scenario_branch(
    params: dict[str, Any], _context: RequestContext
) -> dict[str, Any]:
    return project_service.branch_scenario(get_store(), params)


@_storage_handler
def project_scenario_list(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return project_service.list_branches(get_store(), params)


@_storage_handler
def project_scenario_get(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return project_service.get_scenario(get_store(), params)


@_storage_handler
def project_scenario_rename(
    params: dict[str, Any], _context: RequestContext
) -> dict[str, Any]:
    return project_service.rename_scenario(get_store(), params)


@_storage_handler
def project_scenario_archive(
    params: dict[str, Any], _context: RequestContext
) -> dict[str, Any]:
    return project_service.archive_scenario(get_store(), params)


@_storage_handler
def project_scenario_unarchive(
    params: dict[str, Any], _context: RequestContext
) -> dict[str, Any]:
    return project_service.unarchive_scenario(get_store(), params)


@_storage_handler
def project_run_list(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return project_service.list_runs(get_store(), params)


@_storage_handler
def project_run_pin(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return project_service.pin_run(get_store(), params)


@_storage_handler
def project_run_compare(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return project_service.compare_runs(get_store(), params)


@_storage_handler
def project_version_create(
    params: dict[str, Any], _context: RequestContext
) -> dict[str, Any]:
    return project_service.create_version(get_store(), params)


@_storage_handler
def project_version_list(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return project_service.list_versions(get_store(), params)


@_storage_handler
def project_version_restore(
    params: dict[str, Any], _context: RequestContext
) -> dict[str, Any]:
    return project_service.restore_version(get_store(), params)


@_storage_handler
def project_opinion_delete(
    params: dict[str, Any], _context: RequestContext
) -> dict[str, Any]:
    return project_service.delete_opinion(get_store(), params)


@_storage_handler
def project_version_delete(
    params: dict[str, Any], _context: RequestContext
) -> dict[str, Any]:
    return project_service.delete_version(get_store(), params)


@_storage_handler
def project_simulate(params: dict[str, Any], context: RequestContext) -> dict[str, Any]:
    progress = None
    if _optional_bool(params, "progress"):
        progress = lambda fraction: context.notify(  # noqa: E731
            "simulate.progress", {"progress": round(fraction, 4)}
        )
    return project_service.simulate(get_store(), params, progress=progress)


@_storage_handler
def integrity_check(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    ok, message = get_store().check_integrity()
    return {"ok": ok, "message": message}


@_storage_handler
def storage_backup(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    destination = _optional_text(params, "destination")
    path = get_store().backup(destination)
    return {"path": str(path)}


@_provider_handler
def provider_catalog(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.provider_catalog(get_store())


@_provider_handler
def provider_profile_list(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.list_profiles(get_store(), _require_text(params, "projectId"))


@_provider_handler
def provider_profile_save(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.save_profile(get_store(), params)


@_provider_handler
def provider_profile_delete(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.delete_profile(get_store(), params)


@_provider_handler
def provider_role_list(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.list_roles(get_store(), _require_text(params, "projectId"))


@_provider_handler
def provider_role_set(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.set_role(get_store(), params)


@_provider_handler
def provider_role_delete(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.delete_role(get_store(), params)


@_provider_handler
def provider_test(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.test(get_store(), params)


@_provider_handler
def provider_models(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.models(get_store(), params)


@_provider_handler
def provider_chat(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.chat(get_store(), params)


@_provider_handler
def provider_usage(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.list_usage(get_store(), _require_text(params, "projectId"))


@_provider_handler
def provider_budget_get(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.get_budget(get_store(), _require_text(params, "projectId"))


@_provider_handler
def provider_budget_set(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.set_budget(get_store(), params)


@_provider_handler
def provider_budget_delete(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return provider_service.delete_budget(get_store(), params)


@_agent_handler
def agent_prepare(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return agent_service.prepare(get_store(), params)


@_agent_handler
def agent_state(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return agent_service.state(get_store(), params)


@_agent_handler
def agent_start(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return agent_service.start(get_store(), params)


@_agent_handler
def agent_reset(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return agent_service.reset(get_store(), params)


@_agent_handler
def agent_turn(params: dict[str, Any], context: RequestContext) -> dict[str, Any]:
    return agent_service.turn(get_store(), params, context.notify)


@_storage_handler
def model_propose(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return model_choice_service.propose(get_store(), params)


def gateway_message(params: dict[str, Any], context: RequestContext) -> dict[str, Any]:
    connection_id = params.get("connectionId")
    message = params.get("message")
    client = params.get("client", "")
    if not isinstance(connection_id, str) or not connection_id:
        raise RpcError(INVALID_PARAMS, "connectionId requis")
    if not isinstance(message, dict):
        raise RpcError(INVALID_PARAMS, "message MCP requis")
    if not isinstance(client, str):
        raise RpcError(INVALID_PARAMS, "client doit être une chaîne")

    def outbound(mcp_message: dict[str, Any]) -> None:
        context.notify("gateway.event", {"connectionId": connection_id, "message": mcp_message})

    return gateway_service.relay(connection_id, client, message, outbound, context.notify)


def gateway_disconnect(params: dict[str, Any], context: RequestContext) -> dict[str, Any]:
    connection_id = params.get("connectionId")
    if not isinstance(connection_id, str) or not connection_id:
        raise RpcError(INVALID_PARAMS, "connectionId requis")
    return gateway_service.disconnect(connection_id, context.notify)


def gateway_approval_respond(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    approval_id = params.get("approvalId")
    decision = params.get("decision")
    remember = params.get("remember", False)
    if not isinstance(approval_id, str) or not approval_id:
        raise RpcError(INVALID_PARAMS, "approvalId requis")
    if decision not in ("accept", "refuse", "failed"):
        raise RpcError(INVALID_PARAMS, "decision doit valoir accept, refuse ou failed")
    if not isinstance(remember, bool):
        raise RpcError(INVALID_PARAMS, "remember doit être un booléen")
    journey = params.get("journey", False)
    if not isinstance(journey, bool):
        raise RpcError(INVALID_PARAMS, "journey doit être un booléen")
    model = params.get("model")
    if model is not None and (not isinstance(model, str) or model not in MODELS
                              or decision != "refuse"):
        raise RpcError(INVALID_PARAMS, "model exige refuse et un modèle connu")
    return gateway_service.approval_respond(approval_id, decision, remember, journey, model)


def gateway_journey_list(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return gateway_service.journey_list()


def app_set_language(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    requested = params.get("language")
    if not isinstance(requested, str) or requested not in LANGUAGES:
        raise RpcError(INVALID_PARAMS, "langue inconnue")
    return {"language": language.set_language(requested)}


def gateway_journey_stop(params: dict[str, Any], context: RequestContext) -> dict[str, Any]:
    journey_id = params.get("journeyId")
    if journey_id is not None and (not isinstance(journey_id, str) or not journey_id):
        raise RpcError(INVALID_PARAMS, "journeyId invalide")
    result = gateway_service.journey_stop(journey_id)
    context.notify("gateway.journey.changed", gateway_service.journey_list())
    return result


def gateway_approval_pending(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return gateway_service.approval_pending()


@_storage_handler
def gateway_permission_list(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return gateway_service.permission_list()


@_storage_handler
def gateway_permission_revoke(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return gateway_service.permission_revoke(
        _require_text(params, "client"), _require_text(params, "tool")
    )


@_storage_handler
def gateway_permission_set(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    try:
        return gateway_service.permission_set(
            _require_text(params, "client"), _require_text(params, "tool"),
            _require_text(params, "decision"),
        )
    except gateway_service.GatewayRuleError as error:
        raise RpcError(INVALID_PARAMS, str(error)) from error


@_storage_handler
def gateway_permission_reset(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return gateway_service.permission_reset()


@_storage_handler
def gateway_tools(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return gateway_service.tools()


@_storage_handler
def gateway_journal_list(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    limit = params.get("limit", 100)
    client = params.get("client")
    if isinstance(limit, bool) or not isinstance(limit, int) or not 1 <= limit <= 1000:
        raise RpcError(INVALID_PARAMS, "limit doit être un entier entre 1 et 1000")
    if client is not None and (not isinstance(client, str) or not client):
        raise RpcError(INVALID_PARAMS, "client doit être une chaîne non vide")
    return gateway_service.journal_list(limit, client)


@_storage_handler
def gateway_journal_clear(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return gateway_service.journal_clear()


def gateway_status(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return gateway_service.status()


def gateway_settings_get(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return gateway_service.read_settings()


def gateway_settings_set(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    enabled = params.get("enabled")
    if not isinstance(enabled, bool):
        raise RpcError(INVALID_PARAMS, "enabled doit être un booléen")
    return gateway_service.write_settings(enabled)


@_agent_handler
def agent_cancel(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return agent_service.cancel(params)


@_agent_handler
def agent_permission_list(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return agent_service.list_permissions(get_store(), params)


@_agent_handler
def agent_permission_set(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return agent_service.set_permission(get_store(), params)


@_agent_handler
def agent_permission_delete(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return agent_service.delete_permission(get_store(), params)


@_agent_handler
def agent_trace(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return agent_service.trace(get_store(), params)


@_agent_handler
def agent_trace_export(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return agent_service.export_trace(get_store(), params)


@_agent_handler
def agent_tools(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return agent_service.list_tools(get_store(), _params)


@_sandbox_handler
def sandbox_analyze(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return sandbox_service.analyze(get_store(), params)


@_sandbox_handler
def sandbox_audit_record(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return sandbox_service.record_audit(get_store(), params)


@_sandbox_handler
def sandbox_audit_list(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return sandbox_service.list_audit(get_store(), params)


@_sandbox_handler
def sandbox_audit_export(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return sandbox_service.export_audit(get_store(), params)


@_benchmark_handler
def benchmark_lookup(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return benchmark_service.get_service().lookup(params)


@_benchmark_handler
def benchmark_pack_list(_params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return benchmark_service.get_service().list_packs(get_store())


@_benchmark_handler
def benchmark_pack_import(params: dict[str, Any], _context: RequestContext) -> dict[str, Any]:
    return benchmark_service.get_service().import_pack(
        get_store(), _require_text(params, "path")
    )


def default_handlers() -> dict[str, Handler]:
    return {
        "ping": ping,
        "app.setLanguage": app_set_language,
        "health": health,
        "log": log,
        "simulate": simulate,
        "project.list": project_list,
        "project.create": project_create,
        "project.createFromTemplate": project_create_from_template,
        "template.list": template_list,
        "report.build": report_build,
        "report.buildPdf": report_build_pdf,
        "report.buildOffice": report_build_office,
        "project.open": project_open,
        "project.rename": project_rename,
        "project.duplicate": project_duplicate,
        "project.archive": project_archive,
        "project.restore": project_restore,
        "project.trash": project_trash,
        "project.delete": project_delete,
        "project.export": project_export,
        "project.import": project_import,
        "project.size": project_size,
        "project.data": project_data,
        "project.brief.save": project_brief_save,
        "project.scenario.save": project_scenario_save,
        "project.scenario.branch": project_scenario_branch,
        "project.scenario.list": project_scenario_list,
        "project.scenario.get": project_scenario_get,
        "project.scenario.rename": project_scenario_rename,
        "project.scenario.archive": project_scenario_archive,
        "project.scenario.unarchive": project_scenario_unarchive,
        "project.run.list": project_run_list,
        "project.run.pin": project_run_pin,
        "project.run.compare": project_run_compare,
        "project.version.create": project_version_create,
        "project.version.list": project_version_list,
        "project.version.restore": project_version_restore,
        "project.version.delete": project_version_delete,
        "project.opinion.delete": project_opinion_delete,
        "project.simulate": project_simulate,
        "simulation.start": simulation_start,
        "simulation.cancel": simulation_cancel,
        "simulation.surface": simulation_surface,
        "simulation.goalseek": simulation_goalseek,
        "simulation.trajectories": simulation_trajectories,
        "simulation.run_params": simulation_run_params,
        "simulation.provenance": simulation_provenance,
        "simulation.explain": simulation_explain,
        "model.propose": model_propose,
        "integrity.check": integrity_check,
        "storage.backup": storage_backup,
        "provider.catalog": provider_catalog,
        "provider.profile.list": provider_profile_list,
        "provider.profile.save": provider_profile_save,
        "provider.profile.delete": provider_profile_delete,
        "provider.role.list": provider_role_list,
        "provider.role.set": provider_role_set,
        "provider.role.delete": provider_role_delete,
        "provider.test": provider_test,
        "provider.models": provider_models,
        "provider.chat": provider_chat,
        "provider.usage": provider_usage,
        "provider.budget.get": provider_budget_get,
        "provider.budget.set": provider_budget_set,
        "provider.budget.delete": provider_budget_delete,
        "agent.prepare": agent_prepare,
        "agent.state": agent_state,
        "agent.start": agent_start,
        "agent.reset": agent_reset,
        "agent.turn": agent_turn,
        "agent.cancel": agent_cancel,
        "agent.permission.list": agent_permission_list,
        "agent.permission.set": agent_permission_set,
        "agent.permission.delete": agent_permission_delete,
        "agent.trace": agent_trace,
        "agent.trace.export": agent_trace_export,
        "agent.tools": agent_tools,
        "gateway.message": gateway_message,
        "gateway.status": gateway_status,
        "gateway.settings.get": gateway_settings_get,
        "gateway.settings.set": gateway_settings_set,
        "gateway.disconnect": gateway_disconnect,
        "gateway.approval.respond": gateway_approval_respond,
        "gateway.approval.pending": gateway_approval_pending,
        "gateway.journey.list": gateway_journey_list,
        "gateway.journey.stop": gateway_journey_stop,
        "gateway.permission.list": gateway_permission_list,
        "gateway.permission.revoke": gateway_permission_revoke,
        "gateway.permission.set": gateway_permission_set,
        "gateway.permission.reset": gateway_permission_reset,
        "gateway.tools": gateway_tools,
        "gateway.journal.list": gateway_journal_list,
        "gateway.journal.clear": gateway_journal_clear,
        "sandbox.analyze": sandbox_analyze,
        "sandbox.audit.record": sandbox_audit_record,
        "sandbox.audit.list": sandbox_audit_list,
        "sandbox.audit.export": sandbox_audit_export,
        "benchmark.lookup": benchmark_lookup,
        "benchmark.pack.list": benchmark_pack_list,
        "benchmark.pack.import": benchmark_pack_import,
    }


class RpcServer:
    def __init__(
        self,
        handlers: Mapping[str, Handler] | None = None,
        max_message_bytes: int = MAX_MESSAGE_BYTES,
        *,
        writer: simulation_service.OutboundWriter | None = None,
        simulation: simulation_service.SimulationService | None = None,
        analysis: analysis_service.AnalysisService | None = None,
        explain: explain_service.ExplainService | None = None,
    ) -> None:
        self.handlers = dict(handlers or default_handlers())
        self.max_message_bytes = max_message_bytes
        self._shutdown = False
        self._writer = writer or simulation_service.OutboundWriter()
        self._inbound: queue.Queue[bytes | None] = queue.Queue()
        self.simulation = simulation or simulation_service.SimulationService(
            persist=self._persist_result
        )
        self.analysis = analysis or analysis_service.AnalysisService()
        self.explain = explain or explain_service.ExplainService()
        self._owner_calls = MainThreadCalls()
        self._background = ThreadPoolExecutor(
            max_workers=BACKGROUND_WORKERS, thread_name_prefix="sidecar-bg"
        )
        self._active_turns: set[str] = set()
        self._active_turns_lock = threading.Lock()

    def _persist_result(
        self,
        job: simulation_service.Job,
        result: Any,
    ) -> None:
        """Persistance ``final`` : exécutée uniquement sur le thread principal."""

        project_service.persist_result(
            get_store(),
            job.project_id,
            job.scenario,
            result,
            scenario_id=job.scenario_id,
        )

    def serve(self) -> int:
        logger.info("sidecar ready (pid=%s)", os.getpid())
        self._writer.start()
        bind_owner_thread(self._owner_calls)
        reader = threading.Thread(
            target=self._read_loop, name="sidecar-reader", daemon=True
        )
        reader.start()
        try:
            while not self._shutdown:
                self._owner_calls.drain()
                try:
                    raw = self._inbound.get(timeout=0.01)
                except queue.Empty:
                    self.simulation.process_completed()
                    continue
                if raw is None:
                    break
                self._handle_line(raw)
                self.simulation.process_completed()
        finally:
            self._owner_calls.close()
            bind_owner_thread(None)
            self._background.shutdown(wait=False, cancel_futures=True)
            # Les ``final`` déjà calculés sont persistés avant l'arrêt ; les
            # runs encore actifs sont annulés par le service.
            self.simulation.process_completed()
            self.simulation.shutdown()
            self.analysis.shutdown()
            self._writer.close(drain=True, timeout=2.0)
        logger.info("sidecar stopped")
        return 0

    def _read_loop(self) -> None:
        try:
            for raw in self._read_lines():
                self._inbound.put(raw)
        finally:
            self._inbound.put(None)

    def _read_lines(self) -> Iterator[bytes]:
        """Lit stdin par ``os.read`` pour ne pas bloquer la finalisation.

        Un ``BufferedReader.readline`` exécuté dans un thread daemon retient le
        verrou du buffer au moment où l'interpréteur se ferme : Python 3.14
        avorte alors le processus. La lecture brute du descripteur évite ce
        piège tout en gardant le thread principal libre pour la persistance.
        """

        fd = sys.stdin.buffer.fileno()
        pending = b""
        discarding = False
        while not self._shutdown:
            try:
                chunk = os.read(fd, 65_536)
            except (OSError, ValueError):
                return
            if not chunk:
                if pending.strip():
                    yield pending.strip()
                return
            pending += chunk
            while True:
                newline = pending.find(b"\n")
                if newline < 0:
                    if not discarding and len(pending) > self.max_message_bytes:
                        self._write_error(None, INVALID_REQUEST, "message too large")
                        pending = b""
                        discarding = True
                    break
                line, pending = pending[:newline], pending[newline + 1 :]
                if discarding:
                    discarding = False
                    continue
                if len(line) > self.max_message_bytes:
                    self._write_error(None, INVALID_REQUEST, "message too large")
                    continue
                stripped = line.strip()
                if stripped:
                    yield stripped

    def _handle_line(self, raw: bytes) -> None:
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError as exc:
            self._write_error(None, PARSE_ERROR, f"parse error: {exc.msg}")
            return

        if not isinstance(payload, dict):
            self._write_error(None, INVALID_REQUEST, "request must be a JSON object")
            return

        is_notification = "id" not in payload
        request_id = payload.get("id")

        try:
            request = JSONRPCRequest.model_validate(payload)
        except ValidationError as exc:
            if not is_notification:
                self._write_error(
                    request_id,
                    INVALID_REQUEST,
                    "invalid request",
                    exc.errors(include_url=False),
                )
            return

        if request.method == "shutdown":
            if not is_notification:
                self._write({"jsonrpc": "2.0", "id": request.id, "result": {"ok": True}})
            self._shutdown = True
            return

        handler = self.handlers.get(request.method)
        if handler is None:
            if not is_notification:
                self._write_error(
                    request.id,
                    METHOD_NOT_FOUND,
                    f"method not found: {request.method}",
                )
            return

        context = RequestContext(
            self._notify,
            service=self.simulation,
            analysis=self.analysis,
            explain=self.explain,
            diagnostics=lambda: {
                "droppedMessages": self._writer.dropped,
                **self.simulation.health_stats(),
                **self.analysis.health_stats(),
            },
        )

        params = request.params or {}
        if (
            request.method in BACKGROUND_METHODS
            and not is_notification
            and not _quick_gateway_message(request.method, params)
        ):
            self._submit_background(request.id, request.method, handler, params, context)
            return

        if not self._execute(request.id, request.method, handler, params, context,
                             respond=not is_notification):
            return

        if not is_notification:
            if request.method == "simulation.start":
                # La réponse est déjà en file du writer : le premier événement
                # du run ne peut pas la précéder.
                self.simulation.activate()
            elif request.method in ("simulation.surface", "simulation.goalseek"):
                self.analysis.activate()

    def _execute(
        self,
        request_id: Any,
        method: str,
        handler: Handler,
        params: dict[str, Any],
        context: RequestContext,
        *,
        respond: bool = True,
    ) -> bool:
        try:
            result = handler(params, context)
        except RpcError as exc:
            if respond:
                self._write_error(request_id, exc.code, exc.message, exc.data)
            return False
        except Exception:
            logger.error("handler failed: %s\n%s", method, traceback.format_exc())
            if respond:
                self._write_error(request_id, INTERNAL_ERROR, f"internal error in {method}")
            return False
        if respond:
            self._write({"jsonrpc": "2.0", "id": request_id, "result": result})
        return True

    def _submit_background(
        self,
        request_id: Any,
        method: str,
        handler: Handler,
        params: dict[str, Any],
        context: RequestContext,
    ) -> None:
        turn_key: str | None = None
        if method == "agent.turn":
            project_id = params.get("projectId")
            if isinstance(project_id, str) and project_id.strip():
                turn_key = project_id.strip()
                with self._active_turns_lock:
                    if turn_key in self._active_turns:
                        self._write_error(
                            request_id,
                            AGENT_ERROR,
                            "un tour d'agent est déjà en cours pour ce projet",
                            {"code": "agent_busy", "retryable": True},
                        )
                        return
                    self._active_turns.add(turn_key)

        def run() -> None:
            try:
                self._execute(request_id, method, handler, params, context)
            finally:
                if turn_key is not None:
                    with self._active_turns_lock:
                        self._active_turns.discard(turn_key)

        try:
            self._background.submit(run)
        except RuntimeError:
            if turn_key is not None:
                with self._active_turns_lock:
                    self._active_turns.discard(turn_key)
            self._write_error(request_id, INTERNAL_ERROR, "le sidecar s'arrête")

    def _notify(self, method: str, params: dict[str, Any]) -> None:
        self._write({"jsonrpc": "2.0", "method": method, "params": params})

    def _write_error(
        self,
        request_id: Any,
        code: int,
        message: str,
        data: Any = None,
    ) -> None:
        error: dict[str, Any] = {"code": code, "message": message}
        if data is not None:
            error["data"] = data
        self._write({"jsonrpc": "2.0", "id": request_id, "error": error})

    def _write(self, payload: dict[str, Any]) -> None:
        method = payload.get("method")
        droppable = isinstance(method, str) and (
            method in simulation_service.DROP_NOTIFICATIONS
        )
        self._writer.send(payload, droppable=droppable)


def _quick_gateway_message(method: str, params: dict[str, Any]) -> bool:
    """Une notification MCP (annulation…) est traitée tout de suite, sans file."""

    if method != "gateway.message":
        return False
    message = params.get("message")
    return isinstance(message, dict) and "id" not in message


class ScrubbingFormatter(logging.Formatter):
    """Masque clés et jetons, y compris dans les tracebacks.

    stderr est recopié par le shell dans le journal technique local : rien de
    secret ne doit y arriver.
    """

    def format(self, record: logging.LogRecord) -> str:
        return str(scrub_secrets(super().format(record)))


def configure_logging() -> None:
    handler = logging.StreamHandler(sys.stderr)
    handler.setFormatter(
        ScrubbingFormatter("%(asctime)s %(levelname)s %(name)s %(message)s")
    )
    root = logging.getLogger()
    root.handlers[:] = [handler]
    root.setLevel(logging.INFO)
    # httpx journalise chaque URL de requête au niveau INFO.
    for noisy in ("httpx", "httpcore"):
        logging.getLogger(noisy).setLevel(logging.WARNING)


def main() -> int:
    configure_logging()
    try:
        return RpcServer().serve()
    except KeyboardInterrupt:
        return 130
    finally:
        close_store()
