# ADR 0022 — Passerelle pour agents externes (MCP et CLI)

- **Statut** : accepté (plan V4 validé le 2026-12-17)
- **Date** : 2026-12-17
- **Contexte** : `docs/V3/V4-AGENTS.md`, plan V4 phase 01 ; complète l'ADR 0020

## Problème

Les utilisateurs travaillent de plus en plus avec un agent généraliste (Claude,
Codex, Gemini CLI…). Pour qu'un tel agent consulte ou pilote See The Future, il
faut une interface standard, sans ouvrir de port réseau, sans seconde écriture
dans la base SQLite et sans contourner les règles de calcul.

## Options étudiées

| Option | Pour | Contre |
|---|---|---|
| A. Serveur MCP autonome qui ouvre la base | Marche app fermée | Deux écrivains SQLite, permissions dupliquées, validation impossible dans l'app |
| B. Serveur MCP HTTP sur `127.0.0.1` dans l'app (modèle Figma) | Une seule source de vérité | Port local exposé aux pages web et autres programmes ; jeton à gérer côté client |
| C. Pont stdio + socket locale vers l'app ouverte | Tous les clients MCP savent lancer un serveur stdio ; aucun port ; une seule écriture | L'app doit être ouverte |
| D. CLI seule | Très économe en contexte | Rien pour les clients sans terminal ; pas de validation interactive |
| A2A, WebMCP, ACP, computer use | — | Autres besoins ou trop fragiles (voir plan V4 §1) |

## Décision

**C, complété par une CLI sur le même cœur.**

- L'exécutable de l'app accepte un mode sans fenêtre : `see-the-future mcp`
  (serveur MCP en stdio) et `see-the-future cli …` (alias `see`).
- Ce **pont** ne contient aucune logique : il s'authentifie par un jeton et
  relaie les messages vers une **socket locale** (socket Unix en `0600`, named
  pipe Windows limité à l'utilisateur) ouverte par l'application **seulement si
  la passerelle est activée**.
- Rust transmet les messages au sidecar ; la **passerelle** du sidecar porte le
  catalogue d'outils, les permissions, le journal et le nettoyage des réponses,
  et appelle les méthodes existantes sur le pool de workers (ADR 0020).
- Le catalogue est déclaratif et versionné ; les schémas d'entrée et de sortie
  dérivent de `packages/protocol`. La CLI et le serveur MCP exposent les mêmes
  outils.
- Révision MCP visée : `2026-07-28` (sans état). L'extension MCP Apps est
  optionnelle et négociée.

## Conséquences

- L'app doit être ouverte : le pont répond alors un message d'aide clair.
  Accepté, car c'est la condition d'une validation dans l'interface et d'un
  seul écrivain SQLite.
- Nouvelles méthodes IPC `gateway.*` (protocole `1.18.0`, puis `1.19.0` pour la
  validation).
- Le choix de bibliothèque MCP côté sidecar (SDK officiel ou sous-ensemble
  minimal) est tranché en phase 01 selon la taille ajoutée au sidecar.
- Aucun port TCP : un futur serveur MCP distant exigerait un nouvel ADR.
