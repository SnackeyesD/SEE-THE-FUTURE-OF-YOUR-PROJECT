import { getLocale, t } from "@see/i18n";
import type { SurfaceMetric } from "@see/protocol";

import { formatCurrency, formatMonths, formatNumber, formatPercent, formatProbability } from "./format";

export type SurfaceMetricFormat = "currency" | "months" | "probability";

export interface SurfaceMetricSpec {
  key: SurfaceMetric;
  label: string;
  /** Unité neutre, affichée avec `unitLabel` et la devise du projet. */
  unit: string;
  format: SurfaceMetricFormat;
  /** `true` quand une valeur basse est la meilleure (ex. point mort). */
  lowerIsBetter: boolean;
}

/**
 * Catalogue des métriques exposées par la surface et la recherche d'objectif.
 * Les clés sont celles du protocole ; aucune valeur n'est calculée ici.
 */
export const SURFACE_METRICS: SurfaceMetricSpec[] = [
  {
    key: "profit_p50",
    get label() { return t("Profit médian"); },
    unit: "currency",
    format: "currency",
    lowerIsBetter: false,
  },
  {
    key: "profit_p10",
    get label() { return t("Profit P10 (pessimiste)"); },
    unit: "currency",
    format: "currency",
    lowerIsBetter: false,
  },
  {
    key: "profit_p90",
    get label() { return t("Profit P90 (optimiste)"); },
    unit: "currency",
    format: "currency",
    lowerIsBetter: false,
  },
  {
    key: "break_even_months_p50",
    get label() { return t("Point mort médian"); },
    unit: "mois",
    format: "months",
    lowerIsBetter: true,
  },
  {
    key: "financing_need_p90",
    get label() { return t("Besoin de financement P90"); },
    unit: "currency",
    format: "currency",
    lowerIsBetter: true,
  },
  {
    key: "loss_probability",
    get label() { return t("Probabilité de perte"); },
    unit: "%",
    format: "probability",
    lowerIsBetter: true,
  },
];

export const SURFACE_METRIC_BY_KEY = new Map<SurfaceMetric, SurfaceMetricSpec>(
  SURFACE_METRICS.map((spec) => [spec.key, spec]),
);

export function surfaceMetricSpec(key: SurfaceMetric): SurfaceMetricSpec {
  return SURFACE_METRIC_BY_KEY.get(key) ?? SURFACE_METRICS[0];
}

/** Formate une valeur de métrique sans jamais inventer d'unité. */
export function formatMetricValue(
  key: SurfaceMetric,
  value: number,
  currency: string,
): string {
  const spec = surfaceMetricSpec(key);
  if (spec.format === "probability") return formatProbability(value);
  if (spec.format === "months") {
    if (!Number.isFinite(value)) return t("non atteint");
    return formatMonths(value);
  }
  return formatCurrency(value, currency, { compact: Math.abs(value) >= 100_000 });
}

/** Pourcentage court, sans le préfixe « ≥ » des probabilités bornées. */
export function formatMetricAxis(key: SurfaceMetric, value: number): string {
  const spec = surfaceMetricSpec(key);
  if (spec.format === "probability") return formatPercent(value, 0);
  if (spec.format === "months") return t("{months} m", { months: formatNumber(value, 0) });
  return new Intl.NumberFormat(getLocale(), {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}
