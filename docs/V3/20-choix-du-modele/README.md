# Phase 20 — Modèle proposé par l'IA, choisi par l'utilisateur

> **Objectif** : l'IA propose le modèle de calcul adapté et dit pourquoi ; l'utilisateur garde ou change ce choix.

**Références** : [`PLAN-V4.101.md`](../PLAN-V4.101.md) ; [ADR 0027](../../adr/0027-choix-du-modele.md).
**Dépend de** : 19.
**Débloque** : 21.
**Profil** : senior Python + TS ; 3–4 jours.

---

## 1. Contexte

Avec plusieurs modèles, l'utilisateur ne sait pas forcément lequel décrit son
activité. L'IA a déjà le brief et peut proposer un choix.

## 2. Périmètre

**Inclus** : proposition motivée, changement avant et après la création, parcours sans IA.

**Exclu** : modèle inventé par l'IA ; mélange de deux modèles dans un scénario.

## 3. Livrables

- [ ] Proposition avec raison et autre choix possible, pour l'agent interne et les agents externes.
- [ ] Sélecteur de modèle dans la fenêtre de validation et l'écran Hypothèses.
- [ ] Questionnaire court pour choisir sans IA.

## 4. Tâches détaillées

### Lot A — Proposition

- [ ] Sortie structurée validée par schéma : modèle du registre, raison courte, autre choix ou « aucun ne convient ».
- [ ] Consignes du modélisateur mises à jour pour les deux agents.

### Lot B — Changement

- [ ] Dans la fenêtre de validation : choisir un autre modèle refuse la proposition et renvoie ce choix à l'agent, qui propose les bonnes hypothèses.
- [ ] Dans l'écran Hypothèses : nouvelle branche ; hypothèses communes reprises, manquantes à compléter, aucune inventée.
- [ ] Un changement de modèle demandé par un agent se valide toujours, même sous accord de parcours.

### Lot C — Sans IA

- [ ] Trois questions au plus : ce qui est vendu, ce qui limite les ventes, comment le client paie.

## 5. Critères d'acceptation

- [ ] Le modèle et la raison sont visibles avant toute écriture.
- [ ] Changer de modèle ne modifie ni le scénario d'origine ni ses runs.
- [ ] Le parcours fonctionne hors ligne.

## 6. Tests

| Test | Attendu |
|---|---|
| Modèle inconnu proposé par le LLM | Réparation limitée, puis questionnaire |
| Utilisateur qui choisit un autre modèle | L'agent reçoit ce choix ; rien n'est écrit |
| Changement sous accord de parcours | Validation demandée |
| Comparaison entre deux modèles | Avertissement explicite |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Mauvais modèle accepté sans lecture | Raison en une phrase et limite principale du modèle affichées |
| Choix forcé quand rien ne convient | Réponse « aucun ne convient » permise et testée |

## 8. Definition of Done

- [ ] ADR 0027 accepté ; `test_gateway_security.py` étendu.
- [ ] Parcours réel avec deux agents consigné.
