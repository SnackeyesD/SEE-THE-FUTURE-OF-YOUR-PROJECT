from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest
from conftest import make_scenario

from engine import EngineError, Scenario, SimulationConfig, build_provenance, simulate

SERVICE = {
    "initial_cash": {"value": 1_000},
    "unit_price": {"value": 50},
    "unit_cost": {"value": 10},
    "wage_per_post_monthly": {"value": 1_000},
    "fixed_costs_monthly": {"value": 500},
    "demand_mean_monthly": {"value": 60},
    "demand_cv": {"value": 0},
    "staff_count": {"value": 2},
    "services_per_day": {"value": 5},
    "working_days_monthly": {"value": 20},
    "max_occupancy": {"value": 0.5},
}


def service(horizon: int = 3, **assumptions: float) -> Scenario:
    values = {**SERVICE, **{key: {"value": value} for key, value in assumptions.items()}}
    return Scenario.model_validate(
        {"name": "Service", "model": "service", "currency": "EUR",
         "horizonMonths": horizon, "assumptions": values}
    )


def run(scenario: Scenario, runs: int = 20):
    return simulate(scenario, SimulationConfig(runs=runs, seed=7))


def test_deterministic_case_matches_a_hand_calculation() -> None:
    # 60 ventes : 3 000 de recettes, 600 de variable, 2 000 de salaires, 500 de fixes.
    result = run(service())
    assert result.metrics.p50 == pytest.approx(3 * -100)
    assert result.metrics.mean_cash_end == pytest.approx(1_000 - 300)
    assert result.metrics.mean_occupancy == pytest.approx(60 / 200)
    assert result.metrics.mean_capacity_monthly == pytest.approx(100)
    assert result.metrics.mean_unmet_demand == pytest.approx(0)
    assert result.metrics.mean_end_stock is None
    assert result.break_even.break_even_units_monthly == pytest.approx(2_500 / 40)


def test_sales_stop_at_the_capacity() -> None:
    result = run(service(demand_mean_monthly=1_000))
    assert [month.mean_units_sold for month in result.monthly.values] == pytest.approx([100] * 3)
    assert result.metrics.mean_unmet_demand == pytest.approx(3 * 900)
    assert result.metrics.mean_occupancy == pytest.approx(0.5)


def test_investment_is_paid_once_in_cash_and_spread_in_profit() -> None:
    base, invested = run(service(horizon=4)), run(
        service(horizon=4, investment=1_200, investment_life_months=12)
    )
    # Seule la part de l'horizon pèse sur le profit ; la trésorerie paie tout au mois 1.
    assert base.metrics.p50 - invested.metrics.p50 == pytest.approx(400)
    for before, after in zip(base.monthly.values, invested.monthly.values, strict=True):
        assert before.cash_p50 - after.cash_p50 == pytest.approx(1_200)
        assert before.mean_profit - after.mean_profit == pytest.approx(100)


def test_depreciation_never_exceeds_the_investment() -> None:
    base = run(service(horizon=6))
    invested = run(service(horizon=6, investment=1_000, investment_life_months=2.5))
    assert base.metrics.p50 - invested.metrics.p50 == pytest.approx(1_000)


@pytest.mark.parametrize("model", ["service", "retail_depot"])
def test_ramp_goes_from_the_first_share_to_full_demand(model: str) -> None:
    options = {"ramp_start_share": 0.2, "ramp_months": 5}
    if model == "service":
        scenario = service(horizon=6, **options)
    else:
        scenario = make_scenario(
            horizonMonths=6, assumptions={key: {"value": v} for key, v in options.items()}
        )
    full = scenario.assumptions["demand_mean_monthly"].value
    demand = [month.mean_demand / full for month in run(scenario).monthly.values]
    assert demand == pytest.approx([0.2, 0.4, 0.6, 0.8, 1.0, 1.0])


def test_neutral_options_do_not_change_a_result() -> None:
    noisy = {"demand_cv": {"value": 0.3}}
    neutral = {"investment": {"value": 0}, "ramp_start_share": {"value": 1}}
    plain = run(make_scenario(assumptions=noisy), 500)
    same = run(make_scenario(assumptions={**noisy, **neutral}), 500)
    assert plain.metrics == same.metrics
    assert plain.monthly == same.monthly
    assert plain.break_even == same.break_even
    exposed = {entry.hypothesis for entry in plain.sensitivity}
    assert "investment" not in exposed and "ramp_months" not in exposed


def test_depot_investment_only_touches_cash_and_profit() -> None:
    invested = {"investment": {"value": 120}, "investment_life_months": {"value": 24}}
    base, after = run(make_scenario()), run(make_scenario(assumptions=invested))
    assert base.metrics.p50 - after.metrics.p50 == pytest.approx(60)
    assert base.metrics.mean_cash_end - after.metrics.mean_cash_end == pytest.approx(120)
    assert base.metrics.mean_units_sold == after.metrics.mean_units_sold


def test_incomplete_ramp_is_refused() -> None:
    with pytest.raises(EngineError, match="ramp_start_share"):
        run(service(ramp_months=6))


def test_first_runs_are_a_prefix_of_a_longer_calculation() -> None:
    payload = json.loads(
        (Path(__file__).parents[3] / "data/examples/service-salon-toronto/template.json")
        .read_text(encoding="utf-8")
    )
    scenario = Scenario.model_validate(payload["scenario"])
    reference = run(scenario, 1_000).run_sample
    for size in (1, 257, 500):
        sample = run(scenario, size).run_sample
        for name in ("profit_monthly", "cash_monthly", "revenue_monthly"):
            np.testing.assert_array_equal(getattr(sample, name), getattr(reference, name)[:size])


def test_capacity_metrics_have_a_provenance() -> None:
    scenario = service(demand_mean_monthly=1_000)
    result = run(scenario)
    assert build_provenance(result, scenario, "unmet_demand_mean")["value"] == pytest.approx(2_700)
    assert build_provenance(result, scenario, "occupancy_mean")["unit"] == "%"
    with pytest.raises(ValueError, match="indisponible"):
        build_provenance(run(make_scenario()), make_scenario(), "occupancy_mean")
