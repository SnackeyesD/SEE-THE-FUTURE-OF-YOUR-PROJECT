# ADR 0027 — Modèle proposé par l'IA, choisi par l'utilisateur

- **Statut** : accepté
- **Date** : 2026-12-24
- **Contexte** : `docs/V3/PLAN-V4.101.md` ; ADR 0023, 0024, 0026

## Problème

Le bon modèle dépend de l'activité. L'utilisateur ne connaît pas les modèles, et
l'IA peut se tromper.

## Décision

- L'IA, interne ou externe, **propose** un modèle du registre, une raison courte
  et un autre choix possible. Elle peut répondre qu'aucun ne convient.
- **L'utilisateur décide** : il garde la proposition ou choisit un autre modèle,
  avant l'écriture ou plus tard.
- Choisir un autre modèle dans la fenêtre de validation n'écrit rien : l'agent
  reçoit ce choix et propose les hypothèses correspondantes.
- Changer plus tard crée une **branche**. Les hypothèses de même clé et de même
  sens sont reprises ; les autres sont à compléter, jamais inventées.
- Un premier modèle ou un changement de modèle demandé par un agent est toujours
  validé, même sous accord de parcours ou avec « Toujours autoriser ».
- Sans IA, un questionnaire court et déterministe mène au choix.

## Conséquences

- Le scénario d'origine et ses runs restent intacts.
- La proposition est une sortie structurée : schéma, réparation limitée, puis
  questionnaire.

## Alternatives écartées

- **Choix automatique sans l'afficher** : erreur invisible, résultats trompeurs.
- **Choix manuel seulement** : bloque l'utilisateur qui ne connaît pas les modèles.
