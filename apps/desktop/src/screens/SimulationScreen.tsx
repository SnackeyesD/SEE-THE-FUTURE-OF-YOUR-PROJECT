import { parseNumber, t } from "@see/i18n";
import type { Project, ProjectDataResult, ScenarioRecord } from "@see/protocol";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  InlineAlert,
  ProgressBar,
  Stat,
} from "@see/ui";
import { useState } from "react";
import { formatCurrency, formatDuration, formatNumber, formatPercent } from "../lib/format";

interface Props {
  project: Project;
  scenario: ScenarioRecord | null;
  run: ProjectDataResult["run"];
  progress: number | null;
  busy: boolean;
  error: string;
  onRun: (config: { runs: number; seed: number; histogramBins: number }) => Promise<void>;
  onOpenResults: () => void;
  onBack: () => void;
}

export function SimulationScreen({
  project,
  scenario,
  run,
  progress,
  busy,
  error,
  onRun,
  onOpenResults,
  onBack,
}: Props) {
  const [runs, setRuns] = useState("10000");
  const [seed, setSeed] = useState("42");
  const [bins, setBins] = useState("40");
  const parsedRuns = parseNumber(runs);
  const parsedSeed = Number(seed);
  const parsedBins = Number(bins);
  const valid =
    Number.isInteger(parsedRuns) &&
    parsedRuns >= 1 &&
    parsedRuns <= 1_000_000 &&
    Number.isInteger(parsedSeed) &&
    parsedSeed >= 0 &&
    Number.isInteger(parsedBins) &&
    parsedBins >= 1 &&
    parsedBins <= 200;

  return (
    <div className="screen">
      <div className="screen__heading">
        <div>
          <p className="ui-eyebrow">{t("Simulation")}</p>
          <h1>{t("Monte Carlo local")}</h1>
          <p className="ui-muted">
            {t("Le moteur exécute le scénario sur cet appareil. Aucun appel IA, aucun coût fournisseur.")}
          </p>
        </div>
        <Badge tone="ok">{t("Moteur local")}</Badge>
      </div>

      {error ? <InlineAlert tone="danger" title={t("Action impossible")}>{error}</InlineAlert> : null}

      {!scenario ? (
        <Card>
          <EmptyState
            title={t("Hypothèses requises")}
            description={t("Enregistrez d'abord un scénario avec au moins une hypothèse.")}
            action={
              <Button variant="secondary" onClick={onBack}>
                {t("Retour aux hypothèses")}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="split">
          <Card>
            <CardHeader
              eyebrow={t("Paramètres")}
              title={scenario.name}
              description={t("Scénario {currency} · {horizonMonths} mois · {length} hypothèses", { currency: scenario.scenario.currency, horizonMonths: scenario.scenario.horizonMonths, length: Object.keys(scenario.scenario.assumptions ?? {}).length })}
            />
            <div className="ui-field-grid">
              <Field
                label={t("Nombre de simulations")}
                value={runs}
                inputMode="numeric"
                onChange={(event) => setRuns(event.target.value)}
                hint={t("De 1 à 1 000 000. 10 000 est un bon départ.")}
              />
              <Field
                label={t("Graine aléatoire")}
                value={seed}
                inputMode="numeric"
                onChange={(event) => setSeed(event.target.value)}
                hint={t("Même graine = mêmes résultats.")}
              />
              <Field
                label={t("Classes d'histogramme")}
                value={bins}
                inputMode="numeric"
                onChange={(event) => setBins(event.target.value)}
                hint={t("Entre 1 et 200.")}
              />
            </div>
            <InlineAlert tone="neutral" title={t("Coût")}>
              {t("Cette étape ne consomme aucun token. Le coût IA éventuel reste visible dans les réglages et le plafond du projet.")}
            </InlineAlert>
            <div className="ui-actions ui-actions--end">
              <Button
                onClick={() =>
                  void onRun({ runs: parsedRuns, seed: parsedSeed, histogramBins: parsedBins })
                }
                disabled={busy || !valid}
              >
                {t("Lancer la simulation")}
              </Button>
            </div>
            {busy ? <ProgressBar value={progress ?? undefined} label={t("Calcul des scénarios")} /> : null}
          </Card>

          <Card>
            <CardHeader eyebrow={t("Dernier passage")} title={t("Résumé")} />
            {run ? (
              <div className="ui-stack">
                <Stat
                  label={t("Profit moyen")}
                  value={formatCurrency(run.result?.metrics.meanProfit ?? 0, project.currency)}
                />
                <Stat
                  label={t("Probabilité de perte")}
                  value={formatPercent(run.result?.metrics.lossProbability ?? 0)}
                  tone={(run.result?.metrics.lossProbability ?? 0) > 0.3 ? "danger" : "ok"}
                />
                <Stat label={t("Simulations")} value={formatNumber(run.runs)} />
                <Stat label={t("Durée moteur")} value={formatDuration(run.durationMs)} />
                <Button variant="secondary" onClick={onOpenResults}>
                  {t("Voir les graphiques")}
                </Button>
              </div>
            ) : (
              <EmptyState
                title={t("Aucun résultat")}
                description={t("Lancez une simulation pour afficher la distribution, la sensibilité et la rentabilité.")}
              />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
