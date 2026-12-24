from __future__ import annotations

from collections.abc import Mapping

import numpy as np

from ..events import EventModifiers
from ..scenario import BreakEven
from .base import (
    COMMON_OPTIONS,
    FINANCING_METRICS,
    STOCK_METRICS,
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
    InputSpec("unit_price", "Prix de vente unitaire", "currency/unit", minimum=0.0, group="prix"),
    InputSpec("unit_cost", "Coût d'achat unitaire", "currency/unit", minimum=0.0, group="couts"),
    InputSpec(
        "fixed_costs_monthly",
        "Coûts fixes mensuels",
        "currency/month",
        minimum=0.0,
        group="couts",
    ),
    InputSpec(
        "demand_mean_monthly",
        "Demande moyenne mensuelle",
        "unités/mois",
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
        "loss_rate",
        "Taux de perte mensuel du stock",
        "fraction",
        minimum=0.0,
        maximum=1.0,
        default=0.02,
        required=False,
        group="stock",
    ),
    InputSpec(
        "logistics_cost_per_unit",
        "Coût logistique unitaire",
        "currency/unit",
        minimum=0.0,
        default=0.0,
        required=False,
        group="couts",
    ),
    InputSpec(
        "target_stock_months",
        "Stock cible",
        "mois de demande",
        minimum=0.0,
        maximum=24.0,
        default=1.0,
        required=False,
        group="stock",
    ),
    InputSpec(
        "reorder_lead_time_months",
        "Délai de réapprovisionnement",
        "mois",
        minimum=0.0,
        maximum=24.0,
        default=1.0,
        required=False,
        group="stock",
    ),
    InputSpec(
        "initial_stock",
        "Stock initial",
        "unités",
        minimum=0.0,
        default=0.0,
        required=False,
        group="stock",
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

INPUTS: dict[str, InputSpec] = {spec.key: spec for spec in INPUT_SPECS}


class RetailDepotModel(DeclaredModel):
    """Modèle d'un dépôt de revente avec stock, pertes et réapprovisionnement."""

    name = "retail_depot"
    title = "Dépôt de revente"
    summary = (
        "Achat puis revente d'un produit moyen, mois par mois : un prix, un coût d'achat, "
        "une demande, un stock avec pertes et réapprovisionnement, des coûts fixes. "
        "Les ventes d'un mois sont limitées au stock disponible ce mois-là : un stock cible "
        "inférieur à 1 mois bride les ventes, et sans stock initial le début se passe sans vente."
    )
    inputs = INPUT_SPECS
    event_targets = (
        "unit_cost",
        "logistics_cost_per_unit",
        "fixed_costs_monthly",
        "demand_mean_monthly",
        "loss_rate",
        "reorder_lead_time_months",
    )
    metrics = (*STOCK_METRICS, *FINANCING_METRICS)
    limitation = (
        "Un seul produit moyen ; ne compte ni la fabrication, ni la capacité de travail, "
        "ni les abonnements."
    )
    fits = {"sells": ("goods",), "limit": ("stock", "demand"), "billing": ("purchase",)}
    benchmark_sector = "retail"
    benchmark_subsector = "alimentation_generale"

    def break_even(self, samples: Mapping[str, np.ndarray]) -> BreakEven:
        mean_price = float(samples["unit_price"].mean())
        mean_cost = float(samples["unit_cost"].mean())
        mean_logistics = float(samples["logistics_cost_per_unit"].mean())
        mean_fixed = (
            float(samples["fixed_costs_monthly"].mean())
            + monthly_depreciation(samples)
            + monthly_interest(samples)
        )
        unit_margin = collected_price(samples) - mean_cost - mean_logistics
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

        price = inputs["unit_price"]
        cost = inputs["unit_cost"]
        fixed = inputs["fixed_costs_monthly"]
        demand_mean = inputs["demand_mean_monthly"]
        demand_cv = inputs["demand_cv"]
        loss_rate = inputs["loss_rate"]
        logistics_cost = inputs["logistics_cost_per_unit"]
        target_stock_months = inputs["target_stock_months"]
        lead_time = inputs["reorder_lead_time_months"]
        tax_rate = inputs["tax_rate"]

        cost_matrix = event_matrix(cost, "unit_cost", modifiers)
        fixed_matrix = event_matrix(fixed, "fixed_costs_monthly", modifiers)
        loss_matrix = event_matrix(loss_rate, "loss_rate", modifiers)
        demand_matrix = event_matrix(demand_mean, "demand_mean_monthly", modifiers)
        logistics_matrix = event_matrix(logistics_cost, "logistics_cost_per_unit", modifiers)
        lead_matrix = event_matrix(lead_time, "reorder_lead_time_months", modifiers)

        demand_matrix = ramped_demand(inputs, demand_mean, demand_matrix, horizon)
        amortised = depreciation(inputs, horizon)
        funding = financing(inputs, horizon)
        purchases = np.empty((horizon, run_count)) if funding is not None else None

        sigma = np.sqrt(np.log1p(demand_cv**2))
        seasonal_series = seasonality[np.arange(horizon) % seasonality.shape[0]]

        # Le délai peut varier par mois : la profondeur du pipeline dépend du
        # maximum sur l'horizon, jamais d'une valeur moyenne.
        if lead_matrix is None:
            max_lead = max(1, int(np.rint(lead_time).max(initial=1.0)))
        else:
            max_lead = max(1, int(np.rint(float(lead_matrix.max()))))
        pipeline = np.zeros((run_count, max_lead + 1), dtype=np.float64)
        run_indices = np.arange(run_count)

        stock = np.array(inputs["initial_stock"], dtype=np.float64, copy=True)
        cash = np.array(inputs["initial_cash"], dtype=np.float64, copy=True)
        if amortised is not None:
            cash = cash - inputs["investment"]

        revenue_monthly = np.empty((run_count, horizon), dtype=np.float64)
        profit_monthly = np.empty((run_count, horizon), dtype=np.float64)
        demand_monthly = np.empty((run_count, horizon), dtype=np.float64)
        sold_monthly = np.empty((run_count, horizon), dtype=np.float64)
        stock_end_monthly = np.empty((run_count, horizon), dtype=np.float64)
        stockout_monthly = np.empty((run_count, horizon), dtype=np.float64)
        lost_monthly = np.empty((run_count, horizon), dtype=np.float64)
        tax_monthly = np.empty((run_count, horizon), dtype=np.float64)
        costs_monthly = np.empty((run_count, horizon), dtype=np.float64)
        cash_monthly = np.empty((run_count, horizon), dtype=np.float64)

        for month in range(horizon):
            cost_month = cost if cost_matrix is None else cost_matrix[month]
            fixed_month = fixed if fixed_matrix is None else fixed_matrix[month]
            loss_month = loss_rate if loss_matrix is None else loss_matrix[month]
            demand_base = (
                demand_mean if demand_matrix is None else demand_matrix[month]
            )
            logistics_month = (
                logistics_cost
                if logistics_matrix is None
                else logistics_matrix[month]
            )

            pipeline[:, :-1] = pipeline[:, 1:].copy()
            pipeline[:, -1] = 0.0
            arrivals = pipeline[:, 0].copy()

            stock = stock + arrivals
            lost = stock * loss_month
            available = stock - lost
            stock = available

            seasonal = seasonal_series[month]
            demand = demand_base * seasonal * np.exp(
                sigma * noise[:, month] - 0.5 * sigma**2
            )
            demand = np.maximum(demand, 0.0)
            sold = np.minimum(demand, available)
            stockout = demand > available
            stock_end = available - sold

            revenue = sold * price
            cogs = sold * cost_month
            logistics = sold * logistics_month
            loss_cost = lost * cost_month
            taxable = revenue - cogs - logistics - fixed_month - loss_cost
            if amortised is not None:
                taxable = taxable - amortised[month]
            charge = 0.0 if funding is None else funding.charge(revenue, month)
            if funding is not None:
                taxable = taxable - charge
                purchases[month] = arrivals * cost_month
            tax = np.maximum(taxable, 0.0) * tax_rate
            net = taxable - tax

            cash = cash + revenue - arrivals * cost_month - logistics - fixed_month - tax
            stock = stock_end

            revenue_monthly[:, month] = revenue
            profit_monthly[:, month] = net
            demand_monthly[:, month] = demand
            sold_monthly[:, month] = sold
            stock_end_monthly[:, month] = stock_end
            stockout_monthly[:, month] = stockout.astype(np.float64)
            lost_monthly[:, month] = lost
            tax_monthly[:, month] = tax
            costs_monthly[:, month] = cogs + logistics + fixed_month + loss_cost + tax
            if amortised is not None:
                costs_monthly[:, month] += amortised[month]
            if funding is not None:
                costs_monthly[:, month] += charge
            cash_monthly[:, month] = cash

            target = demand_base * seasonal * target_stock_months
            order_quantity = np.maximum(target - stock_end, 0.0)
            lead_month = lead_time if lead_matrix is None else lead_matrix[month]
            delay = np.clip(np.rint(lead_month).astype(np.int64), 1, max_lead)
            np.add.at(pipeline, (run_indices, delay), order_quantity)

        if funding is not None:
            cash_monthly += funding.cash_shift(revenue_monthly.T, purchases).T
            cash = cash_monthly[:, -1]

        profit = profit_monthly.sum(axis=1)
        final_cost = cost if cost_matrix is None else cost_matrix[horizon - 1]

        return BatchResult(
            profit=profit,
            revenue_monthly=revenue_monthly,
            profit_monthly=profit_monthly,
            demand_monthly=demand_monthly,
            sold_monthly=sold_monthly,
            stock_end_monthly=stock_end_monthly,
            stockout_monthly=stockout_monthly,
            lost_monthly=lost_monthly,
            tax_monthly=tax_monthly,
            costs_monthly=costs_monthly,
            cash_monthly=cash_monthly,
            cash_end=cash,
            inventory_value_end=stock_end_monthly[:, -1] * final_cost,
            units_sold=sold_monthly.sum(axis=1),
            units_lost=lost_monthly.sum(axis=1),
            financing=funding,
        )
