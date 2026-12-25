"""Emprunt, impayés et délais de paiement, communs à tous les modèles (ADR 0026).

Un modèle ajoute ``charge`` à ses coûts et ``cash_shift`` à sa trésorerie. Les
intérêts et les impayés pèsent sur le profit ; le capital emprunté et les délais
ne touchent que la trésorerie.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class Loan:
    """Échéancier à mensualités constantes, un mois par ligne."""

    interest: np.ndarray
    capital: np.ndarray
    balance: np.ndarray


def loan_schedule(
    amount: np.ndarray, annual_rate: np.ndarray, months: np.ndarray, horizon: int
) -> Loan:
    """Emprunt reçu au début du mois 1, première mensualité à la fin du mois 1."""

    rate = annual_rate / 12.0
    term = np.maximum(np.rint(months), 1.0)
    with np.errstate(divide="ignore", invalid="ignore"):
        payment = np.where(rate > 0.0, amount * rate / -np.expm1(-term * np.log1p(rate)),
                           amount / term)
    interest = np.zeros((horizon, amount.shape[0]), dtype=np.float64)
    capital = np.zeros_like(interest)
    balance = np.zeros_like(interest)
    due = amount
    for month in range(horizon):
        interest[month] = due * rate
        # La dernière mensualité solde le prêt, sans reste d'arrondi.
        capital[month] = np.where(
            month + 1 >= term, due, np.minimum(payment - interest[month], due)
        )
        due = due - capital[month]
        balance[month] = due
    return Loan(interest, capital, balance)


def outstanding(flow: np.ndarray, delay: np.ndarray) -> np.ndarray:
    """Montants encore dus en fin de mois quand ``flow`` est réglé ``delay`` mois plus tard.

    Un délai de 1,5 mois règle la moitié du montant au bout d'un mois et l'autre
    moitié au bout de deux.
    """

    horizon, runs = flow.shape
    total = np.concatenate([np.zeros((1, runs)), np.cumsum(flow, axis=0)])
    whole = np.floor(delay).astype(np.int64)
    share = delay - whole
    last = np.arange(1, horizon + 1)[:, None]
    recent = np.take_along_axis(total, np.maximum(last - whole, 0), axis=0)
    older = np.take_along_axis(total, np.maximum(last - whole - 1, 0), axis=0)
    return total[1:] - (recent * (1.0 - share) + older * share)


@dataclass
class Financing:
    loan: Loan | None
    unpaid: np.ndarray | None
    late_share: np.ndarray
    late_delay: np.ndarray
    supplier_delay: np.ndarray
    loan_balance_end: np.ndarray | None = None
    receivables_end: np.ndarray | None = None
    payables_end: np.ndarray | None = None

    def charge(self, revenue: np.ndarray, month: int | None = None) -> np.ndarray | float:
        """Intérêts et impayés, pour un mois ou pour toute la durée."""

        interest: np.ndarray | float = 0.0
        if self.loan is not None:
            interest = self.loan.interest if month is None else self.loan.interest[month]
        return interest if self.unpaid is None else interest + revenue * self.unpaid

    def cash_shift(self, revenue: np.ndarray, purchases: np.ndarray) -> np.ndarray:
        """Écart cumulé de trésorerie, à ajouter au solde de fin de mois.

        ``revenue`` et ``purchases`` ont un mois par ligne et un run par colonne.
        """

        shift = -np.cumsum(np.broadcast_to(self.charge(revenue), revenue.shape), axis=0)
        if self.loan is not None:
            shift = shift + self.loan.balance
            self.loan_balance_end = self.loan.balance[-1]
        if np.any((self.late_share > 0.0) & (self.late_delay > 0.0)):
            collected = revenue if self.unpaid is None else revenue * (1.0 - self.unpaid)
            receivables = outstanding(collected * self.late_share, self.late_delay)
            shift = shift - receivables
            self.receivables_end = receivables[-1]
        if np.any(self.supplier_delay > 0.0):
            payables = outstanding(purchases, self.supplier_delay)
            shift = shift + payables
            self.payables_end = payables[-1]
        return shift


def financing(inputs: Mapping[str, np.ndarray], horizon: int) -> Financing | None:
    """``None`` si aucune option n'est saisie : le calcul reste alors identique au bit près."""

    amount = inputs.get("loan_amount")
    if amount is None:
        return None
    unpaid, late = inputs["unpaid_share"], inputs["late_payment_share"]
    supplier = inputs["supplier_delay_months"]
    late_delay = inputs["late_payment_delay_months"]
    borrowed = bool(np.any(amount))
    if not (borrowed or np.any(unpaid) or np.any(late * late_delay) or np.any(supplier)):
        return None
    return Financing(
        loan=loan_schedule(amount, inputs["loan_annual_rate"], inputs["loan_months"], horizon)
        if borrowed else None,
        unpaid=unpaid if np.any(unpaid) else None,
        late_share=late,
        late_delay=late_delay,
        supplier_delay=supplier,
    )


def monthly_interest(samples: Mapping[str, np.ndarray]) -> float:
    """Intérêts mensuels moyens pendant la durée du prêt, pour le point mort."""

    amount = samples.get("loan_amount")
    if amount is None or not np.any(amount):
        return 0.0
    rate = samples["loan_annual_rate"] / 12.0
    term = np.maximum(np.rint(samples["loan_months"]), 1.0)
    with np.errstate(divide="ignore", invalid="ignore"):
        payment = np.where(rate > 0.0, amount * rate / -np.expm1(-term * np.log1p(rate)),
                           amount / term)
    return float((payment - amount / term).mean())


def collected_price(samples: Mapping[str, np.ndarray]) -> float:
    """Prix moyen réellement encaissé, impayés déduits."""

    price, unpaid = samples["unit_price"], samples.get("unpaid_share")
    if unpaid is None or not np.any(unpaid):
        return float(price.mean())
    return float((price * (1.0 - unpaid)).mean())
