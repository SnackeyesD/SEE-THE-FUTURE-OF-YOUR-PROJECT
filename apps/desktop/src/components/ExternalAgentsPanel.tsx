import { t } from "@see/i18n";
import { Badge, Button, Card, CardHeader, InlineAlert } from "@see/ui";
import { useCallback, useEffect, useState } from "react";
import type { GatewayPermissionEntry } from "@see/protocol";
import {
  getGatewayStatus,
  ipcAvailable,
  listGatewayPermissions,
  revokeGatewayAccess,
  revokeGatewayPermission,
  setGatewayEnabled,
  type GatewayPanelStatus,
} from "../lib/ipc";
import { gatewayToolLabel } from "./gateway/ApprovalCenter";
import { CliSection } from "./gateway/CliSection";
import { McpbSection } from "./gateway/McpbSection";
import { GatewayJournal } from "./gateway/GatewayJournal";
import { PermissionTable } from "./gateway/PermissionTable";
import type { LogLevel } from "../lib/logs";

interface Props {
  disabled: boolean;
  onLog: (level: LogLevel, message: string) => void;
}

function quoted(path: string): string {
  return `"${path.replace(/"/g, '\\"')}"`;
}

export function claudeCodeCommand(command: string): string {
  return `claude mcp add see-the-future -- ${quoted(command)} mcp`;
}

export function codexTomlConfig(command: string): string {
  const escaped = command.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `[mcp_servers.see-the-future]\ncommand = "${escaped}"\nargs = ["mcp"]`;
}

export function mcpJsonConfig(command: string): string {
  return JSON.stringify(
    { mcpServers: { "see-the-future": { command, args: ["mcp"] } } },
    null,
    2,
  );
}

function stateLabel(status: GatewayPanelStatus): string {
  if (!status.enabled) return t("Désactivé");
  if (!status.listening) return t("Activé, en attente");
  if (status.connections === 0) return t("Activé, aucun agent connecté");
  const names = status.clients && status.clients.length > 0 ? ` (${status.clients.join(", ")})` : "";
  return status.connections === 1
    ? t("1 agent connecté{names}", { names })
    : t("{connections} agents connectés{names}", { connections: status.connections, names });
}

