# Phase 04 — Notes d'implémentation

> État au 2026-12-18. Écarts et points ouverts par rapport au
> [`README.md`](README.md) de la phase.

## Livré

| Élément | Où |
|---|---|
| `run_simulation`, `compare_runs`, `goal_seek`, `sensitivity` | `sidecar/gateway_compute.py` |
| Contexte d'appel : jeton d'annulation, progression limitée à 250 ms, registre des appels en cours, `notifications/cancelled`, limite de 60 appels par minute | `sidecar/mcp_server.py` |
| Notifications MCP traitées sur le thread principal (sans file), méthode `gateway.disconnect`, notification `gateway.event` | `sidecar/rpc.py`, protocole |
| Relais concurrent par connexion (8 requêtes au plus), écriture partagée, routage de `gateway.event` vers la bonne connexion, annulation à la fermeture | `src-tauri/src/gateway.rs`, `sidecar.rs`, `lib.rs` |
| Décision sur l'extension Tasks (non utilisée) | [`audit.md`](../01-audit-et-decisions/audit.md) §2.3 |

## Choix d'architecture

La file du cockpit (`SimulationService`) n'exécute qu'un job à la fois et un
nouveau calcul y **remplace** celui du même projet. Y faire passer un agent
aurait permis à un agent d'annuler le draft de l'utilisateur, et aurait fait
attendre les drafts derrière un run final externe. Les calculs d'un agent
appellent donc directement le moteur sur le worker de la passerelle, avec leur
propre `CancelToken`, sous un verrou global non bloquant (un calcul d'agent à
la fois). Le run final est enregistré par `project_service.persist_result`,
comme un run du cockpit, sur le thread propriétaire du store et seulement
s'il n'a pas été annulé.

## Tests

- 11 tests (`tests/test_gateway_compute.py`) : draft jamais en base et graine
  acceptée ; final enregistré avec la graine de la branche, graine refusée ;
  second calcul refusé ; final refusé pendant un tour de l'agent interne ;
  annulation par l'agent (rien en base, verrou libéré) ; fermeture de la
  connexion ; objectif impossible (« non atteint » + compromis) ; levier
  inconnu ; grille de sensibilité ; comparaison à graines différentes ; limite
  d'appels.
- RPC : `gateway.disconnect`, notification relayée sans réponse.
- Rust : requête lente qui ne bloque pas la connexion, `sink`, appel de
  `disconnect` à la fermeture ; bout en bout avec le vrai sidecar (draft lancé
  par la socket, progression reçue avant la réponse).

## Mesures

Poste de développement (à refaire sur la machine de référence en phase 09),
scénario de 6 mois, run final de 5 000 tirages, médiane de 5 :

| Mesure | Valeur | Budget |
|---|---|---|
| Run final direct (moteur + enregistrement) | 30 ms | — |
| Run final par la passerelle | 32 ms | — |
| Surcoût de la passerelle (hors socket) | 2,7 ms | ≤ 20 ms |
| Annulation après la première progression | < 1 ms, avant le bloc suivant | < 250 ms |

## Écarts

- **« Lancé par un agent »** : le run final n'est pas encore marqué en base
  (aucune colonne d'origine). Le journal de la passerelle garde l'appel ; la
  marque arrive avec la migration `0008` (phase 06).
- **Annulation sans réponse** : conformément à MCP, une requête annulée ne
  reçoit pas de réponse ; le plan prévoyait un statut « annulé ». La fermeture
  du pont aboutit au même résultat.
- **Second calcul refusé** plutôt que mis en attente : un agent peut
  réessayer, et une file cachée retarderait des calculs que personne ne
  regarde plus.
- **`sensitivity`** : grille carrée 3–25 points, 50–1 000 tirages par point,
  seulement `p50` (pas de `p10`/`p90`) pour tenir sous 64 Ko. Le cockpit
  accepte jusqu'à 60×60 ; un agent n'a pas besoin de plus.
- **Protocole toujours `1.18.0`** : `gateway.disconnect` et `gateway.event`
  s'ajoutent à une version non publiée.
- **Mesure `npm run bench`** du cockpit pendant un calcul externe : à faire
  sur la machine de référence (phase 09).

## Points ouverts

- Jalon B avec Claude Code et Codex : lancer un run final, le voir apparaître
  dans l'application, annuler un calcul en cours.
