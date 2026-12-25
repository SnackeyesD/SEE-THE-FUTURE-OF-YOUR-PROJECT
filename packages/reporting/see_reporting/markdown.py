"""Constructeur Markdown déterministe.

Même ``ReportInput`` (date de génération incluse) donne exactement le même
texte. Aucune horloge, aucun aléatoire, aucun accès disque ou réseau : le
rapport est une fonction pure des faits persistés.
"""

from __future__ import annotations

from engine import (
    EVENT_CATALOG,
    EVENT_TARGETS,
    DistributionSpec,
    Hypothesis,
    get_model,
    unit_label,
)
from engine.i18n import format_months, msg, t
from engine.models import DeclaredModel, InputSpec

from .facts import Fact, break_even_facts, result_facts, result_notes
from .formatting import (
    format_date,
    format_money,
    format_number,
    format_optional,
    format_ratio,
)
from .models import ReportInput

DISCLAIMER = msg(
    "**Simulation basée sur vos hypothèses, pas une prévision garantie.** "
    "Les fourchettes décrivent la dispersion des tirages du moteur, pas une "
    "probabilité de réussite commerciale."
)

SCENARIO_CHANGED = msg(
    "Le scénario a changé depuis ce run : ses hypothèses et ses événements ne sont pas repris "
    "ici. Relancez un calcul final pour un dossier complet."
)

RELIABILITY_LABELS = {
    "official": msg("officielle"),
    "study": msg("étude"),
    "field": msg("terrain"),
    "estimate": msg("estimation"),
}

ACTOR_LABELS = {
    "client": msg("Client simulé"),
    "banker": msg("Banquier simulé"),
    "competitor": msg("Concurrent simulé"),
}

FRESHNESS_LABELS = {
    "fresh": msg("fraîche"),
    "aging": msg("vieillissante"),
    "stale": msg("périmée"),
}


def build_markdown(report: ReportInput) -> str:
    result = report.result
    currency = result.currency or report.project.currency
    lines: list[str] = []
    _cover(lines, report, currency)
    _scope(lines)
    _assumptions(lines, report, currency)
    _results(lines, report, currency)
    _monthly(lines, report, currency)
    _sensitivity(lines, report)
    _events(lines, report)
    _branches(lines, report)
    _opinions(lines, report)
    _method(lines, report)
    _traceability(lines, report)
    if report.narration:
        _narration(lines, report.narration)
    return "\n".join(lines).rstrip() + "\n"


def report_title(project_name: str) -> str:
    return t("Dossier de simulation — {name}", name=project_name)


def _row(*cells: object) -> str:
    return "| " + " | ".join(str(cell) for cell in cells) + " |"


def _header(*titles: str) -> list[str]:
    return [_row(*titles), "|" + "---|" * len(titles)]


def _cover(lines: list[str], report: ReportInput, currency: str) -> None:
    project = report.project
    result = report.result
    rows = [
        (t("Projet"), project.name),
        (t("Devise"), currency),
        (t("Secteur"), project.sector or t("non renseigné")),
        (t("Scénario"), result.scenario_name),
        (t("Horizon"), format_months(result.horizon_months)),
        (t("Graine"), result.seed),
        (t("Version du moteur"), result.engine_version),
        (t("Runs"), result.runs),
        (t("Qualité"), result.quality or t("non précisée")),
        (t("Date du dossier"), format_date(report.generated_at)),
    ]
    lines.extend(
        [
            f"# {report_title(project.name)}",
            "",
            f"> {t(DISCLAIMER)}",
            "",
            *_header(t("Élément"), t("Valeur")),
            *(_row(label, value) for label, value in rows),
            "",
        ]
    )


def _scope(lines: list[str]) -> None:
    lines.extend(
        [
            "## " + t("Ce que ce dossier contient"),
            "",
            "- " + t("des hypothèses et leur provenance, telles qu'enregistrées ;"),
            "- " + t("des agrégats produits par le moteur, sans recalcul dans le rapport ;"),
            "- " + t("les branches et versions nommées qui tracent les variantes ;"),
            "- " + t("les limites déclarées du modèle."),
            "",
            "## " + t("Ce qu'il ne contient pas"),
            "",
            "- " + t("aucune clé d'API, aucun chemin local, aucune donnée personnelle ;"),
            "- " + t("aucune prévision garantie ni recommandation d'investissement ;"),
            "- " + t("aucune narration imposée : l'explication reste facultative."),
            "",
        ]
    )


def input_label(model: DeclaredModel, key: str) -> str:
    spec = model.input(key)
    return t(spec.label) if spec is not None else key


