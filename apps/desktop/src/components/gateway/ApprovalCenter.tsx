import { plural, t } from "@see/i18n";
import type { GatewayApprovalRequestParams, Scenario } from "@see/protocol";
import { Badge, Button, SelectField } from "@see/ui";
import { useCallback, useEffect, useMemo, useState } from "react";

import { toIpcError } from "../../lib/errors";
import {
  buildReport,
  buildReportOffice,
  buildReportPdf,
  listPendingApprovals,
  onGatewayApproval,
  requestAttention,
  respondToApproval,
} from "../../lib/ipc";
import { downloadBase64, downloadText, OFFICE_MIME } from "../../lib/download";
import { diffBriefs } from "../../lib/briefDiff";
import { defaultedLabels, firstHypotheses } from "../../lib/firstScenario";
import { MODELS, modelOf, type ModelName } from "../../lib/models";
import { diffScenarios } from "../../lib/scenarioDiff";
import { OpinionText } from "../results/Opinions";
import { BranchDiff } from "../branches/BranchDiff";

export const GATEWAY_TOOL_LABELS: Record<string, string> = {
  get propose_hypotheses() { return t("Proposer des hypothèses"); },
  get propose_events() { return t("Proposer des événements"); },
  get create_project() { return t("Créer un projet"); },
  get propose_brief() { return t("Proposer le brief"); },
  get propose_opinions() { return t("Proposer des avis simulés"); },
  get create_project_from_template() { return t("Créer un projet depuis un modèle"); },
  get export_report() { return t("Exporter le dossier"); },
  get list_projects() { return t("Lister les projets"); },
  get get_project() { return t("Lire un projet"); },
  get list_scenarios() { return t("Lister les scénarios"); },
  get list_runs() { return t("Lister les runs finaux"); },
  get get_results() { return t("Lire les résultats"); },
  get get_provenance() { return t("Expliquer un chiffre"); },
  get lookup_benchmark() { return t("Chercher un référentiel"); },
  get list_models() { return t("Lister les modèles de calcul"); },
  get list_templates() { return t("Lister les modèles"); },
  get run_simulation() { return t("Lancer une simulation"); },
  get compare_runs() { return t("Comparer deux runs"); },
  get goal_seek() { return t("Chercher un objectif"); },
  get sensitivity() { return t("Analyse de sensibilité"); },
  get get_role_guide() { return t("Lire la consigne d'un rôle"); },
};

