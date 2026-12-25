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
from .retail_depot import RetailDepotModel
from .service import ServiceModel

MODELS: dict[str, SimulationModel] = {
    RetailDepotModel.name: RetailDepotModel(),
    ServiceModel.name: ServiceModel(),
}


def get_model(name: str) -> SimulationModel:
    try:
        return MODELS[name]
    except KeyError as exc:
        raise UnknownModelError(name) from exc


__all__ = [
    "INPUT_GROUPS",
    "MODELS",
    "BatchResult",
    "DeclaredModel",
    "InputSpec",
    "RetailDepotModel",
    "ServiceModel",
    "SimulationModel",
    "get_model",
    "is_money",
    "unit_label",
]
