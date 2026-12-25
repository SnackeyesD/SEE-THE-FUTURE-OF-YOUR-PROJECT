from __future__ import annotations

import io
import posixpath
import re
import zipfile
from typing import Any
from xml.etree import ElementTree

import pytest
from engine import i18n
from test_markdown import _payload, _result

from see_reporting import ReportInput, build_pptx
from see_reporting.textfit import LINE_HEIGHT, fit, shorten, text_width, wrap

A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
P = "{http://schemas.openxmlformats.org/presentationml/2006/main}"
C = "{http://schemas.openxmlformats.org/drawingml/2006/chart}"
BRIEF = {
    "problem": "Pas de déjeuner rapide", "customer": "Employés de bureau",
    "valueProposition": "Un repas en cinq minutes", "competitors": "Deux cantines",
    "revenueModel": "Vente au comptoir", "costStructure": "Matières et salaires",
    "geography": "Lyon",
}
OPINION = {
    "actor": "banker", "summary": "La demande n'est pas prouvée.",
    "objections": ["Permis absents du budget"], "toTest": ["Compter les passants"],
}


def _report(**overrides: Any) -> ReportInput:
    return ReportInput.model_validate(_payload(**overrides))


def _open(content: bytes) -> tuple[zipfile.ZipFile, list[ElementTree.Element]]:
    """Vérifie l'archive : XML lisible, liens résolus, type déclaré pour chaque pièce."""

    archive = zipfile.ZipFile(io.BytesIO(content))
    names = set(archive.namelist())
    types = archive.read("[Content_Types].xml").decode()
    for name in names:
        if name.endswith((".xml", ".rels")):
            root = ElementTree.fromstring(archive.read(name))
            if name.endswith(".rels"):
                folder = posixpath.dirname(posixpath.dirname(name))
                for link in root:
                    target = posixpath.normpath(posixpath.join(folder, link.get("Target") or ""))
                    assert target in names, (name, target)
        if not name.endswith(".rels") and name != "[Content_Types].xml":
            assert f'PartName="/{name}"' in types, name
    count = sum(1 for name in names if re.fullmatch(r"ppt/slides/slide\d+\.xml", name))
    slides = [ElementTree.fromstring(archive.read(f"ppt/slides/slide{i}.xml"))
              for i in range(1, count + 1)]
    for slide in slides:
        ids = [item.get("id") for item in slide.iter(f"{P}cNvPr")]
        assert len(ids) == len(set(ids)), "identifiants uniques"
    return archive, slides


def _texts(element: ElementTree.Element) -> str:
    return "\n".join(item.text or "" for item in element.iter(f"{A}t"))


def _notes(archive: zipfile.ZipFile, number: int) -> str:
    return _texts(ElementTree.fromstring(
        archive.read(f"ppt/notesSlides/notesSlide{number}.xml")))


def test_a_complete_project_gives_eight_to_ten_slides() -> None:
    report = _report(brief=BRIEF, opinions=[OPINION])
    content = build_pptx(report)
    assert content == build_pptx(report)
    _, slides = _open(content)
    assert 8 <= len(slides) <= 10
    everything = "\n".join(map(_texts, slides))
    for expected in (*BRIEF.values(), OPINION["summary"], "Compter les passants"):
        assert expected in everything
    assert "Probabilité de perte" in everything
    assert "joue un rôle" in everything


def test_slides_without_data_are_left_out() -> None:
    full = len(_open(build_pptx(_report(brief=BRIEF, opinions=[OPINION])))[1])
    partial = _open(build_pptx(_report(brief={"problem": "Seul champ rempli"})))[1]
    assert len(partial) < full
    everything = "\n".join(map(_texts, partial))
    assert "Offre" not in everything and "Avis simulés" not in everything
    assert "None" not in everything


def test_every_figure_slide_names_its_seed_and_engine() -> None:
    report = _report(brief=BRIEF)
    _, slides = _open(build_pptx(report))
    marked = [slide for slide in slides if f"graine {report.result.seed}" in _texts(slide)]
    assert len(marked) >= 4
    assert all(report.result.engine_version in _texts(slide) for slide in marked)