def _source_label(source: str | None) -> str:
    if not source:
        return t("non renseignée")
    # Deux origines sont écrites par l'application ; les autres viennent de l'utilisateur.
    return t(source) if source in {msg("estimation de l'agent"), msg("utilisateur")} else source


def format_input(
    value: float, spec: InputSpec | None, currency: str, decimals: int = 2
) -> str:
    """Unité déclarée par le moteur, jamais devinée par le rapport."""

    if spec is None:
        return format_number(value, decimals)
    if spec.unit == "currency":
        return format_money(value, currency, decimals)
    if spec.unit == "fraction":
        return format_ratio(value, decimals)
    if spec.unit == "sans unité":
        return format_number(value, decimals)
    return f"{format_number(value, decimals)} {_unit(spec.unit, currency)}"


def _unit(unit: str, currency: str) -> str:
    if unit == "currency/unit":
        return t("{currency}/unité", currency=currency)
    if unit == "currency/month":
        return t("{currency}/mois", currency=currency)
    return t(unit_label(unit, currency))


def hypothesis_source(hypothesis: Hypothesis) -> tuple[str, str, str]:
    """Source, fiabilité et date déclarées."""

    provenance = hypothesis.provenance
    source = _source_label(hypothesis.source)
    reliability = t("non renseignée")
    source_date = t("non disponible")
    if provenance is not None:
        source = provenance.label or source
        if provenance.reliability:
            reliability = RELIABILITY_LABELS.get(provenance.reliability, provenance.reliability)
        source_date = format_date(provenance.source_date)
        if provenance.freshness:
            freshness = FRESHNESS_LABELS.get(provenance.freshness, provenance.freshness)
            reliability += f" ({freshness})"
        if provenance.pack_id:
            source += f" — pack {provenance.pack_id}"
    return source, reliability, source_date


def input_unit(spec: InputSpec | None, currency: str) -> str:
    if spec is None or spec.unit in {"fraction", "sans unité"}:
        return ""
    return currency if spec.unit == "currency" else _unit(spec.unit, currency)


def _assumptions(lines: list[str], report: ReportInput, currency: str) -> None:
    scenario = report.scenario
    lines.extend(["## " + t("Hypothèses et sources"), ""])
    if report.scenario_changed:
        lines.extend([t(SCENARIO_CHANGED), ""])
        return
    if scenario is None or not scenario.assumptions:
        lines.extend([t("Aucune hypothèse enregistrée pour ce scénario."), ""])
        return
    lines.extend(
        [
            *_header(
                t("Hypothèse"), t("Valeur"), t("Fourchette"), t("Source"), t("Fiabilité"), t("Date")
            ),
        ]
    )
    model = get_model(scenario.model)
    for key in sorted(scenario.assumptions):
        hypothesis = scenario.assumptions[key]
        spec = model.input(key)
        value = format_input(hypothesis.value, spec, currency)
        bounds: list[str] = []
        if hypothesis.min is not None:
            bounds.append(f"min {format_input(hypothesis.min, spec, currency)}")
        if hypothesis.max is not None:
            bounds.append(f"max {format_input(hypothesis.max, spec, currency)}")
        source, reliability, source_date = hypothesis_source(hypothesis)
        lines.append(
            "| "
            + " | ".join(
                [
                    input_label(model, key),
                    value,
                    ", ".join(bounds) or t("ponctuelle"),
                    _escape(source),
                    reliability,
                    source_date,
                ]
            )
            + " |"
        )
    lines.append("")
    if scenario.notes:
        lines.extend([t("Notes du scénario : {notes}", notes=scenario.notes), ""])
    missing_sources = sorted(
        input_label(model, key)
        for key, hypothesis in scenario.assumptions.items()
        if hypothesis.provenance is None and not hypothesis.source
    )
    if missing_sources:
        lines.extend(
            [
                t(
                    "Hypothèses sans source déclarée : {items}. Elles doivent être "
                    "remplacées par des données réelles avant toute décision.",
                    items=", ".join(missing_sources),
                ),
                "",
            ]
        )


def render_fact(fact: Fact, currency: str) -> str:
    def one(value: float) -> str:
        if fact.kind == "money":
            return format_money(value, currency)
        if fact.kind == "ratio":
            return format_ratio(value)
        if fact.kind == "months":
            return format_months(value)
        if fact.kind == "month":
            return t("mois {month}", month=int(value))
        text = format_number(value, fact.decimals)
        return f"{text} {fact.unit}" if fact.unit else text

    return " / ".join(format_optional(value, one) for value in fact.values)


