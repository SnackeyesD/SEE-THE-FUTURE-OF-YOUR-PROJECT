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
  idea: "Idée",
  interviewing: "Entretien",
  brief_draft: "Brief en cours",
  brief_validated: "Brief validé",
  hypotheses_set: "Hypothèses prêtes",
  simulating: "Simulation",
  results_ready: "Résultats prêts",
  narrating: "Narration",
  done: "Terminé",
};

const ROLE_LABELS: Record<RoleName, string> = {
  interviewer: "Intervieweur",
  modeler: "Modélisateur",
  narrator: "Narrateur",
  delegate: "Délégué",
  coder: "Codeur",
};

// Une ligne d'attente par étape : le texte doit dire ce que l'agent fait
// maintenant, pas la même phrase à chaque tour (#10).
const THINKING_LABELS: Record<string, string> = {
  idea: "L'agent lit votre idée et prépare la première question…",
  interviewing: "L'intervieweur prépare la question suivante…",
  brief_draft: "L'agent met à jour le brief avec vos réponses…",
  brief_validated: "L'agent relit le brief validé avant de continuer…",
  hypotheses_set: "L'agent prépare les hypothèses de simulation…",
  simulating: "La simulation tourne, les résultats arrivent…",
  results_ready: "L'agent prépare la lecture des résultats…",
  narrating: "L'agent rédige la narration des résultats…",
  done: "L'agent termine le parcours…",
};

const THINKING_FALLBACK = "Il réfléchit…";

const TOOL_LABELS: Record<string, string> = {
  update_brief: "Mise à jour du brief",
  set_hypotheses: "Enregistrement des hypothèses",
  run_simulation: "Simulation",
  compare_scenarios: "Comparaison de scénarios",
  get_benchmark: "Recherche de valeurs de référence",
  export_report: "Export du dossier",
  run_custom_script: "Script personnalisé",
  web_search: "Recherche web",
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
  "Je veux ouvrir un dépôt de boissons à Abidjan avec 500 000 FCFA.",
  "Mon idée : vendre des repas préparés près des bureaux.",
  "Je veux tester un petit élevage de poulets de chair.",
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
          <p className="ui-eyebrow">Entretien guidé</p>
          <h1>{project.name}</h1>
          <p className="ui-muted">
            Décrivez votre idée. L'agent pose les questions manquantes et prépare le brief.
          </p>
        </div>
        <div className="ui-actions">
          <Badge tone="accent">{STATE_LABELS[session?.state ?? "idea"] ?? session?.state}</Badge>
          <Badge>{ROLE_LABELS[session?.role ?? "interviewer"]}</Badge>
        </div>
      </div>

      {!hasRole ? (
        <InlineAlert tone="warn" title="Aucun fournisseur associé">
          Configurez un profil et assignez-le au rôle d'intervieweur dans les réglages.{" "}
          <Button variant="ghost" size="small" onClick={onOpenSettings}>
            Ouvrir les réglages
          </Button>
        </InlineAlert>
      ) : null}

      {error ? (
        <InlineAlert tone="danger" title="Action impossible">
          {error}
          {errorAction === "settings" ? (
            <>
              {" "}
              <Button variant="ghost" size="small" onClick={onOpenSettings}>
                Ouvrir les réglages
              </Button>
            </>
          ) : null}
        </InlineAlert>
      ) : null}

      <Card className="chat-card">
        <CardHeader
          eyebrow="Conversation"
          title="Votre entretien"
          description="Les réponses restent stockées dans ce projet, sur cet appareil."
        />
        <div className="chat-thread" role="log" aria-live="polite">
          {messages.length === 0 && !queued ? (
            <EmptyState
              title="Commencez par votre idée"
              description="Pas besoin d'un business plan. Une phrase suffit pour démarrer."
              action={
                <div className="suggestion-list">
                  {SUGGESTIONS.map((suggestion) => (
                    <Button
                      key={suggestion}
                      variant="secondary"
                      size="small"
                      onClick={() => setDraft(suggestion)}
                      disabled={busy}
                    >
                      {suggestion}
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
                {message.role === "user" ? "Vous" : ROLE_LABELS[session?.role ?? "interviewer"]}
              </span>
              <p>{message.content}</p>
            </div>
          ))}
          {queued ? (
            <div className="chat-message chat-message--user">
              <span className="chat-message__role">Vous</span>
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
              <p>{stream.text || THINKING_LABELS[session?.state ?? ""] || THINKING_FALLBACK}</p>
              {stream.tool ? (
                <span className="ui-muted">{toolLabel(stream.tool)}…</span>
              ) : null}
              {turnId && onCancel ? (
                <div className="ui-actions">
                  <Button variant="ghost" size="small" onClick={cancel} disabled={cancelling}>
                    {cancelling ? "Annulation…" : "Annuler"}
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
                  <strong>Permission requise : {toolLabel(permission.tool)}</strong>
                  <p>{permission.reason}</p>
                  <span className="ui-muted">
                    Demande {index + 1} sur {pending.length}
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
                    Autoriser
                  </Button>
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() =>
                      void onResume({ tool: permission.tool, callId: permission.callId, decision: "always" })
                    }
                    disabled={busy}
                  >
                    Toujours autoriser
                  </Button>
                  <Button
                    size="small"
                    variant="danger"
                    onClick={() =>
                      void onResume({ tool: permission.tool, callId: permission.callId, decision: "deny" })
                    }
                    disabled={busy}
                  >
                    Refuser
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <div className="composer">
          <TextareaField
            label="Votre message"
            value={draft}
            onChange={setDraft}
            onKeyDown={sendOnEnter}
            rows={3}
            placeholder="Décrivez votre idée, vos clients, vos contraintes…"
            hint={
              restored
                ? "Votre message est conservé ici : modifiez-le ou renvoyez-le."
                : "Entrée pour envoyer, Maj+Entrée pour aller à la ligne."
            }
          />
          <Button onClick={send} disabled={busy || !draft.trim() || pending.length > 0}>
            Envoyer
          </Button>
        </div>
        <p className="ui-muted">
          L'agent ne calcule aucun chiffre : il prépare le brief et appelle le moteur quand vous le
          validez.
        </p>
      </Card>
    </div>
  );
}
