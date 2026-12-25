import { inputNumber, msg, parseNumber, t } from "@see/i18n";
import type {
  BenchmarkProvenance,
  BenchmarkRecord,
  BriefRecord,
  DistributionSpec,
  Hypothesis,
  ModelInput,
  Project,
  Scenario,
  ScenarioRecord,
} from "@see/protocol";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  InlineAlert,
  SelectField,
} from "@see/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ModelChooser } from "../components/hypotheses/ModelChooser";
import { formatDateTime, formatNumber } from "../lib/format";
import { benchmarkLookup, ipcAvailable } from "../lib/ipc";
import { changeModel } from "../lib/modelChoice";
import {
  DEFAULT_MODEL,
  inputLabel,
  isMoneyUnit,
  modelInputs,
  modelOf,
  unitLabel,
  type ModelName,
} from "../lib/models";
import { statusLabel } from "../lib/statusLabels";

interface Props {
  project: Project;
  brief: BriefRecord | null;
  scenario: ScenarioRecord | null;
  busy: boolean;
  error: string;
  /** `branchFrom` : le modèle a changé, le scénario d'origine reste intact. */
  onSave: (name: string, scenario: Scenario, branchFrom?: string) => Promise<boolean>;
  onNext: () => void;
  onBack: () => void;
}

const DISTRIBUTIONS = [
  ["none", msg("Valeur fixe")],
  ["normal", msg("Normale")],
  ["lognormal", msg("Log-normale")],
  ["triangular", msg("Triangulaire")],
  ["uniform", msg("Uniforme")],
  ["poisson", msg("Poisson")],
] as const;

interface Row {
  value: string;
  kind: string;
  low: string;
  high: string;
  spread: string;
}

type Rows = Record<string, Row>;

function fieldText(value: number | string): string {
  return typeof value === "string" ? value : inputNumber(value);
}

function bounds(value: number): Pick<Row, "low" | "high" | "spread"> {
  if (!Number.isFinite(value)) return { low: "", high: "", spread: "" };
  return {
    low: inputNumber(Number((value * 0.8).toFixed(4))),
    high: inputNumber(Number((value * 1.2).toFixed(4))),
    spread: inputNumber(Number((value * 0.1).toFixed(4))),
  };
}

/** Une hypothèse requise reste vide : aucun montant n'est proposé à la place de l'utilisateur. */
function defaultRows(specs: ModelInput[]): Rows {
  const rows: Rows = {};
  for (const spec of specs) {
    const value = spec.default ?? Number.NaN;
    rows[spec.key] = {
      value: spec.default === null ? "" : inputNumber(spec.default),
      kind: "none",
      ...bounds(value),
    };
  }
  return rows;
}

/**
 * Anciennes versions : la moyenne d'une log-normale était enregistrée en valeur
 * brute au lieu de son logarithme (ln v < v, l'égalité est donc impossible).
 */
function isBrokenLognormal(hypothesis: Hypothesis): boolean {
  const law = hypothesis.distribution;
  return law?.kind === "lognormal" && law.mean === hypothesis.value;
}

function sameNumber(a: string, b: string): boolean {
  return Object.is(parseNumber(a), parseNumber(b));
}

function sameRow(a: Row, b: Row): boolean {
  if (a.kind !== b.kind || !sameNumber(a.value, b.value)) return false;
  if (a.kind === "uniform" || a.kind === "triangular") {
    return sameNumber(a.low, b.low) && sameNumber(a.high, b.high);
  }
  if (a.kind === "normal" || a.kind === "lognormal") {
    return sameNumber(a.spread, b.spread);
  }
  return true;
}

function sameRows(a: Rows, b: Rows): boolean {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && sameRow(a[key], b[key]))
  );
}

function rowsFromScenario(scenario: Scenario | null, model?: ModelName): Rows {
  const specs = modelInputs(scenario?.model ?? model);
  const rows = defaultRows(specs);
  if (!scenario) return rows;
  for (const spec of specs) {
    const hypothesis = scenario.assumptions?.[spec.key];
    if (!hypothesis) continue;
    const distribution = hypothesis.distribution;
    const usual = bounds(hypothesis.value);
    rows[spec.key] = {
      value: inputNumber(hypothesis.value),
      kind: distribution?.kind ?? "none",
      low: fieldText(distribution?.low ?? hypothesis.min ?? usual.low),
      high: fieldText(distribution?.high ?? hypothesis.max ?? usual.high),
      spread: fieldText(
        isBrokenLognormal(hypothesis)
          ? Number(((distribution?.sigma ?? 0) / hypothesis.value).toFixed(4))
          : (distribution?.std ?? distribution?.sigma ?? usual.spread),
      ),
    };
  }
  return rows;
}

