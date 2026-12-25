# Phase 23 — Production et restauration, emprunt et paiements en retard

> **Objectif** : simuler une activité qui transforme des matières, et les effets du crédit sur la trésorerie.

**Références** : [`PLAN-V4.101.md`](../PLAN-V4.101.md) ; [ADR 0026](../../adr/0026-modeles-de-calcul.md).
**Dépend de** : 19.
**Débloque** : jalon G.
**Profil** : senior Python ; 6–8 jours.

---

## 1. Contexte

Un café, un food truck, une marque artisanale ou un atelier achète des
matières, les transforme avec une capacité limitée et en perd une partie.

## 2. Périmètre

**Inclus** : modèle `production`, options communes « emprunt » et « délais de paiement ».

**Exclu** : recettes détaillées ; plusieurs produits ; emprunt à taux variable.

## 3. Livrables

- [x] Modèle `production`.
- [x] Deux options communes à tous les modèles.
- [x] Un projet d'exemple.

## 4. Tâches détaillées

### Lot A — Calcul

- [x] Produit vendu = minimum de la demande, de la capacité et des matières disponibles.
- [x] Coût des matières par unité, pertes, main-d'œuvre, coûts fixes.

### Lot B — Options communes

- [x] Emprunt à mensualités constantes : les intérêts pèsent sur le profit, le capital seulement sur la trésorerie.
- [x] Part des ventes payées en retard et délai en mois ; délai accordé par les fournisseurs.

## 5. Critères d'acceptation

- [x] Un projet rentable mais à court d'argent est montré comme tel.
- [x] Somme du capital remboursé égale au montant emprunté.

## 6. Tests

| Test | Attendu |
|---|---|
| Emprunt à 0 % | Mensualités égales au capital divisé par la durée |
| Tout est payé avec deux mois de retard | Profit inchangé, trésorerie décalée |
| Options vides | `golden` inchangés |
| Emprunt plus long que l'horizon | Capital restant dû affiché |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Trop d'hypothèses à saisir | Options repliées et vides par défaut |
| Impayés confondus avec les retards | Deux hypothèses distinctes |

## 8. Definition of Done

- [x] Tests verts ; provenance, guide et exemples à jour.

## 9. Notes de réalisation

- **Production** : ventes = min(demande, min(capacité, matières) × (1 − pertes)). Les
  unités fabriquées sont les ventes divisées par (1 − pertes) : on ne fabrique que ce
  qui sera vendu, plus les pertes. Pas de stock de produits finis.
- **Occupation** : unités fabriquées, pertes comprises, sur la capacité théorique.
- **Emprunt** : reçu au début du mois 1, première mensualité à la fin du mois 1. La
  dernière mensualité solde le prêt. Pas de différé ni de taux variable.
- **Délais** : le solde de trésorerie est corrigé des montants encore dus. Un délai de
  1,5 mois règle la moitié au bout d'un mois, l'autre au bout de deux.
- **Impayés** : hypothèse distincte des retards. Ils comptent comme une charge le mois
  de la vente, et n'entrent pas dans les ventes à encaisser.
- **Achats fournisseurs** : arrivages (dépôt), coût variable (service, abonnement) ou
  matières (production). Salaires et coûts fixes sont toujours payés dans le mois.
- **Options liées** : `needs` et `refines` déclarent qu'un montant emprunté demande un
  taux et une durée. Le moteur refuse une saisie incomplète plutôt que de supposer 0 %.
- **Alerte** : profit médian positif et trésorerie négative dans plus de 30 % des runs.
- **Point mort** : comprend les intérêts moyens et déduit les impayés du prix.
- **Versions** : protocole `1.30.0`, moteur `0.7.0`. Les trois anciens modèles sont
  identiques au bit près sur leurs scénarios d'exemple.

**Parcours réel** (2026-12-25, Linux) : l'exemple de Berlin a été importé dans l'application
en allemand, puis simulé ; l'alerte « Rentable, mais à court d'argent » s'affiche (trésorerie
négative dans 48,8 % des runs) et les chiffres sont ceux de `see`. Claude Code a mené un food
truck à Mexico jusqu'au run final en choisissant `production`, avec son emprunt. Deux défauts
corrigés : les longs libellés sortaient du graphique de sensibilité, et une option déjà
enregistrée restait cachée dans l'écran Hypothèses. Windows et macOS n'ont pas été essayés.
