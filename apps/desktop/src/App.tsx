import { getLocale, t } from "@see/i18n";
import type {
  AgentPendingPermission,
  AgentSession,
  AgentToolEvent,
  AgentTurnParams,
  HealthResult,
  Project,
  ProjectDataResult,
  RoleName,
  SandboxAnalysis,
  Scenario,
  SidecarStatus,
  TemplateSummary,
  ReportOfficeFormat,
} from "@see/protocol";
import { chooseLanguage, useLanguage } from "./lib/language";
import { PROTOCOL_VERSION } from "@see/protocol";
import { Badge, Button, InlineAlert } from "@see/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/* Thème : dark par défaut, bascule persistée (refont phase 06). */
type Theme = "dark" | "light";
const THEME_KEY = "sf-theme";
function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      return saved === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* stockage indisponible : la bascule reste effective pour la session */
    }
  }, [theme]);
  return [theme, setTheme] as const;
}
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AgentActivityBadge } from "./components/gateway/AgentActivityBadge";
import { ApprovalCenter } from "./components/gateway/ApprovalCenter";
import { JourneyBanner } from "./components/gateway/JourneyBanner";
import {
  SandboxReviewPanel,
  type SandboxProposal,
} from "./components/SandboxReviewPanel";
import { GuidedTour } from "./components/onboarding/GuidedTour";
import { useViewHotkeys } from "./hooks/useViewHotkeys";
import { installCrashLogger, installTechnicalLogger } from "./lib/crashlog";
import { toIpcError, type ErrorAction } from "./lib/errors";
import { downloadBase64, downloadText, OFFICE_MIME } from "./lib/download";
import { DEFAULT_MODEL, modelOf } from "./lib/models";
import { BriefScreen } from "./screens/BriefScreen";
import { BranchesScreen } from "./screens/BranchesScreen";
import { TokenBoard } from "./components/TokenBoard";
import { ComponentsShowcase } from "./components/ComponentsShowcase";
import { CockpitScreen } from "./screens/CockpitScreen";
import { HypothesesScreen } from "./screens/HypothesesScreen";
import { InterviewScreen } from "./screens/InterviewScreen";
import { ProjectsScreen } from "./screens/ProjectsScreen";
import { ResultsScreen } from "./screens/ResultsScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { SimulationScreen } from "./screens/SimulationScreen";
import {
  agentState,
  agentTurn,
  branchProjectScenario,
  buildReport,
  buildReportOffice,
  buildReportPdf,
  cancelAgentTurn,
  createProject,
  createProjectFromTemplate,
  deleteAgentPermission,
  deleteOpinion,
  getProjectData,
  getScenario,
  getSidecarHealth,
  getSidecarStatus,
  ipcAvailable,
  listAgentPermissions,
  listProjects,
  listRoles,
  listTemplates,
  onGatewayProjectChanged,
  onSidecarStatus,
  onSimulationProgress,
  pingSidecar,
  restartSidecar,
  saveProjectBrief,
  saveProjectScenario,
  setAgentPermission,
  setAppLanguage,
  simulateProject,
} from "./lib/ipc";
import type { LogEntry, LogLevel } from "./lib/logs";

type View =
  | "projects"
  | "interview"
  | "brief"
  | "hypotheses"
  | "simulation"
  | "results"
  | "cockpit"
  | "branches"
  | "settings";

const VIEW_IDS: View[] = [
  "projects",
  "interview",
  "brief",
  "hypotheses",
  "simulation",
  "results",
  "cockpit",
  "branches",
  "settings",
];

const NAV: Array<{ id: View; label: string }> = [
  { id: "projects", get label() { return t("Projets"); } },
  { id: "interview", get label() { return t("Entretien"); } },
  { id: "brief", get label() { return t("Brief"); } },
  { id: "hypotheses", get label() { return t("Hypothèses"); } },
  { id: "simulation", get label() { return t("Simulation"); } },
  { id: "results", get label() { return t("Résultats"); } },
  { id: "cockpit", get label() { return t("Cockpit"); } },
  { id: "branches", get label() { return t("Branches"); } },
  { id: "settings", get label() { return t("Réglages"); } },
];

let nextLogId = 1;

const DEMO_TEMPLATE_ID = "retail-depot-brazzaville";

function timestamp(): string {
  return new Date().toLocaleTimeString(getLocale(), { hour12: false });
}

function newTurnId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function humanize(reason: unknown): string {
  return toIpcError(reason).message;
}

