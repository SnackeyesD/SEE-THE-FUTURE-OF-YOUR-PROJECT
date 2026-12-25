# Phase 02 — Notes d'implémentation

> État au 2026-12-17. Écarts et points ouverts par rapport au
> [`README.md`](README.md) de la phase.

## Livré

| Élément | Où |
|---|---|
| Pont `see-the-future mcp` (stdio ↔ socket, message d'aide, codes de sortie 3 et 4) | `apps/desktop/src-tauri/src/bridge.rs`, `main.rs` |
| Socket locale (Unix `0600`, named pipe Windows avec SDDL propriétaire + système), jeton de 256 bits dans le trousseau, comparaison en temps constant, révocation par époque | `apps/desktop/src-tauri/src/gateway.rs` |
| Commandes Tauri `gateway_status`, `gateway_set_enabled`, `gateway_revoke` ; réouverture au démarrage si activée | `apps/desktop/src-tauri/src/lib.rs` |
| Sous-ensemble MCP : `initialize` (versions `2025-06-18`, `2025-11-25`), `server/discover` et version par requête (`2026-07-28`), `ping`, `tools/list`, `tools/call`, permissions qui ne s'assouplissent jamais, journal en mémoire sans arguments | `sidecar/mcp_server.py` |
| Réglages `gateway.json` (désactivé par défaut), méthodes `gateway.*` sur le pool de workers | `sidecar/gateway_service.py`, `rpc.py` |
| Protocole `1.18.0` | `packages/protocol` |
| Panneau minimal « Agents externes » : activation, état, lignes de configuration sans secret, révocation | `apps/desktop/src/components/ExternalAgentsPanel.tsx` |

## Tests

- Rust : jeton, comparaison, lignes trop longues, poignée de main valide et
  refusée, rotation du jeton, arrêt de l'écoute, et un test de bout en bout
  avec le vrai sidecar (`initialize` puis `tools/list`).
- Sidecar : 16 tests (négociation, versions, notifications, outils,
  permissions, erreurs sans détail interne, réglages, RPC).
- Interface : 4 tests du panneau.
- Manuel : `see-the-future mcp` application fermée → message d'aide sur chaque
  requête, code 3.

## Écarts

- **Messages relayés séquentiellement par connexion.** Suffisant tant que les
  outils répondent vite ; la progression et l'annulation (phase 04) exigeront
  des notifications sortantes `gateway.*` routées par connexion.
- **Champ de version `2026-07-28`** : la passerelle accepte toute clé de
  `_meta` qui finit par `protocolVersion`. Forme exacte à confirmer avec
  l'Inspector MCP (phase 09).
- **Journal en mémoire** (200 entrées) jusqu'à la migration `0008`.

## Points ouverts

- ACL du named pipe et stdio en sous-système GUI : à vérifier sur VM Windows.
- Connexion réelle avec Claude Code et Codex : à faire par l'utilisateur
  (catalogue encore vide).
