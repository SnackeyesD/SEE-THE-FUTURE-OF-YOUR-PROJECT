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

- [x] Proposition avec raison et autre choix possible, pour l'agent interne et les agents externes.
- [x] Sélecteur de modèle dans la fenêtre de validation et l'écran Hypothèses.
- [x] Questionnaire court pour choisir sans IA.

## 4. Tâches détaillées

### Lot A — Proposition

- [x] Sortie structurée validée par schéma : modèle du registre, raison courte, autre choix ou « aucun ne convient ».
- [x] Consignes du modélisateur mises à jour pour les deux agents.

### Lot B — Changement

- [x] Dans la fenêtre de validation : choisir un autre modèle refuse la proposition et renvoie ce choix à l'agent, qui propose les bonnes hypothèses.
- [x] Dans l'écran Hypothèses : nouvelle branche ; hypothèses communes reprises, manquantes à compléter, aucune inventée.
- [x] Un changement de modèle demandé par un agent se valide toujours, même sous accord de parcours.

### Lot C — Sans IA

- [x] Trois questions au plus : ce qui est vendu, ce qui limite les ventes, comment le client paie.

## 5. Critères d'acceptation

- [x] Le modèle et la raison sont visibles avant toute écriture.
- [x] Changer de modèle ne modifie ni le scénario d'origine ni ses runs.
- [x] Le parcours fonctionne hors ligne.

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

- [x] ADR 0027 accepté ; `test_gateway_security.py` étendu.
- [x] Parcours réel avec deux agents consigné.

## 9. Notes de réalisation

- **Reprise des hypothèses** : même clé, même libellé et même unité. Les charges fixes
  d'un dépôt comprennent les salaires, celles d'un service non : elles ne sont donc pas
  reprises. Un événement dont la cible n'existe pas dans le nouveau modèle est retiré.
- **Premier modèle** : toujours validé, comme un changement, même avec « Toujours
  autoriser » ou un accord de parcours. L'agent interne suit la même règle, sans
  « Toujours autoriser ».
- **Proposition dans l'écran Hypothèses** (`model.propose`) : seul le brief est envoyé au
  fournisseur, sans le nom du projet ; trois essais au plus, puis le questionnaire.
- **Protocole** `1.27.0`.
- **Correctifs trouvés en chemin** : une hypothèse certaine comme 0,8 pouvait passer pour
  un levier de la sensibilité (arrondi de l'écart-type) ; l'écran Résultats affichait la
  contribution en monnaie, et l'axe des mois repartait à 1 après 12 mois.

**Parcours réel** (2026-12-24, Linux, atelier de réparation de vélos) :

- Claude Code propose « service » ; l'utilisateur choisit « dépôt ». Rien n'est écrit,
  l'agent repropose avec ce modèle, signale sa limite et lance le run final. Une demande
  laissée sans réponse a expiré sans rien écrire.
- OpenCode passe ensuite le projet à « service » : validation demandée, nouvelle branche,
  run final.
- Le même changement fait dans l'écran Hypothèses crée une branche ; le scénario
  d'origine est inchangé en base.

`model.propose` est testé avec un fournisseur simulé, pas avec un vrai fournisseur.
Windows et macOS n'ont pas été essayés.
