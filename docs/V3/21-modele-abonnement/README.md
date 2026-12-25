# Phase 21 — Modèle « abonnement »

> **Objectif** : simuler une activité dont les clients paient chaque mois.

**Références** : [`PLAN-V4.101.md`](../PLAN-V4.101.md) ; [ADR 0026](../../adr/0026-modeles-de-calcul.md).
**Dépend de** : 19, 20.
**Débloque** : 22.
**Profil** : senior Python ; 3–4 jours.

---

## 1. Contexte

Un SaaS, une salle de sport ou une newsletter payante dépend du nombre de
clients qui arrivent et qui partent, pas d'un volume de ventes mensuel.

## 2. Périmètre

**Inclus** : modèle `subscription`, métriques propres aux abonnements.

**Exclu** : plusieurs formules ; cohortes ; paiement annuel d'avance.

## 3. Livrables

- [ ] Modèle `subscription`.
- [ ] Métriques : clients actifs, revenu mensuel récurrent, coût d'acquisition.
- [ ] Un projet d'exemple.

## 4. Tâches détaillées

### Lot A — Calcul

- [ ] Clients du mois = clients restants + nouveaux ; départs selon un taux mensuel borné entre 0 et 1.
- [ ] Coûts : par client, par acquisition, fixes ; limite de clients facultative.

### Lot B — Affichage

- [ ] Courbe des clients en P10/P50/P90.
- [ ] Provenance et explication des nouvelles métriques.

## 5. Critères d'acceptation

- [ ] Un cas sans aléa est égal au calcul fait à la main.
- [ ] Un taux de départ nul ou total donne un résultat fini.

## 6. Tests

| Test | Attendu |
|---|---|
| Départs à 0 %, puis à 100 % | Aucune valeur infinie ; métrique « non disponible » si elle n'a pas de sens |
| Événement sur la demande | S'applique aux nouveaux clients |
| Préfixe de runs | Identique |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Taux annuel saisi comme mensuel | Unité affichée et alerte au-delà d'un seuil |
| Durée de vie client infinie | « Non disponible », jamais 0 |

## 8. Definition of Done

- [ ] Tests verts ; guide et `list_models` à jour.
