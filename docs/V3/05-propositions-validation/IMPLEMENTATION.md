# Phase 05 — Notes d'implémentation

> État au 2026-12-18. Écarts et points ouverts par rapport au
> [`README.md`](README.md) de la phase.

## Livré

| Élément | Où |
|---|---|
| `propose_hypotheses`, `propose_events`, `create_project_from_template`, `export_report` (permission `ask`, non destructifs) | `sidecar/gateway_proposals.py` |
| Courtier de validation : attente bloquante de 120 s, annulation par l'agent, réponse unique, « Toujours autoriser » | `ApprovalBroker` (même fichier) |
| Règle de l'utilisateur prioritaire sur le défaut `ask`, jamais sur `deny` | `McpServer._decide` (`sidecar/mcp_server.py`) |
| Notifications `gateway.approval.request` / `gateway.approval.closed` ; méthodes `gateway.approval.respond`, `gateway.approval.pending`, `gateway.permission.list`, `gateway.permission.revoke` (protocole `1.19.0`) | protocole, `sidecar/rpc.py`, `src-tauri/src/lib.rs` |
| Événement Tauri `gateway:approval` ; délai de relais porté à 180 s | `src-tauri/src/sidecar.rs` |
| Migration `0008` : `gateway_permissions` (client, outil, décision) et `gateway_journal` (1 000 dernières entrées, sans arguments ni résultats) | `see_storage/migrations`, `repositories.py` |
| Branche par défaut : la plus récente **hors** `agent/…` (`ScenarioRepository.default`), utilisée partout où « la branche active » était la plus récente | storage, sidecar |
| Fenêtre de validation non bloquante (coin de l'écran), diff calculé par l'app (`diffScenarios`), compte à rebours, demande d'attention si l'app est en arrière-plan | `components/gateway/ApprovalCenter.tsx` |
| Liste des règles « Toujours autoriser » révocables | `ExternalAgentsPanel.tsx` |
| Badge « proposée par <client> » sur les branches | `BranchList.tsx` |

## Choix

- **Branche active inchangée.** L'application ouvrait jusqu'ici la branche la
  plus récente ; une branche d'agent serait donc devenue la branche courante.
  `ScenarioRepository.default` écarte les branches `agent/…` (sauf si le
  projet n'a qu'elles), et tous les appels qui cherchaient « le scénario du
  projet » passent par elle : données du projet, simulation, versions,
  rapport, agent interne, outils de la passerelle.
- **Validation dans l'outil, pas dans le serveur.** Chaque proposition est
  validée par le moteur (`Scenario`, puis `resolve` du modèle : clés connues,
  bornes, catalogue d'événements, fenêtre ≤ horizon) **avant** d'ouvrir une
  fenêtre ; une proposition invalide ou sans effet n'atteint jamais
  l'utilisateur.
- **Écriture en une transaction**, sur le thread propriétaire du store, après
  une seconde vérification que l'agent interne ne travaille pas sur le projet.
- **Journal persistant.** Chaque appel d'outil (lecture comprise) écrit une
  ligne dans `gateway_journal` ; c'est la seule écriture d'un refus.
- **Export** : l'application construit et télécharge le dossier elle-même ;
  l'agent reçoit « exporté », jamais un chemin ni un contenu. Un
  téléchargement impossible répond `failed`.

## Tests

- Sidecar (`tests/test_gateway_proposals.py`, 12 tests) : acceptation
  (branche `agent/claude-code/…`, parent = source, branche par défaut
  inchangée) ; refus et délai (comptage de toutes les tables du projet
  identique) ; hypothèse hors bornes, clé inconnue, proposition sans effet
  (aucune fenêtre) ; `agent_busy` ; « Toujours autoriser » mémorisé puis
  révoqué ; « Toujours autoriser » ignoré sur un refus ; événements hors
  catalogue ou hors horizon ; projet depuis un modèle ; export sans chemin ;
  annulation par l'agent pendant la fenêtre.
- Storage : migration d'une base v7 peuplée vers v8 (projet, branches dont une
  archivée, run épinglé) avec sauvegarde `workspace.v7.bak` ; journal borné ;
  branche d'agent jamais par défaut.
- Interface : fenêtre (diff, accepter avec mémorisation, refuser, expiration,
  reprise au montage, export réussi ou en échec), règles révocables, badge.

## Écarts

- **Elicitation MCP** non envoyée : la validation se fait seulement dans
  l'application, ce que le plan accepte (« la réponse de l'app prime »). Le
  relais ne sait pas encore porter une requête du serveur vers le client.
- **Notification système** remplacée par une demande d'attention de la
  fenêtre (`requestUserAttention` : barre des tâches, Dock), sans nouvelle
  dépendance. Un plugin de notifications pourra la compléter en phase 09.
- **Protocole `1.19.0`** pas encore publié ; il contient aussi les ajouts des
  phases 02 à 04 (`1.18.0`).
- **Journal et règles** : consultables et effaçables dans les réglages en
  phase 06 ; la liste des règles « Toujours autoriser » est déjà là.
- **Client déclaré** : la règle « Toujours autoriser » est indexée par le nom
  que l'agent déclare. Le jeton reste la seule authentification ; un autre
  agent connecté pourrait se déclarer sous le même nom.

## Points ouverts

- Jalon C dans l'application réelle, avec la phase 06 : proposition acceptée →
  branche visible et comparable ; refusée → aucune trace hors du journal.
- Revue senior des transactions (`_propose_branch`, migration `0008`).
