import type {
  AgentCancelParams,
  AgentCancelResult,
  AgentDelta,
  GatewayApprovalClosedParams,
  GatewayProjectChangedParams,
  GatewayJournalClearResult,
  GatewayJourneyListResult,
  AppLanguage,
  AppSetLanguageResult,
  GatewayJourneyStopResult,
  GatewayJournalListParams,
  GatewayJournalListResult,
  GatewayPermissionEntry,
  GatewayPermissionResetResult,
  GatewayPermissionSetParams,
  GatewayToolsResult,
  GatewayApprovalPendingResult,
  GatewayApprovalRequestParams,
  GatewayApprovalRespondParams,
  GatewayApprovalRespondResult,
  GatewayPermissionListResult,
  GatewayPermissionRevokeParams,
  GatewayPermissionRevokeResult,
  GatewayStatusResult,
  AgentPermissionDeleteParams,
  AgentPermissionDeleteResult,
  AgentPermissionListResult,
  AgentPermissionSetParams,
  AgentPermissionSetResult,
  AgentProjectParams,
  AgentSessionResult,
  AgentToolsResult,
  AgentTraceExportParams,
  AgentTraceExportResult,
  AgentTraceParams,
  AgentTraceResult,
  AgentTurnParams,
  AgentTurnResult,
  AnalysisCancelled,
  AnalysisDone,
  AnalysisError,
  AnalysisJobAccepted,
  AnalysisProgress,
  BenchmarkLookupParams,
  BenchmarkLookupResult,
  BenchmarkPackImportResult,
  BenchmarkPackListResult,
  BudgetResult,
  HealthResult,
  PingResult,
  Project,
  ProjectBriefSaveParams,
  ProjectBriefSaveResult,
  ProjectCreateFromTemplateResult,
  ProjectDataParams,
  ProjectDataResult,
  ProjectResult,
  ProjectRunCompareParams,
  ProjectRunCompareResult,
  ProjectRunListParams,
  ProjectRunListResult,
  ProjectRunPinParams,
  ProjectRunPinResult,
  ProjectScenarioArchiveParams,
  ProjectScenarioArchiveResult,
  ProjectScenarioBranchParams,
  ProjectScenarioBranchResult,
  ProjectScenarioGetParams,
  ProjectScenarioGetResult,
  ProjectScenarioListParams,
  ProjectScenarioListResult,
  ProjectScenarioRenameParams,
  ProjectScenarioRenameResult,
  ProjectScenarioSaveParams,
  ProjectScenarioSaveResult,
  ProjectScenarioUnarchiveParams,
  ProjectScenarioUnarchiveResult,
  ProjectSimulateParams,
  ProjectSimulateResult,
  ProjectVersionCreateParams,
  ProjectVersionCreateResult,
  ProjectOpinionDeleteParams,
  ProjectOpinionDeleteResult,
  ProjectVersionDeleteParams,
  ProjectVersionDeleteResult,
  ProjectVersionListParams,
  ProjectVersionListResult,
  ProjectVersionRestoreParams,
  ProjectVersionRestoreResult,
  ProviderCatalogResult,
  ProviderChatParams,
  ProviderChatResult,
  ProviderModelsResult,
  ProviderProfile,
  ProviderProfileListResult,
  ProviderProfileSaveParams,
  ProviderTestResult,
  ProviderUsageResult,
  ReportBuildParams,
  ReportBuildResult,
  ReportOfficeParams,
  ReportOfficeResult,
  ReportPdfResult,
  RoleAssignment,
  RoleAssignmentResult,
  RoleListResult,
  RoleName,
  SandboxAnalysis,
  SandboxAnalyzeParams,
  SandboxAnalyzeResult,
  SandboxAuditExportParams,
  SandboxAuditExportResult,
  SandboxAuditListParams,
  SandboxAuditListResult,
  SandboxAuditRecordParams,
  SandboxAuditRecordResult,
  SidecarStatus,
  SimulationCancelled,
  SimulationDone,
  SimulationError,
  ModelProposeParams,
  ModelProposeResult,
  SimulationExplainParams,
  SimulationExplainResult,
  SimulationGoalSeekParams,
  SimulationPartial,
  SimulationProgress,
  SimulationProvenanceParams,
  SimulationProvenanceResult,
  SimulationResult,
  SimulationRunParamsParams,
  SimulationRunParamsResult,
  SimulationStartParams,
  SimulationStartResult,
  SimulationSurfaceParams,
  SimulationTrajectoriesParams,
  SimulationTrajectoriesResult,
  SurfacePartial,
  TemplateListResult,
} from "@see/protocol";
import { DEFAULT_MODEL } from "./models";
import { invoke as tauriInvoke, isTauri } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { toIpcError } from "./errors";

