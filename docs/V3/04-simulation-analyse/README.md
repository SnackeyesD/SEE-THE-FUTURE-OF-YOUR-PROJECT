# Phase 04 — Simulation & analyse

> **Objectif** : un agent lance des simulations et des analyses bornées, suit
> leur progression et peut les annuler, sans gêner l'utilisateur dans le
> cockpit.

**Références** : `V4-AGENTS.md` §5.2 ; ADR 0011, 0020.
**Dépend de** : 03.
**Débloque** : 05, 08.
**Profil** : senior Python ; 4–5 jours.
**Jalon B** : run final lancé, suivi et annulé par un agent.

---

## 1. Contexte

Les simulations utilisent déjà `simulation.start`/`cancel` et leurs
notifications. Un agent ne doit ni saturer le moteur ni produire de `draft`
persisté.

## 2. Périmètre

**Inclus** : `run_simulation`, `compare_runs`, `goal_seek`, `sensitivity`
(coupable), progression MCP, annulation.

**Exclu** : modification d'hypothèses (phase 05).

## 3. Livrables

- [x] Quatre outils au catalogue.
- [x] Relais de progression et d'annulation MCP vers `simulation.*`.
- [x] Limites : une simulation `final` externe à la fois, 60 appels par minute.
- [x] Décision consignée sur l'extension Tasks.

## 4. Tâches détaillées

### Lot A — `run_simulation`

- [ ] Entrées : projet, branche (active par défaut), qualité `draft` ou `final`.
- [ ] `final` : persisté comme un run de l'utilisateur, marqué « lancé par un
      agent » ; `draft` : jamais persisté.
- [ ] Graine : celle du scénario ; une graine fournie par l'agent n'est acceptée
      que pour un `draft`.

### Lot B — Analyse

- [ ] `compare_runs` : avertit explicitement si graine ou moteur diffèrent
      (règle V3).
- [ ] `goal_seek` : mono-levier, budget d'évaluations du moteur ; « non
      atteint » + meilleur compromis.
- [ ] `sensitivity` : grille 15×15 × 200 par défaut, plafond identique au
      cockpit.

### Lot C — Progression et annulation

- [ ] Notifications de progression MCP limitées à 1 toutes les 250 ms.
- [ ] Annulation MCP → `simulation.cancel` ; réponse « annulé », rien de
      persisté.
- [ ] Pont fermé en cours de calcul → annulation automatique.

### Lot D — Concurrence

- [ ] Même verrou par projet que l'agent interne (ADR 0020) pour les écritures ;
      les lectures restent possibles.
- [ ] Le cockpit de l'utilisateur garde la priorité : un `draft` de
      l'utilisateur n'attend jamais un calcul externe.

## 5. Critères d'acceptation

- [ ] Un agent lance un run final, cite P10/P50/P90 et la graine, et le run
      apparaît dans l'app.
- [ ] Annulation en moins de 250 ms ; aucun run partiel persisté.
- [ ] Pendant un calcul externe, le cockpit reste fluide (budgets V3).

## 6. Tests

| Test | Attendu |
|---|---|
| `draft` externe | Jamais en base |
| Deux `final` externes | Le second attend ou est refusé proprement |
| Annulation | Statut « annulé », base inchangée |
| Pont tué | Calcul annulé |
| `goal_seek` impossible | « non atteint » + compromis |

## 7. Performance

Surcoût du pont sur un `final` ≤ 20 ms ; budgets V3 inchangés (régression
> 20 % bloquante).

## 8. Risques

| Risque | Mitigation |
|---|---|
| Agent qui boucle sur des simulations | Limite d'appels, une `final` à la fois |
| Cockpit ralenti | Priorité utilisateur, mesure `npm run bench` |

## 9. Definition of Done

- [ ] Tests verts ; mesures consignées dans `docs/perf/`.
- [ ] **Jalon B** validé avec deux clients.
