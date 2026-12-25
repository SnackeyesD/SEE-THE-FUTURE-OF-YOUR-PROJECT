# Phase 18 — Moteur multi-modèles et devise du projet

> **Objectif** : l'application accepte plusieurs modèles de calcul et n'affiche que la devise du projet.

**Références** : [`PLAN-V4.101.md`](../PLAN-V4.101.md) ; [ADR 0026](../../adr/0026-modeles-de-calcul.md).
**Dépend de** : 12.
**Débloque** : 19, 21, 23.
**Profil** : senior Python + TS ; 4–5 jours.

---

## 1. Contexte

Le registre `MODELS` existe, mais `retail_depot` est écrit en dur dans l'écran
Hypothèses, le rapport, la provenance, les cibles d'événements et le schéma.
L'unité « FCFA » est écrite dans le moteur, quelle que soit la devise du projet.

## 2. Périmètre

**Inclus** : déclaration complète d'un modèle, écrans et rapport pilotés par cette déclaration, devise neutre.

**Exclu** : nouveau modèle ; conversion de devises.

## 3. Livrables

- [x] Déclaration d'un modèle : hypothèses, groupes, cibles d'événements, métriques disponibles.
- [x] Écrans Hypothèses et Cockpit construits depuis cette déclaration.
- [x] Devise choisie à la création, selon la région du système, modifiable.

## 4. Tâches détaillées

### Lot A — Moteur

- [x] Cibles d'événements autorisées déclarées par le modèle.
- [x] Métriques de stock facultatives : absentes, elles donnent « non disponible », jamais 0.
- [x] `provenance.py` et `markdown.py` lisent les hypothèses par `get_model`.
- [x] Unité monétaire neutre (`currency`, `currency/unit`, `currency/month`).

### Lot B — Protocole et interface

- [x] Modèles et hypothèses exposés à l'interface par le catalogue généré (`MODEL_CATALOG`) ; `ASSUMPTION_SPECS` supprimé.
- [x] Suppression des valeurs par défaut `XOF` hors des tests ; décimales selon la devise (`Intl`).
- [x] Catalogue `list_models` issu de la même déclaration.

## 5. Critères d'acceptation

- [x] Tous les résultats de référence (`golden`) du dépôt sont identiques.
- [x] Un projet en EUR ou en USD n'affiche « FCFA » nulle part, exports compris.
- [x] Ajouter un modèle ne demande aucune modification d'écran.

## 6. Tests

| Test | Attendu |
|---|---|
| Runs `golden` et tests de préfixe | Valeurs inchangées |
| Projet en USD : écrans, PDF, réponses MCP | Aucune mention FCFA ou XOF |
| Modèle factice sans stock | Métriques de stock « non disponible » |
| Ancien projet sans devise enregistrée | Devise d'origine conservée |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Régression sur les projets existants | Fichiers `golden` et base réelle avant et après |
| Écart entre moteur et interface | Une seule déclaration, dans le moteur |

## 8. Definition of Done

- [x] ADR 0026 accepté ; `CLAUDE.md` à jour.
- [x] Budgets de `docs/perf/baseline.md` respectés.

## 9. Notes de réalisation

- **Catalogue généré plutôt que méthode IPC** : les modèles sont du code livré avec
  l'application. `npm run catalog:generate` les exporte avec les événements et la CI
  vérifie la synchronisation (`catalog:check`).
- **Aucun montant proposé** : une hypothèse requise reste vide dans l'écran
  Hypothèses. Les anciens montants par défaut étaient pensés en FCFA.
- **Devise** : déduite de la région du système, sinon à choisir. `project.create`
  l'exige. Un scénario enregistré sans devise garde `XOF` (`LEGACY_CURRENCY`) ;
  l'API de stockage garde aussi ce défaut, qu'aucun appel de l'application n'utilise.
- **Références signées** : un montant de référence dans une autre devise que celle
  du projet n'est plus proposé.
- **Mesures** (poste de développement, avant puis après, 36 mois) : `draft` 10,6 puis
  10,5 ms ; `final` 69,0 puis 70,6 ms ; métriques identiques au bit près.
  Le banc sur la machine de référence reste à faire.
