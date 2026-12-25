import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ipc = vi.hoisted(() => ({
  ipcAvailable: true,
  getSidecarStatus: vi.fn(),
  getSidecarHealth: vi.fn(),
  listProjects: vi.fn(),
  listTemplates: vi.fn(),
  createProjectFromTemplate: vi.fn(),
  buildReport: vi.fn(),
  buildReportPdf: vi.fn(),
  getProjectData: vi.fn(),
  agentState: vi.fn(),
  listRoles: vi.fn(),
  listProfiles: vi.fn(),
  proposeModel: vi.fn(),
  onSimulationProgress: vi.fn(),
  simulateProject: vi.fn(),
  startSimulation: vi.fn(),
  cancelSimulation: vi.fn(),
  onSimulationEvent: vi.fn(),
  startSurface: vi.fn(),
  startGoalSeek: vi.fn(),
  cancelAnalysis: vi.fn(),
  onAnalysisEvent: vi.fn(),
  branchProjectScenario: vi.fn(),
  createProject: vi.fn(),
  saveProjectBrief: vi.fn(),
  saveProjectScenario: vi.fn(),
  agentTurn: vi.fn(),
  listAgentPermissions: vi.fn(),
  setAgentPermission: vi.fn(),
  deleteAgentPermission: vi.fn(),
  pingSidecar: vi.fn(),
  restartSidecar: vi.fn(),
  onSidecarStatus: vi.fn(),
  setAppLanguage: vi.fn(),
  onGatewayApproval: vi.fn(),
  onGatewayProjectChanged: vi.fn(),
  onGatewayConnections: vi.fn(),
  onGatewayJourneys: vi.fn(),
  listGatewayJourneys: vi.fn(),
  getGatewayStatus: vi.fn(),
  listPendingApprovals: vi.fn(),
  onAgentDelta: vi.fn(),
  cancelAgentTurn: vi.fn(),
  uiLog: vi.fn(),
}));

vi.mock("./lib/ipc", () => ipc);

import {
  dataWithRun,
  dataWithScenario,
  project,
  runRecord,
  scenarioRecord,
  simulationResult,
} from "./test/fixtures";
import { App } from "./App";

const session = {
  projectId: project.id,
  state: "hypotheses_set" as const,
  role: "interviewer" as const,
  thread: [],
  createdAt: null,
  updatedAt: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  ipc.getSidecarStatus.mockResolvedValue({ running: true, pid: 4321 });
  ipc.getSidecarHealth.mockResolvedValue({
    status: "ok",
    sidecarVersion: "0.1.0",
    protocolVersion: "1.8.0",
    pid: 4321,
    python: "3.11",
  });
  ipc.listProjects.mockResolvedValue({ projects: [project] });
  ipc.listTemplates.mockResolvedValue({ templates: [], errors: [] });
  ipc.getProjectData.mockResolvedValue(dataWithScenario);
  ipc.agentState.mockResolvedValue({ session });
  ipc.listRoles.mockResolvedValue({ assignments: [] });
  ipc.listProfiles.mockResolvedValue({ profiles: [] });
  ipc.onSimulationProgress.mockResolvedValue(() => undefined);
  ipc.onSidecarStatus.mockResolvedValue(() => undefined);
  ipc.setAppLanguage.mockResolvedValue({ language: "fr" });
  ipc.onGatewayApproval.mockResolvedValue(() => undefined);
  ipc.onGatewayProjectChanged.mockResolvedValue(() => undefined);
  ipc.onGatewayJourneys.mockResolvedValue(() => undefined);
  ipc.listGatewayJourneys.mockResolvedValue({ journeys: [] });
  ipc.onGatewayConnections.mockResolvedValue(() => undefined);
  ipc.getGatewayStatus.mockRejectedValue(new Error("indisponible"));
  ipc.listPendingApprovals.mockResolvedValue({ requests: [] });
  ipc.uiLog.mockResolvedValue(undefined);
  ipc.onSimulationEvent.mockResolvedValue(() => undefined);
  ipc.onAnalysisEvent.mockResolvedValue(() => undefined);
  ipc.startSurface.mockResolvedValue({ jobId: "surface-1", accepted: true });
  ipc.startGoalSeek.mockResolvedValue({ jobId: "goal-1", accepted: true });
  ipc.cancelAnalysis.mockResolvedValue(undefined);
  ipc.branchProjectScenario.mockResolvedValue({ scenario: scenarioRecord });
  ipc.startSimulation.mockResolvedValue({ runId: "live-1", accepted: true });
  ipc.cancelSimulation.mockResolvedValue(undefined);
  ipc.simulateProject.mockImplementation(async () => {
    ipc.getProjectData.mockResolvedValue(dataWithRun);
    return { run: runRecord, scenario: scenarioRecord, result: simulationResult };
  });
});

