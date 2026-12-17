# Phase 05 — Propositions & validation

> **Objectif** : un agent propose des hypothèses, des événements, un projet
> d'exemple ou un export ; rien n'est écrit sans un clic de l'utilisateur dans
> l'application, et toute modification atterrit dans une branche dédiée.

**Références** : `V4-AGENTS.md` §5.3, §6 ; ADR 0014, 0023.
**Dépend de** : 04.
**Débloque** : 09 (avec 06).
**Profil** : senior Python + TS ; 5–6 jours.
**Jalon C** : proposition acceptée → branche ; refusée → aucune trace.

---

## 1. Contexte

Les annotations MCP et l'elicitation ne suffisent pas : elles dépendent du
client et du modèle. La validation doit venir de l'application, et l'écriture
doit rester réversible grâce aux branches existantes.

## 2. Périmètre

**Inclus** : `propose_hypotheses`, `propose_events`,
`create_project_from_template`, `export_report` ; fenêtre de validation ;
protocole `1.19.0` ; migration `0008` (journal et permissions par client).

**Exclu** : suppression, restauration de version, changement de branche active.

## 3. Livrables

- [ ] Quatre outils au catalogue (`destructiveHint: false`, permission `ask`).
- [ ] Notification `gateway.approval.request` et méthode
      `gateway.approval.respond` (protocole `1.19.0`).
- [ ] Fenêtre de validation dans l'interface.
- [ ] Migration `0008` : table de journal, permissions par client.
- [ ] Tests « refus = rien ».

## 4. Tâches détaillées

### Lot A — Propositions

- [ ] Valider les entrées avec les mêmes validateurs que l'interface
      (hypothèses, catalogue d'événements).
- [ ] Préparer un **aperçu** : différences avec la branche source (diff V3) et
      résumé lisible.
- [ ] À l'acceptation : créer `agent/<client>/<AAAA-MM-JJ-hhmm>` depuis la
      branche source, appliquer, ne pas changer la branche active.
- [ ] `export_report` : l'utilisateur choisit l'emplacement dans l'app ; l'agent
      ne reçoit ni chemin ni contenu de fichier, seulement « exporté ».

### Lot B — Validation

- [ ] La passerelle émet `gateway.approval.request` (client, outil, résumé,
      diff) ; l'appel MCP reste en attente.
- [ ] L'interface affiche une fenêtre qui ne bloque pas le reste de l'app ;
      « Accepter » / « Refuser » / « Toujours autoriser cet outil pour ce
      client ».
- [ ] Délai de 2 minutes → refus. App en arrière-plan → notification système.
- [ ] Elicitation MCP envoyée en complément si le client la déclare ; la
      réponse de l'app prime.

### Lot C — Persistance

- [ ] Migration `0008` testée sur une base réelle avec sauvegarde (règle
      `CLAUDE.md`).
- [ ] Branche badgée « proposée par <client> » ; visible dans la comparaison.

## 5. Critères d'acceptation

- [ ] Acceptation : une branche `agent/…` existe, la branche active est
      inchangée, la comparaison fonctionne.
- [ ] Refus ou délai : aucune ligne écrite en base (vérifié par comptage).
- [ ] « Toujours autoriser » est révocable dans les réglages.

## 6. Tests

| Test | Attendu |
|---|---|
| Refus | Base identique avant/après |
| Délai dépassé | Refus, journalisé |
| Hypothèse invalide | Erreur avant toute fenêtre |
| Client sans elicitation | Validation dans l'app seulement |
| Agent interne en cours sur le projet | Proposition refusée proprement (`agent_busy`) |
| Migration `0008` | Base v7 réelle migrée sans perte |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Fatigue de validation | « Toujours autoriser » par outil et client, révocable |
| Écriture partielle | Transaction unique à l'acceptation |
| Résumé trompeur | Résumé généré par l'app depuis le diff, jamais par l'agent |

## 8. Definition of Done

- [ ] Tests verts ; revue senior des transactions.
- [ ] `protocol:check` vert.
- [ ] **Jalon C** validé (avec la phase 06).
