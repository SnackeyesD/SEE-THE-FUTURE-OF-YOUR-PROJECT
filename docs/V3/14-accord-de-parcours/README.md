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

- [ ] Accord en mémoire, vérifié à chaque écriture.
- [ ] Option « Autoriser ce parcours pendant 1 h » dans la fenêtre de validation.
- [ ] Bandeau avec temps restant et bouton « Arrêter ».

## 4. Tâches détaillées

### Lot A — Règle

- [ ] Portée : une connexion, un projet, les outils `propose_*`.
- [ ] Fin : 1 heure, 20 écritures, arrêt, déconnexion ou fermeture de l'application.
- [ ] Un outil `deny` reste refusé.

### Lot B — Interface

- [ ] Portée écrite en clair avant l'accord.
- [ ] Chaque écriture faite sous accord apparaît dans le journal avec cette mention.

## 5. Critères d'acceptation

- [ ] Le parcours idée → résultats demande au plus deux validations.
- [ ] « Arrêter » s'applique à l'appel suivant.
- [ ] Aucun accord ne survit au redémarrage.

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

- [ ] Tests de sécurité étendus ; revue faite.
- [ ] ADR 0024 accepté ; `CLAUDE.md`, guide et politique à jour.
