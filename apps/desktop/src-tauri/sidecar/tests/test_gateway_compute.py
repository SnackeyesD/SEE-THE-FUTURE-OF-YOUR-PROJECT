"""Phase V4 04 : simulation et analyse lancées par un agent externe."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from engine import Scenario
from see_storage import ProjectStore
from test_gateway_tools import SCENARIO, _final_run

from sidecar import (
    agent_service,
    gateway_compute,
    gateway_tools,
    project_service,
    storage_service,
)
from sidecar.mcp_server import RATE_LIMIT_CALLS, McpServer

TOOLS = gateway_tools.READ_TOOLS + gateway_compute.COMPUTE_TOOLS


@pytest.fixture
def store(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[ProjectStore]:
    monkeypatch.setenv("SEE_DATA_DIR", str(tmp_path / "data"))
    storage_service.close_store()
    storage_service.bind_owner_thread(None)
    yield storage_service.get_store()
    storage_service.close_store()


def _project(store: ProjectStore) -> tuple[str, str]:
    project_id = store.create_project("Boutique").id
    payload = Scenario.model_validate(SCENARIO).model_dump(by_alias=True, mode="json")
    record = store.scenarios.add(project_id, "Base", payload["model"], payload)
    return project_id, record.id


def _call(server: McpServer, name: str, arguments: dict[str, Any], *, request_id: Any = 1,
          connection: str = "c1", outbound: Any = None, progress: Any = None) -> Any:
    params: dict[str, Any] = {"name": name, "arguments": arguments}
    if progress is not None:
        params["_meta"] = {"progressToken": progress}
    reply = server.handle(
        {"jsonrpc": "2.0", "id": request_id, "method": "tools/call", "params": params},
        client="test", connection_id=connection, outbound=outbound,
    )
    return None if reply is None else reply["result"]


def test_draft_is_never_persisted_and_accepts_a_seed(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    result = _call(McpServer(tools=TOOLS), "run_simulation",
                   {"projectId": project_id, "quality": "draft", "seed": 9})
    data = result["structuredContent"]
    assert data["run"]["persisted"] is False
    assert data["run"]["seed"] == 9
    assert data["profit"]["status"] == "disponible"
    assert "non enregistré" in result["content"][0]["text"]
    assert store.runs.list(project_id) == []


def test_final_is_persisted_with_the_branch_seed(store: ProjectStore) -> None:
    project_id, scenario_id = _project(store)
    server = McpServer(tools=TOOLS)
    refused = _call(server, "run_simulation", {"projectId": project_id, "seed": 3})
    assert refused["isError"] is True

    result = _call(server, "run_simulation", {"projectId": project_id}, request_id=2)
    data = result["structuredContent"]
    assert data["run"]["persisted"] is True
    assert data["run"]["seed"] == gateway_compute.DEFAULT_SEED
    assert data["run"]["scenarioId"] == scenario_id
    runs = store.runs.list(project_id)
    assert [run.id for run in runs] == [data["run"]["runId"]]
    assert runs[0].quality == "final"
    assert "graine 42" in result["content"][0]["text"]


def test_a_final_run_notifies_the_app_after_the_write(store: ProjectStore) -> None:
    project_id, scenario_id = _project(store)
    server = McpServer(tools=TOOLS)
    seen: list[tuple[str, dict[str, Any], int]] = []

    def notify(method: str, params: dict[str, Any]) -> None:
        seen.append((method, params, len(store.runs.list(project_id))))
        raise RuntimeError("interface fermée")

    def run(**arguments: Any) -> dict[str, Any]:
        reply = server.handle(
            {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {
                "name": "run_simulation", "arguments": {"projectId": project_id, **arguments}}},
            client="claude-code", connection_id="c1", notify_app=notify)
        return reply["result"]

    run(quality="draft")
    assert seen == [], "un draft n'écrit rien"
    result = run()
    assert result.get("isError") is not True
    assert seen == [("gateway.project.changed", {
        "projectId": project_id, "change": "run", "client": "claude-code",
        "scenarioId": scenario_id, "runId": result["structuredContent"]["run"]["runId"],
    }, 1)]


def test_a_run_on_an_agent_branch_is_not_shown_as_the_default_branch(
        store: ProjectStore) -> None:
    project_id, scenario_id = _project(store)
    server = McpServer(tools=TOOLS)
    branch = project_service.branch_scenario(
        store, {"projectId": project_id, "scenarioId": scenario_id, "label": "agent/test/1"}
    )["scenario"]
    _call(server, "run_simulation", {"projectId": project_id, "scenarioId": branch["id"]})
    assert project_service.data(store, {"projectId": project_id})["run"] is None
    own = _call(server, "run_simulation", {"projectId": project_id}, request_id=2)
    _call(server, "run_simulation", {"projectId": project_id, "scenarioId": branch["id"]},
          request_id=3)
    shown = project_service.data(store, {"projectId": project_id})["run"]
    assert shown["id"] == own["structuredContent"]["run"]["runId"]


def test_a_second_external_computation_is_refused(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    with gateway_compute._exclusive():
        result = _call(McpServer(tools=TOOLS), "run_simulation",
                       {"projectId": project_id, "quality": "draft"})
    assert result["isError"] is True
    assert "déjà en cours" in result["content"][0]["text"]


def test_final_waits_for_the_internal_agent(store: ProjectStore,
                                            monkeypatch: pytest.MonkeyPatch) -> None:
    project_id, _ = _project(store)
    monkeypatch.setattr(agent_service, "turn_running", lambda _project_id: True)
    result = _call(McpServer(tools=TOOLS), "run_simulation", {"projectId": project_id})
    assert result["isError"] is True
    assert store.runs.list(project_id) == []


def test_cancellation_from_the_agent_persists_nothing(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    server = McpServer(tools=TOOLS)
    sent: list[dict[str, Any]] = []

    def outbound(message: dict[str, Any]) -> None:
        sent.append(message)
        server.handle({"jsonrpc": "2.0", "method": "notifications/cancelled",
                       "params": {"requestId": 7, "reason": "test"}}, connection_id="c1")

    reply = _call(server, "run_simulation", {"projectId": project_id}, request_id=7,
                  outbound=outbound, progress="p1")
    assert reply is None
    assert sent and sent[0]["method"] == "notifications/progress"
    assert sent[0]["params"]["progressToken"] == "p1"
    assert store.runs.list(project_id) == []
    assert server.journal()[0]["outcome"] == "annulé"
    assert not gateway_compute._compute_lock.locked()


def test_closing_the_connection_cancels_its_computation(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    server = McpServer(tools=TOOLS)
    cancelled: list[int] = []

    def outbound(_message: dict[str, Any]) -> None:
        cancelled.append(server.disconnect("c9"))

    reply = _call(server, "run_simulation", {"projectId": project_id}, connection="c9",
                  outbound=outbound, progress=1)
    assert reply is None
    assert cancelled[0] == 1
    assert store.runs.list(project_id) == []


def test_unreachable_goal_returns_the_best_compromise(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    result = _call(McpServer(tools=TOOLS), "goal_seek", {
        "projectId": project_id, "metric": "profit_p50", "comparator": ">=",
        "target": 1e15, "lever": {"key": "unit_price", "minimum": 15, "maximum": 25},
        "maxEvaluations": 5,
    })
    data = result["structuredContent"]
    assert data["status"] == "non atteint"
    assert "unit_price" in data["best"]
    assert "meilleur compromis" in data["notice"]


def test_goal_seek_rejects_an_unknown_lever(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    result = _call(McpServer(tools=TOOLS), "goal_seek", {
        "projectId": project_id, "metric": "profit_p50", "comparator": ">=", "target": 0,
        "lever": {"key": "inconnu", "minimum": 1, "maximum": 2},
    })
    assert result["isError"] is True


def test_sensitivity_returns_an_engine_grid(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    result = _call(McpServer(tools=TOOLS), "sensitivity", {
        "projectId": project_id, "metric": "profit_p50",
        "axisX": {"key": "unit_price", "minimum": 15, "maximum": 25},
        "axisY": {"key": "demand_mean_monthly", "minimum": 50, "maximum": 150},
        "grid": 3, "runs": 50,
    })
    data = result["structuredContent"]
    assert len(data["p50"]) == 3 and len(data["p50"][0]) == 3
    assert data["axisX"]["key"] == "unit_price"
    assert store.runs.list(project_id) == []


def test_engine_refusals_are_explained_to_the_agent(store: ProjectStore) -> None:
    project_id = store.create_project("Boutique").id
    payload = Scenario.model_validate(SCENARIO).model_dump(by_alias=True, mode="json")
    price = payload["assumptions"]["unit_price"]
    payload["assumptions"]["unit_price"] = {
        **price, "min": price["value"] - 1, "max": price["value"] + 1, "distribution": None}
    store.scenarios.add(project_id, "Base", payload["model"], payload)
    result = _call(McpServer(tools=TOOLS), "sensitivity", {
        "projectId": project_id, "metric": "profit_p50",
        "axisX": {"key": "unit_price", "minimum": 1, "maximum": price["value"]},
        "axisY": {"key": "demand_mean_monthly", "minimum": 50, "maximum": 150},
        "grid": 3, "runs": 50,
    })
    assert result["isError"] is True
    assert "inférieur à la borne" in result["content"][0]["text"]


def test_compare_warns_when_seeds_differ(store: ProjectStore) -> None:
    project_id = store.create_project("Comparaison").id
    first = _final_run(store, project_id, seed=7)
    second = _final_run(store, project_id, seed=8)
    data = _call(McpServer(tools=TOOLS), "compare_runs",
                 {"projectId": project_id, "runIdA": first, "runIdB": second})[
        "structuredContent"]
    assert data["sameSeed"] is False
    assert data["comparable"] is False
    assert any("graines" in warning for warning in data["warnings"])
    assert data["profit"]["p50"]["status"] == "disponible"


def test_compare_warns_when_models_differ(store: ProjectStore) -> None:
    project_id = store.create_project("Comparaison").id
    first = _final_run(store, project_id, seed=7)
    second = _final_run(store, project_id, seed=7)
    run = store.runs.get(second)
    assert run is not None and run.result is not None
    other = store.runs.add(project_id, run.engine_version, run.runs, run.summary, seed=run.seed,
                           result={**run.result, "model": "service"}, quality="final")
    data = _call(McpServer(tools=TOOLS), "compare_runs",
                 {"projectId": project_id, "runIdA": first, "runIdB": other.id})[
        "structuredContent"]
    assert data["sameModel"] is False and data["comparable"] is False
    assert any("modèles de calcul" in warning for warning in data["warnings"])


def test_calls_are_rate_limited(store: ProjectStore) -> None:
    now = [0.0]
    server = McpServer(tools=TOOLS, clock=lambda: now[0])
    for index in range(RATE_LIMIT_CALLS):
        assert _call(server, "list_templates", {}, request_id=index)["isError"] is False
    limited = _call(server, "list_templates", {}, request_id="x")
    assert limited["isError"] is True
    now[0] = 61.0
    assert _call(server, "list_templates", {}, request_id="y")["isError"] is False
