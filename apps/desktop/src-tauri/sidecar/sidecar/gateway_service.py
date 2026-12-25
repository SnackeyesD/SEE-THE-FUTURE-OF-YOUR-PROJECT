"""Passerelle pour agents externes : réglages, état et relais MCP (ADR 0022, 0023)."""

from __future__ import annotations

import json
import logging
import os
import tempfile
from collections.abc import Callable
from pathlib import Path
from threading import Lock
from typing import Any

from see_storage import default_data_dir

from . import __version__
from .gateway_ui import ui_resources
from .mcp_server import (
    CATALOG_VERSION,
    SUPPORTED_MCP_VERSIONS,
    AppNotifier,
    JournalEntry,
    McpServer,
    Permission,
    Tool,
)

logger = logging.getLogger(__name__)

SETTINGS_FILE = "gateway.json"
MAX_CLIENT_NAME = 80

_settings_lock = Lock()
_server: McpServer | None = None


def catalog() -> tuple[Tool, ...]:
    """Outils exposés aux agents externes (catalogue version ``CATALOG_VERSION``)."""

    from .gateway_compute import COMPUTE_TOOLS
    from .gateway_opinions import OPINION_TOOLS
    from .gateway_proposals import PROPOSAL_TOOLS
    from .gateway_roles import ROLE_TOOLS
    from .gateway_tools import READ_TOOLS

    return READ_TOOLS + ROLE_TOOLS + COMPUTE_TOOLS + PROPOSAL_TOOLS + OPINION_TOOLS


def _stored_permission(tool: str, client: str) -> Permission | None:
    from .storage_service import with_store

    try:
        decision = with_store(
            lambda store: store.gateway_permissions.resolve(client or "agent", tool))
    except Exception:
        logger.warning("règles de la passerelle illisibles ; valeurs par défaut appliquées")
        return None
    return decision if decision in ("allow", "ask", "deny") else None  # type: ignore[return-value]


def _persist_journal(entry: JournalEntry) -> None:
    from .storage_service import with_store

    with_store(lambda store: store.gateway_journal.add(
        entry.client or "agent", entry.tool, entry.decision, entry.outcome, entry.duration_ms))


def server() -> McpServer:
    global _server
    if _server is None:
        from .gateway_roles import role_prompts

        _server = McpServer(
            tools=catalog(),
            version=__version__,
            permission_for=_stored_permission,
            journal_sink=_persist_journal,
            ui_resources=ui_resources(),
            prompts=role_prompts(),
        )
    return _server


def approval_respond(approval_id: str, decision: str, remember: bool,
                     journey: bool = False, model: str | None = None) -> dict[str, Any]:
    from .gateway_proposals import broker

    return {"recorded": broker.respond(approval_id, decision, remember, journey, model)}


def journey_list() -> dict[str, Any]:
    from .gateway_journey import journeys

    return journeys.list()


def journey_stop(journey_id: str | None) -> dict[str, Any]:
    from .gateway_journey import journeys

    return {"stopped": journeys.stop(journey_id)}


def approval_pending() -> dict[str, Any]:
    from .gateway_proposals import broker

    return {"requests": broker.pending()}


def permission_list() -> dict[str, Any]:
    from .storage_service import with_store

    return {"permissions": with_store(lambda store: store.gateway_permissions.list())}


class GatewayRuleError(ValueError):
    """Règle impossible à enregistrer pour cet outil."""


def tools() -> dict[str, Any]:
    from see_storage import GATEWAY_ALL_CLIENTS

    from .storage_service import with_store

    def read(store: Any) -> dict[str, Any]:
        return {"tools": [
            {
                "name": tool.name,
                "title": tool.title,
                "readOnly": tool.read_only,
                "approval": tool.approval,
                "defaultPermission": tool.default_permission,
                "rule": store.gateway_permissions.get(GATEWAY_ALL_CLIENTS, tool.name),
            }
            for tool in server().tools
        ]}

    return with_store(read)


