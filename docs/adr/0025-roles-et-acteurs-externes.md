# ADR 0025 — Rôles et acteurs joués par un agent externe

- **Statut** : accepté
- **Date** : 2026-12-24
- **Contexte** : `docs/V3/PLAN-V4.1-V4.2.md` ; ADR 0006, 0022, 0023

## Problème

L'agent interne a des consignes par rôle et consomme le fournisseur configuré
dans l'application. Un agent externe a déjà son modèle, mais pas ces consignes,
et n'a pas le droit d'appeler l'agent interne.

## Décision

- L'agent externe **joue lui-même** les rôles interviewer, modélisateur et
  narrateur, puis les acteurs simulés client, banquier et concurrent.
- Les consignes ont une source unique, `agent_core.roles`, et sont exposées par
  les prompts MCP et par l'outil de lecture `get_role_guide`. Les prompts sont
  déclenchés par l'utilisateur et ne sont pas gérés par tous les clients.
- Une consigne ne contient aucune donnée de projet.
- L'agent interne et `simulation.explain` restent inaccessibles.
- Un acteur donne un **avis simulé**, étiqueté comme tel. Il ne produit ni
  chiffre, ni probabilité ; il peut citer un run final.
- Un avis s'enregistre par `propose_opinions`, validé dans l'application et hors
  accord de parcours. Un nombre absent du run cité et de ses hypothèses fait refuser
  l'avis ; un avis ne modifie jamais une hypothèse.

## Conséquences

- Le parcours complet fonctionne sans clé API dans l'application.
- Les règles ne reposent pas sur la consigne : schémas, permissions et
  validation s'appliquent même si l'agent l'ignore.

## Alternatives écartées

- **Appeler l'agent interne** : consomme le quota de l'utilisateur à son insu.
- **Sampling MCP** : dépend du client et inverse le contrôle.
