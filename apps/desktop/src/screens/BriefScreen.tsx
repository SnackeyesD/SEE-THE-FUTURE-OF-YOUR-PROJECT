import { msg, t } from "@see/i18n";
import type { BriefRecord, Project } from "@see/protocol";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  InlineAlert,
  TextareaField,
} from "@see/ui";
import { useEffect, useMemo, useRef, useState } from "react";

interface Props {
  project: Project;
  brief: BriefRecord | null;
  busy: boolean;
  error: string;
  onSave: (content: Record<string, unknown>, status: "draft" | "validated") => Promise<void>;
  onNext: () => void;
}

const REQUIRED = [
  ["problem", msg("Problème")],
  ["customer", msg("Client cible")],
  ["valueProposition", msg("Proposition de valeur")],
  ["revenueModel", msg("Modèle de revenus")],
  ["costStructure", msg("Structure de coûts")],
  ["geography", msg("Zone géographique")],
] as const;

const OPTIONAL = [
  ["competitors", msg("Concurrents")],
  ["constraints", msg("Contraintes")],
  ["notes", msg("Notes libres")],
] as const;

interface BriefForm {
  problem: string;
  customer: string;
  valueProposition: string;
  revenueModel: string;
  costStructure: string;
  geography: string;
  competitors: string;
  constraints: string;
  notes: string;
  keyAssumptions: string;
  currency: string;
  horizonMonths: string;
}

const EMPTY: BriefForm = {
  problem: "",
  customer: "",
  valueProposition: "",
  revenueModel: "",
  costStructure: "",
  geography: "",
  competitors: "",
  constraints: "",
  notes: "",
  keyAssumptions: "",
  currency: "",
  horizonMonths: "12",
};

function fromRecord(record: BriefRecord | null, project: Project): BriefForm {
  const content = record?.content ?? {};
  const text = (key: string): string => {
    const value = content[key];
    return typeof value === "string" ? value : "";
  };
  const assumptions = Array.isArray(content.keyAssumptions)
    ? content.keyAssumptions.filter((item): item is string => typeof item === "string").join("\n")
    : "";
  return {
    ...EMPTY,
    problem: text("problem"),
    customer: text("customer"),
    valueProposition: text("valueProposition"),
    revenueModel: text("revenueModel"),
    costStructure: text("costStructure"),
    geography: text("geography"),
    competitors: text("competitors"),
    constraints: text("constraints"),
    notes: text("notes"),
    keyAssumptions: assumptions,
    currency: text("currency") || project.currency,
    horizonMonths: String(content.horizonMonths ?? 12),
  };
}

function toContent(form: BriefForm, project: Project): Record<string, unknown> {
  const currency = form.currency.trim().toUpperCase();
  const content: Record<string, unknown> = {
    problem: form.problem.trim(),
    customer: form.customer.trim(),
    valueProposition: form.valueProposition.trim(),
    revenueModel: form.revenueModel.trim(),
    costStructure: form.costStructure.trim(),
    geography: form.geography.trim(),
    currency: /^[A-Z]{3}$/.test(currency) ? currency : project.currency,
    horizonMonths: Number(form.horizonMonths) || 12,
    keyAssumptions: form.keyAssumptions
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean),
  };
  for (const [key] of OPTIONAL) {
    if (form[key].trim()) content[key] = form[key].trim();
  }
  return content;
}

