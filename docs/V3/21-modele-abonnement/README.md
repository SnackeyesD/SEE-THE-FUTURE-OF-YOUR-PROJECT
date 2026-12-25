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

- [x] Modèle `subscription`.
- [x] Métriques : clients actifs, revenu mensuel récurrent, coût d'acquisition.
- [x] Un projet d'exemple.

## 4. Tâches détaillées

### Lot A — Calcul

- [x] Clients du mois = clients restants + nouveaux ; départs selon un taux mensuel borné entre 0 et 1.
- [x] Coûts : par client, par acquisition, fixes ; limite de clients facultative.

### Lot B — Affichage

- [x] Courbe des clients en P10/P50/P90.
- [x] Provenance et explication des nouvelles métriques.

## 5. Critères d'acceptation

- [x] Un cas sans aléa est égal au calcul fait à la main.
- [x] Un taux de départ nul ou total donne un résultat fini.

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

- [x] Tests verts ; guide et `list_models` à jour.

## 9. Notes de réalisation

- **Ordre d'un mois** : départs sur les clients du mois précédent, puis arrivées ; tous
  les clients actifs paient le mois entier. Un taux de départ de 100 % veut donc dire
  « chaque client paie un seul mois ».
- **Point mort** : nombre de clients actifs à garder. La marge d'un client est le prix,
  moins son coût mensuel, moins le taux de départ × le coût d'acquisition.
- **Durée d'un abonnement** : inverse du taux de départ moyen ; « non disponible » à 0 %.
- **Nombre maximal de clients** : option neutre à 0, absente des résultats si elle n'est
  pas saisie. Les clients déjà présents au-delà du maximum restent ; les refusés ne
  coûtent pas d'acquisition.
- **Bandes** : clients et revenu récurrent utilisent le même échantillon de runs que le
  profit et la trésorerie. L'écran Résultats et le cockpit affichent la courbe.
- **Taux annuel saisi par erreur** : une hypothèse peut déclarer un seuil d'alerte
  (`warn_above`), lu par l'écran Hypothèses et par `list_models`. La valeur reste permise.
- **Versions** : protocole `1.28.0`, moteur `0.6.0`. Dépôt et service sont identiques au
  bit près sur leurs scénarios d'exemple.
- **Correctif trouvé en chemin** : le rapport numérotait les mois de 1 à 12 en boucle.

**Parcours réel** (2026-12-24, Linux) : Claude Code mène une salle de sport à Lisbonne
(39 € par mois, 350 membres au plus) jusqu'au run final, en choisissant `subscription`.
Ses chiffres sont ceux de l'écran Résultats. Le délai du script de test avait coupé la première
session ; elle a été reprise. Windows et macOS n'ont pas été essayés, ni l'import de
l'exemple d'Austin à la main.
