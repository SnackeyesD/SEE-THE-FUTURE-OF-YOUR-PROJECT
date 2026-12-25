# ADR 0026 — Modèles de calcul et options communes

- **Statut** : accepté (2026-12-24, phase 18)
- **Date** : 2026-12-24
- **Contexte** : `docs/V3/PLAN-V4.101.md` ; ADR 0010

## Problème

Le moteur n'a qu'un modèle, le dépôt de revente. Ses hypothèses, ses unités en
FCFA et ses métriques de stock sont supposées ailleurs dans l'application.

## Décision

- Quatre modèles : `retail_depot`, `service`, `subscription`, `production`. Chacun
  est du code relu et testé ; aucun n'est généré par un LLM.
- Un modèle **déclare** ses hypothèses, groupes, cibles d'événements et métriques.
  L'interface, le rapport, la provenance et la passerelle lisent cette déclaration.
- Une métrique qu'un modèle ne produit pas est « non disponible », jamais 0.
- **Options communes**, facultatives : investissement, démarrage progressif,
  emprunt, délais de paiement. Vides, elles laissent le résultat identique au bit
  près.
- **Profit et trésorerie séparés** : un investissement est amorti dans le profit
  et payé en trésorerie ; le capital d'un emprunt ne touche que la trésorerie.
- Chaque hypothèse garde un slot de tirage nommé `hyp:<clé>` : en ajouter une ne
  change pas les tirages des autres (ADR 0010).
- Les montants ont une unité neutre ; l'affichage ajoute la devise du projet.

## Conséquences

- `ASSUMPTION_SPECS` disparaît de l'interface : elle lit `MODEL_CATALOG`, généré
  depuis le moteur comme le catalogue d'événements, donc sans appel IPC.
- La version du moteur augmente ; deux runs de versions différentes gardent
  l'avertissement existant.
- Comparer deux modèles différents affiche un avertissement.

## Alternatives écartées

- **Un modèle unique très général** : trop d'hypothèses, illisible.
- **Formules écrites par l'utilisateur ou l'IA** : ni testées, ni expliquées ; la
  sandbox reste la voie pour un script relu.
