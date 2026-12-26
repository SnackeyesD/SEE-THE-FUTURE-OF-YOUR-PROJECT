import type { OpinionRecord } from "@see/protocol";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { runRecord, simulationResult } from "../test/fixtures";
import { ResultsScreen } from "./ResultsScreen";

function renderScreen(overrides: Partial<Parameters<typeof ResultsScreen>[0]> = {}) {
  const props = {
    run: runRecord,
    narration: "",
    narrationBusy: false,
    reportBusy: false,
    error: "",
    onNarrate: vi.fn().mockResolvedValue(undefined),
    onExportReport: vi.fn().mockResolvedValue(undefined),
    onExportPdf: vi.fn().mockResolvedValue(undefined),
    onExportOffice: vi.fn().mockResolvedValue(undefined),
    onBack: vi.fn(),
    ...overrides,
  };
  render(<ResultsScreen {...props} />);
  return props;
}

const opinion: OpinionRecord = {
  id: "o1",
  author: "Claude Code",
  content: {
    actor: "banker",
    summary: "La trésorerie m'inquiète.",
    objections: ["Aucune garantie."],
    questions: [],
    toTest: ["Le délai de paiement"],
  },
  runId: runRecord.id,
  seed: 42,
  engineVersion: "0.7.0",
  createdAt: "2026-12-25T09:00:00+00:00",
};

