from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest

from engine import EngineError, Scenario, SimulationConfig, build_provenance, simulate

PRODUCTION = {
    "initial_cash": 1_000,
    "unit_price": 10,
    "unit_cost": 2,
    "wage_per_post_monthly": 1_000,
    "fixed_costs_monthly": 500,
    "demand_mean_monthly": 300,
    "demand_cv": 0,
    "staff_count": 1,
    "units_per_day": 25,
    "working_days_monthly": 20,
    "loss_rate": 0.2,
}


def production(horizon: int = 3, events: list | None = None, **assumptions: float) -> Scenario:
    values = {key: {"value": value} for key, value in {**PRODUCTION, **assumptions}.items()}
    return Scenario.model_validate(
        {"name": "Atelier", "model": "production", "currency": "EUR",
         "horizonMonths": horizon, "assumptions": values, "events": events or []}
    )


def run(scenario: Scenario, runs: int = 20):
    return simulate(scenario, SimulationConfig(runs=runs, seed=7))


def test_deterministic_case_matches_a_hand_calculation() -> None:
    # 300 vendues, 375 fabriquées : 3 000 de recettes, 750 de matières, 1 500 de charges.
    result = run(production())
    metrics = result.metrics
    assert metrics.p50 == pytest.approx(3 * 750)
    assert metrics.mean_cash_end == pytest.approx(1_000 + 3 * 750)
    assert metrics.mean_units_lost == pytest.approx(3 * 75)
    assert metrics.mean_occupancy == pytest.approx(375 / 500)
    assert metrics.mean_capacity_monthly == pytest.approx(400)
    assert metrics.mean_unmet_demand == pytest.approx(0)
    assert metrics.mean_end_stock is None
    assert result.break_even.unit_margin == pytest.approx(7.5)
    assert result.break_even.break_even_units_monthly == pytest.approx(1_500 / 7.5)


@pytest.mark.parametrize(
    ("limits", "sold"),
    [({}, 400), ({"materials_max_monthly": 100}, 80), ({"materials_max_monthly": 900}, 400)],
)
def test_sales_stop_at_the_smallest_limit(limits: dict[str, float], sold: float) -> None:
    result = run(production(demand_mean_monthly=1_000, **limits))
    assert [m.mean_units_sold for m in result.monthly.values] == pytest.approx([sold] * 3)
    assert result.metrics.mean_unmet_demand == pytest.approx(3 * (1_000 - sold))


def test_an_event_can_raise_the_losses() -> None:
    event = {
        "id": "panne", "type": "power_outage", "target": "loss_rate",
        "mode": "additive", "startMonth": 2, "durationMonths": 1, "probability": 1,
        "magnitude": {"kind": "uniform", "low": 0.9, "high": 1.0},
    }
    result = run(production(events=[event]))
    # Les pertes restent bornées : jamais de fabrication infinie ni de vente négative.
    assert [m.mean_units_sold for m in result.monthly.values] == pytest.approx([300, 25, 300])
    assert np.isfinite(result.metrics.p50)


def test_example_is_reproducible_and_uses_every_financing_option() -> None:
    path = Path(__file__).parents[3] / "data/examples/production-biscuits-berlin/template.json"
    scenario = Scenario.model_validate(json.loads(path.read_text(encoding="utf-8"))["scenario"])
    result = run(scenario, 1_000)
    reference = result.run_sample
    for size in (1, 257, 500):
        sample = run(scenario, size).run_sample
        for name in ("profit_monthly", "cash_monthly", "revenue_monthly"):
            np.testing.assert_array_equal(getattr(sample, name), getattr(reference, name)[:size])
    for metric in ("loan_balance_mean", "receivables_mean", "payables_mean"):
        assert build_provenance(result, scenario, metric)["value"] > 0


def test_a_total_loss_is_refused() -> None:
    with pytest.raises(EngineError, match="loss_rate"):
        run(production(loss_rate=1))
