#!/usr/bin/env node
/*
 * Construit la vue MCP Apps « résultats d'un run » en un seul document HTML
 * (JS, CSS et police embarqués) et l'écrit dans le sidecar.
 *
 *   node scripts/build-mcp-app.mjs          construit et écrit
 *   node scripts/build-mcp-app.mjs --check  vérifie que le fichier versionné est à jour
 *
 * Refuse toute URL externe et tout dépassement du budget (150 kB gzip).
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { build } from "vite";

const root = process.cwd();
const target = join(root, "src-tauri", "sidecar", "sidecar", "ui", "run-results.html");
const BUDGET = 150 * 1024;
const check = process.argv.includes("--check");

/** Document autonome : ni ressource à charger, ni URL externe, sous le budget. */
function checkCommitted(document) {
  const problems = [];
  if (!document) return ["absent"];
  if (/\.\/assets\//.test(document)) problems.push("une ressource n'a pas été embarquée");
  const external = document.match(/(?:src|href)\s*=\s*["']?(?:https?:)?\/\/[^"' >]+|url\(\s*["']?(?:https?:)?\/\/[^)]+\)|@import\s+["']?(?:https?:)?\/\//gi);
  if (external) problems.push(`URL externe : ${external.slice(0, 3).join(", ")}`);
  const size = gzipSync(document).length;
  if (size > BUDGET) problems.push(`${(size / 1024).toFixed(1)} kB gzip > 150 kB`);
  return problems;
}

const out = mkdtempSync(join(tmpdir(), "see-mcp-app-"));
process.env.MCP_APP_OUT = out;
try {
  await build({ configFile: join(root, "vite.mcp-app.config.ts"), logLevel: "warn" });
  let html = readFileSync(join(out, "mcp-app.html"), "utf8");
  const assets = join(out, "assets");
  const files = readdirSync(assets);
  for (const name of files.filter((file) => file.endsWith(".css"))) {
    const css = readFileSync(join(assets, name), "utf8");
    html = html.replace(
      new RegExp(`<link rel="stylesheet"[^>]*href="\\./assets/${name}"[^>]*>`),
      () => `<style>${css}</style>`,
    );
  }
  for (const name of files.filter((file) => file.endsWith(".js"))) {
    const js = readFileSync(join(assets, name), "utf8").replaceAll("</script", "<\\/script");
    html = html.replace(
      new RegExp(`<script type="module"[^>]*src="\\./assets/${name}"[^>]*></script>`),
      () => `<script type="module">${js}</script>`,
    );
  }
  html = html.replace(/\r\n/g, "\n");
  const problems = checkCommitted(html);
  const size = gzipSync(html).length;
  if (problems.length) {
    console.error(`mcp-app : ${problems.join(" ; ")}`);
    process.exit(1);
  }
  if (check) {
    let current = "";
    try {
      current = readFileSync(target, "utf8").replace(/\r\n/g, "\n");
    } catch {
      current = "";
    }
    const committed = checkCommitted(current);
    if (committed.length) {
      console.error(`mcp-app : run-results.html versionné : ${committed.join(" ; ")}`);
      process.exit(1);
    }
    if (process.platform === "win32") {
      // Le bundle Windows n'est pas identique octet pour octet à celui de
      // Linux et macOS (qui concordent) : on y vérifie le fichier versionné seulement.
      console.log(`✓ mcp-app — fichier versionné autonome et sous budget (comparaison faite sous Linux et macOS)`);
    } else if (current !== html) {
      const at = [...html].findIndex((char, index) => char !== current[index]);
      console.error("mcp-app : run-results.html n'est pas à jour, lancer npm run mcp-app:build");
      console.error(`  écart au caractère ${at} (attendu ${html.length}, versionné ${current.length}) :`);
      console.error(`  attendu   ${JSON.stringify(html.slice(Math.max(0, at - 40), at + 80))}`);
      console.error(`  versionné ${JSON.stringify(current.slice(Math.max(0, at - 40), at + 80))}`);
      process.exit(1);
    } else {
      console.log(`✓ mcp-app — à jour, ${(size / 1024).toFixed(1)} kB gzip, aucune URL externe`);
    }
  } else {
    writeFileSync(target, html);
    console.log(`✓ mcp-app — ${target} (${(size / 1024).toFixed(1)} kB gzip)`);
  }
} finally {
  rmSync(out, { recursive: true, force: true });
}
