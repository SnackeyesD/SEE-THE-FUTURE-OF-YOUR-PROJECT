import { t } from "@see/i18n";
import type { SimulationResult } from "@see/protocol";
import { Card, FanChart, Stat } from "@see/ui";

import { formatCurrency, formatMonths, formatNumber } from "../../lib/format";
import { fanPointsFromMonthly } from "../cockpit/FanChartPanel";


type Bound = number | null | undefined;

function band(low: Bound, high: Bound, format: (value: number) => string): string | undefined {
  return typeof low === "number" && typeof high === "number"
    ? t("P10–P90 : {low} – {high}", { low: format(low), high: format(high) })
    : undefined;
}

/** Indicateurs d'un modèle à abonnés, tous calculés par le moteur. */
export function SubscriptionStats({ result }: { result: SimulationResult }) {
  const last = result.monthly.values.at(-1);
  const { clientLifetimeMonths: lifetime, acquisitionPaybackMonths: payback } = result.breakEven;
  const { meanAcquisitionCosts: spent, meanUnmetDemand: refused } = result.metrics;
  const money = (value: number) => formatCurrency(value, result.currency, { compact: true });
  const count = (value: number) => formatNumber(value);
  return (
    <>
      <Stat
        label={t("Clients actifs au dernier mois")}
        value={typeof last?.clientsP50 === "number" ? count(last.clientsP50) : t("Non disponible")}
        hint={band(last?.clientsP10, last?.clientsP90, count)}
      />
      <Stat
        label={t("Revenu mensuel récurrent")}
        value={
          typeof last?.recurringRevenueP50 === "number"
            ? formatCurrency(last.recurringRevenueP50, result.currency)
            : t("Non disponible")
        }
        hint={band(last?.recurringRevenueP10, last?.recurringRevenueP90, money)}
      />
      <Stat
        label={t("Durée moyenne d'un abonnement")}
        value={typeof lifetime === "number" ? formatMonths(lifetime) : t("Non disponible")}
        hint={typeof lifetime === "number" ? undefined : t("Aucun départ dans ce scénario")}
      />
      <Stat
        label={t("Acquisition remboursée en")}
        value={typeof payback === "number" ? formatMonths(payback) : t("Non disponible")}
        tone={
          typeof payback === "number" && typeof lifetime === "number" && payback > lifetime
            ? "danger"
            : undefined
        }
        hint={
          typeof payback !== "number"
            ? t("Le prix ne couvre pas le coût d'un client")
            : typeof spent === "number"
              ? t("Dépenses d'acquisition : {spent}", { spent: money(spent) })
              : undefined
        }
      />
      {typeof refused === "number" ? (
        <Stat
          label={t("Nouveaux clients refusés")}
          value={count(refused)}
          hint={t("Nombre maximal de clients atteint, sur tout l'horizon")}
        />
      ) : null}
    </>
  );
}

export function ClientsFan({ result }: { result: SimulationResult }) {
  const points = fanPointsFromMonthly(result.monthly.values, "clients");
  if (points.length === 0) return null;
  return (
    <Card className="chart-card chart-card--wide">
      <FanChart
        points={points}
        title={t("Clients actifs par mois")}
        description={t("Fourchette P10–P90 et médiane : clients restés, plus les nouveaux.")}
        formatValue={(value) => formatNumber(value)}
        ariaLabel={t("Éventail P10–P90 des clients actifs par mois")}
      />
    </Card>
  );
}
