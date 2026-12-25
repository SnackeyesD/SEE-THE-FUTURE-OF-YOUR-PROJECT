import { t } from "@see/i18n";
import { FanChart, type FanPoint } from "../../../../packages/ui/src/viz";
import { formatCurrency, formatNumber, formatProbability } from "../lib/format";


type Range = { p10: number | null; p50: number | null; p90: number | null };
type Figure = { value: number | null; status: string };

export interface RunResults {
  run: {
    runId: string | null;
    seed: number | null;
    engineVersion: string | null;
    runs: number | null;
    quality: "final" | "draft";
  };
  currency: string;
  profit: Range;
  minCash: Range;
  loss: Figure;
  breakEvenMonth: Figure;
  cashFan: FanPoint[];
  notice: string | null;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function range(value: unknown): Range {
  const item = record(value);
  return { p10: num(item.p10), p50: num(item.p50), p90: num(item.p90) };
}

function figure(value: unknown, missing = t("non disponible")): Figure {
  const item = record(value);
  const number = num(item.value);
  return {
    value: number,
    status: number === null ? (typeof item.status === "string" ? t(item.status) : missing) : t("disponible"),
  };
}

/** Lit le `structuredContent` de get_results ou run_simulation, sans rien recalculer. */
export function readRunResults(structured: unknown): RunResults | null {
  const data = record(structured);
  if (!("profit" in data) || !("run" in data)) return null;
  const run = record(data.run);
  const fan = Array.isArray(data.cashFan) ? data.cashFan : [];
  return {
    run: {
      runId: typeof run.runId === "string" ? run.runId : null,
      seed: num(run.seed),
      engineVersion: typeof run.engineVersion === "string" ? run.engineVersion : null,
      runs: num(run.runs),
      quality: run.quality === "draft" ? "draft" : "final",
    },
    currency: typeof data.currency === "string" ? data.currency : "",
    profit: range(data.profit),
    minCash: range(data.minCash),
    loss: figure(record(data.probabilities).loss),
    breakEvenMonth: figure(data.medianBreakEvenMonth, t("non atteint")),
    cashFan: fan.flatMap((point) => {
      const item = record(point);
      const month = num(item.month);
      const p10 = num(item.p10);
      const p50 = num(item.p50);
      const p90 = num(item.p90);
      return month === null || p10 === null || p50 === null || p90 === null
        ? []
        : [{ month, p10, p50, p90 }];
    }),
    notice: typeof data.notice === "string" ? data.notice : null,
  };
}

function money(value: number | null, currency: string): string {
  return value === null ? t("non disponible") : formatCurrency(value, currency);
}

function RangeTile({ label, value, currency }: { label: string; value: Range; currency: string }) {
  const complete = value.p10 !== null && value.p50 !== null && value.p90 !== null;
  return (
    <div className="run-view__tile">
      <span className="run-view__label">{label} (P50)</span>
      <strong className="run-view__value">{money(value.p50, currency)}</strong>
      <span className="run-view__range">
        {complete
          ? t("P10–P90 : {low} – {high}", {
              low: money(value.p10, currency),
              high: money(value.p90, currency),
            })
          : t("Fourchette non disponible")}
      </span>
    </div>
  );
}

export function RunResultsView({ data }: { data: RunResults }) {
  const { run, currency } = data;
  const provenance = [
    run.quality === "draft" ? t("Aperçu draft (non enregistré)") : t("Run final"),
    run.seed === null ? null : t("graine {seed}", { seed: run.seed }),
    run.runs === null ? null : t("{runs} tirages", { runs: formatNumber(run.runs) }),
    run.engineVersion === null ? null : t("moteur {version}", { version: run.engineVersion }),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <main className="run-view">
      <header className="run-view__header">
        <h1 className="run-view__title">{t("See The Future — résultats")}</h1>
        <p className="run-view__meta">{provenance}</p>
      </header>
      <section className="run-view__tiles" aria-label={t("Indicateurs clés")}>
        <RangeTile label={t("Profit")} value={data.profit} currency={currency} />
        <RangeTile label={t("Trésorerie minimale")} value={data.minCash} currency={currency} />
        <div className="run-view__tile">
          <span className="run-view__label">{t("Probabilité de perte")}</span>
          <strong className="run-view__value">
            {data.loss.value === null ? data.loss.status : formatProbability(data.loss.value)}
          </strong>
        </div>
        <div className="run-view__tile">
          <span className="run-view__label">{t("Point mort (mois médian)")}</span>
          <strong className="run-view__value">
            {data.breakEvenMonth.value === null
              ? data.breakEvenMonth.status
              : t("mois {month}", { month: data.breakEvenMonth.value })}
          </strong>
        </div>
      </section>
      <FanChart
        points={data.cashFan}
        title={t("Trésorerie par mois")}
        description={t("Fourchette P10–P90 et médiane, chiffres du moteur local.")}
        formatValue={(value) => formatCurrency(value, currency, { compact: true })}
        formatMonth={(month) => `M${month}`}
        ariaLabel={t("Éventail P10–P90 de la trésorerie mensuelle")}
        width={640}
        height={260}
      />
      {data.notice ? <p className="run-view__notice">{data.notice}</p> : null}
    </main>
  );
}
