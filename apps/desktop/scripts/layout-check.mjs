#!/usr/bin/env node
/**
 * Affiche les écrans avec des textes 40 % plus longs dans un vrai Chromium et
 * échoue si un texte sort de la fenêtre, de son cadre ou d'un graphique.
 *
 * Navigateur : CHROME_PATH, sinon Chrome ou Chromium du système.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WIDTHS = [800, 1100];

function browser() {
  const names = [process.env.CHROME_PATH, "google-chrome", "chromium", "chromium-browser"];
  const found = names.find((name) => name && spawnSync(name, ["--version"]).status === 0);
  if (!found) throw new Error("Chrome ou Chromium introuvable ; indiquez son chemin dans CHROME_PATH.");
  return found;
}

function dump(command, url, width) {
  const profile = mkdtempSync(join(tmpdir(), "see-layout-"));
  return new Promise((done, fail) => {
    const child = spawn(command, [
      "--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars",
      `--user-data-dir=${profile}`, `--window-size=${width},900`,
      "--virtual-time-budget=30000", "--dump-dom", url,
    ]);
    const timer = setTimeout(() => child.kill(), 60_000);
    let html = "";
    let log = "";
    child.stdout.on("data", (part) => (html += part));
    child.stderr.on("data", (part) => (log += part));
    child.on("error", fail);
    child.on("close", () => {
      clearTimeout(timer);
      rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
      const match = html.match(/<pre id="report">([\s\S]*?)<\/pre>/);
      if (!match) return fail(new Error(`aucun résultat à ${width} px\n${log.slice(-1500)}`));
      const text = match[1].replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
      done(JSON.parse(text));
    });
  });
}

const command = browser();
const server = await createServer({
  root: ROOT,
  configFile: join(ROOT, "vite.config.ts"),
  logLevel: "error",
  server: { port: 0, strictPort: false, host: "127.0.0.1", hmr: false },
});
let failed = false;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  for (const width of WIDTHS) {
    const report = await dump(command, `http://127.0.0.1:${port}/layout-check/index.html`, width);
    if (report.failure) throw new Error(report.failure);
    if (report.problems.length > 0) failed = true;
    for (const { screen, kind, text } of report.problems) {
      console.error(`✗ ${width} px · ${screen} · ${kind} : ${text}`);
    }
    if (report.problems.length === 0) {
      console.log(`✓ layout:check — ${report.screens} écrans à ${width} px, textes +40 %`);
    }
  }
} finally {
  await server.close();
}
process.exit(failed ? 1 : 0);
