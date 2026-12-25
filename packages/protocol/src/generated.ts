// AUTO-GENERATED FILE — DO NOT EDIT BY HAND.
// Source: packages/protocol/schema/messages.schema.json
// Protocol version: 1.34.0
// Regenerate with: npm run protocol:generate

export const PROTOCOL_VERSION = "1.34.0";

export type RequestId = number | string;

export interface JSONRPCErrorObject {
  code: number;
  message: string;
  data?: unknown;
}

export interface JSONRPCRequest {
  jsonrpc: "2.0";
  id?: RequestId;
  method: string;
  params?: Record<string, unknown>;
}

export interface JSONRPCResponse {
  jsonrpc: "2.0";
  id: RequestId;
  result?: unknown;
  error?: JSONRPCErrorObject;
}

export type MethodName = "ping" | "health" | "log" | "shutdown" | "simulate" | "project.list" | "project.create" | "project.createFromTemplate" | "project.open" | "project.rename" | "project.duplicate" | "project.archive" | "project.restore" | "project.trash" | "project.delete" | "project.export" | "project.import" | "project.size" | "project.data" | "project.brief.save" | "project.scenario.save" | "project.scenario.branch" | "project.scenario.list" | "project.scenario.get" | "project.scenario.rename" | "project.scenario.archive" | "project.scenario.unarchive" | "project.run.list" | "project.run.pin" | "project.run.compare" | "project.version.create" | "project.version.list" | "project.version.restore" | "project.version.delete" | "project.opinion.delete" | "project.simulate" | "template.list" | "report.build" | "report.buildPdf" | "report.buildOffice" | "simulation.start" | "simulation.cancel" | "simulation.surface" | "simulation.goalseek" | "simulation.trajectories" | "simulation.run_params" | "simulation.provenance" | "simulation.explain" | "model.propose" | "integrity.check" | "storage.backup" | "provider.catalog" | "provider.profile.list" | "provider.profile.save" | "provider.profile.delete" | "provider.role.list" | "provider.role.set" | "provider.role.delete" | "provider.test" | "provider.models" | "provider.chat" | "provider.usage" | "provider.budget.get" | "provider.budget.set" | "provider.budget.delete" | "agent.prepare" | "agent.state" | "agent.start" | "agent.reset" | "agent.turn" | "agent.cancel" | "agent.permission.list" | "agent.permission.set" | "agent.permission.delete" | "agent.trace" | "agent.trace.export" | "agent.tools" | "app.setLanguage" | "gateway.message" | "gateway.status" | "gateway.settings.get" | "gateway.settings.set" | "gateway.disconnect" | "gateway.approval.respond" | "gateway.approval.pending" | "gateway.journey.list" | "gateway.journey.stop" | "gateway.permission.list" | "gateway.permission.revoke" | "gateway.permission.set" | "gateway.permission.reset" | "gateway.tools" | "gateway.journal.list" | "gateway.journal.clear" | "benchmark.lookup" | "benchmark.pack.list" | "benchmark.pack.import";

export type NotificationName = "simulate.progress" | "simulation.progress" | "simulation.partial" | "simulation.surface.partial" | "simulation.done" | "simulation.cancelled" | "simulation.error" | "agent.delta" | "gateway.event" | "gateway.approval.request" | "gateway.approval.closed" | "gateway.journey.changed" | "gateway.project.changed";

export interface PingParams {
  echo?: string;
}

export interface PingResult {
  pong: boolean;
  echo?: string;
  timestamp: string;
}

export interface HealthResult {
  status: string;
  sidecarVersion: string;
  protocolVersion: string;
  pid: number;
  python: string;
  droppedMessages?: number;
}

export interface LogParams {
  level: "debug" | "info" | "warn" | "error";
  message: string;
}

export interface LogResult {
  logged: boolean;
}

export interface ShutdownResult {
  ok: boolean;
}

export interface SidecarStatus {
  running: boolean;
  pid?: number;
  error?: string;
}

export interface DistributionSpec {
  kind: "normal" | "lognormal" | "triangular" | "uniform" | "poisson" | "empirical";
  mean?: number;
  std?: number;
  sigma?: number;
  low?: number;
  mode?: number;
  high?: number;
  values?: number[];
  weights?: number[];
}

export interface Hypothesis {
  value: number;
  distribution?: DistributionSpec;
  source?: string;
  confidence?: number;
  min?: number;
  max?: number;
  description?: string;
  provenance?: BenchmarkProvenance;
}

export interface ScenarioEvent {
  id: string;
  type: "supplier_price_rise" | "supply_disruption" | "competitor_entry" | "power_outage" | "fx_shock" | "demand_peak" | "key_customer_loss";
  startMonth: number;
  durationMonths: number;
  target: string;
  mode?: "multiplicative" | "additive";
  magnitude: DistributionSpec;
  probability?: number;
  enabled?: boolean;
}

export interface Scenario {
  schemaVersion?: "1.0.0" | "1.1.0";
  name: string;
  model?: "retail_depot" | "service" | "subscription" | "production";
  currency?: string;
  horizonMonths?: number;
  assumptions?: Record<string, Hypothesis>;
  events?: ScenarioEvent[];
  seasonality?: number[] | null;
  notes?: string;
}

export interface SimulationConfig {
  runs?: number;
  seed?: number;
  batchSize?: number;
  histogramBins?: number;
  monthlyHistogramBins?: number;
  histogramMonth?: number | null;
  includeMonthlyHistograms?: boolean;
}

export interface CashCdfPoint {
  value: number;
  probability: number;
}

