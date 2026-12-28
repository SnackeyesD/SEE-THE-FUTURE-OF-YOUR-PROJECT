# See The Future — desktop

[English](README.md) · **Français**

Application desktop **local-first** de simulation de projets d'entreprise. On
décrit son projet (brief, hypothèses, événements), un **moteur Monte-Carlo
local** calcule des fourchettes P10/P50/P90 de profit et de trésorerie, et une
IA **au choix de l'utilisateur** (clé API personnelle ou modèle local) aide à
cadrer le projet et à expliquer les résultats. L'IA comprend et explique, mais
c'est le moteur qui calcule : aucun chiffre de simulation ne vient d'un LLM.

> **État** : pré-release [`v3.0.0-beta.2`](https://github.com/SnackeyesD/SEE-THE-FUTURE-OF-YOUR-PROJECT/releases/tag/v3.0.0-beta.2),
> code source sans installateur. Essais manuels faits sous Linux ; Windows et macOS sont
> couverts par les tests automatiques. Voir [`CHANGELOG.md`](CHANGELOG.md) pour les
> nouveautés et limites connues, et la
> [compatibilité des clients MCP](docs/V3/09-durcissement-distribution/compatibilite.md).

## Ce que fait l'application

- **Quatre modèles de calcul** : dépôt de revente, service (limité par la capacité),
  abonnement, production et restauration. Emprunt et paiements en retard sont
  facultatifs dans tous. L'IA en propose un et dit pourquoi ; vous décidez.
- **Cockpit interactif** : hypothèses, événements datés, éventail P10–P90,
  surface 2D, recherche d'objectif et vue 3D (avec un repli 2D).
- **Simulation reproductible** : drafts réactifs, puis runs finaux de 5 000
  tirages avec graine et version du moteur. Annulation possible, et seuls les
  runs finaux sont enregistrés.
- **Projets locaux** : SQLite, branches, versions nommées, archives `.simproj`.
  Quatre projets d'exemple sont importables (`data/examples`) : un dépôt de revente,
  un salon de coiffure, un logiciel par abonnement et un atelier de biscuits.
- **Assistant IA « bring your own AI »** :
  - fournisseurs possibles : OpenAI, Anthropic, Gemini, Mistral, DeepSeek,
    Groq, OpenRouter, Together, NVIDIA, Cloudflare Workers AI, tout service
    compatible OpenAI, ou un modèle local (Ollama, LM Studio, vLLM) ;
  - réponse affichée au fil de l'eau, bouton Annuler ;
  - outils validés par schéma ;
  - les clés restent dans le trousseau du système.
- **« D'où vient ce chiffre ? »** : provenance de chaque métrique et
  explication vérifiée numériquement. Hors ligne, un repli déterministe prend
  le relais.
- **Dossier de pitch** Markdown, PDF, Excel et PowerPoint, généré hors ligne depuis un run final,
  sans recalcul.
- **Agents externes (V4)** : Claude Code, Claude Desktop, Codex CLI, Gemini
  CLI, Cursor ou tout client MCP stdio consultent les projets, lancent des
  simulations et *proposent* des changements, que l'utilisateur valide dans
  l'application. Passerelle locale désactivée par défaut (socket `0600`, jeton
  du trousseau, aucun port réseau), 21 outils de lecture, de calcul et de
  proposition, commande `see` pour les agents avec terminal, Skill et vue MCP
  Apps. Voir [Connecter un agent IA](#connecter-un-agent-ia).
- **Acteurs simulés** : un agent peut jouer un client, un banquier et un concurrent.
  Leurs avis sont étiquetés « simulé » et ne changent aucune hypothèse.
- **Cinq langues** : anglais, espagnol, français, allemand et portugais du Brésil.
  Les traductions restent en « bêta » jusqu'à leur relecture par une personne native.
- **Hors ligne d'abord** : sans fournisseur IA, tout fonctionne (brief,
  simulation, résultats, exports, explication déterministe).

