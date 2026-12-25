"""Classeur Excel du dossier : les chiffres du moteur dans des cellules typées (ADR 0029).

Aucune formule n'est écrite, donc rien n'est recalculé par le tableur. Tout texte
est une chaîne littérale : « =1+1 » saisi par l'utilisateur reste un texte.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from engine import get_model
from engine.i18n import t

from .facts import Fact, break_even_facts, result_facts, result_notes
from .formatting import format_date
from .markdown import (
    DISCLAIMER,
    SCENARIO_CHANGED,
    describe_distribution,
    event_label,
    hypothesis_source,
    input_label,
    input_unit,
    report_title,
    target_label,
)
from .models import ReportInput
from .ooxml import content_types, package, relationships, xml_text

MAX_CELL_TEXT = 32_767
_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
_KIND = "application/vnd.openxmlformats-officedocument.spreadsheetml."

# Ordre des styles : l'indice est celui de ``cellXfs`` dans styles.xml.
_STYLES = (
    "text", "title", "header", "note", "integer", "money", "precise", "decimal", "fine",
    "percent", "percent2",
)
_FORMATS = {
    "integer": (164, "0"),
    "money": (165, "#,##0;[Red]-#,##0"),
    "precise": (166, "#,##0.00;[Red]-#,##0.00"),
    "decimal": (167, "#,##0.0"),
    "fine": (168, "0.000"),
    "percent": (169, "0.0%"),
    "percent2": (170, "0.00%"),
}


@dataclass(frozen=True)
class Number:
    """Valeur brute du moteur ; ``None`` s'affiche « non disponible », jamais 0."""

    value: float | None
    style: str


@dataclass(frozen=True)
class Text:
    value: str
    style: str = "text"


Cell = Number | Text | str


@dataclass
class Sheet:
    name: str
    widths: tuple[int, ...]
    rows: list[list[Cell]] = field(default_factory=list)
    frozen: int = 0
    """Lignes d'en-tête gardées visibles."""

    def add(self, *cells: Cell) -> None:
        self.rows.append(list(cells))

    def header(self, *titles: str) -> None:
        self.rows.append([Text(title, "header") for title in titles])


def build_xlsx(report: ReportInput) -> bytes:
    currency = report.result.currency or report.project.currency
    return write_workbook([
        _summary(report, currency),
        _assumptions(report, currency),
        _monthly(report, currency),
        _events(report),
        _provenance(report),
    ])


def _facts(sheet: Sheet, facts: list[Fact], currency: str) -> None:
    styles = {"money": "money", "ratio": "percent", "month": "integer", "months": "decimal"}
    units = {"money": currency, "month": "", "months": t("mois"), "ratio": ""}
    for fact in facts:
        style = styles.get(fact.kind) or ("decimal" if fact.decimals else "money")
        unit = units.get(fact.kind, fact.unit)
        sheet.add(fact.label, unit, *(Number(value, style) for value in fact.values))


def _summary(report: ReportInput, currency: str) -> Sheet:
    project = report.project
    result = report.result
    sheet = Sheet(t("Résumé"), (66, 18, 20, 20, 20))
    sheet.add(Text(report_title(project.name), "title"))
    sheet.add(Text(t(DISCLAIMER).replace("**", ""), "note"))
    sheet.add()
    sheet.add(t("Projet"), project.name)
    sheet.add(t("Secteur"), project.sector or t("non renseigné"))
    sheet.add(t("Scénario"), result.scenario_name)
    sheet.add(t("Devise"), currency)
    sheet.add(t("Horizon (mois)"), Number(result.horizon_months, "integer"))
    sheet.add(t("Date du dossier"), format_date(report.generated_at))
    sheet.add()
    sheet.header(t("Indicateur"), t("Unité"), t("Valeur"))
    _facts(sheet, result_facts(report), currency)
    for note in result_notes(report):
        sheet.add(Text(note, "note"))
    sheet.add()
    sheet.header(t("Point mort structurel"), t("Unité"), t("Valeur"))
    _facts(sheet, break_even_facts(report), currency)
    entries = sorted(result.sensitivity, key=lambda item: abs(item.contribution), reverse=True)
    if entries:
        model = get_model(result.model)
        sheet.add()
        sheet.header(t("Sensibilité"), t("Corrélation"), t("Contribution"))
        for entry in entries:
            sheet.add(input_label(model, entry.hypothesis), Number(entry.correlation, "fine"),
                      Number(entry.contribution, "percent"))
    return sheet


