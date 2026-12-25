from __future__ import annotations

from collections.abc import Mapping

import numpy as np

from ..events import EventModifiers
from ..scenario import BreakEven
from .base import (
    COMMON_OPTIONS,
    FINANCING_METRICS,
    SUBSCRIPTION_METRICS,
    BatchResult,
    DeclaredModel,
    InputSpec,
    depreciation,
    event_matrix,
    monthly_depreciation,
    ramped_demand,
)
from .financing import collected_price, financing, monthly_interest

INPUT_SPECS: tuple[InputSpec, ...] = (
    InputSpec("initial_cash", "Trésorerie initiale", "currency", minimum=0.0, group="finance"),
    InputSpec(
        "unit_price", "Prix mensuel de l'abonnement", "currency/month", minimum=0.0, group="prix"
    ),
    InputSpec(
        "unit_cost",
        "Coût mensuel par client actif",
        "currency/month",
        minimum=0.0,
        group="couts",
    ),
    InputSpec(
        "acquisition_cost",
        "Coût d'acquisition par nouveau client",
        "currency/unit",
        minimum=0.0,
        group="couts",
    ),
    InputSpec(
        "fixed_costs_monthly",
        "Coûts fixes mensuels",
        "currency/month",
        minimum=0.0,
        group="couts",
    ),
    InputSpec(
        "demand_mean_monthly",
        "Nouveaux clients par mois",
        "clients/mois",
        minimum=0.0,
        group="demande",
    ),
    InputSpec(
        "churn_rate_monthly",
        "Part des clients qui partent chaque mois",
        "fraction par mois",
        minimum=0.0,
        maximum=1.0,
        group="demande",
        warn_above=0.15,
        warning=(
            "Vérifiez que ce taux est mensuel : à 15 % par mois, environ 86 % des clients "
            "sont partis au bout d'un an."
        ),
    ),
    InputSpec(
        "initial_clients",
        "Clients déjà abonnés au départ",
        "clients",
        minimum=0.0,
        default=0.0,
        required=False,
        group="demande",
    ),
    InputSpec(
        "demand_cv",
        "Coefficient de variation des nouveaux clients",
        "sans unité",
        minimum=0.0,
        maximum=5.0,
        default=0.2,
        required=False,
        group="demande",
    ),
    InputSpec(
        "max_clients",
        "Nombre maximal de clients actifs (0 : sans limite)",
        "clients",
        minimum=0.0,
        default=0.0,
        required=False,
        group="capacite",
        option=True,
    ),
    InputSpec(
        "tax_rate",
        "Taux d'imposition sur le bénéfice",
        "fraction",
        minimum=0.0,
        maximum=1.0,
        default=0.0,
        required=False,
        group="finance",
    ),
    *COMMON_OPTIONS,
)


