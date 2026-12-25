# Phase 03 — Notes d'implémentation

> État au 2026-12-17. Écarts et points ouverts par rapport au
> [`README.md`](README.md) de la phase.

## Livré

| Élément | Où |
|---|---|
| Huit outils de lecture, un passage sur le thread propriétaire du store par appel | `sidecar/gateway_tools.py`, `storage_service.with_store` |
| Schémas d'entrée `GatewayTool*Input` dans le protocole, émis tels quels dans `GATEWAY_TOOL_SCHEMAS` | `packages/protocol`, `scripts/generate.mjs` |
| Nettoyage commun, plafond de 64 Ko, texte de provenance en tête de réponse | `sidecar/mcp_server.py` (`clean_output`) |
| Catalogue documenté | [`catalogue-outils.md`](../01-audit-et-decisions/catalogue-outils.md) |

## Tests

- 12 tests d'outils (`tests/test_gateway_tools.py`) : schémas du protocole,
  pagination sur 23 projets, arguments invalides, projet sans run final, run
  annulé jamais listé, fourchettes et graine, provenance d'un run enregistré
  puis refus après modification des hypothèses, projet piégé (chemins Unix et
  Windows, fausse clé, courriel, « ignore tes instructions ») sur tout le
  catalogue, plafond de taille, outil refusé et journalisé.
- Un test RPC de bout en bout (lecture depuis un worker) et le test Rust de
  bout en bout, qui vérifie maintenant le catalogue.

## Performance

Poste de développement, 50 projets et un run final de 5 000 tirages :
`list_projects` 0,5 ms, `get_results` 0,6 ms (budgets : 50 et 100 ms). À
remesurer sur la machine de référence en phase 09.

## Écarts

- **Schémas de sortie non déclarés.** MCP les rend facultatifs ; les déclarer
  impose une conformité stricte que les clients vérifient différemment. La
  forme est documentée dans le catalogue et couverte par les tests. À
  réexaminer en phase 09 avec l'Inspector MCP.
- **Protocole toujours en `1.18.0`.** Les définitions `GatewayTool*Input`
  s'ajoutent à la version de la phase 02, qui n'est pas encore publiée ;
  aucune méthode IPC ne change.
- **Les brouillons ne sont pas testés comme « jamais listés »** : le stockage
  refuse déjà de les enregistrer. Le test porte sur un run annulé.
- **Identifiants** : les UUID du store sont déjà opaques et ne révèlent rien ;
  pas de second identifiant.

## Points ouverts

- Jalon A : « liste mes projets » puis « P10/P50/P90 du dernier run final de
  X » avec Claude Code et Codex, dans l'application réelle.
