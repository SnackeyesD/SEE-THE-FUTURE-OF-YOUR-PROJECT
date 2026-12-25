from __future__ import annotations

from ..errors import UnknownModelError
from .base import (
    INPUT_GROUPS,
    BatchResult,
    DeclaredModel,
    InputSpec,
    SimulationModel,
    is_money,
    unit_label,
)
from .choice import FIT_QUESTIONS, CarriedScenario, carry_over
from .production import ProductionModel
from .retail_depot import RetailDepotModel
from .service import ServiceModel
from .subscription import SubscriptionModel

MODELS: dict[str, SimulationModel] = {
    RetailDepotModel.name: RetailDepotModel(),
    ServiceModel.name: ServiceModel(),
    SubscriptionModel.name: SubscriptionModel(),
    ProductionModel.name: ProductionModel(),
}


def get_model(name: str) -> SimulationModel:
    try:
        return MODELS[name]
    except KeyError as exc:
        raise UnknownModelError(name) from exc


__all__ = [
    "FIT_QUESTIONS",
    "INPUT_GROUPS",
    "MODELS",
    "BatchResult",
    "CarriedScenario",
    "DeclaredModel",
    "InputSpec",
    "ProductionModel",
    "RetailDepotModel",
    "ServiceModel",
    "SimulationModel",
    "SubscriptionModel",
    "carry_over",
    "get_model",
    "is_money",
    "unit_label",
]
