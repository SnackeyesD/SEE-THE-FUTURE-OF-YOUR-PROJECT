# Phase 09 — Durcissement & distribution

> **Objectif** : prouver que la passerelle est sûre, compatible avec les
> principaux agents et simple à installer, puis mettre à jour la documentation
> et les textes légaux.

**Références** : `V4-AGENTS.md` §8, §10, §11 ; plan maître §8.
**Dépend de** : toutes les phases retenues.
**Débloque** : la release V4.
**Profil** : senior + tous ; 4–5 jours.
**Jalon D** : installation en un clic dans Claude Desktop, tests de sécurité et
de compatibilité verts.

---

## 1. Contexte

Une passerelle vers les données de l'utilisateur est une surface d'attaque.
Cette phase la teste comme telle, puis la rend facile à adopter.

## 2. Périmètre

**Inclus** : revue de sécurité, tests de compatibilité, paquet `.mcpb`,
documentation, politique de confidentialité, règles `CLAUDE.md`, checklist de
release.

**Exclu** : publication dans un annuaire MCP, serveur distant.

## 3. Livrables

- [ ] `securite.md` : modèle de menace rejoué, résultats des tests.
- [ ] `compatibilite.md` : parcours par client et version.
- [ ] Paquet `.mcpb` construit en CI et bouton « Installer dans Claude
      Desktop ».
- [ ] Guide utilisateur, politique de confidentialité, `CHANGELOG.md`,
      `CLAUDE.md` (règles V4) à jour.
- [ ] Section « Agents externes » ajoutée à `docs/release/checklist.md`.

## 4. Tâches détaillées

### Lot A — Sécurité

- [ ] Aucun port TCP ouvert (vérification `ss`/`netstat` sur les trois OS).
- [ ] Socket inaccessible à un autre utilisateur ; jeton absent des logs, du
      journal, des diagnostics et des lignes de configuration.
- [ ] Injection : projet piégé (brief, noms, événements) ; l'agent ne reçoit
      aucune instruction dans les métadonnées d'outil.
- [ ] Refus : chaque outil `ask` refusé ou expiré ne laisse aucune écriture.
- [ ] Fuzzing léger des messages MCP reçus par la passerelle.

### Lot B — Compatibilité

- [ ] Claude Code, Claude Desktop, Codex CLI, Gemini CLI : connexion, lecture,
      simulation, proposition, annulation.
- [ ] Cursor et Copilot : connexion et lecture.
- [ ] Inspector MCP : conformité `2026-07-28`.

### Lot C — Distribution

- [ ] `manifest.json` MCPB pointant vers l'exécutable installé (mode `mcp`).
- [ ] Bouton d'installation : génère le paquet localement et l'ouvre avec
      Claude Desktop ; affiche la commande exacte avant exécution.

### Lot D — Documentation

- [ ] Guide utilisateur : « Connecter un agent IA » (≤ 1 page).
- [ ] Politique de confidentialité : ce qu'un agent externe peut lire, ce qui
      part ensuite vers le fournisseur de l'agent, comment révoquer.
- [ ] Règles V4 dans `CLAUDE.md` (spec §10).

## 5. Critères d'acceptation

- [ ] Tous les tests du lot A verts sur Windows et Linux, macOS si disponible.
- [ ] Parcours du lot B consignés.
- [ ] Un utilisateur installe via `.mcpb` et lit ses projets dans Claude
      Desktop sans aide.

## 6. Tests

| Test | Attendu |
|---|---|
| Scan des ports | Aucun port de l'app |
| Jeton dans les sorties | Absent partout |
| Projet piégé | Données balisées, aucune action non demandée |
| Refus et délai | Base inchangée |
| `.mcpb` | Installation et connexion en un clic |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Client qui change de version MCP | Version visée explicite, tests consignés |
| Revue de sécurité tardive | Tests de refus écrits dès les phases 02–05 |

## 8. Definition of Done

- [ ] Livrables versionnés ; checklist de release à jour.
- [ ] **Jalon D** validé.
