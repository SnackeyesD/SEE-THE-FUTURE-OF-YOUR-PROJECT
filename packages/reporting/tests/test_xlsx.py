from __future__ import annotations

import io
import re
import zipfile
from typing import Any
from xml.etree import ElementTree

import pytest
from test_markdown import _payload, _result, _scenario

from see_reporting import ReportInput, build_markdown, build_xlsx
from see_reporting.xlsx import MAX_CELL_TEXT, Number, Sheet, write_workbook

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def _read(content: bytes) -> dict[str, list[list[Any]]]:
    """Relit le classeur : nombre si la cellule est typée, texte sinon."""

    archive = zipfile.ZipFile(io.BytesIO(content))
    assert archive.testzip() is None
    for name in archive.namelist():
        ElementTree.fromstring(archive.read(name))
    names = [item.get("name") or "" for item in ElementTree.fromstring(
        archive.read("xl/workbook.xml")).iterfind(".//m:sheet", NS)]
    sheets: dict[str, list[list[Any]]] = {}
    for index, name in enumerate(names, 1):
        root = ElementTree.fromstring(archive.read(f"xl/worksheets/sheet{index}.xml"))
        assert root.find(".//m:f", NS) is None, "aucune formule"
        rows = []
        for row in root.iterfind(".//m:row", NS):
            cells: list[Any] = []
            for cell in row.iterfind("m:c", NS):
                if cell.get("t") == "inlineStr":
                    cells.append(cell.findtext("m:is/m:t", "", NS))
                else:
                    cells.append(float(cell.findtext("m:v", "", NS)))
            rows.append(cells)
        sheets[name] = rows
    return sheets


def _report(**overrides: Any) -> ReportInput:
    return ReportInput.model_validate(_payload(**overrides))


def test_same_report_gives_the_same_bytes() -> None:
    assert build_xlsx(_report()) == build_xlsx(_report())


def test_every_figure_is_the_engine_value_unrounded() -> None:
    raw = _result()
    raw["metrics"]["p10"] = -1234.567890123
    report = _report(result=raw)
    sheets = _read(build_xlsx(report))
    assert list(sheets) == ["Résumé", "Hypothèses", "Trésorerie", "Événements", "Provenance"]
    summary = {row[0]: row[-1] for row in sheets["Résumé"] if row}
    metrics = report.result.metrics
    assert summary["Profit cumulé P10"] == -1234.567890123
    assert summary["Profit cumulé P90"] == metrics.p90
    assert summary["Probabilité de perte"] == metrics.loss_probability
    months = sheets["Trésorerie"][1:]
    assert [row[0] for row in months] == [p.index for p in report.result.monthly.values]
    for row, point in zip(months, report.result.monthly.values, strict=True):
        expected = [point.mean_revenue, point.profit_p10, point.profit_p50, point.profit_p90,
                    point.cash_p10, point.cash_p50, point.cash_p90]
        assert row[1:8] == ["non disponible" if v is None else v for v in expected]


def test_a_missing_value_is_never_zero() -> None:
    raw = _result()
    raw["metrics"]["breakEvenProbability"] = None
    summary = {row[0]: row[-1] for row in _read(build_xlsx(_report(result=raw)))["Résumé"] if row}
    assert summary["Probabilité d'atteindre le point mort"] == "non disponible"


@pytest.mark.parametrize("name", [
    "=1+1", '=HYPERLINK("http://x","y")', "+33 1", "-2+3", "@SUM(A1)", "<b>&amp;", "_x0041_",
])
def test_user_text_stays_text(name: str) -> None:
    project = {"name": name, "currency": "EUR", "sector": name}
    rows = _read(build_xlsx(_report(project=project)))["Résumé"]
    shown = [cell.replace("_x005F_", "_") for row in rows for cell in row if isinstance(cell, str)]
    assert shown.count(name) == 2


def test_unsafe_characters_and_long_texts_do_not_break_the_file() -> None:
    project = {"name": "a\x00b\x0b\ufffec", "currency": "EUR", "sector": "x" * 40_000}
    rows = _read(build_xlsx(_report(project=project)))["Résumé"]
    texts = [cell for row in rows for cell in row if isinstance(cell, str)]
    assert "abc" in texts
    assert max(map(len, texts)) == MAX_CELL_TEXT


def test_sheet_names_are_always_valid_and_unique() -> None:
    sheets = [Sheet(name, (10,), [[Number(1, "integer")]]) for name in
              ("a/b:c*?[x]", "Même", "même", "z" * 50, "z" * 40)]
    names = list(_read(write_workbook(sheets)))
    assert len({name.lower() for name in names}) == 5
    assert all(len(name) <= 31 and not re.search(r"[\[\]:*?/\\]", name) for name in names)


def test_changed_assumptions_are_left_out_of_every_format() -> None:
    report = _report(scenario=None, scenarioChanged=True)
    assert "Le scénario a changé depuis ce run" in build_markdown(report)
    sheets = _read(build_xlsx(report))
    assert "a changé depuis ce run" in sheets["Hypothèses"][1][0]
    assert "a changé depuis ce run" in sheets["Événements"][1][0]


def test_assumptions_and_events_are_typed() -> None:
    scenario = _scenario()
    sheets = _read(build_xlsx(_report(scenario=scenario)))
    values = [row[2] for row in sheets["Hypothèses"][1:] if len(row) > 2]
    assert sorted(values) == sorted(
        float(item["value"]) for item in scenario["assumptions"].values())
