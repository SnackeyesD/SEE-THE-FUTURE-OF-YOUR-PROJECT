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

- [ ] Modèle `production`.
- [ ] Deux options communes à tous les modèles.
- [ ] Un projet d'exemple.

## 4. Tâches détaillées

### Lot A — Calcul

- [ ] Produit vendu = minimum de la demande, de la capacité et des matières disponibles.
- [ ] Coût des matières par unité, pertes, main-d'œuvre, coûts fixes.

### Lot B — Options communes

- [ ] Emprunt à mensualités constantes : les intérêts pèsent sur le profit, le capital seulement sur la trésorerie.
- [ ] Part des ventes payées en retard et délai en mois ; délai accordé par les fournisseurs.

## 5. Critères d'acceptation

- [ ] Un projet rentable mais à court d'argent est montré comme tel.
- [ ] Somme du capital remboursé égale au montant emprunté.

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

- [ ] Tests verts ; provenance, guide et exemples à jour.
