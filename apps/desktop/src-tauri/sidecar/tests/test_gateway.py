from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest
from test_rpc import SidecarProcess

from sidecar import gateway_service
from sidecar.mcp_server import (
    INVALID_PARAMS,
    LATEST_MCP_VERSION,
    METHOD_NOT_FOUND,
    CallContext,
    McpServer,
    Tool,
    ToolError,
)


@pytest.fixture
def process(tmp_path: Path):
    running = SidecarProcess(tmp_path / "data")
    try:
        yield running
    finally:
        running.close()


def _request(method: str, params: dict[str, Any] | None = None, request_id: int = 1):
    return {"jsonrpc": "2.0", "id": request_id, "method": method, "params": params or {}}


def _echo_tool(**overrides: Any) -> Tool:
    def handler(arguments: dict[str, Any], _context: Any = None) -> dict[str, Any]:
        if arguments.get("fail"):
            raise ToolError("échec demandé")
        if arguments.get("crash"):
            raise RuntimeError("/home/secret/chemin")
        return {"echo": arguments.get("text", "")}

    options: dict[str, Any] = {
        "name": "echo",
        "title": "Écho",
        "description": "Renvoie le texte reçu.",
        "input_schema": {"type": "object", "properties": {"text": {"type": "string"}}},
        "handler": handler,
    }
    options.update(overrides)
    return Tool(**options)


def test_initialize_negotiates_a_supported_version() -> None:
    server = McpServer(version="1.2.3")
    reply = server.handle(_request("initialize", {"protocolVersion": "2025-06-18"}))
    assert reply["result"]["protocolVersion"] == "2025-06-18"
    assert reply["result"]["serverInfo"]["version"] == "1.2.3"
    assert "moteur" in reply["result"]["instructions"]


def test_initialize_falls_back_to_the_latest_version() -> None:
    reply = McpServer().handle(_request("initialize", {"protocolVersion": "2024-01-01"}))
    assert reply["result"]["protocolVersion"] == LATEST_MCP_VERSION


def test_stateless_request_with_unknown_version_is_refused() -> None:
    reply = McpServer().handle(
        _request("tools/list", {"_meta": {"io.modelcontextprotocol/protocolVersion": "1999"}})
    )
    assert reply["error"]["code"] == INVALID_PARAMS
    assert LATEST_MCP_VERSION in reply["error"]["data"]["supported"]


def test_notifications_and_client_responses_get_no_reply() -> None:
    server = McpServer()
    assert server.handle({"jsonrpc": "2.0", "method": "notifications/initialized"}) is None
    assert server.handle({"jsonrpc": "2.0", "id": 4, "result": {}}) is None


def test_unknown_method_and_invalid_message() -> None:
    server = McpServer()
    assert server.handle(_request("resources/list"))["error"]["code"] == METHOD_NOT_FOUND
    assert server.handle({"id": 1, "method": "ping"})["error"]["code"] == -32600


def test_tools_list_describes_annotations() -> None:
    reply = McpServer(tools=(_echo_tool(),)).handle(_request("tools/list"))
    (tool,) = reply["result"]["tools"]
    assert tool["name"] == "echo"
    assert tool["annotations"]["readOnlyHint"] is True
    assert tool["annotations"]["destructiveHint"] is False


def test_duplicate_tool_names_are_rejected() -> None:
    with pytest.raises(ValueError):
        McpServer(tools=(_echo_tool(), _echo_tool()))


def test_tool_call_returns_structured_content_and_journal() -> None:
    server = McpServer(tools=(_echo_tool(),))
    reply = server.handle(
        _request("tools/call", {"name": "echo", "arguments": {"text": "salut"}}),
        client="Claude Code",
    )
    assert reply["result"]["structuredContent"] == {"echo": "salut"}
    assert reply["result"]["isError"] is False
    (entry,) = server.journal()
    assert entry["client"] == "Claude Code"
    assert entry["outcome"] == "ok"
    assert "salut" not in str(entry)


def test_tool_errors_are_results_and_hide_internal_details() -> None:
    server = McpServer(tools=(_echo_tool(),))
    failed = server.handle(_request("tools/call", {"name": "echo", "arguments": {"fail": True}}))
    assert failed["result"]["isError"] is True
    crashed = server.handle(_request("tools/call", {"name": "echo", "arguments": {"crash": True}}))
    assert crashed["result"]["isError"] is True
    assert "/home" not in str(crashed)


def test_unknown_tool_is_an_error() -> None:
    reply = McpServer().handle(_request("tools/call", {"name": "delete_everything"}))
    assert reply["error"]["code"] == INVALID_PARAMS


def test_a_tool_without_approval_cannot_be_asked() -> None:
    server = McpServer(tools=(_echo_tool(default_permission="ask"),))
    reply = server.handle(_request("tools/call", {"name": "echo", "arguments": {}}))
    assert reply["result"]["isError"] is True
    assert server.journal()[0]["decision"] == "ask"


