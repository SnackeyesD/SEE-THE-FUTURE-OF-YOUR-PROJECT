import { inputNumber, parseNumber, t } from "@see/i18n";
import type { Scenario, SurfaceAxis, SurfaceMetric } from "@see/protocol";
import { Button, Field, InlineAlert, ProgressBar, SelectField } from "@see/ui";
import { useMemo, useState } from "react";

import { inputLabel, modelInput } from "../../lib/models";
import { formatNumber } from "../../lib/format";
import { SURFACE_METRICS } from "../../lib/metrics";
import {
  readSurfaceView,
  resolveSurfaceView,
  writeSurfaceView,
  type SurfaceViewMode,
} from "../../lib/surfaceViewPreference";
import { detectWebGL, type WebGLFailureReason } from "../../lib/webgl";
import type { SurfaceState } from "../../hooks/useAnalysis";
import { Heatmap } from "./Heatmap";
import { Surface3DView } from "./Surface3DView";

export interface SurfaceFormValues {
  axisX: SurfaceAxis;
  axisY: SurfaceAxis;
  metric: SurfaceMetric;
  grid: [number, number];
  runs: number;
}

export interface SurfacePanelProps {
  scenario: Scenario;
  projectId: string;
  currency: string;
  state: SurfaceState;
  seed: number;
  /** Run final courant, utilisé par le nuage Monte Carlo 3D. */
  finalRunId?: string | null;
  disabled?: boolean;
  onRun: (values: SurfaceFormValues) => void;
  onCancel: () => void;
  onApplyPoint: (points: Record<string, number>) => void;
}

const GRID_OPTIONS = [9, 12, 15, 20];

interface AxisForm {
  key: string;
  min: string;
  max: string;
}

function numericBounds(
  key: string,
  scenario: Scenario,
): { minimum: number; maximum: number } {
  const hypothesis = scenario.assumptions?.[key];
  const spec = modelInput(scenario.model, key);
  const value = hypothesis?.value ?? 0;
  const minimum = spec?.minimum ?? hypothesis?.min ?? 0;
  const maximum = spec?.maximum ?? hypothesis?.max ?? Math.max(value * 2, 1);
  return { minimum, maximum: Math.max(maximum, minimum + 1e-9) };
}

function axisForm(key: string, scenario: Scenario): AxisForm {
  const bounds = numericBounds(key, scenario);
  return {
    key,
    min: inputNumber(bounds.minimum),
    max: inputNumber(bounds.maximum),
  };
}

/**
 * Formulaire de surface 2D : deux axes, une métrique, une grille. Le coût est
 * affiché avant le lancement (grille × runs) et le résultat n'est jamais
 * recalculé ici : la heatmap reçoit les lignes du moteur.
 */
