# Phase 08 — MCP Apps

> **Objectif** : afficher l'éventail P10–P90 et les KPI d'un run directement
> dans la conversation de l'agent, rendus par le code de See The Future, pour
> que l'utilisateur voie les vrais chiffres plutôt qu'une paraphrase.

**Références** : `V4-AGENTS.md` §3 ; plan maître §1 (R6) ; ADR 0012.
**Dépend de** : 04.
**Débloque** : 09.
**Profil** : senior TS ; 3–4 jours.
**Coupable en premier** (plan maître §6).

---

## 1. Contexte

L'extension MCP Apps (`io.modelcontextprotocol/ui`, stable depuis le
2026-01-26) permet à un outil de référencer une ressource `ui://` en
`text/html;profile=mcp-app`, affichée dans une iframe isolée. Sans directive
CSP, l'hôte interdit toute connexion réseau.

## 2. Périmètre

**Inclus** : vue « résultats d'un run » (KPI + éventail) liée à `get_results`
et `run_simulation`.

**Exclu** : cockpit interactif, 3D, modification depuis la vue.

## 3. Livrables

- [ ] Bundle HTML autonome construit depuis `@see/ui/viz` (aucune ressource
      externe).
- [ ] Ressource `ui://see-the-future/run-results` déclarée par la passerelle.
- [ ] Repli texte identique pour les clients sans MCP Apps.

## 4. Tâches détaillées

- [ ] Construire le bundle (Vite, une seule page, CSS et police embarquées),
      taille ≤ 150 kB gzip.
- [ ] Les données arrivent par le résultat de l'outil ; la vue ne calcule rien
      (règle « un seul producteur de chiffres »).
- [ ] Aucun appel d'outil initié par la vue dans cette phase.
- [ ] Négocier l'extension via les capacités ; ne rien envoyer si le client ne
      la déclare pas.
- [ ] Thème clair et sombre, texte alternatif, « non disponible » respecté.

## 5. Critères d'acceptation

- [ ] Dans Claude Desktop, `get_results` affiche l'éventail et les KPI avec la
      graine.
- [ ] Les chiffres de la vue sont identiques à ceux du cockpit.
- [ ] Aucun réseau depuis l'iframe (vérifié par la CSP par défaut).

## 6. Tests

| Test | Attendu |
|---|---|
| Client sans MCP Apps | Réponse texte seule |
| Run sans résultat détaillé | Vue « non disponible » |
| Bundle | Aucune URL externe (test statique) |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Support inégal selon les clients | Repli texte, fonction coupable |
| Bundle lourd | Seuls les composants `viz` utiles, `bundle:check` |

## 8. Definition of Done

- [ ] Tests verts ; `ui:check` et `bundle:check` verts.
- [ ] Capture consignée pour deux clients.
