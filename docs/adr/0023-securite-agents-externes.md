# ADR 0023 — Sécurité, permissions et validation des agents externes

- **Statut** : accepté (plan V4 validé le 2026-12-17)
- **Date** : 2026-12-17
- **Contexte** : `docs/V3/V4-AGENTS.md` §6, §8 ; ADR 0005, 0014, 0022

## Problème

Un agent externe est un programme piloté par un LLM que See The Future ne
contrôle pas. Il peut se tromper, être détourné par un texte injecté, ou être
imité par un autre programme local. Les annotations d'outil MCP sont seulement
indicatives, et l'elicitation dépend du client.

## Décision

### Accès

- Passerelle **désactivée par défaut**, activable dans Réglages → Agents
  externes.
- Jeton aléatoire de 256 bits dans le trousseau OS, présenté par le pont à la
  connexion et comparé en temps constant. Régénérer le jeton révoque tous les
  clients.
- Socket réservée à l'utilisateur courant ; aucun port TCP.

### Permissions

- Trois décisions par outil et par client : `allow`, `ask`, `deny`, sur le
  modèle de `agent_core.permissions`. Une annotation déclarée par le client ne
  peut jamais assouplir une règle.
- Seule une règle « Toujours autoriser cet outil pour ce client », accordée
  par l'utilisateur dans la fenêtre de validation, lève une validation ; elle
  est révocable dans les réglages et ne réactive jamais un outil `deny`.
- Défauts : lecture et simulation `allow`, propositions `ask`. Les outils de
  suppression, de restauration et d'accès aux fournisseurs n'existent pas.
- `simulation.explain` et l'agent interne ne sont pas exposés : ils
  consommeraient le quota du fournisseur de l'utilisateur.

### Validation et réversibilité

- Une décision `ask` s'affiche **dans l'application** ; sans réponse en
  2 minutes, c'est un refus. L'elicitation MCP n'est qu'un complément.
- Toute écriture acceptée crée une branche `agent/<client>/<horodatage>` ; la
  branche active n'est jamais modifiée. Un refus n'écrit rien.
- Le résumé présenté à l'utilisateur est calculé par l'app depuis le diff, pas
  rédigé par l'agent.

### Données

- Réponses nettoyées : ni clé, ni chemin, ni courriel, ni projet entier, ni
  conversation de l'agent interne.
- Descriptions d'outils figées dans le code ; les textes de l'utilisateur sont
  renvoyés comme données, dans des champs dédiés.
- Journal local de chaque appel (heure, client, outil, décision, durée, code),
  sans arguments ni résultats ; consultable et effaçable.
- Limites : 60 appels par minute par client, une simulation `final` externe à
  la fois.

## Conséquences

- Migration `0008` pour le journal et les permissions par client.
- La politique de confidentialité doit préciser qu'un agent externe transmet
  ce qu'il lit à son propre fournisseur, hors du contrôle de l'app.
- La checklist de release gagne une section « Agents externes » (ports, jeton,
  refus, injection).
