import type { GatewayToolEntry } from "@see/protocol";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { activityLabel, AgentActivityBadge } from "./AgentActivityBadge";
import { CliSection } from "./CliSection";
import { GatewayJournal } from "./GatewayJournal";
import { McpbSection } from "./McpbSection";
import { PermissionTable } from "./PermissionTable";

const ipc = vi.hoisted(() => ({
  ipcAvailable: true,
  listGatewayTools: vi.fn(),
  setGatewayPermission: vi.fn(),
  resetGatewayPermissions: vi.fn(),
  listGatewayJournal: vi.fn(),
  clearGatewayJournal: vi.fn(),
  getGatewayStatus: vi.fn(),
  onGatewayConnections: vi.fn(),
  getCliStatus: vi.fn(),
  installCli: vi.fn(),
  uninstallCli: vi.fn(),
  prepareMcpb: vi.fn(),
  openMcpb: vi.fn(),
}));
vi.mock("../../lib/ipc", () => ipc);

const read: GatewayToolEntry = {
  name: "list_projects",
  title: "Lister les projets",
  readOnly: true,
  approval: false,
  defaultPermission: "allow",
  rule: null,
};
const proposal: GatewayToolEntry = {
  name: "propose_events",
  title: "Proposer des événements",
  readOnly: false,
  approval: true,
  defaultPermission: "ask",
  rule: null,
};

beforeEach(() => {
  for (const mock of Object.values(ipc)) if (typeof mock === "function") mock.mockReset();
});

