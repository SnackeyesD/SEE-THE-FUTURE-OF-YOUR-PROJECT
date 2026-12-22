# Plan d'implémentation V4 — Agents externes

> Document maître. Il transforme [`V4-AGENTS.md`](V4-AGENTS.md) en **9 phases
> livrables**. Chaque phase a son dossier et son `README.md` avec contrats, lots
> de tâches, tests et critères d'acceptation.

**Public** : développeur senior ou intermédiaire. Les phases indiquent le profil
recommandé et les points qui exigent une revue senior.

---

## 0. Objet et principes

La V4 ouvre See The Future aux agents IA de l'utilisateur. Un agent peut lire
les projets, lancer des simulations et **proposer** des changements que
l'utilisateur valide dans l'application.

Principes inchangés :

- **le LLM comprend et explique, le moteur calcule** — un agent externe est un
  LLM comme un autre ;
- **honnêteté de l'incertitude** — fourchettes, graine et version de moteur
  dans chaque réponse ;
- **local-first** — ni port réseau, ni cloud, ni fournisseur requis ;
- **l'utilisateur décide** — désactivé par défaut, écriture validée dans l'app.

Hypothèses de travail :

1. La V3 (`3.0.0`) est publiée et les PR #11 à #17 sont mergées : tour d'agent
   asynchrone (ADR 0020), erreurs structurées, Cloudflare (ADR 0021).
2. Clients de référence : **Claude Code, Codex CLI, Gemini CLI, Claude
   Desktop**. Cursor et Copilot sont testés en phase 09.
3. Équipe de référence : 1 senior Python/Rust + 1 intermédiaire TS. En solo,
   compter 6 à 8 semaines.

---

## 1. Recherche et conséquences

Recherche menée le 2026-12-17. Les chiffres de coût viennent souvent
d'éditeurs intéressés ; ils sont cités comme ordres de grandeur.

| # | Constat | Conséquence | Phase |
|---|---|---|---|
| R1 | La spec MCP `2026-07-28` supprime sessions et poignée de main ; chaque requête porte sa version. Les Tasks deviennent une extension. | Viser `2026-07-28` ; ne pas dépendre d'un état de session côté pont. Évaluer l'extension Tasks pour les runs longs. | 01, 02, 04 |
| R2 | stdio limite qui se connecte, pas ce que le serveur peut faire (OWASP, guide de sécurité MCP). | Le pont est un relais sans droits propres ; toute décision est prise dans l'app. | 02 |
| R3 | Les annotations d'outil sont indicatives ; une confirmation ne protège que si elle vient de l'extérieur du modèle. L'elicitation dépend du client. | Validation affichée dans l'app ; absence de réponse = refus. | 05 |
| R4 | Un serveur MCP chargé d'outils coûte cher en contexte ; la recherche d'outils différée des clients récents réduit l'écart avec une CLI. | Catalogue court (≤ 16 outils), descriptions concises ; CLI en complément. | 03, 07 |
| R5 | `SKILL.md` est lu par Claude Code, Codex, Gemini CLI, Cursor, Copilot et d'autres. | Un seul `SKILL.md` livré avec la CLI. | 07 |
| R6 | MCP Apps : interface HTML en iframe isolée, `connect-src 'none'` par défaut. | Éventail P10–P90 rendu par un bundle autonome issu de `@see/ui/viz`. | 08 |
| R7 | `.mcpb` installe un serveur local en un clic dans Claude Desktop ; l'annuaire ne les accepte plus. | Bouton d'installation depuis l'app, pas de publication en annuaire. | 09 |
| R8 | Figma et d'autres apps exposent un serveur local tant que l'app est ouverte. | Le pont exige l'app ouverte ; une seule écriture SQLite. | 02 |

