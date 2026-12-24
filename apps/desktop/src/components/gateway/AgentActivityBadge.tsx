import { t } from "@see/i18n";
import { Badge } from "@see/ui";
import { useEffect, useState } from "react";

import { getGatewayStatus, ipcAvailable, onGatewayConnections } from "../../lib/ipc";

export function activityLabel(clients: readonly string[]): string {
  const names = [...new Set(clients)].join(", ");
  return clients.length === 1
    ? t("Un agent consulte vos projets ({names})", { names })
    : t("{length} agents consultent vos projets ({names})", { length: clients.length, names });
}

/** Indicateur visible tant qu'un agent externe est connecté (ADR 0023). */
export function AgentActivityBadge() {
  const [clients, setClients] = useState<string[]>([]);

  useEffect(() => {
    if (!ipcAvailable) return;
    let active = true;
    let unlisten: (() => void) | undefined;
    void onGatewayConnections((next) => setClients(next)).then((stop) => {
      if (active) unlisten = stop;
      else stop();
    });
    void getGatewayStatus()
      .then((status) => {
        if (active) setClients(status.clients ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  if (clients.length === 0) return null;
  return (
    <span role="status">
      <Badge tone="warn">{activityLabel(clients)}</Badge>
    </span>
  );
}
