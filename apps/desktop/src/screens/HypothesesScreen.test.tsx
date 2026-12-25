import type { Hypothesis, ScenarioRecord } from "@see/protocol";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ipc = vi.hoisted(() => ({
  ipcAvailable: true,
  benchmarkLookup: vi.fn(),
  listProfiles: vi.fn(),
  listRoles: vi.fn(),
  proposeModel: vi.fn(),
}));
vi.mock("../lib/ipc", () => ipc);

import { MODELS, modelInputs } from "../lib/models";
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

const choose = (title: string) =>
  userEvent.click(screen.getByRole("button", { name: `Choisir ${title}` }));

beforeEach(() => {
  ipc.benchmarkLookup.mockReset().mockResolvedValue({ found: false, record: null });
  ipc.listProfiles.mockReset().mockResolvedValue({ profiles: [] });
  ipc.listRoles.mockReset().mockResolvedValue({ assignments: [] });
  ipc.proposeModel.mockReset();
});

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
    await choose("Dépôt de revente");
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
    await choose("Dépôt de revente");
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

  it("complète un emprunt avec son taux et sa durée, et refuse un délai sans part", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    render(view(record("a", ESTIMATE), onSave));
    await userEvent.click(screen.getByRole("button", { name: "Afficher les options" }));
    const values = screen.getAllByLabelText("Valeur");
    const keys = modelInputs("retail_depot").map((input) => input.key);
    const type = async (key: string, value: string) => {
      await userEvent.clear(values[keys.indexOf(key)]);
      await userEvent.type(values[keys.indexOf(key)], value);
    };
    await type("loan_amount", "5000");
    await userEvent.click(save());
    const saved = onSave.mock.calls[0][1].assumptions;
    expect([saved.loan_amount.value, saved.loan_annual_rate.value, saved.loan_months.value])
      .toEqual([5_000, 0, 36]);
    expect(saved).not.toHaveProperty("late_payment_share");

    await type("late_payment_delay_months", "2");
    await userEvent.click(save());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/renseignez aussi « Part des ventes payées en retard »/)).toBeTruthy();
  });

  it("dit quand aucun référentiel ne couvre le lieu du projet", async () => {
    const { rerender } = render(
      <HypothesesScreen
        project={project}
        brief={{ content: { geography: "Lyon" } } as never}
        scenario={record("l", ESTIMATE)}
        busy={false}
        error=""
        onSave={vi.fn()}
        onNext={vi.fn()}
        onBack={vi.fn()}
      />,
    );
    expect(await screen.findByText(/Aucun référentiel ne couvre « Lyon »/)).toBeTruthy();
    expect(ipc.benchmarkLookup).toHaveBeenCalledWith(expect.objectContaining({ place: "Lyon" }));
    rerender(view(record("l", ESTIMATE)));
    expect(screen.queryByText(/Aucun référentiel ne couvre/)).toBeNull();
  });

  it("garde visible un emprunt déjà enregistré", () => {
    const lent = record("e", ESTIMATE);
    lent.scenario.assumptions = { ...lent.scenario.assumptions, loan_amount: { value: 5_000 } };
    render(view(lent));
    expect(screen.getByText("Montant emprunté")).toBeTruthy();
    expect(screen.queryByText("Part des ventes payées en retard")).toBeNull();
  });

  it("affiche les hypothèses du modèle service", () => {
    const service = record("s", ESTIMATE);
    service.scenario.model = "service";
    render(view(service));
    expect(screen.getByText("Taux d'occupation maximal réaliste")).toBeTruthy();
    expect(screen.queryByText("Stock initial")).toBeNull();
  });

  it("montre les modèles et leur limite avant toute saisie d'un premier scénario", async () => {
    render(view(null));
    expect(screen.queryByRole("button", { name: "Enregistrer le scénario" })).toBeNull();
    expect(screen.getAllByText(/^Limite :/)).toHaveLength(MODELS.length);
    await choose("Service");
    expect(screen.getByText("Taux d'occupation maximal réaliste")).toBeTruthy();
  });

  it("alerte sur un taux de départ qui ressemble à un taux annuel", async () => {
    render(view(null));
    await choose("Abonnement");
    const row = screen.getByText("Part des clients qui partent chaque mois").closest(".assumption-row");
    const field = within(row as HTMLElement).getByLabelText("Valeur");
    await userEvent.type(field, "0,05");
    expect(screen.queryByText("Valeur élevée")).toBeNull();
    await userEvent.clear(field);
    await userEvent.type(field, "0,4");
    expect(screen.getByText("Valeur élevée")).toBeTruthy();
  });

  it("choisit sans IA avec trois questions, et sait dire qu'aucun modèle ne convient", async () => {
    render(view(null));
    expect(screen.queryByRole("button", { name: "Demander à l'IA" })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("Que vendez-vous ?"), "service");
    await userEvent.selectOptions(screen.getByLabelText(/limite vos ventes/), "capacity");
    expect(screen.queryByText("Proposé")).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText(/clients paient/), "purchase");
    expect(screen.getAllByText("Proposé")).toHaveLength(1);
    await userEvent.selectOptions(screen.getByLabelText(/clients paient/), "subscription");
    expect(screen.getAllByText("Proposé")).toHaveLength(1);
    await userEvent.selectOptions(screen.getByLabelText(/limite vos ventes/), "stock");
    expect(screen.queryByText("Proposé")).toBeNull();
    expect(screen.getByText("Aucun modèle ne correspond à vos réponses")).toBeTruthy();
  });

  it("montre la proposition de l'IA sans rien choisir à la place de l'utilisateur", async () => {
    const profile = { id: "x", projectId: project.id, provider: "ollama" };
    ipc.listProfiles.mockResolvedValue({ profiles: [profile] });
    ipc.listRoles.mockResolvedValue({
      assignments: [{ role: "modeler", providerProfileId: "x", model: "m" }],
    });
    ipc.proposeModel.mockResolvedValueOnce({
      status: "proposed", model: "service", reason: "Vous vendez des coupes.",
      alternative: "retail_depot", unavailableReason: null,
    });
    render(view(null));
    await userEvent.click(await screen.findByRole("button", { name: "Demander à l'IA" }));
    expect(await screen.findByText("Vous vendez des coupes.")).toBeTruthy();
    expect(screen.getByText("Autre choix possible : Dépôt de revente.")).toBeTruthy();
    expect(screen.getAllByText("Proposé")).toHaveLength(1);
    expect(ipc.proposeModel).toHaveBeenCalledWith({ projectId: project.id, profile, model: "m" });

    ipc.proposeModel.mockResolvedValueOnce({
      status: "unavailable", model: null, reason: null, alternative: null,
      unavailableReason: "invalid_output",
    });
    await userEvent.click(screen.getByRole("button", { name: "Demander à l'IA" }));
    expect(await screen.findByText(/trois questions pour choisir/)).toBeTruthy();
    expect(screen.queryByText("Proposé")).toBeNull();
  });

  it("change de modèle dans une branche, sans rien inventer", async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    const source = record("a", ESTIMATE);
    source.scenario.assumptions!.initial_cash = { value: 10_000, source: "banque", confidence: 0.9 };
    source.scenario.events = [
      { id: "stock", target: "loss_rate" },
      { id: "cost", target: "unit_cost" },
    ] as never;
    const original = structuredClone(source);
    render(view(source, onSave));
    await userEvent.click(screen.getByRole("button", { name: "Changer de modèle" }));
    expect(screen.getByRole("button", { name: "Choisir Dépôt de revente" })).toBeDisabled();
    await choose("Service");

    expect(screen.getByText(/Hypothèses reprises : Trésorerie initiale\./)).toBeTruthy();
    expect(screen.getByText(/non repris : 1/)).toBeTruthy();
    const keys = modelInputs("service").filter((input) => input.required).map((input) => input.key);
    const fields = screen.getAllByLabelText("Valeur");
    expect(fields[keys.indexOf("initial_cash")]).toHaveValue("10000");
    for (const [index, key] of keys.entries()) {
      if (key === "initial_cash") continue;
      expect(fields[index]).toHaveValue("");
    }
    await userEvent.click(save());
    expect(onSave).not.toHaveBeenCalled();
    for (const [index, key] of keys.entries()) {
      if (key !== "initial_cash") await userEvent.type(fields[index], key === "max_occupancy" ? "0.8" : "20");
    }
    await userEvent.click(save());
    const [, content, branchFrom] = onSave.mock.calls[0];
    expect(branchFrom).toBe("a");
    expect(content.model).toBe("service");
    expect(content.assumptions.initial_cash).toEqual({ value: 10_000, source: "banque", confidence: 0.9 });
    expect(content.events).toEqual([{ id: "cost", target: "unit_cost" }]);
    expect(source).toEqual(original);
  });

  it("revient au modèle enregistré si l'utilisateur renonce", async () => {
    render(view(record("a", ESTIMATE)));
    await userEvent.click(screen.getByRole("button", { name: "Changer de modèle" }));
    await choose("Service");
    await userEvent.click(screen.getByRole("button", { name: "Garder le modèle actuel" }));
    expect(screen.queryByText("Taux d'occupation maximal réaliste")).toBeNull();
    expect(price()).toHaveValue("600");
  });
});
