import { msg, t } from "@see/i18n";
import type { OpinionRecord, ProjectDataResult, ReportOfficeFormat } from "@see/protocol";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  InlineAlert,
  Stat,
  Table,
} from "@see/ui";
import { useMemo } from "react";
import { MonthlyProfitChart, ProfitHistogram, SensitivityTornado } from "../components/Charts";
import { CashShortageAlert, FinancingStats } from "../components/results/FinancingResults";
import { OpinionsCard } from "../components/results/Opinions";
import { ClientsFan, SubscriptionStats } from "../components/results/SubscriptionResults";
import {
  formatCurrency,
  formatDateTime,
  formatDuration,
  formatNumber,
  formatPercent,
} from "../lib/format";
import { inputLabel, modelOf } from "../lib/models";
import { verifyNarration } from "../lib/narration";

interface Props {
  run: ProjectDataResult["run"];
  opinions?: OpinionRecord[];
  narration: string;
  narrationBusy: boolean;
  reportBusy: boolean;
  error: string;
  onNarrate: () => Promise<void>;
  onExportReport: () => Promise<void>;
  onExportPdf: () => Promise<void>;
  onExportOffice: (format: ReportOfficeFormat) => Promise<void>;
  onBack: () => void;
  onDeleteOpinion?: (opinionId: string) => Promise<void>;
}

