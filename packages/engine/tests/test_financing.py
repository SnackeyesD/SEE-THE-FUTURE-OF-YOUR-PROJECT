from __future__ import annotations

import numpy as np
import pytest
from conftest import make_scenario
from test_production import production, run
from test_service import service

from engine import EngineError, Scenario
from engine.models.financing import loan_schedule, outstanding


def with_options(model: str, **options: float) -> Scenario:
    if model == "production":
        return production(horizon=12, **options)
    if model == "service":
        return service(horizon=12, **options)
    if model == "subscription":
        values = {"initial_cash": 500, "unit_price": 20, "unit_cost": 5, "acquisition_cost": 10,
                  "fixed_costs_monthly": 100, "demand_mean_monthly": 10, "demand_cv": 0,
                  "churn_rate_monthly": 0.1, **options}
        return Scenario.model_validate({
            "name": "A", "model": model, "currency": "EUR", "horizonMonths": 12,
            "assumptions": {key: {"value": value} for key, value in values.items()}})
    return make_scenario(
        horizonMonths=12, assumptions={key: {"value": value} for key, value in options.items()}
    )


MODELS = pytest.mark.parametrize(
    "model", ["retail_depot", "service", "subscription", "production"]
)


def cash(result) -> np.ndarray:
    return np.array([month.cash_p50 for month in result.monthly.values])


def profits(result) -> np.ndarray:
    return np.array([month.mean_profit for month in result.monthly.values])


@pytest.mark.parametrize(("rate", "months"), [(0.0, 10), (0.06, 24), (0.12, 7)])
def test_the_capital_repaid_equals_the_amount(rate: float, months: int) -> None:
    loan = loan_schedule(np.array([1_000.0]), np.array([rate]), np.array([float(months)]), 30)
    assert loan.capital.sum() == pytest.approx(1_000)
    assert loan.balance[months - 1, 0] == 0
    payments = (loan.capital + loan.interest)[:months, 0]
    assert payments == pytest.approx([payments[0]] * months)
    if rate == 0:
        assert payments[0] == pytest.approx(1_000 / months)
        assert loan.interest.sum() == 0


def test_the_payment_matches_the_usual_formula() -> None:
    loan = loan_schedule(np.array([10_000.0]), np.array([0.06]), np.array([12.0]), 12)
    assert loan.capital[0, 0] + loan.interest[0, 0] == pytest.approx(860.664, abs=1e-3)


@MODELS
def test_loan_interest_hits_profit_and_capital_only_cash(model: str) -> None:
    base = run(with_options(model))
    lent = run(with_options(model, loan_amount=1_200, loan_annual_rate=0.12, loan_months=24))
    loan = loan_schedule(np.array([1_200.0]), np.array([0.12]), np.array([24.0]), 12)
    assert profits(base) - profits(lent) == pytest.approx(loan.interest[:, 0])
    paid = np.cumsum(loan.capital + loan.interest, axis=0)[:, 0]
    assert cash(lent) - cash(base) == pytest.approx(1_200 - paid)
    # Emprunt plus long que l'horizon : le capital restant dû est montré.
    assert lent.metrics.mean_loan_balance_end == pytest.approx(loan.balance[-1, 0])
    assert lent.metrics.mean_loan_balance_end > 0
    assert base.metrics.mean_loan_balance_end is None


@MODELS
def test_late_payments_shift_cash_and_leave_profit_alone(model: str) -> None:
    base = run(with_options(model))
    late = run(with_options(model, late_payment_share=1, late_payment_delay_months=2))
    assert profits(late) == pytest.approx(profits(base))
    revenue = np.array([month.mean_revenue for month in base.monthly.values])
    due = np.cumsum(revenue) - np.concatenate([[0, 0], np.cumsum(revenue)[:-2]])
    assert cash(base) - cash(late) == pytest.approx(due)
    assert late.metrics.mean_receivables_end == pytest.approx(revenue[-2:].sum())
    assert late.metrics.mean_payables_end is None


@MODELS
def test_unpaid_sales_cost_profit_and_are_not_receivables(model: str) -> None:
    base, unpaid = run(with_options(model)), run(with_options(model, unpaid_share=0.1))
    lost = 0.1 * np.array([month.mean_revenue for month in base.monthly.values])
    assert profits(base) - profits(unpaid) == pytest.approx(lost)
    assert cash(base) - cash(unpaid) == pytest.approx(np.cumsum(lost))
    assert unpaid.metrics.mean_receivables_end is None


@MODELS
def test_supplier_credit_only_delays_the_purchases(model: str) -> None:
    base = run(with_options(model))
    credit = run(with_options(model, supplier_delay_months=1))
    assert profits(credit) == pytest.approx(profits(base))
    assert (cash(credit) - cash(base) >= -1e-9).all()
    assert credit.metrics.mean_payables_end == pytest.approx((cash(credit) - cash(base))[-1])


def test_half_a_month_of_delay_splits_the_amount() -> None:
    flow = np.full((4, 1), 100.0)
    assert outstanding(flow, np.array([1.5]))[:, 0] == pytest.approx([100, 150, 150, 150])
    assert outstanding(flow, np.array([0.0]))[:, 0] == pytest.approx([0] * 4)
    assert outstanding(flow, np.array([24.0]))[:, 0] == pytest.approx([100, 200, 300, 400])


@MODELS
def test_neutral_values_do_not_change_a_result(model: str) -> None:
    neutral = {"loan_amount": 0, "loan_annual_rate": 0, "loan_months": 36, "unpaid_share": 0,
               "late_payment_share": 0, "late_payment_delay_months": 1,
               "supplier_delay_months": 0}
    noisy = {"demand_cv": 0.3}
    plain, same = run(with_options(model, **noisy), 300), run(
        with_options(model, **noisy, **neutral), 300
    )
    assert plain.metrics == same.metrics
    assert plain.monthly == same.monthly
    assert plain.break_even == same.break_even


def test_a_profitable_project_can_run_out_of_cash() -> None:
    result = run(production(
        horizon=6, initial_cash=0, late_payment_share=1, late_payment_delay_months=3
    ))
    assert result.metrics.p50 > 0
    assert result.metrics.cash_negative_probability == 1
    assert result.metrics.financing_need_p50 > 0


@pytest.mark.parametrize(
    ("options", "named"),
    [({"loan_amount": 100}, "loan_annual_rate, loan_months"),
     ({"loan_months": 12}, "loan_amount"),
     ({"late_payment_share": 0.5}, "late_payment_delay_months"),
     ({"late_payment_delay_months": 2}, "late_payment_share")],
)
def test_incomplete_options_are_refused(options: dict[str, float], named: str) -> None:
    with pytest.raises(EngineError, match=named):
        run(production(**options))


def test_interest_and_unpaid_sales_raise_the_break_even() -> None:
    base = run(production()).break_even
    after = run(production(
        loan_amount=1_200, loan_annual_rate=0.12, loan_months=12, unpaid_share=0.1
    )).break_even
    assert after.unit_margin == pytest.approx(base.unit_margin - 1)
    assert after.monthly_fixed_costs > base.monthly_fixed_costs
