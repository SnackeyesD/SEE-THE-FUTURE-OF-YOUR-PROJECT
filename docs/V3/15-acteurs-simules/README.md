# Phase 15 — Acteurs simulés

> **Objectif** : un client, un banquier et un concurrent réagissent au projet ; leurs avis deviennent des hypothèses à tester.

**Références** : [`PLAN-V4.1-V4.2.md`](../PLAN-V4.1-V4.2.md) ; [ADR 0025](../../adr/0025-roles-et-acteurs-externes.md).
**Dépend de** : 13.
**Débloque** : 17.
**Profil** : senior Python + TS ; 4–5 jours.

---

## 1. Contexte

Un porteur de projet veut entendre des objections avant le terrain. Un LLM sait
les formuler ; il ne sait pas les chiffrer.

## 2. Périmètre

**Inclus** : trois acteurs, avis enregistrés après validation, lien vers une proposition.

**Exclu** : avis présenté comme une étude de marché ; probabilité donnée par un acteur.

## 3. Livrables

- [ ] Consignes des trois acteurs.
- [ ] Avis conservés avec le projet, étiquetés « avis simulé ».
- [ ] Écran de lecture des avis.

## 4. Tâches détaillées

### Lot A — Consignes

- [ ] Client : besoin, prix, freins. Banquier : trésorerie, garanties, risques. Concurrent : réaction, différenciation.
- [ ] Tout chiffre cité vient d'un run final, avec sa graine.

### Lot B — Données

- [ ] Migration de stockage dédiée, avec test sur base réelle et sauvegarde.
- [ ] Un avis peut mener à `propose_hypotheses` ou `propose_events`, validés comme les autres.

## 5. Critères d'acceptation

- [ ] Chaque avis porte la mention « simulé » dans l'app et dans les exports.
- [ ] Un avis ne modifie jamais une hypothèse directement.

## 6. Tests

| Test | Attendu |
|---|---|
| Chiffre absent du run cité | Avis refusé |
| Refus de l'utilisateur | Rien d'enregistré |
| Archive `.simproj` | Avis conservés |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Avis pris pour un fait | Étiquette partout, rappel de tester sur le terrain |
| Avis complaisants | Chaque acteur doit formuler au moins une objection |

## 8. Definition of Done

- [ ] Tests verts ; guide à jour.
