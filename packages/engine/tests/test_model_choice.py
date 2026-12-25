"""Correspondance entre modèles et questionnaire (ADR 0027)."""

from __future__ import annotations

from engine import Hypothesis, Scenario
from engine.models import FIT_QUESTIONS, MODELS, carry_over


def test_only_inputs_with_the_same_meaning_are_carried() -> None:
    scenario = Scenario.model_validate({
        "name": "Dépôt", "currency": "USD",
        "assumptions": {
            "initial_cash": {"value": 9_000, "source": "banque"}, "unit_price": {"value": 20},
            "unit_cost": {"value": 8}, "fixed_costs_monthly": {"value": 900},
            "demand_mean_monthly": {"value": 100}, "tax_rate": {"value": 0.2},
            "initial_stock": {"value": 50}, "investment": {"value": 4_000},
        },
        "events": [
            {"id": "price", "type": "supplier_price_rise", "startMonth": 2, "durationMonths": 3,
             "target": "logistics_cost_per_unit",
             "magnitude": {"kind": "uniform", "low": 1.1, "high": 1.2}},
            {"id": "cost", "type": "supplier_price_rise", "startMonth": 2, "durationMonths": 3,
             "target": "unit_cost", "magnitude": {"kind": "uniform", "low": 1.1, "high": 1.2}},
        ],
    })
    before = scenario.model_dump()
    carried = carry_over(scenario, MODELS["service"], MODELS["retail_depot"])

    assert set(carried.assumptions) == {"initial_cash", "tax_rate", "investment"}
    assert carried.assumptions["initial_cash"] == Hypothesis(value=9_000, source="banque")
    # Les charges fixes d'un dépôt comprennent les salaires : elles ne sont pas reprises.
    assert "fixed_costs_monthly" in carried.missing and "unit_price" in carried.missing
    assert [event.id for event in carried.events] == ["cost"]
    assert scenario.model_dump() == before


def test_every_model_answers_the_questionnaire() -> None:
    assert len(FIT_QUESTIONS) <= 3
    known = {question.id: {key for key, _ in question.options} for question in FIT_QUESTIONS}
    for model in MODELS.values():
        assert model.limitation and set(model.fits) == set(known)
        for question, answers in model.fits.items():
            assert answers and set(answers) <= known[question]
