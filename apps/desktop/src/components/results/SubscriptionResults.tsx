import type { SimulationResult } from "@see/protocol";
import { Card, FanChart, Stat } from "@see/ui";

import { formatCurrency, formatNumber } from "../../lib/format";
import { fanPointsFromMonthly } from "../cockpit/FanChartPanel";

const UNAVAILABLE = "Non disponible";

type Bound = number | null | undefined;

function band(low: Bound, high: Bound, format: (value: number) => string): string | undefined {
  return typeof low === "number" && typeof high === "number"
    ? `P10–P90 : ${format(low)} – ${format(high)}`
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
        label="Clients actifs au dernier mois"
        value={typeof last?.clientsP50 === "number" ? count(last.clientsP50) : UNAVAILABLE}
        hint={band(last?.clientsP10, last?.clientsP90, count)}
      />
      <Stat
        label="Revenu mensuel récurrent"
        value={
          typeof last?.recurringRevenueP50 === "number"
            ? formatCurrency(last.recurringRevenueP50, result.currency)
            : UNAVAILABLE
        }
        hint={band(last?.recurringRevenueP10, last?.recurringRevenueP90, money)}
      />
      <Stat
        label="Durée moyenne d'un abonnement"
        value={typeof lifetime === "number" ? `${formatNumber(lifetime, 1)} mois` : UNAVAILABLE}
        hint={typeof lifetime === "number" ? undefined : "Aucun départ dans ce scénario"}
      />
      <Stat
        label="Acquisition remboursée en"
        value={typeof payback === "number" ? `${formatNumber(payback, 1)} mois` : UNAVAILABLE}
        tone={
          typeof payback === "number" && typeof lifetime === "number" && payback > lifetime
            ? "danger"
            : undefined
        }
        hint={
          typeof payback !== "number"
            ? "Le prix ne couvre pas le coût d'un client"
            : typeof spent === "number"
              ? `Dépenses d'acquisition : ${money(spent)}`
              : undefined
        }
      />
      {typeof refused === "number" ? (
        <Stat
          label="Nouveaux clients refusés"
          value={count(refused)}
          hint="Nombre maximal de clients atteint, sur tout l'horizon"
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
        title="Clients actifs par mois"
        description="Fourchette P10–P90 et médiane : clients restés, plus les nouveaux."
        formatValue={(value) => formatNumber(value)}
        ariaLabel="Éventail P10–P90 des clients actifs par mois"
      />
    </Card>
  );
}
