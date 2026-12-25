"""Chiffres du dossier, définis une seule fois pour tous les formats.

Chaque ligne porte la valeur brute du moteur et son type. Le Markdown et le PDF
l'arrondissent ; le classeur Excel l'écrit telle quelle dans une cellule typée.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from engine import get_model
from engine.i18n import t

from .formatting import format_ratio
from .models import ReportInput

CASH_ALERT_PROBABILITY = 0.3
"""Au-delà, un projet rentable est signalé comme à court d'argent (même seuil que l'écran)."""

FactKind = Literal["money", "ratio", "number", "months", "month"]


@dataclass(frozen=True)
class Fact:
    label: str
    values: tuple[float | None, ...]
    """Une valeur, ou P10, P50 et P90."""
    kind: FactKind
    decimals: int = 0
    unit: str = ""


def _money(label: str, *values: float | None) -> Fact:
    return Fact(label, values, "money")


def _ratio(label: str, value: float | None) -> Fact:
    return Fact(label, (value,), "ratio")


def result_facts(report: ReportInput) -> list[Fact]:
    metrics = report.result.metrics
    facts = [
        _money(t("Profit cumulé P10"), metrics.p10),
        _money(t("Profit cumulé P50"), metrics.p50),
        _money(t("Profit cumulé P90"), metrics.p90),
        _money(t("Profit moyen"), metrics.mean_profit),
        _ratio(t("Probabilité de perte"), metrics.loss_probability),
        _ratio(t("Probabilité de profit positif"), metrics.profit_positive_probability),
        _money(t("Chiffre d'affaires moyen"), metrics.mean_revenue),
        _money(t("Coûts moyens"), metrics.mean_costs),
        _ratio(t("Marge nette moyenne"), metrics.mean_profit_margin),
        _money(t("Trésorerie minimale P50"), metrics.min_cash_p50),
        _money(t("Trésorerie minimale P10"), metrics.min_cash_p10),
        _money(t("Besoin de financement P50"), metrics.financing_need_p50),
        _money(t("Besoin de financement P90"), metrics.financing_need_p90),
        _ratio(t("Probabilité d'atteindre le point mort"), metrics.break_even_probability),
        Fact(t("Mois médian du point mort"), (metrics.median_break_even_month,), "month"),
    ]
    model = get_model(report.result.model)
    if "occupancy" in model.metrics:
        sold = t(model.sold_label)
        facts += [
            Fact(t("Capacité vendable par mois"), (metrics.mean_capacity_monthly,), "number", 1,
                 sold),
            _ratio(t("Taux d'occupation moyen"), metrics.mean_occupancy),
            Fact(t("Demande refusée sur l'horizon"), (metrics.mean_unmet_demand,), "number", 1,
                 sold),
        ]
        if "units_lost" in model.metrics:
            facts.append(Fact(t("Unités perdues ou invendues sur l'horizon"),
                              (metrics.mean_units_lost,), "number", 1))
    facts += [
        _money(label, value)
        for label, value in (
            (t("Emprunt restant dû à la fin de l'horizon"), metrics.mean_loan_balance_end),
            (t("Ventes pas encore encaissées à la fin"), metrics.mean_receivables_end),
            (t("Achats pas encore payés à la fin"), metrics.mean_payables_end),
        )
        if value is not None
    ]
    if "clients" in model.metrics:
        facts += _subscription_facts(report)
    return facts


def _subscription_facts(report: ReportInput) -> list[Fact]:
    values = report.result.monthly.values
    last = values[-1] if values else None
    economics = report.result.break_even

    def band(name: str) -> tuple[float | None, ...]:
        return tuple(getattr(last, f"{name}_p{q}", None) for q in (10, 50, 90))

    return [
        Fact(t("Clients actifs au dernier mois (P10 / P50 / P90)"), band("clients"), "number"),
        _money(t("Revenu mensuel récurrent au dernier mois (P10 / P50 / P90)"),
               *band("recurring_revenue")),
        _money(t("Dépenses d'acquisition moyennes"),
               report.result.metrics.mean_acquisition_costs),
        Fact(t("Durée moyenne d'un abonnement"), (economics.client_lifetime_months,), "months"),
        Fact(t("Remboursement du coût d'acquisition"),
             (economics.acquisition_payback_months,), "months"),
    ]


def break_even_facts(report: ReportInput) -> list[Fact]:
    break_even = report.result.break_even
    model = get_model(report.result.model)
    sold = (
        t("Clients actifs au point mort")
        if "clients" in model.metrics
        else t("Ventes mensuelles au point mort ({unit})", unit=t(model.sold_label))
    )
    return [
        _money(t("Charges fixes mensuelles"), break_even.monthly_fixed_costs),
        _money(t("Marge unitaire"), break_even.unit_margin),
        Fact(sold, (break_even.break_even_units_monthly,), "number", 1),
        _money(t("Chiffre d'affaires mensuel au point mort"),
               break_even.break_even_revenue_monthly),
    ]


def result_notes(report: ReportInput) -> list[str]:
    metrics = report.result.metrics
    notes: list[str] = []
    if any(entry.hypothesis == "investment" for entry in report.result.sensitivity):
        notes.append(t(
            "L'investissement est payé en trésorerie le premier mois et réparti dans le "
            "profit sur sa durée d'amortissement."
        ))
    share = metrics.cash_negative_probability or 0
    if metrics.p50 > 0 and share > CASH_ALERT_PROBABILITY:
        notes.append(t(
            "Attention : ce projet est rentable dans le scénario médian, mais sa "
            "trésorerie passe sous zéro dans {share} des simulations.",
            share=format_ratio(share),
        ))
    return notes
