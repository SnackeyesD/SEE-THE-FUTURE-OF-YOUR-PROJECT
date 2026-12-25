"""Langue de l'application : rapports et explications suivent, les valeurs restent."""

from __future__ import annotations

import io
import json
import re
import zipfile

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
from see_reporting import ReportInput, build_markdown, build_pdf, build_pptx, build_xlsx

from sidecar import language
from sidecar.gateway_roles import role_prompts
from sidecar.gateway_service import catalog as gateway_catalog
from sidecar.mcp_server import INSTRUCTIONS
from sidecar.rpc import default_handlers
from sidecar.template_service import _localized, get_service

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
    archive = zipfile.ZipFile(io.BytesIO(build_xlsx(report)))
    book = "".join(archive.read(name).decode() for name in archive.namelist())
    names = re.findall(r'<sheet name="([^"]+)"', book)
    assert len(set(names)) == 5 and all(len(name) <= 31 for name in names)
    archive = zipfile.ZipFile(io.BytesIO(build_pptx(report)))
    deck = "".join(re.findall(r"<(?:a:t|c:v)>([^<]*)<", "".join(
        archive.read(name).decode() for name in archive.namelist() if name.endswith(".xml"))))
    for row in re.findall(r"<a:tr .*?</a:tr>", "".join(
            archive.read(name).decode() for name in archive.namelist() if "/slides/slide" in name)):
        _, value, span, _ = re.findall(r"<a:tc>.*?<a:t>(.*?)</a:t>", row)
        assert "…" not in value + span, "un chiffre n'est jamais coupé"
    if code != "fr":
        assert not re.search(r"Hypothèse|Trésorerie|non disponible|Graine|classeur", book)
        assert not re.search(r"Hypothèse|Trésorerie|Risques|graine|Résultats|prévision", deck)


def test_the_language_method_refuses_an_unknown_language() -> None:
    from sidecar.rpc import RpcError

    handler = default_handlers()["app.setLanguage"]
    assert handler({"language": "de"}, None) == {"language": "de"}
    with pytest.raises(RpcError):
        handler({"language": "zh"}, None)


def _numbers(value: object) -> list[float]:
    if isinstance(value, dict):
        return [number for item in value.values() for number in _numbers(item)]
    if isinstance(value, list):
        return [number for item in value for number in _numbers(item)]
    return [value] if isinstance(value, int | float) and not isinstance(value, bool) else []


@pytest.mark.parametrize("template_id", [item["id"] for item in get_service().list()["templates"]])
def test_an_example_changes_language_but_not_its_values(template_id: str) -> None:
    source = get_service().load(template_id)
    language.set_language("de")
    translated = _localized(source)

    before = source.model_dump(by_alias=True, mode="json")
    after = translated.model_dump(by_alias=True, mode="json")
    assert _numbers(after) == _numbers(before)
    assert after["id"] == before["id"] and after["currency"] == before["currency"]
    assert list(after["scenario"]["assumptions"]) == list(before["scenario"]["assumptions"])
    assert after["brief"]["problem"] != before["brief"]["problem"]
    assert after["scenario"]["notes"] != before["scenario"]["notes"]


def test_agent_texts_are_in_english_whatever_the_language() -> None:
    def catalog() -> str:
        return json.dumps([tool.describe() for tool in gateway_catalog()]
                          + [prompt.describe() for prompt in role_prompts()], ensure_ascii=False)

    french = catalog()
    language.set_language("de")

    assert catalog() == french
    assert not re.search(r"[éèêàçùî«»]", french)
    assert not re.search(r"\b(le|la|les|des|une|du|projet|hypothèses?)\b", french)
    assert not re.search(r"[éèêàçùî«»]", INSTRUCTIONS)