const RELIABILITY_CONFIDENCE: Record<BenchmarkRecord["reliability"], number> = {
  official: 0.9,
  study: 0.8,
  field: 0.7,
  estimate: 0.45,
};

function provenanceFromScenario(
  scenario: Scenario | null,
): Record<string, BenchmarkProvenance> {
  const result: Record<string, BenchmarkProvenance> = {};
  for (const [key, hypothesis] of Object.entries(scenario?.assumptions ?? {})) {
    if (hypothesis.provenance?.kind === "benchmark") {
      result[key] = hypothesis.provenance;
    }
  }
  return result;
}

function provenanceFromRecord(record: BenchmarkRecord): BenchmarkProvenance {
  return {
    kind: "benchmark",
    label: record.source,
    indicator: record.indicator,
    source: record.source,
    sourceUrl: record.sourceUrl,
    sourceDate: record.sourceDate,
    reliability: record.reliability,
    freshness: record.freshness,
    packId: record.packId,
    packVersion: record.packVersion,
    packPublishedAt: record.packPublishedAt,
    keyId: record.keyId,
    checksum: record.checksum,
    fallback: record.fallback,
    conflicts: record.conflicts,
  };
}

function geographyFromBrief(content: Record<string, unknown>): {
  country?: string;
  region?: string;
} {
  const geography = typeof content.geography === "string" ? content.geography : "";
  const normalized = geography.toLowerCase();
  if (normalized.includes("brazzaville")) {
    return { country: "CG", region: "Brazzaville" };
  }
  if (normalized.includes("bangui")) {
    return { country: "CF", region: "Bangui" };
  }
  if (normalized.includes("centrafrique") || normalized.includes("rca")) {
    return { country: "CF" };
  }
  if (normalized.includes("congo")) {
    return { country: "CG" };
  }
  return {};
}

function distributionFrom(row: Row, value: number): DistributionSpec | undefined {
  switch (row.kind) {
    case "normal":
      return { kind: "normal", mean: value, std: Math.max(parseNumber(row.spread) || 0, 1e-9) };
    case "lognormal":
      return { kind: "lognormal", mean: Math.log(value), sigma: Math.max(parseNumber(row.spread) || 0, 1e-9) };
    case "triangular":
      return {
        kind: "triangular",
        low: parseNumber(row.low),
        mode: value,
        high: parseNumber(row.high),
      };
    case "uniform":
      return { kind: "uniform", low: parseNumber(row.low), high: parseNumber(row.high) };
    case "poisson":
      return { kind: "poisson", mean: Math.max(value, 1e-9) };
    default:
      return undefined;
  }
}