export function ResultsScreen({
  run,
  opinions = [],
  narration,
  narrationBusy,
  reportBusy,
  error,
  onNarrate,
  onExportReport,
  onExportPdf,
  onExportOffice,
  onBack,
  onDeleteOpinion = async () => undefined,
}: Props) {
  const result = run?.result ?? null;
  const unknownNumbers = useMemo(
    () => (result && narration ? verifyNarration(narration, result) : []),
    [narration, result],
  );

  const opinionsCard = (
    <OpinionsCard opinions={opinions} runId={run?.id ?? null} onDelete={onDeleteOpinion} />
  );

  if (!run || !result) {
    return (
      <div className="screen">
        <Card>
          <EmptyState
            title={t("Aucun résultat à afficher")}
            description={t("Lancez une simulation pour obtenir les graphiques et la narration.")}
            action={
              <Button variant="secondary" onClick={onBack}>
                {t("Retour à la simulation")}
              </Button>
            }
          />
        </Card>
        {opinions.length > 0 ? opinionsCard : null}
      </div>
    );
  }

  const metrics = result.metrics;
  const soldLabel = modelOf(result.model)?.soldLabel ?? t("unités");
  const hasClients = modelOf(result.model)?.metrics.includes("clients") ?? false;
  const capacity = metrics.meanCapacityMonthly;
  const beyondCapacity =
    typeof capacity === "number" && (result.breakEven.breakEvenUnitsMonthly ?? 0) > capacity;
  return (
    <div className="screen">
      <div className="screen__heading">
        <div>
          <p className="ui-eyebrow">{t("Résultats")}</p>
          <h1>{result.scenarioName}</h1>
          <p className="ui-muted">
            {t("{runs} simulations · graine {seed} · horizon {horizonMonths} mois · {durationMs}", { runs: formatNumber(result.runs), seed: result.seed, horizonMonths: result.horizonMonths, durationMs: formatDuration(result.durationMs) })}
          </p>
        </div>
        <div className="ui-actions">
          <Badge tone="accent">{t("Moteur {engineVersion}", { engineVersion: result.engineVersion })}</Badge>
          <Badge>{formatDateTime(run.createdAt)}</Badge>
          <Button onClick={() => void onExportReport()} disabled={reportBusy}>
            {reportBusy ? t("Préparation…") : t("Exporter le dossier")}
          </Button>
          <Button variant="secondary" onClick={() => void onExportPdf()} disabled={reportBusy}>
            {reportBusy ? t("Préparation…") : t("Exporter en PDF")}
          </Button>
          <Button variant="secondary" onClick={() => void onExportOffice("xlsx")} disabled={reportBusy}>
            {reportBusy ? t("Préparation…") : t("Exporter en Excel")}
          </Button>
          <Button variant="secondary" onClick={() => void onExportOffice("pptx")} disabled={reportBusy}>
            {reportBusy ? t("Préparation…") : t("Exporter en PowerPoint")}
          </Button>
        </div>
      </div>

      {error ? <InlineAlert tone="danger" title={t("Action impossible")}>{error}</InlineAlert> : null}

      <CashShortageAlert result={result} />

      <div className="stat-grid">
        <Stat
          label={t("Profit moyen")}
          value={formatCurrency(metrics.meanProfit, result.currency)}
          hint={t("Médiane {medianProfit}", { medianProfit: formatCurrency(metrics.medianProfit, result.currency) })}
        />
        <Stat
          label="P10 – P90"
          value={`${formatCurrency(metrics.p10, result.currency, { compact: true })} – ${formatCurrency(metrics.p90, result.currency, { compact: true })}`}
          hint={t("Fourchette de 80 % des résultats")}
        />
        <Stat
          label={t("Probabilité de perte")}
          value={formatPercent(metrics.lossProbability)}
          tone={metrics.lossProbability > 0.3 ? "danger" : "ok"}
          hint={t("Gain positif : {profitPositiveProbability}", { profitPositiveProbability: formatPercent(metrics.profitPositiveProbability) })}
        />
        <Stat
          label={t("Chiffre d'affaires moyen")}
          value={formatCurrency(metrics.meanRevenue, result.currency)}
          hint={t("Coûts {meanCosts}", { meanCosts: formatCurrency(metrics.meanCosts, result.currency, { compact: true }) })}
        />
        <Stat
          label={t("Marge moyenne")}
          value={formatPercent(metrics.meanProfitMargin)}
          hint={t("TVA/impôt {meanTax}", { meanTax: formatCurrency(metrics.meanTax, result.currency, { compact: true }) })}
        />
        <Stat
          label={t("Seuil de rentabilité")}
          value={
            result.breakEven.breakEvenUnitsMonthly === null
              ? t("Non atteint")
              : t(hasClients ? msg("{value} {unit}") : msg("{value} {unit}/mois"), {
                  value: formatNumber(result.breakEven.breakEvenUnitsMonthly, 1),
                  unit: soldLabel,
                })
          }
          hint={
            result.breakEven.breakEvenRevenueMonthly === null
              ? t("Marge unitaire insuffisante")
              : beyondCapacity
                ? t("Au-dessus de la capacité ({capacity})", { capacity: formatNumber(capacity ?? 0, 1) })
                : formatCurrency(result.breakEven.breakEvenRevenueMonthly, result.currency)
          }
        />
        {modelOf(result.model)?.metrics.includes("occupancy") ? (
          <>
            <Stat
              label={t("Taux d'occupation moyen")}
              value={
                typeof metrics.meanOccupancy === "number"
                  ? formatPercent(metrics.meanOccupancy)
                  : t("Non disponible")
              }
              hint={
                typeof capacity === "number"
                  ? t("Capacité vendable : {capacity} {soldLabel}/mois", { capacity: formatNumber(capacity, 1), soldLabel })
                  : undefined
              }
            />
            <Stat
              label={t("Demande refusée")}
              value={
                typeof metrics.meanUnmetDemand === "number"
                  ? `${formatNumber(metrics.meanUnmetDemand, 1)} ${soldLabel}`
                  : t("Non disponible")
              }
              hint={t("Faute de capacité, sur tout l'horizon")}
            />
          </>
        ) : null}
        {hasClients ? <SubscriptionStats result={result} /> : null}
        <FinancingStats result={result} />
      </div>

      {result.sensitivity.some((entry) => entry.hypothesis === "investment") ? (
        <p className="ui-muted">
          {t("Investissement : payé en trésorerie le premier mois, réparti dans le profit sur sa durée d'amortissement. Le profit et la trésorerie ne se lisent donc pas de la même façon.")}
        </p>
      ) : null}

      {result.sensitivity.some((entry) => entry.hypothesis === "loan_amount") ? (
        <p className="ui-muted">
          {t("Emprunt : reçu le premier mois, puis remboursé chaque mois. Seuls les intérêts pèsent sur le profit ; le capital ne touche que la trésorerie.")}
        </p>
      ) : null}

      <div className="chart-grid">
        <Card className="chart-card">
          <ProfitHistogram
            histogram={result.histogram}
            currency={result.currency}
            p10={metrics.p10}
            p50={metrics.p50}
            p90={metrics.p90}
          />
        </Card>
        <Card className="chart-card">
          <SensitivityTornado entries={result.sensitivity.map((entry) => ({
              ...entry,
              hypothesis: inputLabel(result.model, entry.hypothesis),
            }))} />
        </Card>
        <Card className="chart-card chart-card--wide">
          <MonthlyProfitChart values={result.monthly.values} currency={result.currency} />
        </Card>
        <ClientsFan result={result} />
      </div>

      <Card>
        <CardHeader
          eyebrow={t("Sensibilité")}
          title={t("Contribution des hypothèses")}
          description={t("Valeurs calculées par le moteur, triées par impact absolu sur le profit.")}
        />
        <Table
          columns={[
            { key: "hypothesis", header: t("Hypothèse") },
            { key: "contribution", header: t("Contribution"), mono: true },
            { key: "correlation", header: t("Corrélation"), mono: true },
          ]}
          rows={[...result.sensitivity]
            .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
            .slice(0, 8)
            .map((entry) => ({
              hypothesis: inputLabel(result.model, entry.hypothesis),
              contribution: formatPercent(entry.contribution),
              correlation: formatNumber(entry.correlation, 2),
            }))}
          rowKey={(row) => row.hypothesis}
        />
      </Card>

      <Card>
        <CardHeader
          eyebrow={t("Narration")}
          title={t("Lecture pédagogique")}
          description={t("Texte produit par l'agent narrateur. Les chiffres sont vérifiés contre le résultat du moteur.")}
          action={
            <Button onClick={() => void onNarrate()} disabled={narrationBusy}>
              {narration ? t("Regénérer") : t("Générer la narration")}
            </Button>
          }
        />
        {narrationBusy ? <p className="ui-muted">{t("L'agent prépare la narration…")}</p> : null}
        {narration ? (
          <>
            {unknownNumbers.length > 0 ? (
              <InlineAlert tone="danger" title={t("Chiffres non reconnus")}>
                {t("Cette narration contient des nombres absents du résultat du moteur : {join}. Régénérez-la ou vérifiez ces valeurs.", { join: unknownNumbers.join(", ") })}
              </InlineAlert>
            ) : (
              <InlineAlert tone="ok" title={t("Cohérence vérifiée")}>
                {t("Tous les nombres cités existent dans le résultat du moteur.")}
              </InlineAlert>
            )}
            <div className="narration">
              {narration.split(/\n{2,}/).map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
          </>
        ) : (
          <EmptyState
            title={t("Pas encore de narration")}
            description={t("Demandez une lecture des résultats en langage simple, centrée sur les décisions.")}
          />
        )}
      </Card>

      {opinionsCard}
    </div>
  );
}