def test_only_a_user_rule_lifts_a_validation_and_nothing_enables_deny() -> None:
    seen: list[bool] = []

    def handler(_arguments: dict[str, Any], context: CallContext) -> dict[str, Any]:
        seen.append(context.approval_required)
        return {"ok": True}

    tool = Tool(name="propose", title="P", description="P", input_schema={"type": "object"},
                handler=handler, default_permission="ask", approval=True)
    rules: dict[str, str | None] = {"rule": None}
    server = McpServer(tools=(tool,), permission_for=lambda _tool, _client: rules["rule"])
    call = _request("tools/call", {"name": "propose", "arguments": {}})
    server.handle(call)
    rules["rule"] = "allow"
    server.handle(call)
    assert seen == [True, False]

    locked = McpServer(tools=(_echo_tool(default_permission="deny"),),
                       permission_for=lambda _tool, _client: "allow")
    reply = locked.handle(_request("tools/call", {"name": "echo", "arguments": {}}))
    assert reply["result"]["isError"] is True


def test_denied_tool_is_refused() -> None:
    server = McpServer(tools=(_echo_tool(),), permission_for=lambda _tool, _client: "deny")
    reply = server.handle(_request("tools/call", {"name": "echo", "arguments": {}}))
    assert reply["result"]["isError"] is True
    assert "désactivé" in reply["result"]["content"][0]["text"]


def test_settings_default_to_disabled(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SEE_DATA_DIR", str(tmp_path))
    assert gateway_service.read_settings() == {"enabled": False}
    gateway_service.write_settings(True)
    assert gateway_service.read_settings() == {"enabled": True}
    (tmp_path / gateway_service.SETTINGS_FILE).write_text("{oops", encoding="utf-8")
    assert gateway_service.read_settings() == {"enabled": False}


def test_rpc_gateway_is_disabled_by_default(process: SidecarProcess) -> None:
    status = process.call("gateway.status")["result"]
    assert status["enabled"] is False
    assert LATEST_MCP_VERSION in status["mcpVersions"]

    reply = process.call(
        "gateway.message",
        {"connectionId": "c1", "client": "test", "message": _request("tools/list", request_id=9)},
    )["result"]["reply"]
    assert reply["id"] == 9
    assert "désactivée" in reply["error"]["message"]


def test_rpc_gateway_relays_mcp_once_enabled(process: SidecarProcess) -> None:
    assert process.call("gateway.settings.set", {"enabled": True})["result"] == {"enabled": True}
    reply = process.call(
        "gateway.message",
        {"connectionId": "c1", "client": "test",
         "message": _request("initialize", {"protocolVersion": LATEST_MCP_VERSION})},
        request_id=2,
    )["result"]["reply"]
    assert reply["result"]["serverInfo"]["name"] == "see-the-future"

    tools = process.call(
        "gateway.message",
        {"connectionId": "c1", "message": _request("tools/list")},
        request_id=3,
    )["result"]["reply"]
    assert len(tools["result"]["tools"]) == 16


def test_rpc_gateway_validates_params(process: SidecarProcess) -> None:
    assert process.call("gateway.message", {"message": {}})["error"]["code"] == INVALID_PARAMS
    assert process.call("gateway.settings.set", {"enabled": "oui"}, request_id=2)["error"][
        "code"
    ] == INVALID_PARAMS


def test_rpc_gateway_reads_projects_from_a_worker(process: SidecarProcess) -> None:
    process.call("gateway.settings.set", {"enabled": True})
    created = process.call("project.create", {"name": "Via agent"}, request_id=2)["result"]
    reply = process.call(
        "gateway.message",
        {"connectionId": "c1", "client": "codex",
         "message": _request("tools/call", {"name": "list_projects", "arguments": {}})},
        request_id=3,
    )["result"]["reply"]
    projects = reply["result"]["structuredContent"]["projects"]
    assert [item["projectId"] for item in projects] == [created["project"]["id"]]
    assert projects[0]["userText"]["name"] == "Via agent"


def test_rpc_gateway_disconnect_and_notifications(process: SidecarProcess) -> None:
    process.call("gateway.settings.set", {"enabled": True})
    assert process.call("gateway.disconnect", {"connectionId": "c1"}, request_id=2)[
        "result"] == {"cancelled": 0}
    reply = process.call(
        "gateway.message",
        {"connectionId": "c1", "message": {"jsonrpc": "2.0", "method": "notifications/cancelled",
                                           "params": {"requestId": 4}}},
        request_id=3,
    )
    assert reply["result"] == {"reply": None}
    assert process.call("gateway.disconnect", {}, request_id=4)["error"]["code"] == INVALID_PARAMS


def test_tool_errors_carry_a_stable_code() -> None:
    def fail(_arguments: dict[str, Any], _context: CallContext) -> dict[str, Any]:
        raise ToolError("arguments invalides : x", outcome="arguments invalides")

    server = McpServer(tools=(
        Tool(name="bad", title="B", description="B", input_schema={"type": "object"},
             handler=fail),
        _echo_tool(),
    ), permission_for=lambda tool, _client: "deny" if tool == "echo" else None)
    invalid = server.handle(_request("tools/call", {"name": "bad", "arguments": {}}))["result"]
    denied = server.handle(_request("tools/call", {"name": "echo", "arguments": {}}))["result"]
    assert invalid["structuredContent"]["error"]["code"] == "invalid_arguments"
    assert denied["structuredContent"]["error"]["code"] == "denied"
    assert invalid["isError"] and denied["isError"]
