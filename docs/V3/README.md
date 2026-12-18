# Documentation V3→V4 — Agents externes

Ce dossier contient la spécification de la V4 et son découpage d'implémentation :
ouvrir See The Future aux agents IA de l'utilisateur (Claude, Codex, Gemini
CLI…) par MCP et par une CLI, sans renoncer au local-first ni à la règle « le
moteur calcule ».

| Document | Rôle |
|---|---|
| [`V4-AGENTS.md`](V4-AGENTS.md) | Spécification produit (intentions, §0–11). |
| [`PLAN-IMPLEMENTATION-V4.md`](PLAN-IMPLEMENTATION-V4.md) | **Document maître** : recherche et conséquences, 9 phases, graphe de dépendances, jalons, budgets, risques. |
| `01-…` à `09-…` | Une phase = un dossier = un `README.md` exécutable (livrables, lots, contrats, tests, critères d'acceptation). |

Décisions associées : [ADR 0022](../adr/0022-passerelle-agents-externes.md)
(architecture) et [ADR 0023](../adr/0023-securite-agents-externes.md)
(sécurité, permissions, validation).

## Par où commencer

1. Lire `PLAN-IMPLEMENTATION-V4.md` en entier (20 min).
2. Lire la phase assignée et ses phases amont.
3. Ne jamais modifier `packages/protocol/schema/messages.schema.json` hors des
   phases 02 et 05, et toujours relancer `npm run protocol:generate`.
4. Tout écart au plan se consigne dans un ADR et, si nécessaire, dans le plan
   maître.

## État d'avancement

| Phase | Statut | Livrables |
|---|---|---|
| 01 — Audit & décisions | **terminée** (2026-12-17), maquette des réglages reportée en phase 06 | [`audit.md`](01-audit-et-decisions/audit.md), [`catalogue-outils.md`](01-audit-et-decisions/catalogue-outils.md), ADR 0022–0023 |
| 02 — Pont & passerelle locale | **terminée** (2026-12-17), tests Windows et clients réels en attente | [`IMPLEMENTATION.md`](02-pont-et-passerelle/IMPLEMENTATION.md), `see-the-future mcp`, socket + jeton, sous-ensemble MCP, protocole `1.18.0`, panneau minimal |
| 03 — Outils de lecture | **terminée** (2026-12-17), jalon A à valider avec deux clients | [`IMPLEMENTATION.md`](03-outils-lecture/IMPLEMENTATION.md), 8 outils, nettoyage commun, schémas issus du protocole |
| 04 — Simulation & analyse | **terminée** (2026-12-18), jalon B à valider avec deux clients | [`IMPLEMENTATION.md`](04-simulation-analyse/IMPLEMENTATION.md), 4 outils, progression et annulation MCP, calculs hors de la file du cockpit |
| 05 — Propositions & validation | **terminée** (2026-12-18), jalon C à valider avec la phase 06 | [`IMPLEMENTATION.md`](05-propositions-validation/IMPLEMENTATION.md), 4 propositions, fenêtre de validation, migration `0008`, protocole `1.19.0` |
| 06 — Réglages, journal & UX | **terminée** (2026-12-18), test d'utilisabilité à faire | [`IMPLEMENTATION.md`](06-reglages-journal/IMPLEMENTATION.md), permissions par outil, journal, indicateur d'activité, guide |
| 07 — CLI & Skill | **terminée** (2026-12-18), essais avec trois agents à faire | [`IMPLEMENTATION.md`](07-cli-et-skill/IMPLEMENTATION.md), commande `see`, Skill, installation depuis les réglages |
| 08 — MCP Apps | **terminée** (2026-12-18), captures dans deux clients à faire | [`IMPLEMENTATION.md`](08-mcp-apps/IMPLEMENTATION.md), vue « résultats d'un run » (éventail et KPI) |
| 09 — Durcissement & distribution | **livrée** (2026-12-18), jalon D à valider (parcours clients, `.mcpb` réel) | [`IMPLEMENTATION.md`](09-durcissement-distribution/IMPLEMENTATION.md), [`securite.md`](09-durcissement-distribution/securite.md), [`compatibilite.md`](09-durcissement-distribution/compatibilite.md) |

## Règle d'or

En cas de contradiction, **le plan maître et les phases priment sur la spec**,
et `CLAUDE.md` prime sur tout. La V4 ne doit casser aucune règle de la V3.
