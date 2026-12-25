import { msg, t } from "@see/i18n";
const LABELS: ReadonlyArray<readonly [string, string]> = [
  ["problem", msg("Problème")],
  ["customer", msg("Client cible")],
  ["valueProposition", msg("Proposition de valeur")],
  ["revenueModel", msg("Modèle de revenus")],
  ["costStructure", msg("Structure de coûts")],
  ["geography", msg("Zone géographique")],
  ["competitors", msg("Concurrents")],
  ["constraints", msg("Contraintes")],
  ["notes", msg("Notes libres")],
  ["keyAssumptions", msg("Hypothèses clés")],
  ["currency", msg("Devise")],
  ["horizonMonths", msg("Horizon (mois)")],
];

export interface BriefDiffEntry {
  key: string;
  label: string;
  /** null : champ vide. */
  before: string | null;
  after: string | null;
}

function display(value: unknown): string | null {
  if (Array.isArray(value)) return value.length > 0 ? value.join(" · ") : null;
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

/** Champs du brief ajoutés, modifiés ou vidés, dans l'ordre de l'écran Brief. */
export function diffBriefs(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): BriefDiffEntry[] {
  return LABELS.map(([key, text]) => ({
    key,
    label: t(text),
    before: display(before[key]),
    after: display(after[key]),
  })).filter((entry) => entry.before !== entry.after);
}