export const ipcAvailable = isTauri();

/**
 * Toute commande rejette avec une `IpcError` : `message` est lisible,
 * `code`, `kind` et `detail` gardent l'erreur d'origine.
 */
function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  return tauriInvoke<T>(command, args).catch((reason: unknown) => {
    throw toIpcError(reason);
  });
}

export interface SidecarStatusEvent {
  running: boolean;
  error: string | null;
}

/** Démarrages et arrêts du sidecar signalés par le shell. */
export function onSidecarStatus(
  handler: (status: SidecarStatusEvent) => void,
): Promise<UnlistenFn> {
  if (!ipcAvailable) return Promise.resolve(() => undefined);
  return listen<SidecarStatusEvent>("sidecar:status", (event) => handler(event.payload));
}

/** Écrit dans le journal technique local ; le texte doit être déjà nettoyé. */
export function uiLog(level: "info" | "warn" | "error", message: string): Promise<void> {
  if (!ipcAvailable) return Promise.resolve();
  return invoke<void>("ui_log", { level, message }).catch(() => undefined);
}

/** Dernières lignes du journal technique, pour l'export de diagnostic. */
export function appLogTail(lines = 100): Promise<string[]> {
  if (!ipcAvailable) return Promise.resolve([]);
  return invoke<string[]>("app_log_tail", { lines });
}

/** État de la passerelle pour agents externes (ADR 0022). */
export interface GatewayPanelStatus extends GatewayStatusResult {
  listening: boolean;
  connections: number;
  /** Noms déclarés par les agents connectés. */
  clients?: string[];
  command: string | null;
  /** Claude Desktop existe sur ce système (macOS, Windows). */
  mcpbSupported?: boolean;
}

export interface McpbPackage {
  supported: boolean;
  platform?: string;
  path?: string;
  command?: string;
}

export function prepareMcpb(): Promise<McpbPackage> {
  return invoke<McpbPackage>("mcpb_prepare");
}

export function openMcpb(): Promise<{ opened: boolean }> {
  return invoke<{ opened: boolean }>("mcpb_open");
}

export function onGatewayConnections(
  handler: (clients: string[]) => void,
): Promise<UnlistenFn> {
  if (!ipcAvailable) return Promise.resolve(() => undefined);
  return listen<{ clients: string[] }>("gateway:connections", (event) =>
    handler(event.payload.clients),
  );
}

export function listGatewayTools(): Promise<GatewayToolsResult> {
  return invoke<GatewayToolsResult>("gateway_tools");
}

export function setGatewayPermission(
  params: GatewayPermissionSetParams,
): Promise<GatewayPermissionEntry> {
  return invoke<GatewayPermissionEntry>("gateway_permission_set", { params });
}

export function resetGatewayPermissions(): Promise<GatewayPermissionResetResult> {
  return invoke<GatewayPermissionResetResult>("gateway_permission_reset");
}

export function listGatewayJournal(
  params: GatewayJournalListParams = {},
): Promise<GatewayJournalListResult> {
  return invoke<GatewayJournalListResult>("gateway_journal_list", { params });
}

export function clearGatewayJournal(): Promise<GatewayJournalClearResult> {
  return invoke<GatewayJournalClearResult>("gateway_journal_clear");
}

export interface CliStatus {
  path: string;
  directory: string;
  installed: boolean;
  occupied: boolean;
  onPath: boolean;
  skill?: string;
}

export function getCliStatus(): Promise<CliStatus> {
  if (!ipcAvailable) return Promise.reject(new Error("CLI indisponible hors de l'application"));
  return invoke<CliStatus>("cli_status");
}

export function installCli(): Promise<CliStatus> {
  return invoke<CliStatus>("cli_install");
}

export function uninstallCli(): Promise<CliStatus> {
  return invoke<CliStatus>("cli_uninstall");
}

export function getGatewayStatus(): Promise<GatewayPanelStatus> {
  return invoke<GatewayPanelStatus>("gateway_status");
}

export function setGatewayEnabled(enabled: boolean): Promise<GatewayPanelStatus> {
  return invoke<GatewayPanelStatus>("gateway_set_enabled", { enabled });
}

export function revokeGatewayAccess(): Promise<GatewayPanelStatus> {
  return invoke<GatewayPanelStatus>("gateway_revoke");
}

/** Notification de validation d'une proposition d'agent externe (ADR 0023). */
export type GatewayApprovalEvent =
  | { method: "gateway.approval.request"; params: GatewayApprovalRequestParams }
  | { method: "gateway.approval.closed"; params: GatewayApprovalClosedParams };

