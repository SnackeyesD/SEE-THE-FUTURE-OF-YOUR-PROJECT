# Audit V4 — passerelle pour agents externes

> Audit du code au 2026-12-17, sur la chaîne de PR #11 → #17 (protocole
> `1.17.0`, migration `0007`). Il confronte la spec V4 au code réel et fixe les
> choix techniques de la phase 02.

## 1. Constats

| # | Constat | Conséquence |
|---|---|---|
| A1 | Le shell Rust n'utilise aucun runtime async : threads `std`, canaux `mpsc`, un thread lecteur par sidecar. | Socket locale en synchrone : un thread d'écoute, un thread par connexion. Crate `interprocess` 2 (socket Unix et named pipe Windows, API synchrone). |
| A2 | `main.rs` déclare `windows_subsystem = "windows"` en release. | Le mode `mcp` utilise les handles stdio hérités du processus parent, qui restent valides pour un exécutable GUI. À vérifier sur VM Windows (phase 09). |
| A3 | `Dispatcher::dispatch` route les réponses par `id` et publie les notifications `agent.*` et `simulation.*` vers l'interface. | Les réponses de `gateway.message` suivent le chemin normal ; les notifications sortantes vers un agent (progression, phase 04) passeront par un nouveau préfixe `gateway.`. |
| A4 | Le sidecar exécute `agent.turn`, `provider.*` sur un pool de 4 workers ; le store est accessible hors du thread principal par `OwnerThreadProxy` (ADR 0020). | `gateway.message` rejoint `BACKGROUND_METHODS` : un appel d'agent ne bloque jamais la boucle RPC. |
| A5 | Aucune table de réglages applicatifs dans `see_storage`. | Réglages de la passerelle dans `gateway.json` (dossier de données du sidecar) jusqu'à la migration `0008` (phase 05). |
| A6 | Le trousseau (`keychain.rs`) accepte toute référence `seefuture:*`. | Jeton stocké sous `seefuture:gateway:token`. |
| A7 | `project.list`, `project.open`, `project.scenario.get/list`, `project.run.list/compare`, `project.version.list`, `simulation.provenance`, `benchmark.lookup`, `template.list` existent ; les runs portent `seed` et `engineVersion`. | Tous les outils de lecture (phase 03) s'appuient sur l'existant. |
| A8 | `project.scenario.branch` crée une branche depuis une source ; `project_service.compare_runs` renvoie `sameSeed` et `sameEngineVersion`. | Propositions (phase 05) et `compare_runs` (phase 04) sans nouveau code moteur. |
| A9 | Le dossier de données de Tauri (`app_data_dir`) est `dirs::data_dir()/com.seethefuture.desktop`. | Le pont, lancé sans Tauri, retrouve la socket avec la crate `dirs`. |

## 2. Décisions de la phase 01

### 2.1 Bibliothèque MCP

**Sous-ensemble implémenté dans le sidecar**, plutôt que le SDK Python
officiel :

- les messages arrivent déjà découpés, relayés par Rust ; le SDK suppose qu'il
  possède son transport (stdio, HTTP) et sa boucle asyncio ;
- le sous-ensemble utile est petit : négociation de version, `tools/list`,
  `tools/call`, `ping`, erreurs ; plus tard la progression et l'annulation ;
- aucune dépendance ajoutée au sidecar empaqueté.

Versions acceptées : `2026-07-28` (sans poignée de main, version portée par
chaque requête) et `2025-11-25`, `2025-06-18` (poignée de main `initialize`),
encore envoyées par de nombreux clients. À réévaluer si le sous-ensemble
grossit (MCP Apps, Tasks).

### 2.2 Transport local

- Unix : socket `<dossier de données>/run/agents.sock`, dans un dossier `0700`,
  puis `chmod 0600` sur le chemin (macOS refuse `fchmod` sur une socket),
  supprimée à l'arrêt et au démarrage si orpheline.
- Windows : named pipe `see-the-future-agents` (espace de noms local de
  `interprocess`), réservé à l'utilisateur courant. ACL à vérifier sur VM
  (phase 09).
- Trames : une ligne JSON par message (NDJSON), comme le sidecar. Première
  ligne du pont : `{"token": "…", "client": "…"}`.

### 2.3 Extension Tasks

Décision de la phase 04 : **non utilisée**. Les calculs d'un agent durent
quelques secondes (run final de 5 000 tirages, grille plafonnée à 25×25) ;
`notifications/progress` et `notifications/cancelled`, gérés par tous les
clients, suffisent. À réexaminer si un outil dépasse le délai de relais de
120 s ou si les clients exigent les tâches.

## 3. Risques ouverts

- Comportement de stdio en mode GUI Windows (A2).
- ACL du named pipe Windows.
- Taille réelle du catalogue : plafond de 16 outils à tenir.