/** Le titre reçu avec l'outil est figé en anglais pour les agents : l'app affiche le sien. */
export function gatewayToolLabel(tool: string, fallback = tool): string {
  return GATEWAY_TOOL_LABELS[tool] ?? fallback;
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
    if (request.format === "xlsx" || request.format === "pptx") {
      const report = await buildReportOffice({ ...params, format: request.format });
      return downloadBase64(report.filename, report.contentBase64, OFFICE_MIME[request.format]);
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
        setError(t("Le téléchargement du dossier n'est pas disponible dans cet environnement."));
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
      if (!result.recorded) setError(t("Cette proposition a expiré : l'agent devra la renvoyer."));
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
    <section className="approval-center" aria-label={t("Propositions d'agents externes")}>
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
        <Badge tone="warn">{t("Proposée par {client}", { client: request.client })}</Badge>
        <span className="ui-muted" aria-label={t("Temps restant")}>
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
            <strong>{t("Modèle proposé : {title}.", { title: modelOf(choice.model)?.title })}</strong>{" "}
            {modelOf(choice.model)?.limitation}
          </p>
          <p>
            {t("Raison donnée par {client} : {reason}", { client: request.client, reason: choice.reason })}
          </p>
          <SelectField
            label={t("Modèle de calcul")}
            value={model}
            onChange={(event) => setModel(event.target.value as ModelName)}
            disabled={busy}
          >
            {MODELS.map((item) => (
              <option key={item.name} value={item.name}>
                {item.title}
                {item.name === choice.alternative ? t(" (autre choix possible)") : ""}
              </option>
            ))}
          </SelectField>
          {otherModel ? (
            <p>
              {t("{limitation} Rien ne sera écrit : {client} devra proposer les hypothèses de ce modèle.", { limitation: modelOf(otherModel)?.limitation, client: request.client })}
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
            {t("Acceptée, elle crée une nouvelle branche ; votre branche active ne change pas.")}
          </p>
          <BranchDiff entries={entries} leftLabel={t("Branche source")} rightLabel={t("Proposition")} />
        </>
      ) : null}
      {request.kind === "project" ? (
        <>
          <p>{t("Un nouveau projet sera créé ; vos projets existants ne changent pas.")}</p>
          {request.currency || request.sector || request.description ? (
            <dl className="approval-brief">
              {request.currency ? <BriefLine label={t("Devise")} after={request.currency} /> : null}
              {request.sector ? <BriefLine label={t("Secteur")} after={request.sector} /> : null}
              {request.description ? (
                <BriefLine label={t("Description")} after={request.description} />
              ) : null}
            </dl>
          ) : null}
        </>
      ) : null}
      {request.kind === "brief" ? (
        <>
          <p>{t("Accepté, il est enregistré en brouillon ; vous seul pouvez valider le brief.")}</p>
          {request.briefWasValidated ? (
            <p>
              <strong>{t("Votre brief validé repassera en brouillon.")}</strong>{" "}{t("La version actuelle reste enregistrée.")}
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
      {request.kind === "opinions" ? (
        <>
          <p>
            {t("Avis rédigés par une IA qui joue un rôle. Acceptés, ils sont enregistrés avec le projet ; aucune hypothèse ne change.")}
          </p>
          {(request.opinions ?? []).map((content) => (
            <OpinionText key={content.actor} content={content} />
          ))}
        </>
      ) : null}
      {request.kind === "export" ? (
        <p>
          {t("Vous choisissez l'emplacement du fichier. L'agent saura seulement que le dossier a été exporté.")}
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
            {t("Autoriser ce parcours pendant 1 h")}
          </label>
        ) : null}
        {scope === "journey" && !otherModel ? (
          <p className="ui-muted">
            {t("{client} pourra faire 20 autres propositions sur ce projet (brief en brouillon, hypothèses, événements) sans vous redemander. Un brief déjà validé, un nouveau projet, un changement de modèle et un export resteront à valider. Vous pouvez arrêter à tout moment.", { client: request.client })}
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
            {t("Toujours autoriser cet outil pour {client}", { client: request.client })}
          </label>
        )}
        <div className="ui-actions">
          {otherModel ? (
            <Button onClick={() => onOtherModel(otherModel)} disabled={busy}>
              {t("Demander ce modèle")}
            </Button>
          ) : (
            <Button onClick={onAccept} disabled={busy}>
              {t("Accepter")}
            </Button>
          )}
          <Button variant="ghost" onClick={onRefuse} disabled={busy}>
            {t("Refuser")}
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
        {t("Accepté, ce sera le premier scénario du projet, sur {horizonMonths} mois.{value}", { horizonMonths: scenario.horizonMonths, value: estimated > 0
          ? plural(estimated, " {count} hypothèse sur {total} est une estimation de l'agent, sans source.", " {count} hypothèses sur {total} sont des estimations de l'agent, sans source.", { total: hypotheses.length })
          : "" })}
      </p>
      <dl className="approval-brief">
        {hypotheses.map((item) => (
          <div key={item.key}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
            <dd className="ui-muted">{item.law}</dd>
            <dd className="ui-muted">
              {item.estimated ? t("Estimation de l'agent") : t("Source citée par l'agent : {source}", { source: item.source })}
            </dd>
          </div>
        ))}
      </dl>
      {defaults.length > 0 ? (
        <p className="ui-muted">{t("Valeurs par défaut du moteur : {join}.", { join: defaults.join(", ") })}</p>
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
          {t("Avant : {before}", { before })}
        </dd>
      ) : null}
      <dd>{after ?? t("Champ vidé")}</dd>
    </div>
  );
}