class SubscriptionModel(DeclaredModel):
    """Activité dont les clients paient chaque mois jusqu'à leur départ."""

    name = "subscription"
    title = "Abonnement"
    summary = (
        "Clients qui paient chaque mois, comme un logiciel en ligne, une salle de sport ou une "
        "newsletter payante. Clients d'un mois = clients du mois précédent moins les départs, "
        "plus les nouveaux. Un nouveau client coûte une acquisition, puis paie dès son premier "
        "mois. Au-delà du nombre maximal de clients, s'il est précisé, les nouveaux sont refusés."
    )
    inputs = INPUT_SPECS
    event_targets = ("unit_cost", "fixed_costs_monthly", "demand_mean_monthly")
    metrics = (*SUBSCRIPTION_METRICS, "unmet_demand", *FINANCING_METRICS)
    sold_label = "clients actifs"
    limitation = (
        "Une seule formule, payée au mois ; le taux de départ est le même pour les anciens et "
        "les nouveaux clients, et les paiements annuels d'avance ne sont pas comptés."
    )
    fits = {
        "sells": ("goods", "service", "made", "other"),
        "limit": ("capacity", "demand"),
        "billing": ("subscription",),
    }

    def break_even(self, samples: Mapping[str, np.ndarray]) -> BreakEven:
        """Clients actifs à garder pour couvrir les charges fixes.

        Garder ce nombre oblige à remplacer les départs : la marge d'un client
        supporte donc sa part mensuelle du coût d'acquisition.
        """

        mean_price = float(samples["unit_price"].mean())
        gross_margin = collected_price(samples) - float(samples["unit_cost"].mean())
        churn = samples["churn_rate_monthly"]
        mean_churn = float(churn.mean())
        acquisition = samples["acquisition_cost"]
        unit_margin = gross_margin - float((churn * acquisition).mean())
        mean_fixed = (
            float(samples["fixed_costs_monthly"].mean())
            + monthly_depreciation(samples)
            + monthly_interest(samples)
        )
        units = mean_fixed / unit_margin if unit_margin > 0 else None
        return BreakEven(
            monthly_fixed_costs=mean_fixed,
            unit_margin=unit_margin,
            break_even_units_monthly=units,
            break_even_revenue_monthly=units * mean_price if units is not None else None,
            client_lifetime_months=1.0 / mean_churn if mean_churn > 0 else None,
            acquisition_payback_months=(
                float(acquisition.mean()) / gross_margin if gross_margin > 0 else None
            ),
        )

    def simulate_batch(
        self,
        inputs: Mapping[str, np.ndarray],
        noise: np.ndarray,
        seasonality: np.ndarray,
        modifiers: EventModifiers | None = None,
    ) -> BatchResult:
        run_count, horizon = noise.shape
        if run_count == 0:
            raise ValueError("un lot de simulation ne peut pas être vide")

        def series(key: str) -> np.ndarray:
            matrix = event_matrix(inputs[key], key, modifiers)
            return inputs[key][None, :] if matrix is None else matrix

        # Toutes les matrices ont un mois par ligne et un run par colonne.
        arrivals_mean = inputs["demand_mean_monthly"]
        arrivals_matrix = event_matrix(arrivals_mean, "demand_mean_monthly", modifiers)
        arrivals_matrix = ramped_demand(inputs, arrivals_mean, arrivals_matrix, horizon)
        base = arrivals_mean[None, :] if arrivals_matrix is None else arrivals_matrix
        sigma = np.sqrt(np.log1p(inputs["demand_cv"] ** 2))
        seasonal = seasonality[np.arange(horizon) % seasonality.shape[0]][:, None]
        demand = np.maximum(base * seasonal * np.exp(sigma * noise.T - 0.5 * sigma**2), 0.0)

        limit = inputs["max_clients"]
        limited = bool(np.any(limit > 0.0))
        ceiling = np.where(limit > 0.0, limit, np.inf)
        kept_share = 1.0 - inputs["churn_rate_monthly"]
        clients = np.empty_like(demand)
        joined = np.empty_like(demand) if limited else demand
        active = inputs["initial_clients"]
        for month in range(horizon):
            active = active * kept_share
            if limited:
                np.minimum(demand[month], np.maximum(ceiling - active, 0.0), out=joined[month])
            active = active + joined[month]
            clients[month] = active

        revenue = clients * inputs["unit_price"]
        acquisition = joined * inputs["acquisition_cost"]
        purchases = clients * series("unit_cost")
        cash_costs = purchases + acquisition + series("fixed_costs_monthly")
        amortised = depreciation(inputs, horizon)
        costs = cash_costs if amortised is None else cash_costs + amortised
        funding = financing(inputs, horizon)
        if funding is not None:
            costs = costs + funding.charge(revenue)
        taxable = revenue - costs
        tax = np.maximum(taxable, 0.0) * inputs["tax_rate"]
        profit_monthly = taxable - tax

        opening = inputs["initial_cash"]
        if amortised is not None:
            opening = opening - inputs["investment"]
        cash = opening + np.cumsum(revenue - cash_costs - tax, axis=0)
        if funding is not None:
            cash = cash + funding.cash_shift(revenue, purchases)

        return BatchResult(
            profit=profit_monthly.sum(axis=0),
            revenue_monthly=revenue.T,
            profit_monthly=profit_monthly.T,
            demand_monthly=demand.T,
            sold_monthly=clients.T,
            tax_monthly=tax.T,
            costs_monthly=(costs + tax).T,
            cash_monthly=cash.T,
            cash_end=cash[-1],
            units_sold=clients.sum(axis=0),
            unmet_demand=(demand - joined).sum(axis=0) if limited else None,
            clients_monthly=clients.T,
            acquisition_costs=acquisition.sum(axis=0),
            financing=funding,
        )
