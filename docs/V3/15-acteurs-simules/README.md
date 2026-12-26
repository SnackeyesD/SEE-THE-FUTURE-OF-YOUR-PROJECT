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

- [x] Consignes des trois acteurs.
- [x] Avis conservés avec le projet, étiquetés « avis simulé ».
- [x] Écran de lecture des avis.

## 4. Tâches détaillées

### Lot A — Consignes

- [x] Client : besoin, prix, freins. Banquier : trésorerie, garanties, risques. Concurrent : réaction, différenciation.
- [x] Tout chiffre cité vient d'un run final, avec sa graine.

### Lot B — Données

- [x] Migration de stockage dédiée, avec test sur base réelle et sauvegarde.
- [x] Un avis peut mener à `propose_hypotheses` ou `propose_events`, validés comme les autres.

## 5. Critères d'acceptation

- [x] Chaque avis porte la mention « simulé » dans l'app et dans les exports.
- [x] Un avis ne modifie jamais une hypothèse directement.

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

- [x] Tests verts ; guide à jour.

## 9. Réalisation

- **Outil** `propose_opinions` : un à trois avis, un par acteur, dans une seule
  validation. Chaque avis a une position et au moins une objection ; questions et
  points à vérifier sont facultatifs. Migration `0009`, protocole `1.32.0`.
- **Chiffres** : tout nombre écrit doit venir du run final cité ou de ses
  hypothèses, arrondi à 0,5 % près. Sans run final, aucun nombre n'est accepté.
  Les nombres écrits en toutes lettres ne sont pas contrôlés.
- **Accord de parcours** : il ne couvre pas les avis (ADR 0024 inchangé).
- **Lecture** : carte « Avis simulés » de l'écran Résultats, où chaque avis peut être
  supprimé. Le dossier ne reprend que les avis donnés sur le run exporté ou sans run.
- **Essai réel** (25 décembre 2026, Linux) : Claude Code a joué les trois acteurs sur
  un projet de food truck à Mexico, en une validation. Il recopiait les montants avec
  toutes leurs décimales : la consigne et le contrôle acceptent désormais l'arrondi.
  Ce correctif est testé, mais n'a pas été rejoué avec un agent.

Reste à faire : essai avec d'autres agents, sous Windows et macOS.
