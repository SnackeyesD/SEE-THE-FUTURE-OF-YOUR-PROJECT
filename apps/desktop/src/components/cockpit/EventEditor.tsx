import { t } from "@see/i18n";
import type { DistributionSpec, ScenarioEvent } from "@see/protocol";
import { EVENT_CATALOG_BY_TYPE } from "../../lib/models";
import { Button, Field, InlineAlert, SelectField } from "@see/ui";
import { useMemo, useRef, useState } from "react";

import { useDialogFocus } from "../../hooks/useDialogFocus";
import { modelEvents } from "../../lib/models";

type Draft = {
  start: string;
  duration: string;
  probability: string;
  enabled: boolean;
  target: string;
  mode: "multiplicative" | "additive";
  magnitude: DistributionSpec;
};

function numeric(value: string): number {
  // Champs `type="number"` : le navigateur rend toujours un point décimal.
  return Number(value.replace(",", "."));
}

function parseMagnitude(
  kind: DistributionSpec["kind"],
  magnitude: DistributionSpec,
): string | null {
  const positive = (value: number | undefined): boolean =>
    value !== undefined && Number.isFinite(value);
  if (kind === "triangular") {
    if (!positive(magnitude.low) || !positive(magnitude.mode) || !positive(magnitude.high)) {
      return t("Renseignez minimum, mode et maximum.");
    }
    if (!(magnitude.low! <= magnitude.mode! && magnitude.mode! <= magnitude.high!)) {
      return t("La triangulaire exige minimum ≤ mode ≤ maximum.");
    }
    if (magnitude.low === magnitude.high) {
      return t("Minimum et maximum doivent différer.");
    }
    return null;
  }
  if (kind === "uniform") {
    if (!positive(magnitude.low) || !positive(magnitude.high)) {
      return t("Renseignez minimum et maximum.");
    }
    if (magnitude.low! >= magnitude.high!) {
      return t("Le minimum doit être strictement inférieur au maximum.");
    }
    return null;
  }
  if (kind === "normal") {
    if (!positive(magnitude.mean) || !positive(magnitude.std)) {
      return t("Renseignez moyenne et écart-type.");
    }
    if (magnitude.std! <= 0) return t("L'écart-type doit être strictement positif.");
    return null;
  }
  if (kind === "lognormal") {
    if (!positive(magnitude.mean) || !positive(magnitude.sigma)) {
      return t("Renseignez une valeur médiane positive et sigma.");
    }
    if (magnitude.sigma! <= 0) return t("Sigma doit être strictement positif.");
    return null;
  }
  if (kind === "poisson") {
    if (!positive(magnitude.mean)) return t("Renseignez la moyenne.");
    if (magnitude.mean! <= 0) return t("La moyenne doit être strictement positive.");
    return null;
  }
  if (kind === "empirical") {
    if (!magnitude.values || magnitude.values.length === 0) {
      return t("Saisissez au moins une valeur (séparées par des virgules).");
    }
    if (magnitude.weights && magnitude.weights.some((weight) => weight < 0)) {
      return t("Les poids doivent être positifs.");
    }
    return null;
  }
  return null;
}

/** Le moteur attend le logarithme de la médiane ; l'écran affiche la médiane. */
function medianText(mean: number | undefined): string {
  if (mean === undefined || !Number.isFinite(mean)) return "";
  return String(Number(Math.exp(mean).toPrecision(10)));
}

function logMean(raw: string): number | undefined {
  const value = Number(raw);
  return raw.trim() !== "" && value > 0 ? Math.log(value) : undefined;
}

/** Une magnitude multiplicative doit rester strictement positive (règle moteur). */
function multiplicativeIssue(magnitude: DistributionSpec): string | null {
  if (magnitude.kind === "lognormal") return null;
  if (magnitude.kind === "uniform" || magnitude.kind === "triangular") {
    return magnitude.low !== undefined && magnitude.low > 0
      ? null
      : t("Une intensité multiplicative doit avoir une borne basse strictement positive.");
  }
  if (magnitude.kind === "empirical") {
    return magnitude.values && magnitude.values.length > 0 && Math.min(...magnitude.values) > 0
      ? null
      : t("Une intensité multiplicative doit rester strictement positive.");
  }
  return t("Une loi normale ou de Poisson peut devenir négative : choisissez une triangulaire, une uniforme ou une lognormale.");
}

/**
 * Éditeur d'un événement : fenêtre, probabilité, cible et intensité.
 * L'aperçu d'intensité ne fait que relire les paramètres saisis — il ne
 * simule rien. Les erreurs de validation du moteur sont affichées telles
 * quelles via `error`.
 */
