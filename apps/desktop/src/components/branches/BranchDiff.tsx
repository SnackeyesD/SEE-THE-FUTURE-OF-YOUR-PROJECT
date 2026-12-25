import { t } from "@see/i18n";
import { Badge } from "@see/ui";

import { formatNumber } from "../../lib/format";
import type { DiffEntry, DiffEntryKind } from "../../lib/scenarioDiff";

const KIND_LABELS: Record<DiffEntryKind, string> = {
  get added() { return t("ajouté"); },
  get removed() { return t("supprimé"); },
  get changed() { return t("modifié"); },
  get "event-added"() { return t("événement ajouté"); },
  get "event-removed"() { return t("événement supprimé"); },
  get "event-changed"() { return t("événement modifié"); },
};

const KIND_TONES: Record<DiffEntryKind, "neutral" | "ok" | "warn" | "danger"> = {
  added: "ok",
  removed: "danger",
  changed: "warn",
  "event-added": "ok",
  "event-removed": "danger",
  "event-changed": "warn",
};

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") {
    return Number.isInteger(value) ? formatNumber(value) : formatNumber(value, 2);
  }
  if (typeof value === "boolean") return value ? t("actif") : t("inactif");
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value.every((item) => typeof item === "number")
      ? value.map((item) => formatNumber(item as number, 2)).join(", ")
      : JSON.stringify(value);
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

function groupOf(entry: DiffEntry): "headers" | "assumptions" | "events" {
  if (entry.path.startsWith("assumptions.")) return "assumptions";
  if (entry.path.startsWith("events[")) return "events";
  return "headers";
}

const GROUPS: Array<{ id: "headers" | "assumptions" | "events"; title: string }> = [
  { id: "headers", get title() { return t("En-tête du scénario"); } },
  { id: "assumptions", get title() { return t("Hypothèses"); } },
  { id: "events", get title() { return t("Événements"); } },
];

/**
 * Diff lisible des hypothèses, événements et champs d'en-tête. Les valeurs
 * sont formatées à l'affichage ; le diff lui-même reste brut et testable.
 */
export function BranchDiff({
  entries,
  leftLabel = t("Branche A"),
  rightLabel = t("Branche B"),
}: {
  entries: readonly DiffEntry[];
  leftLabel?: string;
  rightLabel?: string;
}) {
  if (entries.length === 0) {
    return (
      <p className="ui-muted" role="status">
        {t("Aucune différence entre les deux branches.")}
      </p>
    );
  }

  return (
    <div className="branch-diff">
      {GROUPS.map((group) => {
        const rows = entries.filter((entry) => groupOf(entry) === group.id);
        if (rows.length === 0) return null;
        return (
          <section key={group.id} aria-labelledby={`diff-${group.id}`}>
            <h3 id={`diff-${group.id}`}>{group.title}</h3>
            <div className="branch-diff__table">
              <table>
                <caption className="ui-visually-hidden">
                  {t("{title} — différences entre {leftLabel} et {rightLabel}", { title: group.title, leftLabel, rightLabel })}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{t("Élément")}</th>
                    <th scope="col">{leftLabel}</th>
                    <th scope="col">{rightLabel}</th>
                    <th scope="col">{t("Changement")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.path}>
                      <th scope="row">
                        {row.label}
                        <span className="ui-muted branch-diff__path">{row.path}</span>
                      </th>
                      <td>{formatValue(row.before)}</td>
                      <td>{formatValue(row.after)}</td>
                      <td>
                        <Badge tone={KIND_TONES[row.kind]}>{KIND_LABELS[row.kind]}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