## Prérequis

| Outil | Version |
|---|---|
| Node.js | 22 LTS |
| npm | 11 |
| Python | 3.11+ |
| uv | 0.4+ |
| Rust | stable |

**Windows** : Visual Studio Build Tools (C++ et Windows SDK) et WebView2
(déjà présent sur Windows 10/11).

**Linux (Ubuntu, Pop!_OS)** : dépendances de Tauri 2 (WebKitGTK, GTK) et
en-têtes D-Bus pour le trousseau (Secret Service, GNOME Keyring) :

```bash
sudo apt install build-essential pkg-config libdbus-1-dev libgtk-3-dev \
  libwebkit2gtk-4.1-dev librsvg2-dev libayatana-appindicator3-dev \
  libssl-dev libxdo-dev patchelf
```

Le trousseau doit être déverrouillé : il stocke les clés API et le jeton de la
passerelle des agents externes.

**macOS** : Xcode Command Line Tools (`xcode-select --install`).

## Démarrage rapide

```bash
npm install
npm run sidecar:sync
npm run protocol:generate
npm run sandbox:sync
npm run dev
```

- `npm run dev` lance l'application complète : UI React, shell Rust (Tauri)
  et sidecar Python.
- `npm run dev:web` lance l'UI seule dans un navigateur. L'IPC Tauri n'y est
  pas disponible et un avertissement l'indique.
- `npm run sandbox:sync` copie Pyodide, `numpy` et `pandas` dans
  `apps/desktop/public/pyodide/`. Ce sont des fichiers locaux, ignorés par Git.

## Scripts utiles

| Commande | Rôle |
|---|---|
| `npm run dev` / `npm run dev:web` | Application complète / UI seule |
| `npm run build` / `npm run build:web` | Installateur desktop / build web |
| `npm test` | Tests UI (Vitest) et protocole |
| `npm run typecheck` | TypeScript strict |
| `npm run ui:check` | Garde-fous du design system (tokens, polices, styles morts) |
| `npm run protocol:generate` / `protocol:check` | Types TS et Python générés depuis le schéma / vérification |
| `npm run catalog:generate` / `catalog:check` | Catalogues d'événements et de modèles exportés depuis le moteur / vérification |
| `npm run mcp-app:build` / `mcp-app:check` | Vue MCP Apps autonome / vérification (à jour, sans URL externe, ≤ 150 kB gzip) |
| `npm run secrets:check` | Aucun secret dans les fichiers suivis |
| `npm run <paquet>:sync` / `:test` / `:lint` | Pour `sidecar`, `engine`, `providers`, `storage`, `agent`, `sandbox`, `benchmarks`, `reporting` |
| `npm run bench` | Bancs moteur, sidecar, IPC et UI (budgets dans [`docs/perf`](docs/perf)) |
| `npm run icons` | Régénère les icônes Tauri |

Côté Rust : `cargo clippy --all-targets -- -D warnings`, `cargo fmt --check`
et `cargo test` dans `apps/desktop/src-tauri`.

## Connecter un agent IA

1. Dans l'application : **Réglages → Agents externes → Activer**. La
   passerelle est désactivée par défaut, n'ouvre aucun port réseau et n'écoute
   que sur une socket locale réservée à l'utilisateur (jeton de 256 bits dans
   le trousseau). **L'application doit rester ouverte** : sinon le pont renvoie
   une erreur lisible et le code de sortie `3`.
2. Copier la ligne affichée pour votre agent, par exemple pour Claude Code :
   ```bash
   claude mcp add see-the-future -- "<chemin de l'exécutable>" mcp
   ```
   L'écran donne aussi la configuration Codex (`config.toml`) et la
   configuration JSON générique (Claude Desktop, Gemini CLI, Cursor, ou tout
   autre client MCP stdio). Ces lignes ne contiennent aucun secret.
