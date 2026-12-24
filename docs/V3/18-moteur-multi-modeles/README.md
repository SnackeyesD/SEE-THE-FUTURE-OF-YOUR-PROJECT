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

- [ ] Déclaration d'un modèle : hypothèses, groupes, cibles d'événements, métriques disponibles.
- [ ] Écrans Hypothèses et Cockpit construits depuis cette déclaration.
- [ ] Devise choisie à la création, selon la région du système, modifiable.

## 4. Tâches détaillées

### Lot A — Moteur

- [ ] Cibles d'événements autorisées déclarées par le modèle.
- [ ] Métriques de stock facultatives : absentes, elles donnent « non disponible », jamais 0.
- [ ] `provenance.py` et `markdown.py` lisent les hypothèses par `get_model`.
- [ ] Unité monétaire neutre (`currency`, `currency/unit`, `currency/month`).

### Lot B — Protocole et interface

- [ ] Méthode IPC qui liste les modèles et leurs hypothèses ; `ASSUMPTION_SPECS` supprimé.
- [ ] Suppression des valeurs par défaut `XOF` hors des tests ; décimales selon la devise (`Intl`).
- [ ] Catalogue `list_models` issu de la même déclaration.

## 5. Critères d'acceptation

- [ ] Tous les résultats de référence (`golden`) du dépôt sont identiques.
- [ ] Un projet en EUR ou en USD n'affiche « FCFA » nulle part, exports compris.
- [ ] Ajouter un modèle ne demande aucune modification d'écran.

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

- [ ] ADR 0026 accepté ; `CLAUDE.md` à jour.
- [ ] Budgets de `docs/perf/baseline.md` respectés.
