# Sécurité de la passerelle — modèle de menace rejoué

> État au 2026-12-18. Références : `V4-AGENTS.md` §8, ADR 0022 et 0023.
> Les tests automatiques tournent en CI sur Linux, Windows et macOS (jobs
> `python` et `rust`), sauf mention contraire.

## Surface

Un agent externe lance `see-the-future mcp` (ou `see`), qui rejoint
l'application ouverte par une socket locale, s'authentifie avec un jeton du
trousseau, puis relaie des messages MCP vers le sidecar. Les données exposées
sont les projets de l'utilisateur ; les écritures passent par une validation
dans l'application.

## Menaces, parades et preuves

| # | Menace | Parade | Preuve | Résultat |
|---|---|---|---|---|
| M1 | Un programme distant se connecte | Aucun port TCP : socket Unix ou named pipe | `gateway::tests::no_tcp_port_is_listening` (Linux : aucune socket du processus en `LISTEN` dans `/proc/net/tcp*`) ; scan manuel sur les trois OS | ✅ Linux auto ; ⏳ scan manuel |
| M2 | Un autre compte local se connecte | Dossier `0700`, socket `0600` (Unix) ; DACL limitée à l'utilisateur (Windows) | `socket_is_reserved_to_the_user` (Unix) ; CI Windows (pipe) | ✅ |
| M3 | Un programme local du même compte sans jeton | Jeton de 256 bits, comparaison en temps constant, rotation à la révocation | `rejects_a_wrong_token`, `constant_time_comparison`, `rotating_the_token_closes_open_connections` | ✅ |
| M4 | Fuite du jeton | Jeton seulement dans le trousseau et la poignée de main ; jamais renvoyé, journalisé, ni dans les lignes de configuration, le `.mcpb` ou le diagnostic | `logs_never_format_the_token`, `malformed_handshakes_never_stop_the_server` (jamais renvoyé), `package_is_a_zip_with_the_manifest_at_its_root` (aucun jeton dans le manifeste) ; le sidecar ne reçoit jamais le jeton | ✅ |
| M5 | Injection par un projet piégé (brief, noms, événements) | Descriptions d'outils figées ; textes de l'utilisateur seulement sous `userText` avec une note « données » | `test_trapped_project_stays_data` | ✅ après correctif (voir ci-dessous) |
| M6 | Écriture sans accord | Outils d'écriture en `ask`, fenêtre de validation, branche `agent/…` ; refus et délai sans écriture | `test_refused_or_expired_proposals_write_nothing` (4 outils × refus et délai : tables et fichiers inchangés) | ✅ |
| M7 | Messages MCP malformés ou hostiles | Validation JSON-RPC, schémas `packages/protocol`, lignes limitées, erreurs sans détail interne | `test_malformed_messages_never_crash_or_leak` (1 500 messages aléatoires, graine fixe), `malformed_handshakes_never_stop_the_server`, `oversized_lines_are_rejected` | ✅ |
| M8 | Saturation | 60 appels par minute et par client, un calcul d'agent à la fois, réponses ≤ 64 Ko | Tests des phases 03 et 04 | ✅ |
| M9 | Fuite de secrets ou de chemins dans les réponses | Nettoyage des clés, chemins et courriels avant envoi | Tests de la phase 03 ; contrôle `sk-…` dans M5 et M7 | ✅ |
| M10 | Vue MCP Apps qui exfiltre | Document autonome, aucune URL externe, CSP par défaut de l'hôte (`connect-src 'none'`), aucun appel d'outil | `mcp-app:check`, tests de la vue | ✅ |

| M11 | Accord de parcours étendu ou détourné (phase 14) | Créé par la seule réponse de l'interface ; lié à la connexion, au client et au projet ; 1 h (deux horloges), 20 écritures ; en mémoire ; création, export et brief validé exclus ; fin à l'arrêt, à la déconnexion, à la révocation et à la désactivation | `test_gateway_journey.py` | ✅ auto |

## Correctif issu de la revue

**M5** : `get_project` renvoyait la définition du scénario telle quelle ; le
libellé d'un événement (et le nom interne du scénario) se retrouvaient donc
hors de `userText`. Ils sont désormais déplacés sous
`activeScenario.userText.eventLabels` et `scenarioName`.

## Vérifications manuelles restantes

- Scan des ports, application ouverte et passerelle activée :
  `ss -ltnp` (Linux), `lsof -iTCP -sTCP:LISTEN` (macOS),
  `netstat -ano` (Windows) : aucune ligne pour l'application.
- Tentative de connexion depuis un second compte utilisateur sur chaque OS.
