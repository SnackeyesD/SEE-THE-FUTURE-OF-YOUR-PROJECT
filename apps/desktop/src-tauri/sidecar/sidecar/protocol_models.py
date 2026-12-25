# AUTO-GENERATED FILE — DO NOT EDIT BY HAND.
# Source: packages/protocol/schema/messages.schema.json
# Protocol version: 1.34.0
# Regenerate with: npm run protocol:generate

from __future__ import annotations

import json
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict

PROTOCOL_VERSION = "1.34.0"

RequestId = int | str


class JSONRPCErrorObject(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: int
    message: str
    data: Any = None


class JSONRPCRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    jsonrpc: Literal["2.0"]
    id: RequestId | None = None
    method: str
    params: dict[str, Any] | None = None


class JSONRPCResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    jsonrpc: Literal["2.0"]
    id: RequestId
    result: Any = None
    error: JSONRPCErrorObject | None = None


MethodName = Literal[
    "ping",
    "health",
    "log",
    "shutdown",
    "simulate",
    "project.list",
    "project.create",
    "project.createFromTemplate",
    "project.open",
    "project.rename",
    "project.duplicate",
    "project.archive",
    "project.restore",
    "project.trash",
    "project.delete",
    "project.export",
    "project.import",
    "project.size",
    "project.data",
    "project.brief.save",
    "project.scenario.save",
    "project.scenario.branch",
    "project.scenario.list",
    "project.scenario.get",
    "project.scenario.rename",
    "project.scenario.archive",
    "project.scenario.unarchive",
    "project.run.list",
    "project.run.pin",
    "project.run.compare",
    "project.version.create",
    "project.version.list",
    "project.version.restore",
    "project.version.delete",
    "project.opinion.delete",
    "project.simulate",
    "template.list",
    "report.build",
    "report.buildPdf",
    "report.buildOffice",
    "simulation.start",
    "simulation.cancel",
    "simulation.surface",
    "simulation.goalseek",
    "simulation.trajectories",
    "simulation.run_params",
    "simulation.provenance",
    "simulation.explain",
    "model.propose",
    "integrity.check",
    "storage.backup",
    "provider.catalog",
    "provider.profile.list",
    "provider.profile.save",
    "provider.profile.delete",
    "provider.role.list",
    "provider.role.set",
    "provider.role.delete",
    "provider.test",
    "provider.models",
    "provider.chat",
    "provider.usage",
    "provider.budget.get",
    "provider.budget.set",
    "provider.budget.delete",
    "agent.prepare",
    "agent.state",
    "agent.start",
    "agent.reset",
    "agent.turn",
    "agent.cancel",
    "agent.permission.list",
    "agent.permission.set",
    "agent.permission.delete",
    "agent.trace",
    "agent.trace.export",
    "agent.tools",
    "app.setLanguage",
    "gateway.message",
    "gateway.status",
    "gateway.settings.get",
    "gateway.settings.set",
    "gateway.disconnect",
    "gateway.approval.respond",
    "gateway.approval.pending",
    "gateway.journey.list",
    "gateway.journey.stop",
    "gateway.permission.list",
    "gateway.permission.revoke",
    "gateway.permission.set",
    "gateway.permission.reset",
    "gateway.tools",
    "gateway.journal.list",
    "gateway.journal.clear",
    "benchmark.lookup",
    "benchmark.pack.list",
    "benchmark.pack.import",
]


NotificationName = Literal[
    "simulate.progress",
    "simulation.progress",
    "simulation.partial",
    "simulation.surface.partial",
    "simulation.done",
    "simulation.cancelled",
    "simulation.error",
    "agent.delta",
    "gateway.event",
    "gateway.approval.request",
    "gateway.approval.closed",
    "gateway.journey.changed",
    "gateway.project.changed",
]


class PingParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    echo: str | None = None


class PingResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pong: bool
    echo: str | None = None
    timestamp: str


class HealthResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: str
    sidecarVersion: str
    protocolVersion: str
    pid: int
    python: str
    droppedMessages: int | None = None


class LogParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    level: Literal["debug", "info", "warn", "error"]
    message: str


class LogResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    logged: bool


class ShutdownResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ok: bool


class SidecarStatus(BaseModel):
    model_config = ConfigDict(extra="forbid")

    running: bool
    pid: int | None = None
    error: str | None = None


class DistributionSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Literal["normal", "lognormal", "triangular", "uniform", "poisson", "empirical"]
    mean: float | None = None
    std: float | None = None
    sigma: float | None = None
    low: float | None = None
    mode: float | None = None
    high: float | None = None
    values: list[float] | None = None
    weights: list[float] | None = None


class Hypothesis(BaseModel):
    model_config = ConfigDict(extra="forbid")

    value: float
    distribution: DistributionSpec | None = None
    source: str | None = None
    confidence: float | None = None
    min: float | None = None
    max: float | None = None
    description: str | None = None
    provenance: BenchmarkProvenance | None = None


class ScenarioEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    type: Literal[
        "supplier_price_rise",
        "supply_disruption",
        "competitor_entry",
        "power_outage",
        "fx_shock",
        "demand_peak",
        "key_customer_loss",
    ]
    startMonth: int
    durationMonths: int
    target: str
    mode: Literal["multiplicative", "additive"] | None = None
    magnitude: DistributionSpec
    probability: float | None = None
    enabled: bool | None = None


class Scenario(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schemaVersion: Literal["1.0.0", "1.1.0"] | None = None
    name: str
    model: Literal["retail_depot", "service", "subscription", "production"] | None = None
    currency: str | None = None
    horizonMonths: int | None = None
    assumptions: dict[str, Hypothesis] | None = None
    events: list[ScenarioEvent] | None = None
    seasonality: list[float] | None = None
    notes: str | None = None


class SimulationConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runs: int | None = None
    seed: int | None = None
    batchSize: int | None = None
    histogramBins: int | None = None
    monthlyHistogramBins: int | None = None
    histogramMonth: int | None = None
    includeMonthlyHistograms: bool | None = None


class CashCdfPoint(BaseModel):
    model_config = ConfigDict(extra="forbid")

    value: float
    probability: float


class Metrics(BaseModel):
    model_config = ConfigDict(extra="forbid")

    meanProfit: float
    medianProfit: float
    stdProfit: float
    minProfit: float
    maxProfit: float
    p10: float
    p50: float
    p90: float
    lossProbability: float
    profitPositiveProbability: float
    meanRevenue: float
    meanCosts: float
    meanTax: float
    meanCashEnd: float
    meanUnitsSold: float
    meanUnitsLost: float | None
    meanStockoutMonths: float | None
    meanEndStock: float | None
    meanInventoryValue: float | None
    meanProfitMargin: float
    cashNegativeProbability: float | None = None
    meanMinCash: float | None = None
    minCashP10: float | None = None
    minCashP50: float | None = None
    minCashP90: float | None = None
    financingNeedP50: float | None = None
    financingNeedP90: float | None = None
    breakEvenProbability: float | None = None
    medianBreakEvenMonth: int | None = None
    minCashCdf: list[CashCdfPoint] | None = None
    meanUnmetDemand: float | None = None
    meanOccupancy: float | None = None
    meanCapacityMonthly: float | None = None
    meanAcquisitionCosts: float | None = None
    meanLoanBalanceEnd: float | None = None
    meanReceivablesEnd: float | None = None
    meanPayablesEnd: float | None = None


class HistogramBin(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lower: float
    upper: float
    count: int
    probability: float


class Histogram(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bins: list[HistogramBin]


class MonthlyAverage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    index: int
    month: int
    meanRevenue: float
    meanProfit: float
    meanDemand: float
    meanUnitsSold: float
    meanStockEnd: float | None
    stockoutProbability: float | None
    profitP10: float | None = None
    profitP50: float | None = None
    profitP90: float | None = None
    cashP10: float | None = None
    cashP50: float | None = None
    cashP90: float | None = None
    clientsP10: float | None = None
    clientsP50: float | None = None
    clientsP90: float | None = None
    recurringRevenueP10: float | None = None
    recurringRevenueP50: float | None = None
    recurringRevenueP90: float | None = None
    breakEvenProbability: float | None = None
    profitHistogram: list[HistogramBin] | None = None
    cashHistogram: list[HistogramBin] | None = None


class MonthlyAverages(BaseModel):
    model_config = ConfigDict(extra="forbid")

    values: list[MonthlyAverage]


class SensitivityEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    hypothesis: str
    correlation: float
    contribution: float


class ConvergenceState(BaseModel):
    model_config = ConfigDict(extra="forbid")

    converged: bool
    stability: float
    maxRelativeChange: float
    stableBlocks: int


class BreakEven(BaseModel):
    model_config = ConfigDict(extra="forbid")

    monthlyFixedCosts: float
    unitMargin: float
    breakEvenUnitsMonthly: float | None
    breakEvenRevenueMonthly: float | None
    clientLifetimeMonths: float | None = None
    acquisitionPaybackMonths: float | None = None


class SimulationResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    engineVersion: str
    scenarioName: str
    model: str
    currency: str
    horizonMonths: int
    runs: int
    runsRetained: int | None = None
    seed: int
    durationMs: float
    metrics: Metrics
    histogram: Histogram
    monthly: MonthlyAverages
    sensitivity: list[SensitivityEntry]
    breakEven: BreakEven
    approximations: list[str] | None = None
    quality: Literal["draft", "final"] | None = None
    convergence: ConvergenceState | None = None


class SimulateParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scenario: Scenario
    config: SimulationConfig | None = None
    progress: bool | None = None


class SimulateProgressParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    progress: float


class Project(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    currency: str
    sector: str | None = None
    status: Literal["active", "archived", "trashed"]
    createdAt: str
    updatedAt: str
    schemaVersion: int
    engineVersion: str | None = None
    metadata: dict[str, Any]
    deletedAt: str | None = None


class ProjectListParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    includeArchived: bool | None = None
    includeTrashed: bool | None = None


class ProjectCreateParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    description: str | None = None
    currency: str
    sector: str | None = None


class ProjectIdParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str


class TemplateSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    currency: str
    sector: str | None
    horizonMonths: int
    seed: int
    sources: list[dict[str, Any]]
    branchCount: int


class TemplateListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    templates: list[TemplateSummary]
    errors: list[str]


class ProjectCreateFromTemplateParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    templateId: str
    name: str | None = None
    currency: str | None = None


class ProjectCreateFromTemplateResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project: Project
    scenario: ScenarioRecord
    branches: list[ScenarioRecord]
    seed: int
    version: ScenarioVersionRef
    templateId: str
    importedAt: str


class ReportBuildParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    runId: str | None = None
    generatedAt: str | None = None


class ReportBuildResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    format: Literal["markdown"]
    content: str
    filename: str
    generatedAt: str
    runId: str
    seed: int | None
    engineVersion: str


class ReportPdfResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    format: Literal["pdf"]
    contentBase64: str
    byteLength: int
    filename: str
    generatedAt: str
    runId: str
    seed: int | None
    engineVersion: str


ReportOfficeFormat = Literal[
    "xlsx",
    "pptx",
]


class ReportOfficeParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    format: ReportOfficeFormat
    runId: str | None = None
    generatedAt: str | None = None


class ReportOfficeResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    format: ReportOfficeFormat
    contentBase64: str
    byteLength: int
    filename: str
    generatedAt: str
    runId: str
    seed: int | None
    engineVersion: str


class ProjectRenameParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    name: str


class ProjectDuplicateParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    name: str | None = None


class ProjectExportParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    destination: str


class ProjectImportParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    source: str
    name: str | None = None


class ProjectResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project: Project


class ProjectListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projects: list[Project]


class ProjectDeleteResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    deleted: bool


class ProjectExportResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str
    checksum: str
    bytes: int


class ProjectSizeResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    databaseBytes: int
    resultsBytes: int
    totalBytes: int


class IntegrityCheckResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ok: bool
    message: str


class BriefRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectId: str
    version: int
    content: dict[str, Any]
    status: str
    createdAt: str
    updatedAt: str


class ScenarioRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectId: str
    name: str
    model: str
    scenario: Scenario
    parentId: str | None = None
    branchLabel: str | None = None
    version: int | None = None
    createdAt: str
    updatedAt: str
    archivedAt: str | None


class SimulationRunRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectId: str
    scenarioId: str | None
    engineVersion: str
    seed: int | None
    runs: int
    durationMs: float | None
    summary: dict[str, Any]
    result: SimulationResult | None
    createdAt: str


class ProjectDataParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str


class ProjectDataResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    brief: BriefRecord | None
    scenario: ScenarioRecord | None
    run: SimulationRunRecord | None
    opinions: list[OpinionRecord] | None = None


class ProjectBriefSaveParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    content: dict[str, Any]
    status: Literal["draft", "validated"] | None = None


class ProjectBriefSaveResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    brief: BriefRecord


class ProjectScenarioSaveParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    name: str
    model: str | None = None
    scenario: Scenario
    scenarioId: str | None = None


class ProjectScenarioSaveResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scenario: ScenarioRecord


class ProjectScenarioBranchParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str
    label: str
    name: str | None = None
    scenario: Scenario | None = None


class ProjectScenarioBranchResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scenario: ScenarioRecord


class BranchRef(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scenarioId: str
    name: str
    branchLabel: str | None
    parentId: str | None
    updatedAt: str
    archivedAt: str | None
    lastFinalRunId: str | None
    seed: int | None


class ProjectScenarioListParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    includeArchived: bool | None = None


class ProjectScenarioListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    branches: list[BranchRef]


class ProjectScenarioGetParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str


class ProjectScenarioGetResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scenario: ScenarioRecord


class ProjectScenarioRenameParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str
    name: str
    branchLabel: str | None = None


class ProjectScenarioRenameResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scenario: ScenarioRecord


class ProjectScenarioArchiveParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str
    confirmPinned: bool | None = None


class ProjectScenarioArchiveResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scenario: ScenarioRecord
    archived: bool
    pinnedRuns: int


class ProjectScenarioUnarchiveParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str


class ProjectScenarioUnarchiveResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scenario: ScenarioRecord


class RunRef(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    scenarioId: str | None
    seed: int | None
    engineVersion: str
    runs: int
    pinned: bool
    createdAt: str
    summary: dict[str, Any]


class ProjectRunListParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str | None = None
    seed: int | None = None
    limit: int | None = None


class ProjectRunListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runs: list[RunRef]


class ProjectRunPinParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    runId: str
    pinned: bool


class ProjectRunPinResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    run: RunRef


class RunComparison(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    scenarioId: str | None
    seed: int | None
    engineVersion: str
    result: SimulationResult


class ProjectRunCompareParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    runIds: list[str]


class ProjectRunCompareResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runs: list[RunComparison]
    sameSeed: bool
    sameEngineVersion: bool


class ScenarioVersionRef(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectId: str
    scenarioId: str | None
    label: str
    seed: int | None
    engineVersion: str | None
    createdAt: str


class ProjectVersionCreateParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    label: str
    scenarioId: str | None = None
    seed: int | None = None


class ProjectVersionCreateResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: ScenarioVersionRef


class ProjectVersionListParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str


class ProjectVersionListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    versions: list[ScenarioVersionRef]


class ProjectVersionRestoreParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    versionId: str
    label: str | None = None


class ProjectVersionRestoreResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scenario: ScenarioRecord


class ProjectVersionDeleteParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    versionId: str


class OpinionContent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    actor: Literal["client", "banker", "competitor"]
    summary: str
    objections: list[str]
    questions: list[str]
    toTest: list[str]


class OpinionRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    author: str
    content: OpinionContent
    runId: str | None
    seed: int | None
    engineVersion: str | None
    createdAt: str


class ProjectOpinionDeleteParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    opinionId: str


class ProjectOpinionDeleteResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    deleted: bool


class ProjectVersionDeleteResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    deleted: bool


class ProjectSimulateParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenario: Scenario | None = None
    config: SimulationConfig | None = None
    progress: bool | None = None


class ProjectSimulateResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    run: SimulationRunRecord
    scenario: ScenarioRecord
    result: SimulationResult


SimulationQuality = Literal[
    "draft",
    "final",
]


class SimulationStartParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenario: Scenario
    config: SimulationConfig | None = None
    quality: SimulationQuality
    seed: int
    runToken: str | None = None
    scenarioId: str | None = None


class SimulationStartResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    accepted: bool
    replacedRunId: str | None = None


class SimulationCancelParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str | None = None
    jobId: str | None = None


class SimulationCancelResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cancelled: bool


class PartialAggregates(BaseModel):
    model_config = ConfigDict(extra="forbid")

    completedRuns: int
    totalRuns: int
    metrics: Metrics
    histogram: Histogram
    monthly: MonthlyAverages
    convergence: ConvergenceState


class SimulationProgress(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    completedRuns: int
    totalRuns: int
    fraction: float
    block: int
    convergence: ConvergenceState


class SimulationPartial(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    seq: int
    aggregates: PartialAggregates


class SimulationDone(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    seq: int
    result: SimulationResult
    persisted: bool


class SimulationCancelled(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    reason: Literal["simulation_cancelled", "simulation_superseded", "shutdown"]


class SimulationError(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    code: Literal[
        "simulation_invalid",
        "simulation_busy",
        "simulation_cancelled",
        "simulation_superseded",
        "simulation_failed",
        "run_not_found",
    ]
    message: str
    retryable: bool


class SurfaceAxis(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: str
    minimum: float
    maximum: float
    scale: Literal["linear"] | None = None


SurfaceMetric = Literal[
    "profit_p50",
    "profit_p10",
    "profit_p90",
    "break_even_months_p50",
    "financing_need_p90",
    "loss_probability",
]


class SurfaceResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    xValues: list[float]
    yValues: list[float]
    zP50: list[list[float]]
    zP10: list[list[float]] | None = None
    zP90: list[list[float]] | None = None
    current: list[float]
    metric: SurfaceMetric
    runs: int
    seed: int
    grid: list[int]
    cost: int
    durationMs: float


GoalComparator = Literal[
    ">=",
    "<=",
]


class GoalObjective(BaseModel):
    model_config = ConfigDict(extra="forbid")

    metric: SurfaceMetric
    comparator: GoalComparator
    target: float
    tolerance: float | None = None


class GoalLever(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: str
    minimum: float
    maximum: float


class GoalTraceEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    point: dict[str, float]
    value: float
    feasible: bool


class GoalSeekResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    feasible: bool
    best: dict[str, float]
    achieved: float
    target: float
    gap: float
    evaluations: int
    trace: list[GoalTraceEntry]
    budgetExhausted: bool
    message: str
    metric: SurfaceMetric
    comparator: GoalComparator
    quality: SimulationQuality | None = None


class SurfacePartial(BaseModel):
    model_config = ConfigDict(extra="forbid")

    jobId: str
    seq: int
    rowIndex: int
    values: list[float]
    p10: list[float] | None = None
    p90: list[float] | None = None
    completedPoints: int
    totalPoints: int


class AnalysisProgress(BaseModel):
    model_config = ConfigDict(extra="forbid")

    jobId: str
    kind: Literal["surface", "goalseek"]
    completed: int
    total: int
    fraction: float


class AnalysisDone(BaseModel):
    model_config = ConfigDict(extra="forbid")

    jobId: str
    kind: Literal["surface", "goalseek"]
    result: SurfaceResult | GoalSeekResult


class AnalysisCancelled(BaseModel):
    model_config = ConfigDict(extra="forbid")

    jobId: str
    kind: Literal["surface", "goalseek"]
    reason: Literal["analysis_cancelled", "analysis_superseded", "shutdown"]


class AnalysisError(BaseModel):
    model_config = ConfigDict(extra="forbid")

    jobId: str
    kind: Literal["surface", "goalseek"]
    code: Literal[
        "analysis_invalid",
        "analysis_busy",
        "analysis_cancelled",
        "analysis_superseded",
        "analysis_failed",
        "job_not_found",
    ]
    message: str
    retryable: bool


class SimulationSurfaceParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenario: Scenario
    config: SimulationConfig | None = None
    axisX: SurfaceAxis
    axisY: SurfaceAxis
    metric: SurfaceMetric | None = None
    grid: list[int] | None = None
    runs: int | None = None
    seed: int | None = None
    quality: SimulationQuality | None = None
    runToken: str | None = None


class SimulationGoalSeekParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenario: Scenario
    config: SimulationConfig | None = None
    objective: GoalObjective
    levers: list[GoalLever]
    locked: list[str] | None = None
    maxEvaluations: int | None = None
    runs: int | None = None
    seed: int | None = None
    confirmQuality: SimulationQuality | None = None
    confirmRuns: int | None = None
    runToken: str | None = None


class AnalysisJobAccepted(BaseModel):
    model_config = ConfigDict(extra="forbid")

    jobId: str
    accepted: bool
    replacedJobId: str | None = None


class BackupParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    destination: str | None = None


class BackupResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str


ProviderId = str


class ProviderCatalogEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    label: str
    kind: str
    baseUrl: str | None = None
    requiresKey: bool
    defaultModel: str | None = None
    capabilitiesVersion: str


class ProviderCatalogResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    providers: list[ProviderCatalogEntry]
    capabilitiesVersion: str


class ProviderCapabilities(BaseModel):
    model_config = ConfigDict(extra="forbid")

    contextWindow: int | None = None
    nativeTools: bool
    nativeStructuredOutput: bool
    reasoning: bool
    vision: bool
    inputPricePerMillion: float | None = None
    outputPricePerMillion: float | None = None
    currency: str | None = None
    source: str | None = None
    version: str | None = None


class ProviderModelInfo(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str | None = None
    capabilities: ProviderCapabilities


class ProviderProfile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectId: str
    name: str
    provider: str
    baseUrl: str | None = None
    model: str | None = None
    keychainRef: str | None = None
    capabilities: dict[str, Any]
    createdAt: str
    updatedAt: str


class ProviderProfileListParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str


class ProviderProfileListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profiles: list[ProviderProfile]


class ProviderProfileSaveParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    name: str
    provider: str
    baseUrl: str | None = None
    model: str | None = None
    keychainRef: str | None = None
    capabilities: dict[str, Any] | None = None


class ProviderProfileDeleteParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profileId: str


class ProviderProfileResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile: ProviderProfile


class ProviderDeleteResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    deleted: bool


RoleName = Literal[
    "interviewer",
    "modeler",
    "narrator",
    "delegate",
    "coder",
]


class RoleAssignment(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectId: str
    role: RoleName
    providerProfileId: str
    model: str
    createdAt: str
    updatedAt: str


class RoleListParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str


class RoleListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assignments: list[RoleAssignment]


class RoleSetParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    role: RoleName
    providerProfileId: str
    model: str


class RoleDeleteParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    role: RoleName


class RoleAssignmentResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assignment: RoleAssignment


class ChatMessageInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["system", "user", "assistant", "tool"]
    content: str
    name: str | None = None
    toolCallId: str | None = None
    toolCalls: list[ProviderToolCall] | None = None


class ProviderToolCall(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    arguments: dict[str, Any]


class ProviderToolDefinition(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    description: str | None = None
    parameters: dict[str, Any] | None = None


class ProviderChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    model: str
    messages: list[ChatMessageInput]
    temperature: float | None = None
    maxTokens: int | None = None
    tools: list[ProviderToolDefinition] | None = None
    responseFormat: Literal["text", "json"] | None = None


class ProviderChatParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    profile: ProviderProfile
    apiKey: str | None = None
    request: ProviderChatRequest


class ProviderTokenUsage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    inputTokens: int
    outputTokens: int
    totalTokens: int
    costMicros: int
    currency: str


class ProviderFallback(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: str
    reason: str


class ProviderChatResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str
    reasoning: str | None = None
    toolCalls: list[ProviderToolCall]
    usage: ProviderTokenUsage
    provider: str
    model: str
    finishReason: str | None = None
    fallbacks: list[ProviderFallback] | None = None
    budget: BudgetResult | None = None


class ProviderTestParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile: ProviderProfile
    apiKey: str | None = None


class ProviderTestResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ok: bool
    message: str
    latencyMs: float
    models: list[ProviderModelInfo]


class ProviderModelsParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile: ProviderProfile
    apiKey: str | None = None


class ProviderModelsResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    models: list[ProviderModelInfo]


class ProviderUsageParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str


class ProviderUsageEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    providerProfileId: str | None = None
    kind: str
    inputTokens: int
    outputTokens: int
    costMicros: int
    metadata: dict[str, Any] | None = None
    createdAt: str


class ProviderUsageResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    entries: list[ProviderUsageEntry]
    inputTokens: int
    outputTokens: int
    costMicros: int


class BudgetParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str


class BudgetSetParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    limitMicros: int


class BudgetResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    limitMicros: int
    spentMicros: int
    createdAt: str | None = None
    updatedAt: str | None = None


AgentStateName = Literal[
    "idea",
    "interviewing",
    "brief_draft",
    "brief_validated",
    "hypotheses_set",
    "simulating",
    "results_ready",
    "narrating",
    "done",
]


AgentPermissionMode = Literal[
    "allow",
    "ask",
    "deny",
]


AgentTurnStatus = Literal[
    "text",
    "permission_required",
    "requires_review",
    "permission_denied",
    "tool_error",
    "max_iterations",
]


AgentDeltaKind = Literal[
    "text",
    "iteration",
    "tool_start",
    "tool_end",
]


class AgentDelta(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    turnId: str
    kind: AgentDeltaKind
    text: str | None = None
    tool: str | None = None
    ok: bool | None = None


class GatewayMessageParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    connectionId: str
    client: str | None = None
    message: dict[str, Any]


class GatewayMessageResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reply: dict[str, Any] | None


class GatewaySettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enabled: bool


GatewaySettingsGetParams = dict[str, Any]


GatewayStatusParams = dict[str, Any]


class GatewayStatusResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    enabled: bool
    catalogVersion: str
    toolCount: int
    mcpVersions: list[str]


class GatewayDisconnectParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    connectionId: str


class GatewayDisconnectResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cancelled: int


class GatewayEventParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    connectionId: str
    message: dict[str, Any]


class GatewayToolRunSimulationInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str | None = None
    quality: Literal["draft", "final"] | None = None
    seed: int | None = None


class GatewayToolCompareRunsInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    runIdA: str
    runIdB: str


class GatewayToolGoalSeekInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str | None = None
    metric: Literal[
        "profit_p50",
        "profit_p10",
        "profit_p90",
        "break_even_months_p50",
        "financing_need_p90",
        "loss_probability",
    ]
    comparator: Literal[">=", "<="]
    target: float
    lever: dict[str, Any]
    maxEvaluations: int | None = None


class GatewayToolSensitivityInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str | None = None
    metric: Literal[
        "profit_p50",
        "profit_p10",
        "profit_p90",
        "break_even_months_p50",
        "financing_need_p90",
        "loss_probability",
    ]
    axisX: dict[str, Any]
    axisY: dict[str, Any]
    grid: int | None = None
    runs: int | None = None


class GatewayToolProposeHypothesesInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str | None = None
    model: Literal["retail_depot", "service", "subscription", "production"] | None = None
    modelReason: str | None = None
    modelAlternative: Literal["retail_depot", "service", "subscription", "production"] | None = None
    changes: dict[str, dict[str, Any]]


class GatewayToolProposeEventsInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str | None = None
    add: list[dict[str, Any]] | None = None
    remove: list[str] | None = None


class GatewayToolCreateProjectFromTemplateInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    templateId: str
    name: str | None = None


class GatewayToolCreateProjectInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    currency: str
    description: str | None = None
    sector: str | None = None


class GatewayToolProposeOpinionsInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    runId: str | None = None
    opinions: list[dict[str, Any]]


class GatewayToolProposeBriefInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    problem: str | None = None
    customer: str | None = None
    valueProposition: str | None = None
    revenueModel: str | None = None
    costStructure: str | None = None
    geography: str | None = None
    competitors: str | None = None
    constraints: str | None = None
    notes: str | None = None
    keyAssumptions: list[str] | None = None
    currency: str | None = None
    horizonMonths: int | None = None


class GatewayToolExportReportInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    format: Literal["markdown", "pdf", "xlsx", "pptx"] | None = None
    runId: str | None = None


class GatewayApprovalRequestParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    approvalId: str
    client: str
    tool: str
    kind: Literal["scenario", "project", "brief", "opinions", "export"]
    title: str
    expiresInMs: int
    journeyAvailable: bool | None = None
    projectId: str | None = None
    projectName: str | None = None
    modelChoice: dict[str, Any] | None = None
    sourceBranch: str | None = None
    branchLabel: str | None = None
    before: Scenario | None = None
    after: Scenario | None = None
    briefBefore: dict[str, Any] | None = None
    briefWasValidated: bool | None = None
    briefAfter: dict[str, Any] | None = None
    opinions: list[OpinionContent] | None = None
    description: str | None = None
    currency: str | None = None
    sector: str | None = None
    templateId: str | None = None
    templateName: str | None = None
    format: Literal["markdown", "pdf", "xlsx", "pptx"] | None = None
    runId: str | None = None


class GatewayApprovalClosedParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    approvalId: str
    reason: Literal["accepted", "refused", "timeout", "cancelled", "failed"]


class GatewayProjectChangedParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    change: Literal["run", "scenario", "brief", "opinions", "project"]
    client: str
    scenarioId: str | None = None
    runId: str | None = None


class GatewayApprovalRespondParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    approvalId: str
    decision: Literal["accept", "refuse", "failed"]
    remember: bool | None = None
    journey: bool | None = None
    model: Literal["retail_depot", "service", "subscription", "production"] | None = None


class GatewayJourney(BaseModel):
    model_config = ConfigDict(extra="forbid")

    journeyId: str
    client: str
    projectId: str
    projectName: str
    remainingMs: int
    writesLeft: int


class GatewayJourneyListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    journeys: list[GatewayJourney]


class AppSetLanguageParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    language: AppLanguage


class AppSetLanguageResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    language: AppLanguage


AppLanguage = Literal[
    "en",
    "es",
    "fr",
    "de",
    "pt-BR",
]


class GatewayJourneyStopParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    journeyId: str | None = None


class GatewayJourneyStopResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    stopped: int


class GatewayApprovalRespondResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recorded: bool


class GatewayApprovalPendingResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requests: list[GatewayApprovalRequestParams]


class GatewayPermissionEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    client: str
    tool: str
    decision: Literal["allow", "ask", "deny"]
    updatedAt: str


class GatewayPermissionListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    permissions: list[GatewayPermissionEntry]


class GatewayPermissionRevokeParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    client: str
    tool: str


class GatewayPermissionRevokeResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    revoked: bool


class GatewayPermissionSetParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    client: str
    tool: str
    decision: Literal["allow", "ask", "deny"]


class GatewayPermissionResetResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reset: int


class GatewayToolEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    title: str
    readOnly: bool
    approval: bool
    defaultPermission: Literal["allow", "ask", "deny"]
    rule: Literal["allow", "ask", "deny", None] | None = None


class GatewayToolsResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tools: list[GatewayToolEntry]


class GatewayJournalListParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    limit: int | None = None
    client: str | None = None


class GatewayJournalEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    at: str
    client: str
    tool: str
    decision: str
    outcome: str
    durationMs: int


class GatewayJournalListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    entries: list[GatewayJournalEntry]
    clients: list[str]


class GatewayJournalClearResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cleared: int


class GatewayToolListProjectsInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cursor: str | None = None
    limit: int | None = None
    includeArchived: bool | None = None


class GatewayToolGetProjectInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str


class GatewayToolListScenariosInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    includeArchived: bool | None = None


class GatewayToolListRunsInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    scenarioId: str | None = None
    cursor: str | None = None
    limit: int | None = None


class GatewayToolGetResultsInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    runId: str | None = None


class GatewayToolGetProvenanceInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    runId: str
    metric: str
    month: int | None = None


class GatewayToolLookupBenchmarkInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    indicator: str
    country: str | None = None
    region: str | None = None
    sector: str | None = None
    subsector: str | None = None
    asOf: str | None = None


GatewayToolListModelsInput = dict[str, Any]


class GatewayToolGetRoleGuideInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["interviewer", "modeler", "narrator", "client", "banker", "competitor"]


GatewayToolListTemplatesInput = dict[str, Any]


class AgentCancelParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    turnId: str | None = None


class AgentCancelResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cancelled: bool


class AgentSession(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str | None = None
    projectId: str
    state: AgentStateName
    role: RoleName
    thread: list[ChatMessageInput]
    createdAt: str | None
    updatedAt: str | None


class AgentProjectParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str


class AgentSessionResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    session: AgentSession


class AgentPrepareParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    role: RoleName | None = None


class AgentPrepareResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: RoleName
    model: str
    profile: ProviderProfile
    state: AgentStateName


class AgentPendingPermission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tool: str
    callId: str
    decision: AgentPermissionMode
    reason: str
    once: bool | None = None


class AgentToolEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    callId: str
    tool: str
    ok: bool
    result: Any = None
    error: dict[str, Any] | None = None
    requiresReview: bool


class AgentTurnParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    profile: ProviderProfile | None = None
    apiKey: str | None = None
    role: RoleName | None = None
    message: str | None = None
    approvals: list[str] | None = None
    maxIterations: int | None = None
    exportPath: str | None = None
    turnId: str | None = None


class AgentTurnResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: AgentTurnStatus
    role: RoleName
    state: AgentStateName
    text: str
    pendingPermissions: list[AgentPendingPermission]
    toolEvents: list[AgentToolEvent]
    usage: dict[str, Any]
    budget: BudgetResult
    session: AgentSession
    projectId: str


class AgentPermission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectId: str
    tool: str
    scope: str
    decision: AgentPermissionMode
    createdAt: str
    updatedAt: str


class AgentPermissionEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectId: str
    tool: str
    scope: str
    decision: AgentPermissionMode
    reason: str | None = None
    actor: Literal["agent", "user", "system"]
    createdAt: str


class AgentPermissionListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    permissions: list[AgentPermission]
    defaults: dict[str, Any]
    alwaysAsk: list[str]
    events: list[AgentPermissionEvent]


class AgentPermissionSetParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    tool: str
    scope: str | None = None
    decision: AgentPermissionMode
    reason: str | None = None


class AgentPermissionSetResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    permission: AgentPermission
    permissions: list[AgentPermission]
    defaults: dict[str, Any]
    alwaysAsk: list[str]
    events: list[AgentPermissionEvent]


class AgentPermissionDeleteParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    tool: str
    scope: str | None = None


class AgentPermissionDeleteResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    deleted: bool
    permissions: list[AgentPermission]
    defaults: dict[str, Any]
    alwaysAsk: list[str]
    events: list[AgentPermissionEvent]


class AgentTraceParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    limit: int | None = None


class AgentTraceEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectId: str
    sessionId: str | None = None
    turn: int
    event: dict[str, Any]
    createdAt: str


class AgentTraceResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    events: list[AgentTraceEntry]
    count: int


class AgentTraceExportParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    destination: str


class AgentTraceExportResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str
    count: int


class AgentToolInfo(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    description: str
    parameters: dict[str, Any]
    defaultPermission: AgentPermissionMode
    alwaysAsk: bool


class AgentToolsResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tools: list[AgentToolInfo]


class SandboxIssue(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str
    message: str
    line: int | None
    column: int | None
    severity: Literal["error", "warning"]


class SandboxLimits(BaseModel):
    model_config = ConfigDict(extra="forbid")

    timeoutMs: int
    workerStartTimeoutMs: int
    memoryBytes: int
    maxCodeBytes: int
    maxInputBytes: int
    maxOutputBytes: int
    maxLogBytes: int


class SandboxAnalysis(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ok: bool
    codeHash: str
    issues: list[SandboxIssue]
    allowedImports: list[str]
    limits: SandboxLimits


class SandboxAnalyzeParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str


class SandboxAnalyzeResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysis: SandboxAnalysis


SandboxDecision = Literal[
    "approved",
    "rejected",
]


SandboxStatus = Literal[
    "succeeded",
    "failed",
    "timeout",
    "cancelled",
    "rejected",
]


class SandboxAuditRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectId: str
    code: str
    codeHash: str
    purpose: str
    decision: SandboxDecision
    status: SandboxStatus
    analysis: SandboxAnalysis
    result: dict[str, Any] | None
    error: str | None
    durationMs: float | None
    createdAt: str


class SandboxAuditRecordParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    code: str
    codeHash: str
    purpose: str | None = None
    decision: SandboxDecision
    status: SandboxStatus
    result: dict[str, Any] | None = None
    error: str | None = None
    durationMs: float | None = None


class SandboxAuditRecordResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    record: SandboxAuditRecord


class SandboxAuditListParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    limit: int | None = None


class SandboxAuditListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    records: list[SandboxAuditRecord]
    count: int


class SandboxAuditExportParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str


class SandboxAuditExportResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str
    count: int


BenchmarkReliability = Literal[
    "official",
    "study",
    "field",
    "estimate",
]


BenchmarkFreshness = Literal[
    "fresh",
    "aging",
    "stale",
]


BenchmarkFallback = Literal[
    "none",
    "country",
    "regional",
    "global",
]


class BenchmarkProvenance(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Literal["benchmark", "user"]
    label: str
    indicator: str | None = None
    source: str | None = None
    sourceUrl: str | None = None
    sourceDate: str | None = None
    reliability: BenchmarkReliability | None = None
    freshness: BenchmarkFreshness | None = None
    packId: str | None = None
    packVersion: str | None = None
    packPublishedAt: str | None = None
    keyId: str | None = None
    checksum: str | None = None
    fallback: BenchmarkFallback | None = None
    conflicts: int | None = None


class BenchmarkRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    indicator: str
    value: float
    unit: str
    currency: str
    country: str
    region: str | None = None
    regionGroup: str | None = None
    sector: str
    subsector: str | None = None
    source: str
    sourceUrl: str
    sourceDate: str
    reliability: BenchmarkReliability
    freshness: BenchmarkFreshness
    min: float | None = None
    max: float | None = None
    notes: str | None = None
    packId: str
    packVersion: str
    packPublishedAt: str
    keyId: str
    checksum: str
    fallback: BenchmarkFallback
    conflicts: int


class BenchmarkLookupParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    indicator: str
    country: str | None = None
    region: str | None = None
    place: str | None = None
    sector: str | None = None
    subsector: str | None = None
    asOf: str | None = None
    fromDate: str | None = None
    toDate: str | None = None
    allowFallback: bool | None = None


class BenchmarkLookupResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    found: bool
    record: BenchmarkRecord | None = None
    reason: str | None = None


class BenchmarkPackInfo(BaseModel):
    model_config = ConfigDict(extra="forbid")

    packId: str
    name: str
    version: str
    publishedAt: str
    country: str
    region: str | None = None
    currency: str
    sector: str
    subsector: str | None = None
    valueCount: int
    checksum: str
    keyId: str
    status: Literal["verified", "invalid", "unverified"]
    source: Literal["bundled", "user", "imported"]
    path: str | None = None
    error: str | None = None


BenchmarkPackListParams = dict[str, Any]


class BenchmarkPackListResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    packs: list[BenchmarkPackInfo]
    errors: list[str]


class BenchmarkPackImportParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str


class BenchmarkPackImportResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pack: BenchmarkPackInfo
    replaced: bool | None = None


class Trajectory(BaseModel):
    model_config = ConfigDict(extra="forbid")

    index: int
    profitMonthly: list[float]
    cashMonthly: list[float]
    revenueMonthly: list[float]


class SimulationTrajectoriesParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    count: int | None = None
    indices: list[int] | None = None


class SimulationTrajectoriesResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    seed: int
    engineVersion: str
    runs: int
    runsRetained: int
    horizonMonths: int
    currency: str
    truncated: bool
    trajectories: list[Trajectory]


class SimulationRunParamsParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    index: int


class SimulationRunParamsResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    index: int
    seed: int
    engineVersion: str
    scenariosHash: str
    parameters: dict[str, float]


class ProvenanceBenchmark(BaseModel):
    model_config = ConfigDict(extra="forbid")

    label: str
    source: str | None = None
    url: str | None = None
    date: str | None = None


class ProvenanceInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: str
    label: str
    value: float
    drawnRange: list[float]
    source: Literal["user", "benchmark", "estimate"]
    confidence: float | None = None
    benchmark: ProvenanceBenchmark | None = None
    correlation: float
    contribution: float


class Provenance(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    metric: str
    point: int | None
    definition: str
    formula: str
    value: float
    unit: str
    range: list[float] | None = None
    seed: int
    engineVersion: str
    runs: int
    scenariosHash: str
    inputs: list[ProvenanceInput]
    caveats: list[str]


class SimulationProvenanceParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    runId: str
    metric: str
    point: int | None = None


class SimulationProvenanceResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provenance: Provenance


class ExplanationPoint(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str
    references: list[str]


class Explanation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    summary: str
    points: list[ExplanationPoint]
    caveats: list[str]


class ModelProposeParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    profile: ProviderProfile | None = None
    apiKey: str | None = None
    model: str | None = None


class ModelProposeResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["proposed", "none_fits", "unavailable"]
    model: Literal["retail_depot", "service", "subscription", "production"] | None
    reason: str | None
    alternative: Literal["retail_depot", "service", "subscription", "production"] | None
    unavailableReason: Literal[
        "no_brief",
        "no_provider",
        "invalid_output",
        "timeout",
        "budget_exceeded",
        "provider_error",
    ] | None


class SimulationExplainParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    runId: str
    metric: str
    point: int | None = None
    profile: ProviderProfile | None = None
    apiKey: str | None = None
    model: str | None = None


class SimulationExplainResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    explanation: Explanation
    source: Literal["llm", "fallback"]
    model: str | None = None
    promptVersion: str
    cached: bool
    repaired: bool
    reason: str | None = None
    provenance: Provenance

# Schémas JSON bruts des outils MCP de la passerelle, contraintes comprises.
GATEWAY_TOOL_SCHEMAS: dict[str, Any] = json.loads(r"""{
  "GatewayToolRunSimulationInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "scenarioId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64,
        "description": "Branch; defaults to the active branch."
      },
      "quality": {
        "enum": [
          "draft",
          "final"
        ],
        "description": "final (default): 5,000 draws, saved; draft: preview, not saved."
      },
      "seed": {
        "type": "integer",
        "minimum": 0,
        "maximum": 2147483647,
        "description": "Seed, accepted for a draft only."
      }
    }
  },
  "GatewayToolCompareRunsInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId",
      "runIdA",
      "runIdB"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "runIdA": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "runIdB": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      }
    }
  },
  "GatewayToolGoalSeekInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId",
      "metric",
      "comparator",
      "target",
      "lever"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "scenarioId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64,
        "description": "Branch; defaults to the active branch."
      },
      "metric": {
        "enum": [
          "profit_p50",
          "profit_p10",
          "profit_p90",
          "break_even_months_p50",
          "financing_need_p90",
          "loss_probability"
        ]
      },
      "comparator": {
        "enum": [
          ">=",
          "<="
        ]
      },
      "target": {
        "type": "number"
      },
      "lever": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "key",
          "minimum",
          "maximum"
        ],
        "properties": {
          "key": {
            "type": "string",
            "minLength": 1,
            "maxLength": 80
          },
          "minimum": {
            "type": "number"
          },
          "maximum": {
            "type": "number"
          }
        }
      },
      "maxEvaluations": {
        "type": "integer",
        "minimum": 5,
        "maximum": 120,
        "description": "Engine evaluation budget (40 by default)."
      }
    }
  },
  "GatewayToolSensitivityInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId",
      "metric",
      "axisX",
      "axisY"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "scenarioId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64,
        "description": "Branch; defaults to the active branch."
      },
      "metric": {
        "enum": [
          "profit_p50",
          "profit_p10",
          "profit_p90",
          "break_even_months_p50",
          "financing_need_p90",
          "loss_probability"
        ]
      },
      "axisX": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "key",
          "minimum",
          "maximum"
        ],
        "properties": {
          "key": {
            "type": "string",
            "minLength": 1,
            "maxLength": 80
          },
          "minimum": {
            "type": "number"
          },
          "maximum": {
            "type": "number"
          }
        }
      },
      "axisY": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "key",
          "minimum",
          "maximum"
        ],
        "properties": {
          "key": {
            "type": "string",
            "minLength": 1,
            "maxLength": 80
          },
          "minimum": {
            "type": "number"
          },
          "maximum": {
            "type": "number"
          }
        }
      },
      "grid": {
        "type": "integer",
        "minimum": 3,
        "maximum": 25,
        "description": "Points per axis (15 by default)."
      },
      "runs": {
        "type": "integer",
        "minimum": 50,
        "maximum": 1000,
        "description": "Draws per point (200 by default)."
      }
    }
  },
  "GatewayToolProposeHypothesesInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId",
      "changes"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "scenarioId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64,
        "description": "Source branch; defaults to the active branch."
      },
      "model": {
        "enum": [
          "retail_depot",
          "service",
          "subscription",
          "production"
        ],
        "description": "Model (list_models), required if no scenario; a change creates a branch."
      },
      "modelReason": {
        "type": "string",
        "minLength": 1,
        "maxLength": 300,
        "description": "Why this model; required if it is new."
      },
      "modelAlternative": {
        "enum": [
          "retail_depot",
          "service",
          "subscription",
          "production"
        ],
        "description": "Another possible model, if any."
      },
      "changes": {
        "type": "object",
        "minProperties": 1,
        "maxProperties": 30,
        "description": "Assumptions by key (get_project, list_models).",
        "additionalProperties": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "value"
          ],
          "properties": {
            "value": {
              "type": "number"
            },
            "min": {
              "type": "number"
            },
            "max": {
              "type": "number"
            },
            "distribution": {
              "type": "object",
              "description": "Distribution: kind and its parameters (list_models)."
            },
            "certain": {
              "type": "boolean",
              "description": "true if the value is known for certain (no distribution)."
            },
            "confidence": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "source": {
              "type": "string",
              "maxLength": 500
            },
            "description": {
              "type": "string",
              "maxLength": 2000
            }
          }
        }
      }
    }
  },
  "GatewayToolProposeEventsInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "scenarioId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64,
        "description": "Source branch; defaults to the active branch."
      },
      "add": {
        "type": "array",
        "maxItems": 20,
        "description": "Events added or replaced (same id).",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "id",
            "type",
            "startMonth",
            "durationMonths",
            "target",
            "magnitude"
          ],
          "properties": {
            "id": {
              "type": "string",
              "pattern": "^[a-z][a-z0-9_-]{0,63}$"
            },
            "type": {
              "enum": [
                "supplier_price_rise",
                "supply_disruption",
                "competitor_entry",
                "power_outage",
                "fx_shock",
                "demand_peak",
                "key_customer_loss"
              ]
            },
            "startMonth": {
              "type": "integer",
              "minimum": 1,
              "maximum": 120,
              "description": "First month, starting at 1."
            },
            "durationMonths": {
              "type": "integer",
              "minimum": 1,
              "maximum": 120,
              "description": "Duration in months, bounds included."
            },
            "target": {
              "type": "string",
              "minLength": 1,
              "maxLength": 64
            },
            "mode": {
              "enum": [
                "multiplicative",
                "additive"
              ]
            },
            "magnitude": {
              "type": "object",
              "description": "Distribution of the effect (e.g. triangular low/mode/high)."
            },
            "probability": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "enabled": {
              "type": "boolean"
            }
          }
        }
      },
      "remove": {
        "type": "array",
        "maxItems": 20,
        "description": "Ids of removed events.",
        "items": {
          "type": "string",
          "maxLength": 64
        }
      }
    }
  },
  "GatewayToolCreateProjectFromTemplateInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "templateId"
    ],
    "properties": {
      "templateId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 80,
        "description": "Template (list_templates)."
      },
      "name": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      }
    }
  },
  "GatewayToolCreateProjectInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "name",
      "currency"
    ],
    "properties": {
      "name": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      },
      "currency": {
        "type": "string",
        "pattern": "^[A-Z]{3}$",
        "description": "3-letter ISO code (USD, EUR, BRL, XOF…)."
      },
      "description": {
        "type": "string",
        "maxLength": 2000
      },
      "sector": {
        "type": "string",
        "minLength": 1,
        "maxLength": 80
      }
    }
  },
  "GatewayToolProposeOpinionsInput": {
    "description": "Gateway MCP tool input (ADR 0025).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId",
      "opinions"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64,
        "description": "Final run being discussed (latest by default)."
      },
      "opinions": {
        "type": "array",
        "minItems": 1,
        "maxItems": 3,
        "description": "One per actor.",
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "actor",
            "summary",
            "objections"
          ],
          "properties": {
            "actor": {
              "enum": [
                "client",
                "banker",
                "competitor"
              ]
            },
            "summary": {
              "type": "string",
              "minLength": 1,
              "maxLength": 1200
            },
            "objections": {
              "type": "array",
              "minItems": 1,
              "maxItems": 6,
              "items": {
                "type": "string",
                "minLength": 1,
                "maxLength": 600
              }
            },
            "questions": {
              "type": "array",
              "maxItems": 6,
              "items": {
                "type": "string",
                "minLength": 1,
                "maxLength": 600
              }
            },
            "toTest": {
              "type": "array",
              "maxItems": 6,
              "items": {
                "type": "string",
                "minLength": 1,
                "maxLength": 600
              },
              "description": "What to check in the field or turn into an assumption."
            }
          }
        }
      }
    }
  },
  "GatewayToolProposeBriefInput": {
    "description": "Gateway MCP tool input (ADR 0022). Empty: field cleared.",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId"
    ],
    "minProperties": 2,
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "problem": {
        "type": "string",
        "maxLength": 4000,
        "description": "The customer's concrete problem."
      },
      "customer": {
        "type": "string",
        "maxLength": 4000,
        "description": "Who pays, where, how often."
      },
      "valueProposition": {
        "type": "string",
        "maxLength": 4000
      },
      "revenueModel": {
        "type": "string",
        "maxLength": 4000
      },
      "costStructure": {
        "type": "string",
        "maxLength": 4000
      },
      "geography": {
        "type": "string",
        "maxLength": 200
      },
      "competitors": {
        "type": "string",
        "maxLength": 4000
      },
      "constraints": {
        "type": "string",
        "maxLength": 4000
      },
      "notes": {
        "type": "string",
        "maxLength": 4000
      },
      "keyAssumptions": {
        "type": "array",
        "maxItems": 20,
        "items": {
          "type": "string",
          "minLength": 1,
          "maxLength": 500
        }
      },
      "currency": {
        "type": "string",
        "pattern": "^[A-Z]{3}$"
      },
      "horizonMonths": {
        "type": "integer",
        "minimum": 1,
        "maximum": 120
      }
    }
  },
  "GatewayToolExportReportInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "format": {
        "enum": [
          "markdown",
          "pdf",
          "xlsx",
          "pptx"
        ],
        "description": "markdown by default."
      },
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64,
        "description": "Final run; defaults to the latest."
      }
    }
  },
  "GatewayToolEntry": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "name",
      "title",
      "readOnly",
      "approval",
      "defaultPermission"
    ],
    "properties": {
      "name": {
        "type": "string"
      },
      "title": {
        "type": "string"
      },
      "readOnly": {
        "type": "boolean"
      },
      "approval": {
        "type": "boolean",
        "description": "Peut être soumis à validation (ask)."
      },
      "defaultPermission": {
        "enum": [
          "allow",
          "ask",
          "deny"
        ]
      },
      "rule": {
        "enum": [
          "allow",
          "ask",
          "deny",
          null
        ],
        "description": "Règle commune enregistrée, sinon null."
      }
    }
  },
  "GatewayToolsResult": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "tools"
    ],
    "properties": {
      "tools": {
        "type": "array",
        "items": {
          "$ref": "#/definitions/GatewayToolEntry"
        }
      }
    }
  },
  "GatewayToolListProjectsInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "cursor": {
        "type": "string",
        "pattern": "^[0-9]{1,6}$",
        "description": "Opaque cursor returned by the previous call (nextCursor)."
      },
      "limit": {
        "type": "integer",
        "minimum": 1,
        "maximum": 50,
        "description": "Items per page (50 at most, 20 by default)."
      },
      "includeArchived": {
        "type": "boolean",
        "description": "Include archived items."
      }
    }
  },
  "GatewayToolGetProjectInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64,
        "description": "Project id (list_projects)."
      }
    }
  },
  "GatewayToolListScenariosInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "includeArchived": {
        "type": "boolean",
        "description": "Include archived items."
      }
    }
  },
  "GatewayToolListRunsInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "scenarioId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64,
        "description": "Restrict to one branch."
      },
      "cursor": {
        "type": "string",
        "pattern": "^[0-9]{1,6}$",
        "description": "Opaque cursor returned by the previous call (nextCursor)."
      },
      "limit": {
        "type": "integer",
        "minimum": 1,
        "maximum": 50,
        "description": "Items per page (50 at most, 20 by default)."
      }
    }
  },
  "GatewayToolGetResultsInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64,
        "description": "Final run to read; defaults to the latest."
      }
    }
  },
  "GatewayToolGetProvenanceInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "projectId",
      "runId",
      "metric"
    ],
    "properties": {
      "projectId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "runId": {
        "type": "string",
        "minLength": 1,
        "maxLength": 64
      },
      "metric": {
        "type": "string",
        "pattern": "^[a-z0-9_]{1,40}$",
        "description": "For example profit_p50, loss_probability; with month: cash_p50."
      },
      "month": {
        "type": "integer",
        "minimum": 1,
        "maximum": 600,
        "description": "Month (1 = first) for a monthly metric."
      }
    }
  },
  "GatewayToolLookupBenchmarkInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "indicator"
    ],
    "properties": {
      "indicator": {
        "type": "string",
        "minLength": 1,
        "maxLength": 80,
        "description": "Canonical indicator, for example gross_margin_rate."
      },
      "country": {
        "type": "string",
        "maxLength": 8,
        "description": "ISO country code (US, DE, CI). Without it, only worldwide values."
      },
      "region": {
        "type": "string",
        "maxLength": 120
      },
      "sector": {
        "type": "string",
        "maxLength": 80
      },
      "subsector": {
        "type": "string",
        "maxLength": 80
      },
      "asOf": {
        "type": "string",
        "format": "date",
        "description": "Reference date YYYY-MM-DD."
      }
    }
  },
  "GatewayToolListModelsInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "properties": {}
  },
  "GatewayToolGetRoleGuideInput": {
    "description": "Gateway MCP tool input (ADR 0025).",
    "type": "object",
    "additionalProperties": false,
    "required": [
      "role"
    ],
    "properties": {
      "role": {
        "enum": [
          "interviewer",
          "modeler",
          "narrator",
          "client",
          "banker",
          "competitor"
        ],
        "description": "Describe, quantify, explain; the last three are simulated actors."
      }
    }
  },
  "GatewayToolListTemplatesInput": {
    "description": "Gateway MCP tool input (ADR 0022).",
    "type": "object",
    "additionalProperties": false,
    "properties": {}
  }
}""")