def permission_set(client: str, tool: str, decision: str) -> dict[str, Any]:
    from .storage_service import with_store

    known = {item.name: item for item in server().tools}
    target = known.get(tool)
    if target is None:
        raise GatewayRuleError(f"outil inconnu : {tool}")
    if decision not in ("allow", "ask", "deny"):
        raise GatewayRuleError("décision invalide")
    if target.default_permission == "deny":
        raise GatewayRuleError("cet outil ne peut pas être activé")
    if decision == "ask" and not target.approval:
        raise GatewayRuleError("cet outil ne peut pas être soumis à validation")
    return with_store(lambda store: store.gateway_permissions.set(client, tool, decision))


def permission_reset() -> dict[str, Any]:
    from see_storage import GATEWAY_ALL_CLIENTS

    from .storage_service import with_store

    return {"reset": with_store(
        lambda store: store.gateway_permissions.delete_client(GATEWAY_ALL_CLIENTS))}


def journal_list(limit: int = 100, client: str | None = None) -> dict[str, Any]:
    from .storage_service import with_store

    def read(store: Any) -> dict[str, Any]:
        return {"entries": store.gateway_journal.list(limit=limit, client=client),
                "clients": store.gateway_journal.clients()}

    return with_store(read)


def journal_clear() -> dict[str, Any]:
    from .storage_service import with_store

    return {"cleared": with_store(lambda store: store.gateway_journal.clear())}


def permission_revoke(client: str, tool: str) -> dict[str, Any]:
    from .storage_service import with_store

    return {"revoked": with_store(lambda store: store.gateway_permissions.delete(client, tool))}


def _settings_path() -> Path:
    return default_data_dir() / SETTINGS_FILE


def read_settings() -> dict[str, Any]:
    with _settings_lock:
        try:
            raw = json.loads(_settings_path().read_text(encoding="utf-8"))
        except FileNotFoundError:
            return {"enabled": False}
        except (OSError, ValueError):
            logger.warning("réglages de la passerelle illisibles ; passerelle désactivée")
            return {"enabled": False}
    return {"enabled": raw.get("enabled") is True}


def write_settings(enabled: bool) -> dict[str, Any]:
    journey_stop(None)
    settings = {"enabled": enabled}
    path = _settings_path()
    with _settings_lock:
        path.parent.mkdir(parents=True, exist_ok=True)
        descriptor, temporary = tempfile.mkstemp(dir=path.parent, prefix=".gateway-")
        try:
            with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
                json.dump(settings, handle)
            os.replace(temporary, path)
        except BaseException:
            Path(temporary).unlink(missing_ok=True)
            raise
    return settings


def status() -> dict[str, Any]:
    return {
        "enabled": read_settings()["enabled"],
        "catalogVersion": CATALOG_VERSION,
        "toolCount": len(server().tools),
        "mcpVersions": list(SUPPORTED_MCP_VERSIONS),
    }


def disconnect(connection_id: str, notify_app: AppNotifier | None = None) -> dict[str, Any]:
    from .gateway_journey import journeys

    # Annuler d'abord : une validation en attente ne peut plus créer d'accord ensuite.
    cancelled = server().disconnect(connection_id)
    if journeys.disconnect(connection_id) and notify_app is not None:
        notify_app("gateway.journey.changed", journeys.list())
    return {"cancelled": cancelled}


def relay(
    connection_id: str,
    client: str,
    message: dict[str, Any],
    outbound: Callable[[dict[str, Any]], None] | None = None,
    notify_app: AppNotifier | None = None,
) -> dict[str, Any]:
    if not read_settings()["enabled"]:
        reply = None
        if "id" in message and isinstance(message.get("method"), str):
            reply = {
                "jsonrpc": "2.0",
                "id": message.get("id"),
                "error": {
                    "code": -32000,
                    "message": "La passerelle est désactivée dans Réglages → Agents externes.",
                },
            }
        return {"reply": reply}
    return {
        "reply": server().handle(
            message,
            client=client[:MAX_CLIENT_NAME],
            connection_id=connection_id,
            outbound=outbound,
            notify_app=notify_app,
        )
    }
