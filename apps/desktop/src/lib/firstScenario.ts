import { t } from "@see/i18n";
import type { Hypothesis, Scenario } from "@see/protocol";

import { formatNumber } from "./format";
import { modelInput, modelInputs, unitLabel } from "./models";

/** Source posée par la passerelle quand l'agent n'en cite aucune. */
export const AGENT_ESTIMATE = "estimation de l'agent";

/** Deux origines sont écrites par l'application ; les autres viennent de l'utilisateur. */
export function sourceLabel(source: string): string {
  if (source === AGENT_ESTIMATE) return t("estimation de l'agent");
  return source === "utilisateur" ? t("utilisateur") : source;
}

export interface FirstHypothesis {
  key: string;
  label: string;
  value: string;
  law: string;
  estimated: boolean;
  source: string;
}

function lawText(hypothesis: Hypothesis): string {
  const law = hypothesis.distribution;
  const show = (value: number | undefined) =>
    value === undefined ? t("non disponible") : formatNumber(value, 4);
  switch (law?.kind) {
    case undefined:
      return t("Donnée comme certaine");
    case "triangular":
      return t("Entre {low} et {high}, le plus probable {mode}", { low: show(law.low), high: show(law.high), mode: show(law.mode) });
    case "uniform":
      return t("Entre {low} et {high}, sans valeur préférée", { low: show(law.low), high: show(law.high) });
    case "normal":
      return t("Loi normale, écart-type {std}", { std: show(law.std) });
    case "lognormal":
      return t("Loi log-normale, sigma {sigma}", { sigma: show(law.sigma) });
    case "poisson":
      return t("Loi de Poisson");
    default:
      return t("Valeurs observées");
  }
}

/** Hypothèses d'un premier scénario, telles qu'elles seront simulées. */
export function firstHypotheses(scenario: Scenario): FirstHypothesis[] {
  const order = modelInputs(scenario.model).map((spec) => spec.key);
  const entries = Object.entries(scenario.assumptions ?? {}).sort(
    ([a], [b]) => order.indexOf(a) - order.indexOf(b),
  );
  return entries.map(([key, hypothesis]) => {
    const spec = modelInput(scenario.model, key);
    const unit = unitLabel(spec?.unit ?? "", scenario.currency ?? "");
    return {
      key,
      label: spec?.label ?? key,
      value: `${formatNumber(hypothesis.value, 4)} ${unit}`.trim(),
      law: lawText(hypothesis),
      estimated: !hypothesis.source || hypothesis.source === AGENT_ESTIMATE,
      source: hypothesis.source ?? AGENT_ESTIMATE,
    };
  });
}

/** Hypothèses facultatives absentes : le moteur prendra sa valeur par défaut. */
export function defaultedLabels(scenario: Scenario): string[] {
  return modelInputs(scenario.model).filter(
    (spec) => !spec.required && !(spec.key in (scenario.assumptions ?? {})),
  ).map((spec) => spec.label);
}
