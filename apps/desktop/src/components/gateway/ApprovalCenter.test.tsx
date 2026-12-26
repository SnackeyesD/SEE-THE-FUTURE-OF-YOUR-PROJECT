import type { GatewayApprovalRequestParams, Scenario } from "@see/protocol";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { GatewayApprovalEvent } from "../../lib/ipc";
import { ApprovalCenter } from "./ApprovalCenter";

const ipc = vi.hoisted(() => ({
  ipcAvailable: true,
  onGatewayApproval: vi.fn(),
  listPendingApprovals: vi.fn(),
  respondToApproval: vi.fn(),
  requestAttention: vi.fn(),
  buildReport: vi.fn(),
  buildReportOffice: vi.fn(),
  buildReportPdf: vi.fn(),
}));
vi.mock("../../lib/ipc", () => ipc);

const download = vi.hoisted(() => ({
  downloadText: vi.fn(),
  downloadBase64: vi.fn(),
  OFFICE_MIME: { xlsx: "mime/xlsx", pptx: "mime/pptx" },
}));
vi.mock("../../lib/download", () => download);

let emit: (event: GatewayApprovalEvent) => void = () => undefined;

const before: Scenario = {
  name: "Base",
  assumptions: { unit_price: { value: 20 } },
} as Scenario;
const after: Scenario = {
  name: "Base",
  assumptions: { unit_price: { value: 22 } },
} as Scenario;

function scenarioRequest(
  extra: Partial<GatewayApprovalRequestParams> = {},
): GatewayApprovalRequestParams {
  return {
    approvalId: "a1",
    client: "Claude Code",
    tool: "propose_hypotheses",
    kind: "scenario",
    title: "Nouvelle branche proposée depuis « Base »",
    expiresInMs: 120_000,
    projectId: "p1",
    projectName: "Boutique",
    sourceBranch: "Base",
    before,
    after,
    ...extra,
  };
}

beforeEach(() => {
  for (const mock of Object.values(ipc)) if (typeof mock === "function") mock.mockReset();
  download.downloadText.mockReset();
  download.downloadBase64.mockReset();
  ipc.onGatewayApproval.mockImplementation((handler: (event: GatewayApprovalEvent) => void) => {
    emit = handler;
    return Promise.resolve(() => undefined);
  });
  ipc.listPendingApprovals.mockResolvedValue({ requests: [] });
  ipc.respondToApproval.mockResolvedValue({ recorded: true });
  ipc.requestAttention.mockResolvedValue(undefined);
});

async function showRequest(request: GatewayApprovalRequestParams) {
  await waitFor(() => expect(ipc.onGatewayApproval).toHaveBeenCalled());
  act(() => emit({ method: "gateway.approval.request", params: request }));
  return screen.findByRole("article", { name: request.title });
}