export interface Metrics {
  meanProfit: number;
  medianProfit: number;
  stdProfit: number;
  minProfit: number;
  maxProfit: number;
  p10: number;
  p50: number;
  p90: number;
  lossProbability: number;
  profitPositiveProbability: number;
  meanRevenue: number;
  meanCosts: number;
  meanTax: number;
  meanCashEnd: number;
  meanUnitsSold: number;
  meanUnitsLost: number | null;
  meanStockoutMonths: number | null;
  meanEndStock: number | null;
  meanInventoryValue: number | null;
  meanProfitMargin: number;
  cashNegativeProbability?: number;
  meanMinCash?: number;
  minCashP10?: number;
  minCashP50?: number;
  minCashP90?: number;
  financingNeedP50?: number;
  financingNeedP90?: number;
  breakEvenProbability?: number;
  medianBreakEvenMonth?: number | null;
  minCashCdf?: CashCdfPoint[] | null;
  meanUnmetDemand?: number | null;
  meanOccupancy?: number | null;
  meanCapacityMonthly?: number | null;
  meanAcquisitionCosts?: number | null;
  meanLoanBalanceEnd?: number | null;
  meanReceivablesEnd?: number | null;
  meanPayablesEnd?: number | null;
}

export interface HistogramBin {
  lower: number;
  upper: number;
  count: number;
  probability: number;
}

export interface Histogram {
  bins: HistogramBin[];
}

export interface MonthlyAverage {
  index: number;
  month: number;
  meanRevenue: number;
  meanProfit: number;
  meanDemand: number;
  meanUnitsSold: number;
  meanStockEnd: number | null;
  stockoutProbability: number | null;
  profitP10?: number | null;
  profitP50?: number | null;
  profitP90?: number | null;
  cashP10?: number | null;
  cashP50?: number | null;
  cashP90?: number | null;
  clientsP10?: number | null;
  clientsP50?: number | null;
  clientsP90?: number | null;
  recurringRevenueP10?: number | null;
  recurringRevenueP50?: number | null;
  recurringRevenueP90?: number | null;
  breakEvenProbability?: number | null;
  profitHistogram?: HistogramBin[] | null;
  cashHistogram?: HistogramBin[] | null;
}

export interface MonthlyAverages {
  values: MonthlyAverage[];
}

export interface SensitivityEntry {
  hypothesis: string;
  correlation: number;
  contribution: number;
}

export interface ConvergenceState {
  converged: boolean;
  stability: number;
  maxRelativeChange: number;
  stableBlocks: number;
}

export interface BreakEven {
  monthlyFixedCosts: number;
  unitMargin: number;
  breakEvenUnitsMonthly: number | null;
  breakEvenRevenueMonthly: number | null;
  clientLifetimeMonths?: number | null;
  acquisitionPaybackMonths?: number | null;
}

export interface SimulationResult {
  runId: string;
  engineVersion: string;
  scenarioName: string;
  model: string;
  currency: string;
  horizonMonths: number;
  runs: number;
  runsRetained?: number;
  seed: number;
  durationMs: number;
  metrics: Metrics;
  histogram: Histogram;
  monthly: MonthlyAverages;
  sensitivity: SensitivityEntry[];
  breakEven: BreakEven;
  approximations?: string[] | null;
  quality?: "draft" | "final" | null;
  convergence?: ConvergenceState | null;
}

export interface SimulateParams {
  scenario: Scenario;
  config?: SimulationConfig;
  progress?: boolean;
}

export interface SimulateProgressParams {
  progress: number;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  currency: string;
  sector?: string | null;
  status: "active" | "archived" | "trashed";
  createdAt: string;
  updatedAt: string;
  schemaVersion: number;
  engineVersion?: string | null;
  metadata: Record<string, unknown>;
  deletedAt?: string | null;
}

export interface ProjectListParams {
  includeArchived?: boolean;
  includeTrashed?: boolean;
}

export interface ProjectCreateParams {
  name: string;
  description?: string;
  currency: string;
  sector?: string | null;
}

export interface ProjectIdParams {
  projectId: string;
}

export interface TemplateSummary {
  id: string;
  name: string;
  description: string;
  currency: string;
  sector: string | null;
  horizonMonths: number;
  seed: number;
  sources: Record<string, unknown>[];
  branchCount: number;
}

export interface TemplateListResult {
  templates: TemplateSummary[];
  errors: string[];
}

export interface ProjectCreateFromTemplateParams {
  templateId: string;
  name?: string;
  currency?: string;
}

export interface ProjectCreateFromTemplateResult {
  project: Project;
  scenario: ScenarioRecord;
  branches: ScenarioRecord[];
  seed: number;
  version: ScenarioVersionRef;
  templateId: string;
  importedAt: string;
}

export interface ReportBuildParams {
  projectId: string;
  runId?: string;
  generatedAt?: string;
}

export interface ReportBuildResult {
  format: "markdown";
  content: string;
  filename: string;
  generatedAt: string;
  runId: string;
  seed: number | null;
  engineVersion: string;
}

export interface ReportPdfResult {
  format: "pdf";
  contentBase64: string;
  byteLength: number;
  filename: string;
  generatedAt: string;
  runId: string;
  seed: number | null;
  engineVersion: string;
}

export type ReportOfficeFormat = "xlsx" | "pptx";

export interface ReportOfficeParams {
  projectId: string;
  format: ReportOfficeFormat;
  runId?: string;
  generatedAt?: string;
}

export interface ReportOfficeResult {
  format: ReportOfficeFormat;
  contentBase64: string;
  byteLength: number;
  filename: string;
  generatedAt: string;
  runId: string;
  seed: number | null;
  engineVersion: string;
}

export interface ProjectRenameParams {
  projectId: string;
  name: string;
}

export interface ProjectDuplicateParams {
  projectId: string;
  name?: string;
}

export interface ProjectExportParams {
  projectId: string;
  destination: string;
}

export interface ProjectImportParams {
  source: string;
  name?: string;
}

export interface ProjectResult {
  project: Project;
}

export interface ProjectListResult {
  projects: Project[];
}

