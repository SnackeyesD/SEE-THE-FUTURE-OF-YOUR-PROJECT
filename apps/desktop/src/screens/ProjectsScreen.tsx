import type { Project, TemplateSummary } from "@see/protocol";
import { Badge, Button, Card, CardHeader, EmptyState, Field, InlineAlert, SelectField, Stat } from "@see/ui";
import { useMemo, useState } from "react";
import { currencyOptions, systemCurrency } from "../lib/currency";
import { formatDateTime } from "../lib/format";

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
          <p className="ui-eyebrow">Espace de travail</p>
          <h1>Vos projets</h1>
          <p className="ui-muted">
            Chaque projet garde son brief, ses hypothèses, ses simulations et sa trace locale.
          </p>
        </div>
        <Button variant="secondary" onClick={onRefresh} disabled={busy}>
          Actualiser
        </Button>
      </div>

      {error ? <InlineAlert tone="danger" title="Action impossible">{error}</InlineAlert> : null}

      {projects.length === 0 ? (
        <Card>
          <CardHeader
            eyebrow="Premier pas"
            title="Bienvenue dans See The Future"
            description="Transformez une idée en scénario chiffré, sans inventer de chiffres."
          />
          <div className="onboarding-grid">
            <div>
              <strong>1. Décrivez votre idée</strong>
              <p>L'entretien guidé complète un brief structuré champ par champ.</p>
            </div>
            <div>
              <strong>2. Fixez vos hypothèses</strong>
              <p>Prix, coûts, demande : chaque valeur a une source et une incertitude.</p>
            </div>
            <div>
              <strong>3. Lisez les résultats</strong>
              <p>Le moteur calcule. L'IA raconte, sans jamais produire un chiffre.</p>
            </div>
          </div>
          <InlineAlert tone="neutral" title="Vos clés restent chez vous">
            Bring your own key : les clés API vont dans le trousseau du système, jamais dans la base.
            Ollama reste disponible pour un usage 100 % hors ligne.
          </InlineAlert>
          <EmptyState
            title="Aucun projet pour l'instant"
            description="Créez un projet ci-dessous pour démarrer le parcours complet."
          />
        </Card>
      ) : null}

      <div className="split">
        <Card>
          <CardHeader
            eyebrow="Nouveau"
            title="Créer un projet"
            description="Un nom suffit. Vous pourrez tout modifier ensuite."
          />
          <div className="ui-field-grid">
            <Field
              label="Nom du projet"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex. Boutique de vélos en ligne"
              hint="Visible dans la liste des projets."
            />
            <Field
              label="Description (optionnel)"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Une phrase pour retrouver le projet"
            />
            <SelectField
              label="Devise"
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              hint="Tous les montants du projet seront dans cette devise."
            >
              {currency ? null : <option value="">Choisir une devise</option>}
              {currencies.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="ui-actions">
            <Button onClick={submit} disabled={busy || !name.trim() || !currency}>
              Créer le projet
            </Button>
          </div>
        </Card>

        <Card>
          <CardHeader eyebrow="Repère" title="Projet actif" />
          {activeProject ? (
            <div className="ui-stack">
              <Stat label="Nom" value={activeProject.name} />
              <Stat label="Devise" value={activeProject.currency} hint="Celle de tous les montants" />
              <Stat label="Dernière ouverture" value={formatDateTime(activeProject.updatedAt)} />
              <Button variant="secondary" onClick={() => onOpen(activeProject)} disabled={busy}>
                Continuer ce projet
              </Button>
            </div>
          ) : (
            <p className="ui-muted">Sélectionnez un projet dans la liste.</p>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader
          eyebrow="Exemple"
          title="Partir d'un projet d'exemple"
          description="Un dépôt de revente déjà sourcé, avec sa branche « Prix -10 % ». Idéal pour découvrir le parcours en moins de deux minutes."
        />
        {templates.length === 0 ? (
          <p className="ui-muted">Aucun modèle local disponible sur cet appareil.</p>
        ) : (
          <ul className="project-list">
            {templates.map((template) => (
              <li key={template.id} className="project-list__item">
                <div>
                  <div className="project-list__title">
                    <strong>{template.name}</strong>
                    <Badge tone="accent">{template.currency}</Badge>
                    <Badge>{template.horizonMonths} mois</Badge>
                  </div>
                  <p>{template.description}</p>
                  <span className="ui-muted">
                    {template.branchCount} variante{template.branchCount > 1 ? "s" : ""} · graine{" "}
                    {template.seed} · {template.sources.length} source
                    {template.sources.length > 1 ? "s" : ""}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => void onCreateFromTemplate(template.id)}
                  disabled={busy}
                >
                  Importer l'exemple
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader
          eyebrow="Bibliothèque"
          title="Projets récents"
          description={`${projects.length} projet${projects.length > 1 ? "s" : ""} sur cet appareil.`}
        />
        {projects.length === 0 ? (
          <p className="ui-muted">Aucun projet enregistré.</p>
        ) : (
          <ul className="project-list">
            {projects.map((project) => (
              <li key={project.id} className={project.id === activeProject?.id ? "project-list__item project-list__item--active" : "project-list__item"}>
                <div>
                  <div className="project-list__title">
                    <strong>{project.name}</strong>
                    {project.id === activeProject?.id ? <Badge tone="accent">Actif</Badge> : null}
                    <Badge tone={project.status === "active" ? "ok" : "warn"}>{project.status}</Badge>
                  </div>
                  <p>{project.description || "Sans description"}</p>
                  <span className="ui-muted">
                    {project.currency} · modifié le {formatDateTime(project.updatedAt)}
                  </span>
                </div>
                <Button variant="secondary" onClick={() => onOpen(project)} disabled={busy}>
                  Ouvrir
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
