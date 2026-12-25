/**
 * Contrôle de mise en page : les écrans avec des textes 40 % plus longs que le
 * français. Aucune donnée réelle ; lancé par `npm run layout:check`.
 */
import { registerCatalogs, setLanguage } from "@see/i18n";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import core from "../../../packages/i18n/locales/en/core.json";
import ui from "../../../packages/i18n/locales/en/ui.json";
import { findProblems, lengthen, type Problem } from "./measure";
import { Nav, screens } from "./screens";
import "../src/styles.css";

const texts = Object.keys({ ...core, ...ui });
registerCatalogs({ en: [Object.fromEntries(texts.map((text) => [text, lengthen(text)]))] });
setLanguage("en");

const root = createRoot(document.getElementById("root") as HTMLElement);
const show = (node: ReactNode) =>
  flushSync(() => root.render(<main className="app-shell"><Nav />{node}</main>));
const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

async function run() {
  await document.fonts.ready;
  const problems: Problem[] = [];
  const only = new URLSearchParams(location.search).get("screen");
  for (const [name, screen] of Object.entries(screens)) {
    if (only && only !== name) continue;
    show(<div key={name}>{screen()}</div>);
    await settle();
    if (!document.querySelector("main > div")?.textContent) problems.push({ screen: name, kind: "écran vide", text: "" });
    problems.push(...findProblems(name));
  }
  if (only) return;
  const report = document.createElement("pre");
  report.id = "report";
  report.textContent = JSON.stringify({ screens: Object.keys(screens).length, problems });
  document.body.replaceChildren(report);
}

void run().catch((error: unknown) => {
  document.body.innerHTML = '<pre id="report"></pre>';
  (document.getElementById("report") as HTMLElement).textContent = JSON.stringify({ failure: String(error) });
});
