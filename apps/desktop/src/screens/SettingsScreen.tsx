import { LANGUAGES, t, type Language } from "@see/i18n";
import type {
  AgentPermissionListResult,
  AgentPermissionMode,
  AgentToolsResult,
  HealthResult,
  Project,
  SidecarStatus,
} from "@see/protocol";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  InlineAlert,
  SelectField,
  Table,
} from "@see/ui";
import { useCallback, useEffect, useState } from "react";
import { BenchmarkPacksPanel } from "../components/BenchmarkPacksPanel";
import { ExternalAgentsPanel } from "../components/ExternalAgentsPanel";
import { ProvidersPanel } from "../components/ProvidersPanel";
import { SandboxAuditPanel } from "../components/SandboxReviewPanel";
import {
  agentTools,
  appLogTail,
  deleteAgentPermission,
  listAgentPermissions,
  setAgentPermission,
} from "../lib/ipc";
import {
  clearCrashEntries,
  isCrashLogEnabled,
  readCrashEntries,
  setCrashLogEnabled,
} from "../lib/crashlog";
import { buildDiagnostic, diagnosticFilename } from "../lib/diagnostic";
import { downloadText } from "../lib/download";
import { formatDateTime } from "../lib/format";
import type { LogLevel } from "../lib/logs";
import { APP_VERSION } from "../lib/version";

interface Props {
  project: Project;
  disabled: boolean;
  status: SidecarStatus | null;
  health: HealthResult | null;
  locale: Language;
  logs: Array<{ id: number; at: string; level: LogLevel; message: string }>;
  onLog: (level: LogLevel, message: string) => void;
  onLocale: (locale: Language) => void;
  onPing: () => Promise<void>;
  onRestart: () => Promise<void>;
}

