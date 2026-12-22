import { Button } from "@see/ui";
import { useState } from "react";

import { toIpcError } from "../../lib/errors";
import { type McpbPackage, openMcpb, prepareMcpb } from "../../lib/ipc";

interface Props {
  disabled: boolean;
  onError: (message: string) => void;
}

/** Paquet `.mcpb` construit sur place ; la commande est montrée avant d'être lancée. */
export function McpbSection({ disabled, onError }: Props) {
  const [prepared, setPrepared] = useState<McpbPackage | null>(null);
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async <T,>(action: () => Promise<T>, done: (value: T) => void) => {
    setBusy(true);
    try {
      done(await action());
    } catch (reason) {
      onError(toIpcError(reason).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="external-agents__section">
      <h3>Claude Desktop</h3>
      <p>
        Installe See The Future comme extension de Claude Desktop : un paquet .mcpb est créé sur
        cet ordinateur (il pointe vers l'application installée et ne contient aucun secret), puis
        ouvert avec Claude Desktop qui demande confirmation.
      </p>
      {prepared?.command ? (
        <>
          <p>Commande qui sera exécutée :</p>
          <pre className="sandbox-logs" aria-label="Commande d'installation Claude Desktop">
            {prepared.command}
          </pre>
          {opened ? (
            <p>Paquet ouvert : confirmez l'installation dans Claude Desktop.</p>
          ) : null}
        </>
      ) : null}
      <div className="ui-actions">
        {prepared?.command ? (
          <Button
            onClick={() => void run(openMcpb, () => setOpened(true))}
            disabled={disabled || busy}
          >
            Ouvrir avec Claude Desktop
          </Button>
        ) : (
          <Button onClick={() => void run(prepareMcpb, setPrepared)} disabled={disabled || busy}>
            Installer dans Claude Desktop
          </Button>
        )}
      </div>
    </div>
  );
}
