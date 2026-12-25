import { t } from "@see/i18n";
import type { GatewayToolEntry } from "@see/protocol";
import { Badge, Button, Table, type TableColumn } from "@see/ui";
import { useCallback, useEffect, useState } from "react";

import { toIpcError } from "../../lib/errors";
import { listGatewayTools, resetGatewayPermissions, setGatewayPermission } from "../../lib/ipc";
import { gatewayToolLabel } from "./ApprovalCenter";

type Decision = "allow" | "ask" | "deny";

const DECISION_LABELS: Record<Decision, string> = {
  get allow() { return t("Autoriser"); },
  get ask() { return t("Demander"); },
  get deny() { return t("Refuser"); },
};

const ALL_CLIENTS = "*";

interface Props {
  disabled: boolean;
  onError: (message: string) => void;
}

/**
 * Décision par outil pour tous les agents (ADR 0023). « Demander » n'est
 * proposé que pour les outils qui savent ouvrir une fenêtre de validation.
 */
export function PermissionTable({ disabled, onError }: Props) {
  const [tools, setTools] = useState<GatewayToolEntry[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setTools((await listGatewayTools()).tools);
    } catch (reason) {
      onError(toIpcError(reason).message);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const change = async (tool: GatewayToolEntry, decision: Decision) => {
    setBusy(true);
    try {
      await setGatewayPermission({ client: ALL_CLIENTS, tool: tool.name, decision });
      await load();
    } catch (reason) {
      onError(toIpcError(reason).message);
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    try {
      await resetGatewayPermissions();
      await load();
    } catch (reason) {
      onError(toIpcError(reason).message);
    } finally {
      setBusy(false);
    }
  };

  const columns: Array<TableColumn<GatewayToolEntry>> = [
    {
      key: "title",
      header: t("Outil"),
      render: (tool) => (
        <span>
          {gatewayToolLabel(tool.name, tool.title)}{" "}
          {tool.readOnly ? <Badge tone="neutral">{t("lecture")}</Badge> : null}
        </span>
      ),
    },
    {
      key: "decision",
      header: t("Décision"),
      width: "170px",
      render: (tool) => {
        const options: Decision[] = tool.approval ? ["allow", "ask", "deny"] : ["allow", "deny"];
        return (
          <select
            aria-label={t("Décision pour {title}", { title: gatewayToolLabel(tool.name, tool.title) })}
            value={tool.rule ?? tool.defaultPermission}
            disabled={disabled || busy}
            onChange={(event) => void change(tool, event.target.value as Decision)}
          >
            {options.map((option) => (
              <option key={option} value={option}>
                {DECISION_LABELS[option]}
                {option === tool.defaultPermission ? t(" (défaut)") : ""}
              </option>
            ))}
          </select>
        );
      },
    },
  ];

  const changed = tools.some((tool) => tool.rule !== null && tool.rule !== undefined);

  return (
    <div className="external-agents__section">
      <h3>{t("Permissions par outil")}</h3>
      <p className="ui-muted">
        {t("S'appliquent à tous les agents. « Demander » ouvre une fenêtre de validation dans l'application.")}
      </p>
      <Table columns={columns} rows={tools} rowKey={(tool) => tool.name} empty={t("Aucun outil.")} />
      <div className="ui-actions">
        <Button variant="ghost" size="small" onClick={() => void reset()} disabled={disabled || busy || !changed}>
          {t("Rétablir les valeurs par défaut")}
        </Button>
      </div>
    </div>
  );
}