describe("ResultsScreen", () => {
  it("étiquette un avis comme simulé et permet de le supprimer", async () => {
    const onDeleteOpinion = vi.fn().mockRejectedValue(new Error("base verrouillée"));
    renderScreen({ opinions: [opinion], onDeleteOpinion });

    expect(screen.getByText("Banquier simulé")).toBeInTheDocument();
    expect(screen.getByText(/ni étude de marché/)).toBeInTheDocument();
    expect(screen.getByText("Aucune garantie.")).toBeInTheDocument();
    expect(screen.queryByText("Questions")).not.toBeInTheDocument();
    expect(screen.getByText(/sur les résultats affichés/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Supprimer cet avis" }));
    expect(onDeleteOpinion).toHaveBeenCalledWith("o1");
    expect(await screen.findByText("Action impossible")).toBeInTheDocument();
  });

  it("signale un avis donné sur un autre run, même sans résultat affiché", () => {
    renderScreen({ run: null, opinions: [{ ...opinion, runId: "ancien" }] });
    expect(screen.getByText("Aucun résultat à afficher")).toBeInTheDocument();
    expect(screen.getByText(/sur un autre run \(graine 42\)/)).toBeInTheDocument();
  });

  it("affiche les agrégats calculés par le moteur", () => {
    renderScreen();

    expect(
      screen.getByRole("heading", { name: "Scénario de base", level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText("Distribution du profit")).toBeInTheDocument();
    expect(screen.getByText("Probabilité de perte")).toBeInTheDocument();
    expect(screen.getByText("Seuil de rentabilité")).toBeInTheDocument();
    expect(screen.getByText("Contribution des hypothèses")).toBeInTheDocument();
  });

  it("affiche la contribution d'une hypothèse en pourcentage", () => {
    renderScreen({
      run: {
        ...runRecord,
        result: {
          ...simulationResult,
          sensitivity: [{ hypothesis: "unit_price", correlation: 0.7, contribution: 0.525 }],
        },
      },
    });
    expect(screen.getByRole("cell", { name: /^52,5\s%$/ })).toBeInTheDocument();
  });

  it("valide une narration cohérente avec le résultat", () => {
    renderScreen({ narration: "Le profit moyen atteint 250 000 FCFA." });

    expect(screen.getByText("Cohérence vérifiée")).toBeInTheDocument();
    expect(screen.queryByText("Chiffres non reconnus")).not.toBeInTheDocument();
  });

  it("alerte sur un chiffre absent du résultat", () => {
    renderScreen({ narration: "Le profit moyen sera de 123 456 789 FCFA." });

    expect(screen.getByText("Chiffres non reconnus")).toBeInTheDocument();
    expect(screen.getAllByText(/123 456 789/).length).toBeGreaterThan(0);
  });

  it("demande la narration à l'agent", async () => {
    const user = userEvent.setup();
    const props = renderScreen();

    await user.click(screen.getByRole("button", { name: "Générer la narration" }));
    expect(props.onNarrate).toHaveBeenCalledTimes(1);
  });

  it("demande l'export du dossier", async () => {
    const user = userEvent.setup();
    const props = renderScreen();

    await user.click(screen.getByRole("button", { name: "Exporter le dossier" }));
    expect(props.onExportReport).toHaveBeenCalledTimes(1);
  });

  it("demande l'export PDF", async () => {
    const user = userEvent.setup();
    const props = renderScreen();

    await user.click(screen.getByRole("button", { name: "Exporter en PDF" }));
    expect(props.onExportPdf).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Exporter en Excel" }));
    expect(props.onExportOffice).toHaveBeenCalledWith("xlsx");
    await userEvent.click(screen.getByRole("button", { name: "Exporter en PowerPoint" }));
    expect(props.onExportOffice).toHaveBeenLastCalledWith("pptx");
  });

  it("affiche un état vide sans run", () => {
    renderScreen({ run: null });

    expect(screen.getByText("Aucun résultat à afficher")).toBeInTheDocument();
  });

  it("affiche la capacité d'un modèle service, jamais un zéro inventé", () => {
    const { result } = runRecord;
    if (!result) throw new Error("résultat attendu");
    const metrics = { ...result.metrics, meanOccupancy: 0.61, meanCapacityMonthly: 40 };
    renderScreen({ run: { ...runRecord, result: { ...result, model: "service", metrics } } });

    expect(screen.getByText("50 prestations/mois")).toBeInTheDocument();
    expect(screen.getByText("Au-dessus de la capacité (40)")).toBeInTheDocument();
    expect(screen.getByText("Taux d'occupation moyen")).toBeInTheDocument();
    expect(screen.getByText("Non disponible")).toBeInTheDocument();
  });

  it("affiche les abonnés, et « non disponible » pour une durée sans départ", () => {
    const { result } = runRecord;
    if (!result) throw new Error("résultat attendu");
    const values = result.monthly.values.map((entry) => ({
      ...entry, clientsP10: 80, clientsP50: 100, clientsP90: 130,
    }));
    renderScreen({
      run: {
        ...runRecord,
        result: {
          ...result,
          model: "subscription",
          monthly: { ...result.monthly, values },
          breakEven: { ...result.breakEven, clientLifetimeMonths: null, acquisitionPaybackMonths: 2 },
        },
      },
    });

    expect(screen.getByText("50 clients actifs")).toBeInTheDocument();
    expect(screen.getByText("P10–P90 : 80 – 130")).toBeInTheDocument();
    expect(screen.getByText("Aucun départ dans ce scénario")).toBeInTheDocument();
    expect(screen.getByText("2 mois")).toBeInTheDocument();
    expect(screen.getByText("Clients actifs par mois")).toBeInTheDocument();
    expect(screen.queryByText("Taux d'occupation moyen")).not.toBeInTheDocument();
    expect(screen.queryByText("Nouveaux clients refusés")).not.toBeInTheDocument();
  });

  it("signale un projet rentable mais à court d'argent, avec ses dettes", () => {
    const { result } = runRecord;
    if (!result) throw new Error("résultat attendu");
    const metrics = {
      ...result.metrics, p50: 5_000, cashNegativeProbability: 0.42,
      meanUnitsLost: 120, meanLoanBalanceEnd: 0, meanReceivablesEnd: null,
    };
    renderScreen({ run: { ...runRecord, result: { ...result, model: "production", metrics } } });
    expect(screen.getByText("Rentable, mais à court d'argent")).toBeInTheDocument();
    expect(screen.getByText("Unités perdues ou invendues")).toBeInTheDocument();
    expect(screen.getByText("Emprunt restant dû")).toBeInTheDocument();
    expect(screen.queryByText("Ventes pas encore encaissées")).not.toBeInTheDocument();
  });

  it("n'affiche pas de capacité pour un dépôt", () => {
    renderScreen();
    expect(screen.queryByText("Taux d'occupation moyen")).not.toBeInTheDocument();
  });
});
