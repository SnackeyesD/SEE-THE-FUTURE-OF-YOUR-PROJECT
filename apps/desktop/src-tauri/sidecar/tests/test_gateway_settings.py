"""Phase V4 06 : règles par outil, exceptions par client et journal."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from see_storage import GATEWAY_ALL_CLIENTS, ProjectStore
from test_gateway_compute import _project

from sidecar import gateway_service, storage_service
from sidecar.mcp_server import McpServer


@pytest.fixture
def store(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[ProjectStore]:
    monkeypatch.setenv("SEE_DATA_DIR", str(tmp_path / "data"))
    storage_service.close_store()
    storage_service.bind_owner_thread(None)
    yield storage_service.get_store()
    storage_service.close_store()


def _server() -> McpServer:
    return McpServer(
        tools=gateway_service.catalog(),
        permission_for=gateway_service._stored_permission,
        journal_sink=gateway_service._persist_journal,
    )


def _call(server: McpServer, client: str, name: str, arguments: dict[str, Any]) -> Any:
    return server.handle(
        {"jsonrpc": "2.0", "id": 1, "method": "tools/call",
         "params": {"name": name, "arguments": arguments}},
        client=client, connection_id="c1",
    )["result"]


def test_tools_list_defaults_and_common_rules(store: ProjectStore) -> None:
    tools = {tool["name"]: tool for tool in gateway_service.tools()["tools"]}
    assert len(tools) == 21
    assert tools["list_projects"]["defaultPermission"] == "allow"
    assert tools["list_projects"]["approval"] is False
    assert tools["propose_events"]["defaultPermission"] == "ask"
    assert tools["propose_events"]["approval"] is True
    assert all(tool["rule"] is None for tool in tools.values())

    gateway_service.permission_set(GATEWAY_ALL_CLIENTS, "run_simulation", "deny")
    tools = {tool["name"]: tool for tool in gateway_service.tools()["tools"]}
    assert tools["run_simulation"]["rule"] == "deny"


def test_a_rule_change_applies_to_the_next_call(store: ProjectStore) -> None:
    server = _server()
    assert _call(server, "codex", "list_projects", {})["isError"] is False

    gateway_service.permission_set(GATEWAY_ALL_CLIENTS, "list_projects", "deny")
    refused = _call(server, "codex", "list_projects", {})
    assert refused["isError"] is True
    assert "désactivé" in refused["content"][0]["text"]

    gateway_service.permission_set("codex", "list_projects", "allow")
    assert _call(server, "codex", "list_projects", {})["isError"] is False
    assert _call(server, "claude", "list_projects", {})["isError"] is True

    assert gateway_service.permission_reset() == {"reset": 1}
    assert _call(server, "claude", "list_projects", {})["isError"] is False


def test_invalid_rules_are_rejected(store: ProjectStore) -> None:
    with pytest.raises(gateway_service.GatewayRuleError):
        gateway_service.permission_set(GATEWAY_ALL_CLIENTS, "list_projects", "ask")
    with pytest.raises(gateway_service.GatewayRuleError):
        gateway_service.permission_set(GATEWAY_ALL_CLIENTS, "delete_everything", "allow")
    with pytest.raises(gateway_service.GatewayRuleError):
        gateway_service.permission_set(GATEWAY_ALL_CLIENTS, "run_simulation", "maybe")
    assert store.gateway_permissions.list() == []


def test_journal_holds_no_arguments_and_can_be_filtered_and_cleared(
    store: ProjectStore,
) -> None:
    project_id, _ = _project(store)
    server = _server()
    _call(server, "codex", "get_project", {"projectId": project_id})
    _call(server, "claude", "list_projects", {})

    journal = gateway_service.journal_list()
    assert journal["clients"] == ["claude", "codex"]
    assert [entry["tool"] for entry in journal["entries"]] == ["list_projects", "get_project"]
    for entry in journal["entries"]:
        assert set(entry) == {"at", "client", "tool", "decision", "outcome", "durationMs"}
        assert project_id not in str(entry)

    only_codex = gateway_service.journal_list(client="codex")["entries"]
    assert [entry["client"] for entry in only_codex] == ["codex"]
    assert gateway_service.journal_clear() == {"cleared": 2}
    assert gateway_service.journal_list() == {"entries": [], "clients": []}
