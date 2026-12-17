# V4 : See The Future pilotable par des agents IA

Spécification produit. Elle prolonge la V3 (cockpit, voir `docs/V2/`) sans en
changer les règles.

> **Objectif** : permettre à un agent IA que l'utilisateur possède déjà (Claude,
> Codex, Gemini CLI, Cursor…) de **consulter, simuler et proposer des
> modifications** dans See The Future, sans que l'agent ne devienne une source de
> chiffres et sans que l'utilisateur perde la main sur ses données.

---

## 0. Consignes de départ

1. Commencer par l'audit de la phase 01 : les noms de méthodes, d'outils et de
   fichiers cités ici sont des **intentions** à confronter au code.
2. Ne rien réécrire de ce qui fonctionne : la passerelle **réutilise** les
   méthodes du sidecar et le modèle de permissions de `agent-core`.
3. Livrer par tranches verticales utilisables (voir §9).
4. Toutes les règles de `CLAUDE.md` s'appliquent ; le §10 en ajoute.

## 1. Contexte

La V3 est complète côté utilisateur : cockpit, branches, versions, provenance,
agent d'entretien interne, fournisseurs BYOK dont Cloudflare Workers AI. Mais un
utilisateur qui travaille déjà avec un agent généraliste doit recopier ses
chiffres à la main pour en discuter avec lui.

Recherche menée le 2026-12-17 (sources dans
[`PLAN-IMPLEMENTATION-V4.md`](PLAN-IMPLEMENTATION-V4.md) §1) :

- **MCP** est le standard d'accès des agents aux logiciels. La révision
  `2026-07-28` le rend sans état, sort les opérations longues (Tasks) dans une
  extension et renforce l'autorisation. L'extension **MCP Apps** (stable depuis
  le 2026-01-26) permet à un outil de renvoyer une interface HTML affichée dans
  la conversation.
- **CLI + Agent Skills** (`SKILL.md`, standard ouvert lu par Claude Code, Codex,
  Gemini CLI, Cursor, Copilot…) est l'alternative la moins coûteuse en contexte
  quand l'agent dispose d'un terminal.
- Les apps de bureau qui s'ouvrent aux agents (Figma, Xcode, JetBrains, Bear,
  DEVONthink…) embarquent un **serveur MCP local activable dans les réglages**.
- **A2A**, **WebMCP** et **ACP** visent d'autres besoins (agent à agent, sites
  web, agent intégré à un éditeur) ; le *computer use* fonctionne sans
  développement mais reste lent et fragile.

## 2. Principes

- **Le moteur calcule, l'agent externe raconte.** Chaque chiffre renvoyé vient
  du moteur, avec sa fourchette, sa graine et sa version de moteur. Aucun outil
  n'accepte un chiffre « calculé » par l'agent comme résultat.
- **L'utilisateur garde la main.** La passerelle est **désactivée par défaut**.
  Toute écriture est validée **dans l'application**, pas seulement par l'agent.
- **Réversible par construction.** Un agent n'écrit jamais sur la branche
  active : il propose dans une **branche dédiée** que l'utilisateur adopte,
  compare ou archive.
- **Local et hors ligne.** Aucun port réseau ouvert, aucun service cloud. La
  passerelle marche sans fournisseur IA configuré.
- **Un seul cœur d'outils**, deux portes : MCP et CLI.
- **Rien d'intime ne sort.** Ni clé, ni chemin, ni contenu de conversation de
  l'agent interne, ni projet entier.

## 3. Périmètre

**Inclus**

- Passerelle locale entre un agent externe et l'application ouverte.
- Serveur MCP en stdio, lancé par l'agent, relayé vers l'application.
- Catalogue d'outils : lecture, simulation et analyse, propositions
  d'écriture validées.
- Écran de réglages « Agents externes » : activation, ligne de configuration à
  copier, permissions par outil, journal, révocation.
- CLI `see` sur le même cœur, avec un `SKILL.md`.
- Graphique en éventail renvoyé via MCP Apps (coupable en premier).
- Paquet `.mcpb` pour l'installation en un clic dans Claude Desktop.

