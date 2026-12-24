# ADR 0024 — Accord de parcours pour un agent externe

- **Statut** : accepté le 2026-12-24, après la revue de la phase 14 (menace M11 de
  `docs/V3/09-durcissement-distribution/securite.md`) ; relecture humaine à faire
  avant la release
- **Date** : 2026-12-24
- **Contexte** : `docs/V3/PLAN-V4.1-V4.2.md` ; ADR 0023

## Problème

Mener un projet de l'idée aux résultats demande plusieurs écritures, donc
plusieurs validations. « Toujours autoriser » les supprime, mais pour tous les
projets, sans limite de durée, et selon un nom que l'agent déclare lui-même.

## Décision

- L'utilisateur peut accorder un **parcours** depuis la fenêtre de validation.
  L'agent ne peut ni le demander, ni le prolonger.
- **Portée** : une connexion, un projet, les outils `propose_*`.
- **Fin** : 1 heure, 20 écritures, bouton « Arrêter », déconnexion de l'agent ou
  fermeture de l'application. L'accord vit en mémoire, jamais en base.
- **Toujours validés un par un** : création de projet, export, et proposition qui
  remettrait en brouillon un brief déjà validé.
- **Commande `see`** : pas d'accord possible, chaque commande étant une connexion.
- Un outil réglé sur `deny` reste refusé.
- Les garanties de l'ADR 0023 demeurent : branches `agent/…`, brief en
  brouillon, aucune suppression, journal de chaque écriture.

## Conséquences

- Un bandeau permanent indique l'accord en cours et le temps restant.
- `CLAUDE.md` précisera que la validation peut être donnée pour un parcours.
- Une reconnexion de l'agent redemande un accord.

## Alternatives écartées

- **Étendre « Toujours autoriser »** : ni projet, ni durée, ni quota.
- **Outil MCP pour demander l'accord** : un texte piégé pourrait pousser l'agent
  à le demander en boucle.

## Complément (ADR 0027)

Le choix d'un modèle de calcul, premier ou nouveau, n'est jamais couvert par un accord
de parcours et ne consomme aucune de ses écritures.
