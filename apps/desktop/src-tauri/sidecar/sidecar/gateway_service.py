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
from .mcp_server import CATALOG_VERSION, SUPPORTED_MCP_VERSIONS, McpServer, Tool

logger = logging.getLogger(__name__)

SETTINGS_FILE = "gateway.json"
MAX_CLIENT_NAME = 80

_settings_lock = Lock()
_server: McpServer | None = None


def catalog() -> tuple[Tool, ...]:
    """Outils exposés aux agents externes (catalogue version ``CATALOG_VERSION``)."""

    from .gateway_compute import COMPUTE_TOOLS
    from .gateway_tools import READ_TOOLS

    return READ_TOOLS + COMPUTE_TOOLS


def server() -> McpServer:
    global _server
    if _server is None:
        _server = McpServer(tools=catalog(), version=__version__)
    return _server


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


def disconnect(connection_id: str) -> dict[str, Any]:
    return {"cancelled": server().disconnect(connection_id)}


def relay(
    connection_id: str,
    client: str,
    message: dict[str, Any],
    outbound: Callable[[dict[str, Any]], None] | None = None,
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
        )
    }
