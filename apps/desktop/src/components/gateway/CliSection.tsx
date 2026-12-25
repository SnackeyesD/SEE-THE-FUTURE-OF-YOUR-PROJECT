import { t } from "@see/i18n";
import { Button } from "@see/ui";
import { useEffect, useState } from "react";

import { toIpcError } from "../../lib/errors";
import { type CliStatus, getCliStatus, installCli, uninstallCli } from "../../lib/ipc";

interface Props {
  disabled: boolean;
  onError: (message: string) => void;
}

/** Commande `see` pour les agents qui ont un terminal, et son Skill. */
export function CliSection({ disabled, onError }: Props) {
  const [status, setStatus] = useState<CliStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getCliStatus()
      .then((next) => {
        if (active) setStatus(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const run = async (action: () => Promise<CliStatus>) => {
    setBusy(true);
    try {
      const next = await action();
      setStatus((previous) => ({ ...next, skill: previous?.skill }));
    } catch (reason) {
      onError(toIpcError(reason).message);
    } finally {
      setBusy(false);
    }
  };

  if (!status) return null;
  return (
    <div className="external-agents__section">
      <h3>{t("Terminal : commande see")}</h3>
      <p>
        {t("Pour les agents qui exécutent des commandes (Claude Code, Codex, Gemini CLI) : une commande sobre, branchée sur les mêmes outils et les mêmes permissions que le serveur MCP.")}
      </p>
      {status.installed ? (
        <p>
          {t("Installée :")}{" "}<code>{status.path}</code>
          {status.onPath
            ? null
            : t(" — ajoutez {directory} à votre PATH pour l'appeler par « see ».", { directory: status.directory })}
        </p>
      ) : status.occupied ? (
        <p>
          {t("{path} existe déjà et n'appartient pas à See The Future : il n'est pas modifié. Utilisez « see-the-future cli … » à la place.", { path: status.path })}
        </p>
      ) : (
        <p>
          {t("Crée un lien dans")}{" "}<code>{status.directory}</code>{t(", sans droits administrateur. Réversible.")}
        </p>
      )}
      <div className="ui-actions">
        {status.installed ? (
          <Button
            variant="ghost"
            onClick={() => void run(uninstallCli)}
            disabled={disabled || busy}
          >
            {t("Retirer la commande see")}
          </Button>
        ) : (
          <Button
            onClick={() => void run(installCli)}
            disabled={disabled || busy || status.occupied}
          >
            {t("Installer la commande see")}
          </Button>
        )}
      </div>
      {status.skill ? (
        <>
          <p>
            {t("Skill à copier dans le dossier de Skills de votre agent (par exemple ~/.claude/skills/see-the-future/SKILL.md pour Claude Code) :")}
          </p>
          <pre className="sandbox-logs" aria-label={t("Skill see-the-future")}>
            {status.skill}
          </pre>
        </>
      ) : null}
    </div>
  );
}
