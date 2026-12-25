import { t } from "@see/i18n";
import type { BranchRef } from "@see/protocol";
import { Badge, Button } from "@see/ui";
import { useState } from "react";

import { formatDateTime, formatNumber } from "../../lib/format";

export interface BranchListProps {
  branches: readonly BranchRef[];
  activeBranchId: string | null;
  compareIds: readonly string[];
  limitReached: boolean;
  busy?: boolean;
  onSelectCompare?: (scenarioId: string) => void;
  onOpen?: (branch: BranchRef) => void;
  onDuplicate?: (branch: BranchRef, label: string) => void;
  onRename?: (branch: BranchRef, name: string) => void;
  onArchive?: (branch: BranchRef) => void;
  onUnarchive?: (branch: BranchRef) => void;
}

function displayName(branch: BranchRef): string {
  return branch.branchLabel?.trim() || branch.name;
}

const AGENT_BRANCH = /^agent\/([^/]+)\//;

/** Client de l'agent externe qui a proposé la branche (ADR 0023), sinon null. */
export function proposingAgent(branch: BranchRef): string | null {
  return AGENT_BRANCH.exec(branch.branchLabel ?? "")?.[1] ?? null;
}

/**
 * Liste plate des branches (phase 13). Pas de hiérarchie complexe : un badge
 * « branche de … » suffit, et les actions sont explicites. Les formulaires
 * de renommage et de duplication restent locaux au composant.
 */
export function BranchList({
  branches,
  activeBranchId,
  compareIds,
  limitReached,
  busy = false,
  onSelectCompare,
  onOpen,
  onDuplicate,
  onRename,
  onArchive,
  onUnarchive,
}: BranchListProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [duplicateDraft, setDuplicateDraft] = useState("");

  const parentNames = new Map(
    branches.map((branch) => [branch.scenarioId, displayName(branch)]),
  );

  function startRename(branch: BranchRef): void {
    setRenamingId(branch.scenarioId);
    setRenameDraft(displayName(branch));
  }

  function submitRename(branch: BranchRef): void {
    const name = renameDraft.trim();
    if (!name) return;
    onRename?.(branch, name);
    setRenamingId(null);
  }

  function startDuplicate(branch: BranchRef): void {
    setDuplicatingId(branch.scenarioId);
    setDuplicateDraft(t("{name} — variante", { name: displayName(branch) }));
  }

  function submitDuplicate(branch: BranchRef): void {
    const label = duplicateDraft.trim();
    if (!label) return;
    onDuplicate?.(branch, label);
    setDuplicatingId(null);
  }

  return (
    <div className="branch-list">
      <ul className="branch-list__items">
        {branches.map((branch) => {
          const archived = branch.archivedAt !== null;
          const selected = compareIds.includes(branch.scenarioId);
          return (
            <li
              key={branch.scenarioId}
              className="branch-list__item"
              data-active={branch.scenarioId === activeBranchId}
            >
              <div className="branch-list__head">
                <div>
                  <strong>{displayName(branch)}</strong>
                  {branch.scenarioId === activeBranchId ? (
                    <Badge tone="ok">{t("branche courante")}</Badge>
                  ) : null}
                  {archived ? <Badge tone="neutral">{t("archivée")}</Badge> : null}
                  {proposingAgent(branch) ? (
                    <Badge tone="warn">{t("proposée par {branch}", { branch: proposingAgent(branch) })}</Badge>
                  ) : null}
                  {branch.parentId ? (
                    <span className="ui-muted">
                      {t("branche de {parentId}", { parentId: parentNames.get(branch.parentId) ?? t("scénario source") })}
                    </span>
                  ) : (
                    <span className="ui-muted">{t("scénario racine")}</span>
                  )}
                </div>
                <div className="ui-actions">
                  <Button
                    variant={selected ? "primary" : "ghost"}
                    size="small"
                    aria-pressed={selected}
                    aria-label={t("Comparer la branche {branch}", { branch: displayName(branch) })}
                    onClick={() => onSelectCompare?.(branch.scenarioId)}
                  >
                    {selected ? t("Comparée") : t("Comparer")}
                  </Button>
                  <Button
                    variant="secondary"
                    size="small"
                    disabled={busy || archived}
                    onClick={() => onOpen?.(branch)}
                  >
                    {t("Ouvrir")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="small"
                    disabled={busy || archived}
                    onClick={() => startRename(branch)}
                  >
                    {t("Renommer")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="small"
                    disabled={busy || archived || limitReached}
                    title={
                      limitReached
                        ? t("Limite de 20 branches actives atteinte")
                        : undefined
                    }
                    onClick={() => startDuplicate(branch)}
                  >
                    {t("Dupliquer")}
                  </Button>
                  {archived ? (
                    <Button
                      variant="ghost"
                      size="small"
                      disabled={busy}
                      onClick={() => onUnarchive?.(branch)}
                    >
                      {t("Restaurer")}
                    </Button>
                  ) : (
                    <Button
                      variant="danger"
                      size="small"
                      disabled={busy}
                      onClick={() => onArchive?.(branch)}
                    >
                      {t("Archiver")}
                    </Button>
                  )}
                </div>
              </div>
              <div className="branch-list__meta ui-muted">
                <span>{t("Mise à jour {updatedAt}", { updatedAt: formatDateTime(branch.updatedAt) })}</span>
                {branch.seed === null ? (
                  <span>{t("Aucun run final")}</span>
                ) : (
                  <span>{t("Graine du dernier run final : {seed}", { seed: formatNumber(branch.seed) })}</span>
                )}
                {branch.lastFinalRunId ? (
                  <span>{t("Run {slice}…", { slice: branch.lastFinalRunId.slice(0, 8) })}</span>
                ) : null}
              </div>

              {renamingId === branch.scenarioId ? (
                <form
                  className="branch-list__form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitRename(branch);
                  }}
                >
                  <label>
                    <span>{t("Nouveau nom")}</span>
                    <input
                      value={renameDraft}
                      onChange={(event) => setRenameDraft(event.target.value)}
                      aria-label={t("Nouveau nom pour {branch}", { branch: displayName(branch) })}
                    />
                  </label>
                  <Button type="submit" size="small" disabled={!renameDraft.trim()}>
                    {t("Valider")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="small"
                    onClick={() => setRenamingId(null)}
                  >
                    {t("Annuler")}
                  </Button>
                </form>
              ) : null}

              {duplicatingId === branch.scenarioId ? (
                <form
                  className="branch-list__form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitDuplicate(branch);
                  }}
                >
                  <label>
                    <span>{t("Libellé de la branche")}</span>
                    <input
                      value={duplicateDraft}
                      onChange={(event) => setDuplicateDraft(event.target.value)}
                      aria-label={t("Libellé de la branche issue de {branch}", { branch: displayName(branch) })}
                    />
                  </label>
                  <Button type="submit" size="small" disabled={!duplicateDraft.trim()}>
                    {t("Créer la branche")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="small"
                    onClick={() => setDuplicatingId(null)}
                  >
                    {t("Annuler")}
                  </Button>
                </form>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
