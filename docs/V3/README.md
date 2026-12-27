# Documentation V3→V4 — Agents externes

Ce dossier contient la spécification de la V4 et son découpage d'implémentation :
ouvrir See The Future aux agents IA de l'utilisateur (Claude, Codex, Gemini
CLI…) par MCP et par une CLI, sans renoncer au local-first ni à la règle « le
moteur calcule ».

| Document | Rôle |
|---|---|
| [`V4-AGENTS.md`](V4-AGENTS.md) | Spécification produit (intentions, §0–11). |
| [`PLAN-IMPLEMENTATION-V4.md`](PLAN-IMPLEMENTATION-V4.md) | **Document maître** : recherche et conséquences, 9 phases, graphe de dépendances, jalons, budgets, risques. |
| [`PLAN-V4.1-V4.2.md`](PLAN-V4.1-V4.2.md) | Suite : projet de bout en bout, acteurs simulés, Excel et PowerPoint (phases 10 à 17). |
| [`PLAN-V4.101.md`](PLAN-V4.101.md) | Étape suivante, avant la V4.2 : modèles de calcul, choix par l'IA, cinq langues (phases 18 à 24). |
| `01-…` à `25-…` | Une phase = un dossier = un `README.md` exécutable (livrables, lots, contrats, tests, critères d'acceptation). |

Décisions associées : [ADR 0022](../adr/0022-passerelle-agents-externes.md)
(architecture) et [ADR 0023](../adr/0023-securite-agents-externes.md)
(sécurité, permissions, validation), puis
[ADR 0024](../adr/0024-accord-de-parcours.md) (accord de parcours) et
[ADR 0025](../adr/0025-roles-et-acteurs-externes.md) (rôles et acteurs). Pour la
V4.101 : [ADR 0026](../adr/0026-modeles-de-calcul.md) (modèles de calcul),
[ADR 0027](../adr/0027-choix-du-modele.md) (choix du modèle) et
[ADR 0028](../adr/0028-langues.md) (langues).

## Par où commencer

1. Lire `PLAN-IMPLEMENTATION-V4.md` en entier (20 min).
2. Lire la phase assignée et ses phases amont.
3. Ne jamais modifier `packages/protocol/schema/messages.schema.json` hors des
   phases qui l'annoncent, et toujours relancer `npm run protocol:generate`.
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
| 10 — Rafraîchissement | **terminée** (2026-12-24) | Protocole `1.20.0`, relecture après l'écriture d'un agent, dernier run par branche |
| 11 — Créer et décrire | **terminée** (2026-12-24), parcours réel validé avec Claude Code | [`README.md`](11-creation-et-brief/README.md) |
| 12 — Premières hypothèses | **terminée** (2026-12-24), parcours réel validé avec Claude Code | [`README.md`](12-premieres-hypotheses/README.md) |
| 13 — Rôles joués par l'agent | **terminée** (2026-12-24), parcours réels avec Claude Code et OpenCode | [`README.md`](13-roles-joues-par-l-agent/README.md) |
| 14 — Accord de parcours | **terminée** (2026-12-24), parcours réel avec Claude Code ; relecture humaine de la sécurité à faire | [`README.md`](14-accord-de-parcours/README.md) |
| 15 — Acteurs simulés | codé (V4.2) | [`README.md`](15-acteurs-simules/README.md) |
| 16 — Export Excel | codé (V4.2) | [`README.md`](16-export-excel/README.md) |
| 17 — Export PowerPoint | codé (V4.2) | [`README.md`](17-export-powerpoint/README.md) |
| 18 — Moteur multi-modèles et devise | **terminée** (2026-12-24), protocole `1.25.0` | [`README.md`](18-moteur-multi-modeles/README.md) |
| 19 — Modèle « service » | **terminée** (2026-12-24), protocole `1.26.0`, moteur `0.5.0` | [`README.md`](19-modele-service/README.md) |
| 20 — Choix du modèle | **terminée** (2026-12-24), protocole `1.27.0` | [`README.md`](20-choix-du-modele/README.md) |
| 21 — Modèle « abonnement » | **terminée** (2026-12-24), protocole `1.28.0`, moteur `0.6.0` | [`README.md`](21-modele-abonnement/README.md) |
| 22 — Cinq langues | **fait** (2026-12-24), protocole `1.29.0` ; relecture native à faire | [`README.md`](22-cinq-langues/README.md) |
| 23 — Production, emprunt, retards | **terminée** (2026-12-25), protocole `1.30.0`, moteur `0.7.0` | [`README.md`](23-modele-production/README.md) |
| 24 — Remarques des essais | **code terminé** (2026-12-25), protocole `1.31.0` ; essais Codex, Gemini, Claude Desktop, Windows, macOS et mesure de #9 à faire | [`README.md`](24-remarques-des-essais/README.md) |
| 25 — Installeurs | en cours, [ADR 0030](../adr/0030-installeurs.md) ; Windows et macOS à vérifier en CI | [`README.md`](25-installeurs/README.md) |

## Règle d'or

En cas de contradiction, **le plan maître et les phases priment sur la spec**,
et `CLAUDE.md` prime sur tout. La V4 ne doit casser aucune règle de la V3.