export function EventEditor({
  event,
  model,
  horizon,
  error,
  onApply,
  onClose,
}: {
  event: ScenarioEvent;
  /** Modèle de calcul, qui borne les cibles proposées. */
  model?: string;
  horizon: number;
  error?: string;
  onApply: (patch: Partial<ScenarioEvent>) => Promise<boolean> | void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useDialogFocus(ref, onClose);
  const entry = EVENT_CATALOG_BY_TYPE[event.type];
  const targets =
    modelEvents(model).find((item) => item.type === event.type)?.allowedTargets ?? [];
  const [draft, setDraft] = useState<Draft>({
    start: String(event.startMonth),
    duration: String(event.durationMonths),
    probability: String(Math.round((event.probability ?? 1) * 100)),
    enabled: event.enabled !== false,
    target: event.target,
    mode: event.mode ?? entry.mode,
    magnitude: { ...event.magnitude },
  });
  const [localError, setLocalError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const kind = draft.magnitude.kind;
  const windowPreview = useMemo(() => {
    const start = numeric(draft.start);
    const duration = numeric(draft.duration);
    if (!Number.isInteger(start) || !Number.isInteger(duration)) return null;
    return { start, duration, end: start + duration - 1 };
  }, [draft.duration, draft.start]);

  const patchMagnitude = (patch: Partial<DistributionSpec>): void => {
    setDraft((current) => ({ ...current, magnitude: { ...current.magnitude, ...patch } }));
  };

  const apply = async (): Promise<void> => {
    if (submitting) return;
    const start = numeric(draft.start);
    const duration = numeric(draft.duration);
    const probability = numeric(draft.probability);
    if (!Number.isInteger(start) || start < 1 || start > horizon) {
      setLocalError(t("Le début doit être un mois entier entre 1 et {horizon}.", { horizon }));
      return;
    }
    if (!Number.isInteger(duration) || duration < 1) {
      setLocalError(t("La durée doit être un nombre entier de mois, au minimum 1."));
      return;
    }
    if (start + duration - 1 > horizon) {
      setLocalError(
        t("La fenêtre se termine au mois {start}, au-delà de l'horizon ({horizon}).", { start: start + duration - 1, horizon }),
      );
      return;
    }
    if (!Number.isFinite(probability) || probability < 0 || probability > 100) {
      setLocalError(t("La probabilité doit être comprise entre 0 et 100 %."));
      return;
    }
    const magnitudeError = parseMagnitude(kind, draft.magnitude);
    if (magnitudeError) {
      setLocalError(magnitudeError);
      return;
    }
    if (draft.mode === "multiplicative") {
      const issue = multiplicativeIssue(draft.magnitude);
      if (issue) {
        setLocalError(issue);
        return;
      }
    }
    setLocalError("");
    setSubmitting(true);
    try {
      await onApply({
        startMonth: start,
        durationMonths: duration,
        probability: probability / 100,
        enabled: draft.enabled,
        target: draft.target,
        mode: draft.mode,
        magnitude: draft.magnitude,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cockpit-dialog-backdrop" onPointerDown={onClose}>
      <div
        ref={ref}
        className="cockpit-dialog cockpit-dialog--editor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-editor-title"
        data-hotkeys-scope="true"
        onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()}
      >
        <div className="cockpit-dialog__head">
          <div>
            <h2 id="event-editor-title">{entry.label}</h2>
            <p className="ui-muted">
              {t("{description} Cible : {label} · {value}", { description: entry.description, label: targets.find((item) => item.id === draft.target)?.label ?? draft.target, value: draft.mode === "multiplicative" ? t("multiplicatif") : t("additif") })}
            </p>
          </div>
          <Button variant="ghost" size="small" onClick={onClose}>
            {t("Fermer")}
          </Button>
        </div>

        {localError ? (
          <InlineAlert tone="danger" title={t("Événement invalide")}>
            {localError}
          </InlineAlert>
        ) : null}
        {error ? (
          <InlineAlert tone="danger" title={t("Refusé par le moteur")}>
            {error}
          </InlineAlert>
        ) : null}

        <div className="ui-field-grid">
          <Field
            label={t("Mois de début")}
            type="number"
            min={1}
            max={horizon}
            value={draft.start}
            onChange={(change) => setDraft((current) => ({ ...current, start: change.target.value }))}
            hint={t("1 à {horizon}", { horizon })}
          />
          <Field
            label={t("Durée (mois)")}
            type="number"
            min={1}
            max={horizon}
            value={draft.duration}
            onChange={(change) =>
              setDraft((current) => ({ ...current, duration: change.target.value }))
            }
            hint={
              windowPreview
                ? t("Couvre les mois {start} à {end}", { start: windowPreview.start, end: windowPreview.end })
                : undefined
            }
          />
          <Field
            label={t("Probabilité d'occurrence (%)")}
            type="number"
            min={0}
            max={100}
            step={1}
            value={draft.probability}
            onChange={(change) =>
              setDraft((current) => ({ ...current, probability: change.target.value }))
            }
            hint={t("100 % = événement certain, tirage une fois par run")}
          />
          <SelectField
            label={t("Cible")}
            value={draft.target}
            onChange={(change) =>
              setDraft((current) => ({ ...current, target: change.target.value }))
            }
          >
            {targets.map((target) => (
              <option key={target.id} value={target.id}>
                {target.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t("Mode")}
            value={draft.mode}
            onChange={(change) =>
              setDraft((current) => ({
                ...current,
                mode: change.target.value === "additive" ? "additive" : "multiplicative",
              }))
            }
            hint={
              draft.mode === "multiplicative"
                ? t("Multiplie la cible (ex. coût × 1,15)")
                : t("Ajoute à la cible (ex. délai + 2 mois)")
            }
          >
            <option value="multiplicative">{t("Multiplicatif")}</option>
            <option value="additive">{t("Additif")}</option>
          </SelectField>
          <label className="ui-field ui-field--checkbox">
            <span>{t("Activé")}</span>
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(change) =>
                setDraft((current) => ({ ...current, enabled: change.target.checked }))
              }
            />
            <span className="ui-field__hint">
              {t("Un événement désactivé reste visible sur la frise et n'est pas tiré.")}
            </span>
          </label>
        </div>

        <fieldset className="cockpit-editor__magnitude">
          <legend>{t("Intensité — loi {kind}", { kind })}</legend>
          {kind === "triangular" ? (
            <div className="ui-field-grid">
              <Field
                label={t("Minimum")}
                type="number"
                step="any"
                value={String(draft.magnitude.low ?? "")}
                onChange={(change) => patchMagnitude({ low: numeric(change.target.value) })}
              />
              <Field
                label={t("Mode")}
                type="number"
                step="any"
                value={String(draft.magnitude.mode ?? "")}
                onChange={(change) => patchMagnitude({ mode: numeric(change.target.value) })}
              />
              <Field
                label={t("Maximum")}
                type="number"
                step="any"
                value={String(draft.magnitude.high ?? "")}
                onChange={(change) => patchMagnitude({ high: numeric(change.target.value) })}
              />
            </div>
          ) : kind === "uniform" ? (
            <div className="ui-field-grid">
              <Field
                label={t("Minimum")}
                type="number"
                step="any"
                value={String(draft.magnitude.low ?? "")}
                onChange={(change) => patchMagnitude({ low: numeric(change.target.value) })}
              />
              <Field
                label={t("Maximum")}
                type="number"
                step="any"
                value={String(draft.magnitude.high ?? "")}
                onChange={(change) => patchMagnitude({ high: numeric(change.target.value) })}
              />
            </div>
          ) : kind === "normal" ? (
            <div className="ui-field-grid">
              <Field
                label={t("Moyenne")}
                type="number"
                step="any"
                value={String(draft.magnitude.mean ?? "")}
                onChange={(change) => patchMagnitude({ mean: numeric(change.target.value) })}
              />
              <Field
                label={t("Écart-type")}
                type="number"
                step="any"
                value={String(draft.magnitude.std ?? "")}
                onChange={(change) => patchMagnitude({ std: numeric(change.target.value) })}
              />
            </div>
          ) : kind === "lognormal" ? (
            <div className="ui-field-grid">
              <Field
                label={t("Valeur médiane")}
                type="number"
                step="any"
                value={medianText(draft.magnitude.mean)}
                onChange={(change) => patchMagnitude({ mean: logMean(change.target.value) })}
              />
              <Field
                label={t("Sigma (0,1 ≈ 10 %)")}
                type="number"
                step="any"
                value={String(draft.magnitude.sigma ?? "")}
                onChange={(change) => patchMagnitude({ sigma: numeric(change.target.value) })}
              />
            </div>
          ) : kind === "poisson" ? (
            <Field
              label={t("Moyenne")}
              type="number"
              step="any"
              value={String(draft.magnitude.mean ?? "")}
              onChange={(change) => patchMagnitude({ mean: numeric(change.target.value) })}
            />
          ) : (
            <Field
              label={t("Valeurs (séparées par des virgules)")}
              value={(draft.magnitude.values ?? []).join(", ")}
              onChange={(change) =>
                patchMagnitude({
                  values: change.target.value
                    .split(",")
                    .map((item) => numeric(item.trim()))
                    .filter((value) => Number.isFinite(value)),
                })
              }
            />
          )}
          <p className="ui-muted">
            {t("Aperçu de la fenêtre : mois {start} à {end} (durée inclusive). L'intensité est un paramètre, pas un résultat de simulation.", { start: windowPreview?.start ?? "—", end: windowPreview?.end ?? "—" })}
          </p>
        </fieldset>

        <div className="cockpit-dialog__actions">
          <Button variant="ghost" onClick={onClose}>
            {t("Annuler")}
          </Button>
          <Button onClick={() => void apply()} disabled={submitting}>
            {submitting ? t("Calcul en cours…") : t("Appliquer et relancer")}
          </Button>
        </div>
      </div>
    </div>
  );
}
