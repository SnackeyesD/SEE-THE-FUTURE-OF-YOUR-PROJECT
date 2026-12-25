import { t } from "@see/i18n";

const STATUS_LABELS: Record<string, string> = {
  get archived() { return t("archivé"); },
  get trashed() { return t("dans la corbeille"); },
  get verified() { return t("vérifié"); },
  get invalid() { return t("non valide"); },
  get unverified() { return t("non vérifié"); },
  get succeeded() { return t("réussi"); },
  get failed() { return t("échoué"); },
  get timeout() { return t("délai dépassé"); },
  get cancelled() { return t("annulé"); },
  get rejected() { return t("rejeté"); },
  get official() { return t("source officielle"); },
  get study() { return t("étude"); },
  get field() { return t("relevé de terrain"); },
  get estimate() { return t("estimation"); },
  get fresh() { return t("récent"); },
  get aging() { return t("vieillissant"); },
  get stale() { return t("ancien"); },
};

/** Issues d'appel enregistrées en français dans le journal des agents. */
const OUTCOME_LABELS: Record<string, string> = {
  ok: "OK",
  get "arguments invalides"() { return t("arguments invalides"); },
  get "autre modèle choisi"() { return t("autre modèle choisi"); },
  get "délai dépassé"() { return t("délai dépassé"); },
  get "échec"() { return t("échec"); },
  get "refusé"() { return t("refusé"); },
  get "erreur"() { return t("erreur"); },
};

/** Un code inconnu reste affiché tel quel plutôt que masqué. */
export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

export function outcomeLabel(outcome: string): string {
  return OUTCOME_LABELS[outcome] ?? outcome;
}