export function onGatewayApproval(
  handler: (event: GatewayApprovalEvent) => void,
): Promise<UnlistenFn> {
  if (!ipcAvailable) return Promise.resolve(() => undefined);
  return listen<GatewayApprovalEvent>("gateway:approval", (event) => handler(event.payload));
}

/** Un agent externe a écrit dans un projet : run final, branche ou nouveau projet. */
export function onGatewayProjectChanged(
  handler: (change: GatewayProjectChangedParams) => void,
): Promise<UnlistenFn> {
  if (!ipcAvailable) return Promise.resolve(() => undefined);
  return listen<GatewayProjectChangedParams>("gateway:project", (event) =>
    handler(event.payload),
  );
}

/** Accords de parcours en cours (ADR 0024). */
export function onGatewayJourneys(
  handler: (state: GatewayJourneyListResult) => void,
): Promise<UnlistenFn> {
  if (!ipcAvailable) return Promise.resolve(() => undefined);
  return listen<GatewayJourneyListResult>("gateway:journey", (event) => handler(event.payload));
}

/** Langue des rapports, des explications et des réponses de l'IA. */
export function setAppLanguage(language: AppLanguage): Promise<AppSetLanguageResult> {
  if (!ipcAvailable) return Promise.resolve({ language });
  return invoke<AppSetLanguageResult>("app_set_language", { params: { language } });
}

export function listGatewayJourneys(): Promise<GatewayJourneyListResult> {
  if (!ipcAvailable) return Promise.resolve({ journeys: [] });
  return invoke<GatewayJourneyListResult>("gateway_journey_list");
}

export function stopGatewayJourney(journeyId: string): Promise<GatewayJourneyStopResult> {
  return invoke<GatewayJourneyStopResult>("gateway_journey_stop", { params: { journeyId } });
}

export function respondToApproval(
  params: GatewayApprovalRespondParams,
): Promise<GatewayApprovalRespondResult> {
  return invoke<GatewayApprovalRespondResult>("gateway_approval_respond", { params });
}

export function listPendingApprovals(): Promise<GatewayApprovalPendingResult> {
  if (!ipcAvailable) return Promise.resolve({ requests: [] });
  return invoke<GatewayApprovalPendingResult>("gateway_approval_pending");
}

export function listGatewayPermissions(): Promise<GatewayPermissionListResult> {
  if (!ipcAvailable) return Promise.resolve({ permissions: [] });
  return invoke<GatewayPermissionListResult>("gateway_permission_list");
}

export function revokeGatewayPermission(
  params: GatewayPermissionRevokeParams,
): Promise<GatewayPermissionRevokeResult> {
  return invoke<GatewayPermissionRevokeResult>("gateway_permission_revoke", { params });
}

/** Attire l'attention quand l'application est en arrière-plan (barre des tâches, Dock). */
export async function requestAttention(): Promise<void> {
  if (!ipcAvailable || (typeof document !== "undefined" && document.hasFocus())) return;
  try {
    const { getCurrentWindow, UserAttentionType } = await import("@tauri-apps/api/window");
    await getCurrentWindow().requestUserAttention(UserAttentionType.Informational);
  } catch {
    // Facultatif : la fenêtre de validation reste affichée dans l'application.
  }
}

export function getSidecarStatus(): Promise<SidecarStatus> {
  return invoke<SidecarStatus>("sidecar_status");
}

export function getSidecarHealth(): Promise<HealthResult> {
  return invoke<HealthResult>("sidecar_health");
}

export function pingSidecar(echo?: string): Promise<PingResult> {
  return invoke<PingResult>("sidecar_ping", { echo: echo ?? null });
}

export function restartSidecar(): Promise<SidecarStatus> {
  return invoke<SidecarStatus>("sidecar_restart");
}

export function shutdownSidecar(): Promise<void> {
  return invoke<void>("sidecar_shutdown");
}

export function listProjects(): Promise<{ projects: Project[] }> {
  return invoke("project_list", { includeArchived: false });
}

export function createProject(
  name: string,
  currency: string,
  description?: string,
): Promise<ProjectResult> {
  return invoke("project_create", { name, currency, description: description ?? "" });
}

export function listTemplates(): Promise<TemplateListResult> {
  return invoke("template_list");
}

export function createProjectFromTemplate(
  templateId: string,
  name?: string,
  currency?: string,
): Promise<ProjectCreateFromTemplateResult> {
  return invoke("project_create_from_template", {
    templateId,
    name: name ?? null,
    currency: currency ?? null,
  });
}

export function buildReport(params: ReportBuildParams): Promise<ReportBuildResult> {
  return invoke("report_build", { params });
}

