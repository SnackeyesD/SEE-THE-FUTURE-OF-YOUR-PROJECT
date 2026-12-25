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

- [x] Lecture des modèles de calcul et de leurs hypothèses attendues.
- [x] `propose_hypotheses` accepté sur un projet sans scénario.

## 4. Tâches détaillées

### Lot A — Lecture

- [x] Clés, unités et bornes attendues par modèle, lues dans le moteur.

### Lot B — Proposition

- [x] Hypothèses requises manquantes refusées, avec leur liste.
- [x] Chaque hypothèse porte une loi, ou l'indication explicite qu'elle est certaine.
- [x] Chaque hypothèse porte une source ou « estimation de l'agent », visible dans la fenêtre.
- [x] Premier scénario créé dans une branche `agent/…` ; elle est courante tant qu'elle est seule.

## 5. Critères d'acceptation

- [x] Un projet créé en phase 11 se simule après une seule proposition acceptée.
- [x] Aucune hypothèse estimée n'est présentée comme sourcée.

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

## 7 bis. Choix faits

- Outil `list_models` : modèles, clés, unités, bornes et lois, lus dans le moteur.
- `model` est obligatoire sur un projet sans scénario : aucun modèle n'est choisi en silence.
- Une loi qui ne correspond pas à la valeur proposée est refusée (cas de la log-normale,
  dont la moyenne est un logarithme).
- Sans source, l'hypothèse porte « estimation de l'agent » et une confiance de 0,3 au plus.
- Quand un projet n'a que des branches d'agent, la première reste la branche par défaut.
- L'écran Hypothèses ne réécrit plus la source, la loi ni les bornes d'une ligne inchangée,
  et ne remplace jamais une saisie en cours.

## 8. Definition of Done

- [x] Tests verts, dont préfixe et graine.
- [x] Catalogue, guide et Skill à jour.
