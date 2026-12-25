# Plan V4.1 et V4.2 — Un projet de bout en bout

> Suite de [`PLAN-IMPLEMENTATION-V4.md`](PLAN-IMPLEMENTATION-V4.md). Les
> conventions, tests, budgets et règles de sécurité de la V4 s'appliquent sans
> changement, sauf mention ici. Plan validé le 2026-12-24.
>
> La [V4.101](PLAN-V4.101.md) s'intercale entre la V4.1 et la V4.2.

## 0. Objet

- **V4.1** : l'utilisateur donne une idée à son agent, qui crée le projet, le
  décrit, pose les hypothèses, simule et explique les résultats.
- **V4.2** : des acteurs simulés réagissent au projet, et l'application produit
  un classeur Excel et un pitch PowerPoint.

L'agent externe **sert lui-même de modèle** : aucune clé API n'est nécessaire
dans l'application, et son quota n'est jamais consommé.

## 1. Constats de départ

Essais réels du 2026-12-24 avec Claude Code et OpenCode
([`compatibilite.md`](09-durcissement-distribution/compatibilite.md)).

| # | Constat | Conséquence | Phase |
|---|---|---|---|
| C1 | Un run d'agent n'apparaît pas dans l'écran ouvert. | Notification après écriture. | 10 |
| C2 | Pas de projet sans modèle ; brief en lecture seule. | `create_project`, `propose_brief`. | 11 |
| C3 | `propose_hypotheses` exige un scénario existant. | Accepter un projet vide. | 12 |
| C4 | Les consignes de rôle sont réservées à l'agent interne. | Prompts MCP et `get_role_guide`. | 13 |
| C5 | Trois validations ou plus pour un parcours complet. | Accord borné. | 14 |
| C6 | Dossier en Markdown et PDF seulement. | Excel et PowerPoint générés par l'app. | 16, 17 |

## 2. Phases

| # | Phase | Version | Dépend de | Jours |
|---|---|---|---|---|
| 10 | [Rafraîchissement](10-rafraichissement/README.md) | 4.1 | 05 | 1–2 |
| 11 | [Créer et décrire](11-creation-et-brief/README.md) | 4.1 | 10 | 3–4 |
| 12 | [Premières hypothèses](12-premieres-hypotheses/README.md) | 4.1 | 11 | 3–4 |
| 13 | [Rôles joués par l'agent](13-roles-joues-par-l-agent/README.md) | 4.1 | 11, 12 | 2–3 |
| 14 | [Accord de parcours](14-accord-de-parcours/README.md) | 4.1 | 11–13 | 4–5 |
| 15 | [Acteurs simulés](15-acteurs-simules/README.md) | 4.2 | 13 | 4–5 |
| 16 | [Export Excel](16-export-excel/README.md) | 4.2 | 10 | 3–4 |
| 17 | [Export PowerPoint](17-export-powerpoint/README.md) | 4.2 | 16 (15) | 4–5 |

**Total** : 24–32 jours-développeur.

```
10 ─┬─▶ 11 ─▶ 12 ─▶ 13 ─┬─▶ 14 ─▶ jalon E (V4.1)
    │                   └─▶ 15 ─┐
    └─▶ 16 ─────────────────────┴─▶ 17 ─▶ jalon F (V4.2)
```

- **Jalon E** : avec Claude Code puis un second agent, « j'ai une idée de dépôt
  de boissons à Abidjan » aboutit à un run final expliqué, sans fournisseur IA
  configuré et avec au plus deux validations.
- **Jalon F** : le même projet produit un classeur et un pitch dont tous les
  chiffres sont égaux à ceux du run.

## 3. Conventions propres à ces versions

- **Protocole** : `1.20.0` en phase 10. Les phases suivantes prennent le numéro
  mineur suivant à leur livraison, une seule à la fois.
- **Catalogue** : 16 outils aujourd'hui, 19 au plus en fin de V4.1
  (`create_project`, `propose_brief`, `get_role_guide`). Les exports passent par
  `export_report` et n'ajoutent pas d'outil.
- **Écriture** : hypothèses et événements dans une branche `agent/…` ; brief en
  version `draft` ; aucune suppression.
- **Chiffres** : aucun document n'est construit à partir d'un chiffre fourni par
  l'agent.

## 4. Ordre de sacrifice

1. Phase 17 (PowerPoint) ; le PDF et Excel restent.
2. Phase 15 (acteurs).

**Jamais coupés** : bornes de l'accord de parcours, validation dans l'app,
journal, étiquette « simulé ».

## 5. Risques

| Risque | Mitigation | Phase |
|---|---|---|
| L'accord assouplit la règle « chaque écriture est validée » | ADR 0024, portée minimale, revue de sécurité | 14 |
| Hypothèses inventées par l'agent | Source ou « estimation » obligatoire et visible | 12 |
| Avis simulé pris pour une étude | Étiquette dans l'app et les exports | 15 |
| Coût en contexte du catalogue | 19 outils au plus, consignes lues à la demande | 11–13 |

## 6. Décisions associées

- [ADR 0024](../adr/0024-accord-de-parcours.md) — accord de parcours.
- [ADR 0025](../adr/0025-roles-et-acteurs-externes.md) — rôles et acteurs.