describe("PermissionTable", () => {
  it("ne propose « Demander » qu'aux outils validables et applique la règle à tous", async () => {
    ipc.listGatewayTools
      .mockResolvedValueOnce({ tools: [read, proposal] })
      .mockResolvedValueOnce({ tools: [{ ...read, rule: "deny" }, proposal] });
    ipc.setGatewayPermission.mockResolvedValue({});
    render(<PermissionTable disabled={false} onError={vi.fn()} />);

    const readSelect = await screen.findByLabelText("Décision pour Lister les projets");
    const proposalSelect = screen.getByLabelText("Décision pour Proposer des événements");
    expect(within(readSelect).queryByRole("option", { name: /Demander/ })).toBeNull();
    expect(within(proposalSelect).getByRole("option", { name: "Demander (défaut)" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rétablir les valeurs par défaut" })).toBeDisabled();

    await userEvent.selectOptions(readSelect, "deny");
    await waitFor(() =>
      expect(ipc.setGatewayPermission).toHaveBeenCalledWith({
        client: "*",
        tool: "list_projects",
        decision: "deny",
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Rétablir les valeurs par défaut" })).toBeEnabled(),
    );
  });

  it("rétablit les valeurs par défaut", async () => {
    ipc.listGatewayTools
      .mockResolvedValueOnce({ tools: [{ ...read, rule: "deny" }] })
      .mockResolvedValueOnce({ tools: [read] });
    ipc.resetGatewayPermissions.mockResolvedValue({ reset: 1 });
    render(<PermissionTable disabled={false} onError={vi.fn()} />);

    await userEvent.click(
      await screen.findByRole("button", { name: "Rétablir les valeurs par défaut" }),
    );
    await waitFor(() => expect(ipc.resetGatewayPermissions).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByLabelText("Décision pour Lister les projets")).toHaveValue("allow"),
    );
  });
});

describe("GatewayJournal", () => {
  const entry = {
    at: "2026-12-18T10:15:00+00:00",
    client: "codex",
    tool: "propose_events",
    decision: "ask",
    outcome: "refusé",
    durationMs: 4200,
  };

  it("affiche les appels sans contenu, filtre par agent et se vide après confirmation", async () => {
    ipc.listGatewayJournal.mockResolvedValue({ entries: [entry], clients: ["claude", "codex"] });
    ipc.clearGatewayJournal.mockResolvedValue({ cleared: 1 });
    render(<GatewayJournal disabled={false} onError={vi.fn()} />);

    const row = (await screen.findByText("Proposer des événements")).closest("tr");
    expect(row?.textContent).toContain("codex");
    expect(row?.textContent).toContain("validation");
    expect(row?.textContent).toContain("refusé");
    expect(ipc.listGatewayJournal).toHaveBeenLastCalledWith({ limit: 100 });

    await userEvent.selectOptions(screen.getByLabelText("Filtrer par agent"), "codex");
    await waitFor(() =>
      expect(ipc.listGatewayJournal).toHaveBeenLastCalledWith({ limit: 100, client: "codex" }),
    );

    await userEvent.click(screen.getByRole("button", { name: "Vider le journal" }));
    expect(ipc.clearGatewayJournal).not.toHaveBeenCalled();
    ipc.listGatewayJournal.mockResolvedValue({ entries: [], clients: [] });
    await userEvent.click(screen.getByRole("button", { name: "Confirmer : vider le journal" }));
    await waitFor(() => expect(ipc.clearGatewayJournal).toHaveBeenCalled());
    expect(await screen.findByText("Aucun appel enregistré.")).toBeInTheDocument();
  });
});

describe("AgentActivityBadge", () => {
  it("apparaît quand un agent se connecte et disparaît à sa déconnexion", async () => {
    let emit: (clients: string[]) => void = () => undefined;
    ipc.onGatewayConnections.mockImplementation((handler: (clients: string[]) => void) => {
      emit = handler;
      return Promise.resolve(() => undefined);
    });
    ipc.getGatewayStatus.mockResolvedValue({ clients: [] });
    render(<AgentActivityBadge />);
    await waitFor(() => expect(ipc.onGatewayConnections).toHaveBeenCalled());
    expect(screen.queryByRole("status")).toBeNull();

    act(() => emit(["Claude Code"]));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Un agent consulte vos projets (Claude Code)",
    );
    act(() => emit([]));
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });

  it("résume plusieurs agents", () => {
    expect(activityLabel(["Claude Code", "codex"])).toBe(
      "2 agents consultent vos projets (Claude Code, codex)",
    );
  });
});

describe("CliSection", () => {
  const status = {
    path: "/home/u/.local/bin/see",
    directory: "/home/u/.local/bin",
    installed: false,
    occupied: false,
    onPath: false,
    skill: "---\nname: see-the-future\n---\nsee compare",
  };

  it("installe la commande, signale le PATH et montre le Skill", async () => {
    ipc.getCliStatus.mockResolvedValue(status);
    ipc.installCli.mockResolvedValue({ ...status, installed: true, skill: undefined });
    render(<CliSection disabled={false} onError={vi.fn()} />);

    expect(await screen.findByLabelText("Skill see-the-future")).toHaveTextContent("see compare");
    await userEvent.click(screen.getByRole("button", { name: "Installer la commande see" }));
    await waitFor(() => expect(ipc.installCli).toHaveBeenCalled());
    expect(await screen.findByText(/ajoutez \/home\/u\/\.local\/bin à votre PATH/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retirer la commande see" })).toBeEnabled();
    expect(screen.getByLabelText("Skill see-the-future")).toBeTruthy();
  });

  it("ne propose pas d'écraser un fichier étranger", async () => {
    ipc.getCliStatus.mockResolvedValue({ ...status, occupied: true });
    render(<CliSection disabled={false} onError={vi.fn()} />);
    expect(await screen.findByText(/n'appartient pas à See The Future/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Installer la commande see" })).toBeDisabled();
  });
});

describe("McpbSection", () => {
  it("montre la commande exacte avant de l'exécuter", async () => {
    ipc.prepareMcpb.mockResolvedValue({
      supported: true,
      platform: "darwin",
      path: "/Users/u/see/mcpb/see-the-future.mcpb",
      command: 'open "/Users/u/see/mcpb/see-the-future.mcpb"',
    });
    ipc.openMcpb.mockResolvedValue({ opened: true });
    render(<McpbSection disabled={false} onError={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: "Installer dans Claude Desktop" }));
    expect(await screen.findByLabelText("Commande d'installation Claude Desktop")).toHaveTextContent(
      'open "/Users/u/see/mcpb/see-the-future.mcpb"',
    );
    expect(ipc.openMcpb).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Ouvrir avec Claude Desktop" }));
    await waitFor(() => expect(ipc.openMcpb).toHaveBeenCalled());
    expect(await screen.findByText(/confirmez l'installation/)).toBeTruthy();
  });
});
