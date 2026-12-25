import { t } from "@see/i18n";
import type { ModelProposeResult, ProviderProfile } from "@see/protocol";
import { Badge, Button, Card, CardHeader, InlineAlert, SelectField } from "@see/ui";
import { useEffect, useRef, useState } from "react";

import { toIpcError } from "../../lib/errors";
import { ipcAvailable, listProfiles, listRoles, proposeModel } from "../../lib/ipc";
import { fittingModels, type FitAnswers } from "../../lib/modelChoice";
import { FIT_QUESTIONS, MODELS, modelOf, type ModelName } from "../../lib/models";

interface Props {
  projectId: string;
  /** Modèle du scénario enregistré ; `null` pour un premier scénario. */
  current: string | null;
  disabled: boolean;
  onChoose: (model: ModelName) => void;
  onCancel?: () => void;
}

const UNAVAILABLE: Record<NonNullable<ModelProposeResult["unavailableReason"]>, string> = {
  get no_brief() { return t("Le brief est vide : l'IA n'a rien pour choisir."); },
  get no_provider() { return t("Aucune IA n'est configurée pour ce projet."); },
  get invalid_output() { return t("L'IA n'a pas donné de réponse utilisable."); },
  get timeout() { return t("L'IA n'a pas répondu à temps."); },
  get budget_exceeded() { return t("Le plafond de dépense du projet est atteint."); },
  get provider_error() { return t("Le fournisseur IA est injoignable."); },
};

/** L'IA ou trois questions proposent un modèle ; l'utilisateur décide (ADR 0027). */
export function ModelChooser({ projectId, current, disabled, onChoose, onCancel }: Props) {
  const [advisor, setAdvisor] = useState<{ profile: ProviderProfile; model: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [proposal, setProposal] = useState<ModelProposeResult | null>(null);
  const [error, setError] = useState("");
  const [answers, setAnswers] = useState<FitAnswers>({});
  const project = useRef(projectId);
  project.current = projectId;

  useEffect(() => {
    let cancelled = false;
    setAdvisor(null);
    setProposal(null);
    setError("");
    setAnswers({});
    setAsking(false);
    if (!ipcAvailable) return;
    Promise.all([listProfiles(projectId), listRoles(projectId)])
      .then(([profiles, roles]) => {
        const assignment = roles.assignments.find((item) => item.role === "modeler");
        const profile = profiles.profiles.find(
          (item) => item.id === assignment?.providerProfileId,
        );
        if (!cancelled && assignment && profile) setAdvisor({ profile, model: assignment.model });
      })
      .catch(() => {
        // Sans fournisseur, le questionnaire suffit.
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const ask = async () => {
    if (!advisor) return;
    setAsking(true);
    setError("");
    try {
      const result = await proposeModel({
        projectId,
        profile: advisor.profile,
        model: advisor.model,
      });
      if (project.current === projectId) setProposal(result);
    } catch (reason) {
      if (project.current === projectId) setError(toIpcError(reason).message);
    } finally {
      if (project.current === projectId) setAsking(false);
    }
  };

  const fitting = fittingModels(answers);
  const suggested = new Set(
    [proposal?.model, ...(fitting ?? []).map((model) => model.name)].filter(Boolean),
  );

  return (
    <Card>
      <CardHeader
        eyebrow={t("Modèle de calcul")}
        title={current ? t("Changer de modèle") : t("Quel modèle décrit votre activité ?")}
        description={
          current
            ? t("Une nouvelle branche sera créée à l'enregistrement. Votre scénario actuel et ses résultats ne changent pas.")
            : t("Le modèle fixe ce qui limite vos ventes et les hypothèses à remplir. Vous pourrez en changer.")
        }
        action={
          <div className="ui-actions">
            {advisor ? (
              <Button
                variant="secondary"
                size="small"
                onClick={() => void ask()}
                disabled={disabled || asking}
              >
                {asking ? t("L'IA lit le brief…") : t("Demander à l'IA")}
              </Button>
            ) : null}
            {onCancel ? (
              <Button variant="ghost" size="small" onClick={onCancel}>
                {t("Annuler")}
              </Button>
            ) : null}
          </div>
        }
      />

      <div aria-live="polite">
        {error ? <InlineAlert tone="danger" title={t("Proposition impossible")}>{error}</InlineAlert> : null}
        {proposal?.status === "proposed" ? (
          <InlineAlert tone="ok" title={t("L'IA propose : {title}", { title: modelOf(proposal.model)?.title })}>
            <p>{proposal.reason}</p>
            {proposal.alternative ? (
              <p>{t("Autre choix possible : {title}.", { title: modelOf(proposal.alternative)?.title })}</p>
            ) : null}
          </InlineAlert>
        ) : null}
        {proposal?.status === "none_fits" ? (
          <InlineAlert tone="warn" title={t("Selon l'IA, aucun modèle ne convient")}>
            <p>{proposal.reason}</p>
          </InlineAlert>
        ) : null}
        {proposal?.status === "unavailable" ? (
          <InlineAlert tone="warn" title={t("Pas de proposition de l'IA")}>
            <p>
              {t("{UNAVAILABLE} Répondez aux trois questions pour choisir.", { UNAVAILABLE: proposal.unavailableReason ? UNAVAILABLE[proposal.unavailableReason] : "" })}
            </p>
          </InlineAlert>
        ) : null}
      </div>

      <div className="ui-field-grid">
        {FIT_QUESTIONS.map((question) => (
          <SelectField
            key={question.id}
            label={question.label}
            value={answers[question.id] ?? ""}
            onChange={(event) =>
              setAnswers((known) => ({ ...known, [question.id]: event.target.value }))
            }
          >
            <option value="">{t("Choisir…")}</option>
            {question.options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </SelectField>
        ))}
      </div>
      <div aria-live="polite">
        {fitting?.length === 0 ? (
          <InlineAlert tone="warn" title={t("Aucun modèle ne correspond à vos réponses")}>
            <p>
              {t("Un modèle qui ne correspond pas donnerait des chiffres trompeurs. Si vous en choisissez un quand même, lisez bien sa limite.")}
            </p>
          </InlineAlert>
        ) : null}
      </div>

      <div className="model-list">
        {MODELS.map((model) => (
          <div className="model-option" key={model.name}>
            <div>
              <strong>{model.title}</strong>
              {suggested.has(model.name) ? <Badge tone="ok">{t("Proposé")}</Badge> : null}
              {model.name === current ? <Badge>{t("Actuel")}</Badge> : null}
              <p className="ui-muted">{model.summary}</p>
              <p className="ui-muted">{t("Limite : {limitation}", { limitation: model.limitation })}</p>
            </div>
            <Button
              variant={suggested.has(model.name) ? "primary" : "secondary"}
              size="small"
              onClick={() => onChoose(model.name as ModelName)}
              disabled={disabled || model.name === current}
              aria-label={t("Choisir {title}", { title: model.title })}
            >
              {t("Choisir")}
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
}