function suggestedView(data: ProjectDataResult, session: AgentSession | null): View {
  if (data.run) return "results";
  if (data.scenario) return "simulation";
  if (data.brief?.status === "validated") return "hypotheses";
  if (data.brief) return "brief";
  if (session && session.thread.length > 0) return "interview";
  return "interview";
}

function sandboxProposalFromEvent(event: AgentToolEvent): SandboxProposal | null {
  if (event.tool !== "run_custom_script" || !event.requiresReview) return null;
  if (!event.result || typeof event.result !== "object") return null;
  const result = event.result as Record<string, unknown>;
  const analysis = result.analysis;
  if (
    typeof result.code !== "string" ||
    typeof result.codeHash !== "string" ||
    !analysis ||
    typeof analysis !== "object"
  ) {
    return null;
  }
  const parsed = analysis as SandboxAnalysis;
  if (
    typeof parsed.ok !== "boolean" ||
    !Array.isArray(parsed.issues) ||
    !Array.isArray(parsed.allowedImports) ||
    !parsed.limits
  ) {
    return null;
  }
  return {
    callId: event.callId,
    code: result.code,
    codeHash: result.codeHash,
    purpose: typeof result.purpose === "string" ? result.purpose : "",
    analysis: parsed,
  };
}

const LANGUAGE_ATTEMPTS = 5;
const LANGUAGE_RETRY_MS = 1000;

