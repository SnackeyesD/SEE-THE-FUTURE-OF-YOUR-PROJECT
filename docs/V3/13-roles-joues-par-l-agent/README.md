# Phase 13 — Rôles joués par l'agent

> **Objectif** : l'agent de l'utilisateur mène l'entretien, modélise et explique, sans clé API dans l'application.

**Références** : [`PLAN-V4.1-V4.2.md`](../PLAN-V4.1-V4.2.md) ; [ADR 0025](../../adr/0025-roles-et-acteurs-externes.md).
**Dépend de** : 11, 12.
**Débloque** : 14, 15.
**Profil** : senior Python ; 2–3 jours.

---

## 1. Contexte

L'application a ses consignes de rôle (`agent_core.roles`), réservées à son agent
interne. Un agent externe travaille aujourd'hui sans elles.

## 2. Périmètre

**Inclus** : rôles interviewer, modélisateur et narrateur ; prompts MCP ; équivalent pour la CLI.

**Exclu** : appel de l'agent interne ; rôle codeur ; envoi du projet dans la consigne.

## 3. Livrables

- [x] Consignes externes dérivées de `agent_core.roles`.
- [x] `prompts/list` et `prompts/get`.
- [x] Outil de lecture `get_role_guide`, pour les clients sans prompts.

## 4. Tâches détaillées

### Lot A — Consignes

- [x] Version des consignes dans la réponse.
- [x] Noms d'outils de la passerelle, pas ceux de l'agent interne.
- [x] Aucune donnée de projet dans la consigne : l'agent la lit par les outils.

### Lot B — Exposition

- [x] Capacité `prompts` déclarée ; résultats conformes à la révision `2026-07-28`.
- [x] Skill mis à jour : ordre interviewer → modélisateur → narrateur.

## 5. Critères d'acceptation

- [x] Claude Code et OpenCode mènent un entretien complet sans fournisseur configuré dans l'application.
- [x] Aucun appel à `packages/providers` pendant le parcours.

## 6. Tests

| Test | Attendu |
|---|---|
| `prompts/get` inconnu | Erreur `-32602` |
| Consigne | Ni secret, ni chemin, ni donnée de projet |
| Consignes et catalogue | Chaque outil cité existe |

## 7. Risques

| Risque | Mitigation |
|---|---|
| L'agent ignore la consigne | Les règles restent appliquées par les outils |
| Dérive entre les deux agents | Une seule source, test de cohérence |

## 7 bis. Parcours réels (2026-12-24, Linux, aucun fournisseur configuré dans l'application)

| Client | Parcours | Résultat |
|---|---|---|
| Claude Code, prompts MCP | Pressing à Bouaké : interviewer, puis modeler | Entretien en deux tours, brief complet ; le modélisateur s'arrête, car le seul modèle de calcul est un dépôt de revente |
| Claude Code, prompt narrator | Dépôt de boissons à Yopougon | Explication avec P10/P50/P90, graine et estimations signalées |
| OpenCode, `get_role_guide` | Boutique de savon à Dakar | Trois rôles enchaînés, du projet vide au run final |

**Limite constatée** : une activité de service (pressing, coiffure, transport) n'a pas de
modèle de calcul. L'agent le dit au lieu d'approcher.

## 8. Definition of Done

- [x] Parcours réel consigné avec deux agents.
- [x] Catalogue et guide à jour.
