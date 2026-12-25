"""Phase V4.101 20 : l'agent interne propose un modèle, l'utilisateur décide (ADR 0027)."""

from __future__ import annotations

from typing import Any

import pytest
from providers import ChatMessage, ToolCall, ToolDefinition

from agent_core import AgentLoop, ModelResponse, ToolContext, default_registry


async def _turn(payload: dict[str, Any], *, scenario: dict[str, Any] | None = None,
                approvals: set[str] | None = None) -> tuple[Any, list[dict[str, Any]]]:
    saved: list[dict[str, Any]] = []
    context = ToolContext(project_id="p", state="brief_validated", brief={"problem": "ok"},
                          scenario=scenario, save_scenario=saved.append)
    calls = iter([ModelResponse(tool_calls=[
        ToolCall(id="hyp", name="set_hypotheses", arguments=payload)])])

    async def chat(_messages: list[ChatMessage], _tools: list[ToolDefinition]) -> ModelResponse:
        return next(calls, ModelResponse(text="Terminé."))

    result = await AgentLoop(default_registry()).run(
        [], role="modeler", state="brief_validated", chat=chat, context=context,
        decisions={"set_hypotheses": "allow"}, approvals=approvals)
    return result, saved


@pytest.fixture
def payload(scenario_payload: dict[str, Any]) -> dict[str, Any]:
    return {**scenario_payload, "modelReason": "Le projet achète puis revend",
            "modelAlternative": "service"}


@pytest.mark.parametrize("approvals", [None, {"set_hypotheses"}])
async def test_the_model_is_shown_before_any_write(
    payload: dict[str, Any], approvals: set[str] | None
) -> None:
    result, saved = await _turn(payload, approvals=approvals)
    assert result.status == "permission_required" and saved == []
    pending = result.pending_permissions[0]
    assert pending.once is True
    for text in ("Dépôt de revente", "Un seul produit moyen", "Le projet achète puis revend",
                 "Autre choix possible : Service"):
        assert text in pending.reason


async def test_the_approved_call_is_written(payload: dict[str, Any]) -> None:
    result, saved = await _turn(payload, approvals={"hyp"})
    assert result.status == "text" and saved[0]["model"] == "retail_depot"


async def test_only_a_model_change_asks_again(payload: dict[str, Any]) -> None:
    _, saved = await _turn(payload, scenario={"model": "retail_depot"})
    assert len(saved) == 1
    result, saved = await _turn(payload, scenario={"model": "service"})
    assert result.status == "permission_required" and saved == []