export function ExternalAgentsPanel({ disabled, onLog }: Props) {
  const [status, setStatus] = useState<GatewayPanelStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [permissions, setPermissions] = useState<GatewayPermissionEntry[]>([]);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const load = useCallback(async () => {
    if (!ipcAvailable) return;
    try {
      setStatus(await getGatewayStatus());
      setPermissions(
        (await listGatewayPermissions()).permissions.filter((entry) => entry.client !== "*"),
      );
      setError("");
    } catch (reason) {
      setError(String(reason));
    }
  }, []);

  useEffect(() => {
    if (!disabled) void load();
  }, [disabled, load]);

  const run = async (action: () => Promise<GatewayPanelStatus>, success: string) => {
    setBusy(true);
    try {
      setStatus(await action());
      setError("");
      onLog("success", success);
    } catch (reason) {
      setError(String(reason));
      onLog("error", t("Agents externes : {reason}", { reason: String(reason) }));
    } finally {
      setBusy(false);
    }
  };

  const enabled = status?.enabled ?? false;

  const revokeRule = async (entry: GatewayPermissionEntry) => {
    setBusy(true);
    try {
      await revokeGatewayPermission({ client: entry.client, tool: entry.tool });
      setPermissions(
        (await listGatewayPermissions()).permissions.filter((item) => item.client !== "*"),
      );
      onLog("success", t("Autorisation retirée : {tool} ({client}).", { tool: gatewayToolLabel(entry.tool), client: entry.client }));
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader
        eyebrow={t("Agents externes")}
        title={t("Connecter un agent IA (MCP)")}
        description={t("Claude, Codex ou un autre agent peut lire vos projets et lancer des simulations. Les chiffres viennent toujours du moteur local.")}
        action={
          status ? <Badge tone={enabled ? "ok" : "neutral"}>{stateLabel(status)}</Badge> : null
        }
      />

      {!ipcAvailable ? (
        <InlineAlert title={t("Disponible dans l'application de bureau")}>
          {t("La passerelle n'existe pas en mode web.")}
        </InlineAlert>
      ) : null}

      {error ? (
        <InlineAlert tone="danger" title={t("Passerelle indisponible")}>
          {error}
        </InlineAlert>
      ) : null}

      {status && !enabled ? (
        <InlineAlert title={t("Désactivée par défaut")}>
          {t("Une fois activée, un agent lancé par vous pourra lire vos projets (brief, hypothèses, résultats), lancer des simulations et proposer des changements que vous validez ici. Il enverra ce qu'il lit à son propre fournisseur d'IA. Aucun port réseau n'est ouvert.")}
        </InlineAlert>
      ) : null}

      <div className="ui-actions">
        <Button
          onClick={() =>
            void run(
              () => setGatewayEnabled(!enabled),
              enabled ? t("Agents externes désactivés.") : t("Agents externes activés."),
            )
          }
          disabled={disabled || busy || !status}
        >
          {enabled ? t("Désactiver") : t("Activer les agents externes")}
        </Button>
        {enabled && !confirmRevoke ? (
          <Button variant="ghost" onClick={() => setConfirmRevoke(true)} disabled={disabled || busy}>
            {t("Révoquer l'accès")}
          </Button>
        ) : null}
        {enabled && confirmRevoke ? (
          <>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmRevoke(false);
                void run(
                  revokeGatewayAccess,
                  t("Accès des agents révoqué : les agents connectés sont déconnectés."),
                );
              }}
              disabled={disabled || busy}
            >
              {t("Confirmer : déconnecter tous les agents")}
            </Button>
            <Button variant="ghost" onClick={() => setConfirmRevoke(false)}>
              {t("Annuler")}
            </Button>
          </>
        ) : null}
      </div>

      {permissions.length > 0 ? (
        <div>
          <p>{t("Toujours autorisé sans validation :")}</p>
          <ul className="external-agents__rules" aria-label={t("Outils toujours autorisés")}>
            {permissions.map((entry) => (
              <li key={`${entry.client}:${entry.tool}`}>
                <span>
                  {gatewayToolLabel(entry.tool)} · {entry.client}
                </span>
                <Button
                  variant="ghost"
                  size="small"
                  onClick={() => void revokeRule(entry)}
                  disabled={disabled || busy}
                >
                  {t("Retirer")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {enabled && status?.command ? (
        <div>
          <p>{t("Claude Code :")}</p>
          <pre className="sandbox-logs" aria-label={t("Commande Claude Code")}>
            {claudeCodeCommand(status.command)}
          </pre>
          <p>{t("Codex (fichier config.toml) :")}</p>
          <pre className="sandbox-logs" aria-label={t("Configuration Codex")}>
            {codexTomlConfig(status.command)}
          </pre>
          <p>{t("Claude Desktop, Gemini CLI, Cursor (configuration JSON) :")}</p>
          <pre className="sandbox-logs" aria-label={t("Configuration MCP JSON")}>
            {mcpJsonConfig(status.command)}
          </pre>
          <p>
            {t("Aucun secret dans ces lignes : l'agent s'authentifie auprès de l'application ouverte.{value}", { value: status.toolCount === 0
              ? t(" Aucun outil n'est encore exposé dans cette version.")
              : t(" {toolCount} outils disponibles.", { toolCount: status.toolCount }) })}
          </p>
        </div>
      ) : null}
      {status ? (
        <>
          <PermissionTable disabled={disabled} onError={setError} />
          <GatewayJournal disabled={disabled} onError={setError} />
          {enabled && status.mcpbSupported ? (
            <McpbSection disabled={disabled} onError={setError} />
          ) : null}
          {enabled ? <CliSection disabled={disabled} onError={setError} /> : null}
        </>
      ) : null}
    </Card>
  );
}
