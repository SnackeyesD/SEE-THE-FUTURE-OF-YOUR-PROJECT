"""Construction du dossier de pitch à partir des faits persistés.

Le service ne simule rien. Il rassemble un run **final** déjà enregistré, son
scénario, les branches et les versions, puis délègue la mise en forme à
``see_reporting``. Le rapport reste donc une donnée dérivée reconstructible
(DDIA, chapitres 11–12) : supprimer le fichier exporté ne perd aucune source.
"""

from __future__ import annotations

import base64
import re
import unicodedata
from collections.abc import Callable
from typing import Any

from pydantic import ValidationError
from see_reporting import ReportInput, build_markdown, build_pptx, build_xlsx
from see_reporting import build_pdf as render_pdf
from see_storage import (
    ProjectStore,
    SimulationRun,
    StorageValidationError,
)
from see_storage.utils import utc_now

from . import project_service


class ReportServiceError(StorageValidationError):
    """Erreur de construction du dossier, exposée en ``invalid params``."""


def build(store: ProjectStore, params: dict[str, Any]) -> dict[str, Any]:
    report, project_name, run, generated_at = _assemble(store, params)
    return {
        "format": "markdown",
        "content": build_markdown(report),
        "filename": _filename(project_name, generated_at, "md"),
        "generatedAt": generated_at,
        "runId": run.id,
        "seed": run.seed,
        "engineVersion": run.engine_version,
    }


def build_pdf(store: ProjectStore, params: dict[str, Any]) -> dict[str, Any]:
    """Rend le même dossier en PDF local (donnée dérivée, aucun recalcul)."""

    return _binary(store, params, "pdf", render_pdf)


OFFICE_FORMATS: dict[str, Callable[[ReportInput], bytes]] = {
    "xlsx": build_xlsx, "pptx": build_pptx
}


def build_office(store: ProjectStore, params: dict[str, Any]) -> dict[str, Any]:
    """Classeur Excel ou pitch PowerPoint : mêmes faits, aucun recalcul (ADR 0029)."""

    kind = params.get("format")
    if not isinstance(kind, str) or kind not in OFFICE_FORMATS:
        raise ReportServiceError(f"format inconnu; formats : {', '.join(OFFICE_FORMATS)}")
    return _binary(store, params, kind, OFFICE_FORMATS[kind])


def _binary(store: ProjectStore, params: dict[str, Any], kind: str,
            render: Callable[[ReportInput], bytes]) -> dict[str, Any]:
    report, project_name, run, generated_at = _assemble(store, params)
    content = render(report)
    return {
        "format": kind,
        "contentBase64": base64.b64encode(content).decode("ascii"),
        "byteLength": len(content),
        "filename": _filename(project_name, generated_at, kind),
        "generatedAt": generated_at,
        "runId": run.id,
        "seed": run.seed,
        "engineVersion": run.engine_version,
    }


def _assemble(
    store: ProjectStore, params: dict[str, Any]
) -> tuple[ReportInput, str, SimulationRun, str]:
    project_id = _required_text(params, "projectId")
    project = store.projects.require(project_id)
    run = _select_run(store, project_id, params.get("runId"))
    if run.quality != "final":
        raise ReportServiceError(
            "seul un run final peut produire un dossier; lancez un calcul final"
        )
    if run.status != "complete":
        raise ReportServiceError(
            "seul un run final terminé peut produire un dossier"
        )
    try:
        result = store.load_run_detail(project_id, run.id)
    except StorageValidationError as error:
        raise ReportServiceError(str(error)) from error

    # Des hypothèses modifiées depuis n'expliqueraient pas ces chiffres.
    scenario = project_service.scenario_at_run(store, run)
    generated_at = _optional_text(params, "generatedAt") or utc_now()
    branches = project_service.list_branches(store, {"projectId": project_id})["branches"]
    brief = store.briefs.latest(project_id)
    versions = project_service.list_versions(store, {"projectId": project_id})["versions"]

    payload = {
        "project": {
            "name": project.name,
            "currency": project.currency,
            "description": project.description,
            "sector": project.sector,
        },
        "scenario": scenario,
        "scenarioChanged": scenario is None,
        "result": result,
        "branches": branches,
        "versions": versions,
        "brief": brief.content if brief is not None else None,
        # Un avis sur un autre run citerait des chiffres absents de ce dossier.
        "opinions": [
            {**opinion.content, "createdAt": opinion.created_at}
            for opinion in store.opinions.list(project_id)
            if opinion.seed is None or opinion.run_id == run.id
        ],
        "generatedAt": generated_at,
    }
    try:
        report = ReportInput.model_validate(payload)
    except ValidationError as error:
        raise ReportServiceError(f"run final illisible pour le rapport: {error}") from error
    return report, project.name, run, generated_at


def _select_run(store: ProjectStore, project_id: str, run_id: Any) -> SimulationRun:
    if run_id is not None:
        if not isinstance(run_id, str) or not run_id.strip():
            raise ReportServiceError("runId doit être une chaîne non vide")
        run = store.runs.get(run_id.strip())
        if run is None or run.project_id != project_id:
            raise ReportServiceError(f"run introuvable: {run_id}")
        return run
    runs = store.runs.list(project_id, limit=50)
    for candidate in runs:
        if candidate.quality == "final" and candidate.status == "complete" and (
            candidate.result is not None or candidate.result_path
        ):
            return candidate
    raise ReportServiceError(
        "aucun run final terminé avec résultat détaillé pour ce projet"
    )


def _filename(project_name: str, generated_at: str, extension: str) -> str:
    normalized = unicodedata.normalize("NFKD", project_name)
    ascii_name = normalized.encode("ascii", "ignore").decode("ascii").lower()
    words = [word for word in re.split(r"[^a-z0-9]+", ascii_name) if word]
    slug = "-".join(words) or "projet"
    date_part = generated_at[:10].replace("-", "") or "date"
    return f"{slug}-dossier-{date_part}.{extension}"


def _required_text(params: dict[str, Any], key: str) -> str:
    value = params.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ReportServiceError(f"{key} doit être une chaîne non vide")
    return value.strip()


def _optional_text(params: dict[str, Any], key: str) -> str | None:
    value = params.get(key)
    if value is None:
        return None
    if not isinstance(value, str):
        raise ReportServiceError(f"{key} doit être une chaîne")
    cleaned = value.strip()
    return cleaned or None
