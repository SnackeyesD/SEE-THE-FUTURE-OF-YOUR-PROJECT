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
    "interviewer": ("Describe a project",
                    "Leads the interview: creates the project if needed and fills in the brief."),
    "modeler": ("Set the assumptions",
                "Turns the brief into quantified assumptions, then runs the simulation."),
    "narrator": ("Explain the results",
                 "Explains the latest final run using only the engine's figures."),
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
        title="Read a role guide",
        description="Guide to follow to lead a project end to end: interviewer, then "
        "modeler, then narrator. Read before helping the user describe, "
        "quantify or understand a project.",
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