3. Sur macOS et Windows, **Installer dans Claude Desktop** crée un paquet
   `.mcpb` local (sans secret) et l'ouvre dans Claude Desktop. Sous Linux,
   utiliser la ligne `claude mcp add` ou la configuration JSON.
4. Pour les agents qui ont un terminal, **Installer la commande see** crée un
   lien sans droits administrateur (`~/.local/bin/see` sur macOS et Linux,
   `%LOCALAPPDATA%\SeeTheFuture\bin` sur Windows). Exemples :
   `see help`, `see projects list`, `see results <projet>`,
   `see compare <projet> <runA> <runB>`. Hors terminal, la sortie JSON est
   identique au `structuredContent` de l'outil MCP. Le Skill
   [`skills/see-the-future/SKILL.md`](skills/see-the-future/SKILL.md) explique
   à l'agent quand et comment s'en servir ; le copier dans le dossier de
   Skills de l'agent.

Les 21 outils exposés couvrent la lecture (projets, scénarios, runs finaux,
résultats P10/P50/P90, provenance, benchmarks, modèles), le calcul
(simulations draft ou finales, comparaison, recherche d'objectif, sensibilité,
avec progression et annulation) et les propositions (hypothèses, événements,
création de projet, brief, avis simulés, export du dossier). La CLI et le serveur MCP partagent
le même catalogue, les mêmes permissions et le même journal.

Ce qui encadre les agents :
- **Validation** : toute écriture passe par une fenêtre de validation dans
  l'app (diff calculé par l'application, refus automatique après 2 minutes).
  Si l'utilisateur accepte, une branche « proposée par … » est créée sans
  changer la branche active ; s'il refuse, rien n'est écrit.
- **Permissions** : elles se règlent outil par outil (Autoriser, Demander,
  Refuser), avec « Rétablir ».
- **Journal** : il est local et ne garde jamais le contenu des appels.
- **Révocation** : un clic coupe tous les agents et fait tourner le jeton.
- **Graphiques** : les clients compatibles MCP Apps (Claude Desktop, par
  exemple) affichent l'éventail P10–P90 et les indicateurs dans la
  conversation, sans réseau ni recalcul.
- **Réponses filtrées** : clés, chemins et courriels sont retirés ; les textes
  saisis par l'utilisateur sont balisés comme données (`userText`).

Détails : [guide utilisateur §6](docs/guide-utilisateur.md), ADR
[0022](docs/adr/0022-passerelle-agents-externes.md) et
[0023](docs/adr/0023-securite-agents-externes.md), [modèle de menace et tests
de sécurité](docs/V3/09-durcissement-distribution/securite.md).

## Architecture

```
UI React ──invoke/events──▶ shell Rust (Tauri 2) ──JSON-RPC 2.0 (NDJSON, stdio)──▶ sidecar Python
                                   ▲                                                  │
   agent externe ── stdio MCP ─▶ see-the-future mcp / see ── socket locale + jeton ───┘
                                                                     moteur, stockage, agent, fournisseurs
```

- **Protocole** : il est défini une seule fois dans
  `packages/protocol/schema/messages.schema.json` (version courante `1.34.0`).
  Les types TypeScript et Python en sont générés.
- **Moteur** : il est le seul à produire des chiffres. Il dépend uniquement de
  numpy et pydantic, et ses tirages sont reproductibles par préfixe
  (ADR 0010).
- **Fournisseurs IA** : tous les appels passent par `packages/providers`.
- **Clés API** : elles ne sont stockées que dans le trousseau du système.
- **Passerelle des agents** : socket locale réservée à l'utilisateur (`0600`
  sur Unix, named pipe sur Windows), jeton de 256 bits dans le trousseau,
  aucun port TCP ; toute écriture passe par une validation dans l'app
  (ADR 0022, 0023).

## Structure

