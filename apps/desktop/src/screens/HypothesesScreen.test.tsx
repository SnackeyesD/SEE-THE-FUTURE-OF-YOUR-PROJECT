import type { Hypothesis, ScenarioRecord } from "@see/protocol";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { modelInputs } from "../lib/models";
import { project } from "../test/fixtures";
import { HypothesesScreen } from "./HypothesesScreen";

const ESTIMATE: Hypothesis = {
  value: 600,
  source: "estimation de l'agent",
  confidence: 0.3,
  distribution: { kind: "lognormal", mean: Math.log(600), sigma: 0.1 },
};

const REQUIRED: Record<string, Hypothesis> = {
  initial_cash: { value: 10_000 },
  unit_cost: { value: 300 },
  fixed_costs_monthly: { value: 2_000 },
  demand_mean_monthly: { value: 40 },
};

function record(id: string, price: Hypothesis): ScenarioRecord {
  return {
    id,
    projectId: project.id,
    name: `Scénario ${id}`,
    model: "retail_depot",
    scenario: { name: `Scénario ${id}`, model: "retail_depot", currency: "USD", assumptions: { ...REQUIRED, unit_price: price } },
    createdAt: "2026-12-24T10:00:00Z",
    updatedAt: "2026-12-24T10:00:00Z",
    archivedAt: null,
  } as unknown as ScenarioRecord;
}

function view(scenario: ScenarioRecord | null, onSave = vi.fn().mockResolvedValue(true)) {
  return (
    <HypothesesScreen
      project={project}
      brief={null}
      scenario={scenario}
      busy={false}
      error=""
      onSave={onSave}
      onNext={vi.fn()}
      onBack={vi.fn()}
    />
  );
}

const price = () => screen.getAllByLabelText("Valeur")[1];
const save = () => screen.getByRole("button", { name: "Enregistrer le scénario" });

describe("HypothesesScreen", () => {
  it("garde la source et la loi d'une hypothèse inchangée", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(view(record("a", ESTIMATE), onSave));
    await userEvent.click(save());
    expect(onSave.mock.calls[0][1].assumptions.unit_price).toEqual(ESTIMATE);
  });

  it("enregistre une log-normale avec le logarithme attendu par le moteur", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(view(record("a", ESTIMATE), onSave));
    await userEvent.clear(price());
    await userEvent.type(price(), "700");
    await userEvent.click(save());
    const saved = onSave.mock.calls[0][1].assumptions.unit_price;
    expect(saved.distribution).toEqual({ kind: "lognormal", mean: Math.log(700), sigma: 0.1 });
    expect(saved.source).toBe("utilisateur");
  });

  it("répare une log-normale enregistrée par une ancienne version", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    const broken: Hypothesis = {
      value: 600,
      distribution: { kind: "lognormal", mean: 600, sigma: 60 },
    };
    render(view(record("a", broken), onSave));
    await userEvent.click(save());
    expect(onSave.mock.calls[0][1].assumptions.unit_price.distribution).toEqual({
      kind: "lognormal",
      mean: Math.log(600),
      sigma: 0.1,
    });
  });

  it("ne remplace pas la saisie en cours par le scénario d'un agent", async () => {
    const { rerender } = render(view(null));
    await userEvent.clear(price());
    await userEvent.type(price(), "800");
    rerender(view(record("b", ESTIMATE)));
    expect(price()).toHaveValue("800");
    await userEvent.click(screen.getByRole("button", { name: "Charger le nouveau scénario" }));
    expect(price()).toHaveValue("600");
  });

  it("charge le scénario d'un agent quand rien n'est saisi", () => {
    const { rerender } = render(view(null));
    rerender(view(record("b", ESTIMATE)));
    expect(price()).toHaveValue("600");
    expect(screen.queryByText(/Votre saisie est conservée/)).not.toBeInTheDocument();
  });

  it("n'invente aucun montant : une hypothèse requise vide bloque l'enregistrement", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(view(null, onSave));
    expect(price()).toHaveValue("");
    await userEvent.click(save());
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/valeur numérique requise/)).toBeInTheDocument();
  });

  it("affiche les unités dans la devise du scénario", () => {
    const { container } = render(view(record("a", ESTIMATE)));
    expect(screen.getAllByText(/^USD\/unité/).length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/FCFA|XOF/);
  });

  it("n'enregistre une option commune que si elle est saisie", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(view(record("a", ESTIMATE), onSave));
    await userEvent.click(save());
    expect(onSave.mock.calls[0][1].assumptions).not.toHaveProperty("investment");

    await userEvent.click(screen.getByRole("button", { name: "Afficher les options" }));
    const values = screen.getAllByLabelText("Valeur");
    const keys = modelInputs("retail_depot").map((input) => input.key);
    const field = (key: string) => values[keys.indexOf(key)];
    await userEvent.clear(field("investment"));
    await userEvent.type(field("investment"), "9000");
    await userEvent.click(save());
    expect(onSave.mock.calls[1][1].assumptions.investment.value).toBe(9_000);

    await userEvent.clear(field("ramp_months"));
    await userEvent.type(field("ramp_months"), "4");
    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/pour utiliser le démarrage progressif/)).toBeTruthy();
  });

  it("affiche les hypothèses du modèle service", () => {
    const service = record("s", ESTIMATE);
    service.scenario.model = "service";
    render(view(service));
    expect(screen.getByText("Taux d'occupation maximal réaliste")).toBeTruthy();
    expect(screen.queryByText("Stock initial")).toBeNull();
  });
});
