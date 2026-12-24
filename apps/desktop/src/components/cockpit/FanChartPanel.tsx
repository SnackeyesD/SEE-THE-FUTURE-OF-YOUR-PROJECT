import { t } from "@see/i18n";
import type { MonthlyAverage } from "@see/protocol";
import {
  FanChart,
  Tabs,
  type CashCdfPoint,
  type FanPoint,
  type GhostSeries,
} from "@see/ui";
import { useMemo } from "react";

import { formatCurrency, formatNumber, formatProbability } from "../../lib/format";

export type FanMode = "cash" | "profit" | "clients";

const MODES = [
  { id: "cash", get label() { return t("Trésorerie"); } },
  { id: "profit", get label() { return t("Profit"); } },
];

const CLIENTS_MODE = { id: "clients", get label() { return t("Clients"); } };

const TITLES: Record<FanMode, string> = {
  get cash() { return t("Trésorerie par mois"); },
  get profit() { return t("Profit par mois"); },
  get clients() { return t("Clients actifs par mois"); },
};

/** Convertit les bandes mensuelles du moteur en points d'éventail. */
export function fanPointsFromMonthly(
  monthly: readonly MonthlyAverage[],
  mode: FanMode,
): FanPoint[] {
  const points: FanPoint[] = [];
  for (const entry of monthly) {
    const [p10, p50, p90] = {
      cash: [entry.cashP10, entry.cashP50, entry.cashP90],
      profit: [entry.profitP10, entry.profitP50, entry.profitP90],
      clients: [entry.clientsP10, entry.clientsP50, entry.clientsP90],
    }[mode];
    if (
      typeof p10 !== "number" ||
      typeof p50 !== "number" ||
      typeof p90 !== "number" ||
      !Number.isFinite(p10) ||
      !Number.isFinite(p50) ||
      !Number.isFinite(p90)
    ) {
      continue;
    }
    points.push({ month: entry.index, p10, p50, p90 });
  }
  return points;
}

/**
 * Éventail du cockpit : sélection trésorerie / profit / clients (modèle à abonnés), seuil de trésorerie
 * minimale et fantômes épinglés. La probabilité sous le seuil vient de la CDF
 * du moteur, jamais d'un recalcul.
 */
export function FanChartPanel({
  monthly,
  currency,
  cdf,
  mode: requestedMode,
  ghosts,
  threshold,
  selectedMonth,
  onModeChange,
  onThresholdChange,
  onSelectMonth,
}: {
  monthly: readonly MonthlyAverage[];
  currency: string;
  cdf?: readonly CashCdfPoint[] | null;
  mode: FanMode;
  ghosts?: readonly GhostSeries[];
  threshold: number;
  selectedMonth: number | null;
  onModeChange: (mode: FanMode) => void;
  onThresholdChange: (value: number, commit: boolean) => void;
  onSelectMonth: (month: number) => void;
}) {
  const clients = useMemo(() => fanPointsFromMonthly(monthly, "clients"), [monthly]);
  // Un autre modèle n'a pas de clients : l'éventail revient à la trésorerie.
  const mode = requestedMode === "clients" && clients.length === 0 ? "cash" : requestedMode;
  const points = useMemo(() => fanPointsFromMonthly(monthly, mode), [monthly, mode]);

  return (
    <section className="cockpit-fan" aria-label={t("Éventail des résultats")}>
      <Tabs
        items={clients.length > 0 ? [...MODES, CLIENTS_MODE] : MODES}
        value={mode}
        onChange={(id) => onModeChange(id as FanMode)}
        ariaLabel={t("Mesure affichée dans l'éventail")}
      />

      {points.length === 0 ? (
        <p className="ui-muted">
          {t("Bandes P10–P90 non disponibles pour cette mesure : lancez un calcul pour les obtenir.")}
        </p>
      ) : (
        <FanChart
          points={points}
          ghosts={mode === "cash" ? ghosts : []}
          threshold={
            mode === "cash"
              ? {
                  value: threshold,
                  label: t("Trésorerie minimale"),
                  cdf,
                  onChange: (value) => onThresholdChange(value, false),
                  onCommit: (value) => onThresholdChange(value, true),
                }
              : undefined
          }
          selectedMonth={selectedMonth}
          onSelectMonth={onSelectMonth}
          formatValue={(value) =>
            mode === "clients"
              ? formatNumber(value)
              : formatCurrency(value, currency, { compact: true })
          }
          formatMonth={(month) => `M${month}`}
          formatProbability={(probability) => formatProbability(probability)}
          title={TITLES[mode]}
          description={
            mode === "cash"
              ? t("Bande P10–P90 de la trésorerie mensuelle. Le seuil interroge la CDF du moteur.")
              : mode === "profit"
                ? t("Bande P10–P90 du profit mensuel, tous runs retenus.")
                : t("Bande P10–P90 des clients actifs : clients restés, plus les nouveaux.")
          }
          ariaLabel={
            mode === "cash"
              ? t("Éventail de trésorerie avec bande P10–P90, seuil de trésorerie minimale et fantômes")
              : mode === "profit"
                ? t("Éventail de profit avec bande P10–P90")
                : t("Éventail des clients actifs avec bande P10–P90")
          }
        />
      )}
    </section>
  );
}
