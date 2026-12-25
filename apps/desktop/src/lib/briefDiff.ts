const LABELS: ReadonlyArray<readonly [string, string]> = [
  ["problem", "Problème"],
  ["customer", "Client cible"],
  ["valueProposition", "Proposition de valeur"],
  ["revenueModel", "Modèle de revenus"],
  ["costStructure", "Structure de coûts"],
  ["geography", "Zone géographique"],
  ["competitors", "Concurrents"],
  ["constraints", "Contraintes"],
  ["notes", "Notes libres"],
  ["keyAssumptions", "Hypothèses clés"],
  ["currency", "Devise"],
  ["horizonMonths", "Horizon (mois)"],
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
  return LABELS.map(([key, label]) => ({
    key,
    label,
    before: display(before[key]),
    after: display(after[key]),
  })).filter((entry) => entry.before !== entry.after);
}
