import { inputNumber, parseNumber, t } from "@see/i18n";
import type {
  GoalComparator,
  GoalLever,
  GoalObjective,
  GoalSeekResult,
  Scenario,
  SimulationQuality,
  SurfaceMetric,
} from "@see/protocol";
import {
  Button,
  Field,
  InlineAlert,
  ProgressBar,
  SelectField,
} from "@see/ui";
import { useEffect, useMemo, useState } from "react";

import { inputLabel, modelInput, unitLabel } from "../../lib/models";
import { formatNumber } from "../../lib/format";
import {
  formatMetricValue,
  SURFACE_METRICS,
  surfaceMetricSpec,
} from "../../lib/metrics";
import type { GoalSeekState } from "../../hooks/useAnalysis";

export interface GoalSeekFormValues {
  objective: GoalObjective;
  levers: GoalLever[];
  maxEvaluations: number;
  runs: number;
  confirmQuality: SimulationQuality | null;
}

export interface ApplyState {
  status: "idle" | "running" | "done" | "error";
  message: string | null;
}

const EMPTY_LOCKS: ReadonlySet<string> = new Set();

export interface GoalSeekPanelProps {
  scenario: Scenario;
  currency: string;
  state: GoalSeekState;
  seed: number;
  defaultMetric?: SurfaceMetric;
  disabled?: boolean;
  /** Paramètres verrouillés dans le panneau d'hypothèses, exclus de la recherche. */
  locked?: ReadonlySet<string>;
  applyState?: ApplyState;
  onRun: (values: GoalSeekFormValues) => void;
  onCancel: () => void;
  onApply: (result: GoalSeekResult, branchLabel: string) => void;
}

function comparatorFor(metric: SurfaceMetric): GoalComparator {
  return surfaceMetricSpec(metric).lowerIsBetter ? "<=" : ">=";
}

function firstUnlocked(keys: string[], locked: ReadonlySet<string>): string {
  return ["unit_price", "unit_cost", "demand_mean_monthly", ...keys].find(
    (key) => keys.includes(key) && !locked.has(key),
  ) ?? "";
}

function defaultBounds(
  key: string,
  scenario: Scenario,
): { min: string; max: string } {
  const hypothesis = scenario.assumptions?.[key];
  const spec = modelInput(scenario.model, key);
  const value = hypothesis?.value ?? 0;
  const lower = spec?.minimum ?? hypothesis?.min ?? 0;
  const upper = spec?.maximum ?? hypothesis?.max ?? Math.max(value * 2, 1);
  return {
    min: inputNumber(lower),
    max: inputNumber(upper),
  };
}

function formatGap(metric: SurfaceMetric, gap: number, currency: string): string {
  const sign = gap > 0 ? "+" : "";
  const spec = surfaceMetricSpec(metric);
  if (spec.format === "probability") {
    return t("{gap} pts", { gap: `${sign}${formatNumber(gap * 100, 1)}` });
  }
  if (spec.format === "months") {
    return t("{months} mois", { months: `${sign}${formatNumber(gap, 1)}` });
  }
  const formatted = formatMetricValue(metric, Math.abs(gap), currency);
  return gap < 0 ? `−${formatted.replace(/^-/, "")}` : `${sign}${formatted}`;
}

/**
 * Formulaire et résultat d'une recherche d'objectif.
 *
 * Le panel ne calcule aucune valeur : il construit la requête à partir des
 * hypothèses du scénario, puis affiche le résultat moteur tel quel. Le bouton
 * d'application est désactivé pendant l'écriture de la branche ; un objectif
 * non atteint ne reçoit jamais le libellé « objectif atteint ».
 */
