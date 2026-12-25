"""Phase V4.2 15 : avis d'acteurs simulés (ADR 0025)."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from see_storage import ProjectStore
from test_gateway_compute import _project
from test_gateway_proposals import App, _call, _rows
from test_gateway_tools import _final_run
from test_report_service import _final_run as _report_run

from sidecar import (
    gateway_opinions,
    gateway_proposals,
    gateway_service,
    gateway_tools,
    project_service,
    report_service,
    storage_service,
    template_service,
)
from sidecar.mcp_server import McpServer


@pytest.fixture
def store(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[ProjectStore]:
    monkeypatch.setenv("SEE_DATA_DIR", str(tmp_path / "data"))
    storage_service.close_store()
    storage_service.bind_owner_thread(None)
    yield storage_service.get_store()
    storage_service.close_store()


def _server() -> McpServer:
    return McpServer(tools=gateway_opinions.OPINION_TOOLS,
                     permission_for=gateway_service._stored_permission,
                     journal_sink=gateway_service._persist_journal)


def _opinion(actor: str = "banker", **extra: Any) -> dict[str, Any]:
    return {"actor": actor, "summary": "La trésorerie m'inquiète.",
            "objections": ["Aucune garantie n'est prévue."], **extra}


def _propose(project_id: str, *opinions: dict[str, Any], app: App | None = None,
             **extra: Any) -> tuple[dict[str, Any], App]:
    app = app or App("accept")
    arguments = {"projectId": project_id, "opinions": list(opinions), **extra}
    return _call(_server(), "propose_opinions", arguments, app), app


def _run(store: ProjectStore) -> tuple[str, str, str]:
    project_id, scenario_id = _project(store)
    return project_id, scenario_id, _final_run(store, project_id)


def test_accepted_opinions_are_kept_without_touching_the_scenario(store: ProjectStore) -> None:
    project_id, scenario_id, run_id = _run(store)
    before = store.scenarios.get(scenario_id)
    result, app = _propose(project_id, _opinion(), _opinion("client", toTest=["Le prix"]))

    assert result["structuredContent"]["savedOpinions"] == 2
    assert [item["actor"] for item in app.requests()[0]["opinions"]] == ["banker", "client"]
    saved = project_service.data(store, {"projectId": project_id})["opinions"]
    assert [item["content"]["actor"] for item in saved] == ["banker", "client"]
    assert {(item["runId"], item["author"]) for item in saved} == {(run_id, "Claude Code")}
    assert all(item["seed"] is not None and item["engineVersion"] for item in saved)
    assert store.scenarios.get(scenario_id) == before
    changed = [params["change"] for method, params in app.events
               if method == "gateway.project.changed"]
    assert changed == ["opinions"]
    shown = gateway_tools.get_project({"projectId": project_id})["project"]["userText"]
    assert shown["simulatedOpinions"][1]["toTest"] == ["Le prix"]


@pytest.mark.parametrize("field", ["summary", "objections", "questions", "toTest"])
def test_a_figure_absent_from_the_run_is_refused(store: ProjectStore, field: str) -> None:
    project_id, _, _ = _run(store)
    text = "J'estime le risque à 73,219 %."
    rows = _rows(store)
    result, app = _propose(project_id,
                           _opinion(**{field: text if field == "summary" else [text]}))
    assert result["isError"] is True
    assert "73.219 %" in result["content"][0]["text"]
    assert app.requests() == []
    assert _rows(store) == rows


def test_figures_of_the_run_and_its_assumptions_can_be_quoted(store: ProjectStore) -> None:
    project_id, _, run_id = _run(store)
    profit = gateway_tools.get_results({"projectId": project_id})["profit"]
    worst = f"{abs(profit['p10']):.0f}"
    result, _ = _propose(
        project_id, _opinion(summary=f"Au P10, j'obtiens {worst} ; le prix est de 20."),
        runId=run_id)
    assert result["isError"] is False, result
    altered = f"{abs(profit['p10']) * 1.02:.0f}"
    result, _ = _propose(project_id, _opinion(summary=f"J'obtiens {altered}."))
    assert result["isError"] is True


def test_without_a_run_no_figure_is_allowed(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    refused, _ = _propose(project_id, _opinion(summary="Le prix de 20 est trop haut."))
    assert refused["isError"] is True
    accepted, _ = _propose(project_id, _opinion())
    assert accepted["structuredContent"]["runId"] is None


@pytest.mark.parametrize("opinions", [
    [], [_opinion(objections=[])], [_opinion(objections=["  "])], [_opinion(summary=" ")],
    [_opinion("journalist")], [_opinion(), _opinion()], [_opinion(probability="forte")],
    [{"actor": "client", "summary": "Bien."}], [_opinion(questions="Pourquoi ?")],
    [_opinion(summary="x" * 1201)],
])
def test_invalid_opinions_are_refused(store: ProjectStore, opinions: list[Any]) -> None:
    project_id, _ = _project(store)
    result, app = _propose(project_id, *opinions)
    assert result["isError"] is True
    assert app.requests() == []
    assert store.opinions.list(project_id) == []


def test_refusal_writes_nothing(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    rows = _rows(store)
    result, _ = _propose(project_id, _opinion(), app=App("refuse"))
    assert result["isError"] is True
    assert _rows(store) == rows


def test_a_journey_never_covers_opinions(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    gateway_proposals.journeys.grant(connection_id="c1", client="Claude Code",
                                     project_id=project_id, project_name="x")
    try:
        _, app = _propose(project_id, _opinion())
        assert len(app.requests()) == 1
        assert "journeyAvailable" not in app.requests()[0]
    finally:
        gateway_proposals.journeys.stop()


def test_the_report_labels_opinions_and_skips_other_runs(store: ProjectStore) -> None:
    project_id, run, _payload = _report_run(store, template_service.get_service())
    params = {"projectId": project_id, "runId": run.id}
    _propose(project_id, _opinion(), runId=run.id)
    content = report_service.build(store, params)["content"]
    assert "## Avis simulés" in content and "### Banquier simulé" in content
    store.db.conn.execute("UPDATE actor_opinions SET run_id = NULL")
    assert "Avis simulés" not in report_service.build(store, params)["content"]


def test_the_user_can_delete_an_opinion(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    _propose(project_id, _opinion())
    opinion = store.opinions.list(project_id)[0]
    params = {"projectId": project_id, "opinionId": opinion.id}
    assert project_service.delete_opinion(store, params) == {"deleted": True}
    assert project_service.delete_opinion(store, params) == {"deleted": False}
