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
| `run_simulation` | 04 | `simulation.start`, `simulation.cancel` | non | non | non | `allow` |
| `compare_runs` | 04 | `project.run.compare` | oui | non | oui | `allow` |
| `goal_seek` | 04 | `simulation.goalseek` | oui | non | oui | `allow` |
| `sensitivity` | 04 | `simulation.surface` | oui | non | oui | `allow` |
| `propose_hypotheses` | 05 | `project.scenario.branch`, `project.scenario.save` | non | non | non | `ask` |
| `propose_events` | 05 | idem | non | non | non | `ask` |
| `create_project_from_template` | 05 | `project.createFromTemplate` | non | non | non | `ask` |
| `export_report` | 05 | `report.build`, `report.buildPdf` | non | non | non | `ask` |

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
