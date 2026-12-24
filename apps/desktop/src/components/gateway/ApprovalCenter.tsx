import type { GatewayApprovalRequestParams, Scenario } from "@see/protocol";
import { Badge, Button, SelectField } from "@see/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { toIpcError } from "../../lib/errors";
import {
  buildReport,
  buildReportPdf,
  listPendingApprovals,
  onGatewayApproval,
  requestAttention,
  respondToApproval,
} from "../../lib/ipc";
import { downloadBase64, downloadText } from "../../lib/download";
import { diffBriefs } from "../../lib/briefDiff";
import { defaultedLabels, firstHypotheses } from "../../lib/firstScenario";
import { MODELS, modelOf, type ModelName } from "../../lib/models";
import { diffScenarios } from "../../lib/scenarioDiff";
import { BranchDiff } from "../branches/BranchDiff";

export const GATEWAY_TOOL_LABELS: Record<string, string> = {
  propose_hypotheses: "Proposer des hypothèses",
  propose_events: "Proposer des événements",
  create_project: "Créer un projet",
  propose_brief: "Proposer le brief",
  create_project_from_template: "Créer un projet depuis un modèle",
  export_report: "Exporter le dossier",
};

export function gatewayToolLabel(tool: string): string {
  return GATEWAY_TOOL_LABELS[tool] ?? tool;
}

/** Portée de l'accord : cette fois, ce parcours (ADR 0024) ou toujours cet outil. */
type ApprovalScope = "once" | "journey" | "always";

interface Pending {
  request: GatewayApprovalRequestParams;
  deadline: number;
}

interface Props {
  /** Appelé après une proposition acceptée qui a modifié un projet. */
  onApplied?: (projectId: string | null) => void;
  now?: () => number;
}

function secondsLeft(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

/**
 * Validation des propositions d'agents externes (ADR 0023). La fenêtre ne
 * bloque pas le reste de l'application ; le résumé et le diff sont calculés
 * ici à partir des scénarios avant/après, jamais rédigés par l'agent.
 */
export function ApprovalCenter({ onApplied, now = Date.now }: Props) {
  const [pending, setPending] = useState<Pending[]>([]);
  const [scopes, setScopes] = useState<Record<string, ApprovalScope>>({});
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [clock, setClock] = useState(now());

  const add = useCallback(
    (request: GatewayApprovalRequestParams) => {
      setPending((current) =>
        current.some((item) => item.request.approvalId === request.approvalId)
          ? current
          : [...current, { request, deadline: now() + request.expiresInMs }],
      );
    },
    [now],
  );

  const remove = useCallback((approvalId: string) => {
    setPending((current) => current.filter((item) => item.request.approvalId !== approvalId));
  }, []);

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;
    void onGatewayApproval((event) => {
      if (event.method === "gateway.approval.request") {
        add(event.params);
        void requestAttention();
      } else {
        remove(event.params.approvalId);
      }
    }).then((stop) => {
      if (active) unlisten = stop;
      else stop();
    });
    void listPendingApprovals()
      .then((result) => result.requests.forEach(add))
      .catch(() => undefined);
    return () => {
      active = false;
      unlisten?.();
    };
  }, [add, remove]);

  useEffect(() => {
    if (pending.length === 0) return;
    const timer = window.setInterval(() => setClock(now()), 1000);
    return () => window.clearInterval(timer);
  }, [pending.length, now]);

  const exportReport = async (request: GatewayApprovalRequestParams): Promise<boolean> => {
    if (!request.projectId) return false;
    const params = { projectId: request.projectId, runId: request.runId };
    if (request.format === "pdf") {
      const report = await buildReportPdf(params);
      return downloadBase64(report.filename, report.contentBase64, "application/pdf");
    }
    const report = await buildReport(params);
    return downloadText(report.filename, report.content);
  };

  const decide = async (
    request: GatewayApprovalRequestParams,
    accept: boolean,
    model?: ModelName,
  ) => {
    setWorking(request.approvalId);
    setError("");
    let decision: "accept" | "refuse" | "failed" = accept ? "accept" : "refuse";
    try {
      if (accept && request.kind === "export" && !(await exportReport(request))) {
        decision = "failed";
        setError("Le téléchargement du dossier n'est pas disponible dans cet environnement.");
      }
    } catch (reason) {
      decision = "failed";
      setError(toIpcError(reason).message);
    }
    try {
      const result = await respondToApproval({
        approvalId: request.approvalId,
        decision,
        remember: decision === "accept" && scopes[request.approvalId] === "always",
        ...(decision === "accept" && scopes[request.approvalId] === "journey"
          ? { journey: true }
          : {}),
        ...(decision === "refuse" && model ? { model } : {}),
      });
      if (!result.recorded) setError("Cette proposition a expiré : l'agent devra la renvoyer.");
      else if (decision === "accept" && request.kind !== "export") {
        onApplied?.(request.projectId ?? null);
      }
    } catch (reason) {
      setError(toIpcError(reason).message);
    } finally {
      remove(request.approvalId);
      setWorking(null);
    }
  };

  if (pending.length === 0 && !error) return null;

  return (
    <section className="approval-center" aria-label="Propositions d'agents externes">
      {error ? (
        <p className="approval-center__error" role="alert">
          {error}
        </p>
      ) : null}
      {pending.map(({ request, deadline }) => (
        <ApprovalCard
          key={request.approvalId}
          request={request}
          seconds={secondsLeft(deadline, clock)}
          busy={working === request.approvalId}
          scope={scopes[request.approvalId] ?? "once"}
          onScope={(value) =>
            setScopes((current) => ({ ...current, [request.approvalId]: value }))
          }
          onAccept={() => void decide(request, true)}
          onRefuse={() => void decide(request, false)}
          onOtherModel={(model) => void decide(request, false, model)}
        />
      ))}
    </section>
  );
}