export interface ProjectDeleteResult {
  deleted: boolean;
}

export interface ProjectExportResult {
  path: string;
  checksum: string;
  bytes: number;
}

export interface ProjectSizeResult {
  databaseBytes: number;
  resultsBytes: number;
  totalBytes: number;
}

export interface IntegrityCheckResult {
  ok: boolean;
  message: string;
}

export interface BriefRecord {
  id: string;
  projectId: string;
  version: number;
  content: Record<string, unknown>;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScenarioRecord {
  id: string;
  projectId: string;
  name: string;
  model: string;
  scenario: Scenario;
  parentId?: string | null;
  branchLabel?: string | null;
  version?: number;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
}

export interface SimulationRunRecord {
  id: string;
  projectId: string;
  scenarioId: string | null;
  engineVersion: string;
  seed: number | null;
  runs: number;
  durationMs: number | null;
  summary: Record<string, unknown>;
  result: SimulationResult | null;
  createdAt: string;
}

export interface ProjectDataParams {
  projectId: string;
}

export interface ProjectDataResult {
  projectId: string;
  brief: BriefRecord | null;
  scenario: ScenarioRecord | null;
  run: SimulationRunRecord | null;
  opinions?: OpinionRecord[];
}

export interface ProjectBriefSaveParams {
  projectId: string;
  content: Record<string, unknown>;
  status?: "draft" | "validated";
}

export interface ProjectBriefSaveResult {
  brief: BriefRecord;
}

export interface ProjectScenarioSaveParams {
  projectId: string;
  name: string;
  model?: string;
  scenario: Scenario;
  scenarioId?: string;
}

export interface ProjectScenarioSaveResult {
  scenario: ScenarioRecord;
}

export interface ProjectScenarioBranchParams {
  projectId: string;
  scenarioId: string;
  label: string;
  name?: string;
  scenario?: Scenario;
}

export interface ProjectScenarioBranchResult {
  scenario: ScenarioRecord;
}

export interface BranchRef {
  scenarioId: string;
  name: string;
  branchLabel: string | null;
  parentId: string | null;
  updatedAt: string;
  archivedAt: string | null;
  lastFinalRunId: string | null;
  seed: number | null;
}

export interface ProjectScenarioListParams {
  projectId: string;
  includeArchived?: boolean;
}

export interface ProjectScenarioListResult {
  branches: BranchRef[];
}

export interface ProjectScenarioGetParams {
  projectId: string;
  scenarioId: string;
}

export interface ProjectScenarioGetResult {
  scenario: ScenarioRecord;
}

export interface ProjectScenarioRenameParams {
  projectId: string;
  scenarioId: string;
  name: string;
  branchLabel?: string | null;
}

export interface ProjectScenarioRenameResult {
  scenario: ScenarioRecord;
}

export interface ProjectScenarioArchiveParams {
  projectId: string;
  scenarioId: string;
  confirmPinned?: boolean;
}

export interface ProjectScenarioArchiveResult {
  scenario: ScenarioRecord;
  archived: boolean;
  pinnedRuns: number;
}

export interface ProjectScenarioUnarchiveParams {
  projectId: string;
  scenarioId: string;
}

export interface ProjectScenarioUnarchiveResult {
  scenario: ScenarioRecord;
}

export interface RunRef {
  id: string;
  scenarioId: string | null;
  seed: number | null;
  engineVersion: string;
  runs: number;
  pinned: boolean;
  createdAt: string;
  summary: Record<string, unknown>;
}

export interface ProjectRunListParams {
  projectId: string;
  scenarioId?: string;
  seed?: number;
  limit?: number;
}

export interface ProjectRunListResult {
  runs: RunRef[];
}

export interface ProjectRunPinParams {
  projectId: string;
  runId: string;
  pinned: boolean;
}

export interface ProjectRunPinResult {
  run: RunRef;
}

export interface RunComparison {
  id: string;
  scenarioId: string | null;
  seed: number | null;
  engineVersion: string;
  result: SimulationResult;
}

export interface ProjectRunCompareParams {
  projectId: string;
  runIds: string[];
}

export interface ProjectRunCompareResult {
  runs: RunComparison[];
  sameSeed: boolean;
  sameEngineVersion: boolean;
}

export interface ScenarioVersionRef {
  id: string;
  projectId: string;
  scenarioId: string | null;
  label: string;
  seed: number | null;
  engineVersion: string | null;
  createdAt: string;
}

export interface ProjectVersionCreateParams {
  projectId: string;
  label: string;
  scenarioId?: string;
  seed?: number;
}

export interface ProjectVersionCreateResult {
  version: ScenarioVersionRef;
}

export interface ProjectVersionListParams {
  projectId: string;
}

export interface ProjectVersionListResult {
  versions: ScenarioVersionRef[];
}

export interface ProjectVersionRestoreParams {
  projectId: string;
  versionId: string;
  label?: string;
}

export interface ProjectVersionRestoreResult {
  scenario: ScenarioRecord;
}

export interface ProjectVersionDeleteParams {
  projectId: string;
  versionId: string;
}

export interface OpinionContent {
  actor: "client" | "banker" | "competitor";
  summary: string;
  objections: string[];
  questions: string[];
  toTest: string[];
}

export interface OpinionRecord {
  id: string;
  author: string;
  content: OpinionContent;
  runId: string | null;
  seed: number | null;
  engineVersion: string | null;
  createdAt: string;
}

export interface ProjectOpinionDeleteParams {
  projectId: string;
  opinionId: string;
}

export interface ProjectOpinionDeleteResult {
  deleted: boolean;
}

export interface ProjectVersionDeleteResult {
  deleted: boolean;
}

export interface ProjectSimulateParams {
  projectId: string;
  scenario?: Scenario;
  config?: SimulationConfig;
  progress?: boolean;
}

export interface ProjectSimulateResult {
  run: SimulationRunRecord;
  scenario: ScenarioRecord;
  result: SimulationResult;
}

export type SimulationQuality = "draft" | "final";

export interface SimulationStartParams {
  projectId: string;
  scenario: Scenario;
  config?: SimulationConfig;
  quality: SimulationQuality;
  seed: number;
  runToken?: string;
  scenarioId?: string;
}

export interface SimulationStartResult {
  runId: string;
  accepted: boolean;
  replacedRunId?: string;
}

export interface SimulationCancelParams {
  runId?: string;
  jobId?: string;
}

export interface SimulationCancelResult {
  cancelled: boolean;
}

export interface PartialAggregates {
  completedRuns: number;
  totalRuns: number;
  metrics: Metrics;
  histogram: Histogram;
  monthly: MonthlyAverages;
  convergence: ConvergenceState;
}

export interface SimulationProgress {
  runId: string;
  completedRuns: number;
  totalRuns: number;
  fraction: number;
  block: number;
  convergence: ConvergenceState;
}

export interface SimulationPartial {
  runId: string;
  seq: number;
  aggregates: PartialAggregates;
}

export interface SimulationDone {
  runId: string;
  seq: number;
  result: SimulationResult;
  persisted: boolean;
}

export interface SimulationCancelled {
  runId: string;
  reason: "simulation_cancelled" | "simulation_superseded" | "shutdown";
}

export interface SimulationError {
  runId: string;
  code: "simulation_invalid" | "simulation_busy" | "simulation_cancelled" | "simulation_superseded" | "simulation_failed" | "run_not_found";
  message: string;
  retryable: boolean;
}

export interface SurfaceAxis {
  key: string;
  minimum: number;
  maximum: number;
  scale?: "linear";
}

export type SurfaceMetric = "profit_p50" | "profit_p10" | "profit_p90" | "break_even_months_p50" | "financing_need_p90" | "loss_probability";

export interface SurfaceResult {
  xValues: number[];
  yValues: number[];
  zP50: number[][];
  zP10?: number[][] | null;
  zP90?: number[][] | null;
  current: number[];
  metric: SurfaceMetric;
  runs: number;
  seed: number;
  grid: number[];
  cost: number;
  durationMs: number;
}

export type GoalComparator = ">=" | "<=";

export interface GoalObjective {
  metric: SurfaceMetric;
  comparator: GoalComparator;
  target: number;
  tolerance?: number;
}

export interface GoalLever {
  key: string;
  minimum: number;
  maximum: number;
}

export interface GoalTraceEntry {
  point: Record<string, number>;
  value: number;
  feasible: boolean;
}

export interface GoalSeekResult {
  feasible: boolean;
  best: Record<string, number>;
  achieved: number;
  target: number;
  gap: number;
  evaluations: number;
  trace: GoalTraceEntry[];
  budgetExhausted: boolean;
  message: string;
  metric: SurfaceMetric;
  comparator: GoalComparator;
  quality?: SimulationQuality | null;
}

export interface SurfacePartial {
  jobId: string;
  seq: number;
  rowIndex: number;
  values: number[];
  p10?: number[];
  p90?: number[];
  completedPoints: number;
  totalPoints: number;
}

export interface AnalysisProgress {
  jobId: string;
  kind: "surface" | "goalseek";
  completed: number;
  total: number;
  fraction: number;
}

export interface AnalysisDone {
  jobId: string;
  kind: "surface" | "goalseek";
  result: SurfaceResult | GoalSeekResult;
}

export interface AnalysisCancelled {
  jobId: string;
  kind: "surface" | "goalseek";
  reason: "analysis_cancelled" | "analysis_superseded" | "shutdown";
}

export interface AnalysisError {
  jobId: string;
  kind: "surface" | "goalseek";
  code: "analysis_invalid" | "analysis_busy" | "analysis_cancelled" | "analysis_superseded" | "analysis_failed" | "job_not_found";
  message: string;
  retryable: boolean;
}

export interface SimulationSurfaceParams {
  projectId: string;
  scenario: Scenario;
  config?: SimulationConfig;
  axisX: SurfaceAxis;
  axisY: SurfaceAxis;
  metric?: SurfaceMetric;
  grid?: number[];
  runs?: number;
  seed?: number;
  quality?: SimulationQuality;
  runToken?: string;
}

export interface SimulationGoalSeekParams {
  projectId: string;
  scenario: Scenario;
  config?: SimulationConfig;
  objective: GoalObjective;
  levers: GoalLever[];
  locked?: string[];
  maxEvaluations?: number;
  runs?: number;
  seed?: number;
  confirmQuality?: SimulationQuality | null;
  confirmRuns?: number;
  runToken?: string;
}

export interface AnalysisJobAccepted {
  jobId: string;
  accepted: boolean;
  replacedJobId?: string;
}

export interface BackupParams {
  destination?: string;
}

export interface BackupResult {
  path: string;
}

export type ProviderId = string;

export interface ProviderCatalogEntry {
  id: string;
  label: string;
  kind: string;
  baseUrl?: string | null;
  requiresKey: boolean;
  defaultModel?: string | null;
  capabilitiesVersion: string;
}

export interface ProviderCatalogResult {
  providers: ProviderCatalogEntry[];
  capabilitiesVersion: string;
}

export interface ProviderCapabilities {
  contextWindow?: number | null;
  nativeTools: boolean;
  nativeStructuredOutput: boolean;
  reasoning: boolean;
  vision: boolean;
  inputPricePerMillion?: number | null;
  outputPricePerMillion?: number | null;
  currency?: string;
  source?: string;
  version?: string;
}

export interface ProviderModelInfo {
  id: string;
  name?: string | null;
  capabilities: ProviderCapabilities;
}

export interface ProviderProfile {
  id: string;
  projectId: string;
  name: string;
  provider: string;
  baseUrl?: string | null;
  model?: string | null;
  keychainRef?: string | null;
  capabilities: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderProfileListParams {
  projectId: string;
}

export interface ProviderProfileListResult {
  profiles: ProviderProfile[];
}

export interface ProviderProfileSaveParams {
  projectId: string;
  name: string;
  provider: string;
  baseUrl?: string | null;
  model?: string | null;
  keychainRef?: string | null;
  capabilities?: Record<string, unknown>;
}

export interface ProviderProfileDeleteParams {
  profileId: string;
}

export interface ProviderProfileResult {
  profile: ProviderProfile;
}

export interface ProviderDeleteResult {
  deleted: boolean;
}

export type RoleName = "interviewer" | "modeler" | "narrator" | "delegate" | "coder";

export interface RoleAssignment {
  id: string;
  projectId: string;
  role: RoleName;
  providerProfileId: string;
  model: string;
  createdAt: string;
  updatedAt: string;
}

export interface RoleListParams {
  projectId: string;
}

export interface RoleListResult {
  assignments: RoleAssignment[];
}

export interface RoleSetParams {
  projectId: string;
  role: RoleName;
  providerProfileId: string;
  model: string;
}

export interface RoleDeleteParams {
  projectId: string;
  role: RoleName;
}

export interface RoleAssignmentResult {
  assignment: RoleAssignment;
}

export interface ChatMessageInput {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  name?: string | null;
  toolCallId?: string | null;
  toolCalls?: ProviderToolCall[];
}

export interface ProviderToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ProviderToolDefinition {
  name: string;
  description?: string;
  parameters?: Record<string, unknown>;
}

export interface ProviderChatRequest {
  model: string;
  messages: ChatMessageInput[];
  temperature?: number;
  maxTokens?: number | null;
  tools?: ProviderToolDefinition[];
  responseFormat?: "text" | "json";
}

export interface ProviderChatParams {
  projectId: string;
  profile: ProviderProfile;
  apiKey?: string | null;
  request: ProviderChatRequest;
}

export interface ProviderTokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  costMicros: number;
  currency: string;
}

export interface ProviderFallback {
  provider: string;
  reason: string;
}

export interface ProviderChatResult {
  text: string;
  reasoning?: string;
  toolCalls: ProviderToolCall[];
  usage: ProviderTokenUsage;
  provider: string;
  model: string;
  finishReason?: string | null;
  fallbacks?: ProviderFallback[];
  budget?: BudgetResult;
}

export interface ProviderTestParams {
  profile: ProviderProfile;
  apiKey?: string | null;
}

export interface ProviderTestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
  models: ProviderModelInfo[];
}

