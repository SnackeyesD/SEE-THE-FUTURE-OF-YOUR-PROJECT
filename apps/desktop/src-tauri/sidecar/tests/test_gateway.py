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
    UI_MIME_TYPE,
    CallContext,
    McpServer,
    Tool,
    ToolError,
    UiResource,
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
    assert reply["error"]["code"] == -32022
    assert reply["error"]["data"]["requested"] == "1999"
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
    assert len(tools["result"]["tools"]) == 20


def test_rpc_gateway_validates_params(process: SidecarProcess) -> None:
    assert process.call("gateway.message", {"message": {}})["error"]["code"] == INVALID_PARAMS
    assert process.call("gateway.settings.set", {"enabled": "oui"}, request_id=2)["error"][
        "code"
    ] == INVALID_PARAMS


def test_rpc_gateway_reads_projects_from_a_worker(process: SidecarProcess) -> None:
    process.call("gateway.settings.set", {"enabled": True})
    created = process.call(
        "project.create", {"name": "Via agent", "currency": "XOF"}, request_id=2
    )["result"]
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


def _ui_server() -> McpServer:
    return McpServer(
        tools=(_echo_tool(ui_resource="ui://see-the-future/run-results"), _echo_tool(name="plain")),
        ui_resources=(UiResource(uri="ui://see-the-future/run-results", name="Vue",
                                 description="Vue", load=lambda: "<!doctype html><p>vue</p>"),),
    )


def _initialize(server: McpServer, connection: str, capabilities: dict[str, Any]) -> None:
    server.handle(_request("initialize", {"protocolVersion": "2025-11-25",
                                          "capabilities": capabilities}),
                  connection_id=connection)


def test_ui_metadata_only_for_clients_declaring_mcp_apps() -> None:
    server = _ui_server()
    ui = {"extensions": {"io.modelcontextprotocol/ui": {"mimeTypes": [UI_MIME_TYPE]}}}
    _initialize(server, "c-ui", ui)
    _initialize(server, "c-text", {})

    def listing(connection: str) -> dict[str, Any]:
        tools = server.handle(_request("tools/list"), connection_id=connection)["result"]["tools"]
        return {tool["name"]: tool for tool in tools}

    with_ui = listing("c-ui")
    assert with_ui["echo"]["_meta"] == {"ui": {"resourceUri": "ui://see-the-future/run-results"}}
    assert "_meta" not in with_ui["plain"]
    assert all("_meta" not in tool for tool in listing("c-text").values())
    resources = server.handle(_request("resources/list"), connection_id="c-ui")["result"]
    assert [item["uri"] for item in resources["resources"]] == ["ui://see-the-future/run-results"]
    assert resources["resources"][0]["mimeType"] == UI_MIME_TYPE
    assert server.handle(_request("resources/list"),
                         connection_id="c-text")["result"]["resources"] == []

    read = server.handle(_request("resources/read", {"uri": "ui://see-the-future/run-results"}),
                         connection_id="c-ui")["result"]["contents"][0]
    assert read["mimeType"] == UI_MIME_TYPE
    assert read["text"].startswith("<!doctype html>")
    assert "csp" not in read["_meta"]["ui"], "CSP par défaut de l'hôte : aucun réseau"
    unknown = server.handle(_request("resources/read", {"uri": "ui://autre"}), connection_id="c-ui")
    assert unknown["error"]["code"] == -32002

    server.disconnect("c-ui")
    assert all("_meta" not in tool for tool in listing("c-ui").values())


def test_stateless_requests_declare_mcp_apps_themselves() -> None:
    server = _ui_server()
    capabilities = {"extensions": {"io.modelcontextprotocol/ui": {"mimeTypes": [UI_MIME_TYPE]}}}
    meta = {"io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientCapabilities": capabilities}
    tools = server.handle(_request("tools/list", {"_meta": meta}),
                          connection_id="c")["result"]["tools"]
    assert any("_meta" in tool for tool in tools)
    plain = server.handle(_request("tools/list"), connection_id="c")["result"]["tools"]
    assert all("_meta" not in tool for tool in plain)


def test_stateless_results_carry_the_required_fields() -> None:
    server = _ui_server()
    version = {"_meta": {"io.modelcontextprotocol/protocolVersion": "2026-07-28"}}
    uri = "ui://see-the-future/run-results"
    for method, params in (("server/discover", {}), ("tools/list", {}), ("resources/list", {}),
                           ("resources/read", {"uri": uri})):
        result = server.handle(_request(method, {**params, **version}))["result"]
        assert result["resultType"] == "complete"
        assert (result["ttlMs"], result["cacheScope"]) == (0, "private")
        info = result["_meta"]["io.modelcontextprotocol/serverInfo"]
        assert info["name"] == "see-the-future"
    called = server.handle(_request("tools/call", {"name": "echo", "arguments": {}, **version}))
    assert called["result"]["resultType"] == "complete" and "ttlMs" not in called["result"]

    missing = server.handle(_request("resources/read", {"uri": "ui://autre", **version}))
    assert missing["error"]["code"] == -32602
    old = server.handle(_request("tools/list"))["result"]
    assert set(old) == {"tools"}, "les révisions antérieures gardent leur format"


def test_wrong_mime_type_or_no_view_means_text_only() -> None:
    server = _ui_server()
    _initialize(server, "c", {"extensions": {"io.modelcontextprotocol/ui": {"mimeTypes": ["x"]}}})
    tools = server.handle(_request("tools/list"), connection_id="c")["result"]["tools"]
    assert all("_meta" not in tool for tool in tools)
    plain = McpServer(tools=(_echo_tool(ui_resource="ui://x"),))
    init = plain.handle(_request("initialize", {"capabilities": {"extensions": {
        "io.modelcontextprotocol/ui": {"mimeTypes": [UI_MIME_TYPE]}}}}), connection_id="d")
    assert "resources" not in init["result"]["capabilities"]
    tools = plain.handle(_request("tools/list"), connection_id="d")["result"]["tools"]
    assert "_meta" not in tools[0]


def test_bundled_view_is_declared_by_the_gateway() -> None:
    from sidecar.gateway_ui import RUN_RESULTS_FILE, RUN_RESULTS_URI, ui_resources

    assert RUN_RESULTS_FILE.is_file(), "lancer npm run mcp-app:build"
    resources = ui_resources()
    assert [item.uri for item in resources] == [RUN_RESULTS_URI]
    html = resources[0].read()["contents"][0]["text"]
    assert "http://" not in html.split("<script", 1)[0]
    catalog = {tool.name: tool for tool in gateway_service.catalog()}
    assert catalog["get_results"].ui_resource == RUN_RESULTS_URI
    assert catalog["run_simulation"].ui_resource == RUN_RESULTS_URI
