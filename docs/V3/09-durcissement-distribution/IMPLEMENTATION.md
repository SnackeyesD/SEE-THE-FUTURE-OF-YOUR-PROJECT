# Phase 09 — Notes d'implémentation

> État au 2026-12-18. Écarts et points ouverts par rapport au
> [`README.md`](README.md) de la phase.

## Livré

| Élément | Où |
|---|---|
| Modèle de menace rejoué, dix menaces, preuves et résultats | [`securite.md`](securite.md) |
| Tests de sécurité sidecar : projet piégé, refus et délai sans écriture pour les quatre outils (tables **et** fichiers), 1 500 messages MCP aléatoires | `sidecar/tests/test_gateway_security.py` |
| Tests de sécurité Rust : poignées de main malformées, aucun port TCP en écoute (Linux), jeton jamais formaté dans un journal | `src-tauri/src/gateway.rs` |
| Correctif : libellés d'événements et nom du scénario sous `userText` dans `get_project` | `gateway_tools._split_user_text` |
| Paquet `.mcpb` (manifeste `0.3`, serveur `binary`, `mcp` en argument, plateforme courante), archive zip écrite sans dépendance, testée en CI | `src-tauri/src/mcpb.rs` |
| Bouton « Installer dans Claude Desktop » (macOS, Windows) : construit le paquet dans le dossier de données, montre la commande exacte, puis l'ouvre ; le chemin n'est jamais fourni par l'interface | `McpbSection.tsx`, commandes `mcpb_prepare`, `mcpb_open` |
| Parcours par client à consigner et garanties automatiques | [`compatibilite.md`](compatibilite.md) |
| Politique de confidentialité §2 bis « Agents IA externes », règles V4 dans `CLAUDE.md`, section 4 bis de la checklist de release, guide utilisateur | `docs/legal`, `CLAUDE.md`, `docs/release/checklist.md`, `docs/guide-utilisateur.md` |

## Écarts

- **Scan des ports** : automatisé sous Linux (table `/proc/net/tcp*`) ; à
  faire à la main sous Windows et macOS (`netstat`, `lsof`).
- **`.mcpb` « construit en CI »** : la CI construit et vérifie un paquet de
  test ; le vrai paquet contient le chemin de l'exécutable installé et n'est
  donc construit que sur la machine de l'utilisateur.
- **Chemin absolu dans le manifeste** : non montré par la spécification MCPB,
  à confirmer dans Claude Desktop ; repli : la configuration JSON.

## Points ouverts (jalon D)

- Parcours des clients du lot B et conformité Inspector, consignés dans
  `compatibilite.md`.
- Installation réelle par `.mcpb` sur macOS et Windows, par un utilisateur
  sans aide.
- Scan des ports manuel sur Windows et macOS ; essai depuis un second compte.
