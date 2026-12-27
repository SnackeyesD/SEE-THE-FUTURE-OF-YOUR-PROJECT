# Phase 25 — Installeurs

> **Objectif** : installer et essayer l'application sans rien compiler.

**Références** : [ADR 0030](../../adr/0030-installeurs.md),
[`checklist.md`](../../release/checklist.md).
**Dépend de** : V4.2.
**Débloque** : essais par de vrais utilisateurs.

---

## 1. Périmètre

**Inclus** : moteur embarqué, installeurs Windows, macOS (Apple Silicon) et Linux (`.deb`),
contrôle automatique, aide à l'installation.

**Exclu** : signature, mise à jour automatique, AppImage, Mac Intel.

## 2. Livrables

- [x] `npm run sidecar:build` : moteur Python empaqueté et vérifié.
- [x] `npm run installers` : installeur du système courant et empreinte SHA-256.
- [x] Moteur lancé sans fenêtre de console sous Windows.
- [x] Commande `self-test`.
- [x] Workflow `installers.yml` pour les trois systèmes.
- [x] Aide à l'installation, en français et en anglais.
- [ ] Workflow vert sur Windows et macOS.
- [ ] Pré-version `3.0.0-beta.3` publiée avec les installeurs.

## 3. Critères d'acceptation

- [ ] Installation, simulation et désinstallation sans Python, Node ni Rust, sur les trois systèmes.
- [ ] Une personne extérieure installe l'application avec la seule page d'aide.

## 4. Suites

- Signature Windows et macOS.
- AppImage avec un chemin stable, Mac Intel, mise à jour automatique.