def test_chart_values_are_the_engine_values() -> None:
    raw = _result()
    for index, point in enumerate(raw["monthly"]["values"]):
        point.update(cashP10=-1234.567890123 - index, cashP50=0.1 + index, cashP90=9e6 + index)
    archive, _ = _open(build_pptx(_report(result=raw)))
    chart = ElementTree.fromstring(archive.read("ppt/charts/chart1.xml"))
    plotted = [[float(value.text or "") for value in series.iterfind(f"{C}val//{C}v")]
               for series in chart.iter(f"{C}ser")]
    points = raw["monthly"]["values"]
    keys = ("cashP90", "cashP50", "cashP10")
    assert plotted == [[point[key] for point in points] for key in keys]
    book = zipfile.ZipFile(io.BytesIO(archive.read("ppt/embeddings/data1.xlsx")))
    assert "-1234.567890123" in book.read("xl/worksheets/sheet1.xml").decode()


def _assert_no_overflow(slides: list[ElementTree.Element]) -> None:
    for slide in slides:
        for shape in slide.iter(f"{P}sp"):
            size = shape.find(f"{P}spPr/{A}xfrm/{A}ext")
            assert size is not None
            width, height = int(size.get("cx", 0)) / 12700, int(size.get("cy", 0)) / 12700
            used = 0.0
            for paragraph in shape.iter(f"{A}p"):
                run = paragraph.find(f"{A}r")
                if run is None:
                    continue
                points = int(run.find(f"{A}rPr").get("sz", 0)) / 100  # type: ignore[union-attr]
                indent = 14 if paragraph.find(f"{A}pPr") is not None else 0
                used += LINE_HEIGHT * points * len(
                    wrap(run.findtext(f"{A}t", ""), width - indent, points))
            assert used <= height + 0.01, _texts(shape)[:80]


@pytest.mark.parametrize("text", [
    "Un texte ordinaire avec des mots. " * 120, "M" * 4000, "長い文章です" * 700,
    "Ligne courte\n" * 300,
])
def test_long_text_never_overflows_and_stays_whole_in_the_notes(text: str) -> None:
    long_opinion = {**OPINION, "summary": text, "objections": [text], "toTest": [text]}
    report = _report(
        brief=dict.fromkeys(BRIEF, text),
        opinions=[{**long_opinion, "actor": actor} for actor in ("client", "banker", "competitor")],
        project={"name": text[:200], "currency": "XAF", "description": text, "sector": text},
    )
    archive, slides = _open(build_pptx(report))
    _assert_no_overflow(slides)
    assert "…" in _texts(slides[1])
    assert "".join(text.split()) in "".join(_notes(archive, 2).split())


@pytest.mark.parametrize("language", list(i18n.LANGUAGES))
def test_no_language_overflows(language: str) -> None:
    i18n.set_language(language)
    try:
        _assert_no_overflow(_open(build_pptx(_report(brief=BRIEF, opinions=[OPINION])))[1])
    finally:
        i18n.set_language("fr")


def test_user_text_cannot_break_the_file() -> None:
    hostile = 'A & B <a:t> "x" \x00\x01]]>'
    _, slides = _open(build_pptx(_report(brief={"problem": hostile})))
    assert 'A & B <a:t> "x" ]]>' in _texts(slides[1])


def test_changed_scenario_leaves_assumptions_out() -> None:
    _, slides = _open(build_pptx(_report(scenario=None, scenarioChanged=True)))
    everything = "\n".join(map(_texts, slides))
    assert "Hypothèses clés" not in everything
    assert "a changé depuis ce run" in everything


def test_fit_prefers_the_largest_size_then_cuts() -> None:
    assert fit("court", 200, 40, (20, 12)).size == 20
    cut = fit("mot " * 200, 100, 30, (20, 12))
    assert cut.cut and cut.size == 12 and cut.paragraphs[-1].endswith("…")
    assert text_width(shorten("un libellé beaucoup trop long", 60, 12), 12) <= 60
