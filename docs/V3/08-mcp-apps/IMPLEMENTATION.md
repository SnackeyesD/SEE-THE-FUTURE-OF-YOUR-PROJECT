# Phase 08 — Notes d'implémentation

> État au 2026-12-18. Écarts et points ouverts par rapport au
> [`README.md`](README.md) de la phase.

## Livré

| Élément | Où |
|---|---|
| Vue « résultats d'un run » : KPI (profit et trésorerie minimale P50 avec P10–P90, probabilité de perte, point mort médian) et éventail P10–P90 de trésorerie (`FanChart` de `@see/ui/viz`) | `apps/desktop/src/mcp-app/` |
| Document HTML unique (JS, CSS, police Inter woff2 embarqués), 77 kB gzip, aucune URL externe | `npm run mcp-app:build` → `sidecar/sidecar/ui/run-results.html` |
| Ressource `ui://see-the-future/run-results` en `text/html;profile=mcp-app`, liée à `get_results` et `run_simulation` par `_meta.ui.resourceUri` | `sidecar/gateway_ui.py`, `sidecar/mcp_server.py` |
| Négociation : métadonnées `_meta.ui` et `resources/list` seulement pour une connexion dont l'`initialize` déclare `capabilities.extensions["io.modelcontextprotocol/ui"].mimeTypes` avec ce type ; sinon réponse texte seule | `declares_ui`, `McpServer._ui_connections` |
| Bandes mensuelles `cashFan` ajoutées au résultat des deux outils : `cash_p10/p50/p90` du moteur, mêmes que l'éventail du cockpit | `gateway_tools.figures` |
| Dialogue vue ↔ hôte (spécification MCP Apps 2026-01-26) : `ui/initialize`, `ui/notifications/initialized`, `tool-result`, `host-context-changed` (thème), `tool-cancelled`, `size-changed`, `ui/resource-teardown` ; aucun `tools/call` | `src/mcp-app/hostBridge.ts` |
| Thème clair et sombre suivant l'hôte ; « non disponible » / « non atteint » conservés ; tableau accessible de l'éventail | `RunResultsView.tsx` |
| CI : `npm run mcp-app:check` (document à jour, aucune URL externe, ≤ 150 kB gzip) | `.github/workflows/ci.yml` |

## Tests

- Interface : dialogue avec un hôte simulé (initialisation, thème, résultat,
  teardown, aucun appel d'outil), vue (graine, fourchettes, « non disponible »,
  « non atteint », éventail vide), document versionné autonome et sous budget.
- Sidecar : `_meta.ui` et ressources seulement pour un client déclarant
  l'extension, type MIME exigé, ressource inconnue, nettoyage à la
  déconnexion, serveur sans vue ; `cashFan` identique aux bandes du moteur ;
  vue embarquée déclarée par la passerelle.

## Écarts

- **Aucune directive CSP** n'est déclarée : l'hôte applique sa CSP par défaut
  (`connect-src 'none'`), ce qui interdit tout réseau à la vue.
- **Police** : seule Inter 400 (latin, woff2) est embarquée ; les chiffres
  utilisent la police à chasse fixe du système.
- **Revision MCP sans état (2026-07-28)** : la prise en charge de la vue est
  mémorisée par connexion depuis `initialize` ; un client qui ne l'envoie pas
  reçoit le repli texte.

- **Reproductibilité du document** : Linux et macOS produisent le même
  fichier octet pour octet ; le build Windows diffère. `mcp-app:check` compare
  donc le document sous Linux et macOS, et sous Windows vérifie seulement le
  fichier versionné (autonome, sous budget). En cas d'écart, le script affiche
  l'endroit où les deux documents divergent.

## Points ouverts

- Captures dans deux clients (Claude Desktop et un second hôte MCP Apps), et
  vérification visuelle « chiffres identiques au cockpit ».