export interface ProviderModelsParams {
  profile: ProviderProfile;
  apiKey?: string | null;
}

export interface ProviderModelsResult {
  models: ProviderModelInfo[];
}

export interface ProviderUsageParams {
  projectId: string;
}

export interface ProviderUsageEntry {
  id: string;
  providerProfileId?: string | null;
  kind: string;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface ProviderUsageResult {
  entries: ProviderUsageEntry[];
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
}

export interface BudgetParams {
  projectId: string;
}

export interface BudgetSetParams {
  projectId: string;
  limitMicros: number;
}

export interface BudgetResult {
  projectId: string;
  limitMicros: number;
  spentMicros: number;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export type AgentStateName = "idea" | "interviewing" | "brief_draft" | "brief_validated" | "hypotheses_set" | "simulating" | "results_ready" | "narrating" | "done";

export type AgentPermissionMode = "allow" | "ask" | "deny";

export type AgentTurnStatus = "text" | "permission_required" | "requires_review" | "permission_denied" | "tool_error" | "max_iterations";

export type AgentDeltaKind = "text" | "iteration" | "tool_start" | "tool_end";

export interface AgentDelta {
  projectId: string;
  turnId: string;
  kind: AgentDeltaKind;
  text?: string;
  tool?: string;
  ok?: boolean;
}

export interface GatewayMessageParams {
  connectionId: string;
  client?: string;
  message: Record<string, unknown>;
}

export interface GatewayMessageResult {
  reply: Record<string, unknown> | null;
}

export interface GatewaySettings {
  enabled: boolean;
}

export type GatewaySettingsGetParams = Record<string, unknown>;

export type GatewayStatusParams = Record<string, unknown>;

export interface GatewayStatusResult {
  enabled: boolean;
  catalogVersion: string;
  toolCount: number;
  mcpVersions: string[];
}

export interface GatewayDisconnectParams {
  connectionId: string;
}

export interface GatewayDisconnectResult {
  cancelled: number;
}

export interface GatewayEventParams {
  connectionId: string;
  message: Record<string, unknown>;
}

export interface GatewayToolRunSimulationInput {
  projectId: string;
  scenarioId?: string;
  quality?: "draft" | "final";
  seed?: number;
}

export interface GatewayToolCompareRunsInput {
  projectId: string;
  runIdA: string;
  runIdB: string;
}

export interface GatewayToolGoalSeekInput {
  projectId: string;
  scenarioId?: string;
  metric: "profit_p50" | "profit_p10" | "profit_p90" | "break_even_months_p50" | "financing_need_p90" | "loss_probability";
  comparator: ">=" | "<=";
  target: number;
  lever: { key: string; minimum: number; maximum: number };
  maxEvaluations?: number;
}

export interface GatewayToolSensitivityInput {
  projectId: string;
  scenarioId?: string;
  metric: "profit_p50" | "profit_p10" | "profit_p90" | "break_even_months_p50" | "financing_need_p90" | "loss_probability";
  axisX: { key: string; minimum: number; maximum: number };
  axisY: { key: string; minimum: number; maximum: number };
  grid?: number;
  runs?: number;
}

export interface GatewayToolProposeHypothesesInput {
  projectId: string;
  scenarioId?: string;
  model?: "retail_depot" | "service" | "subscription" | "production";
  modelReason?: string;
  modelAlternative?: "retail_depot" | "service" | "subscription" | "production";
  changes: Record<string, { value: number; min?: number; max?: number; distribution?: Record<string, unknown>; certain?: boolean; confidence?: number; source?: string; description?: string }>;
}

export interface GatewayToolProposeEventsInput {
  projectId: string;
  scenarioId?: string;
  add?: { id: string; type: "supplier_price_rise" | "supply_disruption" | "competitor_entry" | "power_outage" | "fx_shock" | "demand_peak" | "key_customer_loss"; startMonth: number; durationMonths: number; target: string; mode?: "multiplicative" | "additive"; magnitude: Record<string, unknown>; probability?: number; enabled?: boolean }[];
  remove?: string[];
}

export interface GatewayToolCreateProjectFromTemplateInput {
  templateId: string;
  name?: string;
}

export interface GatewayToolCreateProjectInput {
  name: string;
  currency: string;
  description?: string;
  sector?: string;
}

export interface GatewayToolProposeOpinionsInput {
  projectId: string;
  runId?: string;
  opinions: { actor: "client" | "banker" | "competitor"; summary: string; objections: string[]; questions?: string[]; toTest?: string[] }[];
}

export interface GatewayToolProposeBriefInput {
  projectId: string;
  problem?: string;
  customer?: string;
  valueProposition?: string;
  revenueModel?: string;
  costStructure?: string;
  geography?: string;
  competitors?: string;
  constraints?: string;
  notes?: string;
  keyAssumptions?: string[];
  currency?: string;
  horizonMonths?: number;
}

export interface GatewayToolExportReportInput {
  projectId: string;
  format?: "markdown" | "pdf" | "xlsx" | "pptx";
  runId?: string;
}

export interface GatewayApprovalRequestParams {
  approvalId: string;
  client: string;
  tool: string;
  kind: "scenario" | "project" | "brief" | "opinions" | "export";
  title: string;
  expiresInMs: number;
  journeyAvailable?: boolean;
  projectId?: string;
  projectName?: string;
  modelChoice?: { model: "retail_depot" | "service" | "subscription" | "production"; reason: string; alternative?: "retail_depot" | "service" | "subscription" | "production" };
  sourceBranch?: string;
  branchLabel?: string;
  before?: Scenario;
  after?: Scenario;
  briefBefore?: Record<string, unknown>;
  briefWasValidated?: boolean;
  briefAfter?: Record<string, unknown>;
  opinions?: OpinionContent[];
  description?: string;
  currency?: string;
  sector?: string;
  templateId?: string;
  templateName?: string;
  format?: "markdown" | "pdf" | "xlsx" | "pptx";
  runId?: string;
}

export interface GatewayApprovalClosedParams {
  approvalId: string;
  reason: "accepted" | "refused" | "timeout" | "cancelled" | "failed";
}

export interface GatewayProjectChangedParams {
  projectId: string;
  change: "run" | "scenario" | "brief" | "opinions" | "project";
  client: string;
  scenarioId?: string;
  runId?: string;
}

export interface GatewayApprovalRespondParams {
  approvalId: string;
  decision: "accept" | "refuse" | "failed";
  remember?: boolean;
  journey?: boolean;
  model?: "retail_depot" | "service" | "subscription" | "production";
}

export interface GatewayJourney {
  journeyId: string;
  client: string;
  projectId: string;
  projectName: string;
  remainingMs: number;
  writesLeft: number;
}

export interface GatewayJourneyListResult {
  journeys: GatewayJourney[];
}

export interface AppSetLanguageParams {
  language: AppLanguage;
}

export interface AppSetLanguageResult {
  language: AppLanguage;
}

export type AppLanguage = "en" | "es" | "fr" | "de" | "pt-BR";

export interface GatewayJourneyStopParams {
  journeyId?: string;
}

export interface GatewayJourneyStopResult {
  stopped: number;
}

export interface GatewayApprovalRespondResult {
  recorded: boolean;
}

export interface GatewayApprovalPendingResult {
  requests: GatewayApprovalRequestParams[];
}

export interface GatewayPermissionEntry {
  client: string;
  tool: string;
  decision: "allow" | "ask" | "deny";
  updatedAt: string;
}

export interface GatewayPermissionListResult {
  permissions: GatewayPermissionEntry[];
}

export interface GatewayPermissionRevokeParams {
  client: string;
  tool: string;
}

export interface GatewayPermissionRevokeResult {
  revoked: boolean;
}

export interface GatewayPermissionSetParams {
  client: string;
  tool: string;
  decision: "allow" | "ask" | "deny";
}

export interface GatewayPermissionResetResult {
  reset: number;
}

export interface GatewayToolEntry {
  name: string;
  title: string;
  readOnly: boolean;
  approval: boolean;
  defaultPermission: "allow" | "ask" | "deny";
  rule?: "allow" | "ask" | "deny" | null;
}

export interface GatewayToolsResult {
  tools: GatewayToolEntry[];
}

export interface GatewayJournalListParams {
  limit?: number;
  client?: string;
}

export interface GatewayJournalEntry {
  at: string;
  client: string;
  tool: string;
  decision: string;
  outcome: string;
  durationMs: number;
}

export interface GatewayJournalListResult {
  entries: GatewayJournalEntry[];
  clients: string[];
}

export interface GatewayJournalClearResult {
  cleared: number;
}

export interface GatewayToolListProjectsInput {
  cursor?: string;
  limit?: number;
  includeArchived?: boolean;
}

export interface GatewayToolGetProjectInput {
  projectId: string;
}

export interface GatewayToolListScenariosInput {
  projectId: string;
  includeArchived?: boolean;
}

export interface GatewayToolListRunsInput {
  projectId: string;
  scenarioId?: string;
  cursor?: string;
  limit?: number;
}

export interface GatewayToolGetResultsInput {
  projectId: string;
  runId?: string;
}

export interface GatewayToolGetProvenanceInput {
  projectId: string;
  runId: string;
  metric: string;
  month?: number;
}

export interface GatewayToolLookupBenchmarkInput {
  indicator: string;
  country?: string;
  region?: string;
  sector?: string;
  subsector?: string;
  asOf?: string;
}

export type GatewayToolListModelsInput = Record<string, unknown>;

export interface GatewayToolGetRoleGuideInput {
  role: "interviewer" | "modeler" | "narrator" | "client" | "banker" | "competitor";
}

export type GatewayToolListTemplatesInput = Record<string, unknown>;

export interface AgentCancelParams {
  projectId: string;
  turnId?: string;
}

export interface AgentCancelResult {
  cancelled: boolean;
}

export interface AgentSession {
  id?: string | null;
  projectId: string;
  state: AgentStateName;
  role: RoleName;
  thread: ChatMessageInput[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AgentProjectParams {
  projectId: string;
}

export interface AgentSessionResult {
  session: AgentSession;
}

export interface AgentPrepareParams {
  projectId: string;
  role?: RoleName;
}

export interface AgentPrepareResult {
  role: RoleName;
  model: string;
  profile: ProviderProfile;
  state: AgentStateName;
}

export interface AgentPendingPermission {
  tool: string;
  callId: string;
  decision: AgentPermissionMode;
  reason: string;
  once?: boolean;
}

export interface AgentToolEvent {
  callId: string;
  tool: string;
  ok: boolean;
  result?: unknown;
  error?: Record<string, unknown> | null;
  requiresReview: boolean;
}

export interface AgentTurnParams {
  projectId: string;
  profile?: ProviderProfile;
  apiKey?: string | null;
  role?: RoleName;
  message?: string | null;
  approvals?: string[];
  maxIterations?: number;
  exportPath?: string | null;
  turnId?: string;
}

export interface AgentTurnResult {
  status: AgentTurnStatus;
  role: RoleName;
  state: AgentStateName;
  text: string;
  pendingPermissions: AgentPendingPermission[];
  toolEvents: AgentToolEvent[];
  usage: Record<string, unknown>;
  budget: BudgetResult;
  session: AgentSession;
  projectId: string;
}

export interface AgentPermission {
  id: string;
  projectId: string;
  tool: string;
  scope: string;
  decision: AgentPermissionMode;
  createdAt: string;
  updatedAt: string;
}

export interface AgentPermissionEvent {
  id: string;
  projectId: string;
  tool: string;
  scope: string;
  decision: AgentPermissionMode;
  reason?: string | null;
  actor: "agent" | "user" | "system";
  createdAt: string;
}

export interface AgentPermissionListResult {
  permissions: AgentPermission[];
  defaults: Record<string, unknown>;
  alwaysAsk: string[];
  events: AgentPermissionEvent[];
}

export interface AgentPermissionSetParams {
  projectId: string;
  tool: string;
  scope?: string;
  decision: AgentPermissionMode;
  reason?: string | null;
}

export interface AgentPermissionSetResult {
  permission: AgentPermission;
  permissions: AgentPermission[];
  defaults: Record<string, unknown>;
  alwaysAsk: string[];
  events: AgentPermissionEvent[];
}

export interface AgentPermissionDeleteParams {
  projectId: string;
  tool: string;
  scope?: string;
}

export interface AgentPermissionDeleteResult {
  deleted: boolean;
  permissions: AgentPermission[];
  defaults: Record<string, unknown>;
  alwaysAsk: string[];
  events: AgentPermissionEvent[];
}

export interface AgentTraceParams {
  projectId: string;
  limit?: number;
}

export interface AgentTraceEntry {
  id: string;
  projectId: string;
  sessionId?: string | null;
  turn: number;
  event: Record<string, unknown>;
  createdAt: string;
}

export interface AgentTraceResult {
  events: AgentTraceEntry[];
  count: number;
}

export interface AgentTraceExportParams {
  projectId: string;
  destination: string;
}

export interface AgentTraceExportResult {
  path: string;
  count: number;
}

export interface AgentToolInfo {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  defaultPermission: AgentPermissionMode;
  alwaysAsk: boolean;
}

export interface AgentToolsResult {
  tools: AgentToolInfo[];
}

export interface SandboxIssue {
  code: string;
  message: string;
  line: number | null;
  column: number | null;
  severity: "error" | "warning";
}

export interface SandboxLimits {
  timeoutMs: number;
  workerStartTimeoutMs: number;
  memoryBytes: number;
  maxCodeBytes: number;
  maxInputBytes: number;
  maxOutputBytes: number;
  maxLogBytes: number;
}

export interface SandboxAnalysis {
  ok: boolean;
  codeHash: string;
  issues: SandboxIssue[];
  allowedImports: string[];
  limits: SandboxLimits;
}

export interface SandboxAnalyzeParams {
  code: string;
}

export interface SandboxAnalyzeResult {
  analysis: SandboxAnalysis;
}

export type SandboxDecision = "approved" | "rejected";

export type SandboxStatus = "succeeded" | "failed" | "timeout" | "cancelled" | "rejected";

export interface SandboxAuditRecord {
  id: string;
  projectId: string;
  code: string;
  codeHash: string;
  purpose: string;
  decision: SandboxDecision;
  status: SandboxStatus;
  analysis: SandboxAnalysis;
  result: Record<string, unknown> | null;
  error: string | null;
  durationMs: number | null;
  createdAt: string;
}

export interface SandboxAuditRecordParams {
  projectId: string;
  code: string;
  codeHash: string;
  purpose?: string;
  decision: SandboxDecision;
  status: SandboxStatus;
  result?: Record<string, unknown> | null;
  error?: string | null;
  durationMs?: number | null;
}

export interface SandboxAuditRecordResult {
  record: SandboxAuditRecord;
}

export interface SandboxAuditListParams {
  projectId: string;
  limit?: number;
}

export interface SandboxAuditListResult {
  records: SandboxAuditRecord[];
  count: number;
}

export interface SandboxAuditExportParams {
  projectId: string;
}

export interface SandboxAuditExportResult {
  path: string;
  count: number;
}

export type BenchmarkReliability = "official" | "study" | "field" | "estimate";

export type BenchmarkFreshness = "fresh" | "aging" | "stale";

export type BenchmarkFallback = "none" | "country" | "regional" | "global";

export interface BenchmarkProvenance {
  kind: "benchmark" | "user";
  label: string;
  indicator?: string;
  source?: string;
  sourceUrl?: string;
  sourceDate?: string;
  reliability?: BenchmarkReliability;
  freshness?: BenchmarkFreshness;
  packId?: string;
  packVersion?: string;
  packPublishedAt?: string;
  keyId?: string;
  checksum?: string;
  fallback?: BenchmarkFallback;
  conflicts?: number;
}

export interface BenchmarkRecord {
  indicator: string;
  value: number;
  unit: string;
  currency: string;
  country: string;
  region?: string | null;
  regionGroup?: string | null;
  sector: string;
  subsector?: string | null;
  source: string;
  sourceUrl: string;
  sourceDate: string;
  reliability: BenchmarkReliability;
  freshness: BenchmarkFreshness;
  min?: number | null;
  max?: number | null;
  notes?: string | null;
  packId: string;
  packVersion: string;
  packPublishedAt: string;
  keyId: string;
  checksum: string;
  fallback: BenchmarkFallback;
  conflicts: number;
}

export interface BenchmarkLookupParams {
  indicator: string;
  country?: string | null;
  region?: string | null;
  place?: string | null;
  sector?: string | null;
  subsector?: string | null;
  asOf?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  allowFallback?: boolean;
}

export interface BenchmarkLookupResult {
  found: boolean;
  record?: BenchmarkRecord | null;
  reason?: string | null;
}

export interface BenchmarkPackInfo {
  packId: string;
  name: string;
  version: string;
  publishedAt: string;
  country: string;
  region?: string | null;
  currency: string;
  sector: string;
  subsector?: string | null;
  valueCount: number;
  checksum: string;
  keyId: string;
  status: "verified" | "invalid" | "unverified";
  source: "bundled" | "user" | "imported";
  path?: string | null;
  error?: string | null;
}

export type BenchmarkPackListParams = Record<string, unknown>;

export interface BenchmarkPackListResult {
  packs: BenchmarkPackInfo[];
  errors: string[];
}

export interface BenchmarkPackImportParams {
  path: string;
}

export interface BenchmarkPackImportResult {
  pack: BenchmarkPackInfo;
  replaced?: boolean;
}

export interface Trajectory {
  index: number;
  profitMonthly: number[];
  cashMonthly: number[];
  revenueMonthly: number[];
}

export interface SimulationTrajectoriesParams {
  runId: string;
  count?: number;
  indices?: number[];
}

export interface SimulationTrajectoriesResult {
  runId: string;
  seed: number;
  engineVersion: string;
  runs: number;
  runsRetained: number;
  horizonMonths: number;
  currency: string;
  truncated: boolean;
  trajectories: Trajectory[];
}

export interface SimulationRunParamsParams {
  runId: string;
  index: number;
}

export interface SimulationRunParamsResult {
  runId: string;
  index: number;
  seed: number;
  engineVersion: string;
  scenariosHash: string;
  parameters: Record<string, number>;
}

export interface ProvenanceBenchmark {
  label: string;
  source?: string | null;
  url?: string | null;
  date?: string | null;
}

export interface ProvenanceInput {
  key: string;
  label: string;
  value: number;
  drawnRange: number[];
  source: "user" | "benchmark" | "estimate";
  confidence?: number | null;
  benchmark?: ProvenanceBenchmark | null;
  correlation: number;
  contribution: number;
}

export interface Provenance {
  runId: string;
  metric: string;
  point: number | null;
  definition: string;
  formula: string;
  value: number;
  unit: string;
  range?: number[] | null;
  seed: number;
  engineVersion: string;
  runs: number;
  scenariosHash: string;
  inputs: ProvenanceInput[];
  caveats: string[];
}

export interface SimulationProvenanceParams {
  runId: string;
  metric: string;
  point?: number | null;
}

export interface SimulationProvenanceResult {
  provenance: Provenance;
}

export interface ExplanationPoint {
  text: string;
  references: string[];
}

export interface Explanation {
  summary: string;
  points: ExplanationPoint[];
  caveats: string[];
}

export interface ModelProposeParams {
  projectId: string;
  profile?: ProviderProfile;
  apiKey?: string | null;
  model?: string | null;
}

export interface ModelProposeResult {
  status: "proposed" | "none_fits" | "unavailable";
  model: "retail_depot" | "service" | "subscription" | "production" | null;
  reason: string | null;
  alternative: "retail_depot" | "service" | "subscription" | "production" | null;
  unavailableReason: "no_brief" | "no_provider" | "invalid_output" | "timeout" | "budget_exceeded" | "provider_error" | null;
}

export interface SimulationExplainParams {
  projectId: string;
  runId: string;
  metric: string;
  point?: number | null;
  profile?: ProviderProfile;
  apiKey?: string | null;
  model?: string | null;
}

export interface SimulationExplainResult {
  explanation: Explanation;
  source: "llm" | "fallback";
  model?: string | null;
  promptVersion: string;
  cached: boolean;
  repaired: boolean;
  reason?: string | null;
  provenance: Provenance;
}