export function buildReportPdf(params: ReportBuildParams): Promise<ReportPdfResult> {
  return invoke("report_build_pdf", { params });
}

export function buildReportOffice(params: ReportOfficeParams): Promise<ReportOfficeResult> {
  return invoke("report_build_office", { params });
}

export function getProjectData(params: ProjectDataParams): Promise<ProjectDataResult> {
  return invoke("project_data", { params });
}

export function saveProjectBrief(
  params: ProjectBriefSaveParams,
): Promise<ProjectBriefSaveResult> {
  return invoke("project_brief_save", { params });
}

export function saveProjectScenario(
  params: ProjectScenarioSaveParams,
): Promise<ProjectScenarioSaveResult> {
  return invoke("project_scenario_save", { params });
}

export function branchProjectScenario(
  params: ProjectScenarioBranchParams,
): Promise<ProjectScenarioBranchResult> {
  return invoke("project_scenario_branch", { params });
}

function projectCall<T>(method: string, params: object): Promise<T> {
  return invoke<T>("project_call", { method, params });
}

/** Liste plate des branches d'un projet (archivées exclues par défaut). */
export function listBranches(
  params: ProjectScenarioListParams,
): Promise<ProjectScenarioListResult> {
  return projectCall("project.scenario.list", params);
}

/** Scénario complet d'une branche, pour le diff et la comparaison. */
export function getScenario(
  params: ProjectScenarioGetParams,
): Promise<ProjectScenarioGetResult> {
  return projectCall("project.scenario.get", params);
}

export function renameScenario(
  params: ProjectScenarioRenameParams,
): Promise<ProjectScenarioRenameResult> {
  return projectCall("project.scenario.rename", params);
}

export function archiveScenario(
  params: ProjectScenarioArchiveParams,
): Promise<ProjectScenarioArchiveResult> {
  return projectCall("project.scenario.archive", params);
}

export function unarchiveScenario(
  params: ProjectScenarioUnarchiveParams,
): Promise<ProjectScenarioUnarchiveResult> {
  return projectCall("project.scenario.unarchive", params);
}

/** Runs finaux persistés, filtrables par branche ou graine. */
export function listRuns(
  params: ProjectRunListParams,
): Promise<ProjectRunListResult> {
  return projectCall("project.run.list", params);
}

export function pinRun(params: ProjectRunPinParams): Promise<ProjectRunPinResult> {
  return projectCall("project.run.pin", params);
}

/** Charge les deux résultats sélectionnés et signale les graines divergentes. */
export function compareRuns(
  params: ProjectRunCompareParams,
): Promise<ProjectRunCompareResult> {
  return projectCall("project.run.compare", params);
}

export function createVersion(
  params: ProjectVersionCreateParams,
): Promise<ProjectVersionCreateResult> {
  return projectCall("project.version.create", params);
}

export function listVersions(
  params: ProjectVersionListParams,
): Promise<ProjectVersionListResult> {
  return projectCall("project.version.list", params);
}

export function restoreVersion(
  params: ProjectVersionRestoreParams,
): Promise<ProjectVersionRestoreResult> {
  return projectCall("project.version.restore", params);
}

export function deleteOpinion(
  params: ProjectOpinionDeleteParams,
): Promise<ProjectOpinionDeleteResult> {
  return projectCall("project.opinion.delete", params);
}

export function deleteVersion(
  params: ProjectVersionDeleteParams,
): Promise<ProjectVersionDeleteResult> {
  return projectCall("project.version.delete", params);
}

export function simulateProject(
  params: ProjectSimulateParams,
): Promise<ProjectSimulateResult> {
  return invoke("project_simulate", { params });
}

export function onSimulationProgress(
  handler: (progress: number) => void,
): Promise<UnlistenFn> {
  if (!ipcAvailable) return Promise.resolve(() => undefined);
  return listen<{ progress: number }>("simulation:progress", (event) =>
    handler(event.payload.progress),
  );
}

export type SimulationEvent =
  | { method: "simulation.progress"; params: SimulationProgress }
  | { method: "simulation.partial"; params: SimulationPartial }
  | { method: "simulation.done"; params: SimulationDone }
  | { method: "simulation.cancelled"; params: SimulationCancelled }
  | { method: "simulation.error"; params: SimulationError };

export type AnalysisEvent =
  | { method: "simulation.progress"; params: AnalysisProgress }
  | { method: "simulation.surface.partial"; params: SurfacePartial }
  | { method: "simulation.done"; params: AnalysisDone }
  | { method: "simulation.cancelled"; params: AnalysisCancelled }
  | { method: "simulation.error"; params: AnalysisError };

type SimulationHandler = (event: SimulationEvent) => void;
type AnalysisHandler = (event: AnalysisEvent) => void;