**Exclu**

- Serveur MCP distant, comptes, OAuth, multi-utilisateur.
- Port TCP local, même sur `127.0.0.1`.
- Suppression de projet, de branche ou de version par un agent.
- Accès d'un agent externe aux clés, profils et budgets des fournisseurs.
- Appel de `simulation.explain` ou de l'agent interne par un agent externe
  (cela consommerait le quota payant de l'utilisateur à son insu).
- A2A, WebMCP, ACP.

## 4. Architecture cible

```
Agent externe (Claude, Codex…)
   │  MCP stdio  ou  CLI `see`
   ▼
Pont `see-the-future mcp|cli`   ← même exécutable que l'app, mode sans fenêtre
   │  socket locale (Unix / named pipe) + jeton
   ▼
Application ouverte : Rust ─▶ sidecar Python
                              └─ passerelle : catalogue d'outils,
                                 permissions, journal, nettoyage
                              └─ méthodes existantes (project.*, simulation.*…)
```

- Le **pont** ne contient aucune logique métier : il relaie des messages et
  s'arrête si l'application est fermée, avec un message clair.
- La **passerelle** vit dans le sidecar, à côté des méthodes qu'elle appelle :
  une seule écriture SQLite, celle de l'application, et une seule source de
  vérité pour les permissions.
- Les demandes de validation s'affichent **dans l'application**. L'elicitation
  MCP n'est utilisée qu'en complément, et l'absence de réponse vaut refus.

Détail et alternatives écartées : ADR 0022 et 0023.

## 5. Catalogue d'outils

Noms courts, verbes en anglais (convention des clients MCP), descriptions en
français. Chaque outil porte ses annotations MCP (`readOnlyHint`,
`destructiveHint`, `idempotentHint`), mais la décision appartient toujours à la
passerelle.

### 5.1 Lecture (autorisées par défaut une fois la passerelle activée)

| Outil | Rôle | Méthodes réutilisées |
|---|---|---|
| `list_projects` | Projets actifs : identifiant, nom, date | `project.list` |
| `get_project` | Brief, branche active, hypothèses, événements | `project.open`, `project.scenario.get` |
| `list_scenarios` | Branches et versions nommées | `project.scenario.list`, `project.version.list` |
| `list_runs` | Runs finaux persistés, graine, version de moteur | `project.run.list` |
| `get_results` | Métriques P10/P50/P90 et probabilités d'un run final | `project.run.list`, payload de run |
| `get_provenance` | « D'où vient ce chiffre ? » pour une métrique | `simulation.provenance` |
| `lookup_benchmark` | Référentiel sourcé pour un secteur | `benchmark.lookup` |
| `list_templates` | Projets d'exemple disponibles | `template.list` |

### 5.2 Simulation et analyse (autorisées par défaut, bornées)

| Outil | Rôle | Bornes |
|---|---|---|
| `run_simulation` | Run `draft` ou `final` d'une branche | `final` persisté, `draft` jamais |
| `compare_runs` | Comparaison de deux runs finaux | Avertit si graine ou moteur diffèrent |
| `goal_seek` | Recherche d'objectif mono-levier | Budget d'évaluations du moteur |
| `sensitivity` | Surface ou tornado | Grille par défaut 15×15 × 200 runs |

Opérations longues : progression MCP et annulation ; l'extension Tasks est
évaluée en phase 01.

### 5.3 Propositions d'écriture (validation obligatoire dans l'app)

| Outil | Rôle | Effet |
|---|---|---|
| `propose_hypotheses` | Modifier des hypothèses | Nouvelle branche `agent/<client>/<date>` |
| `propose_events` | Ajouter ou modifier des événements | Idem |
| `create_project_from_template` | Créer un projet d'exemple | Nouveau projet |
| `export_report` | Dossier Markdown ou PDF d'un run final | Fichier choisi par l'utilisateur dans l'app |

Aucun outil de suppression, de restauration de version ou de changement de
branche active.

### 5.4 Forme des réponses

- `structuredContent` conforme au schéma de sortie de l'outil, plus un court
  texte qui rappelle : « chiffres issus du moteur, fourchette P10–P90, graine
  `…`, moteur `…` ».
- « non disponible » ou « non atteint » plutôt que `0`.
- Identifiants opaques ; jamais de chemin de fichier.

## 6. Permissions, validation et journal

- Trois niveaux par outil et par client : `allow`, `ask`, `deny`, sur le modèle
  de `agent_core.permissions`. Les annotations déclarées par un client ne
  peuvent jamais assouplir une règle.
- Valeurs par défaut : lecture et simulation `allow` ; propositions `ask` ;
  tout le reste n'existe pas.
- Une demande `ask` ouvre une fenêtre dans l'app : client, outil, résumé lisible
  du changement, boutons « Accepter » et « Refuser ». Sans réponse en 2 minutes :
  refus.
- Chaque appel est journalisé : horodatage, client déclaré, outil, décision,
  durée, code d'erreur. Jamais les arguments bruts ni les résultats.
- Révocation : régénérer le jeton coupe tous les clients connectés.
- Limites : 60 appels par minute par client ; une simulation `final` à la fois.

## 7. Expérience utilisateur

- Réglages → **Agents externes** : interrupteur, état (« 1 agent connecté »),
  ligne de configuration à copier pour Claude Code, Codex, Gemini CLI et Claude
  Desktop, bouton « Installer dans Claude Desktop » (`.mcpb`), permissions par
  outil, journal, bouton « Révoquer l'accès ».
- Pendant un appel : un indicateur discret « Un agent consulte vos projets ».
- Une branche créée par un agent est badgée et apparaît dans la comparaison.
- Le guide utilisateur gagne une section de deux écrans au plus.

## 8. Sécurité et vie privée

- Pas de port réseau : socket de domaine Unix en `0600` ou named pipe Windows
  limité à l'utilisateur courant.
- Jeton aléatoire de 256 bits, stocké dans le trousseau, comparé en temps
  constant. Le pont le lit au démarrage ; il n'apparaît jamais dans un log.
- Le pont ne reçoit ni l'environnement complet ni les clés des fournisseurs.
- Les descriptions d'outils sont figées dans le code : un projet ne peut pas
  injecter d'instructions dans les métadonnées d'outil. Les textes saisis par
  l'utilisateur renvoyés à l'agent sont balisés comme données.
- La politique de confidentialité décrit ce qu'un agent externe peut lire, et
  rappelle que l'agent l'envoie ensuite à **son** fournisseur.

## 9. Tranches livrables

| Tranche | Contenu | Utilisable par |
|---|---|---|
| A — Lecture | Pont, passerelle, outils §5.1, réglages minimaux | Claude Code, Codex |
| B — Pilotage | Outils §5.2, progression, annulation | Idem |
| C — Propositions | Outils §5.3, validation dans l'app, journal | Idem |
| D — CLI et Skill | `see`, `SKILL.md` | Tout agent avec terminal |
| E — Distribution | `.mcpb`, MCP Apps, documentation | Claude Desktop et autres clients |

## 10. Règles ajoutées à `CLAUDE.md` en fin de V4

- La passerelle agents est désactivée par défaut ; aucun port TCP.
- Un agent externe n'écrit que dans une branche `agent/…`, après validation
  dans l'app ; jamais de suppression.
- Tout outil externe est déclaré dans le catalogue de la passerelle ; son
  schéma d'entrée dérive de `packages/protocol`.
- Aucune réponse d'outil ne contient de clé, de chemin ou de projet entier.

## 11. Définition de terminé

- Un utilisateur active la passerelle, colle une ligne dans Claude Code ou Codex
  et obtient la liste de ses projets en moins de 2 minutes.
- Un agent lance un run final, lit P10/P50/P90 et cite la graine.
- Une proposition d'hypothèses crée une branche après validation, et un refus
  ne laisse aucune trace en base.
- Application fermée : message clair, aucun blocage de l'agent.
- Tests de sécurité verts (§8) ; politique de confidentialité à jour.
