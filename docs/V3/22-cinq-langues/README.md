# Phase 22 — Application en cinq langues

> **Objectif** : utiliser l'application en anglais, espagnol, français, allemand ou portugais, hors ligne.

**Références** : [`PLAN-V4.101.md`](../PLAN-V4.101.md) ; [ADR 0028](../../adr/0028-langues.md).
**Dépend de** : 18.
**Débloque** : jalon G.
**Profil** : senior TS + Python ; 8–10 jours ; relecteur natif par langue.

---

## 1. Contexte

Tous les textes sont en français dans le code. Les nombres et les dates sont
formatés en `fr-FR`. Le moteur et le sidecar renvoient aussi des phrases.

## 2. Périmètre

**Inclus** : interface, erreurs, événements, rapports, réponses de l'IA, aide principale.

**Exclu** : chinois ; langues écrites de droite à gauche ; traduction des textes de l'utilisateur.

## 3. Livrables

- [x] Catalogues `packages/i18n` (en, es, fr, de, pt-BR), lus par React et par Python.
- [x] Choix de la langue dans les Réglages ; langue du système au premier lancement.
- [x] Contrôle CI `i18n:check`.

## 4. Tâches détaillées

### Lot A — Socle

- [x] Module typé : clé, variables, pluriels par `Intl.PluralRules` ; repli sur l'anglais.
- [x] Nombres, dates et devises formatés selon la langue ; la devise reste celle du projet.

### Lot B — Extraction

- [x] Écrans, composants `@see/ui`, vue MCP Apps. CLI `see` : en anglais, comme les outils MCP.
- [x] Moteur et sidecar : provenance, explication et rapport traduits par les mêmes catalogues.
- [x] Rapports Markdown et PDF dans la langue choisie.

### Lot C — IA et agents

- [x] L'agent interne et l'explication répondent dans la langue choisie ; le validateur numérique accepte les formats des cinq langues.
- [x] Noms et descriptions des outils MCP figés dans une seule langue, l'anglais ; l'agent répond dans la langue de l'utilisateur.

### Lot D — Traduction

- [x] Glossaire métier par langue avant de traduire.
- [ ] Relecture par une personne native avant de retirer l'étiquette « bêta » d'une langue.
- [x] Textes légaux : la version française fait foi jusqu'à leur validation.

## 5. Critères d'acceptation

- [ ] Aucun texte français visible quand une autre langue est choisie, hors textes de l'utilisateur.
- [x] Changer de langue ne modifie aucun chiffre et ne demande pas de redémarrage.
- [x] Aucun accès réseau pour traduire.

## 6. Tests

| Test | Attendu |
|---|---|
| Clé absente ou variable différente dans une langue | `i18n:check` échoue |
| Pseudo-langue aux textes 40 % plus longs | Aucun bouton coupé dans les écrans critiques |
| « 1,234.5 » et « 1.234,5 » | Lus correctement dans la bonne langue |
| Descriptions d'outils MCP | Identiques dans toutes les langues |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Traduction fausse d'un terme financier | Glossaire, relecture native, étiquette « bêta » |
| Mauvaise lecture d'un nombre saisi | Champ validé selon la langue, valeur comprise affichée |
| Textes allemands plus longs | Pseudo-langue en CI |

## 8. Definition of Done

- [ ] ADR 0028 accepté ; règle ajoutée à `CLAUDE.md`.
- [ ] README et guide en anglais ; captures dans les cinq langues.

## 9. État (2026-12-24)

**Fait** : écrans, vue MCP Apps, rapports Markdown et PDF, provenance, explication, réponses
de l'IA interne, projets d'exemple et fenêtres de validation, en cinq langues. Outils MCP,
commande `see` et Skill en anglais. README et guide en anglais. Protocole `1.29.0`
(`app.setLanguage`). Termes : [`glossaire.md`](glossaire.md).

**Reste** :

- motifs d'erreur du sidecar et du shell : une phrase traduite les introduit, le détail reste
  en français ; de même pour les réponses d'erreur et les notices envoyées aux agents, et le
  texte des consignes de rôle ;
- pseudo-langue 40 % plus longue en CI : jsdom ne mesure pas la mise en page, il faut un
  navigateur ; l'allemand a été contrôlé à l'œil ;
- captures dans les cinq langues ;
- relecture par une personne native, langue par langue.
