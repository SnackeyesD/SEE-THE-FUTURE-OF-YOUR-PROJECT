"""Génère les catalogues TypeScript (événements et modèles) depuis le moteur.

Les catalogues sont des **données** du moteur (:data:`engine.EVENT_CATALOG` et
la déclaration de chaque modèle de :data:`engine.models.MODELS`).
L'UI ne doit ni les recopier à la main ni les demander au sidecar au runtime :
ce script produit ``packages/protocol/src/catalog.generated.ts`` et
``--check`` échoue si le fichier n'est plus synchronisé.

Usage :
    uv run --project packages/engine python packages/engine/scripts/export_events.py --write
    uv run --project packages/engine python packages/engine/scripts/export_events.py --check
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from engine.events import EVENT_CATALOG, EVENT_TARGETS
from engine.models import FIT_QUESTIONS, INPUT_GROUPS, MODELS

ROOT = Path(__file__).resolve().parents[3]
TARGET = ROOT / "packages/protocol/src/catalog.generated.ts"

HEADER = """// AUTO-GENERATED FILE — DO NOT EDIT BY HAND.
// Source: packages/engine/engine/events.py (EVENT_CATALOG)
//         packages/engine/engine/models (MODELS)
// Regenerate with: npm run catalog:generate
import type { DistributionSpec, ScenarioEvent } from "./generated";

export type EventType = ScenarioEvent["type"];

export type EventCatalogTarget = {
  id: string;
  label: string;
};

export type EventCatalogEntry = {
  type: EventType;
  label: string;
  description: string;
  target: string;
  targetLabel: string;
  mode: "multiplicative" | "additive";
  allowedTargets: EventCatalogTarget[];
  defaultMagnitude: DistributionSpec;
};

export type ModelInput = {
  key: string;
  label: string;
  /** Unité neutre : `currency`, `currency/unit`, `currency/month` ou un texte. */
  unit: string;
  group: string;
  required: boolean;
  minimum: number;
  maximum: number | null;
  default: number | null;
  /** Option commune à tous les modèles, sans effet tant qu'elle n'est pas saisie. */
  option: boolean;
  /** Au-delà, la valeur reste permise mais `warning` est montré. */
  warnAbove: number | null;
  warning: string | null;
  /** Options à saisir avec celle-ci. */
  needs: string[];
  /** Option principale sans laquelle celle-ci n'a pas de sens. */
  refines: string | null;
};

export type ModelDeclaration = {
  name: string;
  title: string;
  summary: string;
  inputs: ModelInput[];
  eventTargets: string[];
  /** Métriques facultatives produites ; les autres sont « non disponible ». */
  metrics: string[];
  /** Nom de ce qui est vendu, au pluriel. */
  soldLabel: string;
  /** Limite principale, à montrer avant de choisir le modèle. */
  limitation: string;
  /** Réponses du questionnaire auxquelles le modèle convient. */
  fits: Record<string, string[]>;
  benchmarkSector: string | null;
  benchmarkSubsector: string | null;
};

export type FitQuestion = {
  id: string;
  label: string;
  options: Array<{ id: string; label: string }>;
};
"""


def entries() -> list[dict[str, object]]:
    result: list[dict[str, object]] = []
    for event_type, spec in EVENT_CATALOG.items():
        result.append(
            {
                "type": event_type,
                "label": spec.label,
                "description": spec.description,
                "target": spec.target,
                "targetLabel": EVENT_TARGETS[spec.target].label,
                "mode": spec.mode,
                "allowedTargets": [
                    {"id": target, "label": EVENT_TARGETS[target].label}
                    for target in sorted(spec.allowed_targets)
                ],
                "defaultMagnitude": spec.default_magnitude.model_dump(
                    by_alias=True, exclude_none=True, mode="json"
                ),
            }
        )
    return result


def models() -> list[dict[str, object]]:
    return [
        {
            "name": model.name,
            "title": model.title,
            "summary": model.summary,
            "inputs": [
                {
                    "key": spec.key,
                    "label": spec.label,
                    "unit": spec.unit,
                    "group": spec.group,
                    "required": spec.required,
                    "minimum": spec.minimum,
                    "maximum": spec.maximum,
                    "default": spec.default,
                    "option": spec.option,
                    "warnAbove": spec.warn_above,
                    "warning": spec.warning,
                    "needs": list(spec.needs),
                    "refines": spec.refines,
                }
                for spec in model.inputs
            ],
            "eventTargets": list(model.event_targets),
            "metrics": list(model.metrics),
            "soldLabel": model.sold_label,
            "limitation": model.limitation,
            "fits": {key: list(values) for key, values in model.fits.items()},
            "benchmarkSector": model.benchmark_sector,
            "benchmarkSubsector": model.benchmark_subsector,
        }
        for model in MODELS.values()
    ]


def render() -> str:
    catalog = entries()
    body = ",\n".join(
        "  " + json.dumps(entry, ensure_ascii=False, indent=2).replace("\n", "\n  ")
        for entry in catalog
    )
    by_type = ",\n".join(
        f"  {json.dumps(entry['type'], ensure_ascii=False)}: "
        f"EVENT_CATALOG[{index}]"
        for index, entry in enumerate(catalog)
    )
    return (
        HEADER
        + "\n"
        + "export const EVENT_CATALOG: EventCatalogEntry[] = [\n"
        + body
        + ",\n];\n\n"
        + "export const EVENT_CATALOG_BY_TYPE: Record<EventType, EventCatalogEntry> = {\n"
        + by_type
        + ",\n};\n\n"
        + "/** Groupes d'hypothèses, dans l'ordre d'affichage. */\n"
        + "export const INPUT_GROUPS: Array<{ id: string; label: string }> = "
        + json.dumps(
            [{"id": key, "label": label} for key, label in INPUT_GROUPS.items()],
            ensure_ascii=False,
            indent=2,
        )
        + ";\n\n/** Questionnaire pour choisir un modèle sans IA. */\n"
        + "export const FIT_QUESTIONS: FitQuestion[] = "
        + json.dumps(
            [
                {
                    "id": question.id,
                    "label": question.label,
                    "options": [{"id": key, "label": label} for key, label in question.options],
                }
                for question in FIT_QUESTIONS
            ],
            ensure_ascii=False,
            indent=2,
        )
        + ";\n\nexport const MODEL_CATALOG: ModelDeclaration[] = "
        + json.dumps(models(), ensure_ascii=False, indent=2)
        + ";\n"
    )


def main(argv: list[str]) -> int:
    check = "--check" in argv
    content = render()
    current = TARGET.read_text(encoding="utf-8") if TARGET.exists() else None
    if check:
        if current != content:
            print(
                f"Out of date: {TARGET}. Run: npm run catalog:generate",
                file=sys.stderr,
            )
            return 1
        print("Event catalog is up to date.")
        return 0
    TARGET.write_text(content, encoding="utf-8")
    print(f"Generated {TARGET}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
