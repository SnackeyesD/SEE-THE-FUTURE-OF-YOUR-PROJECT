# Compatibilité des clients MCP

> État au 2026-12-25. Révision MCP visée : `2026-07-28` (acceptée aussi :
> `2025-11-25`). Transport : stdio (`see-the-future mcp`).

## Garanties testées automatiquement

| Point | Test |
|---|---|
| `initialize`, négociation de version, `tools/list`, `tools/call` | tests `test_gateway.py`, test Rust de bout en bout avec le vrai sidecar |
| Progression (`notifications/progress`) et annulation (`notifications/cancelled`) | `test_gateway_compute.py`, test Rust de bout en bout |
| Application fermée : erreur JSON-RPC lisible, code de sortie 3 | test du binaire (phase 02), CLI (phase 07) |
| MCP Apps : `_meta.ui` seulement si l'extension est déclarée | `test_ui_metadata_only_for_clients_declaring_mcp_apps` |
| CLI `see` : même résultat que MCP | test de parité (phase 07) |

## Parcours par client (à consigner)

Légende : ✅ vérifié, ❌ échec, ⏳ à faire. Indiquer la version du client et
de l'OS.

| Client | Installation | Connexion | Lecture | Simulation | Proposition | Annulation | Vue MCP Apps | Version, OS, date |
|---|---|---|---|---|---|---|---|---|
| Claude Code | JSON `mcpServers` (`--mcp-config`) | ✅ | ✅ | ✅ | ✅ accord, refus, délai, parcours | ⏳ | — | 2.1.358, Linux, 2026-12-25 |
| OpenCode | `opencode.json` (`mcp`, type `local`) | ✅ | ✅ | ✅ | ✅ accord | ⏳ | — | 2.6.7, Linux, 2026-12-24 |
| Claude Desktop | paquet `.mcpb` (macOS, Windows) ou JSON | ⏳ | ⏳ | ⏳ | ⏳ | ⏳ | ⏳ | |
| Codex CLI | `config.toml` | ⏳ | ⏳ | ⏳ | ⏳ | ⏳ | — | |
| Gemini CLI | `settings.json` (JSON `mcpServers`) | ⏳ | ⏳ | ⏳ | ⏳ | ⏳ | — | |
| Cursor | JSON `mcpServers` | ⏳ | ⏳ | — | — | — | — | |
| GitHub Copilot (VS Code) | JSON `servers` | ⏳ | ⏳ | — | — | — | — | |
| Inspector MCP | `npx @modelcontextprotocol/inspector` | ✅ | ✅ | ✅ | ⏳ | ⏳ | ⏳ | 2.20.0 (`--cli`), Linux, 2026-12-25 |

## Points connus

- **Claude Desktop** n'existe que sur macOS et Windows : le bouton
  « Installer dans Claude Desktop » n'apparaît pas sous Linux.
- **Paquet `.mcpb`** : `server.type = "binary"` avec un chemin absolu vers
  l'exécutable installé. La spécification MCPB ne montre que des chemins
  internes au paquet ; l'acceptation d'un chemin absolu externe est à
  confirmer dans Claude Desktop (sinon, repli sur la configuration JSON).
- **Révision sans état `2026-07-28`** : confirmée avec Claude Code et OpenCode,
  qui l'utilisent sans `initialize`. Version, nom du client et capacités sont
  dans `_meta` (`io.modelcontextprotocol/protocolVersion`, `clientInfo`,
  `clientCapabilities`). Chaque résultat doit porter `resultType` (et `ttlMs`,
  `cacheScope` pour les listes) : OpenCode refuse le serveur sinon.
- **Rafraîchissement** : corrigé en phase 10, vérifié dans l'application réelle
  (Linux, 2026-12-24).
- **Environnement réduit** (Linux) : l'Inspector lance le pont sans
  `DBUS_SESSION_BUS_ADDRESS` ; le trousseau était injoignable et le pont annonçait à tort
  l'application fermée. Corrigé en phase 24 : l'adresse standard est retrouvée si
  `/run/user/<uid>` est privé et appartient à l'utilisateur.
- **Annulation** : vérifiée par le vrai pont avec un client scripté (2026-12-25) : aucune
  réponse, rien d'enregistré, l'appel suivant passe. Reste à faire depuis chaque client.
- **Copilot** : la configuration VS Code utilise la clé `servers` (et non
  `mcpServers`) ; la ligne JSON affichée doit être adaptée.