def _results(lines: list[str], report: ReportInput, currency: str) -> None:
    rows = [(fact.label, render_fact(fact, currency)) for fact in result_facts(report)]
    break_even_rows = [
        (fact.label, render_fact(fact, currency)) for fact in break_even_facts(report)
    ]
    lines.extend(
        ["## " + t("Résultats du calcul final"), "", *_header(t("Indicateur"), t("Valeur"))]
    )
    lines.extend(_row(*row) for row in rows)
    for note in result_notes(report):
        lines.extend(["", note])
    lines.extend(["", "### " + t("Point mort structurel"), "", *_header(t("Élément"), t("Valeur"))])
    lines.extend(_row(*row) for row in break_even_rows)
    lines.append("")


def _monthly(lines: list[str], report: ReportInput, currency: str) -> None:
    values = report.result.monthly.values
    lines.extend(["## " + t("Trajectoire mensuelle"), ""])
    if not values:
        lines.extend([t("Aucune trajectoire mensuelle disponible."), ""])
        return
    lines.extend(
        [
            *_header(
                t("Mois"),
                t("Profit P10"),
                t("Profit P50"),
                t("Profit P90"),
                t("Trésorerie P50"),
                t("Probabilité point mort"),
            ),
        ]
    )
    for point in values:
        lines.append(
            "| "
            + " | ".join(
                [
                    str(point.index),
                    format_optional(point.profit_p10, lambda v: format_money(v, currency)),
                    format_optional(point.profit_p50, lambda v: format_money(v, currency)),
                    format_optional(point.profit_p90, lambda v: format_money(v, currency)),
                    format_optional(point.cash_p50, lambda v: format_money(v, currency)),
                    format_optional(point.break_even_probability, format_ratio),
                ]
            )
            + " |"
        )
    lines.append("")


def _sensitivity(lines: list[str], report: ReportInput) -> None:
    entries = sorted(
        report.result.sensitivity, key=lambda item: abs(item.contribution), reverse=True
    )
    model = get_model(report.result.model)
    lines.extend(["## " + t("Sensibilité"), ""])
    if not entries:
        lines.extend([t("Aucune sensibilité calculée pour ce run."), ""])
        return
    lines.extend(
        [
            *_header(t("Hypothèse"), t("Corrélation"), t("Contribution")),
        ]
    )
    for entry in entries:
        lines.append(
            "| "
            + " | ".join(
                [
                    input_label(model, entry.hypothesis),
                    format_number(entry.correlation, 3),
                    format_number(entry.contribution, 3),
                ]
            )
            + " |"
        )
    lines.extend(
        [
            "",
            t(
                "Une contribution élevée indique une hypothèse qui déplace le résultat, "
                "pas une hypothèse certaine."
            ),
            "",
        ]
    )


def event_label(kind: str) -> str:
    definition = EVENT_CATALOG.get(kind)
    return t(definition.label) if definition is not None else kind


def target_label(target: str) -> str:
    spec = EVENT_TARGETS.get(target)
    return t(spec.label) if spec is not None else target


def _events(lines: list[str], report: ReportInput) -> None:
    scenario = report.scenario
    lines.extend(["## " + t("Événements"), ""])
    events = scenario.events if scenario is not None else []
    if report.scenario_changed:
        lines.extend([t(SCENARIO_CHANGED), ""])
        return
    if not events:
        lines.extend([t("Aucun événement activé dans ce scénario."), ""])
        return
    lines.extend(
        [
            *_header(
                t("Événement"),
                t("Mois"),
                t("Durée"),
                t("Cible"),
                t("Magnitude"),
                t("Probabilité"),
                t("Actif"),
            ),
        ]
    )
    for event in sorted(events, key=lambda item: (item.start_month, item.id)):
        lines.append(
            "| "
            + " | ".join(
                [
                    event_label(event.type),
                    str(event.start_month),
                    format_months(event.duration_months),
                    target_label(event.target),
                    describe_distribution(event.magnitude),
                    format_ratio(event.probability),
                    t("oui") if event.enabled else t("non"),
                ]
            )
            + " |"
        )
    lines.append("")


def _branches(lines: list[str], report: ReportInput) -> None:
    lines.extend(["## " + t("Branches et versions"), ""])
    if not report.branches and not report.versions:
        lines.extend([t("Aucune branche ni version nommée pour ce projet."), ""])
        return
    if report.branches:
        lines.extend(
            [
                *_header(
                    t("Branche"),
                    t("Libellé"),
                    t("Parent"),
                    t("Dernier run final"),
                    t("Graine"),
                    t("Mise à jour"),
                ),
            ]
        )
        for branch in report.branches:
            lines.append(
                "| "
                + " | ".join(
                    [
                        branch.name,
                        branch.branch_label or "—",
                        branch.parent_id or t("racine"),
                        branch.last_final_run_id or t("aucun"),
                        str(branch.seed) if branch.seed is not None else t("non disponible"),
                        format_date(branch.updated_at),
                    ]
                )
                + " |"
            )
        lines.append("")
    if report.versions:
        lines.extend(
            [
                *_header(t("Version"), t("Scénario"), t("Graine"), t("Moteur"), t("Créée le")),
            ]
        )
        for version in report.versions:
            lines.append(
                "| "
                + " | ".join(
                    [
                        version.label,
                        version.scenario_id,
                        str(version.seed) if version.seed is not None else t("non disponible"),
                        version.engine_version or t("non disponible"),
                        format_date(version.created_at),
                    ]
                )
                + " |"
            )
        lines.append("")


