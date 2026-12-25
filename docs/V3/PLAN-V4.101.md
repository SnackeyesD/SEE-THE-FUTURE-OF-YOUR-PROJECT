# Plan V4.101 — Un moteur et une application pour tous

> Suite de [`PLAN-V4.1-V4.2.md`](PLAN-V4.1-V4.2.md). Ses conventions et ses
> règles de sécurité s'appliquent, sauf mention ici. Ordre validé le 2026-12-24.
> La V4.101 passe **avant** la V4.2 (acteurs simulés, Excel, PowerPoint).

## 0. Objet

La V4.1 mène un projet de l'idée aux résultats, mais seulement pour un dépôt de
revente, en français. La V4.101 prend en compte les remarques faites pendant les
travaux :

- quatre modèles de calcul au lieu d'un ;
- un modèle **proposé par l'IA** et modifiable par l'utilisateur ;
- cinq langues : anglais, espagnol, français, allemand, portugais ;
- la devise du projet partout, sans pays supposé.

## 1. Constats de départ

| # | Constat | Conséquence | Phase |
|---|---|---|---|
| D1 | Une activité de service n'a pas de modèle : l'agent s'arrête. | Modèle `service`. | 19 |
| D2 | `retail_depot` est écrit en dur dans l'interface, le rapport et les événements. | Déclaration unique par modèle. | 18 |
| D3 | « FCFA » est l'unité du moteur ; `XOF` est la devise par défaut. | Unité neutre, devise du projet. | 18 |
| D4 | Ni investissement, ni emprunt, ni démarrage progressif, ni retard de paiement. | Options communes à tous les modèles. | 19, 23 |
| D5 | L'utilisateur ne sait pas quel modèle choisir. | Proposition de l'IA, choix final à l'utilisateur. | 20 |
| D6 | Textes, nombres et dates en français seulement. | Cinq langues, hors ligne. | 22 |
| D7 | Exemples et référentiels centrés sur une région. | Exemples variés, absence de référentiel annoncée. | 24 |

## 2. Phases

| # | Phase | Dépend de | Jours |
|---|---|---|---|
| 18 | [Moteur multi-modèles et devise](18-moteur-multi-modeles/README.md) | 12 | 4–5 |
| 19 | [Modèle « service »](19-modele-service/README.md) | 18 | 4–5 |
| 20 | [Choix du modèle](20-choix-du-modele/README.md) | 19 | 3–4 |
| 21 | [Modèle « abonnement »](21-modele-abonnement/README.md) | 19, 20 | 3–4 |
| 22 | [Cinq langues](22-cinq-langues/README.md) | 18 | 8–10 |
| 23 | [Production, emprunt, retards](23-modele-production/README.md) | 19 | 6–8 |
| 24 | [Remarques des essais](24-remarques-des-essais/README.md) | 18 | 3–4 |

**Total** : 31–40 jours-développeur.

```
18 ─┬─▶ 19 ─┬─▶ 20 ─▶ 21 ─┐
    │       └─▶ 23 ───────┤
    ├─▶ 22 ───────────────┼─▶ jalon G (V4.101) ─▶ V4.2 (15 à 17)
    └─▶ 24 ───────────────┘
```

Les phases se livrent dans l'ordre de leur numéro.

- **Jalon G** : une agence web en EUR, un SaaS en USD et un café en BRL vont de
  l'idée au run final, chacun dans une langue différente, avec un modèle proposé
  par l'agent. Pour l'un d'eux, l'utilisateur change ce modèle.

## 3. Conventions propres à cette version

- **Nom** : « V4.101 » désigne cette étape du plan. Les numéros publiés de
  l'application suivent le versionnage sémantique, à part.
- **Protocole** : numéro mineur suivant à chaque phase qui le modifie, à partir
  de `1.25.0`.
- **Moteur** : un modèle ou une option vide ne change aucun résultat existant ;
  chaque hypothèse garde son slot de tirage `hyp:<clé>`.
- **Textes** : dès la phase 22, aucun nouveau texte visible n'est écrit
  directement dans un composant.

## 4. Ordre de sacrifice

1. Option « délais de paiement » (phase 23).
2. Métriques avancées de l'abonnement (phase 21).
3. Une langue dont la relecture n'est pas faite reste en « bêta ».

**Jamais coupés** : résultats existants identiques, choix final du modèle par
l'utilisateur, fonctionnement hors ligne.

## 5. Risques

| Risque | Mitigation | Phase |
|---|---|---|
| Résultats existants modifiés | Fichiers `golden`, tests de préfixe | 18, 19, 23 |
| Mauvais modèle proposé | Raison affichée, changement simple, « aucun ne convient » permis | 20 |
| Traduction financière fausse | Glossaire, relecture native, étiquette « bêta » | 22 |
| Trop d'hypothèses à remplir | Options repliées et vides par défaut | 19, 23 |

## 6. Plus tard

Location, agriculture et élevage, commission ; arabe et japonais. Aucun de ces
sujets n'est planifié.

## 7. Décisions associées

- [ADR 0026](../adr/0026-modeles-de-calcul.md) — modèles de calcul et options.
- [ADR 0027](../adr/0027-choix-du-modele.md) — choix du modèle.
- [ADR 0028](../adr/0028-langues.md) — langues.
