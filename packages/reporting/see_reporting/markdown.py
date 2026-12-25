"""Constructeur Markdown déterministe.

Même ``ReportInput`` (date de génération incluse) donne exactement le même
texte. Aucune horloge, aucun aléatoire, aucun accès disque ou réseau : le
rapport est une fonction pure des faits persistés.
"""

from __future__ import annotations

from collections.abc import Callable

from engine import (
    EVENT_CATALOG,
    EVENT_TARGETS,
    DistributionSpec,
    ScenarioEvent,
    get_model,
    unit_label,
)
from engine.i18n import format_months, msg, t
from engine.models import DeclaredModel, InputSpec

from .formatting import (
    format_date,
    format_money,
    format_number,
    format_optional,
    format_ratio,
)
from .models import ReportInput

CASH_ALERT_PROBABILITY = 0.3
"""Au-delà, un projet rentable est signalé comme à court d'argent (même seuil que l'écran)."""

DISCLAIMER = msg(
    "**Simulation basée sur vos hypothèses, pas une prévision garantie.** "
    "Les fourchettes décrivent la dispersion des tirages du moteur, pas une "
    "probabilité de réussite commerciale."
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


def _label(model: DeclaredModel, key: str) -> str:
    spec = model.input(key)
    return t(spec.label) if spec is not None else key


def _source_label(source: str | None) -> str:
    if not source:
        return t("non renseignée")
    # Deux origines sont écrites par l'application ; les autres viennent de l'utilisateur.
    return t(source) if source in {msg("estimation de l'agent"), msg("utilisateur")} else source


def _format_input(value: float, spec: InputSpec | None, currency: str) -> str:
    """Unité déclarée par le moteur, jamais devinée par le rapport."""

    if spec is None:
        return format_number(value, 2)
    if spec.unit == "currency":
        return format_money(value, currency, decimals=2)
    if spec.unit == "fraction":
        return format_ratio(value, 2)
    if spec.unit == "sans unité":
        return format_number(value, 2)
    return f"{format_number(value, 2)} {_unit(spec.unit, currency)}"


def _unit(unit: str, currency: str) -> str:
    if unit == "currency/unit":
        return t("{currency}/unité", currency=currency)
    if unit == "currency/month":
        return t("{currency}/mois", currency=currency)
    return t(unit_label(unit, currency))


def _assumptions(lines: list[str], report: ReportInput, currency: str) -> None:
    scenario = report.scenario
    lines.extend(["## " + t("Hypothèses et sources"), ""])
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
        value = _format_input(hypothesis.value, spec, currency)
        bounds: list[str] = []
        if hypothesis.min is not None:
            bounds.append(f"min {_format_input(hypothesis.min, spec, currency)}")
        if hypothesis.max is not None:
            bounds.append(f"max {_format_input(hypothesis.max, spec, currency)}")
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
        lines.append(
            "| "
            + " | ".join(
                [
                    _label(model, key),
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
        _label(model, key)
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


def _subscription_rows(report: ReportInput, currency: str) -> list[tuple[str, str]]:
    last = report.result.monthly.values[-1] if report.result.monthly.values else None

    def band(name: str, render: Callable[[float], str]) -> str:
        return " / ".join(
            format_optional(getattr(last, f"{name}_p{q}", None), render) for q in (10, 50, 90)
        )

    def months(value: float) -> str:
        return format_months(value)

    economics = report.result.break_even
    return [
        (
            t("Clients actifs au dernier mois (P10 / P50 / P90)"),
            band("clients", lambda v: format_number(v, 0)),
        ),
        (
            t("Revenu mensuel récurrent au dernier mois (P10 / P50 / P90)"),
            band("recurring_revenue", lambda v: format_money(v, currency)),
        ),
        (
            t("Dépenses d'acquisition moyennes"),
            _optional_money(report.result.metrics.mean_acquisition_costs, currency),
        ),
        (
            t("Durée moyenne d'un abonnement"),
            format_optional(economics.client_lifetime_months, months),
        ),
        (
            t("Remboursement du coût d'acquisition"),
            format_optional(economics.acquisition_payback_months, months),
        ),
    ]


def _results(lines: list[str], report: ReportInput, currency: str) -> None:
    metrics = report.result.metrics
    break_even = report.result.break_even
    rows = [
        (t("Profit cumulé P10"), format_money(metrics.p10, currency)),
        (t("Profit cumulé P50"), format_money(metrics.p50, currency)),
        (t("Profit cumulé P90"), format_money(metrics.p90, currency)),
        (t("Profit moyen"), format_money(metrics.mean_profit, currency)),
        (t("Probabilité de perte"), format_ratio(metrics.loss_probability)),
        (
            t("Probabilité de profit positif"),
            format_ratio(metrics.profit_positive_probability),
        ),
        (t("Chiffre d'affaires moyen"), format_money(metrics.mean_revenue, currency)),
        (t("Coûts moyens"), format_money(metrics.mean_costs, currency)),
        (t("Marge nette moyenne"), format_ratio(metrics.mean_profit_margin)),
        (t("Trésorerie minimale P50"), _optional_money(metrics.min_cash_p50, currency)),
        (t("Trésorerie minimale P10"), _optional_money(metrics.min_cash_p10, currency)),
        (t("Besoin de financement P50"), _optional_money(metrics.financing_need_p50, currency)),
        (t("Besoin de financement P90"), _optional_money(metrics.financing_need_p90, currency)),
        (
            t("Probabilité d'atteindre le point mort"),
            format_optional(metrics.break_even_probability, format_ratio),
        ),
        (
            t("Mois médian du point mort"),
            format_optional(metrics.median_break_even_month, lambda v: t("mois {month}", month=v)),
        ),
    ]
    model = get_model(report.result.model)
    if "occupancy" in model.metrics:
        rows.extend(
            [
                (
                    t("Capacité vendable par mois"),
                    format_optional(
                        metrics.mean_capacity_monthly,
                        lambda v: f"{format_number(v, 1)} {t(model.sold_label)}",
                    ),
                ),
                (
                    t("Taux d'occupation moyen"),
                    format_optional(metrics.mean_occupancy, format_ratio),
                ),
                (
                    t("Demande refusée sur l'horizon"),
                    format_optional(
                        metrics.mean_unmet_demand,
                        lambda v: f"{format_number(v, 1)} {t(model.sold_label)}",
                    ),
                ),
            ]
        )
    if "units_lost" in model.metrics and "occupancy" in model.metrics:
        rows.append(
            (
                t("Unités perdues ou invendues sur l'horizon"),
                format_optional(metrics.mean_units_lost, lambda v: format_number(v, 1)),
            )
        )
    rows.extend(
        (label, format_money(value, currency))
        for label, value in (
            (t("Emprunt restant dû à la fin de l'horizon"), metrics.mean_loan_balance_end),
            (t("Ventes pas encore encaissées à la fin"), metrics.mean_receivables_end),
            (t("Achats pas encore payés à la fin"), metrics.mean_payables_end),
        )
        if value is not None
    )
    if "clients" in model.metrics:
        rows.extend(_subscription_rows(report, currency))
    sold_at_break_even = (
        t("Clients actifs au point mort")
        if "clients" in model.metrics
        else t("Ventes mensuelles au point mort ({unit})", unit=t(model.sold_label))
    )
    break_even_rows = [
        (
            t("Charges fixes mensuelles"),
            format_money(break_even.monthly_fixed_costs, currency),
        ),
        (t("Marge unitaire"), format_money(break_even.unit_margin, currency)),
        (
            sold_at_break_even,
            format_optional(break_even.break_even_units_monthly, lambda v: format_number(v, 1)),
        ),
        (
            t("Chiffre d'affaires mensuel au point mort"),
            _optional_money(break_even.break_even_revenue_monthly, currency),
        ),
    ]
    lines.extend(
        ["## " + t("Résultats du calcul final"), "", *_header(t("Indicateur"), t("Valeur"))]
    )
    lines.extend(_row(*row) for row in rows)
    if any(entry.hypothesis == "investment" for entry in report.result.sensitivity):
        lines.extend(
            [
                "",
                t(
                    "L'investissement est payé en trésorerie le premier mois et réparti dans le "
                    "profit sur sa durée d'amortissement."
                ),
            ]
        )
    if metrics.p50 > 0 and (metrics.cash_negative_probability or 0) > CASH_ALERT_PROBABILITY:
        lines.extend(
            [
                "",
                t(
                    "Attention : ce projet est rentable dans le scénario médian, mais sa "
                    "trésorerie passe sous zéro dans {share} des simulations.",
                    share=format_ratio(metrics.cash_negative_probability),
                ),
            ]
        )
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
                    _label(model, entry.hypothesis),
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


def _event_label(kind: str) -> str:
    definition = EVENT_CATALOG.get(kind)
    return t(definition.label) if definition is not None else kind


def _target_label(target: str) -> str:
    spec = EVENT_TARGETS.get(target)
    return t(spec.label) if spec is not None else target


def _events(lines: list[str], report: ReportInput) -> None:
    scenario = report.scenario
    lines.extend(["## " + t("Événements"), ""])
    events = scenario.events if scenario is not None else []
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
                    _event_label(event.type),
                    str(event.start_month),
                    format_months(event.duration_months),
                    _target_label(event.target),
                    _distribution(event),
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


def _distribution(event: ScenarioEvent) -> str:
    return _describe(event.magnitude)


def _describe(spec: DistributionSpec) -> str:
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
