# Phase 10 — Rafraîchissement après l'écriture d'un agent

> **Objectif** : ce qu'un agent écrit apparaît dans l'application ouverte, sans recharger le projet.

**Références** : [`PLAN-V4.1-V4.2.md`](../PLAN-V4.1-V4.2.md) ; ADR 0014, 0023.
**Dépend de** : 05.
**Débloque** : 11 à 14.
**Profil** : intermédiaire TS + Python ; 1–2 jours.

---

## 1. Contexte

Essais réels du 2026-12-24 : un run final lancé par Claude Code était enregistré,
mais l'écran Résultats affichait « Aucun résultat ». Après rechargement, un run
d'une branche `agent/…` pouvait s'afficher comme celui du scénario de base.

## 2. Périmètre

**Inclus** : notification d'écriture, relecture des résultats et des branches, dernier run lu
par branche.

**Exclu** : rafraîchissement d'une branche ouverte dans le cockpit ; suivi en direct du calcul.

## 3. Livrables

- [x] Protocole `1.20.0` : notification `gateway.project.changed`.
- [x] Relecture ciblée dans `App.tsx` et `BranchesScreen`.
- [x] `runs.latest(projet, branche)` dans le stockage.

## 4. Tâches détaillées

### Lot A — Contrat

- [x] Notification émise après l'écriture : projet, nature du changement, agent, branche, run ; aucun chiffre.
- [x] Un échec d'envoi n'annule pas l'écriture.

### Lot B — Interface

- [x] Seul le run est relu ; la saisie en cours n'est jamais remplacée.
- [x] Cockpit modifié et non enregistré : le nouveau run n'est pas affiché.
- [x] Une proposition acceptée d'avance rafraîchit aussi l'écran.

## 5. Critères d'acceptation

- [x] Un run final d'agent s'affiche sans action de l'utilisateur.
- [x] Un run d'une branche `agent/…` n'est jamais présenté comme celui du scénario courant.
- [x] Un draft n'émet rien.

## 6. Tests

| Test | Attendu |
|---|---|
| Run final | Une notification, après l'enregistrement |
| Notification en échec | Run conservé, réponse normale |
| Autre projet | Aucune relecture du projet ouvert |
| Run sur une branche d'agent | `project.data` garde le run du scénario courant |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Saisie écrasée | Relecture limitée au run |
| Projet changé pendant la relecture | Réponse ignorée si le projet n'est plus ouvert |

## 8. Definition of Done

- [x] Tests verts ; `protocol:check` vert.
- [x] CHANGELOG à jour.