export function SurfacePanel({
  scenario,
  projectId,
  currency,
  state,
  seed,
  finalRunId = null,
  disabled = false,
  onRun,
  onCancel,
  onApplyPoint,
}: SurfacePanelProps) {
  const assumptionKeys = useMemo(
    () => Object.keys(scenario.assumptions ?? {}),
    [scenario.assumptions],
  );
  const initialX = assumptionKeys.includes("unit_price")
    ? "unit_price"
    : (assumptionKeys[0] ?? "");
  const initialY = assumptionKeys.includes("unit_cost")
    ? "unit_cost"
    : (assumptionKeys.find((key) => key !== initialX) ?? "");

  const [metric, setMetric] = useState<SurfaceMetric>("profit_p50");
  const [gridSize, setGridSize] = useState(12);
  const [runs, setRuns] = useState("200");
  const [xAxis, setXAxis] = useState<AxisForm>(() => axisForm(initialX, scenario));
  const [yAxis, setYAxis] = useState<AxisForm>(() => axisForm(initialY, scenario));
  const [formError, setFormError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<SurfaceViewMode>(() =>
    readSurfaceView(projectId),
  );
  const [webglFailure, setWebglFailure] = useState<WebGLFailureReason | null>(() => {
    // Ne sonder WebGL que si l'utilisateur a déjà choisi la 3D : au démarrage
    // en 2D, aucun canvas de détection n'est créé.
    if (readSurfaceView(projectId) !== "3d") return null;
    const status = detectWebGL();
    return status.supported ? null : (status.reason ?? "no_context");
  });
  const [fallbackReason, setFallbackReason] = useState<WebGLFailureReason | null>(null);

  const decision = resolveSurfaceView(viewMode, {
    supported: webglFailure === null,
    reason: webglFailure ?? undefined,
  });

  const running = state.status === "running" || state.status === "cancelling";
  const runsNumber = Number(runs);
  const cost =
    Number.isInteger(runsNumber) && runsNumber > 0 ? gridSize * gridSize * runsNumber : 0;

  const updateAxis = (
    axis: "x" | "y",
    patch: Partial<AxisForm>,
  ) => {
    if (axis === "x") setXAxis((current) => ({ ...current, ...patch }));
    else setYAxis((current) => ({ ...current, ...patch }));
  };

  const submit = () => {
    setFormError(null);
    if (!xAxis.key || !yAxis.key) {
      setFormError(t("Choisissez deux hypothèses."));
      return;
    }
    if (xAxis.key === yAxis.key) {
      setFormError(t("Les deux axes doivent porter sur des hypothèses différentes."));
      return;
    }
    const minimumX = parseNumber(xAxis.min);
    const maximumX = parseNumber(xAxis.max);
    const minimumY = parseNumber(yAxis.min);
    const maximumY = parseNumber(yAxis.max);
    if (
      !Number.isFinite(minimumX) ||
      !Number.isFinite(maximumX) ||
      !(minimumX < maximumX)
    ) {
      setFormError(t("L'axe X doit avoir un minimum strictement inférieur au maximum."));
      return;
    }
    if (
      !Number.isFinite(minimumY) ||
      !Number.isFinite(maximumY) ||
      !(minimumY < maximumY)
    ) {
      setFormError(t("L'axe Y doit avoir un minimum strictement inférieur au maximum."));
      return;
    }
    if (!Number.isInteger(runsNumber) || runsNumber < 1) {
      setFormError(t("Le nombre de runs doit être un entier positif."));
      return;
    }
    onRun({
      axisX: { key: xAxis.key, minimum: minimumX, maximum: maximumX },
      axisY: { key: yAxis.key, minimum: minimumY, maximum: maximumY },
      metric,
      grid: [gridSize, gridSize],
      runs: runsNumber,
    });
  };

  const xLabel = inputLabel(scenario.model, xAxis.key);
  const yLabel = inputLabel(scenario.model, yAxis.key);

  const chooseView = (mode: SurfaceViewMode) => {
    setFallbackReason(null);
    let supported = true;
    if (mode === "3d") {
      const status = detectWebGL();
      supported = status.supported;
      if (!status.supported) {
        setWebglFailure(status.reason ?? "no_context");
      } else {
        setWebglFailure(null);
      }
    }
    setViewMode(mode);
    // Une machine sans WebGL ne mémorise pas une préférence 3D inutilisable.
    writeSurfaceView(projectId, mode === "3d" && !supported ? "2d" : mode);
  };

  const handle3DFallback = (reason: WebGLFailureReason) => {
    setFallbackReason(reason);
    setViewMode("2d");
    writeSurfaceView(projectId, "2d");
    if (reason !== "slow") setWebglFailure(reason);
  };

  const fallbackNotice =
    fallbackReason === "slow"
      ? t("Le rendu 3D a été signalé comme lent : la carte 2D reprend la main. Vous pouvez réessayer quand vous voulez.")
      : fallbackReason === "context_lost"
        ? t("Le contexte WebGL a été perdu : retour automatique à la carte 2D.")
        : fallbackReason === "no_context"
          ? t("WebGL n'est pas disponible sur cette machine : la carte 2D reste la référence.")
          : decision.notice;
  const show3D = decision.view === "3d" && state.result !== null;
  const showCloud = finalRunId !== null;

  return (
    <section className="surface-panel" aria-label={t("Surface 2D")}>
      <div className="surface-panel__grid">
        <SelectField
          label={t("Axe X (colonnes)")}
          value={xAxis.key}
          disabled={running || disabled}
          onChange={(event) => updateAxis("x", axisForm(event.target.value, scenario))}
        >
          {assumptionKeys.map((key) => (
            <option key={key} value={key}>
              {inputLabel(scenario.model, key)}
            </option>
          ))}
        </SelectField>
        <Field
          label={t("Minimum X")}
          inputMode="decimal"
          value={xAxis.min}
          disabled={running || disabled}
          onChange={(event) => updateAxis("x", { min: event.target.value })}
        />
        <Field
          label={t("Maximum X")}
          inputMode="decimal"
          value={xAxis.max}
          disabled={running || disabled}
          onChange={(event) => updateAxis("x", { max: event.target.value })}
        />

        <SelectField
          label={t("Axe Y (lignes)")}
          value={yAxis.key}
          disabled={running || disabled}
          onChange={(event) => updateAxis("y", axisForm(event.target.value, scenario))}
        >
          {assumptionKeys.map((key) => (
            <option key={key} value={key}>
              {inputLabel(scenario.model, key)}
            </option>
          ))}
        </SelectField>
        <Field
          label={t("Minimum Y")}
          inputMode="decimal"
          value={yAxis.min}
          disabled={running || disabled}
          onChange={(event) => updateAxis("y", { min: event.target.value })}
        />
        <Field
          label={t("Maximum Y")}
          inputMode="decimal"
          value={yAxis.max}
          disabled={running || disabled}
          onChange={(event) => updateAxis("y", { max: event.target.value })}
        />

        <SelectField
          label={t("Métrique")}
          value={metric}
          disabled={running || disabled}
          onChange={(event) => setMetric(event.target.value as SurfaceMetric)}
        >
          {SURFACE_METRICS.map((entry) => (
            <option key={entry.key} value={entry.key}>
              {entry.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t("Grille")}
          value={String(gridSize)}
          disabled={running || disabled}
          onChange={(event) => setGridSize(Number(event.target.value))}
        >
          {GRID_OPTIONS.map((size) => (
            <option key={size} value={size}>
              {size} × {size}
            </option>
          ))}
        </SelectField>
        <Field
          label={t("Runs par point")}
          inputMode="numeric"
          value={runs}
          disabled={running || disabled}
          onChange={(event) => setRuns(event.target.value)}
          hint={t("Qualité brouillon, même graine partout.")}
        />
      </div>

      <p className="surface-panel__cost">
        {t("Coût : {gridSize} points × {runsNumber} runs =", { gridSize: gridSize * gridSize, runsNumber: Number.isInteger(runsNumber) ? runsNumber : 0 })}
        <strong>{t("{cost} runs", { cost: formatNumber(cost) })}</strong>{" "}{t("· graine {seed}", { seed })}
      </p>

      {formError ? (
        <InlineAlert tone="danger" title={t("Surface incomplète")}>
          {formError}
        </InlineAlert>
      ) : null}

      <div className="surface-panel__actions">
        <Button
          onClick={submit}
          disabled={running || disabled || assumptionKeys.length < 2}
        >
          {t("Calculer la surface")}
        </Button>
        {running ? (
          <Button variant="ghost" onClick={onCancel}>
            {t("Annuler la surface")}
          </Button>
        ) : null}
      </div>

      {running ? (
        <ProgressBar
          value={state.fraction}
          label={t("Surface — {completedPoints} / {totalPoints} points", { completedPoints: state.completedPoints, totalPoints: state.totalPoints })}
        />
      ) : null}

      {state.status === "cancelling" ? (
        <p className="ui-muted" role="status">
          {t("Annulation demandée…")}
        </p>
      ) : null}

      {state.error ? (
        <InlineAlert
          tone={state.status === "cancelled" ? "neutral" : "danger"}
          title={state.status === "cancelled" ? t("Surface annulée") : t("Surface impossible")}
        >
          {state.error}
        </InlineAlert>
      ) : null}

      {state.rows.length > 0 ? (
        <div className="surface-panel__result">
          <div className="surface-panel__view-toggle" role="group" aria-label={t("Vue de la surface")}>
            <Button
              size="small"
              variant={!show3D ? "secondary" : "ghost"}
              aria-pressed={!show3D}
              onClick={() => chooseView("2d")}
            >
              {t("Carte 2D")}
            </Button>
            <Button
              size="small"
              variant={show3D ? "secondary" : "ghost"}
              aria-pressed={show3D}
              disabled={!state.result}
              title={!state.result ? t("La vue 3D attend la fin du calcul.") : undefined}
              onClick={() => chooseView("3d")}
            >
              {t("Vue 3D")}
            </Button>
            {show3D ? (
              <span className="ui-muted">
                {t("Nuage {value}.", { value: showCloud ? t("disponible") : t("indisponible sans run final") })}
              </span>
            ) : null}
          </div>

          {fallbackNotice ? (
            <InlineAlert tone="neutral" title={t("Vue 3D")}>
              {fallbackNotice}
            </InlineAlert>
          ) : null}

          {show3D && state.result ? (
            <Surface3DView
              runId={finalRunId}
              xValues={state.result.xValues}
              yValues={state.result.yValues}
              z={state.rows}
              current={state.result.current}
              metric={metric}
              xLabel={xLabel}
              yLabel={yLabel}
              currency={currency}
              onPick={(x, y) => onApplyPoint({ [xAxis.key]: x, [yAxis.key]: y })}
              onFallback={handle3DFallback}
            />
          ) : (
            <Heatmap
              xValues={state.result?.xValues ?? null}
              yValues={state.result?.yValues ?? null}
              rows={state.rows}
              metric={metric}
              xLabel={xLabel}
              yLabel={yLabel}
              currency={currency}
              current={state.result?.current ?? null}
              onApply={
                state.result
                  ? (x, y) => onApplyPoint({ [xAxis.key]: x, [yAxis.key]: y })
                  : undefined
              }
              applyLabel={t("Appliquer au scénario")}
            />
          )}
        </div>
      ) : (
        <p className="ui-muted">
          {t("Lancez une surface pour afficher la carte de chaleur. Chaque cellule sera un résultat moteur complet.")}
        </p>
      )}

      {state.result ? (
        <p className="ui-muted">
          {t("Point courant : {xLabel} = {current}, {yLabel} = {current2} · durée moteur {durationMs} ms.", { xLabel, current: formatNumber(state.result.current[0] ?? 0, 4), yLabel, current2: formatNumber(state.result.current[1] ?? 0, 4), durationMs: formatNumber(state.result.durationMs, 0) })}
        </p>
      ) : null}
    </section>
  );
}