export function App() {
  const [theme, setTheme] = useTheme();
  const [status, setStatus] = useState<SidecarStatus | null>(null);
  const runningRef = useRef<boolean | null>(null);
  const [health, setHealth] = useState<HealthResult | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const activeProjectId = useRef<string | null>(null);
  activeProjectId.current = activeProject?.id ?? null;
  const [externalRevision, setExternalRevision] = useState(0);
  const [data, setData] = useState<ProjectDataResult | null>(null);
  /** Branche ouverte depuis l'écran Branches ; null = scénario courant du projet. */
  const [openedScenario, setOpenedScenario] = useState<
    NonNullable<ProjectDataResult["scenario"]> | null
  >(null);
  const [session, setSession] = useState<AgentSession | null>(null);
  const [roles, setRoles] = useState<RoleName[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [view, setView] = useState<View>("projects");
  const [pending, setPending] = useState<AgentPendingPermission[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [sandboxProposal, setSandboxProposal] = useState<SandboxProposal | null>(null);
  const [narration, setNarration] = useState("");
  const [narrationBusy, setNarrationBusy] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const cockpitDirty = useRef(false);
  const [busy, setBusy] = useState(false);
  // Un tour d'agent ne bloque que ce qu'il peut modifier : le cockpit reste utilisable.
  const [agentBusy, setAgentBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorAction, setErrorAction] = useState<ErrorAction>(null);
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const language = useLanguage();

  const pushLog = useCallback((level: LogLevel, message: string) => {
    setLogs((current) => [
      ...current.slice(-199),
      { id: nextLogId++, at: timestamp(), level, message },
    ]);
  }, []);

  const sandboxInput = useMemo<Record<string, unknown>>(
    () => ({
      project: activeProject
        ? {
            id: activeProject.id,
            name: activeProject.name,
            currency: activeProject.currency,
            description: activeProject.description,
          }
        : null,
      brief: data?.brief?.content ?? null,
      scenario: data?.scenario?.scenario ?? null,
      results: data?.run?.result ?? null,
    }),
    [activeProject, data],
  );

  const refreshStatus = useCallback(async () => {
    const nextStatus = await getSidecarStatus();
    runningRef.current = nextStatus.running;
    setStatus(nextStatus);
    if (nextStatus.running) {
      setHealth(await getSidecarHealth());
    } else {
      setHealth(null);
    }
    return nextStatus;
  }, []);

  const refreshWorkspace = useCallback(async (projectId: string) => {
    const [nextData, nextSession, nextRoles] = await Promise.all([
      getProjectData({ projectId }),
      agentState({ projectId }),
      listRoles(projectId),
    ]);
    setData(nextData);
    setSession(nextSession.session);
    setRoles(nextRoles.assignments.map((assignment) => assignment.role as RoleName));
    return { data: nextData, session: nextSession.session, roles: nextRoles };
  }, []);

  const handleDeleteOpinion = useCallback(async (opinionId: string) => {
    const projectId = activeProjectId.current;
    if (!projectId) return;
    await deleteOpinion({ projectId, opinionId });
    setData((current) =>
      current?.projectId === projectId
        ? { ...current, opinions: current.opinions?.filter((item) => item.id !== opinionId) }
        : current,
    );
  }, []);

  const openProject = useCallback(
    async (project: Project) => {
      setActiveProject(project);
      setSandboxProposal(null);
      setOpenedScenario(null);
      localStorage.setItem("seefuture.project", project.id);
      setBusy(true);
      setError("");
      try {
        const loaded = await refreshWorkspace(project.id);
        setView(suggestedView(loaded.data, loaded.session));
      } catch (reason) {
        setError(humanize(reason));
        setView("projects");
      } finally {
        setBusy(false);
      }
    },
    [refreshWorkspace],
  );

  const loadProjects = useCallback(async () => {
    const result = await listProjects();
    setProjects(result.projects);
    return result.projects;
  }, []);

  const loadTemplates = useCallback(async () => {
    const result = await listTemplates();
    setTemplates(result.templates);
    return result.templates;
  }, []);

  const handleProposalApplied = useCallback(() => {
    pushLog("success", t("Proposition d'un agent acceptée."));
  }, [pushLog]);

  // Un agent externe a écrit : seuls les résultats sont relus, jamais la saisie en cours.
  useEffect(() => {
    if (!ipcAvailable) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void onGatewayProjectChanged((change) => {
      void loadProjects().catch(() => undefined);
      if (change.change === "run") {
        pushLog("info", t("{client} a enregistré un run final.", { client: change.client }));
      }
      if (change.projectId !== activeProjectId.current) return;
      setExternalRevision((value) => value + 1);
      void getProjectData({ projectId: change.projectId })
        .then((next) => {
          if (disposed || change.projectId !== activeProjectId.current) return;
          setData((current) =>
            current
              ? {
                  ...current,
                  run: next.run,
                  opinions: next.opinions,
                  scenario: current.scenario ?? next.scenario,
                  brief: current.brief?.id === next.brief?.id ? current.brief : next.brief,
                }
              : next,
          );
        })
        .catch(() => undefined);
    }).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [loadProjects, pushLog]);

  const bootstrap = useCallback(async () => {
    if (!ipcAvailable) {
      pushLog("error", t("Mode navigateur : IPC Tauri indisponible."));
      setError(t("Ouvrez l'application Tauri pour accéder au stockage local et au sidecar."));
      return;
    }
    setBusy(true);
    try {
      const nextStatus = await refreshStatus();
      pushLog(
        nextStatus.running ? "success" : "error",
        nextStatus.running
          ? t("Sidecar actif{value}.", { value: nextStatus.pid ? ` (pid ${nextStatus.pid})` : "" })
          : nextStatus.error ?? t("Sidecar arrêté."),
      );
      const loaded = await loadProjects();
      try {
        await loadTemplates();
      } catch {
        /* les modèles sont optionnels : l'absence ne bloque pas le reste */
      }
      const remembered = localStorage.getItem("seefuture.project");
      const selected =
        loaded.find((project) => project.id === remembered) ?? loaded[0] ?? null;
      if (selected) {
        setActiveProject(selected);
        const workspace = await refreshWorkspace(selected.id);
        setView(suggestedView(workspace.data, workspace.session));
      }
    } catch (reason) {
      pushLog("error", t("Initialisation: {reason}", { reason: humanize(reason) }));
      setError(humanize(reason));
    } finally {
      setBusy(false);
    }
  }, [loadProjects, loadTemplates, pushLog, refreshStatus, refreshWorkspace]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Un moteur redémarré repart en français : la langue lui est redite à chaque processus.
  useEffect(() => {
    if (!status?.running) return;
    let timer: number | undefined;
    let stopped = false;
    const send = async (attempt: number) => {
      const applied = await setAppLanguage(language).then(
        (result) => result.language === language,
        () => false,
      );
      if (applied || stopped) return;
      if (attempt >= LANGUAGE_ATTEMPTS) {
        pushLog("error", t("La langue n'a pas pu être transmise au moteur local."));
        return;
      }
      timer = window.setTimeout(() => void send(attempt + 1), LANGUAGE_RETRY_MS);
    };
    void send(1);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [language, pushLog, status?.running, status?.pid]);

  useEffect(() => installCrashLogger(), []);
  useEffect(() => installTechnicalLogger(), []);

  useEffect(() => {
    if (!ipcAvailable) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void onSidecarStatus((event) => {
      const wasRunning = runningRef.current;
      runningRef.current = event.running;
      if (event.running && wasRunning === false) {
        pushLog("success", t("Moteur local redémarré."));
      } else if (!event.running && wasRunning !== false) {
        pushLog("error", event.error ?? t("Moteur local arrêté."));
      }
      setStatus((current) => ({
        running: event.running,
        pid: event.running ? current?.pid : undefined,
        error: event.error ?? undefined,
      }));
      if (event.running) void refreshStatus().catch(() => undefined);
    }).then((fn) => {
      if (disposed) {
        fn();
        return;
      }
      unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [pushLog, refreshStatus]);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!ipcAvailable) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    void onSimulationProgress((value) => setProgress(value)).then((fn) => {
      if (disposed) {
        fn();
        return;
      }
      unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    setNarration("");
  }, [activeProject?.id, data?.run?.id]);

  useEffect(() => {
    if (!error) setErrorAction(null);
  }, [error]);

  useEffect(() => {
    setSandboxProposal(null);
  }, [activeProject?.id]);

  const confirmDiscardCockpit = useCallback((): boolean => {
    if (!cockpitDirty.current) return true;
    try {
      return window.confirm(
        t("Le scénario du cockpit contient des modifications non enregistrées. Quitter et les perdre ?"),
      );
    } catch {
      // Environnement sans `confirm` (tests, webview restreinte).
      return true;
    }
  }, []);

  const navigate = useCallback(
    (next: View) => {
      setError("");
      if (next === "cockpit") setOpenedScenario(null);
      setView((current) => {
        if (current === "cockpit" && next !== "cockpit") {
          if (!confirmDiscardCockpit()) return current;
          cockpitDirty.current = false;
        }
        return next;
      });
    },
    [confirmDiscardCockpit],
  );

  const handleReload = useCallback(() => {
    if (view === "cockpit" && !confirmDiscardCockpit()) return;
    cockpitDirty.current = false;
    void bootstrap();
  }, [bootstrap, confirmDiscardCockpit, view]);

  useViewHotkeys({
    views: VIEW_IDS,
    onSelect: (id) => navigate(id as View),
    enabled: !sandboxProposal,
  });

  const handleCreateProject = useCallback(
    async (name: string, description: string, currency: string) => {
      setBusy(true);
      setError("");
      try {
        const result = await createProject(name, currency, description);
        pushLog("success", t("Projet « {name} » créé.", { name: result.project.name }));
        await loadProjects();
        await openProject(result.project);
        return true;
      } catch (reason) {
        setError(humanize(reason));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [loadProjects, openProject, pushLog],
  );

  const handleCreateFromTemplate = useCallback(
    async (templateId: string) => {
      setBusy(true);
      setError("");
      try {
        const result = await createProjectFromTemplate(templateId);
        pushLog(
          "success",
          t("Projet d'exemple « {name} » importé ({seed}).", { name: result.project.name, seed: result.seed }),
        );
        await loadProjects();
        await openProject(result.project);
        return true;
      } catch (reason) {
        setError(humanize(reason));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [loadProjects, openProject, pushLog],
  );

  const handleExportReport = useCallback(async () => {
    if (!activeProject) return;
    setReportBusy(true);
    setError("");
    try {
      const report = await buildReport({
        projectId: activeProject.id,
        runId: data?.run?.id,
      });
      if (!downloadText(report.filename, report.content)) {
        setError(t("Le téléchargement du dossier n'est pas disponible dans cet environnement."));
        return;
      }
      pushLog("success", t("Dossier exporté : {filename}.", { filename: report.filename }));
    } catch (reason) {
      setError(humanize(reason));
    } finally {
      setReportBusy(false);
    }
  }, [activeProject, data?.run?.id, pushLog]);

  const handleExportPdf = useCallback(async () => {
    if (!activeProject) return;
    setReportBusy(true);
    setError("");
    try {
      const report = await buildReportPdf({
        projectId: activeProject.id,
        runId: data?.run?.id,
      });
      if (
        !downloadBase64(
          report.filename,
          report.contentBase64,
          "application/pdf",
        )
      ) {
        setError(t("Le téléchargement du PDF n'est pas disponible dans cet environnement."));
        return;
      }
      pushLog(
        "success",
        t("Dossier PDF exporté : {filename} ({byteLength} octets).", { filename: report.filename, byteLength: report.byteLength }),
      );
    } catch (reason) {
      setError(humanize(reason));
    } finally {
      setReportBusy(false);
    }
  }, [activeProject, data?.run?.id, pushLog]);

  const handleExportOffice = useCallback(async (format: ReportOfficeFormat) => {
    if (!activeProject) return;
    setReportBusy(true);
    setError("");
    try {
      const report = await buildReportOffice({ projectId: activeProject.id, runId: data?.run?.id, format });
      if (!downloadBase64(report.filename, report.contentBase64, OFFICE_MIME[format])) {
        setError(t("Le téléchargement du dossier n'est pas disponible dans cet environnement."));
        return;
      }
      pushLog("success", t("Dossier exporté : {filename}.", { filename: report.filename }));
    } catch (reason) {
      setError(humanize(reason));
    } finally {
      setReportBusy(false);
    }
  }, [activeProject, data?.run?.id, pushLog]);

  const handleRefreshProjects = useCallback(async () => {
    setBusy(true);
    try {
      const loaded = await loadProjects();
      if (activeProject) {
        const current = loaded.find((project) => project.id === activeProject.id);
        if (current) setActiveProject(current);
      }
    } catch (reason) {
      setError(humanize(reason));
    } finally {
      setBusy(false);
    }
  }, [activeProject, loadProjects]);

  const runAgentTurn = useCallback(
    async (params: AgentTurnParams) => {
      if (!activeProject) return null;
      const turnId = params.turnId ?? newTurnId();
      setAgentBusy(true);
      setError("");
      setActiveTurnId(turnId);
      try {
        const result = await agentTurn({ ...params, turnId });
        setSession(result.session);
        setPending(result.pendingPermissions);
        await refreshWorkspace(activeProject.id);
        const review = result.toolEvents
          .map(sandboxProposalFromEvent)
          .filter((item): item is SandboxProposal => item !== null)
          .at(-1);
        setSandboxProposal(review ?? null);
        const failed = result.toolEvents.filter((event) => !event.ok);
        if (failed.length > 0) {
          pushLog(
            "error",
            t("Outils en échec : {join}", { join: failed.map((event) => event.tool).join(", ") }),
          );
        }
        if (result.status === "permission_required") {
          pushLog("info", t("Une permission est requise pour continuer."));
        } else if (result.status === "requires_review") {
          if (!review) {
            setError(t("Une action attend une revue humaine avant exécution."));
          }
        } else if (result.status === "tool_error") {
          setError(t("Un outil a échoué. Consultez le détail dans le journal."));
        } else if (result.status === "permission_denied") {
          setError(t("L'action a été refusée. L'agent peut continuer sans elle."));
        } else if (result.status === "max_iterations") {
          setError(t("L'agent a atteint sa limite d'itérations. Reformulez la demande."));
        }
        return result;
      } catch (reason) {
        const failure = toIpcError(reason);
        if (failure.kind === "cancelled") {
          pushLog("info", t("Réponse de l'agent annulée."));
          return null;
        }
        setError(failure.message);
        setErrorAction(failure.action);
        pushLog("error", `${failure.message} (${failure.detail})`);
        return null;
      } finally {
        setActiveTurnId(null);
        setAgentBusy(false);
      }
    },
    [activeProject, pushLog, refreshWorkspace],
  );

  const handleSend = useCallback(
    async (message: string) => {
      if (!activeProject) return false;
      const result = await runAgentTurn({ projectId: activeProject.id, message });
      return result !== null;
    },
    [activeProject, runAgentTurn],
  );

  const handleCancelTurn = useCallback(() => {
    if (!activeProject || !activeTurnId) return;
    void cancelAgentTurn({ projectId: activeProject.id, turnId: activeTurnId }).catch((reason) =>
      pushLog("error", t("Annulation impossible : {reason}", { reason: humanize(reason) })),
    );
  }, [activeProject, activeTurnId, pushLog]);

  const handleSandboxContinue = useCallback(
    async (message: string) => {
      setSandboxProposal(null);
      if (!activeProject) return;
      await runAgentTurn({ projectId: activeProject.id, message });
    },
    [activeProject, runAgentTurn],
  );

  const handleResume = useCallback(
    async (approval: {
      tool: string;
      callId: string;
      decision: "allow" | "deny" | "always";
    }) => {
      if (!activeProject) return;
      setError("");
      try {
        if (approval.decision === "always") {
          await setAgentPermission({
            projectId: activeProject.id,
            tool: approval.tool,
            scope: "project",
            decision: "allow",
          });
        }
        if (approval.decision === "deny") {
          await setAgentPermission({
            projectId: activeProject.id,
            tool: approval.tool,
            scope: "project",
            decision: "deny",
          });
        }
        await runAgentTurn({
          projectId: activeProject.id,
          approvals: [approval.callId],
        });
        await listAgentPermissions({ projectId: activeProject.id }).catch(() => undefined);
      } catch (reason) {
        setError(humanize(reason));
      } finally {
        if (approval.decision === "deny") {
          await deleteAgentPermission({
            projectId: activeProject.id,
            tool: approval.tool,
            scope: "project",
          }).catch(() => undefined);
        }
      }
    },
    [activeProject, runAgentTurn],
  );

  const handleSaveBrief = useCallback(
    async (content: Record<string, unknown>, briefStatus: "draft" | "validated") => {
      if (!activeProject) return;
      setBusy(true);
      setError("");
      try {
        await saveProjectBrief({
          projectId: activeProject.id,
          content,
          status: briefStatus,
        });
        await refreshWorkspace(activeProject.id);
        pushLog("success", briefStatus === "validated" ? t("Brief validé.") : t("Brief enregistré."));
      } catch (reason) {
        setError(humanize(reason));
      } finally {
        setBusy(false);
      }
    },
    [activeProject, pushLog, refreshWorkspace],
  );

  const handleSaveScenario = useCallback(
    async (name: string, scenario: Scenario, branchFrom?: string) => {
      if (!activeProject) return false;
      setBusy(true);
      setError("");
      try {
        if (branchFrom) {
          await branchProjectScenario({
            projectId: activeProject.id,
            scenarioId: branchFrom,
            label: t("Modèle {title}", { title: modelOf(scenario.model)?.title ?? scenario.model }),
            name,
            scenario,
          });
          setOpenedScenario(null);
          await refreshWorkspace(activeProject.id);
          pushLog("success", t("Branche créée avec un autre modèle : « {name} ».", { name }));
          return true;
        }
        const saved = await saveProjectScenario({
          projectId: activeProject.id,
          name,
          model: scenario.model ?? DEFAULT_MODEL,
          scenario,
          ...(openedScenario ? { scenarioId: openedScenario.id } : {}),
        });
        if (openedScenario) setOpenedScenario(saved.scenario);
        await refreshWorkspace(activeProject.id);
        pushLog("success", t("Scénario « {name} » enregistré.", { name }));
        return true;
      } catch (reason) {
        setError(humanize(reason));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [activeProject, openedScenario, pushLog, refreshWorkspace],
  );

  const openBranchFromList = useCallback(
    async (scenarioId: string) => {
      if (!activeProject) return;
      setBusy(true);
      setError("");
      try {
        const result = await getScenario({
          projectId: activeProject.id,
          scenarioId,
        });
        setOpenedScenario(result.scenario);
        setView("cockpit");
      } catch (reason) {
        setError(humanize(reason));
      } finally {
        setBusy(false);
      }
    },
    [activeProject],
  );

  const handleSimulate = useCallback(
    async (config: { runs: number; seed: number; histogramBins: number }) => {
      if (!activeProject) return;
      setBusy(true);
      setError("");
      setProgress(0);
      try {
        const result = await simulateProject({
          projectId: activeProject.id,
          // Le run persisté est celui que le cockpit recharge : il doit
          // contenir les distributions de tous les mois (final uniquement).
          config: { ...config, includeMonthlyHistograms: true },
          progress: true,
        });
        await refreshWorkspace(activeProject.id);
        setProgress(1);
        pushLog(
          "success",
          t("Simulation terminée : {runs} runs en {durationMs} ms.", { runs: result.result.runs, durationMs: Math.round(result.result.durationMs) }),
        );
        navigate("results");
      } catch (reason) {
        setError(humanize(reason));
        setProgress(null);
      } finally {
        setBusy(false);
      }
    },
    [activeProject, navigate, pushLog, refreshWorkspace],
  );

  const handleNarrate = useCallback(async () => {
    if (!activeProject) return;
    setNarrationBusy(true);
    setError("");
    try {
      const result = await agentTurn({
        projectId: activeProject.id,
        role: "narrator",
        message:
          t("Rédige la narration des résultats pour un décideur non technique. Explique les chiffres marquants, les risques et les prochaines décisions. N'invente aucun nombre."),
      });
      setSession(result.session);
      setPending(result.pendingPermissions);
      await refreshWorkspace(activeProject.id);
      if (result.text.trim()) {
        setNarration(result.text.trim());
      } else {
        setError(t("L'agent n'a pas produit de narration."));
      }
    } catch (reason) {
      setError(humanize(reason));
    } finally {
      setNarrationBusy(false);
    }
  }, [activeProject, refreshWorkspace]);

  const handlePing = useCallback(async () => {
    try {
      const result = await pingSidecar("ui");
      pushLog("success", t("pong reçu à {timestamp}.", { timestamp: result.timestamp }));
      await refreshStatus();
    } catch (reason) {
      pushLog("error", humanize(reason));
    }
  }, [pushLog, refreshStatus]);

  const handleRestart = useCallback(async () => {
    try {
      const nextStatus = await restartSidecar();
      setStatus(nextStatus);
      setHealth(null);
      pushLog("info", t("Redémarrage du sidecar demandé."));
      await refreshStatus();
    } catch (reason) {
      pushLog("error", humanize(reason));
    }
  }, [pushLog, refreshStatus]);

  const navLabel = (id: View): string => {
    const item = NAV.find((entry) => entry.id === id);
    return item?.label ?? id;
  };

  // Planche de contrôle des tokens (refont phase 02) — dev uniquement.
  if (new URLSearchParams(window.location.search).has("tokens")) {
    return <TokenBoard />;
  }

  // Vitrine des primitives (refont phase 03) — dev uniquement.
  if (new URLSearchParams(window.location.search).has("showcase")) {
    return <ComponentsShowcase />;
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand__mark">SF</span>
          <div>
            <strong>See The Future</strong>
            <span>{activeProject ? activeProject.name : t("Simulation de décisions")}</span>
          </div>
        </div>
        <div className="app-header__meta">
          <Badge tone={online ? "neutral" : "warn"}>{online ? t("En ligne") : t("Hors ligne")}</Badge>
          <Badge tone={status?.running ? "ok" : "danger"}>
            {ipcAvailable ? (status?.running ? t("Sidecar actif") : t("Sidecar arrêté")) : t("Navigateur")}
          </Badge>
          {activeProject ? <Badge>{t("{currency} · local-first", { currency: activeProject.currency })}</Badge> : null}
          <Badge tone="accent">{t("protocole {PROTOCOL_VERSION}", { PROTOCOL_VERSION })}</Badge>
          <AgentActivityBadge />
        </div>
      </header>

      <nav className="app-nav" aria-label={t("Parcours")}>
        {NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            className={view === item.id ? "app-nav__item app-nav__item--active" : "app-nav__item"}
            onClick={() => navigate(item.id)}
          >
            {navLabel(item.id)}
          </button>
        ))}
      </nav>

      {ipcAvailable ? <JourneyBanner /> : null}
      {ipcAvailable ? <ApprovalCenter onApplied={handleProposalApplied} /> : null}

      {activeProject?.metadata?.templateId === DEMO_TEMPLATE_ID ? (
        <GuidedTour
          projectId={activeProject.id}
          onNavigate={(next) => navigate(next as View)}
        />
      ) : null}

      {!ipcAvailable ? (
        <InlineAlert tone="warn" title={t("Application desktop requise")}>
          {t("Le mode navigateur permet de prévisualiser l'interface, mais le stockage et le sidecar ne sont disponibles que dans Tauri.")}
        </InlineAlert>
      ) : null}

      {ipcAvailable && status && !status.running ? (
        <InlineAlert tone="danger" title={t("Moteur local arrêté")}>
          {t("{error} Les actions qui en dépendent échoueront jusqu'à son redémarrage.", { error: status.error ?? t("Le moteur de calcul ne répond plus.") })}
          <Button variant="ghost" size="small" onClick={() => void handleRestart()}>
            {t("Redémarrer le moteur")}
          </Button>
        </InlineAlert>
      ) : null}

      <ErrorBoundary
        key={`${view}:${language}`}
        scope={view}
        onLeave={view === "projects" ? undefined : () => navigate("projects")}
        leaveLabel={t("Revenir aux projets")}
      >
      {error && view === "settings" ? <InlineAlert tone="danger" title={t("Action impossible")}>{error}</InlineAlert> : null}

      {view === "projects" || !activeProject ? (
        <ProjectsScreen
          projects={projects}
          activeProject={activeProject}
          templates={templates}
          busy={busy || agentBusy}
          error={error}
          onCreate={handleCreateProject}
          onCreateFromTemplate={handleCreateFromTemplate}
          onOpen={(project) => void openProject(project)}
          onRefresh={() => void handleRefreshProjects()}
        />
      ) : null}

      {view === "interview" && activeProject ? (
        <InterviewScreen
          project={activeProject}
          session={session}
          pending={pending}
          roles={roles}
          busy={agentBusy}
          error={error}
          errorAction={errorAction}
          turnId={activeTurnId}
          onCancel={handleCancelTurn}
          onSend={handleSend}
          onResume={handleResume}
          onOpenSettings={() => navigate("settings")}
        />
      ) : null}

      {view === "brief" && activeProject ? (
        <BriefScreen
          project={activeProject}
          brief={data?.brief ?? null}
          busy={busy || agentBusy}
          error={error}
          onSave={handleSaveBrief}
          onNext={() => navigate("hypotheses")}
        />
      ) : null}

      {view === "hypotheses" && activeProject ? (
        <HypothesesScreen
          project={activeProject}
          brief={data?.brief ?? null}
          scenario={data?.scenario ?? null}
          busy={busy || agentBusy}
          error={error}
          onSave={handleSaveScenario}
          onNext={() => navigate("simulation")}
          onBack={() => navigate("brief")}
        />
      ) : null}

      {view === "simulation" && activeProject ? (
        <SimulationScreen
          project={activeProject}
          scenario={data?.scenario ?? null}
          run={data?.run ?? null}
          progress={progress}
          busy={busy}
          error={error}
          onRun={handleSimulate}
          onOpenResults={() => navigate("results")}
          onBack={() => navigate("hypotheses")}
        />
      ) : null}

      {view === "results" && activeProject ? (
        <ResultsScreen
          run={data?.run ?? null}
          opinions={data?.opinions ?? []}
          onDeleteOpinion={handleDeleteOpinion}
          narration={narration}
          narrationBusy={narrationBusy}
          reportBusy={reportBusy}
          error={error}
          onNarrate={handleNarrate}
          onExportReport={handleExportReport}
          onExportPdf={handleExportPdf}
          onExportOffice={handleExportOffice}
          onBack={() => navigate("simulation")}
        />
      ) : null}

      {view === "cockpit" && activeProject ? (
        <CockpitScreen
          project={activeProject}
          scenario={openedScenario ?? data?.scenario ?? null}
          run={openedScenario ? null : data?.run ?? null}
          branchKey={openedScenario ? `branch:${openedScenario.id}` : null}
          onBack={() => navigate("results")}
          onOpenHypotheses={() => navigate("hypotheses")}
          onSaveScenario={handleSaveScenario}
          onDirtyChange={(dirty) => {
            cockpitDirty.current = dirty;
          }}
        />
      ) : null}

      {view === "branches" && activeProject ? (
        <BranchesScreen
          project={activeProject}
          activeScenarioId={openedScenario?.id ?? data?.scenario?.id ?? null}
          currency={activeProject.currency}
          onOpenBranch={openBranchFromList}
          revision={externalRevision}
          onChanged={() => {
            void refreshWorkspace(activeProject.id).catch((reason) =>
              setError(humanize(reason)),
            );
          }}
        />
      ) : null}

      {view === "settings" && activeProject ? (
        <SettingsScreen
          project={activeProject}
          disabled={!ipcAvailable}
          status={status}
          health={health}
          locale={language}
          logs={logs}
          onLog={pushLog}
          onLocale={chooseLanguage}
          onPing={handlePing}
          onRestart={handleRestart}
        />
      ) : null}

      </ErrorBoundary>

      {sandboxProposal && activeProject ? (
        <SandboxReviewPanel
          projectId={activeProject.id}
          proposal={sandboxProposal}
          input={sandboxInput}
          onClose={() => setSandboxProposal(null)}
          onContinue={handleSandboxContinue}
        />
      ) : null}

      <footer className="app-footer">
        <span>{t("Local-first · BYOK · les chiffres viennent du moteur")}</span>
        <div className="ui-actions">
          <Button
            variant="ghost"
            size="small"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? t("Thème clair") : t("Thème sombre")}
          </Button>
          <Button variant="ghost" size="small" onClick={handleReload} disabled={busy || agentBusy}>
            {t("Recharger l'application")}
          </Button>
        </div>
      </footer>
    </div>
  );
}