describe("App — parcours critique", () => {
  it("redit la langue au moteur local tant qu'il ne l'a pas confirmée", async () => {
    ipc.setAppLanguage.mockReset();
    ipc.setAppLanguage.mockRejectedValueOnce(new Error("pas prêt"));
    ipc.setAppLanguage.mockResolvedValue({ language: "fr" });
    render(<App />);
    await waitFor(() => expect(ipc.setAppLanguage).toHaveBeenCalledTimes(2), { timeout: 4000 });
    expect(ipc.setAppLanguage).toHaveBeenLastCalledWith("fr");
  });

  it("affiche le run final lancé par un agent externe sans recharger le projet", async () => {
    const user = userEvent.setup();
    let emit: (change: { projectId: string; change: string; client: string }) => void = () =>
      undefined;
    ipc.onGatewayProjectChanged.mockImplementation(async (handler) => {
      emit = handler;
      return () => undefined;
    });
    render(<App />);
    await screen.findByRole("heading", { name: "Monte Carlo local" });
    await waitFor(() => expect(ipc.onGatewayProjectChanged).toHaveBeenCalled());
    const calls = ipc.getProjectData.mock.calls.length;
    ipc.getProjectData.mockResolvedValue(dataWithRun);

    act(() => emit({ projectId: "autre-projet", change: "run", client: "claude-code" }));
    expect(ipc.getProjectData).toHaveBeenCalledTimes(calls);

    act(() => emit({ projectId: project.id, change: "run", client: "claude-code" }));
    await waitFor(() => expect(ipc.getProjectData).toHaveBeenCalledTimes(calls + 1));
    await user.click(await screen.findByRole("button", { name: "Voir les graphiques" }));
    expect(
      await screen.findByRole("heading", { name: "Scénario de base", level: 1 }),
    ).toBeInTheDocument();
    expect(ipc.simulateProject).not.toHaveBeenCalled();
  });

  it("change de modèle dans une branche et garde le scénario d'origine", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { name: "Monte Carlo local" });
    await user.click(screen.getByRole("button", { name: "Hypothèses" }));
    await user.click(await screen.findByRole("button", { name: "Changer de modèle" }));
    await user.click(screen.getByRole("button", { name: "Choisir Service" }));
    for (const field of screen.getAllByLabelText("Valeur")) {
      if (!(field as HTMLInputElement).value) fireEvent.change(field, { target: { value: "1" } });
    }
    await user.click(screen.getByRole("button", { name: "Enregistrer le scénario" }));
    await waitFor(() => expect(ipc.branchProjectScenario).toHaveBeenCalledTimes(1));
    expect(ipc.branchProjectScenario.mock.calls[0][0]).toMatchObject({
      projectId: project.id,
      scenarioId: scenarioRecord.id,
      label: "Modèle Service",
      scenario: { model: "service" },
    });
    expect(ipc.saveProjectScenario).not.toHaveBeenCalled();
  });

  it("signale l'arrêt du moteur local puis son redémarrage", async () => {
    let emit: (status: { running: boolean; error: string | null }) => void = () => undefined;
    ipc.onSidecarStatus.mockImplementation(async (handler) => {
      emit = handler;
      return () => undefined;
    });
    render(<App />);
    await screen.findByRole("heading", { name: "Monte Carlo local" });
    await waitFor(() => expect(ipc.onSidecarStatus).toHaveBeenCalled());

    act(() => emit({ running: false, error: "le sidecar s'est arrêté" }));
    expect(await screen.findByText("Moteur local arrêté")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Redémarrer le moteur" })).toBeInTheDocument();

    act(() => emit({ running: true, error: null }));
    await waitFor(() => expect(screen.queryByText("Moteur local arrêté")).not.toBeInTheDocument());
  });

  it("ouvre le scénario puis affiche les résultats après simulation", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(
      await screen.findByRole("heading", { name: "Monte Carlo local" }),
    ).toBeInTheDocument();
    expect(ipc.getProjectData).toHaveBeenCalledWith({ projectId: project.id });

    await user.click(screen.getByRole("button", { name: "Lancer la simulation" }));

    expect(
      await screen.findByRole("heading", { name: "Scénario de base", level: 1 }),
    ).toBeInTheDocument();
    expect(ipc.simulateProject).toHaveBeenCalledWith({
      projectId: project.id,
      config: { runs: 10_000, seed: 42, histogramBins: 40, includeMonthlyHistograms: true },
      progress: true,
    });
    expect(screen.getByText("Distribution du profit")).toBeInTheDocument();
  });

  it("importe le projet d'exemple et affiche le parcours de découverte", async () => {
    const user = userEvent.setup();
    ipc.listTemplates.mockResolvedValue({
      templates: [
        {
          id: "retail-depot-brazzaville",
          name: "Dépôt de revente à Brazzaville",
          description: "Exemple sourcé",
          currency: "XAF",
          sector: "retail",
          horizonMonths: 36,
          seed: 42,
          sources: [{ label: "Enquête locale" }],
          branchCount: 1,
        },
      ],
      errors: [],
    });
    const importedProject = {
      ...project,
      id: "project-demo",
      name: "Dépôt de revente à Brazzaville",
      metadata: { templateId: "retail-depot-brazzaville" },
    };
    ipc.createProjectFromTemplate.mockResolvedValue({
      project: importedProject,
      scenario: scenarioRecord,
      branches: [],
      seed: 42,
      version: {
        id: "version-1",
        projectId: importedProject.id,
        scenarioId: scenarioRecord.id,
        label: "Scénario de départ",
        seed: 42,
        engineVersion: "0.4.0",
        createdAt: "2026-11-23T00:00:00.000Z",
      },
      templateId: "retail-depot-brazzaville",
      importedAt: "2026-11-23T00:00:00.000Z",
    });
    ipc.getProjectData.mockResolvedValue(dataWithScenario);

    render(<App />);

    await screen.findByRole("heading", { name: "Monte Carlo local" });
    await user.click(screen.getByRole("button", { name: "Projets" }));

    const importButton = await screen.findByRole("button", {
      name: "Importer l'exemple",
    });
    await user.click(importButton);

    expect(ipc.createProjectFromTemplate).toHaveBeenCalledWith(
      "retail-depot-brazzaville",
    );
    expect(ipc.getProjectData).toHaveBeenCalledWith({ projectId: "project-demo" });
    expect(
      await screen.findByRole("dialog", { name: "Parcours découverte" }),
    ).toBeInTheDocument();
  });

  it("remonte une erreur de simulation sans quitter l'écran de calcul", async () => {    const user = userEvent.setup();
    ipc.simulateProject.mockRejectedValue(new Error("moteur indisponible"));
    render(<App />);

    await screen.findByRole("heading", { name: "Monte Carlo local" });
    await user.click(screen.getByRole("button", { name: "Lancer la simulation" }));

    expect(await screen.findByText("moteur indisponible")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Monte Carlo local" })).toBeInTheDocument();
  });

  it("confirme avant de recharger un cockpit modifié", async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole("heading", { name: "Monte Carlo local" });
    await user.click(screen.getByRole("button", { name: "Lancer la simulation" }));
    await screen.findByRole("heading", { name: "Scénario de base", level: 1 });

    await user.click(screen.getByRole("button", { name: "Cockpit" }));
    const slider = await screen.findByRole("slider", {
      name: "Prix de vente unitaire — mode",
    });
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(await screen.findByText("Modifications non enregistrées")).toBeInTheDocument();

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const before = ipc.getProjectData.mock.calls.length;
    try {
      await user.click(screen.getByRole("button", { name: "Recharger l'application" }));
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(ipc.getProjectData).toHaveBeenCalledTimes(before);
      // Le cockpit reste affiché : le rechargement a bien été annulé.
      expect(screen.getByRole("button", { name: "Cockpit" })).toHaveClass(
        "app-nav__item--active",
      );

      confirm.mockReturnValue(true);
      await user.click(screen.getByRole("button", { name: "Recharger l'application" }));
      await waitFor(() =>
        expect(ipc.getProjectData.mock.calls.length).toBeGreaterThan(before),
      );
    } finally {
      confirm.mockRestore();
    }
  });
});
