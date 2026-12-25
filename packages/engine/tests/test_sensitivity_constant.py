from __future__ import annotations

import numpy as np

from engine.sensitivity import build_sensitivity


def test_a_certain_input_is_never_a_lever() -> None:
    rng = np.random.default_rng(1)
    profit = rng.normal(size=5_000)
    constant = np.full(5_000, 0.8)
    assert constant.std() != 0.0  # l'arrondi qui faisait passer 0,8 pour une variable

    alone = {entry.hypothesis: entry for entry in build_sensitivity(
        {"max_occupancy": constant, "demand_cv": np.full(5_000, 0.2)}, profit)}
    assert all(entry.contribution == 0.0 and entry.correlation == 0.0
               for entry in alone.values())

    mixed = {entry.hypothesis: entry for entry in build_sensitivity(
        {"max_occupancy": constant, "unit_price": profit * 2 + 1}, profit)}
    assert mixed["max_occupancy"].contribution == 0.0
    assert mixed["unit_price"].contribution == 1.0