export function GoalSeekPanel({
  scenario,
  currency,
  state,
  seed,
  defaultMetric = "profit_p50",
  disabled = false,
  locked = EMPTY_LOCKS,
  applyState = { status: "idle", message: null },
  onRun,
  onCancel,
  onApply,
}: GoalSeekPanelProps) {
  const assumptionKeys = useMemo(
    () => Object.keys(scenario.assumptions ?? {}),
    [scenario.assumptions],
  );
  const initialLever = firstUnlocked(assumptionKeys, locked);

  const [metric, setMetric] = useState<SurfaceMetric>(defaultMetric);
  const [comparator, setComparator] = useState<GoalComparator>(
    comparatorFor(defaultMetric),
  );
  const [target, setTarget] = useState("");
  const [tolerance, setTolerance] = useState("");
  const [selected, setSelected] = useState<string[]>(
    initialLever ? [initialLever] : [],
  );
  const [bounds, setBounds] = useState<Record<string, { min: string; max: string }>>(
    () =>
      initialLever
        ? { [initialLever]: defaultBounds(initialLever, scenario) }
        : {},
  );
  const [maxEvaluations, setMaxEvaluations] = useState("80");
  const [runs, setRuns] = useState("500");
  const [confirm, setConfirm] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setSelected((current) => {
      const next = current.filter((key) => !locked.has(key));
      if (next.length > 0) return next;
      const fallback = firstUnlocked(assumptionKeys, locked);
      return fallback ? [fallback] : [];
    });
  }, [assumptionKeys, locked]);

  const activeSelected = selected.filter((key) => !locked.has(key));
  const activeSelectedKey = activeSelected.join("|");
  useEffect(() => {
    setBounds((current) => {
      let changed = false;
      const next = { ...current };
      for (const key of activeSelectedKey.split("|").filter(Boolean)) {
        if (!next[key]) {
          next[key] = defaultBounds(key, scenario);
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [activeSelectedKey, scenario]);

  const running = state.status === "running" || state.status === "cancelling";
  const spec = surfaceMetricSpec(metric);
  const result = state.result;
  // Le résultat porte sa propre métrique : changer le formulaire après coup
  // ne doit pas réétiqueter les chiffres déjà produits par le moteur.
  const resultMetric = result?.metric ?? metric;
  const resultSpec = surfaceMetricSpec(resultMetric);

  const toggleLever = (key: string, checked: boolean) => {
    if (locked.has(key)) return;
    setSelected((current) => {
      if (checked) {
        if (current.includes(key) || current.length >= 3) return current;
        return [...current, key];
      }
      return current.filter((candidate) => candidate !== key);
    });
    setBounds((current) => {
      if (!checked) return current;
      return current[key] ? current : { ...current, [key]: defaultBounds(key, scenario) };
    });
  };

  const updateBound = (key: string, field: "min" | "max", value: string) => {
    setBounds((current) => ({
      ...current,
      [key]: {
        min: current[key]?.min ?? "",
        max: current[key]?.max ?? "",
        [field]: value,
      },
    }));
  };

  const submit = () => {
    setFormError(null);
    const parsedTarget = parseNumber(target);
    if (!Number.isFinite(parsedTarget)) {
      setFormError(t("La cible doit être un nombre."));
      return;
    }
    if (activeSelected.length === 0) {
      setFormError(t("Choisissez au moins un levier non verrouillé."));
      return;
    }
    const levers: GoalLever[] = [];
    for (const key of activeSelected) {
      const current = bounds[key];
      const minimum = parseNumber(current?.min ?? "");
      const maximum = parseNumber(current?.max ?? "");
      if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) {
        setFormError(t("Bornes invalides pour {model}.", { model: inputLabel(scenario.model, key) }));
        return;
      }
      if (minimum >= maximum) {
        setFormError(
          t("Le minimum doit être inférieur au maximum pour {model}.", { model: inputLabel(scenario.model, key) }),
        );
        return;
      }
      levers.push({ key, minimum, maximum });
    }
    const budget = Number(maxEvaluations);
    if (!Number.isInteger(budget) || budget < 1 || budget > 500) {
      setFormError(t("Le budget d'évaluations doit être un entier entre 1 et 500."));
      return;
    }
    const draftRuns = Number(runs);
    if (!Number.isInteger(draftRuns) || draftRuns < 1) {
      setFormError(t("Le nombre de runs doit être un entier positif."));
      return;
    }
    const parsedTolerance = tolerance.trim()
      ? parseNumber(tolerance)
      : undefined;
    if (
      parsedTolerance !== undefined &&
      (!Number.isFinite(parsedTolerance) || parsedTolerance < 0)
    ) {
      setFormError(t("La tolérance doit être un nombre positif ou vide."));
      return;
    }

    onRun({
      objective: {
        metric,
        comparator,
        target: parsedTarget,
        ...(parsedTolerance !== undefined ? { tolerance: parsedTolerance } : {}),
      },
      levers,
      maxEvaluations: budget,
      runs: draftRuns,
      confirmQuality: confirm ? "final" : null,
    });
  };

  const apply = () => {
    if (!result) return;
    const label = t("Objectif {label} {value} · {resultMetric}", { label: resultSpec.label, value: result.feasible ? t("atteint") : t("compromis"), resultMetric: formatMetricValue(resultMetric, result.achieved, currency) });
    onApply(result, label);
  };

  return (
    <section className="goal-seek" aria-label={t("Recherche d'objectif")}>
      <div className="goal-seek__grid">
        <SelectField
          label={t("Métrique")}
          value={metric}
          disabled={running || disabled}
          onChange={(event) => {
            const next = event.target.value as SurfaceMetric;
            setMetric(next);
            setComparator(comparatorFor(next));
          }}
        >
          {SURFACE_METRICS.map((entry) => (
            <option key={entry.key} value={entry.key}>
              {entry.label}
            </option>
          ))}
        </SelectField>

        <SelectField
          label={t("Sens")}
          value={comparator}
          disabled={running || disabled}
          onChange={(event) => setComparator(event.target.value as GoalComparator)}
        >
          <option value=">=">{t("Au moins (≥)")}</option>
          <option value="<=">{t("Au plus (≤)")}</option>
        </SelectField>

        <Field
          label={t("Cible ({unit})", { unit: unitLabel(spec.unit, currency) })}
          inputMode="decimal"
          value={target}
          disabled={running || disabled}
          onChange={(event) => setTarget(event.target.value)}
          hint={t("Valeur demandée, lue dans le moteur.")}
        />

        <Field
          label={t("Tolérance ({unit})", { unit: unitLabel(spec.unit, currency) })}
          inputMode="decimal"
          value={tolerance}
          disabled={running || disabled}
          onChange={(event) => setTolerance(event.target.value)}
          hint={t("Optionnelle ; 0 par défaut.")}
        />
      </div>

      <fieldset className="goal-seek__levers" disabled={running || disabled}>
        <legend>{t("Leviers (1 à 3)")}</legend>
        <div className="goal-seek__levers-list">
          {assumptionKeys.map((key) => {
            const hypothesis = scenario.assumptions?.[key];
            const leverSpec = modelInput(scenario.model, key);
            const isLocked = locked.has(key);
            const checked = selected.includes(key) && !isLocked;
            return (
              <div key={key} className="goal-seek__lever">
                <label className="goal-seek__lever-toggle">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => toggleLever(key, event.target.checked)}
                    disabled={isLocked || (!checked && activeSelected.length >= 3)}
                  />
                  <span>{leverSpec?.label ?? key}</span>
                  {isLocked ? <span className="ui-muted">{t("verrouillé")}</span> : null}
                  {hypothesis ? (
                    <span className="ui-muted">
                      {t("actuel {value}{value2}", { value: formatNumber(hypothesis.value, 4), value2: leverSpec?.unit ? ` ${unitLabel(leverSpec.unit, currency)}` : "" })}
                    </span>
                  ) : null}
                </label>
                {checked ? (
                  <div className="goal-seek__bounds">
                    <Field
                      label={t("Minimum")}
                      inputMode="decimal"
                      value={bounds[key]?.min ?? ""}
                      onChange={(event) => updateBound(key, "min", event.target.value)}
                    />
                    <Field
                      label={t("Maximum")}
                      inputMode="decimal"
                      value={bounds[key]?.max ?? ""}
                      onChange={(event) => updateBound(key, "max", event.target.value)}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </fieldset>

      <div className="goal-seek__grid">
        <Field
          label={t("Budget d'évaluations")}
          inputMode="numeric"
          value={maxEvaluations}
          disabled={running || disabled}
          onChange={(event) => setMaxEvaluations(event.target.value)}
          hint={t("Chaque évaluation est une simulation complète.")}
        />
        <Field
          label={t("Runs par évaluation")}
          inputMode="numeric"
          value={runs}
          disabled={running || disabled}
          onChange={(event) => setRuns(event.target.value)}
          hint={t("Qualité brouillon pendant la recherche.")}
        />
        <label className="goal-seek__confirm">
          <input
            type="checkbox"
            checked={confirm}
            disabled={running || disabled}
            onChange={(event) => setConfirm(event.target.checked)}
          />
          <span>{t("Confirmer le meilleur point en qualité finale")}</span>
        </label>
      </div>

      <p className="goal-seek__cost">
        {t("Coût maximal : {maxEvaluations} runs (budget × runs) · graine {seed}.", { maxEvaluations: formatNumber(
          (Number.isInteger(Number(maxEvaluations)) ? Number(maxEvaluations) : 0) *
            (Number.isInteger(Number(runs)) ? Number(runs) : 0),
        ), seed })}
      </p>

      {formError ? (
        <InlineAlert tone="danger" title={t("Formulaire incomplet")}>
          {formError}
        </InlineAlert>
      ) : null}

      <div className="goal-seek__actions">
        <Button onClick={submit} disabled={running || disabled || assumptionKeys.length === 0}>
          {t("Chercher l'objectif")}
        </Button>
        {running ? (
          <Button variant="ghost" onClick={onCancel}>
            {t("Annuler l'analyse")}
          </Button>
        ) : null}
      </div>

      {running ? (
        <ProgressBar
          value={state.fraction}
          label={t("Recherche — {completed} / {total} évaluations", { completed: state.completed, total: state.total })}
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
          title={state.status === "cancelled" ? t("Recherche annulée") : t("Recherche impossible")}
        >
          {state.error}
        </InlineAlert>
      ) : null}

      {result ? (
        <div className="goal-seek__result" role="status">
          <InlineAlert
            tone={result.feasible ? "ok" : result.budgetExhausted ? "warn" : "danger"}
            title={
              result.feasible
                ? t("Objectif atteint")
                : result.budgetExhausted
                  ? t("Budget épuisé — meilleur compromis")
                  : t("Cible non atteinte")
            }
          >
            {result.message}
          </InlineAlert>
          <dl className="goal-seek__figures">
            <div>
              <dt>{t("Valeur atteinte")}</dt>
              <dd>{formatMetricValue(resultMetric, result.achieved, currency)}</dd>
            </div>
            <div>
              <dt>{t("Cible")}</dt>
              <dd>{formatMetricValue(resultMetric, result.target, currency)}</dd>
            </div>
            <div>
              <dt>{t("Écart signé")}</dt>
              <dd>{formatGap(resultMetric, result.gap, currency)}</dd>
            </div>
            <div>
              <dt>{t("Évaluations")}</dt>
              <dd>
                {result.evaluations}
                {result.budgetExhausted ? t(" (budget épuisé)") : ""}
              </dd>
            </div>
          </dl>
          <div className="goal-seek__best">
            <strong>{t("Meilleur point")}</strong>
            <ul>
              {Object.entries(result.best).map(([key, value]) => (
                <li key={key}>
                  <span>{inputLabel(scenario.model, key)}</span>
                  <code>{formatNumber(value, 4)}</code>
                </li>
              ))}
            </ul>
          </div>
          <details className="goal-seek__trace">
            <summary>{t("Voir les {length} évaluations moteur", { length: result.trace.length })}</summary>
            <table>
              <thead>
                <tr>
                  <th scope="col">{t("Point")}</th>
                  <th scope="col">{t("Valeur")}</th>
                  <th scope="col">{t("Faisable")}</th>
                </tr>
              </thead>
              <tbody>
                {result.trace.map((entry, index) => (
                  <tr key={`${index}-${entry.value}`}>
                    <td>
                      {Object.entries(entry.point)
                        .map(
                          ([key, value]) =>
                            `${inputLabel(scenario.model, key)}=${formatNumber(
                              value,
                              4,
                            )}`,
                        )
                        .join(" · ")}
                    </td>
                    <td>{formatMetricValue(resultMetric, entry.value, currency)}</td>
                    <td>{entry.feasible ? t("oui") : t("non")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>

          <div className="goal-seek__actions">
            <Button
              onClick={apply}
              disabled={applyState.status === "running" || disabled}
            >
              {result.feasible
                ? t("Créer une branche et lancer le calcul final")
                : t("Créer une branche avec le meilleur compromis")}
            </Button>
          </div>

          {applyState.message ? (
            <InlineAlert
              tone={applyState.status === "error" ? "danger" : "neutral"}
              title={applyState.status === "error" ? t("Application impossible") : t("Branche")}
            >
              {applyState.message}
            </InlineAlert>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
