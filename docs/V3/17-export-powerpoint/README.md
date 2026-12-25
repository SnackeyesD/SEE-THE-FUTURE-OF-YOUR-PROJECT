# Phase 17 — Export PowerPoint

> **Objectif** : un pitch `.pptx` de 8 à 10 diapositives, généré par l'application.

**Références** : [`PLAN-V4.1-V4.2.md`](../PLAN-V4.1-V4.2.md) ; [ADR 0029](../../adr/0029-generation-office.md).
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

- [x] Générateur dans `packages/reporting`.
- [x] Format `pptx` dans l'écran Résultats et `export_report`.

## 4. Tâches détaillées

### Lot A — Contenu

- [x] Problème, client, offre, modèle économique, hypothèses clés, résultats, trésorerie, risques, avis simulés, demande.
- [x] Une diapositive sans donnée est omise, pas inventée.
- [x] Graine et version du moteur en pied de page des diapositives chiffrées.

### Lot B — Rendu

- [x] Charte de l'application ; graphiques natifs et modifiables.
- [x] Textes longs coupés proprement, texte complet dans les notes.

## 5. Critères d'acceptation

- [x] 8 à 10 diapositives pour un projet complet, sans débordement.
- [x] Chaque chiffre est égal à celui du run.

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

- [x] Tests verts ; captures relues ; guide et CHANGELOG à jour.

## 9. Réalisation

- **Plan** : couverture, problème et client, offre, modèle économique, hypothèses clés,
  résultats, trésorerie, risques, avis simulés, financement et prochaines étapes.
- **Écriture directe** du format, sans dépendance. Les deux graphiques (trésorerie et
  contribution des hypothèses) sont natifs et embarquent leurs valeurs brutes.
- **Débordement** : estimé avec des largeurs majorées, testé avec 4 000 caractères et dans les
  cinq langues.
- **Relecture** : captures relues dans LibreOffice ; structure relue par `python-pptx`, hors du
  projet. **PowerPoint lui-même reste à essayer.**
