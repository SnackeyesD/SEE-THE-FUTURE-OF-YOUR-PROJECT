# Phase 11 — Créer et décrire un projet

> **Objectif** : l'agent crée un projet vide à partir d'une idée et propose son brief, validés dans l'application.

**Références** : [`PLAN-V4.1-V4.2.md`](../PLAN-V4.1-V4.2.md) ; `V4-AGENTS.md` §5.3 ; ADR 0023.
**Dépend de** : 10.
**Débloque** : 12, 13.
**Profil** : senior Python + intermédiaire TS ; 3–4 jours.

---

## 1. Contexte

Un agent ne peut créer un projet que depuis un modèle, et le brief est en lecture
seule. Le parcours « j'ai une idée » s'arrête donc à la première étape.

## 2. Périmètre

**Inclus** : outils `create_project` et `propose_brief`, fenêtre de validation du brief.

**Exclu** : suppression ou renommage ; validation du brief par l'agent.

## 3. Livrables

- [x] Schémas d'entrée dans le protocole.
- [x] Outils `create_project` et `propose_brief`, décision `ask` par défaut.
- [x] Diff du brief dans la fenêtre de validation.

## 4. Tâches détaillées

### Lot A — Outils

- [x] `create_project` : nom, secteur, devise ; crée un projet sans scénario.
- [x] `propose_brief` : champs de `BriefDraft`, bornés ; ajoute une version **`draft`**, les versions précédentes restent.
- [x] La réponse liste les champs requis encore manquants.

### Lot B — Validation

- [x] Champs ajoutés, modifiés ou vidés, avant et après.
- [x] Une saisie en cours dans l'écran Brief n'est jamais remplacée.
- [x] Seul l'utilisateur passe le brief à « validé », dans l'écran Brief.

## 5. Critères d'acceptation

- [x] « J'ai une idée de dépôt de boissons » aboutit à un projet et à un brief en brouillon.
- [x] Un refus ne laisse ni projet ni version de brief.

## 6. Tests

| Test | Attendu |
|---|---|
| Refus ou délai | Aucune ligne écrite |
| Brief validé existant | Nouvelle version en brouillon, ancienne conservée |
| Champ trop long ou inconnu | Arguments invalides, aucune fenêtre |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Un brouillon masque un brief validé | L'écran Brief affiche le statut et la version précédente |
| Projets créés en série | Validation par projet, limite de 60 appels par minute |

## 8. Definition of Done

- [x] Tests de refus et de sécurité verts.
- [x] Catalogue, guide et Skill à jour.
