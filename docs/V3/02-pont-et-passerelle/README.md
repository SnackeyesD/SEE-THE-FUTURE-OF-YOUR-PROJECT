# Phase 02 — Pont & passerelle locale

> **Objectif** : un agent lance `see-the-future mcp`, le pont rejoint
> l'application ouverte par une socket locale authentifiée, et la passerelle du
> sidecar répond à `tools/list`.

**Références** : `V4-AGENTS.md` §4, §8 ; ADR 0022, 0023.
**Dépend de** : 01.
**Débloque** : 03, 06, 07.
**Profil** : senior Rust + Python ; 5–6 jours.

---

## 1. Contexte

Le pont doit fonctionner avec tous les clients MCP, qui savent tous lancer un
serveur en stdio. L'application, elle, ne doit ouvrir aucun port réseau. Le pont
relaie donc stdio vers une socket locale réservée à l'utilisateur.

## 2. Périmètre

**Inclus**

- Mode `mcp` de l'exécutable (sans fenêtre).
- Socket locale côté application, jeton dans le trousseau.
- Passerelle dans le sidecar : réception, version MCP, `tools/list` vide,
  erreurs.
- Méthodes IPC `gateway.status`, `gateway.settings.get`, `gateway.settings.set`
  (protocole `1.18.0`).

**Exclu** : outils réels, écran de réglages complet, CLI.

## 3. Livrables

- [ ] `see-the-future mcp` : relais stdio ↔ socket, arrêt propre.
- [ ] Écoute de la socket dans Rust, uniquement si la passerelle est activée.
- [ ] Module `gateway` du sidecar : routage MCP, catalogue vide, journal minimal.
- [ ] Protocole `1.18.0` généré et vérifié.
- [ ] Tests Rust et Python.

## 4. Tâches détaillées

### Lot A — Socket et jeton (Rust)

- [ ] Créer la socket dans le dossier de données de l'app (Unix : `0600` ;
      Windows : named pipe avec ACL limitée à l'utilisateur).
- [ ] Générer un jeton de 256 bits à la première activation, le stocker dans le
      trousseau ; régénération = révocation.
- [ ] Première trame du pont : jeton ; comparaison en temps constant ; échec →
      fermeture sans détail.
- [ ] Plusieurs ponts simultanés : un identifiant de connexion chacun.
- [ ] Fermer la socket quand la passerelle est désactivée ou l'app quittée.

### Lot B — Pont (`see-the-future mcp`)

- [ ] Démarrage sans WebView ni sidecar ; rien sur stdout hors messages MCP ;
      diagnostics sur stderr.
- [ ] App fermée ou passerelle désactivée : réponse MCP d'erreur lisible
      (« Ouvrez See The Future et activez Réglages → Agents externes »), puis
      sortie.
- [ ] Ne transmet ni variables d'environnement ni arguments au sidecar.

### Lot C — Passerelle (sidecar)

- [ ] Recevoir les messages relayés par Rust avec l'identifiant de connexion et
      le nom de client déclaré.
- [ ] Vérifier la version MCP (`2026-07-28`) ; refuser proprement une version
      inconnue.
- [ ] `server/discover` et `tools/list` à partir d'un catalogue déclaratif
      (vide dans cette phase).
- [ ] Les appels externes passent par le pool de workers (ADR 0020) ; jamais sur
      le thread principal.

### Lot D — Protocole

- [ ] Ajouter `gateway.status`, `gateway.settings.get`, `gateway.settings.set`
      au schéma, bump `1.18.0`, `protocol:generate`, `protocol:check`.
- [ ] Mettre à jour le test Rust qui vérifie la version du protocole.

## 5. Critères d'acceptation

- [ ] Claude Code et Codex se connectent et listent un catalogue vide.
- [ ] Passerelle désactivée : aucune socket n'existe.
- [ ] Mauvais jeton : connexion refusée, rien dans les logs sinon « refus ».
- [ ] App fermée : l'agent reçoit le message d'aide en moins d'une seconde.

## 6. Tests

| Test | Attendu |
|---|---|
| Jeton valide | `tools/list` répond |
| Jeton invalide ou absent | Connexion fermée |
| Socket d'un autre utilisateur | Inaccessible (test manuel Linux et Windows) |
| App fermée | Message d'aide, code de sortie non nul |
| Deux ponts | Réponses non mélangées |
| Version MCP inconnue | Erreur explicite |

## 7. Performance

Ouverture du pont jusqu'à `tools/list` ≤ 300 ms ; mémoire du pont ≤ 30 Mo.

## 8. Risques

| Risque | Mitigation |
|---|---|
| Sortie parasite sur stdout | Test qui lit stdout octet par octet |
| Socket orpheline après crash | Suppression au démarrage si aucun processus ne l'écoute |
| Blocage du thread principal | Pool de workers, test de concurrence avec un tour d'agent |

## 9. Definition of Done

- [ ] Tests Rust et Python verts ; `clippy -D warnings`.
- [ ] `protocol:check` vert.
- [ ] ADR 0022 mis à jour si l'implémentation s'en écarte.
