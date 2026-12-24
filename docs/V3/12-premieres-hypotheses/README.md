# Phase 12 — Premières hypothèses

> **Objectif** : partir d'un projet sans scénario et obtenir un premier scénario simulable.

**Références** : [`PLAN-V4.1-V4.2.md`](../PLAN-V4.1-V4.2.md) ; ADR 0010, 0023.
**Dépend de** : 11.
**Débloque** : 13, 14.
**Profil** : senior Python ; 3–4 jours.

---

## 1. Contexte

`propose_hypotheses` modifie un scénario existant. Sur un projet vide, il n'y a
rien à modifier.

## 2. Périmètre

**Inclus** : choix du modèle de calcul, hypothèses avec loi et source, référentiels.

**Exclu** : nouveau modèle de calcul dans le moteur.

## 3. Livrables

- [ ] Lecture des modèles de calcul et de leurs hypothèses attendues.
- [ ] `propose_hypotheses` accepté sur un projet sans scénario.

## 4. Tâches détaillées

### Lot A — Lecture

- [ ] Clés, unités et bornes attendues par modèle, lues dans le moteur.

### Lot B — Proposition

- [ ] Hypothèses requises manquantes refusées, avec leur liste.
- [ ] Chaque hypothèse porte une loi, ou l'indication explicite qu'elle est certaine.
- [ ] Chaque hypothèse porte une source ou « estimation de l'agent », visible dans la fenêtre.
- [ ] Premier scénario créé dans une branche `agent/…` ; elle est courante tant qu'elle est seule.

## 5. Critères d'acceptation

- [ ] Un projet créé en phase 11 se simule après une seule proposition acceptée.
- [ ] Aucune hypothèse estimée n'est présentée comme sourcée.

## 6. Tests

| Test | Attendu |
|---|---|
| Hypothèse requise absente | Refus avec la liste, rien d'écrit |
| Projet qui a déjà un scénario | Comportement actuel inchangé |
| Loi incohérente | Refusée par le moteur |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Valeurs inventées par l'agent | Source obligatoire, confiance basse, fenêtre de validation |
| Projet hors des modèles existants | Message clair ; pas de modèle approché en silence |

## 8. Definition of Done

- [ ] Tests verts, dont préfixe et graine.
- [ ] Catalogue, guide et Skill à jour.
