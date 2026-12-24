import { t } from "@see/i18n";
import type { SimulationResult } from "@see/protocol";
import { InlineAlert, Stat } from "@see/ui";

import { formatCurrency, formatNumber, formatPercent } from "../../lib/format";
import { modelOf } from "../../lib/models";

/** Au-delà, un projet rentable est signalé comme à court d'argent (même seuil que le dossier). */
const CASH_ALERT_PROBABILITY = 0.3;

/** Crédits en cours et pertes de fabrication, tous calculés par le moteur. */
export function FinancingStats({ result }: { result: SimulationResult }) {
  const {
    meanLoanBalanceEnd: loan,
    meanReceivablesEnd: receivables,
    meanPayablesEnd: payables,
    meanUnitsLost: lost,
  } = result.metrics;
  const metrics = modelOf(result.model)?.metrics ?? [];
  const makes = metrics.includes("units_lost") && metrics.includes("occupancy");
  const money = (value: number) => formatCurrency(value, result.currency);
  return (
    <>
      {makes ? (
        <Stat
          label={t("Unités perdues ou invendues")}
          value={typeof lost === "number" ? formatNumber(lost) : t("Non disponible")}
          hint={t("Leurs matières sont payées, sur tout l'horizon")}
        />
      ) : null}
      {typeof loan === "number" ? (
        <Stat
          label={t("Emprunt restant dû")}
          value={money(loan)}
          hint={t("À la fin de l'horizon, en moyenne")}
        />
      ) : null}
      {typeof receivables === "number" ? (
        <Stat
          label={t("Ventes pas encore encaissées")}
          value={money(receivables)}
          hint={t("À la fin de l'horizon, en moyenne")}
        />
      ) : null}
      {typeof payables === "number" ? (
        <Stat
          label={t("Achats pas encore payés")}
          value={money(payables)}
          hint={t("À la fin de l'horizon, en moyenne")}
        />
      ) : null}
    </>
  );
}

/** Un projet peut gagner de l'argent sur le papier et ne plus pouvoir payer ses factures. */
export function CashShortageAlert({ result }: { result: SimulationResult }) {
  const { p50, cashNegativeProbability: short, financingNeedP90: need } = result.metrics;
  if (p50 <= 0 || typeof short !== "number" || short <= CASH_ALERT_PROBABILITY) return null;
  return (
    <InlineAlert tone="danger" title={t("Rentable, mais à court d'argent")}>
      {t("La trésorerie passe sous zéro dans {share} des simulations, alors que le profit médian est positif.", { share: formatPercent(short) })}
      {typeof need === "number"
        ? ` ${t("Financement à prévoir pour tenir dans 90 % des cas : {need}.", { need: formatCurrency(need, result.currency) })}`
        : null}
    </InlineAlert>
  );
}
