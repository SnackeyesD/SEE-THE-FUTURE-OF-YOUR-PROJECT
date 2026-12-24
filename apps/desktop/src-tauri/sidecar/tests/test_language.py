"""Langue de l'application : rapports et explications suivent, les valeurs restent."""

from __future__ import annotations

import re

import pytest
from engine import (
    Scenario,
    SimulationConfig,
    build_provenance,
    deterministic_explanation,
    simulate,
    validate_explanation,
)
from engine.i18n import LANGUAGES
from see_reporting import ReportInput, build_markdown, build_pdf

from sidecar import language
from sidecar.rpc import default_handlers
from sidecar.template_service import get_service

TITLES = {
    "fr": "Dossier de simulation",
    "en": "Simulation report",
    "es": "Informe de simulación",
    "de": "Simulationsbericht",
    "pt-BR": "Relatório de simulação",
}


@pytest.fixture(autouse=True)
def _french_again():
    yield
    language.set_language("fr")


def _run():
    template = get_service().load("service-salon-toronto")
    scenario = Scenario.model_validate(template.scenario)
    return scenario, simulate(scenario, SimulationConfig(runs=200, seed=3))


@pytest.mark.parametrize("code", list(LANGUAGES))
def test_explanation_stays_valid_in_every_language(code: str) -> None:
    language.set_language(code)
    scenario, result = _run()
    for metric in ("profit_p50", "loss_probability"):
        provenance = build_provenance(result, scenario, metric)
        validate_explanation(provenance, deterministic_explanation(provenance))


@pytest.mark.parametrize("code", list(LANGUAGES))
def test_report_is_written_in_the_language(code: str) -> None:
    language.set_language(code)
    scenario, result = _run()
    report = ReportInput.model_validate(
        {
            "project": {"name": "Salon", "currency": "CAD"},
            "result": result.model_dump(by_alias=True),
            "scenario": scenario.model_dump(by_alias=True),
            "generatedAt": "2026-12-24T10:00:00+00:00",
        }
    )
    text = build_markdown(report)
    assert text.startswith(f"# {TITLES[code]}")
    assert "unit_price" not in text
    if code != "fr":
        assert not re.search(r"Hypothèse|Trésorerie|non disponible|Graine", text)
    assert build_pdf(report).startswith(b"%PDF")


def test_the_language_method_refuses_an_unknown_language() -> None:
    from sidecar.rpc import RpcError

    handler = default_handlers()["app.setLanguage"]
    assert handler({"language": "de"}, None) == {"language": "de"}
    with pytest.raises(RpcError):
        handler({"language": "zh"}, None)