```
apps/desktop/                 Tauri 2 + UI React
  src/                        UI (écrans, cockpit, réglages, vue MCP Apps dans src/mcp-app)
  src-tauri/src/              shell Rust : supervision du sidecar, passerelle, pont MCP, CLI see
  src-tauri/sidecar/          sidecar Python (JSON-RPC, serveur MCP de la passerelle)
packages/protocol/            schéma unique → types TS et Python
packages/ui/                  design system « Ink & Signal » et dataviz (@see/ui/viz)
packages/engine/              moteur Monte-Carlo (sans dépendance UI ni réseau)
packages/storage/             SQLite, migrations, repositories, archives .simproj
packages/agent-core/          orchestration LLM, outils validés, permissions, traces
packages/providers/           adaptateurs des fournisseurs IA
packages/sandbox/             analyse et exécution isolée (Pyodide) des scripts générés
packages/benchmarks/          référentiels signés : chargement, vérification, lookup
packages/reporting/           dossier de pitch déterministe
data/benchmark-packs/         packs sourcés, schéma, clés publiques
data/examples/                projets d'exemple importables
skills/see-the-future/        Skill de la commande see
docs/                         ADR, guide utilisateur, plans V1 à V4, perf, release, légal
infra/scripts/                copie des assets Pyodide, génération des icônes
scripts/                      vérifications, bancs de performance
```

## Documentation

- [Guide utilisateur](docs/guide-utilisateur.md) ([anglais](docs/user-guide.en.md))
- [Décisions d'architecture (ADR 0001 à 0029)](docs/adr)
- Plans d'implémentation : [V1](docs/V1), [V3 — cockpit](docs/V2),
  [V4 — agents externes](docs/V3/README.md)
- [Sécurité de la passerelle](docs/V3/09-durcissement-distribution/securite.md)
  et [compatibilité des clients MCP](docs/V3/09-durcissement-distribution/compatibilite.md)
- [Performance](docs/perf), [publication et rollback](docs/release),
  [confidentialité et CGU provisoires](docs/legal)
- [Journal des modifications](CHANGELOG.md), [architecture desktop](ARCHITECTURE-DESKTOP.md)
- Contribuer : [`CONTRIBUTING.md`](CONTRIBUTING.md) (en anglais)
- Règles du dépôt pour les contributeurs et les agents : [`CLAUDE.md`](CLAUDE.md)

## Dépannage

| Symptôme | Action |
|---|---|
| Bandeau « Moteur local arrêté » | Il redémarre seul. Sinon : `npm run sidecar:sync`, vérifier `apps/desktop/src-tauri/sidecar/.venv` (ou définir `SIDECAR_PYTHON`), puis exporter le diagnostic |
| La clé API disparaît au redémarrage | Déverrouiller le trousseau. Vérifier les backends de `keyring` avec `cargo tree --manifest-path apps/desktop/src-tauri/Cargo.toml -e features -i keyring` |
| `protocol:check` ou `mcp-app:check` échoue | Lancer `npm run protocol:generate` ou `npm run mcp-app:build`, puis committer les fichiers générés |
| L'agent ne se connecte pas | Ouvrir l'application et activer Réglages → Agents externes (code de sortie 3 sinon) |
| La passerelle ne s'active pas | Déverrouiller le trousseau Secret Service (GNOME Keyring), puis réessayer ; le détail est dans le journal technique |
| `see` lance une visionneuse au lieu de la CLI | `/usr/bin/see` (run-mailcap) masque le lien : vérifier que `~/.local/bin` précède `/usr/bin` dans le `PATH`, puis `which see` |
| Tauri ne compile pas sous Linux | Installer les paquets système de la section Prérequis (WebKitGTK, GTK, D-Bus, etc.) |
| Rust ne compile pas sous Windows | Vérifier Visual Studio Build Tools (C++ et Windows SDK) |

Journal technique : `desktop.log` dans le dossier de logs de l'application.
Il est nettoyé des clés et inclus dans l'export de diagnostic.

## Licence

MIT.