const simulationHandlers = new Set<SimulationHandler>();
const analysisHandlers = new Map<string, Set<AnalysisHandler>>();
/** Événements d'analyse arrivés avant l'abonnement du hook (course au démarrage). */
const analysisBacklog = new Map<string, AnalysisEvent[]>();
const ANALYSIS_BACKLOG_LIMIT = 64;
let simulationUnlisten: Promise<UnlistenFn> | null = null;
let activeSimulationRun: string | null = null;
let lastSimulationSeq = 0;
let pendingPartial: Extract<SimulationEvent, { method: "simulation.partial" }> | null =
  null;
let partialFrame: number | null = null;
let webRunCounter = 0;
let webTimers: ReturnType<typeof setTimeout>[] = [];

function publishSimulation(event: SimulationEvent): void {
  for (const handler of [...simulationHandlers]) handler(event);
}

function publishAnalysis(event: AnalysisEvent): void {
  const handlers = analysisHandlers.get(event.params.jobId);
  if (!handlers) {
    const buffered = analysisBacklog.get(event.params.jobId) ?? [];
    buffered.push(event);
    if (buffered.length > ANALYSIS_BACKLOG_LIMIT) buffered.shift();
    analysisBacklog.set(event.params.jobId, buffered);
    if (analysisBacklog.size > 16) {
      const oldest = analysisBacklog.keys().next().value;
      if (oldest !== undefined) analysisBacklog.delete(oldest);
    }
    return;
  }
  for (const handler of [...handlers]) handler(event);
}

function cancelScheduledPartial(): void {
  if (partialFrame === null) return;
  if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(partialFrame);
  partialFrame = null;
}

function flushPartial(): void {
  if (pendingPartial === null) return;
  const event = pendingPartial;
  pendingPartial = null;
  publishSimulation(event);
}

function schedulePartial(
  event: Extract<SimulationEvent, { method: "simulation.partial" }>,
): void {
  pendingPartial = event;
  if (partialFrame !== null) return;
  if (typeof requestAnimationFrame === "function") {
    partialFrame = requestAnimationFrame(() => {
      partialFrame = null;
      flushPartial();
    });
    return;
  }
  partialFrame = 0;
  queueMicrotask(() => {
    partialFrame = null;
    flushPartial();
  });
}

function terminalSimulation(event: SimulationEvent): void {
  cancelScheduledPartial();
  flushPartial();
  publishSimulation(event);
  activeSimulationRun = null;
}

function dispatchSimulationEvent(payload: unknown): void {
  const params = (payload as { params?: Record<string, unknown> })?.params;
  if (params && typeof params.jobId === "string") {
    publishAnalysis(payload as AnalysisEvent);
    return;
  }

  const event = payload as SimulationEvent;
  const { runId } = event.params;
  if (activeSimulationRun === null || runId !== activeSimulationRun) return;

  if (event.method === "simulation.progress") {
    publishSimulation(event);
    return;
  }

  if (event.method === "simulation.partial") {
    if (event.params.seq <= lastSimulationSeq) return;
    lastSimulationSeq = event.params.seq;
    schedulePartial(event);
    return;
  }

  if (event.method === "simulation.done") {
    if (event.params.seq < lastSimulationSeq) return;
    lastSimulationSeq = Math.max(lastSimulationSeq, event.params.seq);
  }

  terminalSimulation(event);
}

/**
 * Démarre un calcul asynchrone. La promesse ne dure que le temps de
 * l'accusé de réception : les résultats arrivent via `onSimulationEvent`.
 */
export function startSimulation(
  params: SimulationStartParams,
): Promise<SimulationStartResult> {
  if (!ipcAvailable) return Promise.resolve(startWebSimulation(params));
  return invoke<SimulationStartResult>("simulation_start", { params }).then((result) => {
    activeSimulationRun = result.runId;
    lastSimulationSeq = 0;
    pendingPartial = null;
    cancelScheduledPartial();
    return result;
  });
}

export function cancelSimulation(runId: string): Promise<void> {
  if (!ipcAvailable) {
    cancelWebSimulation(runId);
    return Promise.resolve();
  }
  return invoke<unknown>("simulation_cancel", { runId }).then(() => undefined);
}

function ensureEventListener(): void {
  if (!ipcAvailable || simulationUnlisten !== null) return;
  simulationUnlisten = listen<unknown>("simulation:event", (event) =>
    dispatchSimulationEvent(event.payload),
  ).catch((error) => {
    simulationUnlisten = null;
    throw error;
  });
}

