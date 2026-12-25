import { t } from "@see/i18n";
import type { GatewayJournalEntry } from "@see/protocol";
import { Button, Table, type TableColumn } from "@see/ui";
import { useCallback, useEffect, useState } from "react";

import { toIpcError } from "../../lib/errors";
import { formatDateTime } from "../../lib/format";
import { clearGatewayJournal, listGatewayJournal } from "../../lib/ipc";
import { gatewayToolLabel } from "./ApprovalCenter";
import { outcomeLabel } from "../../lib/statusLabels";

const DECISION_LABELS: Record<string, string> = {
  get allow() { return t("autorisé"); },
  get ask() { return t("validation"); },
  get deny() { return t("refusé"); },
  get journey() { return t("accord de parcours"); },
};

const LIMIT = 100;

interface Props {
  disabled: boolean;
  onError: (message: string) => void;
}

/** Les 100 derniers appels d'agents : jamais d'arguments ni de résultats. */
export function GatewayJournal({ disabled, onError }: Props) {
  const [entries, setEntries] = useState<GatewayJournalEntry[]>([]);
  const [clients, setClients] = useState<string[]>([]);
  const [client, setClient] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await listGatewayJournal({
        limit: LIMIT,
        ...(client ? { client } : {}),
      });
      setEntries(result.entries);
      setClients(result.clients);
    } catch (reason) {
      onError(toIpcError(reason).message);
    }
  }, [client, onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const clear = async () => {
    setBusy(true);
    try {
      await clearGatewayJournal();
      setConfirming(false);
      setClient("");
      await load();
    } catch (reason) {
      onError(toIpcError(reason).message);
    } finally {
      setBusy(false);
    }
  };

  const columns: Array<TableColumn<GatewayJournalEntry>> = [
    { key: "at", header: t("Heure"), render: (entry) => formatDateTime(entry.at) },
    { key: "client", header: t("Agent") },
    { key: "tool", header: t("Outil"), render: (entry) => gatewayToolLabel(entry.tool) },
    {
      key: "decision",
      header: t("Décision"),
      render: (entry) => DECISION_LABELS[entry.decision] ?? entry.decision,
    },
    { key: "durationMs", header: t("Durée (ms)"), mono: true },
    {
      key: "outcome",
      header: t("Résultat"),
      render: (entry) => outcomeLabel(entry.outcome),
    },
  ];

  return (
    <div className="external-agents__section">
      <h3>{t("Journal des appels")}</h3>
      <p className="ui-muted">
        {t("Les {LIMIT} derniers appels, sans le contenu des demandes ni des réponses.", { LIMIT })}
      </p>
      <div className="ui-actions">
        <label className="external-agents__filter">
          {t("Agent")}
          <select
            aria-label={t("Filtrer par agent")}
            value={client}
            onChange={(event) => setClient(event.target.value)}
            disabled={disabled}
          >
            <option value="">{t("Tous")}</option>
            {clients.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <Button variant="ghost" size="small" onClick={() => void load()} disabled={disabled}>
          {t("Actualiser")}
        </Button>
        {confirming ? (
          <>
            <Button variant="danger" size="small" onClick={() => void clear()} disabled={busy}>
              {t("Confirmer : vider le journal")}
            </Button>
            <Button variant="ghost" size="small" onClick={() => setConfirming(false)}>
              {t("Annuler")}
            </Button>
          </>
        ) : (
          <Button
            variant="ghost"
            size="small"
            onClick={() => setConfirming(true)}
            disabled={disabled || entries.length === 0}
          >
            {t("Vider le journal")}
          </Button>
        )}
      </div>
      <Table
        columns={columns}
        rows={entries}
        rowKey={(entry, index) => `${entry.at}-${index}`}
        empty={t("Aucun appel enregistré.")}
      />
    </div>
  );
}
