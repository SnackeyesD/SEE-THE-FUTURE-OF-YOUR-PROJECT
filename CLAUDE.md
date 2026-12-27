# CLAUDE.md — règles du dépôt

## Principes non négociables

- Les clés API ne vont que dans le trousseau OS ; jamais en base, en logs, ni en variables versionnées.
- Toute communication avec un fournisseur IA passe par `packages/providers` (aucun appel direct ailleurs).
- Les champs propres à un fournisseur (ex. raisonnement) sont normalisés avant d'entrer dans l'historique commun.
- Toute sortie LLM structurée est validée par schéma ; en cas d'échec, boucle de réparation limitée à N essais.
- Aucun script généré n'est exécuté sans revue humaine et sans sandbox.
- L'app doit rester utilisable hors ligne (avec modèle local) : ne jamais rendre le cloud obligatoire.
- Les types IPC sont générés depuis `packages/protocol` ; ne pas les écrire à la main des deux côtés.
- Le LLM comprend et explique ; le moteur calcule. Aucun chiffre de simulation ne vient du LLM.

## Règles V3 — cockpit interactif

- **Un seul producteur de chiffres** : le moteur. Aucun calcul de simulation, d'agrégat, de percentile ou de probabilité dans React, Rust ou le LLM.
- **Reproductibilité d'abord** : mêmes tirages de base pour tous les runs ; les `n` premiers runs d'un calcul à `N` runs sont identiques. Toute modification de l'échantillonnage exige des tests de préfixe (ADR 0010).
- **Événements** : `startMonth` est 1-based et `durationMonths` inclusif ; occurrence et magnitude sont tirées une fois par run dans des slots dédiés `event:<id>:...`. Un événement désactivé ne consomme aucun tirage et ne doit jamais changer les tirages des hypothèses. Le catalogue (`engine.events.EVENT_CATALOG`) est une donnée, pas des `if` dans le modèle.
- **Un run `draft` n'est jamais persisté** et n'est jamais épinglable. Seul un run `final` peut être enregistré, épinglé ou comparé (ADR 0011, 0014). Un **run final** est un calcul de qualité `final` (5 000 runs par défaut), terminé sans annulation, portant sa graine, sa version de moteur et son `runId`.
- **Une comparaison exige la même graine** et la même version de moteur ; sinon l'UI doit avertir explicitement.
- **Pas d'interpolation de chiffres** pour simuler une fluidité : on peut animer l'apparition d'un résultat, jamais ses valeurs. La cible est 30–60 i/s réels, pas une promesse de 50 i/s.
- **Toujours des fourchettes** : P10/P50/P90 et probabilités viennent du payload ; l'UI affiche « non disponible » ou « non atteint », jamais `0` par défaut.
- **Dataviz** : conserver et étendre `@see/ui/viz` (SVG/canvas, tokens, `ui:check`). ECharts, uPlot et dockview sont refusés sauf preuve mesurée (ADR 0012).
- **3D** : Three.js + `@react-three/fiber`, chargement paresseux, détection WebGL, repli heatmap 2D obligatoire. Aucune information exclusive à la 3D (ADR 0013).
- **État UI** : Zustand + commandes inversibles pour les entrées. Les **résultats ne sont pas annulables** : undo restaure les entrées et invalide le run courant (ADR 0014).
- **Pas de nouvelle dépendance de calcul dans le moteur** : numpy et pydantic uniquement. Les lois sont inversées explicitement, sans scipy.
- **Protocole** : `1.8.0` (métriques), `1.9.0` (événements), `1.10.0` (IPC de flux), `1.11.0` (surface/goal seek), `1.12.0` (provenance), `1.15.0` (exemple/dossier), `1.16.0` (export PDF), `1.17.0` (flux et annulation d'agent, ADR 0020), `1.18.0` (passerelle agents externes, ADR 0022), `1.19.0` (propositions validées dans l'app, ADR 0023), `1.20.0` (rafraîchissement après l'écriture d'un agent), `1.21.0` (création de projet et brief par un agent), `1.22.0` (modèles de calcul et premières hypothèses par un agent), `1.23.0` (consignes de rôle pour un agent externe), `1.24.0` (accord de parcours, ADR 0024), `1.25.0` (métriques de stock facultatives, devise obligatoire à la création, ADR 0026), `1.26.0` (modèle `service`, métriques de capacité, ADR 0026), `1.27.0` (choix du modèle, ADR 0027), `1.28.0` (modèle `subscription`, clients actifs et revenu récurrent, ADR 0026), `1.29.0` (langue des rapports, explications et réponses de l'IA, ADR 0028), `1.30.0` (modèle `production`, emprunt et délais de paiement, ADR 0026), `1.31.0` (lieu d'un référentiel), `1.32.0` (avis d'acteurs simulés, ADR 0025), `1.33.0` (export Excel, ADR 0029), `1.34.0` (export PowerPoint). Un seul propriétaire du schéma à la fois ; `protocol:generate` puis `protocol:check` obligatoires. `MethodName` ne contient que les méthodes requêtables ; les notifications serveur (ex. `simulate.progress`) vivent dans `NotificationName`.
- **Modèles de calcul** : un modèle déclare ses hypothèses, groupes, cibles d'événements et métriques dans `engine.models` ; l'UI (`MODEL_CATALOG`, généré par `npm run catalog:generate`), le rapport, la provenance et la passerelle lisent cette déclaration, jamais une copie. Une métrique absente vaut `null` (« non disponible »). Les unités monétaires sont neutres (`currency`, `currency/unit`, `currency/month`) ; aucune devise n'est supposée (ADR 0026). Une option commune (`COMMON_OPTIONS`) non saisie laisse tout résultat identique au bit près et n'apparaît pas dans la sensibilité ; un investissement est payé en trésorerie et amorti dans le profit, jamais compté deux fois. L'emprunt et les délais de paiement passent par `engine.models.financing` : seuls les intérêts et les impayés touchent le profit.
- **Choix du modèle** : l'IA propose un modèle avec sa raison, l'utilisateur décide ; un premier modèle ou un changement demandé par un agent est toujours validé, et changer crée une branche. Seules les hypothèses de même clé, libellé et unité sont reprises, les autres restent à compléter (ADR 0027).
- **Persistance** : migration `0006` pour branches/versions/qualité ; `0008` pour le journal et les règles des agents externes ; `0009` pour les avis simulés ; une branche `agent/…` n'est jamais la branche par défaut ; toute migration destructive exige un test sur base réelle et une sauvegarde.
- **Explication LLM** : payload de provenance minimal, validateur numérique côté sidecar, réparation limitée, repli déterministe hors ligne. Aucune clé, aucun chemin, aucun projet entier dans le payload, les logs ou le cache (ADR 0016).
- **Langues** (ADR 0028) : tout texte visible passe par `t`, `plural` ou `msg` (`@see/i18n` en TypeScript, `engine.i18n` en Python) ; le français est la clé, traduit dans `packages/i18n/locales`, et `i18n:check` bloque une traduction absente. La langue change la phrase et l'écriture d'un nombre, jamais sa valeur ; aucune traduction en ligne.
- **Performance** : toute régression > 20 % sur un budget de `docs/perf/baseline.md` bloque le merge. Mesurer sur la machine de référence modeste, pas sur un poste de développement rapide.
- **Hors ligne** : l'application reste utilisable sans fournisseur IA ; l'explication est alors déterministe.

## Règles V4 — agents externes

- **Passerelle désactivée par défaut**, aucun port TCP : socket locale `0600` (Unix) ou named pipe réservé à l'utilisateur (Windows), jeton de 256 bits dans le trousseau, comparé en temps constant, jamais journalisé (ADR 0022, 0023).
- **Un agent externe n'écrit que dans une branche `agent/…`**, après validation dans l'app, donnée pour une proposition ou pour un parcours borné (une connexion, un projet, 1 h, 20 écritures, en mémoire ; ADR 0024) ; création de projet, export et brief déjà validé se valident toujours un par un ; un refus ou un délai n'écrit rien ; aucun outil de suppression.
- **Catalogue unique** : tout outil externe est déclaré dans le catalogue de la passerelle (`gateway_service.catalog`), avec un schéma d'entrée issu de `packages/protocol` ; la CLI `see` et le serveur MCP exposent le même catalogue.
- **Réponses d'outils** : aucune clé, aucun chemin, aucun projet entier ; textes saisis par l'utilisateur uniquement sous `userText` ; descriptions d'outils figées dans le code.
- **Chiffres** : les outils et la vue MCP Apps ne renvoient que des chiffres du moteur, avec graine et version ; « non disponible » plutôt que 0.
- **Tests de sécurité** (`tests/test_gateway_security.py`, tests Rust de `gateway.rs`) obligatoires pour toute modification de la passerelle.

## Commandes

```powershell
npm install
npm run sidecar:sync
npm run sidecar:build
npm run installers
npm run protocol:generate
npm run dev
npm run dev:web
npm run typecheck
npm run protocol:check
npm run i18n:check
npm run layout:check
npm run mcp-app:build
npm run mcp-app:check
npm run secrets:check
npm test
npm run test -w @see/desktop
npm run sidecar:test
npm run sidecar:lint
npm run engine:sync
npm run engine:test
npm run engine:lint
npm run providers:sync
npm run providers:test
npm run providers:lint
npm run storage:sync
npm run storage:test
npm run storage:lint
npm run agent:sync
npm run agent:test
npm run agent:lint
npm run benchmarks:sync
npm run benchmarks:test
npm run benchmarks:lint
npm run reporting:sync
npm run reporting:test
npm run reporting:lint
npm run sandbox:test
npm run sandbox:lint
npm run bench
npm run bench:engine
npm run bench:sidecar
npm run bench:ui
```

## Structure

- `apps/desktop/src` : UI React.
- `apps/desktop/src-tauri` : shell Rust, supervision du sidecar.
- `apps/desktop/src-tauri/sidecar` : sidecar Python.
- `packages/protocol` : schéma unique et génération TS/Python.
- `packages/i18n` : langues, catalogues de traduction et leur contrôle.
- `packages/engine` : moteur de simulation (aucune dépendance UI/réseau).
- `packages/storage` : persistance SQLite, repositories et archives `.simproj`.
- `packages/agent-core` : orchestration LLM, outils validés, permissions et traces (aucun accès réseau direct).
- `packages/benchmarks` : chargement, vérification et lookup des référentiels signés.
- `packages/reporting` : dossier de pitch Markdown déterministe, sans recalcul.
- `data/benchmark-packs` : packs sourcés, schéma, clés publiques et outils de signature.
- `data/examples` : modèles de projets importables, versionnés et documentés.
- `docs/adr` : décisions d'architecture.
- `docs/perf` : machine de référence, baseline et rapports `npm run bench`.
- `docs/legal` : politique de confidentialité et CGU provisoires.
- `docs/release` : checklist de publication et procédure de rollback.
- `scripts/perf` : bancs moteur/sidecar/UI et orchestrateur.
- `docs/V2` : plan d'implémentation V3 et une phase par dossier.
- `docs/V3` : plan d'implémentation V4 (agents externes, MCP et CLI) et une phase par dossier.

## Conventions

- TypeScript strict ; Python typé ; Rust `clippy` sans avertissement.
- Ne pas ajouter de commentaires évidents. Documenter les décisions en ADR.
- Toute nouvelle commande IPC commence par son schéma dans `packages/protocol`.
- **Fichiers générés** : tout changement de `packages/protocol/schema/messages.schema.json` exige `npm run protocol:generate`, puis le commit des fichiers générés (`packages/protocol/src/generated.ts` et `apps/desktop/src-tauri/sidecar/sidecar/protocol_models.py`). Ne jamais les éditer à la main. La CI exécute `npm run protocol:check` dans les jobs web et Python : un schéma modifié sans régénération bloque le merge.
- **Vue MCP Apps** : `apps/desktop/src-tauri/sidecar/sidecar/ui/run-results.html` est générée depuis `apps/desktop/src/mcp-app` par `npm run mcp-app:build` ; ne pas l'éditer à la main. La CI exécute `npm run mcp-app:check` (à jour, aucune URL externe, ≤ 150 kB gzip).
- **Tests UI** : les parcours critiques (simulation, résultats, ouverture de projet) sont couverts par Vitest + Testing Library + jsdom dans `apps/desktop/src/**/*.test.tsx`. `npm test` exécute ces tests avec les tests du protocole.
- Ne pas committer de secrets, de bases locales, de `.simproj` ni de builds.
