# Catalogue d'outils — version `1`

Seize outils au plus. Les schémas d'entrée et de sortie détaillés sont générés
depuis `packages/protocol` à la phase qui livre l'outil ; ce tableau fixe le
nom, la source, les annotations et la permission par défaut.

| Outil | Phase | Méthodes | `readOnly` | `destructive` | `idempotent` | Défaut |
|---|---|---|---|---|---|---|
| `list_projects` | 03 | `project.list` | oui | non | oui | `allow` |
| `get_project` | 03 | `project.open`, `project.scenario.get` | oui | non | oui | `allow` |
| `list_scenarios` | 03 | `project.scenario.list`, `project.version.list` | oui | non | oui | `allow` |
| `list_runs` | 03 | `project.run.list` | oui | non | oui | `allow` |
| `get_results` | 03 | `project.run.list` + payload de run | oui | non | oui | `allow` |
| `get_provenance` | 03 | `simulation.provenance` | oui | non | oui | `allow` |
| `lookup_benchmark` | 03 | `benchmark.lookup` | oui | non | oui | `allow` |
| `list_templates` | 03 | `template.list` | oui | non | oui | `allow` |
| `list_models` | 12 | moteur (`MODELS`) | oui | non | oui | `allow` |
| `get_role_guide` | 13 | `agent_core.roles` | oui | non | oui | `allow` |
| `run_simulation` | 04 | `simulation.start`, `simulation.cancel` | non | non | non | `allow` |
| `compare_runs` | 04 | `project.run.compare` | oui | non | oui | `allow` |
| `goal_seek` | 04 | `simulation.goalseek` | oui | non | oui | `allow` |
| `sensitivity` | 04 | `simulation.surface` | oui | non | oui | `allow` |
| `propose_hypotheses` | 05 | `project.scenario.branch`, `project.scenario.save` | non | non | non | `ask` |
| `propose_events` | 05 | idem | non | non | non | `ask` |
| `create_project_from_template` | 05 | `project.createFromTemplate` | non | non | non | `ask` |
| `create_project` | 11 | `project.create` | non | non | non | `ask` |
| `propose_brief` | 11 | `project.brief.save` (brouillon) | non | non | non | `ask` |
| `propose_opinions` | 15 | stockage (`actor_opinions`) | non | non | non | `ask` |
| `export_report` | 05 | `report.build`, `report.buildPdf`, `report.buildOffice` | non | non | non | `ask` |

`run_simulation` n'est pas en lecture seule : un run `final` est persisté.

**Exclus délibérément** : `project.delete`, `project.trash`,
`project.version.restore`, `project.scenario.archive`, `provider.*`,
`agent.*`, `simulation.explain`, `sandbox.*`.

Règles communes de réponse : `V4-AGENTS.md` §5.4.

## Outils livrés

### Phase 03 — lecture (`sidecar/gateway_tools.py`)

Schémas d'entrée : définitions `GatewayTool*Input` de
`packages/protocol/schema/messages.schema.json`, émises telles quelles dans
`GATEWAY_TOOL_SCHEMAS` par `npm run protocol:generate` (contraintes comprises).

| Outil | Entrée | Sortie (`structuredContent`) |
|---|---|---|
| `list_projects` | `cursor?`, `limit?` (≤ 50, 20 par défaut), `includeArchived?` | `projects[]` (`projectId`, statut, devise, secteur, dates, `userText.name/description`), `nextCursor` |
| `get_project` | `projectId` | `project` : idem + `userText.brief`, `briefStatus`, `activeScenario` (définition, `userText.name`), `lastFinalRun` |
| `list_scenarios` | `projectId`, `includeArchived?` | `scenarios[]` (branche, parent, `lastFinalRunId`), `versions[]` (50 au plus) |
| `list_runs` | `projectId`, `scenarioId?`, `cursor?`, `limit?` | `runs[]` (`runId`, graine, moteur, tirages, épinglé), `nextCursor` |
| `get_results` | `projectId`, `runId?` (défaut : dernier run final) | `run`, `profit` et `minCash` (P10/P50/P90), `financingNeed`, `probabilities`, `medianBreakEvenMonth`, `topDrivers`, `notice` |
| `get_provenance` | `projectId`, `runId`, `metric`, `month?` | `run`, `provenance` (payload du moteur), `notice` |
| `lookup_benchmark` | `indicator`, `country?`, `region?`, `sector?`, `subsector?`, `asOf?` | résultat de `benchmark.lookup` |
| `list_templates` | — | `templates[]` |
| `list_models` | — | `models[]` (clés, unités, bornes, requis), `distributions[]` |
| `get_role_guide` | `role` | `guide`, `version`, `nextRole` ; même texte que les prompts MCP |

