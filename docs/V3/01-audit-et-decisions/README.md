# Phase 01 — Audit & décisions

> **Objectif** : confronter la spec V4 au code réel, figer l'architecture du
> pont, le catalogue d'outils et le modèle de sécurité avant toute ligne de
> code.

**Références** : `V4-AGENTS.md` §4–§8 ; plan maître §1, §5.
**Dépend de** : V3 publiée, PR #11 à #17 mergées.
**Débloque** : toutes les phases.
**Profil** : senior ; 2–3 jours.

---

## 1. Contexte

La passerelle réutilise trois briques existantes dont il faut vérifier les
contrats réels :

- la boucle RPC du sidecar et ses méthodes en arrière-plan (ADR 0011, 0020) ;
- le modèle de permissions `agent_core.permissions` (`allow`/`ask`/`deny`) ;
- les branches et versions de scénario (ADR 0014, phase V3 13).

## 2. Périmètre

**Inclus** : audit, ADR, catalogue d'outils figé, maquette de l'écran de
réglages, choix de la bibliothèque MCP.

**Exclu** : code de production.

## 3. Livrables

- [x] `audit.md` : méthodes réutilisables, écarts, risques de concurrence.
- [x] ADR 0022 — architecture de la passerelle (pont, socket, sidecar).
- [x] ADR 0023 — sécurité, permissions et validation des agents externes.
- [x] `catalogue-outils.md` : nom, description, schéma d'entrée et de sortie,
      méthode appelée, annotations, permission par défaut, pour chaque outil.
- [ ] Maquette basse fidélité de « Réglages → Agents externes ». *Reportée en phase 06 ; un panneau minimal existe.*

## 4. Tâches détaillées

### Lot A — Audit du code

- [ ] Lister les méthodes de `rpc.py` utilisées par chaque outil ; noter celles
      qui tournent sur le thread principal et leur durée typique.
- [ ] Vérifier comment `project.run.list` et le payload de run exposent
      P10/P50/P90, graine, version de moteur.
- [ ] Vérifier la création de branche (`project.scenario.branch`) et son
      comportement si le nom existe.
- [ ] Repérer les champs qui contiennent un chemin, un nom de fichier ou un
      texte libre à baliser.

### Lot B — Choix techniques

- [ ] Bibliothèque MCP : SDK Python officiel (v2 compatible `2026-07-28`) dans
      le sidecar, ou implémentation minimale du sous-ensemble utilisé. Critères :
      taille du sidecar empaqueté, licence, prise en charge de la révision
      `2026-07-28`, dépendances transitives.
- [ ] Transport local : socket Unix et named pipe Windows depuis Rust ;
      vérifier l'empaquetage et les ACL.
- [ ] Mode sans fenêtre de l'exécutable Tauri (`see-the-future mcp`) : vérifier
      le démarrage sans WebView et l'absence d'écriture sur stdout hors
      protocole.
- [ ] Extension Tasks : utile pour `run_simulation` final et `sensitivity`, ou
      progression simple suffisante ?

### Lot C — Sécurité

- [ ] Modèle de menace : autre programme local, page web, texte de projet
      malveillant, agent trop zélé, jeton copié dans un dépôt.
- [ ] Emplacement et droits de la socket par OS.
- [ ] Règles de nettoyage des réponses (chemins, clés, courriels).

## 5. Critères d'acceptation

- [ ] Chaque outil du catalogue a une méthode existante ou une tâche identifiée.
- [ ] ADR 0022 et 0023 acceptés.
- [ ] Le choix de bibliothèque MCP est mesuré (taille ajoutée au sidecar).
- [ ] Aucune décision ne contredit `CLAUDE.md`.

## 6. Tests

Aucun test de production ; un prototype jetable (pont + `tools/list` factice)
peut valider les choix du lot B.

## 7. Risques

| Risque | Mitigation |
|---|---|
| SDK MCP trop lourd pour le sidecar | Implémentation minimale du sous-ensemble utilisé |
| Named pipe Windows mal sécurisé | ACL explicite limitée à l'utilisateur, test sur VM |
| Catalogue trop large | Plafond de 16 outils, revue produit |

## 8. Definition of Done

- [ ] Livrables versionnés dans ce dossier et dans `docs/adr/`.
- [ ] Plan maître mis à jour si l'audit change une phase.
