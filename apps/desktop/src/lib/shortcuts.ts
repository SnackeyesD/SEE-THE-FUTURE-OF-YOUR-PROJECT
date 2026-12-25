import { t } from "@see/i18n";
export interface ShortcutSpec {
  keys: string;
  label: string;
  scope: string;
}

/** Source unique de l'aide (`?`) et de la documentation des raccourcis. */
export const SHORTCUTS: readonly ShortcutSpec[] = [
  { get keys() { return t("Espace"); }, get label() { return t("Lecture / pause du temps"); }, get scope() { return t("Cockpit"); } },
  { keys: "← / →", get label() { return t("Mois précédent / suivant"); }, get scope() { return t("Cockpit"); } },
  { get keys() { return t("Home / End"); }, get label() { return t("Premier / dernier mois"); }, get scope() { return t("Cockpit"); } },
  { keys: "F", get label() { return t("Plein écran du panneau principal"); }, get scope() { return t("Cockpit"); } },
  { get keys() { return t("Ctrl/Cmd + K"); }, get label() { return t("Palette de commandes"); }, get scope() { return t("Global"); } },
  { get keys() { return t("Ctrl/Cmd + Z"); }, get label() { return t("Annuler"); }, get scope() { return t("Cockpit"); } },
  { get keys() { return t("Ctrl/Cmd + Shift + Z"); }, get label() { return t("Rétablir"); }, get scope() { return t("Cockpit"); } },
  { keys: "1 – 8", get label() { return t("Naviguer entre les vues"); }, get scope() { return t("Global"); } },
  { keys: "?", get label() { return t("Afficher cette aide"); }, get scope() { return t("Global"); } },
  { get keys() { return t("Échap"); }, get label() { return t("Fermer un dialogue ou quitter le plein écran"); }, get scope() { return t("Global"); } },
  { keys: "← / → (bloc)", get label() { return t("Déplacer un événement"); }, get scope() { return t("Frise"); } },
  { get keys() { return t("Shift + ← / →"); }, get label() { return t("Régler la durée"); }, get scope() { return t("Frise"); } },
  { get keys() { return t("Alt + ← / →"); }, get label() { return t("Régler le début"); }, get scope() { return t("Frise"); } },
  { get keys() { return t("Entrée / Suppr"); }, get label() { return t("Éditer / supprimer un événement"); }, get scope() { return t("Frise"); } },
  { get keys() { return t("Ctrl/Cmd + S"); }, get label() { return t("Enregistrer le scénario"); }, get scope() { return t("Cockpit"); } },
];