Sources :
[spec 2026-07-28](https://blog.modelcontextprotocol.io/posts/2026-07-28/),
[changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog),
[sécurité MCP](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices),
[OWASP MCP](https://cheatsheetseries.owasp.org/cheatsheets/MCP_Security_Cheat_Sheet.html),
[annotations et validation](https://arxiv.org/pdf/2611.02527),
[MCP Apps](https://modelcontextprotocol.io/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp),
[MCPB](https://claude.com/docs/connectors/building/mcpb),
[Agent Skills](https://www.paperclipped.de/en/blog/agent-skills-open-standard-interoperability/),
[MCP vs CLI](https://hackernoon.com/mcp-vs-cli-for-ai-agents-what-70-claude-code-runs-actually-showed),
[apps Mac avec MCP](https://www.theodorehq.com/muse/blog/posts/mac-apps-with-mcp-server).

---

## 2. Découpage en 9 phases

| # | Phase | Objectif | Dépend de | Livrable clé | Jours | Profil |
|---|---|---|---|---|---|---|
| 01 | [Audit & décisions](01-audit-et-decisions/README.md) | Figer architecture, catalogue, sécurité | — | ADR 0022–0023, `audit.md` | 2–3 | Senior |
| 02 | [Pont & passerelle locale](02-pont-et-passerelle/README.md) | Socket + jeton, mode `mcp`, passerelle vide | 01 | `initialize`/`tools/list` bout en bout | 5–6 | Senior Rust + Python |
| 03 | [Outils de lecture](03-outils-lecture/README.md) | Catalogue §5.1, nettoyage des réponses | 02 | **Jalon A** | 4–5 | Intermédiaire Python |
| 04 | [Simulation & analyse](04-simulation-analyse/README.md) | Catalogue §5.2, progression, annulation | 03 | **Jalon B** | 4–5 | Senior Python |
| 05 | [Propositions & validation](05-propositions-validation/README.md) | Catalogue §5.3, branches `agent/…`, validation | 04 | **Jalon C** | 5–6 | Senior Python + TS |
| 06 | [Réglages, journal & UX](06-reglages-journal/README.md) | Écran « Agents externes », journal, révocation | 02 (05 pour la validation) | Activation en 2 min | 4–5 | Intermédiaire TS |
| 07 | [CLI & Skill](07-cli-et-skill/README.md) | `see` sur le même cœur, `SKILL.md` | 03 | Agents avec terminal | 3–4 | Intermédiaire Rust |
| 08 | [MCP Apps](08-mcp-apps/README.md) | Éventail interactif dans la conversation | 04 | Vue dans Claude | 3–4 | Senior TS |
| 09 | [Durcissement & distribution](09-durcissement-distribution/README.md) | Sécurité, compatibilité clients, `.mcpb`, docs | toutes | **Jalon D** | 4–5 | Senior + tous |

**Total** : 34–43 jours-développeur. À 2 personnes : 4–5 semaines. En solo :
6–8 semaines.

---

## 3. Graphe de dépendances et jalons

```
01 ─▶ 02 ─┬─▶ 03 ─┬─▶ 04 ─┬─▶ 05 ─┐
          │       │       └─▶ 08 ─┤
          │       └─▶ 07 ─────────┤
          └─▶ 06 ◀── (05) ────────┴─▶ 09
```

- **Jalon A — lecture** (fin 03) : un agent liste les projets et lit un run
  final avec sa graine. → premier test avec Claude Code et Codex.
- **Jalon B — pilotage** (fin 04) : un agent lance un run final, suit la
  progression, l'annule.
- **Jalon C — propositions** (fin 05 + 06) : une proposition crée une branche
  après validation ; un refus ne laisse aucune trace.
- **Jalon D — distribution** (fin 09) : installation en un clic dans Claude
  Desktop, tests de sécurité et de compatibilité verts.

---

## 4. Rôles

### 4.1 Ce qui exige un senior

- Socket locale, jeton et cycle de vie du pont (phase 02).
- Concurrence entre appels externes, tours d'agent internes et simulations
  (phases 02, 04).
- Validation dans l'app et garantie « refus = aucune écriture » (phase 05).
- Isolation et CSP des vues MCP Apps (phase 08).
- Revue de sécurité finale (phase 09).

### 4.2 Ce qu'un intermédiaire peut porter seul

- Outils de lecture et leurs schémas (phase 03).
- Écran de réglages, journal, textes (phase 06).
- CLI et `SKILL.md` (phase 07).
- Documentation et guide utilisateur (phase 09).

### 4.3 Règles de collaboration

Celles du plan V3 §4.3 s'appliquent, en particulier : **un seul propriétaire du
protocole** à la fois, contrat avant code, revue senior sur les zones du §4.1.

---

## 5. Conventions transverses

### 5.1 Contrats et versionnement

- **Protocole IPC** : `1.17.0` aujourd'hui → `1.18.0` en phase 02 (méthodes
  `gateway.*` d'état et de réglages) → `1.19.0` en phase 05 (demande et réponse
  de validation). `protocol:generate` puis `protocol:check`.
- **Version MCP visée** : `2026-07-28`. Le pont refuse proprement une version
  inconnue.
- **Catalogue d'outils** : un fichier déclaratif dans la passerelle, versionné
  (`catalogVersion`). Les schémas d'entrée et de sortie dérivent des définitions
  de `messages.schema.json` ; aucun schéma écrit à la main des deux côtés.
- **Migration** : `0008` pour le journal des agents et les permissions par
  client (phases 05–06).

### 5.2 Règles de calcul

Celles du plan V3 §5.2, plus :

- un `draft` demandé par un agent n'est jamais persisté ;
- toute réponse chiffrée porte la graine, la version de moteur et le `runId`.

### 5.3 Tests

| Niveau | Outil | Où |
|---|---|---|
| Passerelle | pytest + faux client MCP | `apps/desktop/src-tauri/sidecar/tests/` |
| Pont | `cargo test` + socket de test | `apps/desktop/src-tauri/src/` |
| Contrat MCP | Inspector MCP + script de conformité | `scripts/mcp/` |
| UI | Vitest + Testing Library | `apps/desktop/src/**/*.test.tsx` |
| Compatibilité | Parcours manuels consignés | `docs/V3/09-…/compatibilite.md` |

### 5.4 Performance

| Mesure | Cible | Plafond |
|---|---|---|
| Ouverture du pont jusqu'à `tools/list` | ≤ 300 ms | 1 s |
| `list_projects` (50 projets) | ≤ 50 ms | 200 ms |
| Surcoût du pont sur `run_simulation` final | ≤ 20 ms | 100 ms |
| Mémoire du pont | ≤ 30 Mo | 60 Mo |

Mesures consignées dans `docs/perf/` ; les budgets V3 ne doivent pas régresser
de plus de 20 %.

### 5.5 Sécurité et vie privée

Voir [`V4-AGENTS.md`](V4-AGENTS.md) §8 et l'ADR 0023.

---

## 6. Priorités et ordre de sacrifice

Du premier au dernier :

1. **Phase 08 entière** (MCP Apps) — les réponses restent textuelles et
   structurées.
2. **`.mcpb`** (phase 09, lot C) — la ligne de configuration à copier suffit.
3. **`sensitivity`** (phase 04) — `goal_seek` et `compare_runs` restent.

**Jamais coupés** : sécurité du pont, validation dans l'app, journal, outils de
lecture, désactivation par défaut.

---

## 7. Risques

| Risque | Impact | Mitigation | Phase |
|---|---|---|---|
| Écriture sans validation | Perte de confiance, données modifiées | Branches `agent/…`, refus par défaut, tests « refus = rien » | 05 |
| Jeton exposé | Accès d'un autre programme | Trousseau, socket `0600`, révocation, journal | 02, 06 |
| Injection via un texte de projet | Agent détourné | Descriptions figées, données balisées | 03 |
| Agent qui invente des chiffres | Pitch faux | Réponses structurées + rappel de provenance + MCP Apps | 03, 08 |
| Spécification MCP qui bouge | Clients incompatibles | Version visée explicite, tests de compatibilité | 02, 09 |
| Concurrence avec l'agent interne | `agent_busy`, données incohérentes | Même verrou par projet que l'ADR 0020 | 04, 05 |
| Coût en contexte | Agent lent ou cher | ≤ 16 outils, CLI en complément | 03, 07 |

---

## 8. Definition of Done globale

Celle du plan V3 §11, plus :

- [ ] la passerelle est désactivée sur une installation neuve ;
- [ ] aucun port TCP ouvert par l'application ;
- [ ] chaque outil a ses tests de refus (permission `deny`, app fermée, jeton
      invalide) ;
- [ ] la politique de confidentialité et le guide utilisateur sont à jour.

---

## 9. Traçabilité avec la spec V4

| Exigence spec | Phase(s) |
|---|---|
| §4 architecture | 01, 02 |
| §5.1 lecture | 03 |
| §5.2 simulation | 04 |
| §5.3 propositions | 05 |
| §5.4 forme des réponses | 03 |
| §6 permissions, journal | 05, 06 |
| §7 expérience | 06 |
| §8 sécurité | 02, 09 |
| §9 tranches | 03–09 |
| §10 règles `CLAUDE.md` | 09 |

---

## 10. Index des phases

1. [Phase 01 — Audit & décisions](01-audit-et-decisions/README.md)
2. [Phase 02 — Pont & passerelle locale](02-pont-et-passerelle/README.md)
3. [Phase 03 — Outils de lecture](03-outils-lecture/README.md)
4. [Phase 04 — Simulation & analyse](04-simulation-analyse/README.md)
5. [Phase 05 — Propositions & validation](05-propositions-validation/README.md)
6. [Phase 06 — Réglages, journal & UX](06-reglages-journal/README.md)
7. [Phase 07 — CLI & Skill](07-cli-et-skill/README.md)
8. [Phase 08 — MCP Apps](08-mcp-apps/README.md)
9. [Phase 09 — Durcissement & distribution](09-durcissement-distribution/README.md)