def _assumptions(report: ReportInput, currency: str) -> Sheet:
    sheet = Sheet(t("Hypothèses"), (44, 22, 16, 16, 16, 58, 44, 24, 16), frozen=1)
    sheet.header(t("Hypothèse"), t("Unité"), t("Valeur"), t("Minimum"), t("Maximum"),
                 t("Distribution"), t("Source"), t("Fiabilité"), t("Date"))
    scenario = report.scenario
    if report.scenario_changed:
        sheet.add(Text(t(SCENARIO_CHANGED), "note"))
        return sheet
    if scenario is None or not scenario.assumptions:
        sheet.add(Text(t("Aucune hypothèse enregistrée pour ce scénario."), "note"))
        return sheet
    model = get_model(scenario.model)
    for key in sorted(scenario.assumptions):
        hypothesis = scenario.assumptions[key]
        spec = model.input(key)
        unit = spec.unit if spec is not None else ""
        style = "percent2" if unit == "fraction" else (
            "fine" if unit.startswith("fraction") else "precise")
        distribution = hypothesis.distribution
        sheet.add(
            input_label(model, key),
            input_unit(spec, currency),
            Number(hypothesis.value, style),
            Number(hypothesis.min, style) if hypothesis.min is not None else "",
            Number(hypothesis.max, style) if hypothesis.max is not None else "",
            describe_distribution(distribution) if distribution is not None else t("ponctuelle"),
            *hypothesis_source(hypothesis),
        )
    if scenario.notes:
        sheet.add()
        sheet.add(Text(t("Notes du scénario : {notes}", notes=scenario.notes), "note"))
    return sheet


def _monthly(report: ReportInput, currency: str) -> Sheet:
    money = [
        (t("Chiffre d'affaires moyen"), "mean_revenue"),
        (t("Profit P10"), "profit_p10"),
        (t("Profit P50"), "profit_p50"),
        (t("Profit P90"), "profit_p90"),
        (t("Trésorerie P10"), "cash_p10"),
        (t("Trésorerie P50"), "cash_p50"),
        (t("Trésorerie P90"), "cash_p90"),
    ]
    clients = []
    if "clients" in get_model(report.result.model).metrics:
        clients = [(t("Clients actifs P{q}", q=q), f"clients_p{q}") for q in (10, 50, 90)]
        money += [(t("Revenu récurrent P{q}", q=q), f"recurring_revenue_p{q}")
                  for q in (10, 50, 90)]
    sheet = Sheet(t("Trésorerie"), (8, *(17 for _ in range(len(money) + len(clients) + 1))),
                  frozen=1)
    sheet.header(t("Mois"), *(f"{label} ({currency})" for label, _ in money),
                 *(label for label, _ in clients), t("Probabilité point mort"))
    for point in report.result.monthly.values:
        sheet.add(
            Number(point.index, "integer"),
            *(Number(getattr(point, name), "money") for _, name in [*money, *clients]),
            Number(point.break_even_probability, "percent"),
        )
    return sheet


