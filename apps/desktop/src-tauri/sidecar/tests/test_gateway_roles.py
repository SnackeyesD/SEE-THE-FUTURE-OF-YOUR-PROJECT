"""Phase V4.1 13 : rôles joués par un agent externe (ADR 0025)."""

from __future__ import annotations

import re
from typing import Any

import pytest
from agent_core import ACTOR_ROLES, EXTERNAL_ROLES, PROMPT_VERSION, external_role_prompt

from sidecar import gateway_roles, gateway_service
from sidecar.mcp_server import INVALID_PARAMS, McpServer

INTERNAL_ONLY = ("update_brief", "set_hypotheses", "get_benchmark", "run_custom_script")


def _server() -> McpServer:
    return McpServer(tools=gateway_service.catalog(), prompts=gateway_roles.role_prompts())


def _request(method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
    reply = _server().handle(
        {"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}})
    assert reply is not None
    return reply


@pytest.mark.parametrize("role", [*EXTERNAL_ROLES, *ACTOR_ROLES])
def test_guides_only_name_gateway_tools(role: Any) -> None:
    guide = external_role_prompt(role)
    known = {tool.name for tool in gateway_service.catalog()}
    cited = set(re.findall(r"\b[a-z]+(?:_[a-z]+)+\b", guide))
    assert cited and cited <= known
    assert not any(name in guide for name in INTERNAL_ONLY)
    assert PROMPT_VERSION in guide
    assert "sk-" not in guide and "http" not in guide and "/home" not in guide


def test_prompts_are_declared_listed_and_read() -> None:
    capabilities = _request("initialize", {"protocolVersion": "2025-06-18"})["result"]
    assert capabilities["capabilities"]["prompts"] == {"listChanged": False}
    listed = _request("prompts/list")["result"]["prompts"]
    assert [item["name"] for item in listed] == [*EXTERNAL_ROLES, *ACTOR_ROLES]
    result = _request("prompts/get", {"name": "interviewer",
                                      "arguments": {"request": "un dépôt"}})["result"]
    text = result["messages"][0]["content"]["text"]
    assert text.startswith(external_role_prompt("interviewer"))
    assert text.endswith("Demande de l'utilisateur :\nun dépôt")


def test_stateless_prompt_results_are_complete() -> None:
    meta = {"_meta": {"io.modelcontextprotocol/protocolVersion": "2026-07-28"}}
    listed = _request("prompts/list", meta)["result"]
    assert (listed["resultType"], listed["cacheScope"]) == ("complete", "private")
    assert _request("prompts/get", {"name": "narrator", **meta})["result"][
        "resultType"] == "complete"


@pytest.mark.parametrize("params", [
    {}, {"name": "coder"}, {"name": ["interviewer"]},
    {"name": "narrator", "arguments": []},
    {"name": "narrator", "arguments": {"request": 3}},
    {"name": "narrator", "arguments": {"request": "x" * 4001}},
    {"name": "narrator", "arguments": {"autre": "x"}},
])
def test_invalid_prompt_requests_are_refused(params: dict[str, Any]) -> None:
    assert _request("prompts/get", params)["error"]["code"] == INVALID_PARAMS


def test_role_guide_tool_matches_the_prompt() -> None:
    guide = gateway_roles.get_role_guide({"role": "interviewer"})
    assert guide["guide"] == external_role_prompt("interviewer")
    assert guide["nextRole"] == "modeler"
    assert gateway_roles.get_role_guide({"role": "narrator"})["nextRole"] is None
    assert gateway_roles.get_role_guide({"role": "banker"})["nextRole"] is None


@pytest.mark.parametrize("role", ACTOR_ROLES)
def test_actors_must_object_and_never_invent_a_figure(role: Any) -> None:
    guide = external_role_prompt(role)
    assert "au moins une objection" in guide
    assert "aucun chiffre ni aucune probabilité" in guide
    assert "simulé" in guide
