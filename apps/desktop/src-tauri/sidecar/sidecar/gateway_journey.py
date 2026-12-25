"""Accord de parcours : une validation pour plusieurs propositions (ADR 0024).

Seule la réponse de l'utilisateur dans la fenêtre de validation crée un accord.
Il vaut pour une connexion, un client et un projet, une heure et vingt
écritures, et ne vit qu'en mémoire. Aucun outil ne permet à un agent de le
demander, de le lire ou de le prolonger.
"""

from __future__ import annotations

import threading
import time
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

JOURNEY_TOOLS = frozenset({"propose_brief", "propose_hypotheses", "propose_events"})
JOURNEY_SECONDS = 3600.0
JOURNEY_WRITES = 20
# Chaque commande `see` ouvre sa propre connexion : un accord n'y servirait à rien.
ONE_SHOT_CLIENTS = frozenset({"see-cli"})


@dataclass
class _Journey:
    id: str
    connection_id: str
    client: str
    project_id: str
    project_name: str
    expires_monotonic: float
    expires_wall: float
    writes_left: int = JOURNEY_WRITES


class JourneyBook:
    """Accords en cours. Deux horloges : l'une continue pendant une mise en veille,
    l'autre ne recule pas si l'heure du système change ; la première échue l'emporte."""

    def __init__(self, *, monotonic: Callable[[], float] = time.monotonic,
                 wall: Callable[[], float] = time.time) -> None:
        self.monotonic = monotonic
        self.wall = wall
        self._journeys: dict[str, _Journey] = {}
        self._lock = threading.Lock()

    def grant(self, *, connection_id: str, client: str, project_id: str,
              project_name: str) -> None:
        if not connection_id or not project_id:
            return
        with self._lock:
            self._purge()
            for key in [key for key, item in self._journeys.items()
                        if (item.connection_id, item.project_id) == (connection_id, project_id)]:
                del self._journeys[key]
            journey = _Journey(
                id=uuid.uuid4().hex,
                connection_id=connection_id,
                client=client,
                project_id=project_id,
                project_name=project_name,
                expires_monotonic=self.monotonic() + JOURNEY_SECONDS,
                expires_wall=self.wall() + JOURNEY_SECONDS,
            )
            self._journeys[journey.id] = journey

    def consume(self, *, connection_id: str, client: str, project_id: str, tool: str) -> bool:
        """Utilise une écriture de l'accord ; faux s'il n'y en a pas de valable."""

        if tool not in JOURNEY_TOOLS:
            return False
        with self._lock:
            self._purge()
            for key, item in self._journeys.items():
                if (item.connection_id, item.client, item.project_id) == (
                        connection_id, client, project_id):
                    item.writes_left -= 1
                    if item.writes_left <= 0:
                        del self._journeys[key]
                    return True
        return False

    def stop(self, journey_id: str | None = None) -> int:
        """Arrête un accord, ou tous si aucun n'est précisé."""

        with self._lock:
            if journey_id is None:
                count = len(self._journeys)
                self._journeys.clear()
                return count
            return 1 if self._journeys.pop(journey_id, None) is not None else 0

    def disconnect(self, connection_id: str) -> int:
        with self._lock:
            keys = [key for key, item in self._journeys.items()
                    if item.connection_id == connection_id]
            for key in keys:
                del self._journeys[key]
            return len(keys)

    def list(self) -> dict[str, Any]:
        with self._lock:
            self._purge()
            return {"journeys": [
                {
                    "journeyId": item.id,
                    "client": item.client or "agent",
                    "projectId": item.project_id,
                    "projectName": item.project_name,
                    "remainingMs": max(0, int(1000 * min(
                        item.expires_monotonic - self.monotonic(),
                        item.expires_wall - self.wall()))),
                    "writesLeft": item.writes_left,
                }
                for item in self._journeys.values()
            ]}

    def _purge(self) -> None:
        monotonic, wall = self.monotonic(), self.wall()
        for key in [key for key, item in self._journeys.items()
                    if monotonic >= item.expires_monotonic or wall >= item.expires_wall]:
            del self._journeys[key]


journeys = JourneyBook()
