import { t } from "@see/i18n";
import type { OpinionContent, OpinionRecord } from "@see/protocol";
import { Badge, Button, Card, CardHeader, EmptyState, InlineAlert } from "@see/ui";
import { useState } from "react";

import { formatDateTime } from "../../lib/format";
import { toIpcError } from "../../lib/errors";

const ACTOR_LABELS: Record<OpinionContent["actor"], string> = {
  get client() { return t("Client simulé"); },
  get banker() { return t("Banquier simulé"); },
  get competitor() { return t("Concurrent simulé"); },
};

/** Texte d'un avis, identique dans la fenêtre de validation et dans les résultats. */
export function OpinionText({ content }: { content: OpinionContent }) {
  const sections: Array<[string, string[]]> = [
    [t("Objections"), content.objections],
    [t("Questions"), content.questions],
    [t("À vérifier"), content.toTest],
  ];
  return (
    <div className="opinion">
      <Badge tone="warn">{ACTOR_LABELS[content.actor]}</Badge>
      <p>{content.summary}</p>
      {sections.map(([label, items]) =>
        items.length > 0 ? (
          <div key={label}>
            <strong>{label}</strong>
            <ul>
              {items.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
    </div>
  );
}

interface Props {
  opinions: OpinionRecord[];
  /** Run affiché à l'écran : un avis sur un autre run est signalé. */
  runId: string | null;
  onDelete: (opinionId: string) => Promise<void>;
}

/** Avis d'acteurs simulés (ADR 0025) : lecture et suppression, jamais une hypothèse. */
export function OpinionsCard({ opinions, runId, onDelete }: Props) {
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");

  const remove = async (id: string) => {
    setDeleting(id);
    setError("");
    try {
      await onDelete(id);
    } catch (reason) {
      setError(toIpcError(reason).message);
    } finally {
      setDeleting(null);
    }
  };

  return (
    <Card>
      <CardHeader
        eyebrow={t("Avis simulés")}
        title={t("Ce qu'en diraient un client, un banquier ou un concurrent")}
        description={t("Avis rédigés par une IA qui joue un rôle : ni étude de marché, ni accord d'une banque. À confirmer sur le terrain.")}
      />
      {error ? <InlineAlert tone="danger" title={t("Action impossible")}>{error}</InlineAlert> : null}
      {opinions.length === 0 ? (
        <EmptyState
          title={t("Aucun avis simulé")}
          description={t("Demandez à votre agent IA connecté de jouer un client, un banquier ou un concurrent. Vous validez chaque avis avant son enregistrement.")}
        />
      ) : (
        opinions.map((opinion) => (
          <article key={opinion.id} className="opinion-item">
            <OpinionText content={opinion.content} />
            <footer className="opinion-item__footer">
              <span className="ui-muted">
                {t("Joué par {author} · {date}", {
                  author: opinion.author,
                  date: formatDateTime(opinion.createdAt),
                })}
                {" · "}
                {opinion.seed === null
                  ? t("sans résultat chiffré")
                  : opinion.runId !== null && opinion.runId === runId
                    ? t("sur les résultats affichés")
                    : t("sur un autre run (graine {seed})", { seed: opinion.seed })}
              </span>
              <Button
                variant="ghost"
                disabled={deleting !== null}
                onClick={() => void remove(opinion.id)}
              >
                {t("Supprimer cet avis")}
              </Button>
            </footer>
          </article>
        ))
      )}
    </Card>
  );
}
