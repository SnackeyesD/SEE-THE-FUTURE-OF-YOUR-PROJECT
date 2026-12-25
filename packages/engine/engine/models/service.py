from __future__ import annotations

from collections.abc import Mapping

import numpy as np

from ..events import EventModifiers
from ..scenario import BreakEven
from .base import (
    CAPACITY_METRICS,
    COMMON_OPTIONS,
    FINANCING_METRICS,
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
        "unit_price", "Prix moyen d'une prestation", "currency/unit", minimum=0.0, group="prix"
    ),
    InputSpec(
        "unit_cost",
        "Coût variable par prestation",
        "currency/unit",
        minimum=0.0,
        group="couts",
    ),
    InputSpec(
        "wage_per_post_monthly",
        "Salaire mensuel par poste, charges comprises",
        "currency/month",
        minimum=0.0,
        group="couts",
    ),
    InputSpec(
        "fixed_costs_monthly",
        "Autres coûts fixes mensuels, hors salaires",
        "currency/month",
        minimum=0.0,
        group="couts",
    ),
    InputSpec(
        "demand_mean_monthly",
        "Demande moyenne mensuelle",
        "prestations/mois",
        minimum=0.0,
        group="demande",
    ),
    InputSpec(
        "demand_cv",
        "Coefficient de variation de la demande",
        "sans unité",
        minimum=0.0,
        maximum=5.0,
        default=0.2,
        required=False,
        group="demande",
    ),
    InputSpec(
        "staff_count",
        "Postes de travail (personnes ou machines)",
        "postes",
        minimum=0.01,
        group="capacite",
    ),
    InputSpec(
        "services_per_day",
        "Prestations par poste et par jour",
        "prestations/jour",
        minimum=0.001,
        group="capacite",
    ),
    InputSpec(
        "working_days_monthly",
        "Jours ouvrés par mois",
        "jours/mois",
        minimum=1.0,
        maximum=31.0,
        group="capacite",
    ),
    InputSpec(
        "max_occupancy",
        "Taux d'occupation maximal réaliste",
        "fraction",
        minimum=0.01,
        maximum=1.0,
        group="capacite",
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


class ServiceModel(DeclaredModel):
    """Activité qui vend du temps ou des prestations, limitée par sa capacité."""

    name = "service"
    title = "Service"
    summary = (
        "Vente de prestations, mois par mois : un prix moyen, une demande, des salaires par "
        "poste et des coûts fixes, sans stock. Les ventes d'un mois sont limitées à la "
        "capacité : postes × prestations par poste et par jour × jours ouvrés × taux "
        "d'occupation maximal, car un planning n'est jamais plein (trajets, absences, creux). "
        "La demande au-delà est refusée, pas reportée au mois suivant."
    )
    inputs = INPUT_SPECS
    event_targets = ("unit_cost", "fixed_costs_monthly", "demand_mean_monthly")
    metrics = (*CAPACITY_METRICS, *FINANCING_METRICS)
    sold_label = "prestations"
    limitation = (
        "Une seule prestation moyenne ; ne compte ni le stock, ni les abonnements, et la "
        "demande refusée est perdue."
    )
    fits = {"sells": ("service",), "limit": ("capacity", "demand"), "billing": ("purchase",)}

    def break_even(self, samples: Mapping[str, np.ndarray]) -> BreakEven:
        mean_price = float(samples["unit_price"].mean())
        mean_wages = float((samples["staff_count"] * samples["wage_per_post_monthly"]).mean())
        mean_fixed = (
            float(samples["fixed_costs_monthly"].mean())
            + mean_wages
            + monthly_depreciation(samples)
            + monthly_interest(samples)
        )
        unit_margin = collected_price(samples) - float(samples["unit_cost"].mean())
        units = mean_fixed / unit_margin if unit_margin > 0 else None
        return BreakEven(
            monthly_fixed_costs=mean_fixed,
            unit_margin=unit_margin,
            break_even_units_monthly=units,
            break_even_revenue_monthly=units * mean_price if units is not None else None,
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
        demand_mean = inputs["demand_mean_monthly"]
        demand_matrix = event_matrix(demand_mean, "demand_mean_monthly", modifiers)
        demand_matrix = ramped_demand(inputs, demand_mean, demand_matrix, horizon)
        base = demand_mean[None, :] if demand_matrix is None else demand_matrix
        sigma = np.sqrt(np.log1p(inputs["demand_cv"] ** 2))
        seasonal = seasonality[np.arange(horizon) % seasonality.shape[0]][:, None]
        demand = np.maximum(base * seasonal * np.exp(sigma * noise.T - 0.5 * sigma**2), 0.0)

        staff = inputs["staff_count"]
        theoretical = staff * inputs["services_per_day"] * inputs["working_days_monthly"]
        capacity = theoretical * inputs["max_occupancy"]
        sold = np.minimum(demand, capacity)

        revenue = sold * inputs["unit_price"]
        purchases = sold * series("unit_cost")
        cash_costs = (
            purchases
            + staff * inputs["wage_per_post_monthly"]
            + series("fixed_costs_monthly")
        )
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
        units_sold = sold.sum(axis=0)

        return BatchResult(
            profit=profit_monthly.sum(axis=0),
            revenue_monthly=revenue.T,
            profit_monthly=profit_monthly.T,
            demand_monthly=demand.T,
            sold_monthly=sold.T,
            tax_monthly=tax.T,
            costs_monthly=(costs + tax).T,
            cash_monthly=cash.T,
            cash_end=cash[-1],
            units_sold=units_sold,
            unmet_demand=demand.sum(axis=0) - units_sold,
            occupancy=units_sold / (theoretical * horizon),
            capacity=capacity,
            financing=funding,
        )
