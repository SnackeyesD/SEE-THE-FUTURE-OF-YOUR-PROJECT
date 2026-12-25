"""Phase V4 05 : propositions d'agents externes validées dans l'application."""

from __future__ import annotations

import math
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest
from engine import Scenario, SimulationConfig, simulate
from engine.models.base import COMMON_OPTIONS
from see_storage import AGENT_BRANCH_PREFIX, ProjectStore
from test_gateway_compute import _project
from test_gateway_tools import _final_run

from sidecar import (
    agent_service,
    gateway_proposals,
    gateway_service,
    gateway_tools,
    language,
    project_service,
    storage_service,
)
from sidecar.mcp_server import McpServer, ToolError

UNTOUCHED_TABLES = {"gateway_journal", "schema_migrations", "sqlite_sequence"}
TEMPLATE_ID = "retail-depot-brazzaville"


@pytest.fixture
def store(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[ProjectStore]:
    monkeypatch.setenv("SEE_DATA_DIR", str(tmp_path / "data"))
    storage_service.close_store()
    storage_service.bind_owner_thread(None)
    yield storage_service.get_store()
    storage_service.close_store()


def _server() -> McpServer:
    return McpServer(
        tools=gateway_proposals.PROPOSAL_TOOLS,
        permission_for=gateway_service._stored_permission,
        journal_sink=gateway_service._persist_journal,
    )


def _rows(store: ProjectStore) -> dict[str, int]:
    tables = [row[0] for row in store.db.conn.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table'")]
    return {table: store.db.conn.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
            for table in tables if table not in UNTOUCHED_TABLES}


class App:
    """Application simulée : répond à chaque demande de validation."""

    def __init__(self, decision: str | None, *, remember: bool = False,
                 during: Callable[[], None] | None = None) -> None:
        self.decision = decision
        self.remember = remember
        self.during = during
        self.events: list[tuple[str, dict[str, Any]]] = []

    def __call__(self, method: str, params: dict[str, Any]) -> None:
        self.events.append((method, params))
        if method != "gateway.approval.request":
            return
        if self.during is not None:
            self.during()
        if self.decision is not None:
            assert gateway_proposals.broker.respond(params["approvalId"], self.decision,
                                                    self.remember)

    def requests(self) -> list[dict[str, Any]]:
        return [params for method, params in self.events if method == "gateway.approval.request"]

    def closed(self) -> list[str]:
        return [params["reason"] for method, params in self.events
                if method == "gateway.approval.closed"]


def _call(server: McpServer, name: str, arguments: dict[str, Any], app: App, *,
          request_id: Any = 1) -> Any:
    reply = server.handle(
        {"jsonrpc": "2.0", "id": request_id, "method": "tools/call",
         "params": {"name": name, "arguments": arguments}},
        client="Claude Code", connection_id="c1", notify_app=app,
    )
    return None if reply is None else reply["result"]


def _raise_price(project_id: str) -> dict[str, Any]:
    return {"projectId": project_id,
            "changes": {"unit_price": {"value": 22, "min": 15, "max": 25}}}


def test_accepted_proposal_creates_an_agent_branch(store: ProjectStore) -> None:
    project_id, source_id = _project(store)
    app = App("accept")
    result = _call(_server(), "propose_hypotheses", _raise_price(project_id), app)

    assert result["isError"] is False
    data = result["structuredContent"]
    assert data["status"] == "accepté" and data["activeBranchUnchanged"] is True
    request = app.requests()[0]
    assert request["kind"] == "scenario" and request["client"] == "Claude Code"
    assert request["before"]["assumptions"]["unit_price"]["value"] == 20
    assert request["after"]["assumptions"]["unit_price"]["value"] == 22
    assert app.closed() == ["accepted"]

    branch = store.scenarios.get(data["branch"]["id"])
    assert branch is not None and branch.parent_id == source_id
    assert branch.branch_label.startswith(f"{AGENT_BRANCH_PREFIX}claude-code/")
    assert branch.scenario["assumptions"]["unit_price"]["value"] == 22
    assert store.scenarios.get(source_id).scenario["assumptions"]["unit_price"]["value"] == 20
    assert store.scenarios.default(project_id).id == source_id
    assert store.gateway_journal.list()[0]["outcome"] == "ok"


def test_refusal_writes_nothing_to_the_project(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    before = _rows(store)
    app = App("refuse")
    result = _call(_server(), "propose_hypotheses", _raise_price(project_id), app)

    assert result["isError"] is True
    assert "refusée" in result["content"][0]["text"]
    assert _rows(store) == before
    assert app.closed() == ["refused"]
    entry = store.gateway_journal.list()[0]
    assert (entry["tool"], entry["decision"], entry["outcome"]) == (
        "propose_hypotheses", "ask", "refusé")


def test_timeout_is_a_refusal(store: ProjectStore, monkeypatch: pytest.MonkeyPatch) -> None:
    project_id, _ = _project(store)
    monkeypatch.setattr(gateway_proposals.broker, "timeout", 0.3)
    before = _rows(store)
    app = App(None)
    result = _call(_server(), "propose_hypotheses", _raise_price(project_id), app)

    assert result["isError"] is True
    assert _rows(store) == before
    assert app.closed() == ["timeout"]
    assert store.gateway_journal.list()[0]["outcome"] == "délai dépassé"
    assert gateway_proposals.broker.pending() == []


def test_invalid_hypothesis_fails_before_any_window(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    app = App("accept")
    out_of_bounds = _call(_server(), "propose_hypotheses",
                          {"projectId": project_id, "changes": {"loss_rate": {"value": 3}}}, app)
    unknown = _call(_server(), "propose_hypotheses",
                    {"projectId": project_id, "changes": {"made_up": {"value": 1}}}, app)
    no_op = _call(_server(), "propose_hypotheses",
                  {"projectId": project_id, "changes": {"unit_cost": {"value": 8}}}, app)

    assert out_of_bounds["isError"] and "invalide" in out_of_bounds["content"][0]["text"]
    assert unknown["isError"] and "made_up" in unknown["content"][0]["text"]
    assert no_op["isError"] and "ne change rien" in no_op["content"][0]["text"]
    assert app.events == []


def test_proposal_is_refused_while_the_internal_agent_runs(
    store: ProjectStore, monkeypatch: pytest.MonkeyPatch
) -> None:
    project_id, _ = _project(store)
    monkeypatch.setattr(agent_service, "turn_running", lambda _project_id: True)
    app = App("accept")
    result = _call(_server(), "propose_hypotheses", _raise_price(project_id), app)
    assert result["isError"] is True
    assert "agent_busy" in result["content"][0]["text"]
    assert app.events == []


def test_always_allow_is_remembered_and_revocable(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    server = _server()
    _call(server, "propose_hypotheses", _raise_price(project_id), App("accept", remember=True))
    assert store.gateway_permissions.get("Claude Code", "propose_hypotheses") == "allow"

    silent = App("refuse")
    second = _call(server, "propose_hypotheses",
                   {"projectId": project_id, "changes": {"unit_cost": {"value": 9}}}, silent,
                   request_id=2)
    assert second["isError"] is False
    assert silent.requests() == []
    assert [method for method, _ in silent.events] == ["gateway.project.changed"]

    assert gateway_service.permission_revoke("Claude Code", "propose_hypotheses") == {
        "revoked": True}
    asked = App("refuse")
    third = _call(server, "propose_hypotheses",
                  {"projectId": project_id, "changes": {"unit_cost": {"value": 10}}}, asked,
                  request_id=3)
    assert third["isError"] is True and len(asked.requests()) == 1


def test_remember_on_refusal_stores_nothing(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    _call(_server(), "propose_hypotheses", _raise_price(project_id),
          App("refuse", remember=True))
    assert store.gateway_permissions.list() == []


def test_events_are_validated_against_the_catalogue(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    event = {"id": "pic", "type": "demand_peak", "startMonth": 2, "durationMonths": 2,
             "target": "demand_mean_monthly", "mode": "multiplicative",
             "magnitude": {"kind": "triangular", "low": 1.1, "mode": 1.2, "high": 1.4}}
    app = App("accept")
    bad_target = _call(_server(), "propose_events",
                       {"projectId": project_id, "add": [{**event, "target": "unit_cost"}]}, app)
    beyond_horizon = _call(_server(), "propose_events",
                           {"projectId": project_id, "add": [{**event, "startMonth": 6}]}, app)
    assert bad_target["isError"] and beyond_horizon["isError"]
    assert app.events == []

    added = _call(_server(), "propose_events", {"projectId": project_id, "add": [event]}, app)
    branch_id = added["structuredContent"]["branch"]["id"]
    assert [item["id"] for item in store.scenarios.get(branch_id).scenario["events"]] == ["pic"]

    removed = _call(_server(), "propose_events",
                    {"projectId": project_id, "scenarioId": branch_id, "remove": ["pic"]}, app,
                    request_id=2)
    new_branch = store.scenarios.get(removed["structuredContent"]["branch"]["id"])
    assert new_branch.scenario.get("events", []) == []
    assert new_branch.parent_id == branch_id


def test_create_project_from_template(store: ProjectStore) -> None:
    before = len(store.projects.list())
    refused = _call(_server(), "create_project_from_template",
                    {"templateId": TEMPLATE_ID, "name": "Dépôt test"}, App("refuse"))
    assert refused["isError"] is True and len(store.projects.list()) == before

    unknown = App("accept")
    missing = _call(_server(), "create_project_from_template", {"templateId": "nope"}, unknown)
    assert missing["isError"] is True and unknown.events == []

    app = App("accept")
    created = _call(_server(), "create_project_from_template",
                    {"templateId": TEMPLATE_ID, "name": "Dépôt test"}, app, request_id=2)
    project = store.projects.require(created["structuredContent"]["projectId"])
    assert project.name == "Dépôt test"
    assert app.requests()[0]["kind"] == "project"


def test_an_idea_becomes_a_project_with_a_draft_brief(store: ProjectStore) -> None:
    app = App("accept")
    created = _call(_server(), "create_project",
                    {"name": " Dépôt de boissons ", "currency": "XOF", "sector": "retail"}, app)
    project_id = created["structuredContent"]["projectId"]
    project = store.projects.require(project_id)
    assert (project.name, project.currency, project.sector) == (
        "Dépôt de boissons", "XOF", "retail")
    assert store.scenarios.list(project_id) == []
    assert app.requests()[0]["kind"] == "project"
    assert ("gateway.project.changed", {"projectId": project_id, "change": "project",
                                        "client": "Claude Code"}) in app.events

    app = App("accept")
    first = _call(_server(), "propose_brief", {
        "projectId": project_id, "problem": "Clé sk-test-1234567890abcdef dans le texte",
        "geography": "Abidjan", "keyAssumptions": ["Demande stable", "  "]}, app, request_id=2)
    data = first["structuredContent"]
    assert (data["briefStatus"], data["briefVersion"]) == ("draft", 1)
    assert data["missingFields"] == ["customer", "valueProposition", "revenueModel",
                                     "costStructure"]
    brief = store.briefs.latest(project_id)
    assert brief is not None and brief.status == "draft"
    assert "sk-test" not in str(brief.content)
    assert brief.content["keyAssumptions"] == ["Demande stable"]
    assert app.requests()[0]["briefBefore"] == {}


def test_brief_proposal_merges_and_keeps_the_validated_version(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    fields = {key: "ok" for key in ("problem", "customer", "valueProposition", "revenueModel",
                                    "costStructure", "geography", "notes")}
    project_service.save_brief(
        store, {"projectId": project_id, "content": fields, "status": "validated"})
    app = App("accept")
    _call(_server(), "propose_brief", {"projectId": project_id, "customer": "Restaurants",
                                       "notes": ""}, app)
    assert app.requests()[0]["briefWasValidated"] is True
    latest, validated = store.briefs.list(project_id)
    assert (latest.status, validated.status) == ("draft", "validated")
    assert latest.content["customer"] == "Restaurants" and latest.content["problem"] == "ok"
    assert "notes" not in latest.content and validated.content["notes"] == "ok"


def test_brief_proposal_rejects_bad_or_stale_input(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    for arguments in ({}, {"unknown": "x"}, {"geography": "x" * 201}, {"currency": "euro"},
                      {"notes": ""}):
        app = App("accept")
        result = _call(_server(), "propose_brief", {"projectId": project_id, **arguments}, app)
        assert result["isError"] is True and app.requests() == [], arguments

    def edit() -> None:
        project_service.save_brief(store, {"projectId": project_id, "status": "draft",
                                           "content": {"problem": "Saisi dans l'app"}})

    stale = _call(_server(), "propose_brief", {"projectId": project_id, "problem": "Agent"},
                  App("accept", during=edit), request_id=2)
    assert stale["isError"] is True
    brief = store.briefs.latest(project_id)
    assert brief is not None and brief.content["problem"] == "Saisi dans l'app"


def test_export_report_never_returns_a_path_or_content(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    app = App("accept")
    no_run = _call(_server(), "export_report", {"projectId": project_id}, app)
    assert no_run["isError"] is True and app.events == []

    run_id = _final_run(store, project_id)
    exported = _call(_server(), "export_report", {"projectId": project_id, "format": "pdf"}, app,
                     request_id=2)
    data = exported["structuredContent"]
    assert data == {"status": "exporté", "format": "pdf", "runId": run_id,
                    "notice": data["notice"]}
    assert app.requests()[0]["runId"] == run_id

    failed = _call(_server(), "export_report", {"projectId": project_id}, App("failed"),
                   request_id=3)
    assert failed["isError"] is True


def test_agent_cancellation_closes_the_window(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    server = _server()
    before = _rows(store)

    def cancel() -> None:
        assert len(gateway_proposals.broker.pending()) == 1
        server.handle({"jsonrpc": "2.0", "method": "notifications/cancelled",
                       "params": {"requestId": 5}}, connection_id="c1")

    app = App(None, during=cancel)
    assert _call(server, "propose_hypotheses", _raise_price(project_id), app,
                 request_id=5) is None
    assert app.closed() == ["cancelled"]
    assert _rows(store) == before
    assert gateway_proposals.broker.respond(app.requests()[0]["approvalId"], "accept") is False


def test_proposal_tools_ask_and_are_not_destructive() -> None:
    described = McpServer(tools=gateway_proposals.PROPOSAL_TOOLS).handle(
        {"jsonrpc": "2.0", "id": 1, "method": "tools/list"})["result"]["tools"]
    assert [tool["name"] for tool in described] == [
        "propose_hypotheses", "propose_events", "create_project", "propose_brief",
        "create_project_from_template", "export_report"]
    for tool in described:
        assert tool["annotations"]["destructiveHint"] is False
        assert tool["annotations"]["readOnlyHint"] is False
    assert all(tool.default_permission == "ask" for tool in gateway_proposals.PROPOSAL_TOOLS)


def _merge(previous: dict[str, Any], **proposal: Any) -> dict[str, Any]:
    return gateway_proposals._merge_hypothesis("unit_price", previous, proposal)


def test_value_alone_moves_the_distribution_and_bounds() -> None:
    previous = {"value": 100, "min": 80, "max": 120, "confidence": 0.8, "source": "Enquête",
                "description": "Prix", "provenance": {"source": "pack"},
                "distribution": {"kind": "normal", "mean": 100, "std": 10}}
    moved = _merge(previous, value=150)
    assert moved == {"value": 150, "min": 120, "max": 180, "description": "Prix",
                     "distribution": {"kind": "normal", "mean": 150, "std": 15}}
    assert previous["distribution"]["mean"] == 100

    triangular = _merge({"value": 10, "distribution": {
        "kind": "triangular", "low": 8, "mode": 10, "high": 14}}, value=5)
    assert triangular["distribution"] == {"kind": "triangular", "low": 4, "mode": 5, "high": 7}
    lognormal = _merge({"value": 10, "distribution": {
        "kind": "lognormal", "mean": 2.0, "sigma": 0.3}}, value=20)
    assert lognormal["distribution"]["mean"] == pytest.approx(2.0 + math.log(2))
    assert lognormal["distribution"]["sigma"] == 0.3
    empirical = _merge({"value": 2, "distribution": {
        "kind": "empirical", "values": [1, 2, 3], "weights": [1, 2, 1]}}, value=4)
    assert empirical["distribution"] == {
        "kind": "empirical", "values": [2, 4, 6], "weights": [1, 2, 1]}


def test_explicit_fields_win_and_zero_needs_a_distribution() -> None:
    law = {"kind": "uniform", "low": 1, "high": 3}
    replaced = _merge({"value": 10, "min": 8, "max": 12, "distribution": {
        "kind": "normal", "mean": 10, "std": 1}}, value=2, distribution=law)
    assert replaced == {"value": 2, "distribution": law}
    unchanged = _merge({"value": 10, "source": "Enquête", "distribution": law},
                       value=10, confidence=0.9)
    assert unchanged["source"] == "Enquête" and unchanged["distribution"] == law
    with pytest.raises(ToolError, match="distribution"):
        _merge({"value": 0, "distribution": {"kind": "normal", "mean": 0, "std": 1}}, value=3)


def test_template_opens_on_its_base_scenario(store: ProjectStore) -> None:
    created = _call(_server(), "create_project_from_template", {"templateId": TEMPLATE_ID},
                    App("accept"))
    project_id = created["structuredContent"]["projectId"]
    default = store.scenarios.default(project_id)
    assert default is not None and default.parent_id is None
    assert len(store.scenarios.list(project_id)) == 2


def _first(project_id: str, **changes: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "initial_cash": {"value": 500_000, "certain": True, "source": "l'utilisateur"},
        "unit_price": {"value": 600,
                       "distribution": {"kind": "triangular", "low": 500, "mode": 600,
                                        "high": 700}},
        "unit_cost": {"value": 450, "confidence": 0.9,
                      "distribution": {"kind": "lognormal", "mean": math.log(450),
                                       "sigma": 0.1}},
        "fixed_costs_monthly": {"value": 150_000, "certain": True},
        "demand_mean_monthly": {"value": 2000,
                                "distribution": {"kind": "uniform", "low": 1500, "high": 2500}},
    }
    merged = {key: value for key, value in {**base, **changes}.items() if value is not None}
    return {"projectId": project_id, "model": "retail_depot",
            "modelReason": "Le projet achète puis revend", "changes": merged}


def _empty_project(store: ProjectStore) -> str:
    project = store.projects.create("Dépôt", currency="XOF")
    store.briefs.add_version(project.id, {"horizonMonths": 24})
    return project.id


def test_first_hypotheses_create_a_simulable_scenario(store: ProjectStore) -> None:
    project_id = _empty_project(store)
    app = App("accept")
    result = _call(_server(), "propose_hypotheses", _first(project_id), app)

    assert result["isError"] is False, result
    data = result["structuredContent"]
    assert data["estimated"] == ["demand_mean_monthly", "fixed_costs_monthly", "unit_cost",
                                 "unit_price"]
    request = app.requests()[0]
    assert request["kind"] == "scenario" and "before" not in request
    record = store.scenarios.default(project_id)
    assert record is not None and record.id == data["branch"]["id"]
    assert record.branch_label.startswith(AGENT_BRANCH_PREFIX) and record.parent_id is None
    assert record.scenario == request["after"]
    assert (record.scenario["currency"], record.scenario["horizonMonths"]) == ("XOF", 24)
    cost = record.scenario["assumptions"]["unit_cost"]
    assert (cost["source"], cost["confidence"]) == (gateway_proposals.AGENT_ESTIMATE, 0.3)
    assert "certain" not in record.scenario["assumptions"]["initial_cash"]

    run = simulate(Scenario.model_validate(record.scenario),
                   SimulationConfig(runs=500, seed=7))
    assert math.isfinite(run.metrics.p50)


@pytest.mark.parametrize(("changes", "message"), [
    ({"unit_cost": None, "initial_cash": None}, "initial_cash (Trésorerie initiale), unit_cost"),
    ({"unit_price": {"value": 600}}, "incertitude non précisée : unit_price"),
    ({"unit_price": {"value": 600, "certain": True,
                     "distribution": {"kind": "normal", "mean": 600, "std": 10}}}, "certaine"),
    ({"unit_price": {"value": 600,
                     "distribution": {"kind": "uniform", "low": 50, "high": 60}}}, "hors de"),
    ({"unit_price": {"value": 600, "distribution": {"kind": "lognormal", "mean": 600,
                                                    "sigma": 0.1}}}, "ln(value)"),
    ({"unit_price": {"value": 600, "distribution": {"kind": "normal", "mean": 600}}}, "std"),
    ({"surprise": {"value": 1, "certain": True}}, "surprise"),
])
def test_first_hypotheses_reject_incomplete_input(store: ProjectStore, changes: dict[str, Any],
                                                  message: str) -> None:
    project_id = _empty_project(store)
    before = _rows(store)
    app = App("accept")
    result = _call(_server(), "propose_hypotheses", _first(project_id, **changes), app)
    assert result["isError"] is True and message in result["content"][0]["text"]
    assert app.requests() == [] and _rows(store) == before


def test_first_hypotheses_need_a_model_and_an_empty_project(store: ProjectStore) -> None:
    project_id = _empty_project(store)
    arguments = _first(project_id)
    del arguments["model"]
    refused = _call(_server(), "propose_hypotheses", arguments, App("accept"))
    assert "retail_depot" in refused["content"][0]["text"]

    def user_saves() -> None:
        store.scenarios.add(project_id, "À moi", "retail_depot", {"name": "À moi"})

    late = _call(_server(), "propose_hypotheses", _first(project_id),
                 App("accept", during=user_saves))
    assert late["isError"] is True and "pendant la validation" in late["content"][0]["text"]
    assert [item.name for item in store.scenarios.list(project_id)] == ["À moi"]


def test_list_models_matches_the_engine() -> None:
    listing = gateway_tools.list_models({})
    specs = {item["key"]: item for item in listing["models"][0]["inputs"]}
    assert {key for key, item in specs.items() if item["required"]} == {
        "initial_cash", "unit_price", "unit_cost", "fixed_costs_monthly", "demand_mean_monthly"}
    assert specs["loss_rate"]["default"] == 0.02 and "FCFA" not in str(listing)
    assert specs["unit_price"]["unit"] == "devise du projet/unité"
    assert "demand_mean_monthly" in listing["models"][0]["eventTargets"]
    service = next(item for item in listing["models"] if item["name"] == "service")
    options = {item["key"] for item in service["inputs"] if item["commonOption"]}
    assert options == {spec.key for spec in COMMON_OPTIONS}
    loan = next(item for item in service["inputs"] if item["key"] == "loan_amount")
    assert loan["requires"] == ["loan_annual_rate", "loan_months"]
    assert "requires" not in next(i for i in service["inputs"] if i["key"] == "investment")


def test_financing_figures_come_from_the_engine() -> None:
    values = {"initial_cash": 1_000, "unit_price": 10, "unit_cost": 2, "loss_rate": 0.2,
              "wage_per_post_monthly": 1_000, "fixed_costs_monthly": 500, "staff_count": 1,
              "demand_mean_monthly": 300, "demand_cv": 0, "units_per_day": 25,
              "working_days_monthly": 20, "loan_amount": 1_200, "loan_annual_rate": 0,
              "loan_months": 12}
    result = simulate(Scenario.model_validate({
        "name": "A", "model": "production", "currency": "EUR", "horizonMonths": 2,
        "assumptions": {key: {"value": value} for key, value in values.items()},
    }), SimulationConfig(runs=20, seed=1))
    figures = gateway_tools.figures(result.metrics.model_dump(by_alias=True), result, "EUR")
    assert figures["financing"]["loanBalanceEnd"]["value"] == pytest.approx(1_000)
    assert figures["financing"]["receivablesEnd"]["value"] is None


def test_list_models_warns_about_an_annual_churn_rate() -> None:
    listing = gateway_tools.list_models({})
    model = next(item for item in listing["models"] if item["name"] == "subscription")
    churn = next(item for item in model["inputs"] if item["key"] == "churn_rate_monthly")
    assert churn["unit"] == "fraction par mois" and churn["warnAbove"] == 0.15
    assert "mensuel" in churn["warning"]
    assert all("warning" not in item for item in model["inputs"] if item is not churn)


def test_subscription_figures_come_from_the_engine() -> None:
    values = {"initial_cash": 1_000, "unit_price": 20, "unit_cost": 5, "acquisition_cost": 30,
              "fixed_costs_monthly": 400, "demand_mean_monthly": 10, "churn_rate_monthly": 0,
              "initial_clients": 100, "demand_cv": 0}
    result = simulate(Scenario.model_validate({
        "name": "A", "model": "subscription", "currency": "USD", "horizonMonths": 2,
        "assumptions": {key: {"value": value} for key, value in values.items()},
    }), SimulationConfig(runs=20, seed=1))
    metrics = result.metrics.model_dump(by_alias=True)
    figures = gateway_tools.figures(metrics, result, "USD")["subscription"]
    assert figures["clientsLastMonth"]["p50"] == pytest.approx(120)
    assert figures["recurringRevenueLastMonth"]["p50"] == pytest.approx(2_400)
    assert figures["acquisitionPaybackMonths"]["value"] == pytest.approx(2)
    assert figures["clientLifetimeMonths"]["value"] is None
    unknown = gateway_tools.figures(metrics, None, "USD")["subscription"]
    assert unknown["clientsLastMonth"]["p50"] is None


def test_later_proposals_keep_the_first_branch_and_the_estimate_label(
    store: ProjectStore,
) -> None:
    project_id = _empty_project(store)
    first = _call(_server(), "propose_hypotheses", _first(project_id),
                  App("accept"))["structuredContent"]["branch"]["id"]
    second = _call(_server(), "propose_hypotheses", {
        "projectId": project_id,
        "changes": {"fixed_costs_monthly": {"value": 200_000, "certain": True,
                                            "confidence": 0.9}},
    }, App("accept"))["structuredContent"]["branch"]["id"]
    costs = store.scenarios.get(second).scenario["assumptions"]["fixed_costs_monthly"]
    assert (costs["source"], costs["confidence"]) == (gateway_proposals.AGENT_ESTIMATE, 0.3)
    assert store.scenarios.default(project_id).id == first


SERVICE = {
    "unit_price": {"value": 1500, "certain": True}, "unit_cost": {"value": 250, "certain": True},
    "wage_per_post_monthly": {"value": 90_000, "certain": True},
    "fixed_costs_monthly": {"value": 180_000, "certain": True},
    "demand_mean_monthly": {"value": 900, "certain": True},
    "staff_count": {"value": 2, "certain": True},
    "services_per_day": {"value": 20, "certain": True},
    "working_days_monthly": {"value": 26, "certain": True},
    "max_occupancy": {"value": 0.8, "certain": True},
}


class Chooser(App):
    """Garde le projet mais choisit un autre modèle dans la fenêtre."""

    def __init__(self, model: str) -> None:
        super().__init__(None)
        self.model = model

    def __call__(self, method: str, params: dict[str, Any]) -> None:
        super().__call__(method, params)
        if method == "gateway.approval.request":
            assert gateway_proposals.broker.respond(params["approvalId"], "refuse",
                                                    model=self.model)


def test_model_and_reason_are_shown_before_the_first_scenario(store: ProjectStore) -> None:
    project_id = _empty_project(store)
    before = _rows(store)
    silent = App("accept")
    arguments = _first(project_id)
    del arguments["modelReason"]
    refused = _call(_server(), "propose_hypotheses", arguments, silent)
    assert "modelReason" in refused["content"][0]["text"] and silent.requests() == []

    app = App("refuse")
    _call(_server(), "propose_hypotheses",
          {**_first(project_id), "modelAlternative": "service"}, app)
    assert app.requests()[0]["modelChoice"] == {
        "model": "retail_depot", "reason": "Le projet achète puis revend",
        "alternative": "service"}
    assert _rows(store) == before


def test_choosing_another_model_writes_nothing_and_tells_the_agent(store: ProjectStore) -> None:
    project_id = _empty_project(store)
    before = _rows(store)
    result = _call(_server(), "propose_hypotheses", _first(project_id), Chooser("service"))
    data = result["structuredContent"]
    assert result["isError"] is False
    assert (data["status"], data["model"]) == ("autre modèle choisi", "service")
    assert "staff_count" in {item["key"] for item in data["requiredInputs"]}
    assert _rows(store) == before
    assert store.gateway_journal.list()[0]["outcome"] == "autre modèle choisi"


def test_changing_model_creates_a_branch_to_complete(store: ProjectStore) -> None:
    project_id = _empty_project(store)
    source = _call(_server(), "propose_hypotheses", _first(project_id),
                   App("accept"))["structuredContent"]["branch"]["id"]
    original = store.scenarios.get(source).scenario
    change = {"projectId": project_id, "model": "service",
              "modelReason": "Le projet vend des prestations"}
    partial = {key: item for key, item in SERVICE.items() if key != "staff_count"}
    missing = _call(_server(), "propose_hypotheses", {**change, "changes": partial}, App("accept"))
    assert "staff_count" in missing["content"][0]["text"]

    app = App("accept")
    result = _call(_server(), "propose_hypotheses", {**change, "changes": SERVICE}, app)
    assert result["isError"] is False, result
    request = app.requests()[0]
    assert request["modelChoice"]["model"] == "service"
    assert request["before"]["model"] == "retail_depot"
    created = store.scenarios.get(result["structuredContent"]["branch"]["id"])
    assert (created.model, created.scenario["model"]) == ("service", "service")
    assert (created.scenario["assumptions"]["initial_cash"]
            == original["assumptions"]["initial_cash"])
    assert store.scenarios.get(source).scenario == original
    assert store.scenarios.default(project_id).id == source


def test_the_approval_title_follows_the_app_language(store: ProjectStore) -> None:
    project_id, _ = _project(store)
    app = App("decline")
    language.set_language("de")
    try:
        _call(_server(), "propose_hypotheses", _raise_price(project_id), app)
    finally:
        language.set_language("fr")
    assert app.requests()[0]["title"].startswith("Neuer Zweig vorgeschlagen")
