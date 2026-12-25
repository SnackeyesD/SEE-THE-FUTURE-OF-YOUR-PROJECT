# Phase 19 — Modèle « service »

> **Objectif** : simuler une activité qui vend du temps ou des prestations, avec son investissement et son démarrage.

**Références** : [`PLAN-V4.101.md`](../PLAN-V4.101.md) ; [ADR 0026](../../adr/0026-modeles-de-calcul.md).
**Dépend de** : 18.
**Débloque** : 20.
**Profil** : senior Python ; 4–5 jours.

---

## 1. Contexte

Une agence web, un salon, un plombier ou un pressing n'a pas de stock : ses
ventes sont limitées par sa capacité. Le modélisateur s'arrête aujourd'hui sur
ces projets ([phase 13](../13-roles-joues-par-l-agent/README.md)).

## 2. Périmètre

**Inclus** : modèle `service`, options communes « investissement » et « démarrage progressif ».

**Exclu** : planning par employé ; plusieurs prestations à prix différents.

## 3. Livrables

- [x] Modèle `service` dans le moteur.
- [x] Deux options communes, utilisables aussi par le dépôt.
- [x] Un projet d'exemple.

## 4. Tâches détaillées

### Lot A — Calcul

- [x] Capacité mensuelle = postes × prestations par poste et par jour × jours ouvrés.
- [x] Prestations vendues = minimum de la demande et de la capacité ; demande refusée suivie comme métrique.
- [x] Coûts : variable par prestation, salaires par poste, coûts fixes.

### Lot B — Options communes

- [x] Investissement : sort de la trésorerie au premier mois, amorti en ligne droite dans le profit.
- [x] Démarrage : part de la demande au premier mois et nombre de mois pour atteindre 100 %.
- [x] Options vides : résultat identique au bit près.

## 5. Critères d'acceptation

- [x] Le pressing resté bloqué en phase 13 aboutit à un run final expliqué.
- [x] Un investissement ne se compte jamais deux fois entre trésorerie et profit.

## 6. Tests

| Test | Attendu |
|---|---|
| Demande très supérieure à la capacité | Ventes égales à la capacité |
| Cas sans aléa calculé à la main | Égalité |
| Dépôt sans option | `golden` inchangés |
| Amortissement plus long que l'horizon | Seule la part de l'horizon pèse sur le profit |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Profit et trésorerie confondus | Deux définitions affichées, provenance de chaque chiffre |
| Capacité théorique jamais atteinte | Taux d'occupation demandé et expliqué |

## 8. Definition of Done

- [x] Tests de préfixe verts ; provenance des nouvelles métriques.
- [x] Guide à jour ; parcours réel avec un agent consigné.

## 9. Notes de réalisation

- **Taux d'occupation maximal requis** : sans lui, la capacité théorique serait
  supposée atteinte tous les mois. `occupancy` se mesure sur la capacité théorique,
  `capacity` est la capacité vendable.
- **Demande refusée** : perdue, pas reportée au mois suivant.
- **Point mort** : salaires et amortissement sont comptés dans les charges fixes. S'il
  dépasse la capacité vendable, l'écran Résultats le dit.
- **Démarrage** : `ramp_months` seul est refusé, il serait sans effet.
- **Trésorerie initiale** : montant avant l'investissement, payé au mois 1.
- **Choix du modèle dans l'écran Hypothèses** : phase 20. D'ici là, un scénario
  `service` vient d'un agent externe ou de l'exemple.
- **Avertissement entre deux modèles** (test prévu en phase 20) : déjà livré.

**Parcours réel** (2026-12-24, Linux, Claude Code) : le pressing bloqué en phase 13 va
du brief au run final expliqué. L'agent a signalé ses trois estimations et une
contradiction entre le prix du brief et celui de la demande. L'essai a révélé que les
refus du moteur arrivaient en « erreur interne » dans `sensitivity` : corrigé et testé.
Windows et macOS n'ont pas été essayés.

**Mesures** (poste de développement, 36 mois) : dépôt identique au bit près avant et
après, sans ralentissement mesurable ; `service` : `draft` 12 ms, `final` 68 ms. Le banc
sur la machine de référence reste à faire.