export function HypothesesScreen({
  project,
  brief,
  scenario,
  busy,
  error,
  onSave,
  onNext,
  onBack,
}: Props) {
  /** Modèle choisi mais pas encore enregistré. */
  const [chosen, setChosen] = useState<ModelName | null>(null);
  const [choosing, setChoosing] = useState(false);
  const savedModel = scenario?.scenario.model ?? null;
  const modelName = chosen ?? savedModel ?? DEFAULT_MODEL;
  const change = useMemo(
    () =>
      scenario && chosen && chosen !== scenario.scenario.model
        ? changeModel(scenario.scenario, chosen)
        : null,
    [chosen, scenario],
  );
  /** Scénario qui remplit l'écran : l'enregistré, ou ce qu'un autre modèle en reprend. */
  const base = change?.scenario ?? scenario?.scenario ?? null;
  const model = modelOf(modelName);
  const specs = modelInputs(modelName);
  const [name, setName] = useState(scenario?.name ?? `${project.name} — base`);
  const [rows, setRows] = useState<Rows>(() => rowsFromScenario(scenario?.scenario ?? null));
  const [showOptional, setShowOptional] = useState(false);
  const [localError, setLocalError] = useState("");
  const [benchmarks, setBenchmarks] = useState<Record<string, BenchmarkRecord>>({});
  const [savedProvenance, setSavedProvenance] = useState<Record<string, BenchmarkProvenance>>(
    () => provenanceFromScenario(scenario?.scenario ?? null),
  );
  const [applied, setApplied] = useState<Set<string>>(
    () => new Set(Object.keys(provenanceFromScenario(scenario?.scenario ?? null))),
  );

  const defaultName = `${project.name} — base`;
  const loaded = useRef({
    projectId: project.id,
    name: scenario?.name ?? defaultName,
    rows: rowsFromScenario(scenario?.scenario ?? null),
  });
  const typed = useRef({ name, rows });
  typed.current = { name, rows };
  const pickedModel = useRef(chosen);
  pickedModel.current = chosen;
  const [incoming, setIncoming] = useState(false);

  const load = useCallback(() => {
    const next = {
      projectId: project.id,
      name: scenario?.name ?? `${project.name} — base`,
      rows: rowsFromScenario(scenario?.scenario ?? null),
    };
    const provenance = provenanceFromScenario(scenario?.scenario ?? null);
    loaded.current = next;
    setName(next.name);
    setRows(next.rows);
    setSavedProvenance(provenance);
    setApplied(new Set(Object.keys(provenance)));
    setIncoming(false);
    setChosen(null);
    setChoosing(false);
  }, [scenario, project.id, project.name]);

  const choose = (model: ModelName) => {
    const next =
      scenario && model !== savedModel ? changeModel(scenario.scenario, model).scenario : null;
    const provenance = provenanceFromScenario(next);
    setChosen(model);
    setChoosing(false);
    setLocalError("");
    setRows(rowsFromScenario(next, model));
    setSavedProvenance(provenance);
    setApplied(new Set(Object.keys(provenance)));
  };

  // Une saisie en cours n'est jamais remplacée par le scénario d'un agent.
  useEffect(() => {
    const current = typed.current;
    const untouched =
      pickedModel.current === null &&
      current.name === loaded.current.name && sameRows(current.rows, loaded.current.rows);
    const sameModel =
      pickedModel.current === null || pickedModel.current === scenario?.scenario.model;
    const ownSave = sameModel && sameRows(current.rows, rowsFromScenario(scenario?.scenario ?? null));
    if (loaded.current.projectId !== project.id || untouched || ownSave) load();
    else setIncoming(true);
  }, [load, project.id, scenario]);

  const geography = useMemo(
    () => geographyFromBrief(brief?.content ?? {}),
    [brief?.content],
  );

  const scope = useMemo(() => {
    const content = brief?.content ?? {};
    const briefCurrency =
      typeof content.currency === "string" && content.currency.trim()
        ? content.currency.trim()
        : project.currency;
    const briefHorizon = Number(content.horizonMonths);
    const rawCurrency = scenario?.scenario.currency ?? briefCurrency;
    return {
      currency: /^[A-Za-z]{3}$/.test(rawCurrency) ? rawCurrency.toUpperCase() : project.currency,
      horizonMonths:
        scenario?.scenario.horizonMonths ??
        (Number.isFinite(briefHorizon) && briefHorizon > 0 ? briefHorizon : 12),
    };
  }, [brief, project.currency, scenario]);

  useEffect(() => {
    const sector = model?.benchmarkSector;
    if (!ipcAvailable || !geography.country || !sector) {
      setBenchmarks({});
      return;
    }
    let cancelled = false;
    void Promise.all(
      modelInputs(modelName).map(async (spec): Promise<[string, BenchmarkRecord] | null> => {
        try {
          const result = await benchmarkLookup({
            indicator: spec.key,
            country: geography.country,
            region: geography.region,
            sector,
            subsector: model?.benchmarkSubsector ?? undefined,
          });
          const record = result.found ? result.record : null;
          // Un montant de référence dans une autre devise n'est jamais converti.
          const comparable =
            !isMoneyUnit(spec.unit) || record?.currency === scope.currency;
          return record && comparable ? [spec.key, record] : null;
        } catch {
          return null;
        }
      }),
    ).then((entries) => {
      if (cancelled) return;
      setBenchmarks(
        Object.fromEntries(entries.filter((entry): entry is [string, BenchmarkRecord] => entry !== null)),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [geography.country, geography.region, model, modelName, scope.currency]);

  const update = (key: string, patch: Partial<Row>) => {
    setRows((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
    setApplied((current) => {
      if (!current.has(key)) return current;
      const next = new Set(current);
      next.delete(key);
      return next;
    });
    setSavedProvenance((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const applyBenchmark = (key: string) => {
    const record = benchmarks[key];
    if (!record) return;
    setRows((current) => ({
      ...current,
      [key]: { ...current[key], value: inputNumber(record.value) },
    }));
    setApplied((current) => new Set(current).add(key));
  };

  const applyAllBenchmarks = () => {
    setRows((current) => {
      const next = { ...current };
      for (const [key, record] of Object.entries(benchmarks)) {
        next[key] = { ...next[key], value: inputNumber(record.value) };
      }
      return next;
    });
    setApplied(new Set(Object.keys(benchmarks)));
  };

  const savedRows = useMemo(() => rowsFromScenario(base, modelName), [base, modelName]);

  const assumptions = useMemo(() => {
    const result: Record<string, Hypothesis> = {};
    const untouched = defaultRows(specs);
    const isEntered = (spec: ModelInput) =>
      Boolean(base?.assumptions?.[spec.key])
      || Boolean(rows[spec.key] && !sameRow(rows[spec.key], untouched[spec.key]));
    // Les précisions d'une option saisie sont enregistrées telles qu'affichées.
    const completed = new Set(specs.filter(isEntered).flatMap((spec) => spec.needs));
    for (const spec of specs) {
      const row = rows[spec.key];
      if (!row) continue;
      const value = parseNumber(row.value);
      if (!Number.isFinite(value)) continue;
      const saved = base?.assumptions?.[spec.key];
      // Une option commune laissée telle quelle n'entre pas dans le scénario.
      if (spec.option && !saved && !completed.has(spec.key) && sameRow(row, untouched[spec.key])) {
        continue;
      }
      const sameReference = applied.has(spec.key) === (saved?.provenance?.kind === "benchmark");
      if (saved && !incoming && sameReference && !isBrokenLognormal(saved)
        && sameRow(row, savedRows[spec.key])) {
        // Inchangée : sa source, sa confiance et ses bornes restent celles enregistrées.
        result[spec.key] = saved;
        continue;
      }
      const distribution = distributionFrom(row, value);
      const record = applied.has(spec.key) ? benchmarks[spec.key] : undefined;
      const provenance = record
        ? provenanceFromRecord(record)
        : applied.has(spec.key)
          ? savedProvenance[spec.key]
          : undefined;
      result[spec.key] = {
        value,
        source: provenance?.source ?? "utilisateur",
        confidence: provenance?.reliability
          ? RELIABILITY_CONFIDENCE[provenance.reliability]
          : spec.required
            ? 0.7
            : 0.5,
        ...(provenance ? { provenance } : {}),
        ...(distribution ? { distribution } : {}),
      };
    }
    return result;
  }, [applied, base, benchmarks, incoming, rows, savedProvenance, savedRows, specs]);

  const validate = (): string => {
    for (const spec of specs) {
      const row = rows[spec.key];
      if (!row) continue;
      const value = parseNumber(row.value);
      if (!Number.isFinite(value)) return t("{label}: valeur numérique requise.", { label: spec.label });
      if (value < spec.minimum) return t("{label}: minimum {minimum}.", { label: spec.label, minimum: formatNumber(spec.minimum, 4) });
      if (spec.maximum !== null && value > spec.maximum) return t("{label}: maximum {maximum}.", { label: spec.label, maximum: formatNumber(spec.maximum, 4) });
      if (row.kind === "uniform" || row.kind === "triangular") {
        const low = parseNumber(row.low);
        const high = parseNumber(row.high);
        if (!Number.isFinite(low) || !Number.isFinite(high) || low >= high) {
          return t("{label}: les bornes basse et haute sont invalides.", { label: spec.label });
        }
        if (row.kind === "triangular" && (value < low || value > high)) {
          return t("{label}: le mode doit rester entre les bornes.", { label: spec.label });
        }
      }
      if ((row.kind === "normal" || row.kind === "lognormal") && !(parseNumber(row.spread) > 0)) {
        return t("{label}: l'écart-type doit être strictement positif.", { label: spec.label });
      }
      if (row.kind === "lognormal" && (!(value > 0) || parseNumber(row.spread) > 2)) {
        return t("{label}: une log-normale exige une valeur positive et un sigma relatif (0,1 pour environ 10 %).", { label: spec.label });
      }
    }
    if (assumptions.ramp_months && !assumptions.ramp_start_share) {
      return t("{modelName}: indiquez une part inférieure à 1 pour utiliser le démarrage progressif.", { modelName: inputLabel(modelName, "ramp_start_share") });
    }
    const orphan = specs.find(
      (spec) => spec.refines && assumptions[spec.key] && !assumptions[spec.refines],
    );
    if (orphan?.refines) {
      return t("{label} : renseignez aussi « {other} ».", { label: orphan.label, other: inputLabel(modelName, orphan.refines) });
    }
    if (!name.trim()) return t("Le nom du scénario est requis.");
    return "";
  };

  const save = async (): Promise<boolean> => {
    const problem = validate();
    if (problem) {
      setLocalError(problem);
      return false;
    }
    setLocalError("");
    // Les événements et la saisonnalité sont édités dans le cockpit : un
    // enregistrement depuis les hypothèses ne doit jamais les effacer.
    const existing = base;
    const events = existing?.events ?? [];
    const content: Scenario = {
      schemaVersion: events.length > 0 ? "1.1.0" : (existing?.schemaVersion ?? "1.0.0"),
      name: name.trim(),
      model: modelName,
      currency: scope.currency,
      horizonMonths: scope.horizonMonths,
      assumptions,
      events,
      seasonality: existing?.seasonality ?? null,
      notes: existing?.notes ?? t("Hypothèses saisies dans l'interface."),
    };
    return change && scenario
      ? onSave(name.trim(), content, scenario.id)
      : onSave(name.trim(), content);
  };

  // Une option déjà enregistrée change le résultat : elle reste visible.
  const visible = specs.filter((spec) =>
    showOptional || spec.required || (spec.option && Boolean(base?.assumptions?.[spec.key])));
  const message = localError || error;
  const showChooser = choosing || (!scenario && !chosen);
  const hasBenchmarks = Object.keys(benchmarks).length > 0;

  return (
    <div className="screen">
      <div className="screen__heading">
        <div>
          <p className="ui-eyebrow">{t("Hypothèses")}</p>
          <h1>{t("Cadrez l'incertitude")}</h1>
          <p className="ui-muted">
            {t("Une valeur centrale suffit pour démarrer. Ajoutez une distribution pour simuler la variabilité.")}
          </p>
        </div>
        <div className="ui-actions">
          {scenario ? <Badge tone="ok">{t("Enregistré")}</Badge> : <Badge tone="warn">{t("À définir")}</Badge>}
          {scenario ? <Badge>{formatDateTime(scenario.updatedAt)}</Badge> : null}
        </div>
      </div>

      {incoming ? (
        <InlineAlert tone="warn" title={t("Un autre scénario vient d'arriver")}>
          <p>{t("Votre saisie est conservée. Le charger remplacera ce que vous avez modifié.")}</p>
          <Button variant="ghost" size="small" onClick={load}>
            {t("Charger le nouveau scénario")}
          </Button>
        </InlineAlert>
      ) : null}

      {message ? <InlineAlert tone="danger" title={t("Action impossible")}>{message}</InlineAlert> : null}

      {showChooser ? (
        <ModelChooser
          projectId={project.id}
          current={chosen ?? savedModel}
          disabled={busy}
          onChoose={choose}
          onCancel={choosing ? () => setChoosing(false) : undefined}
        />
      ) : (
        <>
          {change ? (
            <InlineAlert tone="warn" title={t("Nouvelle branche avec le modèle « {title} »", { title: model?.title })}>
              <p>
                {change.kept.length > 0
                  ? t("Hypothèses reprises : {join}.", { join: change.kept.map((key) => inputLabel(modelName, key)).join(", ") })
                  : t("Aucune hypothèse n'a le même sens dans ce modèle.")}{" "}{t("Complétez les autres. Votre scénario actuel ne change pas.")}
              </p>
              {change.droppedEvents > 0 ? (
                <p>
                  {t("Événements sans équivalent dans ce modèle, non repris : {droppedEvents}.", { droppedEvents: change.droppedEvents })}
                </p>
              ) : null}
              <Button variant="ghost" size="small" onClick={load} disabled={busy}>
                {t("Garder le modèle actuel")}
              </Button>
            </InlineAlert>
          ) : null}

          <Card>
            <CardHeader
              eyebrow={t("Scénario")}
              title={t("Nom et périmètre")}
              description={t("{summary} Horizon : {horizonMonths} mois.", { summary: model?.summary ?? "", horizonMonths: scope.horizonMonths })}
              action={
                <Button
                  variant="ghost"
                  size="small"
                  onClick={() => setChoosing(true)}
                  disabled={busy}
                >
                  {t("Changer de modèle")}
                </Button>
              }
            />
            <div className="ui-field-grid">
              <Field label={t("Nom du scénario")} value={name} onChange={(event) => setName(event.target.value)} />
              <Field label={t("Modèle")} value={model?.title ?? modelName} readOnly />
            </div>
          </Card>

          <Card>
            <CardHeader
              eyebrow={t("Variables")}
              title={t("Hypothèses du moteur")}
              action={
                <div className="ui-actions">
                  <Button
                    variant="ghost"
                    size="small"
                    onClick={applyAllBenchmarks}
                    disabled={!hasBenchmarks}
                  >
                    {t("Appliquer les références")}
                  </Button>
                  <Button variant="ghost" size="small" onClick={() => setShowOptional((value) => !value)}>
                    {showOptional ? t("Masquer les options") : t("Afficher les options")}
                  </Button>
                </div>
              }
            />
            <div className="assumption-list">
              {visible.map((spec) => {
                const row = rows[spec.key];
                if (!row) return null;
                const record = benchmarks[spec.key];
                const isApplied = applied.has(spec.key);
                return (
                  <div className="assumption-row" key={spec.key}>
                    <div className="assumption-row__label">
                      <strong>{spec.label}</strong>
                      <span className="ui-muted">{unitLabel(spec.unit, scope.currency)}{spec.required ? t(" · requis") : ""}</span>
                      {record ? (
                        <div className="ui-actions">
                          <Badge tone="accent">{t("référence signée")}</Badge>
                          <span className="ui-muted">
                            {statusLabel(record.reliability)} · {statusLabel(record.freshness)} · {record.sourceDate}
                          </span>
                          {record.fallback !== "none" ? (
                            <Badge tone="warn">{t("fallback {fallback}", { fallback: record.fallback })}</Badge>
                          ) : null}
                          <Button
                            variant="ghost"
                            size="small"
                            onClick={() => applyBenchmark(spec.key)}
                          >
                            {isApplied ? t("Appliquée") : t("Utiliser")}
                          </Button>
                        </div>
                      ) : isApplied && savedProvenance[spec.key] ? (
                        <Badge tone="accent">{t("référence enregistrée")}</Badge>
                      ) : null}
                    </div>
                    <Field
                      label={t("Valeur")}
                      value={row.value}
                      inputMode="decimal"
                      onChange={(event) => update(spec.key, { value: event.target.value })}
                    />
                    <SelectField
                      label={t("Distribution")}
                      value={row.kind}
                      onChange={(event) => {
                        const kind = event.target.value;
                        const spread =
                          kind === "lognormal"
                            ? { spread: "0.1" }
                            : kind === "normal" && row.kind === "lognormal"
                              ? { spread: inputNumber(Number((parseNumber(row.value) * 0.1).toFixed(4))) }
                              : {};
                        const usual = bounds(parseNumber(row.value));
                        update(spec.key, {
                          kind,
                          low: row.low || usual.low,
                          high: row.high || usual.high,
                          spread: row.spread || usual.spread,
                          ...spread,
                        });
                      }}
                    >
                      {DISTRIBUTIONS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {t(label)}
                        </option>
                      ))}
                    </SelectField>
                    {row.kind === "uniform" || row.kind === "triangular" ? (
                      <>
                        <Field
                          label={t("Borne basse")}
                          value={row.low}
                          inputMode="decimal"
                          onChange={(event) => update(spec.key, { low: event.target.value })}
                        />
                        <Field
                          label={t("Borne haute")}
                          value={row.high}
                          inputMode="decimal"
                          onChange={(event) => update(spec.key, { high: event.target.value })}
                        />
                      </>
                    ) : null}
                    {spec.warning !== null &&
                    spec.warnAbove !== null &&
                    parseNumber(row.value) > spec.warnAbove ? (
                      <InlineAlert tone="warn" title={t("Valeur élevée")}>
                        {spec.warning}
                      </InlineAlert>
                    ) : null}
                    {row.kind === "normal" || row.kind === "lognormal" ? (
                      <Field
                        label={row.kind === "normal" ? t("Écart-type") : t("Sigma (0,1 ≈ 10 %)")}
                        value={row.spread}
                        inputMode="decimal"
                        onChange={(event) => update(spec.key, { spread: event.target.value })}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <div className="ui-actions ui-actions--end">
              <Button variant="ghost" onClick={onBack} disabled={busy}>
                {t("Retour au brief")}
              </Button>
              <Button variant="secondary" onClick={() => void save()} disabled={busy}>
                {t("Enregistrer le scénario")}
              </Button>
              <Button
                onClick={() => void save().then((saved) => (saved ? onNext() : undefined))}
                disabled={busy}
              >
                {t("Enregistrer et simuler")}
              </Button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
