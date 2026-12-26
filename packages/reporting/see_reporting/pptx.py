"""Pitch PowerPoint du dossier : plan fixe, dix diapositives au plus (ADR 0029).

Une diapositive sans donnée est omise. Un texte trop long est coupé et repris en
entier dans les notes de l'orateur. Les chiffres viennent du moteur.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass, field

from engine import get_model
from engine.i18n import format_months, get_language, msg, t
from engine.models import InputSpec

from .facts import CASH_ALERT_PROBABILITY, break_even_facts, result_facts, result_notes
from .formatting import format_date, format_money, format_number, format_optional, format_ratio
from .markdown import (
    ACTOR_LABELS,
    DISCLAIMER,
    SCENARIO_CHANGED,
    format_input,
    hypothesis_source,
    input_label,
    render_fact,
)
from .models import ReportInput, ReportOpinion
from .ooxml import xml_text
from .pptx_charts import bar_chart, line_chart
from .pptx_parts import C, Chart, Slide, emu, frame, write_presentation
from .textfit import fit, shorten

LEFT, WIDE = 48.0, 864.0
TOP, BOTTOM = 96.0, 486.0
MAX_KEY_ASSUMPTIONS = 8
MAX_DRIVERS = 6
MAX_CHECKS = 4
_LANGUAGES = {"fr": "fr-FR", "en": "en-US", "es": "es-ES", "de": "de-DE", "pt-BR": "pt-BR"}

SIMULATED = msg(
    "Avis rédigés par une IA qui joue un rôle : ni étude de marché, ni accord d'une "
    "banque. À confirmer sur le terrain."
)


@dataclass
class Page:
    """Diapositive en cours de construction ; ``full`` garde les textes coupés."""

    title: str
    slide: Slide = field(default_factory=Slide)
    full: list[str] = field(default_factory=list)

    def __post_init__(self) -> None:
        self.heading(self.title, 28.0, 50.0, (28, 24, 20))

    def _next(self) -> int:
        return len(self.slide.shapes) + 2

    def heading(self, text: str, y: float, h: float, sizes: tuple[int, ...]) -> None:
        self.slide.shapes = [
            shape for shape in self.slide.shapes if '<p:ph type="title"/>' not in shape
        ]
        fitted = fit(text, WIDE / 1.06, h, sizes)
        if fitted.cut:
            self.full.append(text)
        self.slide.shapes.insert(0, (
            '<p:sp><p:nvSpPr><p:cNvPr id="1000" name="Title"/><p:cNvSpPr>'
            '<a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>'
            f"<p:spPr>{frame(LEFT, y, WIDE, h)}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>"
            + "".join(_paragraph(part, fitted.size, bold=True)
                      for part in fitted.paragraphs or [""])
            + "</p:txBody></p:sp>"
        ))

    def text(self, value: str, x: float, y: float, w: float, h: float, *,
             sizes: tuple[int, ...] = (18, 16, 14, 12), colour: str = "tx1", bold: bool = False,
             label: str = "", bullets: bool = False) -> None:
        fitted = fit(value, w / (1.06 if bold else 1) - (14 if bullets else 0), h, sizes)
        if fitted.cut:
            self.full.append(f"{label} : {value}" if label else value)
        self.slide.shapes.append(_box(
            self._next(), x, y, w, h,
            "".join(_paragraph(part, fitted.size, colour, bold, bullets)
                    for part in fitted.paragraphs) or "<a:p/>",
        ))

    def card(self, x: float, y: float, w: float, h: float) -> None:
        self.slide.shapes.append(
            f'<p:sp><p:nvSpPr><p:cNvPr id="{self._next()}" name="Card"/><p:cNvSpPr/><p:nvPr/>'
            f'</p:nvSpPr><p:spPr>{frame(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/>'
            '</a:prstGeom><a:solidFill><a:schemeClr val="bg2"/></a:solidFill><a:ln><a:noFill/>'
            "</a:ln></p:spPr></p:sp>"
        )

    def panel(self, label: str, value: str, x: float, y: float, w: float, h: float, *,
              sizes: tuple[int, ...] = (20, 18, 16, 14, 12), bullets: bool = False) -> None:
        self.card(x, y, w, h)
        self.text(label, x + 18, y + 14, w - 36, 20, sizes=(14, 12), colour="accent1", bold=True)
        self.text(value, x + 18, y + 42, w - 36, h - 56, sizes=sizes, label=label,
                  bullets=bullets)

    def figure(self, label: str, value: str, x: float, y: float, w: float, h: float,
               colour: str = "tx1") -> None:
        self.card(x, y, w, h)
        self.text(label, x + 14, y + 12, w - 28, 34, sizes=(13, 12, 11), colour="tx2")
        self.text(value, x + 14, y + 52, w - 28, h - 60, sizes=(24, 20, 16, 13), bold=True,
                  colour=colour, label=label)

    def chart(self, chart: Chart, description: str, x: float, y: float, w: float,
              h: float) -> None:
        self.slide.charts.append(chart)
        self.slide.shapes.append(
            f'<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="{self._next()}" name="Chart" '
            f'descr="{xml_text(description)}"/><p:cNvGraphicFramePr/><p:nvPr/>'
            f'</p:nvGraphicFramePr>{frame(x, y, w, h, "p")}<a:graphic><a:graphicData uri="{C}">'
            f'<c:chart xmlns:c="{C}" r:id="rId{len(self.slide.charts) + 2}"/>'
            "</a:graphicData></a:graphic></p:graphicFrame>"
        )

    def table(self, header: Sequence[str], rows: Sequence[Sequence[str]],
              widths: Sequence[float], y: float, height: float) -> None:
        size = 13
        columns = "".join(f'<a:gridCol w="{emu(width)}"/>' for width in widths)
        body = ""
        for index, row in enumerate([header, *rows]):
            cells = ""
            for width, value in zip(widths, row, strict=True):
                shown = shorten(value, (width - 20) / (1.06 if index == 0 else 1), size)
                fill = "accent1" if index == 0 else "bg2"
                cells += (
                    "<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>"
                    + _paragraph(shown, size, "bg1" if index == 0 else "tx1", index == 0)
                    + f'</a:txBody><a:tcPr marL="{emu(10)}" marR="{emu(10)}" anchor="ctr">'
                    f'<a:solidFill><a:schemeClr val="{fill}"/></a:solidFill></a:tcPr></a:tc>'
                )
            body += f'<a:tr h="{emu(height)}">{cells}</a:tr>'
        self.slide.shapes.append(
            f'<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="{self._next()}" name="Table"/>'
            "<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp=\"1\"/></p:cNvGraphicFramePr><p:nvPr/>"
            "</p:nvGraphicFramePr>"
            + frame(LEFT, y, sum(widths), height * (len(rows) + 1), "p")
            + '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/'
            f'table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>{columns}</a:tblGrid>{body}</a:tbl>'
            "</a:graphicData></a:graphic></p:graphicFrame>"
        )


def _paragraph(text: str, size: int, colour: str = "tx1", bold: bool = False,
               bullet: bool = False) -> str:
    mark = (
        f'<a:pPr marL="{emu(14)}" indent="-{emu(14)}"><a:buFont typeface="Arial"/>'
        '<a:buChar char="•"/></a:pPr>' if bullet else ""
    )
    return (
        f'<a:p>{mark}<a:r><a:rPr lang="{_LANGUAGES[get_language()]}" sz="{size * 100}" '
        f'b="{int(bold)}"><a:solidFill><a:schemeClr val="{colour}"/></a:solidFill>'
        '<a:latin typeface="+mn-lt"/></a:rPr>'
        f"<a:t>{xml_text(text)}</a:t></a:r></a:p>"
    )


def _box(identifier: int, x: float, y: float, w: float, h: float, paragraphs: str) -> str:
    return (
        f'<p:sp><p:nvSpPr><p:cNvPr id="{identifier}" name="Text"/><p:cNvSpPr txBox="1"/><p:nvPr/>'
        f'</p:nvSpPr><p:spPr>{frame(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
        '<a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" '
        f'bIns="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>{paragraphs}</p:txBody></p:sp>'
    )


def build_pptx(report: ReportInput) -> bytes:
    currency = report.result.currency or report.project.currency
    builders: tuple[Callable[[ReportInput, str], Page | None], ...] = (
        _cover, _problem, _offer, _business_model, _assumptions, _results, _cash, _risks,
        _opinions, _request,
    )
    slides = []
    for number, page in enumerate(
        (page for build in builders if (page := build(report, currency)) is not None), 1
    ):
        page.text(str(number), 880, 504, 32, 16, sizes=(11,), colour="tx2")
        if page.full:
            page.slide.notes += ["", t("Texte complet :"), *page.full]
        slides.append(page.slide)
    return write_presentation(slides, _LANGUAGES[get_language()])


def _source(report: ReportInput) -> str:
    result = report.result
    return t(
        "Simulation, pas une prévision garantie · {runs} runs · graine {seed} · moteur {version}",
        runs=result.runs, seed=result.seed, version=result.engine_version,
    )


def _sourced(page: Page, report: ReportInput) -> Page:
    """Pied de page et notes communs aux diapositives chiffrées."""

    page.text(_source(report), LEFT, 504, 800, 16, sizes=(11, 10), colour="tx2")
    page.slide.notes += [t(DISCLAIMER).replace("**", ""), _source(report)]
    return page


def _cover(report: ReportInput, _currency: str) -> Page:
    project, brief = report.project, report.brief
    page = Page(project.name)
    page.heading(project.name, 130, 110, (44, 36, 30, 24))
    if project.description:
        page.text(project.description, LEFT, 256, WIDE, 80, sizes=(20, 18, 16), colour="tx2")
    details = [project.sector, brief.geography if brief else None,
               format_date(report.generated_at)]
    page.text(" · ".join(item for item in details if item), LEFT, 356, WIDE, 40,
              sizes=(16, 14), colour="accent1")
    page.text(t(DISCLAIMER).replace("**", ""), LEFT, 440, WIDE, 40, sizes=(12, 11),
              colour="tx2")
    page.slide.notes.append(
        t("Présentation générée depuis un run final du projet « {project} ».",
          project=project.name)
    )
    return page


def _panels(title: str, items: Sequence[tuple[str, str | None]]) -> Page | None:
    shown = [(label, value.strip()) for label, value in items if value and value.strip()]
    if not shown:
        return None
    page = Page(title)
    gap = 24.0
    width = (WIDE - gap * (len(shown) - 1)) / len(shown)
    for index, (label, value) in enumerate(shown):
        page.panel(label, value, LEFT + index * (width + gap), TOP, width, BOTTOM - TOP,
                   sizes=(28, 24, 20, 18, 16, 14, 12))
    page.slide.notes.append(t("Texte repris du brief du projet."))
    return page


def _problem(report: ReportInput, _currency: str) -> Page | None:
    brief = report.brief
    return None if brief is None else _panels(t("Problème et client"), (
        (t("Problème"), brief.problem), (t("Client"), brief.customer)))


def _offer(report: ReportInput, _currency: str) -> Page | None:
    brief = report.brief
    return None if brief is None else _panels(t("Offre"), (
        (t("Proposition de valeur"), brief.value_proposition),
        (t("Concurrents"), brief.competitors)))


def _business_model(report: ReportInput, _currency: str) -> Page | None:
    brief = report.brief
    return None if brief is None else _panels(t("Modèle économique"), (
        (t("Revenus"), brief.revenue_model), (t("Structure de coûts"), brief.cost_structure)))


def _decimals(values: Sequence[float], spec: InputSpec | None) -> int:
    scale = 100 if spec is not None and spec.unit == "fraction" else 1
    return 0 if all(abs(v * scale - round(v * scale)) < 1e-9 for v in values) else 2


def _amount(value: float, spec: InputSpec | None, currency: str) -> str:
    return format_input(value, spec, currency, _decimals((value,), spec))


def _span(low: float, high: float, spec: InputSpec | None) -> str:
    """Fourchette sans unité : elle est déjà dans la colonne de la valeur."""

    decimals = _decimals((low, high), spec)
    write = format_ratio if spec is not None and spec.unit == "fraction" else format_number
    return f"{write(low, decimals)} – {write(high, decimals)}"


def _assumptions(report: ReportInput, currency: str) -> Page | None:
    scenario = report.scenario
    if scenario is None or not scenario.assumptions:
        return None
    model = get_model(scenario.model)
    weight = {item.hypothesis: abs(item.contribution) for item in report.result.sensitivity}
    keys = sorted(scenario.assumptions, key=lambda key: (-weight.get(key, 0.0), key))
    rows = []
    for key in keys:
        hypothesis = scenario.assumptions[key]
        spec, distribution = model.input(key), hypothesis.distribution
        low, high = hypothesis.min, hypothesis.max
        if distribution is not None and low is None and high is None:
            low, high = distribution.low, distribution.high
        span = (
            _span(low, high, spec)
            if low is not None and high is not None else t("ponctuelle")
        )
        rows.append((input_label(model, key), _amount(hypothesis.value, spec, currency),
                     span, hypothesis_source(hypothesis)[0]))
    page = Page(t("Hypothèses clés"))
    page.table((t("Hypothèse"), t("Valeur"), t("Fourchette"), t("Source")),
               rows[:MAX_KEY_ASSUMPTIONS], (280, 215, 170, 199), TOP, 40)
    page.slide.notes += [
        t("Les hypothèses qui déplacent le plus le résultat viennent en premier. Liste complète :"),
        *(" | ".join(row) for row in rows), "",
    ]
    return _sourced(page, report)


def _results(report: ReportInput, currency: str) -> Page:
    metrics = report.result.metrics
    page = Page(t("Résultats sur {months}", months=format_months(report.result.horizon_months)))
    facts = {fact.label: fact for fact in result_facts(report)}
    labels = (
        t("Profit cumulé P10"), t("Profit cumulé P50"), t("Profit cumulé P90"),
        t("Probabilité de perte"), t("Chiffre d'affaires moyen"), t("Marge nette moyenne"),
        t("Probabilité d'atteindre le point mort"), t("Mois médian du point mort"),
    )
    danger = metrics.loss_probability > 0.5
    for index, label in enumerate(labels):
        page.figure(
            label, render_fact(facts[label], currency),
            LEFT + (index % 4) * 219, TOP + (index // 4) * 140, 207, 128,
            "accent4" if index == 3 and danger else "accent1" if index == 1 else "tx1",
        )
    note = t(SCENARIO_CHANGED) if report.scenario_changed else t(
        "P10, P50 et P90 : 10 %, 50 % et 90 % des simulations finissent en dessous de ce profit.")
    page.text(note, LEFT, 392, WIDE, 60, sizes=(16, 14, 12), colour="tx2")
    page.slide.notes += [
        *(f"{fact.label} : {render_fact(fact, currency)}"
          for fact in [*facts.values(), *break_even_facts(report)]),
        "",
    ]
    return _sourced(page, report)


def _cash(report: ReportInput, currency: str) -> Page | None:
    months = report.result.monthly.values
    if not any(point.cash_p50 is not None for point in months):
        return None
    page = Page(t("Trésorerie mois par mois"))
    page.chart(
        line_chart(
            [str(point.index) for point in months],
            [
                (t("Trésorerie P90"), [point.cash_p90 for point in months], "accent2"),
                (t("Trésorerie P50"), [point.cash_p50 for point in months], "accent1"),
                (t("Trésorerie P10"), [point.cash_p10 for point in months], "accent4"),
            ],
            t("Mois"), currency,
        ),
        t("Courbes de trésorerie P10, P50 et P90, mois par mois"),
        LEFT, TOP - 6, WIDE, 350,
    )
    share = report.result.metrics.cash_negative_probability
    if share is not None:
        page.text(
            t("La trésorerie passe sous zéro dans {share} des simulations.",
              share=format_ratio(share)),
            LEFT, 450, WIDE, 36, sizes=(18, 16, 14), bold=True,
            colour="accent4" if share > CASH_ALERT_PROBABILITY else "tx1",
        )
    return _sourced(page, report)


def _risks(report: ReportInput, currency: str) -> Page | None:
    result = report.result
    drivers = [item for item in sorted(
        result.sensitivity, key=lambda item: abs(item.contribution), reverse=True
    ) if item.contribution][:MAX_DRIVERS]
    page = Page(t("Risques"))
    metrics = result.metrics
    lines = [t("Probabilité de perte : {share}", share=format_ratio(metrics.loss_probability))]
    lines.append(t("Profit cumulé dans un cas défavorable (P10) : {value}",
                   value=format_money(metrics.p10, currency)))
    if metrics.min_cash_p10 is not None:
        lines.append(t("Trésorerie la plus basse dans un cas défavorable (P10) : {value}",
                       value=format_money(metrics.min_cash_p10, currency)))
    lines += result_notes(report)
    if not drivers:
        page.panel(t("À surveiller"), "\n".join(lines), LEFT, TOP, WIDE, BOTTOM - TOP,
                   bullets=True)
        return _sourced(page, report)
    model = get_model(result.model)
    page.text(t("Ce qui déplace le plus le résultat"), LEFT, TOP, 500, 20, sizes=(14, 12),
              colour="accent1", bold=True)
    names = [input_label(model, item.hypothesis) for item in drivers]
    page.chart(
        bar_chart([shorten(name, 230, 12) for name in names],
                  (t("Contribution"), [item.contribution for item in drivers], "accent1")),
        t("Contribution des principales hypothèses à la dispersion du profit"),
        LEFT, TOP + 24, 510, BOTTOM - TOP - 24,
    )
    page.panel(t("À surveiller"), "\n".join(lines), 582, TOP, 330, BOTTOM - TOP,
               sizes=(16, 14, 13, 12), bullets=True)
    page.slide.notes += [
        t("Une contribution élevée indique une hypothèse qui déplace le résultat, "
          "pas une hypothèse certaine."),
        *(f"{name} : {format_ratio(item.contribution)}"
          for name, item in zip(names, drivers, strict=True)), "",
    ]
    return _sourced(page, report)


def _latest_opinions(report: ReportInput) -> list[ReportOpinion]:
    latest: dict[str, ReportOpinion] = {}
    for opinion in report.opinions:
        known = latest.get(opinion.actor)
        if known is None or (opinion.created_at or "") > (known.created_at or ""):
            latest[opinion.actor] = opinion
    return [latest[actor] for actor in ACTOR_LABELS if actor in latest]


def _opinions(report: ReportInput, _currency: str) -> Page | None:
    opinions = _latest_opinions(report)
    if not opinions:
        return None
    page = Page(t("Avis simulés"))
    page.text(t(SIMULATED), LEFT, 80, WIDE, 20, sizes=(14, 12), colour="accent3")
    gap = 18.0
    width = (WIDE - gap * (len(opinions) - 1)) / len(opinions)
    for index, opinion in enumerate(opinions):
        x = LEFT + index * (width + gap)
        label = t(ACTOR_LABELS[opinion.actor])
        page.card(x, 112, width, BOTTOM - 112)
        page.text(label, x + 16, 124, width - 32, 20, sizes=(14, 12), colour="accent1", bold=True)
        page.text(opinion.summary, x + 16, 150, width - 32, 150, sizes=(16, 14, 13, 12),
                  label=label)
        if opinion.objections:
            page.text(t("Objections"), x + 16, 308, width - 32, 18, sizes=(13, 12),
                      colour="tx2", bold=True)
            page.text("\n".join(opinion.objections), x + 16, 330, width - 32, 144,
                      sizes=(14, 13, 12), label=f"{label} — {t('Objections')}", bullets=True)
    page.slide.notes.append(t(SIMULATED))
    return page


def _request(report: ReportInput, currency: str) -> Page | None:
    metrics = report.result.metrics
    cards: list[tuple[str, str]] = []
    if report.scenario is not None:
        model = get_model(report.scenario.model)
        for key in ("investment", "loan_amount"):
            hypothesis = report.scenario.assumptions.get(key)
            if hypothesis is not None and hypothesis.value > 0:
                cards.append((input_label(model, key),
                              _amount(hypothesis.value, model.input(key), currency)))
    needs = (metrics.financing_need_p50, metrics.financing_need_p90)
    if any(value is not None for value in needs):
        cards += [
            (label, format_optional(value, lambda amount: format_money(amount, currency)))
            for label, value in zip(
                (t("Besoin de financement P50"), t("Besoin de financement P90")), needs,
                strict=True)
        ]
    checks = list(dict.fromkeys(
        item for opinion in _latest_opinions(report) for item in opinion.to_test
    ))
    if not cards and not checks:
        return None
    page = Page(t("Financement et prochaines étapes"))
    y = TOP
    if cards:
        width = (WIDE - 12 * (len(cards) - 1)) / len(cards)
        for index, (label, value) in enumerate(cards):
            page.figure(label, value, LEFT + index * (width + 12), y, width, 118)
        y += 130
    if metrics.financing_need_p90 is not None:
        note = (
            t("Dans au moins 90 % des simulations, l'argent de départ suffit.")
            if metrics.financing_need_p90 == 0
            else t("Le besoin de financement s'ajoute à l'argent de départ et à l'emprunt déjà "
                   "comptés dans la simulation.")
        )
        page.text(note, LEFT, y, WIDE, 40, sizes=(16, 14, 12), colour="tx2")
        y += 48
    if checks:
        page.panel(t("À vérifier avant de décider"), "\n".join(checks[:MAX_CHECKS]), LEFT, y,
                   WIDE, BOTTOM - y, sizes=(16, 14, 13, 12), bullets=True)
        page.slide.notes += [t("À vérifier avant de décider"), *checks, ""]
    return _sourced(page, report)


