import type { Hypothesis, Scenario } from "@see/protocol";

import { modelInput, modelInputs, unitLabel } from "./models";

/** Source posée par la passerelle quand l'agent n'en cite aucune. */
export const AGENT_ESTIMATE = "estimation de l'agent";

export interface FirstHypothesis {
  key: string;
  label: string;
  value: string;
  law: string;
  estimated: boolean;
  source: string;
}

const NUMBER = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 4 });

function lawText(hypothesis: Hypothesis): string {
  const law = hypothesis.distribution;
  const show = (value: number | undefined) =>
    value === undefined ? "non disponible" : NUMBER.format(value);
  switch (law?.kind) {
    case undefined:
      return "Donnée comme certaine";
    case "triangular":
      return `Entre ${show(law.low)} et ${show(law.high)}, le plus probable ${show(law.mode)}`;
    case "uniform":
      return `Entre ${show(law.low)} et ${show(law.high)}, sans valeur préférée`;
    case "normal":
      return `Loi normale, écart-type ${show(law.std)}`;
    case "lognormal":
      return `Loi log-normale, sigma ${show(law.sigma)}`;
    case "poisson":
      return "Loi de Poisson";
    default:
      return "Valeurs observées";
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
      value: `${NUMBER.format(hypothesis.value)} ${unit}`.trim(),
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
