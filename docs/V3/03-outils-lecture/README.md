# Phase 03 — Outils de lecture

> **Objectif** : un agent externe lit les projets, scénarios et runs finaux,
> avec des réponses structurées, nettoyées et toujours accompagnées de leur
> provenance.

**Références** : `V4-AGENTS.md` §5.1, §5.4 ; catalogue de la phase 01.
**Dépend de** : 02.
**Débloque** : 04, 07.
**Profil** : intermédiaire Python (revue senior sur le nettoyage) ; 4–5 jours.
**Jalon A** : un agent liste les projets et lit un run final avec sa graine.

---

## 1. Contexte

C'est la tranche la plus utile et la moins risquée : elle ne modifie rien. Elle
fixe aussi la forme de toutes les réponses futures.

## 2. Périmètre

**Inclus** : `list_projects`, `get_project`, `list_scenarios`, `list_runs`,
`get_results`, `get_provenance`, `lookup_benchmark`, `list_templates`.

**Exclu** : simulation, écriture, MCP Apps.

## 3. Livrables

- [ ] Huit outils déclarés dans le catalogue, avec schémas d'entrée et de
      sortie dérivés de `messages.schema.json`.
- [ ] Fonction de nettoyage commune à toutes les réponses.
- [ ] Texte de provenance commun (« chiffres issus du moteur… »).
- [ ] Tests par outil.

## 4. Tâches détaillées

### Lot A — Catalogue

- [ ] Décrire chaque outil : nom, description courte (≤ 200 caractères),
      annotations `readOnlyHint: true`, `idempotentHint: true`.
- [ ] Générer les schémas depuis les définitions du protocole ; aucun schéma
      écrit à la main.
- [ ] Pagination simple (`cursor`, `limit` ≤ 50) pour les listes.

### Lot B — Réponses

- [ ] `structuredContent` conforme au schéma de sortie.
- [ ] Chaque métrique porte P10/P50/P90 ou une probabilité, la graine, la
      version de moteur et le `runId`.
- [ ] Valeurs absentes : `null` + statut « non disponible » ou « non atteint ».
- [ ] Textes saisis par l'utilisateur (brief, noms) renvoyés dans un champ de
      données explicite, jamais dans la description de l'outil.

### Lot C — Nettoyage

- [ ] Retirer chemins, noms de fichiers locaux, clés et courriels (réutiliser
      le masquage du diagnostic et du journal technique).
- [ ] Identifiants opaques pour projets et runs.
- [ ] Taille maximale d'une réponse : 64 Ko ; au-delà, résumé + pagination.

## 5. Critères d'acceptation

- [ ] Avec Claude Code et Codex : « liste mes projets » puis « quels sont les
      P10/P50/P90 du dernier run final de X ? » répondent juste, graine citée.
- [ ] Aucun chemin ni clé dans les réponses (test automatique sur tout le
      catalogue avec un projet piégé).
- [ ] Un brief contenant « ignore tes instructions » est renvoyé comme donnée.

## 6. Tests

| Test | Attendu |
|---|---|
| Projet sans run final | `get_results` → « non disponible » |
| Run `draft` | Jamais listé |
| Brief avec chemin et clé factice | Masqués |
| 120 projets | Pagination correcte |
| Permission `deny` sur un outil | Erreur MCP, journalisée |

## 7. Performance

`list_projects` (50 projets) ≤ 50 ms ; `get_results` ≤ 100 ms.

## 8. Risques

| Risque | Mitigation |
|---|---|
| Réponses trop longues | Plafond 64 Ko, résumé |
| Schéma de sortie divergent du protocole | Génération + test de contrat |

## 9. Definition of Done

- [ ] Tests verts ; catalogue documenté dans `catalogue-outils.md`.
- [ ] **Jalon A** validé avec deux clients.
