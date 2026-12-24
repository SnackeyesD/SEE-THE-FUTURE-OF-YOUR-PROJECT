from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest
from conftest import make_scenario

from engine import Scenario, SimulationConfig, build_provenance, simulate

SUBSCRIPTION = {
    "initial_cash": 1_000,
    "unit_price": 20,
    "unit_cost": 5,
    "acquisition_cost": 30,
    "fixed_costs_monthly": 400,
    "demand_mean_monthly": 10,
    "churn_rate_monthly": 0.1,
    "demand_cv": 0,
}


def subscription(horizon: int = 3, events: list | None = None, **assumptions: float) -> Scenario:
    values = {**SUBSCRIPTION, **assumptions}
    return Scenario.model_validate({
        "name": "Abonnement", "model": "subscription", "currency": "USD",
        "horizonMonths": horizon, "events": events or [],
        "assumptions": {key: {"value": value} for key, value in values.items()},
    })


def run(scenario: Scenario, runs: int = 20):
    return simulate(scenario, SimulationConfig(runs=runs, seed=7))


def clients(result) -> list[float]:
    return [month.clients_p50 for month in result.monthly.values]


def test_deterministic_case_matches_a_hand_calculation() -> None:
    # Clients : 100×0,9+10 = 100 chaque mois ; 2 000 de recettes, 500 de service,
    # 300 d'acquisition, 400 de fixes.
    result = run(subscription(initial_clients=100))
    assert clients(result) == pytest.approx([100] * 3)
    assert result.metrics.p50 == pytest.approx(3 * 800)
    assert result.metrics.mean_cash_end == pytest.approx(1_000 + 2_400)
    assert result.metrics.mean_acquisition_costs == pytest.approx(900)
    assert result.monthly.values[-1].recurring_revenue_p50 == pytest.approx(2_000)
    # Marge d'un client : 20 − 5 − 10 % × 30 = 12.
    assert result.break_even.break_even_units_monthly == pytest.approx(400 / 12)
    assert result.break_even.client_lifetime_months == pytest.approx(10)
    assert result.break_even.acquisition_payback_months == pytest.approx(2)
    assert result.metrics.mean_occupancy is None
    assert result.metrics.mean_end_stock is None


def test_clients_build_up_from_zero() -> None:
    assert clients(run(subscription())) == pytest.approx([10, 19, 27.1])


@pytest.mark.parametrize(("churn", "expected", "lifetime"), [
    (0, [10, 20, 30], None), (1, [10, 10, 10], 1),
])
def test_no_departure_and_total_departure_stay_finite(churn, expected, lifetime) -> None:
    result = run(subscription(churn_rate_monthly=churn))
    assert clients(result) == pytest.approx(expected)
    assert result.break_even.client_lifetime_months == lifetime
    json.dumps(result.model_dump(mode="json"), allow_nan=False)


def test_an_unknown_lifetime_is_unavailable_not_zero() -> None:
    scenario = subscription(churn_rate_monthly=0)
    with pytest.raises(ValueError, match="indisponible"):
        build_provenance(run(scenario), scenario, "client_lifetime_months")


def test_margin_that_never_repays_the_acquisition() -> None:
    result = run(subscription(unit_cost=25))
    assert result.break_even.acquisition_payback_months is None
    assert result.break_even.break_even_units_monthly is None


def test_the_cap_refuses_new_clients() -> None:
    result = run(subscription(max_clients=15))
    assert clients(result) == pytest.approx([10, 15, 15])
    # Refusés : 9 + 10 − 15 = 4, puis 13,5 + 10 − 15 = 8,5 ; ils ne coûtent rien.
    assert result.metrics.mean_unmet_demand == pytest.approx(12.5)
    assert result.metrics.mean_acquisition_costs == pytest.approx(30 * (30 - 12.5))
    assert run(subscription()).metrics.mean_unmet_demand is None


def test_clients_above_the_cap_are_kept() -> None:
    result = run(subscription(max_clients=50, initial_clients=100))
    assert clients(result) == pytest.approx([90, 81, 72.9])


def test_an_unset_cap_stays_out_of_the_results() -> None:
    plain, same = run(subscription(demand_cv=0.3), 500), run(
        subscription(demand_cv=0.3, max_clients=0), 500
    )
    assert plain.metrics == same.metrics and plain.monthly == same.monthly
    assert "max_clients" not in {entry.hypothesis for entry in plain.sensitivity}


def test_a_demand_event_only_changes_new_clients() -> None:
    event = {"id": "pub", "type": "demand_peak", "startMonth": 2,
             "durationMonths": 1, "probability": 1, "target": "demand_mean_monthly",
             "magnitude": {"kind": "empirical", "values": [2, 2]}}
    result = run(subscription(events=[event]))
    # Mois 2 : 9 restés + 20 nouveaux ; mois 3 : 26,1 restés + 10 nouveaux.
    assert clients(result) == pytest.approx([10, 29, 36.1])


def test_first_runs_are_a_prefix_of_a_longer_calculation() -> None:
    payload = json.loads(
        (Path(__file__).parents[3] / "data/examples/subscription-app-austin/template.json")
        .read_text(encoding="utf-8")
    )
    scenario = Scenario.model_validate(payload["scenario"])
    reference = run(scenario, 1_000).run_sample
    for size in (1, 257, 500):
        sample = run(scenario, size).run_sample
        for name in ("profit_monthly", "cash_monthly", "revenue_monthly", "clients_monthly"):
            np.testing.assert_array_equal(getattr(sample, name), getattr(reference, name)[:size])


def test_bands_do_not_depend_on_the_block_size() -> None:
    scenario = subscription(horizon=6, demand_cv=0.4)
    one, many = (
        simulate(scenario, SimulationConfig(runs=900, seed=7, batch_size=size))
        for size in (900, 100)
    )
    assert clients(one) == pytest.approx(clients(many))
    last = one.monthly.values[-1]
    assert last.clients_p10 < last.clients_p50 < last.clients_p90


def test_subscription_metrics_have_a_provenance() -> None:
    scenario = subscription(initial_clients=100)
    result = run(scenario)
    point = build_provenance(result, scenario, "clients_p50", 3)
    assert point["value"] == pytest.approx(100) and point["unit"] == "unités"
    assert build_provenance(result, scenario, "recurring_revenue_p50", 1)["unit"] == "USD"
    assert build_provenance(result, scenario, "acquisition_payback_months")["unit"] == "mois"
    with pytest.raises(ValueError, match="indisponible"):
        build_provenance(run(make_scenario()), make_scenario(), "clients_p50", 1)
