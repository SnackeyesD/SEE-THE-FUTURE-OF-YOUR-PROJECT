import "../../../../packages/ui/src/tokens.css";
import "../../../../packages/ui/src/themes/light.css";
import "../../../../packages/ui/src/viz/chart.css";
import "./view.css";

import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import interLatin from "@fontsource/inter/files/inter-latin-400-normal.woff2";

import { connectToHost, reportSize, type ToolResultParams } from "./hostBridge";
import { readRunResults, RunResultsView } from "./RunResultsView";

type State =
  | { kind: "waiting" }
  | { kind: "message"; text: string }
  | { kind: "results"; result: ToolResultParams };

function textOf(result: ToolResultParams): string {
  return result.content?.find((item) => item.type === "text")?.text ?? "Résultat non disponible.";
}

export function App() {
  const [state, setState] = useState<State>({ kind: "waiting" });

  useEffect(
    () =>
      connectToHost({
        onTheme: (theme) => document.documentElement.setAttribute("data-theme", theme),
        onResult: (result) =>
          setState(
            result.isError
              ? { kind: "message", text: textOf(result) }
              : { kind: "results", result },
          ),
        onCancelled: (reason) => setState({ kind: "message", text: `Appel annulé : ${reason}` }),
      }),
    [],
  );

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) reportSize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);

  if (state.kind === "waiting") return <p className="run-view__notice">Chargement des résultats…</p>;
  if (state.kind === "message") return <p className="run-view__notice">{state.text}</p>;
  const data = readRunResults(state.result.structuredContent);
  return data ? <RunResultsView data={data} /> : <p className="run-view__notice">{textOf(state.result)}</p>;
}

if (typeof FontFace !== "undefined") {
  document.fonts.add(new FontFace("Inter", `url(${interLatin}) format("woff2")`, { weight: "400" }));
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
