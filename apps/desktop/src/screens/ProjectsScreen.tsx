import { plural, t } from "@see/i18n";
import type { Project, TemplateSummary } from "@see/protocol";
import { Badge, Button, Card, CardHeader, EmptyState, Field, InlineAlert, SelectField, Stat } from "@see/ui";
import { useMemo, useState } from "react";
import { currencyOptions, systemCurrency } from "../lib/currency";
import { formatDateTime, formatMonths } from "../lib/format";
import { statusLabel } from "../lib/statusLabels";

interface Props {
  projects: Project[];
  activeProject: Project | null;
  templates: TemplateSummary[];
  busy: boolean;
  error: string;
  onCreate: (name: string, description: string, currency: string) => Promise<boolean>;
  onCreateFromTemplate: (templateId: string) => Promise<boolean>;
  onOpen: (project: Project) => void;
  onRefresh: () => void;
}

export function ProjectsScreen({
  projects,
  activeProject,
  templates,
  busy,
  error,
  onCreate,
  onCreateFromTemplate,
  onOpen,
  onRefresh,
}: Props) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [currency, setCurrency] = useState(() => systemCurrency());
  const currencies = useMemo(() => currencyOptions(), []);

  const submit = async () => {
    if (!name.trim() || !currency) return;
    const created = await onCreate(name.trim(), description.trim(), currency);
    if (!created) return;
    setName("");
    setDescription("");
  };

  return (
    <div className="screen">
      <div className="screen__heading">
        <div>
          <p className="ui-eyebrow">{t("Espace de travail")}</p>
          <h1>{t("Vos projets")}</h1>
          <p className="ui-muted">
            {t("Chaque projet garde son brief, ses hypothèses, ses simulations et sa trace locale.")}
          </p>
        </div>
        <Button variant="secondary" onClick={onRefresh} disabled={busy}>
          {t("Actualiser")}
        </Button>
      </div>

      {error ? <InlineAlert tone="danger" title={t("Action impossible")}>{error}</InlineAlert> : null}

      {projects.length === 0 ? (
        <Card>
          <CardHeader
            eyebrow={t("Premier pas")}
            title={t("Bienvenue dans See The Future")}
            description={t("Transformez une idée en scénario chiffré, sans inventer de chiffres.")}
          />
          <div className="onboarding-grid">
            <div>
              <strong>{t("1. Décrivez votre idée")}</strong>
              <p>{t("L'entretien guidé complète un brief structuré champ par champ.")}</p>
            </div>
            <div>
              <strong>{t("2. Fixez vos hypothèses")}</strong>
              <p>{t("Prix, coûts, demande : chaque valeur a une source et une incertitude.")}</p>
            </div>
            <div>
              <strong>{t("3. Lisez les résultats")}</strong>
              <p>{t("Le moteur calcule. L'IA raconte, sans jamais produire un chiffre.")}</p>
            </div>
          </div>
          <InlineAlert tone="neutral" title={t("Vos clés restent chez vous")}>
            {t("Bring your own key : les clés API vont dans le trousseau du système, jamais dans la base. Ollama reste disponible pour un usage 100 % hors ligne.")}
          </InlineAlert>
          <EmptyState
            title={t("Aucun projet pour l'instant")}
            description={t("Créez un projet ci-dessous pour démarrer le parcours complet.")}
          />
        </Card>
      ) : null}

      <div className="split">
        <Card>
          <CardHeader
            eyebrow={t("Nouveau")}
            title={t("Créer un projet")}
            description={t("Un nom suffit. Vous pourrez tout modifier ensuite.")}
          />
          <div className="ui-field-grid">
            <Field
              label={t("Nom du projet")}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("Ex. Boutique de vélos en ligne")}
              hint={t("Visible dans la liste des projets.")}
            />
            <Field
              label={t("Description (optionnel)")}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t("Une phrase pour retrouver le projet")}
            />
            <SelectField
              label={t("Devise")}
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              hint={t("Tous les montants du projet seront dans cette devise.")}
            >
              {currency ? null : <option value="">{t("Choisir une devise")}</option>}
              {currencies.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="ui-actions">
            <Button onClick={submit} disabled={busy || !name.trim() || !currency}>
              {t("Créer le projet")}
            </Button>
          </div>
        </Card>

        <Card>
          <CardHeader eyebrow={t("Repère")} title={t("Projet actif")} />
          {activeProject ? (
            <div className="ui-stack">
              <Stat label={t("Nom")} value={activeProject.name} />
              <Stat label={t("Devise")} value={activeProject.currency} hint={t("Celle de tous les montants")} />
              <Stat label={t("Dernière ouverture")} value={formatDateTime(activeProject.updatedAt)} />
              <Button variant="secondary" onClick={() => onOpen(activeProject)} disabled={busy}>
                {t("Continuer ce projet")}
              </Button>
            </div>
          ) : (
            <p className="ui-muted">{t("Sélectionnez un projet dans la liste.")}</p>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader
          eyebrow={t("Exemple")}
          title={t("Partir d'un projet d'exemple")}
          description={t("Un scénario prêt à simuler, avec une variante à comparer. Idéal pour découvrir le parcours en moins de deux minutes.")}
        />
        {templates.length === 0 ? (
          <p className="ui-muted">{t("Aucun modèle local disponible sur cet appareil.")}</p>
        ) : (
          <ul className="project-list">
            {templates.map((template) => (
              <li key={template.id} className="project-list__item">
                <div>
                  <div className="project-list__title">
                    <strong>{t(template.name)}</strong>
                    <Badge tone="accent">{template.currency}</Badge>
                    <Badge>{formatMonths(template.horizonMonths)}</Badge>
                  </div>
                  <p>{t(template.description)}</p>
                  <span className="ui-muted">
                    {[plural(template.branchCount, "{count} variante", "{count} variantes"), t("graine {seed}", { seed: template.seed }), plural(template.sources.length, "{count} source", "{count} sources")].join(" · ")}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => void onCreateFromTemplate(template.id)}
                  disabled={busy}
                >
                  {t("Importer l'exemple")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader
          eyebrow={t("Bibliothèque")}
          title={t("Projets récents")}
          description={plural(projects.length, "{count} projet sur cet appareil.", "{count} projets sur cet appareil.")}
        />
        {projects.length === 0 ? (
          <p className="ui-muted">{t("Aucun projet enregistré.")}</p>
        ) : (
          <ul className="project-list">
            {projects.map((project) => (
              <li key={project.id} className={project.id === activeProject?.id ? "project-list__item project-list__item--active" : "project-list__item"}>
                <div>
                  <div className="project-list__title">
                    <strong>{project.name}</strong>
                    {project.id === activeProject?.id ? <Badge tone="accent">{t("Actif")}</Badge> : null}
                    {project.status === "active" ? null : <Badge tone="warn">{statusLabel(project.status)}</Badge>}
                  </div>
                  <p>{project.description || t("Sans description")}</p>
                  <span className="ui-muted">
                    {t("{currency} · modifié le {updatedAt}", { currency: project.currency, updatedAt: formatDateTime(project.updatedAt) })}
                  </span>
                </div>
                <Button variant="secondary" onClick={() => onOpen(project)} disabled={busy}>
                  {t("Ouvrir")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
