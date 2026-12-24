"""Rôles joués par un agent externe avec son propre modèle (ADR 0025).

Les consignes viennent de ``agent_core.roles``, source unique partagée avec
l'agent interne. Elles sont fixes : aucune donnée de projet, aucun appel à un
fournisseur IA. Elles sont exposées par les prompts MCP et, pour les clients
qui ne les gèrent pas, par l'outil ``get_role_guide``.
"""

from __future__ import annotations

from typing import Any

from agent_core import EXTERNAL_ROLES, PROMPT_VERSION, ExternalRole, external_role_prompt

from .gateway_tools import _parse, _schema
from .mcp_server import CallContext, Prompt, Tool
from .protocol_models import GatewayToolGetRoleGuideInput

_TITLES: dict[ExternalRole, tuple[str, str]] = {
    "interviewer": ("Décrire un projet",
                    "Mène l'entretien : crée le projet si besoin et remplit le brief."),
    "modeler": ("Poser les hypothèses",
                "Transforme le brief en hypothèses chiffrées, puis lance la simulation."),
    "narrator": ("Expliquer les résultats",
                 "Explique le dernier run final avec les seuls chiffres du moteur."),
}


def get_role_guide(arguments: dict[str, Any],
                   _context: CallContext | None = None) -> dict[str, Any]:
    params = _parse(GatewayToolGetRoleGuideInput, arguments)
    index = EXTERNAL_ROLES.index(params.role)
    following = EXTERNAL_ROLES[index + 1] if index + 1 < len(EXTERNAL_ROLES) else None
    return {
        "role": params.role,
        "version": PROMPT_VERSION,
        "guide": external_role_prompt(params.role),
        "nextRole": following,
    }


ROLE_TOOLS: tuple[Tool, ...] = (
    Tool(
        name="get_role_guide",
        title="Lire la consigne d'un rôle",
        description="Consigne à suivre pour mener un projet de bout en bout : interviewer, puis "
        "modeler, puis narrator. À lire avant d'aider l'utilisateur à décrire, chiffrer ou "
        "comprendre un projet.",
        input_schema=_schema("GatewayToolGetRoleGuideInput"),
        handler=get_role_guide,
    ),
)


def role_prompts() -> tuple[Prompt, ...]:
    return tuple(
        Prompt(name=role, title=_TITLES[role][0], description=_TITLES[role][1],
               text=external_role_prompt(role))
        for role in EXTERNAL_ROLES
    )
