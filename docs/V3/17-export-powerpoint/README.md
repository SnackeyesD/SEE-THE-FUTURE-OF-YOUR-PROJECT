# Phase 17 — Export PowerPoint

> **Objectif** : un pitch `.pptx` de 8 à 10 diapositives, généré par l'application.

**Références** : [`PLAN-V4.1-V4.2.md`](../PLAN-V4.1-V4.2.md) ; ADR sur la génération Office (phase 16).
**Dépend de** : 16 ; 15 pour la diapositive des avis.
**Débloque** : jalon F.
**Profil** : intermédiaire Python ; 4–5 jours.

---

## 1. Contexte

Le dossier PDF se lit ; un pitch se présente. Le contenu existe déjà dans le
dossier.

## 2. Périmètre

**Inclus** : plan de pitch fixe, graphiques, notes de l'orateur.

**Exclu** : mise en page libre ; images générées.

## 3. Livrables

- [ ] Générateur dans `packages/reporting`.
- [ ] Format `pptx` dans l'écran Résultats et `export_report`.

## 4. Tâches détaillées

### Lot A — Contenu

- [ ] Problème, client, offre, modèle économique, hypothèses clés, résultats, trésorerie, risques, avis simulés, demande.
- [ ] Une diapositive sans donnée est omise, pas inventée.
- [ ] Graine et version du moteur en pied de page des diapositives chiffrées.

### Lot B — Rendu

- [ ] Charte de l'application ; graphiques natifs et modifiables.
- [ ] Textes longs coupés proprement, texte complet dans les notes.

## 5. Critères d'acceptation

- [ ] 8 à 10 diapositives pour un projet complet, sans débordement.
- [ ] Chaque chiffre est égal à celui du run.

## 6. Tests

| Test | Attendu |
|---|---|
| Projet complet | 8 à 10 diapositives |
| Brief partiel | Diapositives absentes omises |
| Texte de 4 000 caractères | Aucun débordement |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Rendu différent selon le logiciel | Vérification dans PowerPoint et LibreOffice |
| Pitch trop affirmatif | Fourchettes et probabilité de perte toujours présentes |

## 8. Definition of Done

- [ ] Tests verts ; captures relues ; guide et CHANGELOG à jour.
