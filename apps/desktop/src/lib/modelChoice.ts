import type { Hypothesis, ModelDeclaration, Scenario } from "@see/protocol";

import { FIT_QUESTIONS, MODELS, modelInput, modelOf, type ModelName } from "./models";

export type FitAnswers = Record<string, string>;

/** Modèles qui conviennent aux réponses ; `null` tant que le questionnaire est incomplet. */
export function fittingModels(answers: FitAnswers): ModelDeclaration[] | null {
  if (FIT_QUESTIONS.some((question) => !answers[question.id])) return null;
  return MODELS.filter((model) =>
    FIT_QUESTIONS.every((question) =>
      (model.fits[question.id] ?? []).includes(answers[question.id]),
    ),
  );
}

export interface ModelChange {
  scenario: Scenario;
  /** Hypothèses reprises, par clé. */
  kept: string[];
  droppedEvents: number;
}

/**
 * Point de départ d'une branche sur un autre modèle : seules les hypothèses de
 * même clé, même libellé et même unité sont reprises (même règle que
 * `carry_over` dans le moteur). Rien n'est inventé pour les autres.
 */
export function changeModel(scenario: Scenario, model: ModelName): ModelChange {
  const assumptions: Record<string, Hypothesis> = {};
  for (const spec of modelOf(model)?.inputs ?? []) {
    const before = modelInput(scenario.model, spec.key);
    const value = scenario.assumptions?.[spec.key];
    if (value && before && before.label === spec.label && before.unit === spec.unit) {
      assumptions[spec.key] = value;
    }
  }
  const targets = modelOf(model)?.eventTargets ?? [];
  const events = (scenario.events ?? []).filter((event) => targets.includes(event.target));
  return {
    scenario: { ...scenario, model, assumptions, events },
    kept: Object.keys(assumptions),
    droppedEvents: (scenario.events?.length ?? 0) - events.length,
  };
}
