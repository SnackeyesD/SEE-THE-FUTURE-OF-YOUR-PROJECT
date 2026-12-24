import { t } from "@see/i18n";
import {
  EVENT_CATALOG as RAW_EVENTS,
  FIT_QUESTIONS as RAW_QUESTIONS,
  INPUT_GROUPS as RAW_GROUPS,
  MODEL_CATALOG as RAW_MODELS,
  type EventCatalogEntry,
  type ModelDeclaration,
  type ModelInput,
  type Scenario,
} from "@see/protocol";

const TEXT_FIELDS = new Set(["label", "title", "description", "limitation", "warning", "targetLabel", "summary", "soldLabel"]);

/** Copie du catalogue dont les textes se traduisent au moment où ils sont lus. */
function localized<T>(value: T): T {
  if (Array.isArray(value)) return value.map(localized) as T;
  if (typeof value !== "object" || value === null) return value;
  const copy: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === "string" && TEXT_FIELDS.has(key)) {
      Object.defineProperty(copy, key, { enumerable: true, get: () => t(item) });
    } else {
      copy[key] = localized(item);
    }
  }
  return copy as T;
}

const MODEL_CATALOG = localized(RAW_MODELS);
const EVENT_CATALOG = localized(RAW_EVENTS);
export const FIT_QUESTIONS = localized(RAW_QUESTIONS);
export const INPUT_GROUPS = localized(RAW_GROUPS);
export const EVENT_CATALOG_BY_TYPE: Record<string, EventCatalogEntry> = Object.fromEntries(
  EVENT_CATALOG.map((entry) => [entry.type, entry]),
);

/**
 * Modèles de calcul déclarés par le moteur (`catalog.generated.ts`). Les bornes
 * et les libellés ne sont jamais recopiés ici.
 */
export const DEFAULT_MODEL = MODEL_CATALOG[0].name as "retail_depot";

export type ModelName = NonNullable<Scenario["model"]>;

export const MODELS = MODEL_CATALOG;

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
      return t("{currency}/unité", { currency });
    case "currency/month":
      return t("{currency}/mois", { currency });
    default:
      return t(unit);
  }
}
