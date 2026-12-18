# Phase 07 — Notes d'implémentation

> État au 2026-12-18. Écarts et points ouverts par rapport au
> [`README.md`](README.md) de la phase.

## Livré

| Élément | Où |
|---|---|
| Mode `cli` de l'exécutable ; lancé sous le nom `see` (lien), il passe directement en CLI | `src-tauri/src/main.rs`, `cli.rs` |
| Une commande par outil du catalogue (16), plus `see tools`, `see call <outil>` et `see help <commande>` | `cli::COMMANDS` |
| Arguments typés d'après le `inputSchema` de l'outil lu par `tools/list` : mêmes noms (`--project-id` ou `--projectId`), objets `clé:min:max`, `--set clé=valeur`, `--args '<json>'` | `cli::build_arguments` |
| JSON (le `structuredContent` de l'outil) quand stdout n'est pas un terminal, résumé texte sinon ; `--json` / `--text` | `cli::parse`, `cli::render` |
| Codes de sortie `0`, `2`, `3`, `4`, `5` ; messages en français sur stderr ; progression sur stderr si c'est un terminal | `cli.rs` |
| Code d'erreur stable dans les résultats d'outil en erreur (`structuredContent.error.code` : `denied`, `refused`, `invalid_arguments`, `rate_limited`, `too_large`, `failed`, `internal`) | `sidecar/mcp_server.py` |
| Installation sans élévation : lien `~/.local/bin/see` (macOS, Linux), lanceur `%LOCALAPPDATA%\SeeTheFuture\bin\see.cmd` (Windows) ; jamais d'écrasement d'un fichier étranger ; retrait réversible | `cli::install`, commandes `cli_status`, `cli_install`, `cli_uninstall` |
| `skills/see-the-future/SKILL.md` (format Agent Skills), embarqué dans l'exécutable et affiché dans les réglages | `cli::SKILL`, `CliSection.tsx` |

## Tests

- Rust : analyse de la ligne de commande, typage par schéma, erreurs d'usage,
  correspondance des codes, installation (idempotente, jamais sur un fichier
  étranger), Skill embarqué.
- Rust de bout en bout avec le vrai sidecar : **parité CLI / MCP**
  (`see projects list` = `structuredContent` de `list_projects`), option
  inconnue → code 2, outil `deny` → code 4.
- Binaire : application fermée → code 3 et message d'aide.
- Sidecar : code d'erreur stable dans les résultats d'outil.
- Interface : installation, rappel du `PATH`, fichier étranger, Skill.

## Écarts

- **Windows** : pas de modification automatique du `PATH` (registre) ;
  l'écran affiche le dossier à ajouter. Le lanceur `.cmd` attache la console
  parente pour que la sortie s'affiche malgré le sous-système fenêtré.
- **Catalogue lu à chaque appel** : la CLI demande `tools/list` avant chaque
  commande (un aller-retour local de plus), pour ne jamais diverger du serveur.
- **Le Skill se copie à la main** dans le dossier de Skills de l'agent ;
  l'application n'écrit pas dans la configuration des agents.

## Points ouverts

- Essais du Skill avec Claude Code, Codex et Gemini CLI, dont le critère
  « compare mes deux derniers runs du projet X » avec Codex.
- Vérification sous Windows (lanceur, console, codes de sortie) par la CI puis
  sur une machine réelle.