Règles appliquées à toutes les réponses (`mcp_server.clean_output`) :

- seuls les runs `final` au statut `complete` sont visibles ;
- valeur absente : `{"value": null, "status": "non disponible"}` (ou
  « non atteint » pour le mois d'équilibre), jamais `0` ;
- textes de l'utilisateur sous `userText`, avec une `note` qui les déclare comme
  données ;
- clés, chemins locaux (`/home/…`, `C:\…`, `~/…`, `file://…`, UNC) et
  courriels masqués ; champs `path`, `resultPath`, `metadata`… retirés ;
- réponse de plus de 64 Ko refusée avec une invitation à paginer ;
- `get_provenance` refuse si les hypothèses ont changé depuis le run, plutôt
  que d'attribuer le chiffre à de mauvaises entrées.

### Phase 04 — simulation et analyse (`sidecar/gateway_compute.py`)

| Outil | Entrée | Sortie |
|---|---|---|
| `run_simulation` | `projectId`, `scenarioId?`, `quality?` (`final` par défaut), `seed?` (draft seulement) | `run` (`persisted`), mêmes chiffres que `get_results`, `notice` |
| `compare_runs` | `projectId`, `runIdA`, `runIdB` (runs finaux) | `sameSeed`, `sameEngineVersion`, `comparable`, `warnings`, écarts P10/P50/P90, trésorerie, probabilités |
| `goal_seek` | `projectId`, `scenarioId?`, `metric`, `comparator`, `target`, `lever` {`key`, `minimum`, `maximum`}, `maxEvaluations?` (5–120, 40) | `status` « atteint »/« non atteint », `best`, `achieved`, `gap`, `evaluations` |
| `sensitivity` | `projectId`, `scenarioId?`, `metric`, `axisX`, `axisY`, `grid?` (3–25, 15), `runs?` (50–1 000, 200) | axes, `p50[ligne][colonne]`, `current`, graine |

Règles de calcul :

- un seul calcul d'agent à la fois (tous agents confondus), hors de la file du
  cockpit : le cockpit n'attend jamais un agent, et un agent n'annule jamais
  un calcul de l'utilisateur ;
- graine d'un run final : celle du dernier run final de la branche, sinon de
  sa dernière version, sinon `42` (valeur par défaut du cockpit) ; une graine
  fournie n'est acceptée que pour un draft ;
- un run final est refusé pendant un tour de l'agent interne sur le même
  projet ;
- progression MCP (`notifications/progress`) au plus toutes les 250 ms si le
  client fournit un `progressToken` ; `notifications/cancelled` ou fermeture du
  pont annulent le calcul, sans réponse et sans rien enregistrer ;
- 60 appels d'outils par minute et par client.

### Phase 05 — propositions (`sidecar/gateway_proposals.py`)

| Outil | Entrée | Acceptée |
|---|---|---|
| `propose_hypotheses` | `projectId`, `scenarioId?`, `changes` {clé → hypothèse}, `model` si le projet n'a pas de scénario | branche `agent/<client>/<horodatage>` depuis la source, ou premier scénario |
| `propose_events` | `projectId`, `scenarioId?`, `add?` (événements du catalogue), `remove?` (ids) | idem |
| `create_project_from_template` | `templateId`, `name?` | nouveau projet, aucun run |
| `export_report` | `projectId`, `format?` (`markdown`/`pdf`), `runId?` (run final) | export fait par l'utilisateur ; l'agent reçoit « exporté » |

Règles : permission `ask` par défaut ; validation par le moteur avant toute
fenêtre ; fenêtre de 2 minutes dans l'application (sans réponse : refus) ;
« Toujours autoriser » par outil et par client, révocable ; refus pendant un
tour de l'agent interne (`agent_busy`) ; la branche active ne change jamais.

### Phase 11 — créer et décrire (`sidecar/gateway_proposals.py`)

| Outil | Entrée | Acceptée |
|---|---|---|
| `create_project` | `name`, `currency`, `description?`, `sector?` | projet vide |
| `propose_brief` | `projectId` et au moins un champ du brief | nouvelle version en brouillon ; la réponse liste `missingFields` |

Champ absent : inchangé ; chaîne vide : champ vidé. Si le brief change pendant
la validation, rien n'est écrit.

### Phase 14 — accord de parcours (`sidecar/gateway_journey.py`)

Aucun outil ajouté : un agent ne peut ni demander, ni lire, ni prolonger un
accord. Sous accord, `propose_brief`, `propose_hypotheses` et `propose_events`
s'exécutent sans fenêtre sur le projet concerné (ADR 0024).