export function SettingsScreen({
  project,
  disabled,
  status,
  health,
  locale,
  logs,
  onLog,
  onLocale,
  onPing,
  onRestart,
}: Props) {
  const [permissions, setPermissions] = useState<AgentPermissionListResult | null>(null);
  const [tools, setTools] = useState<AgentToolsResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [crashLog, setCrashLog] = useState(isCrashLogEnabled);

  const loadPermissions = useCallback(async () => {
    if (disabled) return;
    try {
      const [permissionResult, toolResult] = await Promise.all([
        listAgentPermissions({ projectId: project.id }),
        agentTools(),
      ]);
      setPermissions(permissionResult);
      setTools(toolResult);
    } catch (reason) {
      onLog("error", t("Permissions: {reason}", { reason: String(reason) }));
    }
  }, [disabled, onLog, project.id]);

  useEffect(() => {
    void loadPermissions();
  }, [loadPermissions]);

  const defaultDecisionFor = (tool: string): AgentPermissionMode => {
    const value = permissions?.defaults?.[tool];
    return value === "allow" || value === "ask" || value === "deny" ? value : "ask";
  };

  const decisionFor = (tool: string): AgentPermissionMode => {
    const override = permissions?.permissions.find(
      (item) => item.tool === tool && item.scope === "project",
    );
    return override?.decision ?? defaultDecisionFor(tool);
  };

  const changeDecision = async (tool: string, decision: AgentPermissionMode) => {
    setBusy(true);
    try {
      const result = await setAgentPermission({
        projectId: project.id,
        tool,
        scope: "project",
        decision,
      });
      setPermissions(result);
      onLog("success", t("Permission {tool} : {decision}.", { tool, decision }));
    } catch (reason) {
      onLog("error", t("Permission {tool}: {reason}", { tool, reason: String(reason) }));
    } finally {
      setBusy(false);
    }
  };

  const resetDecision = async (tool: string) => {
    setBusy(true);
    try {
      const result = await deleteAgentPermission({
        projectId: project.id,
        tool,
        scope: "project",
      });
      setPermissions(result);
    } catch (reason) {
      onLog("error", t("Réinitialisation {tool}: {reason}", { tool, reason: String(reason) }));
    } finally {
      setBusy(false);
    }
  };

  const exportDiagnostic = async () => {
    let fileLog: string[] = [];
    try {
      fileLog = await appLogTail(100);
    } catch (reason) {
      onLog("error", t("Journal technique illisible : {reason}", { reason: String(reason) }));
    }
    const content = buildDiagnostic({
      appVersion: APP_VERSION,
      locale,
      userAgent: navigator.userAgent,
      status,
      health,
      logs,
      crashes: readCrashEntries(),
      fileLog,
      projectNames: [project.name],
    });
    if (
      !downloadText(
        diagnosticFilename(),
        content,
        "application/json;charset=utf-8",
      )
    ) {
      onLog("error", t("Le téléchargement du diagnostic n'est pas disponible ici."));
      return;
    }
    onLog("success", t("Diagnostic local exporté (sans projet ni clé)."));
  };

  const toggleCrashLog = (enabled: boolean) => {
    if (!setCrashLogEnabled(enabled)) {
      onLog("error", t("La préférence n'a pas pu être enregistrée."));
      return;
    }
    setCrashLog(enabled);
    if (enabled) {
      onLog("info", t("Journal local des erreurs activé : aucun envoi réseau."));
    } else {
      clearCrashEntries();
      onLog("info", t("Journal local des erreurs désactivé et effacé."));
    }
  };

  return (
    <div className="screen">
      <div className="screen__heading">
        <div>
          <p className="ui-eyebrow">{t("Réglages")}</p>
          <h1>{t("Fournisseurs, permissions, diagnostic")}</h1>
          <p className="ui-muted">
            {t("Les clés restent dans le trousseau. Les permissions sont appliquées côté agent.")}
          </p>
        </div>
        <div className="ui-actions">
          <Badge tone={status?.running ? "ok" : "danger"}>
            {status?.running ? t("Sidecar actif") : t("Sidecar arrêté")}
          </Badge>
          <SelectField
            label={t("Langue")}
            value={locale}
            onChange={(event) => onLocale(event.target.value as Language)}
          >
            {LANGUAGES.map((language) => (
              <option key={language.id} value={language.id}>
                {language.beta ? `${language.label} (${t("bêta")})` : language.label}
              </option>
            ))}
          </SelectField>
        </div>
      </div>

      <ProvidersPanel disabled={disabled} onLog={onLog} initialProjectId={project.id} />

      <BenchmarkPacksPanel disabled={disabled} onLog={onLog} />

      <ExternalAgentsPanel disabled={disabled} onLog={onLog} />

      <SandboxAuditPanel projectId={project.id} disabled={disabled} onLog={onLog} />

      <Card>
        <CardHeader
          eyebrow={t("Sécurité de l'agent")}
          title={t("Permissions par outil")}
          description={t("Un refus gagne toujours. Les scripts demandent toujours une revue humaine.")}
          action={
            <Button variant="ghost" size="small" onClick={() => void loadPermissions()} disabled={busy}>
              {t("Recharger")}
            </Button>
          }
        />
        {!permissions ? (
          <p className="ui-muted">{t("Chargement des permissions…")}</p>
        ) : (
          <div className="permission-table">
            {tools?.tools.map((tool) => {
              const alwaysAsk = permissions.alwaysAsk.includes(tool.name);
              const decision = decisionFor(tool.name);
              return (
                <div className="permission-row" key={tool.name}>
                  <div>
                    <strong>{tool.name}</strong>
                    <p className="ui-muted">{tool.description}</p>
                    <span className="ui-muted">
                      {t("Défaut : {defaults}{value}", { defaults: String(permissions.defaults[tool.name] ?? tool.defaultPermission), value: alwaysAsk ? t(" · toujours demander") : "" })}
                    </span>
                  </div>
                  <SelectField
                    label={t("Décision")}
                    value={decision}
                    disabled={busy || alwaysAsk}
                    onChange={(event) =>
                      void changeDecision(tool.name, event.target.value as AgentPermissionMode)
                    }
                  >
                    <option value="allow">{t("Autoriser")}</option>
                    <option value="ask">{t("Demander")}</option>
                    <option value="deny">{t("Refuser")}</option>
                  </SelectField>
                  <Button
                    variant="ghost"
                    size="small"
                    onClick={() => void resetDecision(tool.name)}
                    disabled={busy}
                  >
                    {t("Défaut")}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
        {permissions && permissions.events.length > 0 ? (
          <details className="details">
            <summary>{t("Journal des décisions ({length})", { length: permissions.events.length })}</summary>
            <Table
              columns={[
                { key: "createdAt", header: t("Date"), mono: true, render: (event) => formatDateTime(event.createdAt) },
                { key: "tool", header: t("Outil") },
                { key: "decision", header: t("Décision") },
                {
                  key: "actor",
                  header: t("Source"),
                  render: (event) => <span className="ui-muted">{event.actor}</span>,
                },
              ]}
              rows={permissions.events.slice(-12).reverse()}
              rowKey={(event) => event.id}
            />
          </details>
        ) : null}
      </Card>

      <Card>
        <CardHeader
          eyebrow={t("Diagnostic")}
          title={t("Runtime local")}
          description={t("Le shell Rust supervise le sidecar Python et son protocole JSON-RPC.")}
        />
        <div className="split">
          <div className="ui-stack">
            <Table
              columns={[
                { key: "measure", header: t("Mesure") },
                { key: "value", header: t("Valeur"), mono: true },
              ]}
              rows={[
                { measure: t("État sidecar"), value: status?.running ? t("en marche") : t("arrêté") },
                { measure: "PID", value: status?.pid ?? "—" },
                { measure: "Python", value: health?.python ?? "—" },
                { measure: t("Protocole"), value: health?.protocolVersion ?? "—" },
              ]}
              rowKey={(row) => row.measure}
            />
            <div className="ui-actions">
              <Button variant="secondary" onClick={() => void onPing()} disabled={disabled}>
                {t("Ping")}
              </Button>
              <Button variant="secondary" onClick={() => void onRestart()} disabled={disabled}>
                {t("Redémarrer")}
              </Button>
              <Button variant="primary" onClick={() => void exportDiagnostic()}>
                {t("Exporter le diagnostic")}
              </Button>
            </div>
            <label className="ui-field ui-field--checkbox">
              <input
                type="checkbox"
                checked={crashLog}
                onChange={(event) => toggleCrashLog(event.target.checked)}
              />
              <span>{t("Journal local des erreurs (désactivé par défaut)")}</span>
            </label>
            <p className="ui-muted">
              {crashLog
                ? t("Entrées locales : {length}, nettoyées avant export. Aucun envoi réseau.", { length: readCrashEntries().length })
                : t("Aucun journal d'erreurs n'est conservé. Le diagnostic reste téléchargeable à la demande.")}
            </p>
          </div>
          <div>
            <h3>{t("Journal récent")}</h3>
            <Table
              columns={[
                { key: "at", header: t("Heure"), mono: true },
                {
                  key: "level",
                  header: t("Niveau"),
                  render: (entry) => (
                    <Badge tone={entry.level === "success" ? "ok" : entry.level === "error" ? "danger" : "neutral"}>
                      {entry.level}
                    </Badge>
                  ),
                },
                { key: "message", header: t("Événement") },
              ]}
              rows={logs.slice(-12)}
              rowKey={(entry) => entry.id}
              empty={t("Aucun événement.")}
            />
          </div>
        </div>
        <InlineAlert tone="neutral" title={t("Fonctionne hors ligne")}>
          {t("L'application reste utilisable avec Ollama. Aucun cloud n'est requis pour créer un brief, simuler ou lire les résultats.")}
        </InlineAlert>
      </Card>

      <Card>
        <CardHeader
          eyebrow={t("À propos")}
          title="See The Future"
          description={t("Simulation Monte Carlo locale pour évaluer un projet avant de s'engager.")}
        />
        <Table
          columns={[
            { key: "label", header: t("Élément") },
            { key: "value", header: t("Valeur"), mono: true },
          ]}
          rows={[
            { label: t("Version de l'application"), value: APP_VERSION },
            { label: t("Protocole IPC"), value: health?.protocolVersion ?? t("non disponible") },
            { label: "Sidecar", value: health?.sidecarVersion ?? t("non disponible") },
            { label: t("Licence"), value: "MIT" },
          ]}
          rowKey={(row) => row.label}
        />
        <InlineAlert tone="warn" title={t("Mentions de transparence")}>
          {t("Les résultats sont des simulations basées sur vos hypothèses, pas une prévision garantie. Chaque dossier porte sa graine et sa version de moteur : deux runs ne se comparent que si ces valeurs sont identiques.")}
        </InlineAlert>
        <details className="details">
          <summary>{t("Guide rapide (2 minutes)")}</summary>
          <ol className="ui-stack">
            <li>
              <strong>{t("Projets")}</strong>{" "}{t("→ « Partir d'un projet d'exemple » : importez l'exemple de votre choix.")}
            </li>
            <li>
              {t("Vérifiez les hypothèses marquées « estimation » dans")}
              <strong>{" "}{t("Hypothèses")}</strong>.
            </li>
            <li>
              {t("Lancez un calcul")}{" "}<strong>{t("final")}</strong>{" "}{t("dans")}{" "}<strong>{t("Simulation")}</strong>{t(". Un brouillon n'est jamais conservé.")}
            </li>
            <li>
              {t("Lisez P10/P50/P90 et la probabilité de perte dans")}
              <strong>{" "}{t("Résultats")}</strong>{t(", puis exportez le dossier ou le PDF.")}
            </li>
            <li>
              {t("Pour comparer deux runs, vérifiez qu'ils partagent la même graine et la même version de moteur.")}
            </li>
          </ol>
        </details>
        <details className="details">
          <summary>{t("Confidentialité et conditions d'utilisation (provisoires)")}</summary>
          <div className="ui-stack">
            <p>
              <strong>{t("Données locales.")}</strong>{" "}{t("Projets, scénarios, runs, branches et diagnostics restent sur cette machine. Aucun compte ni synchronisation n'est requis.")}
            </p>
            <p>
              <strong>{t("Fournisseur IA.")}</strong>{" "}{t("Si vous configurez un fournisseur, seuls le brief, les hypothèses et le payload de provenance minimal lui sont envoyés pour produire une explication. La clé reste dans le trousseau du système.")}
            </p>
            <p>
              <strong>{t("Télémétrie.")}</strong>{" "}{t("Aucun envoi automatique. Le journal local d'erreurs est désactivé par défaut et l'export de diagnostic masque clés, chemins, courriels et noms de projets.")}
            </p>
            <p>
              <strong>{t("Usage.")}</strong>{" "}{t("L'outil aide à décider, il ne garantit ni profit, ni financement, ni conformité réglementaire. Vous restez responsable des hypothèses saisies et des décisions prises.")}
            </p>
          </div>
        </details>
      </Card>
    </div>
  );
}
