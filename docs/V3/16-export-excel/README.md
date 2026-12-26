# Phase 16 — Export Excel

> **Objectif** : un classeur `.xlsx` complet, généré par l'application depuis un run final.

**Références** : [`PLAN-V4.1-V4.2.md`](../PLAN-V4.1-V4.2.md) ; [ADR 0029](../../adr/0029-generation-office.md).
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

- [x] Décision documentée : bibliothèque ou écriture directe du format.
- [x] Générateur dans `packages/reporting`.
- [x] Format `xlsx` dans l'écran Résultats et `export_report`.

## 4. Tâches détaillées

### Lot A — Décision

- [x] Comparer taille, licence et maintenance ; la dépendance éventuelle reste hors du moteur.

### Lot B — Contenu

- [x] Feuilles : Résumé, Hypothèses, Trésorerie P10/P50/P90, Événements, Provenance.
- [x] Cellules numériques typées ; « non disponible » plutôt que 0.
- [x] Texte de l'utilisateur jamais interprété comme une formule.

## 5. Critères d'acceptation

- [x] Chaque chiffre du classeur est égal à celui du run.
- [ ] Le fichier s'ouvre sans alerte dans Excel et LibreOffice (LibreOffice vérifié, Excel à essayer).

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

- [x] Tests verts ; guide et CHANGELOG à jour.

## 9. Réalisation

- **Écriture directe** du format, sans dépendance : le sidecar n'embarque aucune
  bibliothèque de plus.
- **Essai réel** : export demandé par Claude Code et par `see`, accepté dans l'application,
  sur un projet de food truck. Les 133 valeurs du run comparées sont toutes dans le classeur.
- **Défauts plus anciens révélés par l'essai, corrigés** :
  - un run lancé depuis l'application garde son détail en base ; le dossier ne le cherchait
    que dans un fichier et refusait donc l'export, PDF et Markdown compris ;
  - après une modification des hypothèses, le dossier les affichait à côté des anciens
    résultats ;
  - la langue pouvait ne pas atteindre le moteur local au démarrage : l'envoi est
    maintenant confirmé et répété. La cause exacte n'a pas été reproduite.
- **Non inclus** : les avis simulés (phase 15) restent dans le dossier Markdown et PDF.
