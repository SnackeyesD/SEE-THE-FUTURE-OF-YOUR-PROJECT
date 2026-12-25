import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  claudeCodeCommand,
  codexTomlConfig,
  ExternalAgentsPanel,
  mcpJsonConfig,
} from "./ExternalAgentsPanel";

const ipc = vi.hoisted(() => ({
  ipcAvailable: true,
  getGatewayStatus: vi.fn(),
  setGatewayEnabled: vi.fn(),
  revokeGatewayAccess: vi.fn(),
  listGatewayPermissions: vi.fn(),
  revokeGatewayPermission: vi.fn(),
  listGatewayTools: vi.fn(),
  setGatewayPermission: vi.fn(),
  resetGatewayPermissions: vi.fn(),
  listGatewayJournal: vi.fn(),
  clearGatewayJournal: vi.fn(),
  getCliStatus: vi.fn(() => Promise.reject(new Error("hors app"))),
  installCli: vi.fn(),
  uninstallCli: vi.fn(),
  prepareMcpb: vi.fn(),
  openMcpb: vi.fn(),
}));
vi.mock("../lib/ipc", () => ipc);

const base = {
  catalogVersion: "1",
  toolCount: 0,
  mcpVersions: ["2026-07-28"],
  listening: false,
  connections: 0,
  command: "/opt/See The Future/see-the-future",
};

beforeEach(() => {
  ipc.getGatewayStatus.mockReset();
  ipc.setGatewayEnabled.mockReset();
  ipc.revokeGatewayAccess.mockReset();
  ipc.listGatewayPermissions.mockReset();
  ipc.listGatewayPermissions.mockResolvedValue({ permissions: [] });
  ipc.revokeGatewayPermission.mockReset();
  ipc.listGatewayTools.mockResolvedValue({ tools: [] });
  ipc.listGatewayJournal.mockResolvedValue({ entries: [], clients: [] });
});

describe("ExternalAgentsPanel", () => {
  it("est désactivé par défaut et l'explique", async () => {
    ipc.getGatewayStatus.mockResolvedValue({ ...base, enabled: false });
    render(<ExternalAgentsPanel disabled={false} onLog={vi.fn()} />);
    expect(await screen.findByText("Désactivé")).toBeInTheDocument();
    expect(screen.getByText("Désactivée par défaut")).toBeInTheDocument();
    expect(screen.queryByLabelText("Commande Claude Code")).not.toBeInTheDocument();
  });

  it("active la passerelle et affiche la configuration sans secret", async () => {
    ipc.getGatewayStatus.mockResolvedValue({ ...base, enabled: false });
    ipc.setGatewayEnabled.mockResolvedValue({ ...base, enabled: true, listening: true, connections: 1 });
    const onLog = vi.fn();
    render(<ExternalAgentsPanel disabled={false} onLog={onLog} />);

    await userEvent.click(await screen.findByRole("button", { name: "Activer les agents externes" }));

    await waitFor(() => expect(ipc.setGatewayEnabled).toHaveBeenCalledWith(true));
    expect(await screen.findByText("1 agent connecté")).toBeInTheDocument();
    const command = screen.getByLabelText("Commande Claude Code");
    expect(command.textContent).toBe(claudeCodeCommand(base.command));
    expect(screen.getByLabelText("Configuration MCP JSON").textContent).not.toMatch(/token|jeton/i);
    expect(onLog).toHaveBeenCalledWith("success", "Agents externes activés.");
  });

});

describe("lignes de configuration", () => {
  it("échappe le chemin et pointe vers le mode mcp", () => {
    expect(claudeCodeCommand('/a "b"/see')).toBe('claude mcp add see-the-future -- "/a \\"b\\"/see" mcp');
    expect(JSON.parse(mcpJsonConfig("/x/see"))).toEqual({
      mcpServers: { "see-the-future": { command: "/x/see", args: ["mcp"] } },
    });
    expect(codexTomlConfig('C:\\See "x"\\see.exe')).toBe(
      '[mcp_servers.see-the-future]\ncommand = "C:\\\\See \\"x\\"\\\\see.exe"\nargs = ["mcp"]',
    );
  });

  it("liste les outils toujours autorisés et permet de les retirer", async () => {
    ipc.getGatewayStatus.mockResolvedValue({ ...base, enabled: true });
    const rule = {
      client: "Claude Code",
      tool: "propose_hypotheses",
      decision: "allow",
      updatedAt: "2026-12-18T10:00:00Z",
    };
    ipc.listGatewayPermissions
      .mockResolvedValueOnce({ permissions: [rule] })
      .mockResolvedValueOnce({ permissions: [] });
    ipc.revokeGatewayPermission.mockResolvedValue({ revoked: true });
    render(<ExternalAgentsPanel disabled={false} onLog={vi.fn()} />);

    const rules = await screen.findByLabelText("Outils toujours autorisés");
    expect(rules.textContent).toContain("Proposer des hypothèses · Claude Code");
    await userEvent.click(screen.getByRole("button", { name: "Retirer" }));

    await waitFor(() =>
      expect(ipc.revokeGatewayPermission).toHaveBeenCalledWith({
        client: "Claude Code",
        tool: "propose_hypotheses",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText("Outils toujours autorisés")).not.toBeInTheDocument(),
    );
  });

  it("demande une confirmation avant de révoquer l'accès", async () => {
    ipc.getGatewayStatus.mockResolvedValue({
      ...base,
      enabled: true,
      listening: true,
      connections: 1,
      clients: ["Claude Code"],
    });
    ipc.revokeGatewayAccess.mockResolvedValue({ ...base, enabled: true, listening: true });
    render(<ExternalAgentsPanel disabled={false} onLog={vi.fn()} />);

    expect(await screen.findByText("1 agent connecté (Claude Code)")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Révoquer l'accès" }));
    expect(ipc.revokeGatewayAccess).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Confirmer : déconnecter tous les agents" }),
    );
    await waitFor(() => expect(ipc.revokeGatewayAccess).toHaveBeenCalledTimes(1));
  });

  it("fournit la configuration Codex sans secret", async () => {
    ipc.getGatewayStatus.mockResolvedValue({ ...base, enabled: true, listening: true });
    render(<ExternalAgentsPanel disabled={false} onLog={vi.fn()} />);
    const codex = await screen.findByLabelText("Configuration Codex");
    expect(codex.textContent).toBe(codexTomlConfig(base.command));
    expect(codex.textContent).toContain('command = "/opt/See The Future/see-the-future"');
    expect(codex.textContent).not.toMatch(/token|jeton/i);
  });
});
