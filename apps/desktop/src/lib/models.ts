import {
  EVENT_CATALOG,
  FIT_QUESTIONS,
  INPUT_GROUPS,
  MODEL_CATALOG,
  type EventCatalogEntry,
  type ModelDeclaration,
  type ModelInput,
  type Scenario,
} from "@see/protocol";

/**
 * Modèles de calcul déclarés par le moteur (`catalog.generated.ts`). Les bornes
 * et les libellés ne sont jamais recopiés ici.
 */
export const DEFAULT_MODEL = MODEL_CATALOG[0].name as "retail_depot";

export type ModelName = NonNullable<Scenario["model"]>;

export const MODELS = MODEL_CATALOG;

export { FIT_QUESTIONS, INPUT_GROUPS };

const BY_NAME = new Map(MODEL_CATALOG.map((model) => [model.name, model]));

export function modelOf(name: string | null | undefined): ModelDeclaration | undefined {
  return BY_NAME.get(name ?? DEFAULT_MODEL);
}

export function modelInputs(name: string | null | undefined): ModelInput[] {
  return modelOf(name)?.inputs ?? [];
}

export function modelInput(
  name: string | null | undefined,
  key: string,
): ModelInput | undefined {
  return modelInputs(name).find((input) => input.key === key);
}

export function inputLabel(name: string | null | undefined, key: string): string {
  return modelInput(name, key)?.label ?? key;
}

/** Événements applicables à un modèle, limités aux cibles qu'il déclare. */
export function modelEvents(name: string | null | undefined): EventCatalogEntry[] {
  const targets = new Set(modelOf(name)?.eventTargets ?? []);
  return EVENT_CATALOG.flatMap((entry) => {
    const allowedTargets = entry.allowedTargets.filter((target) => targets.has(target.id));
    if (allowedTargets.length === 0) return [];
    const target = allowedTargets.find((item) => item.id === entry.target) ?? allowedTargets[0];
    return [{ ...entry, allowedTargets, target: target.id, targetLabel: target.label }];
  });
}

export function isMoneyUnit(unit: string): boolean {
  return unit === "currency" || unit.startsWith("currency/");
}

/** Unité lisible : la devise vient du projet, jamais du modèle. */
export function unitLabel(unit: string, currency: string): string {
  switch (unit) {
    case "currency":
      return currency;
    case "currency/unit":
      return `${currency}/unité`;
    case "currency/month":
      return `${currency}/mois`;
    default:
      return unit;
  }
}