def _events(report: ReportInput) -> Sheet:
    sheet = Sheet(t("Événements"), (34, 14, 16, 30, 40, 14, 10), frozen=1)
    sheet.header(t("Événement"), t("Mois"), t("Durée (mois)"), t("Cible"), t("Magnitude"),
                 t("Probabilité"), t("Actif"))
    events = report.scenario.events if report.scenario is not None else []
    if report.scenario_changed:
        sheet.add(Text(t(SCENARIO_CHANGED), "note"))
    elif not events:
        sheet.add(Text(t("Aucun événement activé dans ce scénario."), "note"))
    else:
        for event in sorted(events, key=lambda item: (item.start_month, item.id)):
            sheet.add(
                event_label(event.type), Number(event.start_month, "integer"),
                Number(event.duration_months, "integer"), target_label(event.target),
                describe_distribution(event.magnitude), Number(event.probability, "percent"),
                t("oui") if event.enabled else t("non"),
            )
    return sheet


def _provenance(report: ReportInput) -> Sheet:
    result = report.result
    sheet = Sheet(t("Provenance"), (44, 44))
    sheet.header(t("Élément"), t("Valeur"))
    sheet.add(t("Run"), result.run_id)
    # En texte : au-delà de 15 chiffres, un tableur arrondirait la graine.
    sheet.add(t("Graine"), str(result.seed))
    sheet.add(t("Version du moteur"), result.engine_version)
    sheet.add(t("Modèle de calcul"), t(get_model(result.model).title))
    sheet.add(t("Runs"), Number(result.runs, "integer"))
    sheet.add(t("Runs retenus"), Number(result.runs_retained, "integer"))
    sheet.add(t("Qualité"), result.quality or t("non précisée"))
    if result.convergence is not None:
        sheet.add(t("Convergence"),
                  t("stable") if result.convergence.converged else t("non stable"))
    sheet.add()
    for note in (
        t("Chaque chiffre vient du moteur ; ce classeur ne contient aucune formule."),
        t("Pour reproduire ces chiffres : relancer le même scénario avec la même "
          "graine et la même version de moteur. Une comparaison entre deux runs "
          "n'est valable que si ces deux valeurs sont identiques."),
    ):
        sheet.add(Text(note, "note"))
    if result.approximations:
        sheet.add()
        sheet.header(t("Approximations déclarées :"))
        for item in result.approximations:
            sheet.add(Text(item, "note"))
    return sheet


def write_workbook(sheets: list[Sheet]) -> bytes:
    names = _sheet_names([sheet.name for sheet in sheets])
    files = [f"xl/worksheets/sheet{index}.xml" for index in range(1, len(sheets) + 1)]
    tabs = "".join(
        f'<sheet name="{xml_text(name)}" sheetId="{index}" r:id="rId{index}"/>'
        for index, name in enumerate(names, 1)
    )
    targets = {
        f"rId{index}": ("worksheet", f"worksheets/sheet{index}.xml")
        for index in range(1, len(sheets) + 1)
    }
    targets[f"rId{len(sheets) + 1}"] = ("styles", "styles.xml")
    overrides = {"xl/workbook.xml": f"{_KIND}sheet.main+xml"}
    overrides |= {name: f"{_KIND}worksheet+xml" for name in files}
    overrides["xl/styles.xml"] = f"{_KIND}styles+xml"
    return package({
        "[Content_Types].xml": content_types(overrides),
        "_rels/.rels": relationships({"rId1": ("officeDocument", "xl/workbook.xml")}),
        "xl/workbook.xml": f'<workbook xmlns="{_MAIN}" xmlns:r="{_REL}">'
                           f"<sheets>{tabs}</sheets></workbook>",
        "xl/_rels/workbook.xml.rels": relationships(targets),
        "xl/styles.xml": _styles(),
        **{name: _sheet(sheet, index == 0)
           for index, (name, sheet) in enumerate(zip(files, sheets, strict=True))},
    })


def _sheet_names(names: list[str]) -> list[str]:
    """31 caractères au plus, sans signe interdit ni doublon."""

    result: list[str] = []
    for name in names:
        base = re.sub(r"[\[\]:*?/\\]", " ", name).strip(" '")[:31] or "Sheet"
        unique, index = base, 2
        while unique.lower() in {item.lower() for item in result}:
            suffix = f" {index}"
            unique, index = base[: 31 - len(suffix)] + suffix, index + 1
        result.append(unique)
    return result


