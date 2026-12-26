import { msg, t } from "@see/i18n";
import type {
  AgentDelta,
  AgentPendingPermission,
  AgentSession,
  Project,
  RoleName,
} from "@see/protocol";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  InlineAlert,
  TextareaField,
} from "@see/ui";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { clearDraftIfUnchanged, mergeUnsent, readDraft, writeDraft } from "../lib/drafts";
import { onAgentDelta } from "../lib/ipc";

interface Props {
  project: Project;
  session: AgentSession | null;
  pending: AgentPendingPermission[];
  roles: RoleName[];
  busy: boolean;
  error: string;
  /** Action proposée avec l'erreur : ouvrir les réglages pour une clé ou un budget. */
  errorAction?: "retry" | "settings" | null;
  /** Résout `true` si l'agent a répondu ; `false` si l'envoi a échoué. */
  onSend: (message: string) => Promise<boolean>;
  /** Identifiant du tour en cours, pour afficher sa réponse au fil de l'eau. */
  turnId?: string | null;
  onCancel?: () => void;
  onResume: (approval: { tool: string; callId: string; decision: "allow" | "deny" | "always" }) => Promise<void>;
  onOpenSettings: () => void;
}

const STATE_LABELS: Record<string, string> = {
  get idea() { return t("Idée"); },
  get interviewing() { return t("Entretien"); },
  get brief_draft() { return t("Brief en cours"); },
  get brief_validated() { return t("Brief validé"); },
  get hypotheses_set() { return t("Hypothèses prêtes"); },
  get simulating() { return t("Simulation"); },
  get results_ready() { return t("Résultats prêts"); },
  get narrating() { return t("Narration"); },
  get done() { return t("Terminé"); },
};

const ROLE_LABELS: Record<RoleName, string> = {
  get interviewer() { return t("Intervieweur"); },
  get modeler() { return t("Modélisateur"); },
  get narrator() { return t("Narrateur"); },
  get delegate() { return t("Délégué"); },
  get coder() { return t("Codeur"); },
};

// Une ligne d'attente par étape : le texte doit dire ce que l'agent fait
// maintenant, pas la même phrase à chaque tour (#10).
const THINKING_LABELS: Record<string, string> = {
  get idea() { return t("L'agent lit votre idée et prépare la première question…"); },
  get interviewing() { return t("L'intervieweur prépare la question suivante…"); },
  get brief_draft() { return t("L'agent met à jour le brief avec vos réponses…"); },
  get brief_validated() { return t("L'agent relit le brief validé avant de continuer…"); },
  get hypotheses_set() { return t("L'agent prépare les hypothèses de simulation…"); },
  get simulating() { return t("La simulation tourne, les résultats arrivent…"); },
  get results_ready() { return t("L'agent prépare la lecture des résultats…"); },
  get narrating() { return t("L'agent rédige la narration des résultats…"); },
  get done() { return t("L'agent termine le parcours…"); },
};

const TOOL_LABELS: Record<string, string> = {
  get update_brief() { return t("Mise à jour du brief"); },
  get set_hypotheses() { return t("Enregistrement des hypothèses"); },
  get run_simulation() { return t("Simulation"); },
  get compare_scenarios() { return t("Comparaison de scénarios"); },
  get get_benchmark() { return t("Recherche de valeurs de référence"); },
  get export_report() { return t("Export du dossier"); },
  get run_custom_script() { return t("Script personnalisé"); },
  get web_search() { return t("Recherche web"); },
};

function toolLabel(tool: string): string {
  return TOOL_LABELS[tool] ?? tool;
}

interface StreamState {
  text: string;
  tool: string | null;
}

const EMPTY_STREAM: StreamState = { text: "", tool: null };

/** Aperçu seulement : la réponse définitive vient du résultat du tour. */
function applyDelta(current: StreamState, delta: AgentDelta): StreamState {
  switch (delta.kind) {
    case "iteration":
      return current.text ? { ...current, text: `${current.text}\n\n` } : current;
    case "text":
      return { ...current, text: current.text + (delta.text ?? "") };
    case "tool_start":
      return { ...current, tool: delta.tool ?? null };
    case "tool_end":
      return { ...current, tool: null };
    default:
      return current;
  }
}