function ApprovalCard({
  request,
  seconds,
  busy,
  scope,
  onScope,
  onAccept,
  onRefuse,
  onOtherModel,
}: {
  request: GatewayApprovalRequestParams;
  seconds: number;
  busy: boolean;
  scope: ApprovalScope;
  onScope: (value: ApprovalScope) => void;
  onAccept: () => void;
  onRefuse: () => void;
  onOtherModel: (model: ModelName) => void;
}) {
  const choice = request.modelChoice;
  const [model, setModel] = useState<ModelName | undefined>(choice?.model);
  const otherModel = choice && model && model !== choice.model ? model : null;
  const entries = useMemo(
    () =>
      request.kind === "scenario" && request.before && request.after
        ? diffScenarios(request.before, request.after)
        : [],
    [request],
  );
  const briefEntries = useMemo(
    () =>
      request.kind === "brief" ? diffBriefs(request.briefBefore ?? {}, request.briefAfter ?? {}) : [],
    [request],
  );
  const titleId = `approval-${request.approvalId}`;

  return (
    <article className="approval-card" aria-labelledby={titleId}>
      <header className="approval-card__head">
        <Badge tone="warn">Proposée par {request.client}</Badge>
        <span className="ui-muted" aria-label="Temps restant">
          {seconds} s
        </span>
      </header>
      <h3 id={titleId}>{request.title}</h3>
      <p className="ui-muted">
        {gatewayToolLabel(request.tool)}
        {request.projectName ? ` · ${request.projectName}` : ""}
      </p>
      {choice ? (
        <div className="approval-brief">
          <p>
            <strong>Modèle proposé : {modelOf(choice.model)?.title}.</strong>{" "}
            {modelOf(choice.model)?.limitation}
          </p>
          <p>
            Raison donnée par {request.client} : {choice.reason}
          </p>
          <SelectField
            label="Modèle de calcul"
            value={model}
            onChange={(event) => setModel(event.target.value as ModelName)}
            disabled={busy}
          >
            {MODELS.map((item) => (
              <option key={item.name} value={item.name}>
                {item.title}
                {item.name === choice.alternative ? " (autre choix possible)" : ""}
              </option>
            ))}
          </SelectField>
          {otherModel ? (
            <p>
              {modelOf(otherModel)?.limitation} Rien ne sera écrit : {request.client} devra
              proposer les hypothèses de ce modèle.
            </p>
          ) : null}
        </div>
      ) : null}
      {!otherModel && request.kind === "scenario" && !request.before && request.after ? (
        <FirstScenario scenario={request.after} />
      ) : null}
      {!otherModel && request.kind === "scenario" && request.before ? (
        <>
          <p>
            Acceptée, elle crée une nouvelle branche ; votre branche active ne change pas.
          </p>
          <BranchDiff entries={entries} leftLabel="Branche source" rightLabel="Proposition" />
        </>
      ) : null}
      {request.kind === "project" ? (
        <>
          <p>Un nouveau projet sera créé ; vos projets existants ne changent pas.</p>
          {request.currency || request.sector || request.description ? (
            <dl className="approval-brief">
              {request.currency ? <BriefLine label="Devise" after={request.currency} /> : null}
              {request.sector ? <BriefLine label="Secteur" after={request.sector} /> : null}
              {request.description ? (
                <BriefLine label="Description" after={request.description} />
              ) : null}
            </dl>
          ) : null}
        </>
      ) : null}
      {request.kind === "brief" ? (
        <>
          <p>Accepté, il est enregistré en brouillon ; vous seul pouvez valider le brief.</p>
          {request.briefWasValidated ? (
            <p>
              <strong>Votre brief validé repassera en brouillon.</strong> La version actuelle
              reste enregistrée.
            </p>
          ) : null}
          <dl className="approval-brief">
            {briefEntries.map((entry) => (
              <BriefLine
                key={entry.key}
                label={entry.label}
                before={entry.before}
                after={entry.after}
              />
            ))}
          </dl>
        </>
      ) : null}
      {request.kind === "export" ? (
        <p>
          Vous choisissez l'emplacement du fichier. L'agent saura seulement que le dossier a
          été exporté.
        </p>
      ) : null}
      <footer className="approval-card__footer">
        {request.journeyAvailable && !otherModel ? (
          <label className="approval-card__remember">
            <input
              type="checkbox"
              checked={scope === "journey"}
              onChange={(event) => onScope(event.target.checked ? "journey" : "once")}
              disabled={busy}
            />
            Autoriser ce parcours pendant 1 h
          </label>
        ) : null}
        {scope === "journey" && !otherModel ? (
          <p className="ui-muted">
            {request.client} pourra faire 20 autres propositions sur ce projet (brief en
            brouillon, hypothèses, événements) sans vous redemander. Un brief déjà validé, un
            nouveau projet, un changement de modèle et un export resteront à valider. Vous
            pouvez arrêter à tout moment.
          </p>
        ) : null}
        {otherModel ? null : (
          <label className="approval-card__remember">
            <input
              type="checkbox"
              checked={scope === "always"}
              onChange={(event) => onScope(event.target.checked ? "always" : "once")}
              disabled={busy}
            />
            Toujours autoriser cet outil pour {request.client}
          </label>
        )}
        <div className="ui-actions">
          {otherModel ? (
            <Button onClick={() => onOtherModel(otherModel)} disabled={busy}>
              Demander ce modèle
            </Button>
          ) : (
            <Button onClick={onAccept} disabled={busy}>
              Accepter
            </Button>
          )}
          <Button variant="ghost" onClick={onRefuse} disabled={busy}>
            Refuser
          </Button>
        </div>
      </footer>
    </article>
  );
}

