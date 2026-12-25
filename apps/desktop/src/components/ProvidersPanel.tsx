import { inputNumber, parseNumber, t } from "@see/i18n";
import { formatNumber } from "../lib/format";
import type {
  BudgetResult,
  Project,
  ProviderCatalogEntry,
  ProviderCatalogResult,
  ProviderChatResult,
  ProviderModelInfo,
  ProviderProfile,
  ProviderTestResult,
  ProviderUsageResult,
  RoleAssignment,
  RoleName,
} from "@see/protocol";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  InlineAlert,
  SelectField,
  Table,
  TextareaField,
} from "@see/ui";
import {
  createProject,
  deleteProfile,
  deleteProviderBudget,
  deleteRole,
  listProfiles,
  listProjects,
  listProviderModels,
  listRoles,
  providerBudget,
  providerCatalog,
  providerChat,
  providerKeyStatus,
  providerUsage,
  saveProfile,
  setProviderBudget,
  setProviderKey,
  setRole,
  testProvider,
} from "../lib/ipc";
import {
  accountIdFromUrl,
  isAccountId,
  needsAccountId,
  urlWithAccountId,
} from "../lib/providerUrl";
import { systemCurrency } from "../lib/currency";

type LogLevel = "info" | "success" | "error";

interface Props {
  disabled: boolean;
  onLog: (level: LogLevel, message: string) => void;
  initialProjectId?: string;
}

const ROLES: Array<{ id: RoleName; label: string }> = [
  { id: "interviewer", get label() { return t("Intervieweur"); } },
  { id: "modeler", get label() { return t("Modélisateur"); } },
  { id: "narrator", get label() { return t("Narrateur"); } },
  { id: "delegate", get label() { return t("Délégué"); } },
  { id: "coder", get label() { return t("Codeur"); } },
];

interface ProfileForm {
  name: string;
  provider: string;
  model: string;
  baseUrl: string;
  accountId: string;
  apiKey: string;
  keychainRef: string;
}

const EMPTY_FORM: ProfileForm = {
  name: "",
  provider: "openai",
  model: "",
  baseUrl: "",
  accountId: "",
  apiKey: "",
  keychainRef: "",
};

function formatMicros(value: number): string {
  return formatNumber(value / 1_000_000, 2);
}

function newKeychainRef(): string {
  return `seefuture:${crypto.randomUUID()}`;
}

