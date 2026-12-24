# Phase 16 — Export Excel

> **Objectif** : un classeur `.xlsx` complet, généré par l'application depuis un run final.

**Références** : [`PLAN-V4.1-V4.2.md`](../PLAN-V4.1-V4.2.md) ; ADR sur la génération Office à écrire en lot A.
**Dépend de** : 10.
**Débloque** : 17.
**Profil** : intermédiaire Python ; 3–4 jours.

---

## 1. Contexte

Banques et associés demandent un tableur. Si l'agent le construit, il recopie les
chiffres et peut se tromper.

## 2. Périmètre

**Inclus** : hypothèses, résultats, trésorerie mensuelle, provenance.

**Exclu** : formules qui recalculent la simulation ; import d'un classeur.

## 3. Livrables

- [ ] Décision documentée : bibliothèque ou écriture directe du format.
- [ ] Générateur dans `packages/reporting`.
- [ ] Format `xlsx` dans l'écran Résultats et `export_report`.

## 4. Tâches détaillées

### Lot A — Décision

- [ ] Comparer taille, licence et maintenance ; la dépendance éventuelle reste hors du moteur.

### Lot B — Contenu

- [ ] Feuilles : Résumé, Hypothèses, Trésorerie P10/P50/P90, Événements, Provenance.
- [ ] Cellules numériques typées ; « non disponible » plutôt que 0.
- [ ] Texte de l'utilisateur jamais interprété comme une formule.

## 5. Critères d'acceptation

- [ ] Chaque chiffre du classeur est égal à celui du run.
- [ ] Le fichier s'ouvre sans alerte dans Excel et LibreOffice.

## 6. Tests

| Test | Attendu |
|---|---|
| Relecture du classeur | Valeurs identiques au run |
| Texte commençant par `=` | Stocké comme texte |
| Deux exports du même run | Contenu identique |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Injection de formule | Type texte forcé, test dédié |
| Taille du sidecar | Mesurée avant et après |

## 8. Definition of Done

- [ ] Tests verts ; guide et CHANGELOG à jour.
