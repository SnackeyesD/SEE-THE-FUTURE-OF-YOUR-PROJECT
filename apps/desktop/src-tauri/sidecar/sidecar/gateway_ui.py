"""Vues MCP Apps de la passerelle (phase V4 08).

La vue « résultats d'un run » est un document HTML autonome construit depuis
``@see/ui/viz`` (``npm run mcp-app:build``). Elle affiche le résultat de
l'outil tel quel : aucun calcul, aucun réseau.
"""

from __future__ import annotations

from functools import cache
from pathlib import Path

from .mcp_server import UiResource

RUN_RESULTS_URI = "ui://see-the-future/run-results"
RUN_RESULTS_FILE = Path(__file__).resolve().parent / "ui" / "run-results.html"


@cache
def _run_results_html() -> str:
    return RUN_RESULTS_FILE.read_text(encoding="utf-8")


def ui_resources() -> tuple[UiResource, ...]:
    if not RUN_RESULTS_FILE.is_file():
        return ()
    return (
        UiResource(
            uri=RUN_RESULTS_URI,
            name="Résultats d'un run",
            description="Éventail P10–P90 de trésorerie et indicateurs d'un run, "
            "chiffres du moteur local.",
            load=_run_results_html,
        ),
    )
