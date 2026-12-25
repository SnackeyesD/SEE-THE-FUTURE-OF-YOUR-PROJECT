# Phase 14 — Accord de parcours

> **Objectif** : une seule validation couvre les écritures d'un agent sur un projet, pour une durée limitée.

**Références** : [`PLAN-V4.1-V4.2.md`](../PLAN-V4.1-V4.2.md) ; [ADR 0024](../../adr/0024-accord-de-parcours.md).
**Dépend de** : 11, 12, 13.
**Débloque** : jalon E.
**Profil** : senior Python + TS ; 4–5 jours ; revue de sécurité.

---

## 1. Contexte

De l'idée aux résultats, il faut au moins trois validations. « Toujours autoriser »
les supprime, mais sans limite de projet ni de durée.

## 2. Périmètre

**Inclus** : accord borné, indicateur, arrêt immédiat, journal.

**Exclu** : accord permanent ; export ; création de projet ; suppression.

## 3. Livrables

- [x] Accord en mémoire, vérifié à chaque écriture.
- [x] Option « Autoriser ce parcours pendant 1 h » dans la fenêtre de validation.
- [x] Bandeau avec temps restant et bouton « Arrêter ».

## 4. Tâches détaillées

### Lot A — Règle

- [x] Portée : une connexion, un projet, les outils `propose_*`.
- [x] Fin : 1 heure, 20 écritures, arrêt, déconnexion ou fermeture de l'application.
- [x] Un outil `deny` reste refusé.

### Lot B — Interface

- [x] Portée écrite en clair avant l'accord.
- [x] Chaque écriture faite sous accord apparaît dans le journal avec cette mention.

## 5. Critères d'acceptation

- [x] Le parcours idée → résultats demande au plus deux validations.
- [x] « Arrêter » s'applique à l'appel suivant.
- [x] Aucun accord ne survit au redémarrage.

## 6. Tests

| Test | Attendu |
|---|---|
| Autre projet, autre connexion | Validation demandée |
| 21e écriture ou 61e minute | Validation demandée |
| Export sous accord | Validation demandée |
| Texte piégé dans un projet | L'accord n'est ni créé ni étendu |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Écritures non relues | Branches `agent/…` seulement, bandeau, journal |
| Nom de client usurpé | Accord lié à la connexion, pas au nom |

## 8. Definition of Done

- [x] Tests de sécurité étendus ; revue faite.
- [x] ADR 0024 accepté ; `CLAUDE.md`, guide et politique à jour.

## 9. État

**Terminée** le 2026-12-24 (protocole `1.24.0`, `sidecar/gateway_journey.py`,
`JourneyBanner.tsx`).

Précisions décidées pendant la revue :

- **Brief déjà validé** : une proposition qui le remettrait en brouillon est
  toujours soumise à validation, même sous accord.
- **Commande `see`** : l'option n'est pas proposée, car chaque commande ouvre
  sa propre connexion.
- **Deux horloges** : l'accord s'arrête à la première échue, pour couvrir la mise
  en veille et un changement d'heure du système.
- **20 écritures** : comptées après la proposition qui donne l'accord. Une
  proposition admise puis rejetée par une vérification finale compte aussi.
- **Fermeture ou révocation de la passerelle** : tous les accords sont effacés,
  car les identifiants de connexion repartent de `c1`.

Essais réels sous Linux :

- Claude Code, de l'idée au run final : deux validations (projet, puis brief
  avec accord) ; hypothèses et simulation sans autre fenêtre.
- Client MCP scripté : écriture sous accord, « Arrêter », puis validation
  redemandée à l'appel suivant.

**Reste à faire** : relecture humaine de la sécurité avant la release ; essais
sous Windows et macOS.
