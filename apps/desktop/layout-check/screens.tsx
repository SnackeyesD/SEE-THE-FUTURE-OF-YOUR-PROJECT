import type { OpinionRecord } from "@see/protocol";
import { t } from "@see/i18n";
import type { AgentSession, ProjectDataResult, ScenarioRecord, SimulationRunRecord } from "@see/protocol";
import type { ReactNode } from "react";

import { modelInputs } from "../src/lib/models";
import { BriefScreen } from "../src/screens/BriefScreen";
import { CockpitScreen } from "../src/screens/CockpitScreen";
import { HypothesesScreen } from "../src/screens/HypothesesScreen";
import { InterviewScreen } from "../src/screens/InterviewScreen";
import { ProjectsScreen } from "../src/screens/ProjectsScreen";
import { ResultsScreen } from "../src/screens/ResultsScreen";
import { SettingsScreen } from "../src/screens/SettingsScreen";
import { SimulationScreen } from "../src/screens/SimulationScreen";
import { project, runRecord, scenarioRecord, simulationResult } from "../src/test/fixtures";

const opinions: OpinionRecord[] = [{
  id: "o1", author: "Claude Code", runId: null, seed: null, engineVersion: null,
  createdAt: "2026-12-25T09:00:00+00:00",
  content: { actor: "competitor", summary: "Je baisserais mes prix dès votre ouverture.",
    objections: ["Mes clients sont fidèles."], questions: ["Qui livre ?"], toTest: ["La fidélité"] },
}];

const nothing = () => undefined;
const later = async () => undefined;
const yes = async () => true;

const MODEL = "production";

const scenario: ScenarioRecord = {
  ...scenarioRecord,
  model: MODEL,
  scenario: {
    ...scenarioRecord.scenario,
    model: MODEL,
    assumptions: Object.fromEntries(
      modelInputs(MODEL).map((spec) => [
        spec.key,
        { value: 2, distribution: { kind: "triangular", low: 1, mode: 2, high: 3 } },
      ]),
    ),
  },
} as ScenarioRecord;

const run: SimulationRunRecord = {
  ...runRecord,
  result: {
    ...simulationResult,
    model: MODEL,
    metrics: {
      ...simulationResult.metrics,
      cashNegativeProbability: 0.5,
      meanLoanBalanceEnd: 25_000,
      meanReceivablesEnd: 14_000,
      meanPayablesEnd: 5_000,
    },
    sensitivity: modelInputs(MODEL).map((spec, index) => ({
      hypothesis: spec.key,
      correlation: 0.5,
      contribution: 1 / (index + 2),
    })),
  },
};

const session: AgentSession = {
  projectId: project.id,
  state: "interviewing",
  role: "interviewer",
  thread: [
    { role: "user", content: "Bonjour" },
    { role: "assistant", content: "Bonjour" },
  ],
  createdAt: null,
  updatedAt: null,
};

const template = {
  id: "example",
  name: project.name,
  description: project.description ?? "",
  currency: "EUR",
  sector: null,
  horizonMonths: 24,
  seed: 42,
  sources: [],
  branchCount: 1,
};

const common = { project, busy: false, error: "" };

/** Fonctions : le texte se traduit au moment de l'affichage. */
export const screens: Record<string, () => ReactNode> = {
  projets: () => (
    <ProjectsScreen projects={[project]} activeProject={project} templates={[template]} busy={false}
      error="" onCreate={yes} onCreateFromTemplate={yes} onOpen={nothing} onRefresh={nothing} />
  ),
  entretien: () => (
    <InterviewScreen {...common} session={session} roles={["interviewer", "modeler"]}
      pending={[{ callId: "c", tool: "run_simulation", reason: t("Simulation") } as never]}
      onSend={yes} onResume={later} onOpenSettings={nothing} />
  ),
  brief: () => <BriefScreen {...common} brief={null} onSave={later} onNext={nothing} />,
  "choix du modèle": () => (
    <HypothesesScreen {...common} brief={null} scenario={null} onSave={yes} onNext={nothing} onBack={nothing} />
  ),
  hypothèses: () => (
    <HypothesesScreen {...common} brief={null} scenario={scenario} onSave={yes} onNext={nothing} onBack={nothing} />
  ),
  simulation: () => (
    <SimulationScreen {...common} scenario={scenario} run={run as ProjectDataResult["run"]} progress={null}
      onRun={later} onOpenResults={nothing} onBack={nothing} />
  ),
  résultats: () => (
    <ResultsScreen run={run} opinions={opinions} narration="" narrationBusy={false} reportBusy={false} error=""
      onNarrate={later} onExportReport={later} onExportPdf={later} onExportOffice={later} onBack={nothing} />
  ),
  cockpit: () => (
    <CockpitScreen project={project} scenario={scenario} run={run} branchKey={null} onBack={nothing}
      onOpenHypotheses={nothing} onSaveScenario={yes} onDirtyChange={nothing} />
  ),
  réglages: () => (
    <SettingsScreen project={project} disabled status={null} health={null} locale="en" logs={[]}
      onLog={nothing} onLocale={nothing} onPing={later} onRestart={later} />
  ),
};

const NAV = ["Projets", "Entretien", "Brief", "Hypothèses", "Simulation", "Résultats", "Cockpit", "Branches", "Réglages"];

export function Nav() {
  return (
    <nav className="app-nav">
      {NAV.map((label) => (
        <button key={label} type="button" className="app-nav__item">{t(label)}</button>
      ))}
    </nav>
  );
}