function releaseEventListenerIfIdle(): void {
  if (simulationHandlers.size > 0 || analysisHandlers.size > 0) return;
  if (simulationUnlisten === null) return;
  const stop = simulationUnlisten;
  simulationUnlisten = null;
  stop.then((unlisten) => unlisten()).catch(() => undefined);
}

/**
 * Abonnement unique au flux de simulation. Le premier appel crée le listener
 * Tauri ; les suivants partagent le même. Le filtrage par run et par `seq`
 * vit ici, pas dans les composants.
 */
export function onSimulationEvent(
  handler: SimulationHandler,
): Promise<UnlistenFn> {
  simulationHandlers.add(handler);
  ensureEventListener();
  return Promise.resolve(() => {
    simulationHandlers.delete(handler);
    releaseEventListenerIfIdle();
  });
}

/**
 * Abonnement aux événements d'un job d'analyse (surface ou objectif).
 * Le routage se fait par `jobId` : un job d'un autre projet n'atteint
 * jamais ce handler.
 */
export function onAnalysisEvent(
  jobId: string,
  handler: AnalysisHandler,
): Promise<UnlistenFn> {
  const handlers = analysisHandlers.get(jobId) ?? new Set<AnalysisHandler>();
  handlers.add(handler);
  analysisHandlers.set(jobId, handlers);
  ensureEventListener();
  const buffered = analysisBacklog.get(jobId);
  analysisBacklog.delete(jobId);
  if (buffered) {
    for (const event of buffered) handler(event);
  }
  return Promise.resolve(() => {
    handlers.delete(handler);
    if (handlers.size === 0) analysisHandlers.delete(jobId);
    releaseEventListenerIfIdle();
  });
}

export function startSurface(
  params: SimulationSurfaceParams,
): Promise<AnalysisJobAccepted> {
  ensureEventListener();
  return invoke("simulation_surface", { params });
}

export function startGoalSeek(
  params: SimulationGoalSeekParams,
): Promise<AnalysisJobAccepted> {
  ensureEventListener();
  return invoke("simulation_goalseek", { params });
}

export function cancelAnalysis(jobId: string): Promise<void> {
  return invoke<unknown>("simulation_cancel", { jobId }).then(() => undefined);
}

/**
 * Trajectoires brutes d'un run, uniquement sur demande explicite.
 * Le sidecar borne la réponse à 200 runs et signale les échantillons évincés.
 */
export function getTrajectories(
  params: SimulationTrajectoriesParams,
): Promise<SimulationTrajectoriesResult> {
  return invoke<SimulationTrajectoriesResult>("simulation_trajectories", { params });
}

/** Paramètres effectivement tirés pour un run de l'échantillon conservé. */
export function getRunParams(
  params: SimulationRunParamsParams,
): Promise<SimulationRunParamsResult> {
  return invoke<SimulationRunParamsResult>("simulation_run_params", { params });
}

/** Provenance d'une métrique agrégée ou d'un point mensuel. */
export function getProvenance(
  params: SimulationProvenanceParams,
): Promise<SimulationProvenanceResult> {
  return invoke<SimulationProvenanceResult>("simulation_provenance", { params });
}

/**
 * Explication à la demande. Sans profil fournisseur, le sidecar renvoie le
 * repli déterministe ; la clé API est injectée par le shell Tauri.
 */
export function explainMetric(
  params: SimulationExplainParams,
): Promise<SimulationExplainResult> {
  return invoke<SimulationExplainResult>("simulation_explain", { params });
}

/** Modèle de calcul proposé par l'IA configurée ; rien n'est écrit (ADR 0027). */
export function proposeModel(params: ModelProposeParams): Promise<ModelProposeResult> {
  return invoke<ModelProposeResult>("model_propose", { params });
}

function zeroConvergence() {
  return {
    converged: false,
    stability: 0,
    maxRelativeChange: 0,
    stableBlocks: 0,
  };
}

function clearWebTimers(): void {
  for (const timer of webTimers) clearTimeout(timer);
  webTimers = [];
}