function FirstScenario({ scenario }: { scenario: Scenario }) {
  const hypotheses = firstHypotheses(scenario);
  const defaults = defaultedLabels(scenario);
  const estimated = hypotheses.filter((item) => item.estimated).length;
  return (
    <>
      <p>
        Accepté, ce sera le premier scénario du projet, sur {scenario.horizonMonths} mois.
        {estimated > 0
          ? ` ${estimated} hypothèse${estimated > 1 ? "s" : ""} sur ${hypotheses.length} ${
              estimated > 1 ? "sont des estimations" : "est une estimation"
            } de l'agent, sans source.`
          : ""}
      </p>
      <dl className="approval-brief">
        {hypotheses.map((item) => (
          <div key={item.key}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
            <dd className="ui-muted">{item.law}</dd>
            <dd className="ui-muted">
              {item.estimated ? "Estimation de l'agent" : `Source citée par l'agent : ${item.source}`}
            </dd>
          </div>
        ))}
      </dl>
      {defaults.length > 0 ? (
        <p className="ui-muted">Valeurs par défaut du moteur : {defaults.join(", ")}.</p>
      ) : null}
    </>
  );
}

function BriefLine({
  label,
  before = null,
  after,
}: {
  label: string;
  before?: string | null;
  after: string | null;
}) {
  return (
    <div>
      <dt>{label}</dt>
      {before ? (
        <dd className="ui-muted">
          Avant : {before}
        </dd>
      ) : null}
      <dd>{after ?? "Champ vidé"}</dd>
    </div>
  );
}
