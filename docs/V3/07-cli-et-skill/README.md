# Phase 07 — CLI & Skill

> **Objectif** : offrir aux agents qui ont un terminal une commande `see` sobre
> en contexte, branchée sur le même cœur que le serveur MCP, avec un
> `SKILL.md` qui leur explique quand et comment s'en servir.

**Références** : `V4-AGENTS.md` §3, §9 ; plan maître §1 (R4, R5).
**Dépend de** : 03 (04 et 05 pour les commandes correspondantes).
**Débloque** : 09.
**Profil** : intermédiaire Rust ; 3–4 jours.

---

## 1. Contexte

Claude Code, Codex et Gemini CLI exécutent des commandes shell. Une CLI bien
conçue leur coûte moins de contexte qu'un catalogue MCP chargé d'avance, et sert
aussi aux scripts de l'utilisateur.

## 2. Périmètre

**Inclus** : mode `cli` de l'exécutable (alias `see`), sortie JSON, codes de
sortie, aide détaillée, `SKILL.md`.

**Exclu** : toute logique propre à la CLI ; elle appelle les outils de la
passerelle par le même pont.

## 3. Livrables

- [ ] `see projects list`, `see project show`, `see runs list`, `see results`,
      `see provenance`, `see simulate`, `see compare`, `see goal-seek`,
      `see propose hypotheses` (selon les phases livrées).
- [ ] `--json` par défaut quand stdout n'est pas un terminal.
- [ ] `skills/see-the-future/SKILL.md` livré avec l'app et copiable depuis les
      réglages.
- [ ] Tests Rust.

## 4. Tâches détaillées

### Lot A — Commandes

- [ ] Une commande par outil du catalogue ; mêmes noms d'arguments.
- [ ] Codes de sortie : `0` succès, `2` usage, `3` app fermée ou passerelle
      désactivée, `4` refusé, `5` erreur du moteur.
- [ ] Messages d'erreur sur stderr, en français, avec l'action à faire.

### Lot B — Installation

- [ ] Lien `see` proposé dans les réglages (macOS/Linux : `~/.local/bin` ;
      Windows : ajout au `PATH` utilisateur), jamais d'élévation de droits.

### Lot C — Skill

- [ ] `SKILL.md` au format ouvert Agent Skills : description courte, quand
      l'utiliser, commandes clés, règles (« ne jamais calculer soi-même un
      chiffre de simulation ; citer la graine et la fourchette »).
- [ ] Vérifier la lecture par Claude Code, Codex et Gemini CLI.

## 5. Critères d'acceptation

- [ ] Codex, avec le Skill, répond à « compare mes deux derniers runs du projet
      X » en utilisant `see compare`.
- [ ] Sortie JSON identique au `structuredContent` de l'outil MCP.
- [ ] App fermée : code `3` et message d'aide.

## 6. Tests

| Test | Attendu |
|---|---|
| `see projects list --json` | JSON valide, schéma du catalogue |
| App fermée | Code 3 |
| Permission `deny` | Code 4 |
| Argument inconnu | Code 2, aide |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Divergence CLI / MCP | Même catalogue, test de parité |
| `PATH` modifié sans accord | Proposition explicite, réversible |

## 8. Definition of Done

- [ ] Tests verts ; test de parité CLI/MCP.
- [ ] `SKILL.md` relu et testé avec trois agents.