function startWebSimulation(params: SimulationStartParams): SimulationStartResult {
  clearWebTimers();
  const runId = `web-${++webRunCounter}`;
  activeSimulationRun = runId;
  lastSimulationSeq = 0;
  const totalRuns = params.quality === "draft" ? 500 : 5_000;
  const convergence = zeroConvergence();
  const result = {
    runId,
    engineVersion: "web-shim",
    scenarioName: params.scenario.name,
    model: params.scenario.model ?? DEFAULT_MODEL,
    currency: params.scenario.currency ?? "",
    horizonMonths: params.scenario.horizonMonths ?? 36,
    runs: totalRuns,
    seed: params.seed,
    durationMs: 0,
    metrics: {},
    histogram: {},
    monthly: {},
    sensitivity: [],
    breakEven: {},
  } as unknown as SimulationResult;
  const aggregates = {
    completedRuns: totalRuns,
    totalRuns,
    metrics: {},
    histogram: {},
    monthly: {},
    convergence,
  } as unknown as SimulationPartial["aggregates"];

  webTimers.push(
    setTimeout(
      () =>
        dispatchSimulationEvent({
          method: "simulation.progress",
          params: {
            runId,
            completedRuns: 0,
            totalRuns,
            fraction: 0,
            block: 0,
            convergence,
          },
        }),
      0,
    ),
  );
  webTimers.push(
    setTimeout(
      () =>
        dispatchSimulationEvent({
          method: "simulation.partial",
          params: { runId, seq: 1, aggregates },
        }),
      10,
    ),
  );
  webTimers.push(
    setTimeout(
      () =>
        dispatchSimulationEvent({
          method: "simulation.done",
          params: { runId, seq: 1, result, persisted: false },
        }),
      20,
    ),
  );
  return { runId, accepted: true };
}

function cancelWebSimulation(runId: string): void {
  if (activeSimulationRun !== runId) return;
  clearWebTimers();
  dispatchSimulationEvent({
    method: "simulation.cancelled",
    params: { runId, reason: "simulation_cancelled" },
  });
}

function providerCall<T>(method: string, params: Record<string, unknown>): Promise<T> {
  return invoke<T>("provider_call", { method, params });
}

export function providerCatalog(): Promise<ProviderCatalogResult> {
  return providerCall("provider.catalog", {});
}

export function listProfiles(projectId: string): Promise<ProviderProfileListResult> {
  return providerCall("provider.profile.list", { projectId });
}

export function saveProfile(
  params: ProviderProfileSaveParams,
): Promise<{ profile: ProviderProfile }> {
  return invoke("provider_profile_save", { params });
}

export function deleteProfile(
  projectId: string,
  profileId: string,
): Promise<{ deleted: boolean }> {
  return invoke("provider_profile_delete", { projectId, profileId });
}

export function setProviderKey(keychainRef: string, secret: string): Promise<void> {
  return invoke("provider_key_set", { keychainRef, secret });
}

export function providerKeyStatus(keychainRef: string): Promise<boolean> {
  return invoke("provider_key_status", { keychainRef });
}

export function deleteProviderKey(keychainRef: string): Promise<void> {
  return invoke("provider_key_delete", { keychainRef });
}

export function testProvider(profile: ProviderProfile): Promise<ProviderTestResult> {
  return invoke("provider_test", { params: { profile } });
}

export function listProviderModels(profile: ProviderProfile): Promise<ProviderModelsResult> {
  return invoke("provider_models", { params: { profile } });
}

export function providerChat(params: ProviderChatParams): Promise<ProviderChatResult> {
  return invoke("provider_chat", { params });
}

export function listRoles(projectId: string): Promise<RoleListResult> {
  return providerCall("provider.role.list", { projectId });
}

export function setRole(
  projectId: string,
  role: RoleName,
  providerProfileId: string,
  model: string,
): Promise<RoleAssignmentResult> {
  return providerCall("provider.role.set", { projectId, role, providerProfileId, model });
}

export function deleteRole(projectId: string, role: RoleName): Promise<{ deleted: boolean }> {
  return providerCall("provider.role.delete", { projectId, role });
}

export function providerUsage(projectId: string): Promise<ProviderUsageResult> {
  return providerCall("provider.usage", { projectId });
}

export function providerBudget(projectId: string): Promise<BudgetResult> {
  return providerCall("provider.budget.get", { projectId });
}

export function setProviderBudget(
  projectId: string,
  limitMicros: number,
): Promise<BudgetResult> {
  return providerCall("provider.budget.set", { projectId, limitMicros });
}

export function deleteProviderBudget(projectId: string): Promise<{ deleted: boolean }> {
  return providerCall("provider.budget.delete", { projectId });
}

function agentCall<T>(method: string, params: object): Promise<T> {
  return invoke<T>("agent_call", { method, params: params as Record<string, unknown> });
}

export function agentState(params: AgentProjectParams): Promise<AgentSessionResult> {
  return agentCall("agent.state", params);
}

export function startAgent(params: AgentProjectParams): Promise<AgentSessionResult> {
  return agentCall("agent.start", params);
}

export function resetAgent(params: AgentProjectParams): Promise<AgentSessionResult> {
  return agentCall("agent.reset", params);
}

const agentHandlers = new Map<string, Set<(delta: AgentDelta) => void>>();
/** Fragments arrivés avant l'abonnement de l'écran (course au démarrage du tour). */
const agentBacklog = new Map<string, AgentDelta[]>();
const AGENT_BACKLOG_LIMIT = 512;
let agentListener: Promise<UnlistenFn> | null = null;