const SUGGESTIONS = [
  msg("Je veux ouvrir une boutique de vélos avec un petit budget de départ."),
  msg("Mon idée : vendre des repas préparés près des bureaux."),
  msg("Je veux revendre du café de spécialité en ligne."),
];

export function InterviewScreen({
  project,
  session,
  pending,
  roles,
  busy,
  error,
  errorAction = null,
  turnId = null,
  onCancel,
  onSend,
  onResume,
  onOpenSettings,
}: Props) {
  const [draft, setDraftState] = useState(() => readDraft(project.id));
  const [queued, setQueued] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [stream, setStream] = useState<StreamState>(EMPTY_STREAM);
  const [cancelling, setCancelling] = useState(false);
  const projectId = project.id;
  const bottomRef = useRef<HTMLDivElement>(null);
  // La clé reprend la position dans l'historique complet, qui ne fait que s'allonger :
  // elle reste stable quand des messages d'outil sont masqués.
  const messages = useMemo(
    () =>
      (session?.thread ?? [])
        .map((message, position) => ({ message, key: `${position}-${message.role}` }))
        .filter(
          ({ message }) =>
            (message.role === "user" || message.role === "assistant") && message.content.trim(),
        ),
    [session],
  );

  useEffect(() => {
    setDraftState(readDraft(projectId));
    setRestored(false);
  }, [projectId]);

  useEffect(() => {
    setStream(EMPTY_STREAM);
    setCancelling(false);
    if (!turnId) return undefined;
    return onAgentDelta(turnId, (delta) => setStream((current) => applyDelta(current, delta)));
  }, [turnId]);

  const cancel = () => {
    if (!onCancel || cancelling) return;
    setCancelling(true);
    onCancel();
  };

  const sendOnEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void send();
  };

  const setDraft = (text: string) => {
    setDraftState(text);
    setRestored(false);
    writeDraft(projectId, text);
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, queued, pending.length, stream.text.length]);

  const send = async () => {
    const text = draft.trim();
    if (!text || busy || pending.length > 0) return;
    // Le texte reste en stockage tant que l'agent n'a pas répondu : un échec
    // ou un changement d'écran pendant l'attente ne le fait pas disparaître.
    writeDraft(projectId, text);
    setDraftState("");
    setRestored(false);
    setQueued(text);
    let delivered = false;
    try {
      delivered = await onSend(text);
    } finally {
      setQueued(null);
      if (delivered) {
        clearDraftIfUnchanged(projectId, text);
      } else {
        setDraftState((current) => {
          const merged = mergeUnsent(text, current);
          writeDraft(projectId, merged);
          return merged;
        });
        setRestored(true);
      }
    }
  };

  const hasRole = roles.includes(session?.role ?? "interviewer");

  return (
    <div className="screen">
      <div className="screen__heading">
        <div>
          <p className="ui-eyebrow">{t("Entretien guidé")}</p>
          <h1>{project.name}</h1>
          <p className="ui-muted">
            {t("Décrivez votre idée. L'agent pose les questions manquantes et prépare le brief.")}
          </p>
        </div>
        <div className="ui-actions">
          <Badge tone="accent">{STATE_LABELS[session?.state ?? "idea"] ?? session?.state}</Badge>
          <Badge>{ROLE_LABELS[session?.role ?? "interviewer"]}</Badge>
        </div>
      </div>

      {!hasRole ? (
        <InlineAlert tone="warn" title={t("Aucun fournisseur associé")}>
          {t("Configurez un profil et assignez-le au rôle d'intervieweur dans les réglages.")}
          <Button variant="ghost" size="small" onClick={onOpenSettings}>
            {t("Ouvrir les réglages")}
          </Button>
        </InlineAlert>
      ) : null}

      {error ? (
        <InlineAlert tone="danger" title={t("Action impossible")}>
          {error}
          {errorAction === "settings" ? (
            <>
              {" "}
              <Button variant="ghost" size="small" onClick={onOpenSettings}>
                {t("Ouvrir les réglages")}
              </Button>
            </>
          ) : null}
        </InlineAlert>
      ) : null}

      <Card className="chat-card">
        <CardHeader
          eyebrow={t("Conversation")}
          title={t("Votre entretien")}
          description={t("Les réponses restent stockées dans ce projet, sur cet appareil.")}
        />
        <div className="chat-thread" role="log" aria-live="polite">
          {messages.length === 0 && !queued ? (
            <EmptyState
              title={t("Commencez par votre idée")}
              description={t("Pas besoin d'un business plan. Une phrase suffit pour démarrer.")}
              action={
                <div className="suggestion-list">
                  {SUGGESTIONS.map((suggestion) => (
                    <Button
                      key={suggestion}
                      variant="secondary"
                      size="small"
                      onClick={() => setDraft(t(suggestion))}
                      disabled={busy}
                    >
                      {t(suggestion)}
                    </Button>
                  ))}
                </div>
              }
            />
          ) : null}
          {messages.map(({ message, key }) => (
            <div
              key={key}
              className={message.role === "user" ? "chat-message chat-message--user" : "chat-message"}
            >
              <span className="chat-message__role">
                {message.role === "user" ? t("Vous") : ROLE_LABELS[session?.role ?? "interviewer"]}
              </span>
              <p>{message.content}</p>
            </div>
          ))}
          {queued ? (
            <div className="chat-message chat-message--user">
              <span className="chat-message__role">{t("Vous")}</span>
              <p>{queued}</p>
            </div>
          ) : null}
          {busy ? (
            <div
              className={
                stream.text ? "chat-message" : "chat-message chat-message--thinking"
              }
              aria-busy="true"
            >
              <span className="chat-message__role">
                {ROLE_LABELS[session?.role ?? "interviewer"]}
              </span>
              <p>{stream.text || THINKING_LABELS[session?.state ?? ""] || t("Il réfléchit…")}</p>
              {stream.tool ? (
                <span className="ui-muted">{toolLabel(stream.tool)}…</span>
              ) : null}
              {turnId && onCancel ? (
                <div className="ui-actions">
                  <Button variant="ghost" size="small" onClick={cancel} disabled={cancelling}>
                    {cancelling ? t("Annulation…") : t("Annuler")}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
          <div ref={bottomRef} />
        </div>

        {pending.length > 0 ? (
          <div className="permission-stack">
            {pending.map((permission, index) => (
              <div className="permission-card" key={permission.callId}>
                <div>
                  <strong>{t("Permission requise : {tool}", { tool: toolLabel(permission.tool) })}</strong>
                  <p>{permission.reason}</p>
                  <span className="ui-muted">
                    {t("Demande {index} sur {total}", { index: index + 1, total: pending.length })}
                  </span>
                </div>
                <div className="ui-actions">
                  <Button
                    size="small"
                    onClick={() =>
                      void onResume({ tool: permission.tool, callId: permission.callId, decision: "allow" })
                    }
                    disabled={busy}
                  >
                    {t("Autoriser")}
                  </Button>
                  {permission.once ? null : (
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() =>
                      void onResume({ tool: permission.tool, callId: permission.callId, decision: "always" })
                    }
                    disabled={busy}
                  >
                    {t("Toujours autoriser")}
                  </Button>
                  )}
                  <Button
                    size="small"
                    variant="danger"
                    onClick={() =>
                      void onResume({ tool: permission.tool, callId: permission.callId, decision: "deny" })
                    }
                    disabled={busy}
                  >
                    {t("Refuser")}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <div className="composer">
          <TextareaField
            label={t("Votre message")}
            value={draft}
            onChange={setDraft}
            onKeyDown={sendOnEnter}
            rows={3}
            placeholder={t("Décrivez votre idée, vos clients, vos contraintes…")}
            hint={
              restored
                ? t("Votre message est conservé ici : modifiez-le ou renvoyez-le.")
                : t("Entrée pour envoyer, Maj+Entrée pour aller à la ligne.")
            }
          />
          <Button onClick={send} disabled={busy || !draft.trim() || pending.length > 0}>
            {t("Envoyer")}
          </Button>
        </div>
        <p className="ui-muted">
          {t("L'agent ne calcule aucun chiffre : il prépare le brief et appelle le moteur quand vous le validez.")}
        </p>
      </Card>
    </div>
  );
}