export function ProvidersPanel({ disabled, onLog, initialProjectId }: Props) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [newProjectName, setNewProjectName] = useState("");
  const [catalog, setCatalog] = useState<ProviderCatalogResult | null>(null);
  const [profiles, setProfiles] = useState<ProviderProfile[]>([]);
  const [roles, setRoles] = useState<RoleAssignment[]>([]);
  const [usage, setUsage] = useState<ProviderUsageResult | null>(null);
  const [budget, setBudget] = useState<BudgetResult | null>(null);
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM);
  const [tests, setTests] = useState<Record<string, ProviderTestResult>>({});
  const [models, setModels] = useState<Record<string, ProviderModelInfo[]>>({});
  const [roleProfiles, setRoleProfiles] = useState<Record<string, string>>({});
  const [roleModels, setRoleModels] = useState<Record<string, string>>({});
  const [budgetInput, setBudgetInput] = useState("");
  const [chatProfileId, setChatProfileId] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [chatResult, setChatResult] = useState<ProviderChatResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const provider = useMemo(
    () => catalog?.providers.find((item) => item.id === form.provider) ?? null,
    [catalog, form.provider],
  );

  const loadProjectData = useCallback(
    async (id: string) => {
      const [profileResult, roleResult, usageResult, budgetResult] = await Promise.all([
        listProfiles(id),
        listRoles(id),
        providerUsage(id),
        providerBudget(id),
      ]);
      setProfiles(profileResult.profiles);
      setRoles(roleResult.assignments);
      setUsage(usageResult);
      setBudget(budgetResult);
      setBudgetInput(
        budgetResult.limitMicros > 0 ? inputNumber(budgetResult.limitMicros / 1_000_000) : "",
      );
      setRoleProfiles((current) => {
        const next = { ...current };
        for (const assignment of roleResult.assignments) {
          next[assignment.role] = assignment.providerProfileId;
        }
        return next;
      });
      setRoleModels((current) => {
        const next = { ...current };
        for (const assignment of roleResult.assignments) {
          next[assignment.role] = assignment.model;
        }
        return next;
      });
      setChatProfileId((current) => {
        if (profileResult.profiles.some((item) => item.id === current)) return current;
        return profileResult.profiles[0]?.id ?? "";
      });
    },
    [],
  );

  const loadProjects = useCallback(
    async (selected?: string) => {
      const result = await listProjects();
      setProjects(result.projects);
      const next =
        selected ?? initialProjectId ?? projectId ?? result.projects[0]?.id ?? "";
      setProjectId(next);
      if (next) await loadProjectData(next);
      return result.projects;
    },
    [initialProjectId, loadProjectData, projectId],
  );

  useEffect(() => {
    if (disabled) return;
    void providerCatalog()
      .then(setCatalog)
      .catch((reason) => onLog("error", t("Catalogue fournisseurs: {reason}", { reason: String(reason) })));
    void loadProjects(initialProjectId).catch((reason) =>
      onLog("error", t("Chargement des projets: {reason}", { reason: String(reason) })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, initialProjectId]);

  const selectProvider = (id: string) => {
    const spec = catalog?.providers.find((item) => item.id === id) ?? null;
    setForm((current) => ({
      ...current,
      provider: id,
      model: spec?.defaultModel ?? "",
      baseUrl: spec?.baseUrl ?? "",
      accountId: "",
    }));
  };

  const handleCreateProject = async () => {
    if (!newProjectName.trim()) {
      setError(t("Nom de projet requis."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const projectCurrency =
        projects.find((item) => item.id === projectId)?.currency ?? systemCurrency();
      const result = await createProject(newProjectName.trim(), projectCurrency);
      setNewProjectName("");
      await loadProjects(result.project.id);
      onLog("success", t("Projet « {name} » créé.", { name: result.project.name }));
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!projectId) return;
    if (!form.name.trim()) {
      setError(t("Nom du profil requis."));
      return;
    }
    if (!form.provider.trim()) {
      setError(t("Fournisseur requis."));
      return;
    }
    const accountTemplate = needsAccountId(provider?.baseUrl) ? provider?.baseUrl ?? null : null;
    if (accountTemplate && !isAccountId(form.accountId)) {
      setError(t("Account ID requis : 32 caractères hexadécimaux, visibles sur la page Workers AI."));
      return;
    }
    const baseUrl = accountTemplate
      ? urlWithAccountId(accountTemplate, form.accountId)
      : form.baseUrl.trim() || null;
    setBusy(true);
    setError("");
    try {
      const requiresKey = provider?.requiresKey ?? true;
      let keychainRef: string | null = form.keychainRef || null;
      if (form.apiKey.trim()) {
        keychainRef = keychainRef || newKeychainRef();
        await setProviderKey(keychainRef, form.apiKey.trim());
      } else if (requiresKey) {
        if (!keychainRef || !(await providerKeyStatus(keychainRef))) {
          setError(t("Clé API requise pour ce fournisseur."));
          return;
        }
      } else {
        keychainRef = null;
      }
      await saveProfile({
        projectId,
        name: form.name.trim(),
        provider: form.provider,
        model: form.model.trim() || null,
        baseUrl,
        keychainRef,
        capabilities: {},
      });
      setForm(EMPTY_FORM);
      await loadProjectData(projectId);
      onLog("success", t("Profil « {trim} » enregistré.", { trim: form.name.trim() }));
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = (profile: ProviderProfile) => {
    setForm({
      name: profile.name,
      provider: profile.provider,
      model: profile.model ?? "",
      baseUrl: profile.baseUrl ?? "",
      accountId: accountIdFromUrl(profile.baseUrl),
      apiKey: "",
      keychainRef: profile.keychainRef ?? "",
    });
    setError("");
  };

  const handleDeleteProfile = async (profile: ProviderProfile) => {
    if (!projectId) return;
    setBusy(true);
    setError("");
    try {
      await deleteProfile(projectId, profile.id);
      if (form.keychainRef === profile.keychainRef) setForm(EMPTY_FORM);
      await loadProjectData(projectId);
      onLog("success", t("Profil « {name} » supprimé.", { name: profile.name }));
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async (profile: ProviderProfile) => {
    setBusy(true);
    setError("");
    try {
      const result = await testProvider(profile);
      setTests((current) => ({ ...current, [profile.id]: result }));
      onLog(
        result.ok ? "success" : "error",
        `${profile.name}: ${result.message} (${Math.round(result.latencyMs)} ms)`,
      );
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  const handleModels = async (profile: ProviderProfile) => {
    setBusy(true);
    setError("");
    try {
      const result = await listProviderModels(profile);
      setModels((current) => ({ ...current, [profile.id]: result.models }));
      onLog("info", t("Modèles disponibles chez {name} : {length}.", { length: result.models.length, name: profile.name }));
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  const handleAssignRole = async (role: RoleName) => {
    if (!projectId) return;
    const profileId = roleProfiles[role];
    const selected = profiles.find((item) => item.id === profileId);
    if (!selected) {
      setError(t("Choisissez un profil pour ce rôle."));
      return;
    }
    const model = roleModels[role] || selected.model || "";
    if (!model.trim()) {
      setError(t("Le rôle doit avoir un modèle."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await setRole(projectId, role, selected.id, model.trim());
      await loadProjectData(projectId);
      onLog("success", t("Rôle {role} assigné à « {name} ».", { role, name: selected.name }));
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRole = async (role: RoleName) => {
    if (!projectId) return;
    setBusy(true);
    try {
      await deleteRole(projectId, role);
      await loadProjectData(projectId);
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  const handleBudget = async () => {
    if (!projectId) return;
    const value = parseNumber(budgetInput);
    if (!Number.isFinite(value) || value < 0) {
      setError(t("Plafond invalide."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await setProviderBudget(projectId, Math.round(value * 1_000_000));
      setBudget(result);
      await loadProjectData(projectId);
      onLog("success", t("Plafond fixé à {limitMicros}.", { limitMicros: formatMicros(result.limitMicros) }));
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBudget = async () => {
    if (!projectId) return;
    setBusy(true);
    try {
      await deleteProviderBudget(projectId);
      await loadProjectData(projectId);
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  const handleChat = async () => {
    if (!projectId) return;
    const profile = profiles.find((item) => item.id === chatProfileId);
    if (!profile) {
      setError(t("Choisissez un profil pour la conversation."));
      return;
    }
    if (!chatInput.trim()) {
      setError(t("Message vide."));
      return;
    }
    setBusy(true);
    setError("");
    setChatResult(null);
    try {
      const result = await providerChat({
        projectId,
        profile,
        request: {
          model: profile.model ?? form.model ?? "",
          messages: [{ role: "user", content: chatInput.trim() }],
          maxTokens: 2048,
        },
      });
      setChatResult(result);
      setChatInput("");
      await loadProjectData(projectId);
      onLog("success", t("Réponse reçue de {provider}.", { provider: result.provider }));
    } catch (reason) {
      setError(String(reason));
    } finally {
      setBusy(false);
    }
  };

  if (disabled) {
    return (
      <Card className="card--wide">
        <CardHeader
          eyebrow={t("Fournisseurs IA")}
          title={t("Configuration indisponible")}
        />
        <p className="ui-muted">{t("Disponible uniquement dans l'application Tauri.")}</p>
      </Card>
    );
  }

  return (
    <div className="providers">
      <Card className="card--wide">
        <CardHeader eyebrow={t("Projet")} title={t("Contexte de travail")} />
        <div className="ui-field-grid">
          <SelectField
            label={t("Projet actif")}
            value={projectId}
            onChange={(event) => {
              setProjectId(event.target.value);
              void loadProjectData(event.target.value);
            }}
          >
            {projects.length === 0 ? <option value="">{t("Aucun projet")}</option> : null}
            {projects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectField>
          <Field
            label={t("Nouveau projet")}
            value={newProjectName}
            onChange={(event) => setNewProjectName(event.target.value)}
            placeholder={t("Nom du projet")}
          />
        </div>
        <div className="ui-actions">
          <Button onClick={handleCreateProject} disabled={busy}>
            {t("Créer")}
          </Button>
        </div>
      </Card>

      {error ? <InlineAlert tone="danger" title={t("Action impossible")}>{error}</InlineAlert> : null}

      {projectId ? (
        <>
          <Card className="card--wide">
            <CardHeader eyebrow={t("Profil")} title={t("Profil fournisseur")} />
            <div className="ui-field-grid">
              <SelectField
                label={t("Fournisseur")}
                value={form.provider}
                onChange={(event) => selectProvider(event.target.value)}
              >
                {(catalog?.providers ?? []).map((item: ProviderCatalogEntry) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                    {item.requiresKey ? "" : t(" (sans clé)")}
                  </option>
                ))}
              </SelectField>
              <Field
                label={t("Nom")}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder={t("Ex. OpenAI rapide")}
              />
              <Field
                label={t("Modèle")}
                value={form.model}
                onChange={(event) => setForm({ ...form, model: event.target.value })}
                placeholder={provider?.defaultModel ?? "gpt-4o-mini"}
              />
              {needsAccountId(provider?.baseUrl) ? (
                <Field
                  label={t("Account ID")}
                  value={form.accountId}
                  onChange={(event) => setForm({ ...form, accountId: event.target.value })}
                  placeholder={t("32 caractères hexadécimaux")}
                  autoComplete="off"
                  hint={t("Tableau de bord Cloudflare → AI → Workers AI → Use REST API.")}
                />
              ) : (
                <Field
                  label={t("URL de base")}
                  value={form.baseUrl}
                  onChange={(event) => setForm({ ...form, baseUrl: event.target.value })}
                  placeholder="https://..."
                />
              )}
              <div className="ui-field-grid__span">
                <Field
                  label={t("Clé API")}
                  type="password"
                  autoComplete="off"
                  value={form.apiKey}
                  onChange={(event) => setForm({ ...form, apiKey: event.target.value })}
                  placeholder={
                    form.keychainRef ? t("Laisser vide pour conserver la clé") : t("Stockée dans le trousseau")
                  }
                  hint={t("Jamais en base ni dans les logs. Référence : {keychainRef}", { keychainRef: form.keychainRef || t("nouvelle") })}
                />
              </div>
            </div>
            <div className="ui-actions">
              <Button onClick={handleSaveProfile} disabled={busy}>
                {form.keychainRef ? t("Mettre à jour") : t("Enregistrer")}
              </Button>
              {form.keychainRef ? (
                <Button variant="secondary" onClick={() => setForm(EMPTY_FORM)} disabled={busy}>
                  {t("Annuler")}
                </Button>
              ) : null}
            </div>
            <p className="ui-muted">
              {t("Les capacités et prix sont lus dans la matrice versionnée {capabilitiesVersion}.", { capabilitiesVersion: catalog?.capabilitiesVersion ?? "locale" })}
            </p>
          </Card>

          <Card className="card--wide">
            <CardHeader eyebrow={t("Profils")} title={t("Profils enregistrés")} />
            {profiles.length === 0 ? (
              <p className="ui-muted">{t("Aucun profil. Créez-en un ci-dessus pour assigner les rôles.")}</p>
            ) : (
              <ul className="list">
                {profiles.map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong>{item.name}</strong>
                      <span className="ui-muted">
                        {item.provider} · {item.model ?? t("modèle par défaut")}
                      </span>
                      {tests[item.id] ? (
                        <Badge tone={tests[item.id].ok ? "ok" : "danger"}>{tests[item.id].message}</Badge>
                      ) : null}
                      {models[item.id] ? (
                        <span className="ui-muted">
                          {models[item.id]
                            .slice(0, 8)
                            .map((model) => model.id)
                            .join(", ")}
                          {models[item.id].length > 8 ? "…" : ""}
                        </span>
                      ) : null}
                    </div>
                    <div className="ui-actions">
                      <Button variant="secondary" size="small" onClick={() => handleTest(item)} disabled={busy}>
                        {t("Tester")}
                      </Button>
                      <Button variant="ghost" size="small" onClick={() => handleModels(item)} disabled={busy}>
                        {t("Modèles")}
                      </Button>
                      <Button variant="ghost" size="small" onClick={() => handleEdit(item)} disabled={busy}>
                        {t("Modifier")}
                      </Button>
                      <Button variant="danger" size="small" onClick={() => handleDeleteProfile(item)} disabled={busy}>
                        {t("Supprimer")}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="card--wide">
            <CardHeader eyebrow={t("Rôles")} title={t("Assignation des agents")} />
            <div className="role-list">
              {ROLES.map((role) => {
                const assignment = roles.find((item) => item.role === role.id);
                return (
                  <div className="role-row" key={role.id}>
                    <div className="role-name">
                      <strong>{role.label}</strong>
                      <span className="ui-muted">{role.id}</span>
                    </div>
                    <select
                      value={roleProfiles[role.id] ?? ""}
                      onChange={(event) => {
                        const profileId = event.target.value;
                        const nextProfile = profiles.find((item) => item.id === profileId);
                        setRoleProfiles({ ...roleProfiles, [role.id]: profileId });
                        setRoleModels({
                          ...roleModels,
                          [role.id]: nextProfile?.model ?? "",
                        });
                      }}
                    >
                      <option value="">—</option>
                      {profiles.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                    <input
                      value={roleModels[role.id] ?? ""}
                      onChange={(event) =>
                        setRoleModels({ ...roleModels, [role.id]: event.target.value })
                      }
                      placeholder={profiles.find((item) => item.id === roleProfiles[role.id])?.model ?? t("modèle")}
                    />
                    <Button variant="secondary" size="small" onClick={() => handleAssignRole(role.id)} disabled={busy}>
                      {t("Assigner")}
                    </Button>
                    {assignment ? (
                      <Button variant="ghost" size="small" onClick={() => handleDeleteRole(role.id)} disabled={busy}>
                        {t("Retirer")}
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader eyebrow={t("Budget")} title={t("Plafond de dépense")} />
            <Table
              columns={[
                { key: "measure", header: t("Mesure") },
                { key: "value", header: t("Valeur"), mono: true },
              ]}
              rows={[
                { measure: t("Plafond"), value: budget ? t("{limitMicros} USD", { limitMicros: formatMicros(budget.limitMicros) }) : t("illimité") },
                { measure: t("Dépensé"), value: t("{spentMicros} USD", { spentMicros: formatMicros(budget?.spentMicros ?? 0) }) },
                { measure: t("Entrées"), value: String(usage?.entries.length ?? 0) },
                { measure: t("Tokens"), value: `${usage?.inputTokens ?? 0} / ${usage?.outputTokens ?? 0}` },
              ]}
              rowKey={(row) => row.measure}
            />
            {budget && budget.limitMicros > 0 && budget.spentMicros / budget.limitMicros >= 0.8 ? (
              <InlineAlert tone="warn" title={t("Plafond presque atteint")}>
                {t("{spentMicros} % du plafond consommé. Le blocage survient avant l'appel si le coût estimé dépasse le plafond.", { spentMicros: Math.round((budget.spentMicros / budget.limitMicros) * 100) })}
              </InlineAlert>
            ) : null}
            <div className="ui-actions">
              <Field
                label={t("Plafond (USD)")}
                value={budgetInput}
                onChange={(event) => setBudgetInput(event.target.value)}
                inputMode="decimal"
                placeholder={t("0 = illimité")}
              />
              <Button onClick={handleBudget} disabled={busy}>
                {t("Appliquer")}
              </Button>
              <Button variant="ghost" onClick={handleDeleteBudget} disabled={busy}>
                {t("Retirer")}
              </Button>
            </div>
          </Card>

          <Card>
            <CardHeader eyebrow={t("Diagnostic")} title={t("Conversation de test")} />
            <div className="ui-field-grid">
              <SelectField
                label={t("Profil")}
                value={chatProfileId}
                onChange={(event) => setChatProfileId(event.target.value)}
              >
                {profiles.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </SelectField>
              <div className="ui-field-grid__span">
                <TextareaField
                  label={t("Message")}
                  value={chatInput}
                  onChange={setChatInput}
                  rows={4}
                  placeholder={t("Décrivez le projet…")}
                />
              </div>
            </div>
            <div className="ui-actions">
              <Button onClick={handleChat} disabled={busy || profiles.length === 0}>
                {t("Envoyer")}
              </Button>
            </div>
            {chatResult ? (
              <div className="chat-result">
                <p>{chatResult.text}</p>
                <span className="ui-muted">
                  {t("{provider} · {model} · {totalTokens} tokens · {costMicros} USD", { provider: chatResult.provider, model: chatResult.model, totalTokens: chatResult.usage.totalTokens, costMicros: formatMicros(chatResult.usage.costMicros) })}
                </span>
                {chatResult.fallbacks && chatResult.fallbacks.length > 0 ? (
                  <InlineAlert tone="warn" title={t("Repli utilisé")}>
                    {chatResult.fallbacks
                      .map((item) => `${item.provider} (${item.reason})`)
                      .join(", ")}
                  </InlineAlert>
                ) : null}
              </div>
            ) : null}
          </Card>
        </>
      ) : null}
    </div>
  );
}