function dispatchAgentDelta(delta: AgentDelta): void {
  const handlers = agentHandlers.get(delta.turnId);
  if (handlers && handlers.size > 0) {
    for (const handler of [...handlers]) handler(delta);
    return;
  }
  const buffered = agentBacklog.get(delta.turnId) ?? [];
  if (buffered.length < AGENT_BACKLOG_LIMIT) buffered.push(delta);
  agentBacklog.set(delta.turnId, buffered);
  if (agentBacklog.size > 4) {
    const oldest = agentBacklog.keys().next().value;
    if (oldest !== undefined) agentBacklog.delete(oldest);
  }
}

function ensureAgentListener(): Promise<unknown> {
  if (!ipcAvailable) return Promise.resolve();
  if (agentListener === null) {
    agentListener = listen<AgentDelta>("agent:event", (event) =>
      dispatchAgentDelta(event.payload),
    ).catch((error: unknown) => {
      agentListener = null;
      throw error;
    });
  }
  return agentListener;
}

/** Progression d'un tour d'agent (texte partiel, outils). Aperçu seulement. */
export function onAgentDelta(turnId: string, handler: (delta: AgentDelta) => void): () => void {
  const handlers = agentHandlers.get(turnId) ?? new Set<(delta: AgentDelta) => void>();
  handlers.add(handler);
  agentHandlers.set(turnId, handlers);
  const buffered = agentBacklog.get(turnId);
  agentBacklog.delete(turnId);
  if (buffered) for (const delta of buffered) handler(delta);
  return () => {
    handlers.delete(handler);
    if (handlers.size === 0) agentHandlers.delete(turnId);
  };
}

export async function agentTurn(params: AgentTurnParams): Promise<AgentTurnResult> {
  // L'écoute doit être en place avant que le sidecar n'émette le premier fragment.
  await ensureAgentListener().catch(() => undefined);
  return invoke("agent_turn", { params });
}

export function cancelAgentTurn(params: AgentCancelParams): Promise<AgentCancelResult> {
  return agentCall("agent.cancel", params);
}

export function listAgentPermissions(
  params: AgentProjectParams,
): Promise<AgentPermissionListResult> {
  return agentCall("agent.permission.list", params);
}

export function setAgentPermission(
  params: AgentPermissionSetParams,
): Promise<AgentPermissionSetResult> {
  return agentCall("agent.permission.set", params);
}

export function deleteAgentPermission(
  params: AgentPermissionDeleteParams,
): Promise<AgentPermissionDeleteResult> {
  return agentCall("agent.permission.delete", params);
}

export function agentTrace(params: AgentTraceParams): Promise<AgentTraceResult> {
  return agentCall("agent.trace", params);
}

export function exportAgentTrace(
  params: AgentTraceExportParams,
): Promise<AgentTraceExportResult> {
  return agentCall("agent.trace.export", params);
}

export function agentTools(): Promise<AgentToolsResult> {
  return agentCall("agent.tools", {});
}

function sandboxCall<T>(method: string, params: object): Promise<T> {
  return invoke<T>("sandbox_call", { method, params: params as Record<string, unknown> });
}

export function analyzeSandboxCode(
  params: SandboxAnalyzeParams,
): Promise<SandboxAnalyzeResult> {
  return sandboxCall("sandbox.analyze", params);
}

export function recordSandboxAudit(
  params: SandboxAuditRecordParams,
): Promise<SandboxAuditRecordResult> {
  return sandboxCall("sandbox.audit.record", params);
}

export function listSandboxAudit(
  params: SandboxAuditListParams,
): Promise<SandboxAuditListResult> {
  return sandboxCall("sandbox.audit.list", params);
}

export function exportSandboxAudit(
  params: SandboxAuditExportParams,
): Promise<SandboxAuditExportResult> {
  return sandboxCall("sandbox.audit.export", params);
}

function benchmarkCall<T>(method: string, params: object): Promise<T> {
  return invoke<T>("benchmark_call", { method, params: params as Record<string, unknown> });
}

export function benchmarkLookup(
  params: BenchmarkLookupParams,
): Promise<BenchmarkLookupResult> {
  return benchmarkCall("benchmark.lookup", params);
}

export function listBenchmarkPacks(): Promise<BenchmarkPackListResult> {
  return benchmarkCall("benchmark.pack.list", {});
}

export function importBenchmarkPack(path: string): Promise<BenchmarkPackImportResult> {
  return benchmarkCall("benchmark.pack.import", { path });
}

export type { RoleAssignment, SandboxAnalysis };