export function BriefScreen({ project, brief, busy, error, onSave, onNext }: Props) {
  const [form, setForm] = useState<BriefForm>(() => fromRecord(brief, project));

  const [incoming, setIncoming] = useState<BriefForm | null>(null);
  const formRef = useRef(form);
  formRef.current = form;
  const loaded = useRef({ projectId: project.id, form });

  // Une version arrivée d'ailleurs (agent externe) ne remplace jamais une saisie en cours.
  useEffect(() => {
    const next = fromRecord(brief, project);
    const same = (a: BriefForm, b: BriefForm) =>
      JSON.stringify(toContent(a, project)) === JSON.stringify(toContent(b, project));
    const previous = loaded.current;
    if (
      previous.projectId === project.id &&
      !same(formRef.current, previous.form) &&
      !same(formRef.current, next)
    ) {
      setIncoming(same(previous.form, next) ? null : next);
      return;
    }
    loaded.current = { projectId: project.id, form: next };
    setForm(next);
    setIncoming(null);
  }, [brief, project]);

  const loadIncoming = () => {
    if (!incoming) return;
    loaded.current = { projectId: project.id, form: incoming };
    setForm(incoming);
    setIncoming(null);
  };

  const missing = useMemo(
    () => REQUIRED.filter(([key]) => !form[key].trim()).map(([, label]) => t(label)),
    [form],
  );

  const update = (key: keyof BriefForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const save = async (status: "draft" | "validated") => {
    await onSave(toContent(form, project), status);
  };

  const canValidate = missing.length === 0;

  return (
    <div className="screen">
      <div className="screen__heading">
        <div>
          <p className="ui-eyebrow">{t("Cadrage")}</p>
          <h1>{t("Brief du projet")}</h1>
          <p className="ui-muted">
            {t("Les six champs requis structurent le scénario. Le reste enrichit le contexte.")}
          </p>
        </div>
        <div className="ui-actions">
          <Badge tone={brief?.status === "validated" ? "ok" : "warn"}>
            {brief?.status === "validated" ? t("Validé") : brief ? t("Brouillon") : t("Vide")}
          </Badge>
          {brief ? <Badge>{t("version {version}", { version: brief.version })}</Badge> : null}
        </div>
      </div>

      {error ? <InlineAlert tone="danger" title={t("Action impossible")}>{error}</InlineAlert> : null}
      {incoming ? (
        <InlineAlert tone="warn" title={t("Une nouvelle version du brief est disponible")}>
          {t("Votre saisie est conservée. Charger la version {version} la remplacera.", { version: brief?.version })}
          <Button variant="ghost" size="small" onClick={loadIncoming}>
            {t("Charger la version {version}", { version: brief?.version })}
          </Button>
        </InlineAlert>
      ) : null}
      {missing.length > 0 ? (
        <InlineAlert tone="warn" title={t("Champs requis manquants")}>
          {missing.join(", ")}
        </InlineAlert>
      ) : null}

      <div className="split split--wide">
        <Card>
          <CardHeader eyebrow={t("Requis")} title={t("Le cœur du projet")} />
          <div className="ui-field-grid">
            <TextareaField
              label={t("Problème")}
              value={form.problem}
              onChange={(value) => update("problem", value)}
              placeholder={t("Quel problème concret le client veut-il résoudre ?")}
            />
            <TextareaField
              label={t("Client cible")}
              value={form.customer}
              onChange={(value) => update("customer", value)}
              placeholder={t("Qui paie, où, à quelle fréquence ?")}
            />
            <TextareaField
              label={t("Proposition de valeur")}
              value={form.valueProposition}
              onChange={(value) => update("valueProposition", value)}
              placeholder={t("Pourquoi choisir cette offre plutôt qu'une autre ?")}
            />
            <TextareaField
              label={t("Modèle de revenus")}
              value={form.revenueModel}
              onChange={(value) => update("revenueModel", value)}
              placeholder={t("Prix de vente, marge, abonnement, commissions…")}
            />
            <TextareaField
              label={t("Structure de coûts")}
              value={form.costStructure}
              onChange={(value) => update("costStructure", value)}
              placeholder={t("Achats, loyer, salaires, logistique…")}
            />
            <Field
              label={t("Zone géographique")}
              value={form.geography}
              onChange={(event) => update("geography", event.target.value)}
              placeholder={t("Ex. Lyon, France")}
            />
          </div>
        </Card>

        <Card>
          <CardHeader eyebrow={t("Contexte")} title={t("Précisions utiles")} />
          <div className="ui-field-grid">
            {OPTIONAL.map(([key, label]) => (
              <Field
                key={key}
                label={t(label)}
                value={form[key]}
                onChange={(event) => update(key, event.target.value)}
              />
            ))}
            <TextareaField
              label={t("Hypothèses clés")}
              value={form.keyAssumptions}
              onChange={(value) => update("keyAssumptions", value)}
              rows={5}
              hint={t("Une hypothèse par ligne.")}
              placeholder={t("Ex. Demande stable toute l'année")}
            />
            <div className="ui-field-grid">
              <Field
                label={t("Devise")}
                value={form.currency}
                onChange={(event) => update("currency", event.target.value.toUpperCase())}
                hint={t("Code ISO à 3 lettres, ex. EUR, USD")}
              />
              <Field
                label={t("Horizon (mois)")}
                type="number"
                min={1}
                max={120}
                value={form.horizonMonths}
                onChange={(event) => update("horizonMonths", event.target.value)}
              />
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <div className="ui-actions ui-actions--end">
          <Button variant="secondary" onClick={() => void save("draft")} disabled={busy}>
            {t("Enregistrer le brouillon")}
          </Button>
          <Button onClick={() => void save("validated")} disabled={busy || !canValidate}>
            {t("Valider le brief")}
          </Button>
          <Button
            variant="ghost"
            onClick={onNext}
            disabled={brief?.status !== "validated"}
          >
            {t("Passer aux hypothèses")}
          </Button>
        </div>
      </Card>
    </div>
  );
}
