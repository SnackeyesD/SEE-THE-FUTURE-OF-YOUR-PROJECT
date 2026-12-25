"""Modèle proposé par l'IA de l'utilisateur : sortie validée, réparation limitée (ADR 0027)."""

from __future__ import annotations

import json
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from providers import ProviderError
from see_storage import ProjectStore, StorageValidationError

from sidecar import model_choice_service, storage_service


@pytest.fixture
def store(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[ProjectStore]:
    monkeypatch.setenv("SEE_DATA_DIR", str(tmp_path / "data"))
    storage_service.close_store()
    storage_service.bind_owner_thread(None)
    yield storage_service.get_store()
    storage_service.close_store()


@pytest.fixture
def project_id(store: ProjectStore) -> str:
    project = store.projects.create("Salon secret", currency="CAD")
    store.briefs.add_version(project.id, {
        "problem": "Coupe de cheveux, clé sk-abcdefghijklmnop1234", "revenueModel": "À la coupe",
        "keyAssumptions": ["hors sujet"]})
    return project.id


def _ask(store: ProjectStore, project_id: str, monkeypatch: pytest.MonkeyPatch,
         *replies: Any) -> tuple[dict[str, Any], list[list[Any]]]:
    sent: list[list[Any]] = []
    queue = list(replies)

    async def fake(_store: Any, _project: str, _profile: Any, _model: str, _key: Any,
                   messages: list[Any], *, kind: str) -> str:
        assert kind == "model_choice"
        sent.append(list(messages))
        reply = queue.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply if isinstance(reply, str) else json.dumps(reply)

    monkeypatch.setattr(model_choice_service, "provider_text", fake)
    result = model_choice_service.propose(store, {
        "projectId": project_id, "model": "m",
        "profile": {"id": "x", "projectId": project_id, "provider": "ollama"}})
    return result, sent


def test_proposal_carries_a_reason_and_sends_only_the_brief(
    store: ProjectStore, project_id: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    result, sent = _ask(store, project_id, monkeypatch, {
        "model": "service", "reason": "Vous vendez des coupes", "alternative": "service"})
    assert result == {"status": "proposed", "model": "service", "alternative": None,
                      "reason": "Vous vendez des coupes", "unavailableReason": None}
    text = "".join(message.content for message in sent[0])
    assert "À la coupe" in text and "limitation" in text
    for secret in ("sk-abcdefghijklmnop1234", "Salon secret", project_id, "hors sujet"):
        assert secret not in text
    assert store.scenarios.list(project_id) == []


def test_unknown_model_is_repaired_then_left_to_the_questionnaire(
    store: ProjectStore, project_id: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    wrong = {"model": "salon", "reason": "x"}
    fixed, sent = _ask(store, project_id, monkeypatch, wrong,
                       {"model": "service", "reason": "Prestations"})
    assert fixed["model"] == "service" and len(sent) == 2
    failed, sent = _ask(store, project_id, monkeypatch, wrong, "pas du JSON", wrong)
    assert (failed["status"], failed["unavailableReason"]) == ("unavailable", "invalid_output")
    assert failed["model"] is None and len(sent) == model_choice_service.MAX_ATTEMPTS


def test_no_model_may_fit(store: ProjectStore, project_id: str,
                          monkeypatch: pytest.MonkeyPatch) -> None:
    result, _ = _ask(store, project_id, monkeypatch, {
        "model": None, "reason": "Aucun modèle ne compte les récoltes"})
    assert (result["status"], result["model"]) == ("none_fits", None)
    assert result["reason"]


def test_without_ai_the_questionnaire_remains(store: ProjectStore, project_id: str,
                                              monkeypatch: pytest.MonkeyPatch) -> None:
    offline = model_choice_service.propose(store, {"projectId": project_id})
    assert offline["unavailableReason"] == "no_provider"
    empty = store.projects.create("Vide", currency="EUR").id
    assert model_choice_service.propose(store, {"projectId": empty})[
        "unavailableReason"] == "no_brief"
    down, _ = _ask(store, project_id, monkeypatch, ProviderError("panne"))
    assert down["unavailableReason"] == "provider_error"
    with pytest.raises(StorageValidationError, match="autre projet"):
        model_choice_service.propose(store, {
            "projectId": project_id, "profile": {"provider": "ollama", "projectId": empty}})