describe("ApprovalCenter", () => {
  it("affiche le diff calculé par l'application et accepte avec « toujours autoriser »", async () => {
    const onApplied = vi.fn();
    render(<ApprovalCenter onApplied={onApplied} />);
    const card = await showRequest(scenarioRequest());

    expect(card.textContent).toContain("Proposée par Claude Code");
    expect(card.textContent).toContain("votre branche active ne change pas");
    expect(card.textContent).toMatch(/20/);
    expect(card.textContent).toMatch(/22/);
    expect(ipc.requestAttention).toHaveBeenCalled();

    await userEvent.click(screen.getByLabelText("Toujours autoriser cet outil pour Claude Code"));
    await userEvent.click(screen.getByRole("button", { name: "Accepter" }));

    await waitFor(() =>
      expect(ipc.respondToApproval).toHaveBeenCalledWith({
        approvalId: "a1",
        decision: "accept",
        remember: true,
      }),
    );
    expect(onApplied).toHaveBeenCalledWith("p1");
    await waitFor(() => expect(screen.queryByRole("article")).not.toBeInTheDocument());
  });

  it("refuse sans rien mémoriser", async () => {
    const onApplied = vi.fn();
    render(<ApprovalCenter onApplied={onApplied} />);
    await showRequest(scenarioRequest());
    await userEvent.click(screen.getByLabelText("Toujours autoriser cet outil pour Claude Code"));
    await userEvent.click(screen.getByRole("button", { name: "Refuser" }));

    await waitFor(() =>
      expect(ipc.respondToApproval).toHaveBeenCalledWith({
        approvalId: "a1",
        decision: "refuse",
        remember: false,
      }),
    );
    expect(onApplied).not.toHaveBeenCalled();
  });

  it("retire la fenêtre quand la demande expire ou est annulée par l'agent", async () => {
    render(<ApprovalCenter />);
    await showRequest(scenarioRequest());
    act(() =>
      emit({ method: "gateway.approval.closed", params: { approvalId: "a1", reason: "timeout" } }),
    );
    await waitFor(() => expect(screen.queryByRole("article")).not.toBeInTheDocument());
    expect(ipc.respondToApproval).not.toHaveBeenCalled();
  });

  it("reprend les demandes en attente au montage", async () => {
    ipc.listPendingApprovals.mockResolvedValue({ requests: [scenarioRequest()] });
    render(<ApprovalCenter />);
    expect(
      await screen.findByRole("article", { name: "Nouvelle branche proposée depuis « Base »" }),
    ).toBeInTheDocument();
  });

  it("exporte le dossier dans l'application avant de répondre à l'agent", async () => {
    ipc.buildReportPdf.mockResolvedValue({
      filename: "dossier.pdf",
      contentBase64: "JVBERi0=",
      byteLength: 5,
    });
    download.downloadBase64.mockReturnValue(true);
    render(<ApprovalCenter />);
    await showRequest(
      scenarioRequest({
        tool: "export_report",
        kind: "export",
        title: "Exporter le dossier PDF de « Boutique »",
        before: undefined,
        after: undefined,
        format: "pdf",
        runId: "r1",
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Accepter" }));

    await waitFor(() =>
      expect(ipc.respondToApproval).toHaveBeenCalledWith({
        approvalId: "a1",
        decision: "accept",
        remember: false,
      }),
    );
    expect(ipc.buildReportPdf).toHaveBeenCalledWith({ projectId: "p1", runId: "r1" });
    expect(download.downloadBase64).toHaveBeenCalledWith(
      "dossier.pdf",
      "JVBERi0=",
      "application/pdf",
    );
  });

  it.each(["xlsx", "pptx"] as const)("exporte le fichier Office demandé par l'agent (%s)", async (format) => {
    ipc.buildReportOffice.mockResolvedValue({ filename: `d.${format}`, contentBase64: "UEs=" });
    download.downloadBase64.mockReturnValue(true);
    render(<ApprovalCenter />);
    await showRequest(
      scenarioRequest({
        tool: "export_report", kind: "export", before: undefined, after: undefined,
        format, runId: "r1",
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Accepter" }));
    await waitFor(() =>
      expect(download.downloadBase64).toHaveBeenCalledWith(`d.${format}`, "UEs=", `mime/${format}`),
    );
    expect(ipc.buildReportOffice).toHaveBeenCalledWith({
      projectId: "p1", runId: "r1", format,
    });
  });

  it("signale un export impossible à l'agent comme un échec", async () => {
    ipc.buildReport.mockResolvedValue({ filename: "dossier.md", content: "# Dossier" });
    download.downloadText.mockReturnValue(false);
    render(<ApprovalCenter />);
    await showRequest(
      scenarioRequest({
        tool: "export_report",
        kind: "export",
        title: "Exporter le dossier Markdown de « Boutique »",
        before: undefined,
        after: undefined,
        format: "markdown",
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Accepter" }));

    await waitFor(() =>
      expect(ipc.respondToApproval).toHaveBeenCalledWith({
        approvalId: "a1",
        decision: "failed",
        remember: false,
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("téléchargement");
  });

  it("montre le brief proposé et prévient qu'il repasse en brouillon", async () => {
    render(<ApprovalCenter />);
    await waitFor(() => expect(ipc.onGatewayApproval).toHaveBeenCalled());
    act(() =>
      emit({
        method: "gateway.approval.request",
        params: scenarioRequest({
          kind: "brief",
          tool: "propose_brief",
          title: "Brief proposé pour « Boutique »",
          before: undefined,
          after: undefined,
          briefBefore: { problem: "Ruptures", customer: "Ménages", notes: "Ancien" },
          briefAfter: { problem: "Ruptures", customer: "Restaurants" },
          briefWasValidated: true,
        }),
      }),
    );
    expect(await screen.findByText("Restaurants")).toBeInTheDocument();
    expect(screen.getByText("Avant : Ménages")).toBeInTheDocument();
    expect(screen.getByText("Champ vidé")).toBeInTheDocument();
    expect(screen.queryByText("Problème")).not.toBeInTheDocument();
    expect(screen.getByText("Votre brief validé repassera en brouillon.")).toBeInTheDocument();
  });

  it("montre toutes les premières hypothèses et signale les estimations", async () => {
    render(<ApprovalCenter />);
    await showRequest(
      scenarioRequest({
        title: "Premières hypothèses pour « Dépôt »",
        before: undefined,
        after: {
          name: "Dépôt — base",
          currency: "XOF",
          horizonMonths: 24,
          assumptions: {
            unit_price: {
              value: 600,
              source: "estimation de l'agent",
              distribution: { kind: "triangular", low: 500, mode: 600, high: 700 },
            },
            initial_cash: { value: 500, source: "l'utilisateur" },
          },
        },
      }),
    );
    expect(screen.getByText("600 XOF/unité")).toBeInTheDocument();
    expect(screen.getByText("Entre 500 et 700, le plus probable 600")).toBeInTheDocument();
    expect(screen.getByText("Estimation de l'agent")).toBeInTheDocument();
    expect(screen.getByText("Donnée comme certaine")).toBeInTheDocument();
    expect(screen.getByText("Source citée par l'agent : l'utilisateur")).toBeInTheDocument();
    expect(screen.getByText(/1 hypothèse sur 2 est une estimation/)).toBeInTheDocument();
    expect(screen.getByText(/Valeurs par défaut du moteur : .*Taux de perte/)).toBeInTheDocument();
  });

  it("donne un accord de parcours seulement s'il est proposé et choisi", async () => {
    render(<ApprovalCenter />);
    await showRequest(scenarioRequest({ journeyAvailable: true }));
    const journey = screen.getByLabelText("Autoriser ce parcours pendant 1 h");
    const always = screen.getByLabelText(/Toujours autoriser cet outil/);
    await userEvent.click(always);
    await userEvent.click(journey);
    expect(always).not.toBeChecked();
    expect(screen.getByText(/20 autres propositions sur ce projet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Accepter" }));
    await waitFor(() =>
      expect(ipc.respondToApproval).toHaveBeenCalledWith({
        approvalId: "a1",
        decision: "accept",
        remember: false,
        journey: true,
      }),
    );
  });

  it("ne propose pas de parcours pour une création de projet", async () => {
    render(<ApprovalCenter />);
    await showRequest(scenarioRequest({ kind: "project", before: undefined, after: undefined }));
    expect(screen.queryByLabelText(/Autoriser ce parcours/)).not.toBeInTheDocument();
  });

  it("montre le modèle et sa raison, et renvoie un autre choix sans accepter", async () => {
    render(<ApprovalCenter />);
    await showRequest(
      scenarioRequest({
        before: undefined,
        modelChoice: {
          model: "retail_depot",
          reason: "Le projet achète puis revend",
          alternative: "service",
        },
      }),
    );
    expect(screen.getByText("Modèle proposé : Dépôt de revente.")).toBeInTheDocument();
    expect(
      screen.getByText("Raison donnée par Claude Code : Le projet achète puis revend"),
    ).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Modèle de calcul"), "service");
    expect(screen.queryByRole("button", { name: "Accepter" })).not.toBeInTheDocument();
    expect(screen.queryByText(/ce sera le premier scénario/)).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Demander ce modèle" }));
    await waitFor(() =>
      expect(ipc.respondToApproval).toHaveBeenCalledWith({
        approvalId: "a1",
        decision: "refuse",
        remember: false,
        model: "service",
      }),
    );
  });

  it("montre le texte complet d'un avis simulé avant de l'enregistrer", async () => {
    ipc.respondToApproval.mockResolvedValue({ recorded: true });
    render(<ApprovalCenter />);
    await waitFor(() => expect(ipc.onGatewayApproval).toHaveBeenCalled());
    act(() =>
      emit({
        method: "gateway.approval.request",
        params: scenarioRequest({
          kind: "opinions",
          tool: "propose_opinions",
          before: undefined,
          after: undefined,
          opinions: [
            {
              actor: "client",
              summary: "Je ne changerais pas de fournisseur.",
              objections: ["Le prix."],
              questions: ["Livrez-vous le soir ?"],
              toTest: [],
            },
          ],
        }),
      }),
    );
    expect(screen.getByText("Client simulé")).toBeInTheDocument();
    expect(screen.getByText("Livrez-vous le soir ?")).toBeInTheDocument();
    expect(screen.getByText(/aucune hypothèse ne change/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Accepter" }));
    expect(ipc.respondToApproval).toHaveBeenCalledWith(
      expect.objectContaining({ approvalId: "a1", decision: "accept" }),
    );
  });
});
