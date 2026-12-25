from __future__ import annotations

import numpy as np
import pytest
from conftest import make_scenario

from engine import EVENT_TARGETS, EngineError, SimulationConfig, build_provenance, simulate
from engine.models import INPUT_GROUPS, MODELS, BatchResult, DeclaredModel, InputSpec, unit_label
from engine.models.base import OPTIONAL_METRICS
from engine.scenario import BreakEven


class StocklessModel(DeclaredModel):
    name = "stockless"
    title = "Sans stock"
    summary = "Modèle factice."
    inputs = (InputSpec("hourly_rate", "Tarif horaire", "currency/unit", minimum=0.0),)

    def break_even(self, samples):
        return BreakEven(
            monthly_fixed_costs=0.0,
            unit_margin=float(samples["hourly_rate"].mean()),
            break_even_units_monthly=None,
            break_even_revenue_monthly=None,
        )

    def simulate_batch(self, inputs, noise, seasonality, modifiers=None):
        monthly = np.repeat(inputs["hourly_rate"][:, None], noise.shape[1], axis=1)
        zeros = np.zeros_like(monthly)
        return BatchResult(
            profit=monthly.sum(axis=1),
            revenue_monthly=monthly,
            profit_monthly=monthly,
            demand_monthly=np.ones_like(monthly),
            sold_monthly=np.ones_like(monthly),
            tax_monthly=zeros,
            costs_monthly=zeros,
            cash_monthly=monthly.cumsum(axis=1),
            cash_end=monthly.sum(axis=1),
            units_sold=np.full(noise.shape[0], float(noise.shape[1])),
        )


@pytest.fixture
def stockless(monkeypatch):
    monkeypatch.setitem(MODELS, "stockless", StocklessModel())
    base = make_scenario(currency="USD")
    hourly = {"hourly_rate": base.assumptions["unit_price"]}
    return base.model_copy(update={"model": "stockless", "assumptions": hourly})


def test_every_model_declares_known_groups_targets_and_metrics() -> None:
    for name, model in MODELS.items():
        keys = {spec.key for spec in model.inputs}
        assert model.name == name
        assert len(keys) == len(model.inputs)
        assert {spec.group for spec in model.inputs} <= set(INPUT_GROUPS)
        assert set(model.event_targets) <= keys & set(EVENT_TARGETS)
        assert set(model.metrics) <= set(OPTIONAL_METRICS)
        assert all(spec.required or spec.default is not None for spec in model.inputs)
        assert "FCFA" not in " ".join(spec.unit for spec in model.inputs)
        assert all((spec.warn_above is None) == (spec.warning is None) for spec in model.inputs)


def test_stock_metrics_are_unavailable_never_zero(stockless) -> None:
    partials = []
    result = simulate(stockless, SimulationConfig(runs=50, seed=3), on_partial=partials.append)
    for metrics in (result.metrics, partials[0].metrics):
        assert metrics.mean_units_lost is None
        assert metrics.mean_stockout_months is None
        assert metrics.mean_end_stock is None
        assert metrics.mean_inventory_value is None
    assert result.monthly.values[0].mean_stock_end is None
    assert result.monthly.values[0].stockout_probability is None
    assert result.metrics.p50 == 120.0


def test_provenance_uses_the_labels_of_the_scenario_model(stockless) -> None:
    result = simulate(stockless, SimulationConfig(runs=50, seed=3))
    payload = build_provenance(result, stockless, "profit_p50")
    assert payload["inputs"][0]["label"] == "Tarif horaire"
    assert payload["unit"] == "USD"


def test_an_event_cannot_target_an_input_the_model_does_not_have(stockless) -> None:
    event = make_scenario(
        events=[
            {
                "id": "pic",
                "type": "demand_peak",
                "startMonth": 1,
                "durationMonths": 2,
                "target": "demand_mean_monthly",
                "magnitude": {"kind": "uniform", "low": 1.1, "high": 1.2},
            }
        ]
    ).events
    with pytest.raises(EngineError, match="pas de cible"):
        simulate(stockless.model_copy(update={"events": event}), SimulationConfig(runs=10))


def test_units_use_the_project_currency() -> None:
    assert unit_label("currency", "USD") == "USD"
    assert unit_label("currency/unit", "EUR") == "EUR/unité"
    assert unit_label("unités/mois", "EUR") == "unités/mois"
