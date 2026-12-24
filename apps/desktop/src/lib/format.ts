import { getLocale, t } from "@see/i18n";
const CODE = /^[A-Za-z]{3}$/;

/** Décimales d'usage de la devise : 0 pour le yen ou le franc CFA, 2 pour l'euro. */
function currencyDigits(code: string): number {
  return (
    new Intl.NumberFormat(getLocale(), { style: "currency", currency: code }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

export function formatCurrency(
  value: number,
  currency: string,
  options: { compact?: boolean; maximumFractionDigits?: number } = {},
): string {
  // Une devise inconnue n'est jamais remplacée par une autre.
  if (!CODE.test(currency)) return `${formatNumber(value, 2)} ${currency}`.trim();
  const code = currency.toUpperCase();
  return new Intl.NumberFormat(getLocale(), {
    style: "currency",
    currency: code,
    maximumFractionDigits: options.maximumFractionDigits ?? currencyDigits(code),
    notation: options.compact ? "compact" : "standard",
  }).format(value);
}

export function formatMonths(value: number): string {
  const months = formatNumber(value, 1);
  return months === "1" ? t("{month} mois", { month: months }) : t("{months} mois", { months });
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat(getLocale(), {
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatPercent(value: number, digits = 1): string {
  return new Intl.NumberFormat(getLocale(), {
    style: "percent",
    maximumFractionDigits: digits,
  }).format(value);
}

/**
 * Probabilité issue du moteur. Une borne empirique n'est jamais présentée
 * comme certaine : au-delà de 99,9 % (ou en dessous de 0,1 %) on affiche une
 * borne, pas « 100 % ».
 */
export function formatProbability(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return t("non disponible");
  }
  if (value >= 0.999) return `≥ ${formatPercent(0.999)}`;
  if (value > 0 && value <= 0.001) return `≤ ${formatPercent(0.001)}`;
  if (value <= 0) return formatPercent(0);
  return formatPercent(value, digits);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(getLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatMicros(value: number): string {
  return `${new Intl.NumberFormat(getLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value / 1_000_000)} USD`;
}

export function formatDuration(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  if (value < 1000) return `${Math.round(value)} ms`;
  return `${formatNumber(value / 1000, 1)} s`;
}
