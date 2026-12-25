# Phase 06 — Notes d'implémentation

> État au 2026-12-18. Écarts et points ouverts par rapport au
> [`README.md`](README.md) de la phase.

## Livré

| Élément | Où |
|---|---|
| Décision par outil pour tous les agents (client `*`), « Demander » réservé aux outils validables, « Rétablir » | `PermissionTable.tsx`, `gateway.tools`, `gateway.permission.set`, `gateway.permission.reset` |
| Ordre d'application : exception du client, puis règle commune, puis défaut du catalogue ; un outil `deny` par défaut ne peut pas être activé | `GatewayPermissionRepository.resolve`, `gateway_service.permission_set` |
| Exceptions « Toujours autoriser » révocables (phase 05) | `ExternalAgentsPanel.tsx` |
| Journal : 100 derniers appels, filtre par agent, « Vider le journal » confirmé ; ni arguments ni résultats | `GatewayJournal.tsx`, `gateway.journal.list`, `gateway.journal.clear` |
| Noms des agents connectés dans l'état (« 1 agent connecté (Claude Code) ») et événement `gateway:connections` à chaque connexion ou déconnexion | `src-tauri/src/gateway.rs`, `lib.rs` |
| Indicateur « Un agent consulte vos projets » dans l'en-tête | `AgentActivityBadge.tsx` |
| Configuration Codex (`config.toml`), en plus de Claude Code et du JSON (Claude Desktop, Gemini CLI, Cursor) | `ExternalAgentsPanel.tsx` |
| « Révoquer l'accès » en deux temps (confirmation) | idem |
| Erreur de démarrage de la passerelle traduite | `lib/errors.ts` |
| Guide : « Connecter un agent IA » et ligne de dépannage | `docs/guide-utilisateur.md` §6 |

## Tests

- Sidecar (`tests/test_gateway_settings.py`, 4 tests) : catalogue et défauts,
  effet immédiat d'une règle sur l'appel suivant (commune, exception,
  rétablissement), règles invalides refusées, journal sans arguments,
  filtrable et effaçable.
- Storage : résolution client → commune → défaut, filtre et effacement du
  journal.
- Rust : noms des agents connectés.
- Interface : tableau des permissions, rétablissement, journal (filtre,
  confirmation), indicateur (apparition et disparition), configuration Codex,
  révocation confirmée.

## Écarts

- **Indicateur** : il s'affiche tant qu'un agent est **connecté**, pas
  seulement pendant un appel ; un appel dure rarement plus d'une seconde.
- **Protocole** : les méthodes de la phase s'ajoutent à `1.19.0`, non publié.
- **Gemini CLI** : la configuration JSON `mcpServers` couvre son fichier
  `settings.json` ; pas de commande d'installation dédiée.

## Points ouverts

- Test d'utilisabilité avec 3 personnes (connexion de Claude Code en moins de
  2 minutes), à consigner ici.
- Relecture des libellés, navigation clavier et contraste avec le guide UI.
