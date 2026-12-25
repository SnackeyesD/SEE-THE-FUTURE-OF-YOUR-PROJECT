import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { connectToHost, MCP_APPS_PROTOCOL } from "./hostBridge";
import { readRunResults, RunResultsView } from "./RunResultsView";

const structured = {
  run: { runId: "r1", seed: 11, engineVersion: "0.4.0", runs: 5000, quality: "final" },
  currency: "EUR",
  profit: { p10: -1200, p50: 3400, p90: 8100, status: "disponible" },
  minCash: { p10: null, p50: null, p90: null, status: "non disponible" },
  probabilities: { loss: { value: 0.27, status: "disponible" } },
  medianBreakEvenMonth: { value: null, status: "non atteint" },
  cashFan: [
    { month: 1, p10: 100, p50: 200, p90: 300 },
    { month: 2, p10: 150, p50: 260, p90: 380 },
  ],
  notice: "Chiffres issus du moteur See The Future 0.4.0, graine 11.",
};

function fakeHost() {
  const sent: Record<string, unknown>[] = [];
  let listener: ((event: MessageEvent) => void) | null = null;
  const target = { postMessage: (message: unknown) => sent.push(message as Record<string, unknown>) };
  const source = {
    addEventListener: (_: "message", next: (event: MessageEvent) => void) => {
      listener = next;
    },
    removeEventListener: () => {
      listener = null;
    },
  };
  const deliver = (data: unknown) => listener?.({ data, source: null } as MessageEvent);
  return { sent, target, source, deliver };
}

describe("dialogue avec l'hôte MCP Apps", () => {
  it("s'initialise, confirme, puis relaie thème et résultat", () => {
    const host = fakeHost();
    const handlers = { onTheme: vi.fn(), onLocale: vi.fn(), onResult: vi.fn(), onCancelled: vi.fn() };
    connectToHost(handlers, host.target, host.source);

    expect(host.sent[0]).toMatchObject({
      jsonrpc: "2.0",
      id: 1,
      method: "ui/initialize",
      params: { protocolVersion: MCP_APPS_PROTOCOL },
    });
    host.deliver({ jsonrpc: "2.0", id: 1, result: { hostContext: { theme: "light", locale: "de-DE" } } });
    expect(handlers.onTheme).toHaveBeenCalledWith("light");
    expect(handlers.onLocale).toHaveBeenCalledWith("de-DE");
    expect(host.sent[1]).toMatchObject({ method: "ui/notifications/initialized" });

    host.deliver({
      jsonrpc: "2.0",
      method: "ui/notifications/tool-result",
      params: { content: [{ type: "text", text: "ok" }], structuredContent: structured },
    });
    expect(handlers.onResult).toHaveBeenCalledWith(
      expect.objectContaining({ structuredContent: structured }),
    );
    host.deliver({
      jsonrpc: "2.0",
      method: "ui/notifications/host-context-changed",
      params: { theme: "dark" },
    });
    expect(handlers.onTheme).toHaveBeenLastCalledWith("dark");
    host.deliver({ jsonrpc: "2.0", id: 9, method: "ui/resource-teardown", params: {} });
    expect(host.sent.at(-1)).toEqual({ jsonrpc: "2.0", id: 9, result: {} });
    expect(host.sent.some((message) => message.method === "tools/call")).toBe(false);
  });
});

describe("vue des résultats", () => {
  it("affiche les chiffres du moteur, la graine et « non disponible » sans inventer", () => {
    const data = readRunResults(structured);
    expect(data).not.toBeNull();
    render(<RunResultsView data={data!} />);
    expect(screen.getByText(/Run final · graine 11 · 5\s000 tirages · moteur 0\.4\.0/)).toBeTruthy();
    expect(screen.getByText(/3\s400,00\s€/)).toBeTruthy();
    expect(screen.getByText(/P10–P90 : -1\s200,00\s€ – 8\s100,00\s€/)).toBeTruthy();
    expect(screen.getByText("Fourchette non disponible")).toBeTruthy();
    expect(screen.getByText("non atteint")).toBeTruthy();
    expect(screen.getByText("27 %")).toBeTruthy();
    const cashTile = screen.getByText("Trésorerie minimale (P50)").parentElement;
    expect(cashTile?.querySelector("strong")?.textContent).toBe("non disponible");
  });

  it("montre l'éventail « non disponible » sans résultat détaillé", () => {
    const data = readRunResults({ ...structured, cashFan: [] });
    render(<RunResultsView data={data!} />);
    expect(screen.getByText("Aucune bande P10–P90 disponible pour ce calcul.")).toBeTruthy();
  });

  it("ignore un contenu qui n'est pas un résultat de run", () => {
    expect(readRunResults({ projects: [] })).toBeNull();
  });
});

describe("document versionné", () => {
  const html = readFileSync(
    join(__dirname, "../../src-tauri/sidecar/sidecar/ui/run-results.html"),
    "utf8",
  );

  it("est autonome : aucune URL externe ni ressource à charger", () => {
    expect(html).not.toMatch(/(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i);
    expect(html).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//i);
    expect(html).not.toMatch(/\.\/assets\//);
    expect(html).toMatch(/^<!doctype html>/i);
  });

  it("tient dans le budget de 150 kB gzip", () => {
    expect(gzipSync(html).length).toBeLessThan(150 * 1024);
  });
});