def _opinions(lines: list[str], report: ReportInput) -> None:
    if not report.opinions:
        return
    lines.extend(
        [
            "## " + t("Avis simulés"),
            "",
            "> "
            + t(
                "Avis rédigés par une IA qui joue un rôle : ni étude de marché, ni accord d'une "
                "banque. À confirmer sur le terrain."
            ),
            "",
        ]
    )
    for opinion in report.opinions:
        title = t(ACTOR_LABELS.get(opinion.actor, msg("Avis simulé")))
        lines.extend([f"### {title} — {format_date(opinion.created_at)}", ""])
        lines.extend([_escape(opinion.summary), ""])
        for heading, items in (
            (t("Objections"), opinion.objections),
            (t("Questions"), opinion.questions),
            (t("À vérifier"), opinion.to_test),
        ):
            if items:
                lines.append(f"**{heading}**")
                lines.append("")
                lines.extend(f"- {_escape(item)}" for item in items)
                lines.append("")


def _method(lines: list[str], report: ReportInput) -> None:
    result = report.result
    lines.extend(["## " + t("Méthodologie et limites"), ""])
    lines.extend(
        [
            "- "
            + t(
                "Modèle : {model}, horizon {months} mois.",
                model=t(get_model(result.model).title),
                months=result.horizon_months,
            ),
            "- " + t("{runs} runs Monte Carlo, graine {seed}.", runs=result.runs, seed=result.seed),
            "- " + t("Le rapport ne calcule rien : il formate les agrégats du moteur."),
        ]
    )
    convergence = result.convergence
    if convergence is not None:
        lines.append(
            "- "
            + t(
                "Convergence observée : {state} ({blocks} blocs stables, variation relative "
                "maximale {change}).",
                state=t("stable") if convergence.converged else t("non stable"),
                blocks=convergence.stable_blocks,
                change=format_ratio(convergence.max_relative_change),
            )
        )
    approximations = result.approximations or []
    if approximations:
        lines.append("- " + t("Approximations déclarées :"))
        lines.extend(f"  - {item}" for item in approximations)
    lines.append("")


def _traceability(lines: list[str], report: ReportInput) -> None:
    result = report.result
    runs_retained = (
        result.runs_retained if result.runs_retained is not None else t("non disponible")
    )
    lines.extend(
        [
            "## " + t("Traçabilité"),
            "",
            *_header(t("Élément"), t("Valeur")),
            _row(t("Run"), f"`{result.run_id}`"),
            _row(t("Graine"), result.seed),
            _row(t("Version du moteur"), result.engine_version),
            _row(t("Runs retenus"), runs_retained),
            _row(t("Schéma du rapport"), report.schema_version),
            "",
            t(
                "Pour reproduire ces chiffres : relancer le même scénario avec la même "
                "graine et la même version de moteur. Une comparaison entre deux runs "
                "n'est valable que si ces deux valeurs sont identiques."
            ),
            "",
        ]
    )


def _narration(lines: list[str], narration: str) -> None:
    lines.extend(
        [
            "## " + t("Explication (facultative)"),
            "",
            "> "
            + t(
                "Texte généré par un fournisseur IA à partir des chiffres ci-dessus, "
                "puis vérifié numériquement. Il n'ajoute aucun chiffre."
            ),
            "",
            narration.strip(),
            "",
        ]
    )


def describe_distribution(spec: DistributionSpec) -> str:
    kind = spec.kind
    parts: list[str] = []
    for name in ("mean", "std", "sigma", "low", "mode", "high"):
        value = getattr(spec, name)
        if value is not None:
            parts.append(f"{name}={format_number(value, 2)}")
    if spec.values:
        parts.append(f"values={len(spec.values)}")
    if not parts:
        return kind
    return f"{kind} ({', '.join(parts)})"


def _optional_money(value: float | None, currency: str) -> str:
    return format_optional(value, lambda v: format_money(v, currency))


def _escape(value: str) -> str:
    return value.replace("|", "\\|").replace("\n", " ")