def _sheet(sheet: Sheet, selected: bool) -> str:
    pane = (
        f'<pane ySplit="{sheet.frozen}" topLeftCell="A{sheet.frozen + 1}" '
        'activePane="bottomLeft" state="frozen"/>' if sheet.frozen else ""
    )
    columns = "".join(
        f'<col min="{index}" max="{index}" width="{width}" customWidth="1"/>'
        for index, width in enumerate(sheet.widths, 1)
    )
    rows = "".join(
        f'<row r="{line}">{"".join(_cell(cell, line, col) for col, cell in enumerate(row))}</row>'
        for line, row in enumerate(sheet.rows, 1)
    )
    active = ' tabSelected="1"' if selected else ""
    return (
        f'<worksheet xmlns="{_MAIN}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
        f'<sheetViews><sheetView{active} workbookViewId="0">{pane}'
        f"</sheetView></sheetViews><cols>{columns}</cols><sheetData>{rows}</sheetData>"
        '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>'
    )


def _cell(cell: Cell, line: int, column: int) -> str:
    place = f"{chr(65 + column)}{line}"
    if isinstance(cell, Number) and cell.value is not None:
        return f'<c r="{place}" s="{_STYLES.index(cell.style)}"><v>{cell.value!r}</v></c>'
    if isinstance(cell, Number):
        cell = t("non disponible")
    text, style = (cell.value, cell.style) if isinstance(cell, Text) else (cell, "text")
    if not text:
        return ""
    # « _x0041_ » serait décodé par Excel : le trait est échappé.
    text = re.sub(r"_(?=x[0-9A-Fa-f]{4}_)", "_x005F_", text[:MAX_CELL_TEXT])
    return (
        f'<c r="{place}" s="{_STYLES.index(style)}" t="inlineStr"><is>'
        f'<t xml:space="preserve">{xml_text(text)}</t></is></c>'
    )


def _styles() -> str:
    formats = "".join(
        f'<numFmt numFmtId="{code}" formatCode="{xml_text(text)}"/>'
        for code, text in _FORMATS.values()
    )
    fonts = {"title": 1, "header": 2, "note": 3}
    # Un texte modifié à la main dans le tableur reste un texte.
    quoted = ' quotePrefix="1"'
    wrapped = ' applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'
    cells = "".join(
        f'<xf numFmtId="{_FORMATS[name][0] if name in _FORMATS else 0}" '
        f'fontId="{fonts.get(name, 0)}" fillId="{2 if name == "header" else 0}" borderId="0" '
        f'xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"'
        f'{"" if name in _FORMATS else quoted}'
        f'{wrapped if name == "header" else "/>"}'
        for name in _STYLES
    )
    name = '<name val="Calibri"/><family val="2"/>'
    return (
        f'<styleSheet xmlns="{_MAIN}"><numFmts count="{len(_FORMATS)}">{formats}</numFmts>'
        f'<fonts count="4"><font><sz val="11"/>{name}</font>'
        f'<font><b/><sz val="16"/>{name}</font>'
        f'<font><b/><sz val="11"/><color rgb="FFFFFFFF"/>{name}</font>'
        f'<font><i/><sz val="11"/><color rgb="FF595959"/>{name}</font></fonts>'
        '<fills count="3"><fill><patternFill patternType="none"/></fill>'
        '<fill><patternFill patternType="gray125"/></fill>'
        '<fill><patternFill patternType="solid"><fgColor rgb="FF0E5A6B"/></patternFill></fill>'
        '</fills><borders count="1"><border/></borders>'
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>'
        f'</cellStyleXfs><cellXfs count="{len(_STYLES)}">{cells}</cellXfs>'
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
        "</styleSheet>"
    )
