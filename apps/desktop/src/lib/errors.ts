import { getLanguage, t } from "@see/i18n";
import type { JSONRPCErrorObject } from "@see/protocol";

/** Code des erreurs nées dans le shell Tauri ; le motif est dans `data.code`. */
export const SHELL_ERROR = -32100;
const INTERNAL_ERROR = -32603;
const BUDGET_ERROR = -32004;

export type ErrorAction = "retry" | "settings" | null;

/**
 * Erreur IPC structurée. `message` est le texte lisible à afficher ;
 * `detail` garde le message technique d'origine pour le journal.
 */
export class IpcError extends Error {
  readonly code: number;
  readonly kind: string | null;
  readonly data: unknown;
  readonly detail: string;
  readonly action: ErrorAction;
  readonly retryAfter: number | null;

  constructor(error: JSONRPCErrorObject) {
    const data = isRecord(error.data) ? error.data : null;
    const kind = typeof data?.code === "string" ? data.code : null;
    const retryAfter = typeof data?.retryAfter === "number" ? data.retryAfter : null;
    const field = typeof data?.field === "string" ? data.field : null;
    const described = describe(error.code, kind, error.message, retryAfter, field);
    super(described.message);
    this.name = "IpcError";
    this.code = error.code;
    this.kind = kind;
    this.data = error.data;
    this.detail = error.message;
    this.action = described.action;
    this.retryAfter = retryAfter;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isErrorObject(value: unknown): value is JSONRPCErrorObject {
  return isRecord(value) && typeof value.code === "number" && typeof value.message === "string";
}

/** Normalise un rejet d'`invoke` (objet structuré, chaîne ou Error). */
export function toIpcError(reason: unknown): IpcError {
  if (reason instanceof IpcError) return reason;
  if (isErrorObject(reason)) return new IpcError(reason);
  const message = reason instanceof Error ? reason.message : String(reason ?? "");
  return new IpcError({
    code: SHELL_ERROR,
    message: message.replace(/^Error:\s*/i, ""),
    data: { code: "unknown" },
  });
}

interface Described {
  message: string;
  action: ErrorAction;
}

function describe(
  code: number,
  kind: string | null,
  raw: string,
  retryAfter: number | null,
  field: string | null = null,
): Described {
  switch (kind) {
    case "auth_error":
      return {
        message: t("Le fournisseur IA a refusé la clé API. Vérifiez-la dans les réglages."),
        action: "settings",
      };
    case "api_key_missing":
      return {
        message: t("Aucune clé API n'est enregistrée pour ce profil. Ajoutez-la dans les réglages."),
        action: "settings",
      };
    case "budget_exceeded":
      return budgetExceeded();
    case "rate_limit":
      return {
        message:
          retryAfter !== null
            ? t("Le fournisseur IA limite les requêtes. Réessayez dans {retryAfter} s.", { retryAfter: Math.ceil(retryAfter) })
            : t("Le fournisseur IA limite les requêtes. Réessayez dans un instant."),
        action: "retry",
      };
    case "provider_down":
      return {
        message:
          t("Le fournisseur IA est injoignable (réseau ou service indisponible). Réessayez, ou utilisez un modèle local."),
        action: "retry",
      };
    case "context_overflow":
      return {
        message:
          t("La conversation dépasse la capacité du modèle. Choisissez un modèle avec plus de contexte dans les réglages."),
        action: "settings",
      };
    case "model_not_found":
      return {
        message:
          t("Le modèle configuré n'existe pas ou a été retiré par le fournisseur. Choisissez-en un autre dans les réglages."),
        action: "settings",
      };
    case "quota_exceeded":
      return {
        message:
          t("Le quota gratuit du jour de ce fournisseur est épuisé. Passez à une offre payante, changez de fournisseur dans les réglages ou utilisez un modèle local."),
        action: "settings",
      };
    case "invalid_request":
      if (field === "accountId") {
        return { message: `${raw}.`, action: "settings" };
      }
      break;
    case "agent_configuration":
      return { message: t("Configuration de l'agent incomplète : {raw}", { raw }), action: "settings" };
    case "cancelled":
      return { message: t("Réponse annulée."), action: null };
    case "agent_busy":
      return {
        message: t("L'agent répond déjà à un message pour ce projet. Patientez quelques instants."),
        action: null,
      };
    case "timeout":
      return {
        message: t("Le moteur local n'a pas répondu à temps. Votre saisie est conservée : réessayez."),
        action: "retry",
      };
    case "sidecar_stopped":
    case "sidecar_unavailable":
      return {
        message:
          t("Le moteur local s'est arrêté. Il redémarre automatiquement : réessayez dans un instant."),
        action: "retry",
      };
    case "gateway":
      return {
        message:
          t("La passerelle des agents externes n'a pas pu démarrer. Désactivez-la puis réactivez-la ; le détail est dans le journal."),
        action: "retry",
      };
    case "keychain":
      return {
        message: t("Le trousseau du système est inaccessible. Déverrouillez-le puis réessayez."),
        action: "retry",
      };
    default:
      break;
  }
  if (code === BUDGET_ERROR) return budgetExceeded();
  if (code === INTERNAL_ERROR) {
    return {
      message: t("Erreur interne du moteur local. Le détail est enregistré dans le journal."),
      action: "retry",
    };
  }
  return { message: explain(raw), action: null };
}

/** Les motifs techniques sont en français : ailleurs, une phrase traduite les introduit. */
function explain(raw: string): string {
  if (getLanguage() === "fr" || !raw) return raw;
  const translated = t(raw);
  return translated !== raw ? translated : t("L'opération a échoué. Détail technique : {raw}", { raw });
}

function budgetExceeded(): Described {
  return {
    message: t("Le budget IA de ce projet est atteint. Augmentez-le dans les réglages."),
    action: "settings",
  };
}
