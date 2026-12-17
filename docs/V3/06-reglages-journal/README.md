# Phase 06 — Réglages, journal & UX

> **Objectif** : l'utilisateur active la passerelle, connecte son agent en
> moins de 2 minutes, voit ce que l'agent a fait et peut tout couper d'un clic.

**Références** : `V4-AGENTS.md` §6, §7 ; ADR 0023.
**Dépend de** : 02 (05 pour la fenêtre de validation et le journal persistant).
**Débloque** : 09.
**Profil** : intermédiaire TS ; 4–5 jours.

---

## 1. Contexte

Une passerelle invisible inquiète ; une passerelle difficile à activer ne sert
pas. Cet écran est le contrat de confiance entre l'utilisateur et ses agents.

## 2. Périmètre

**Inclus** : section « Agents externes » des réglages, indicateur d'activité,
journal, permissions par outil et par client, révocation, textes d'aide.

**Exclu** : installation `.mcpb` (phase 09), vues MCP Apps (phase 08).

## 3. Livrables

- [ ] Panneau `ExternalAgentsPanel` dans les réglages.
- [ ] Indicateur « Un agent consulte vos projets » dans la barre d'état.
- [ ] Vue du journal (100 dernières entrées, filtre par client).
- [ ] Tests Vitest.

## 4. Tâches détaillées

### Lot A — Activation

- [ ] Interrupteur désactivé par défaut ; à l'activation, texte court sur ce
      qu'un agent peut lire et rappel que l'agent l'envoie à son fournisseur.
- [ ] État : « Désactivé », « Activé, aucun agent », « 1 agent connecté
      (Claude Code) ».
- [ ] Lignes de configuration à copier pour Claude Code, Codex, Gemini CLI et
      Claude Desktop, générées avec le chemin réel de l'exécutable ; le jeton
      n'y figure jamais.

### Lot B — Permissions

- [ ] Tableau outil × décision (`Autoriser`, `Demander`, `Refuser`) ;
      valeurs par défaut du catalogue ; bouton « Rétablir ».
- [ ] Exceptions par client issues de « Toujours autoriser » (phase 05),
      révocables.

### Lot C — Journal et révocation

- [ ] Journal : heure, client, outil, décision, durée, résultat (« OK »,
      « refusé », code d'erreur). Ni arguments ni résultats.
- [ ] « Révoquer l'accès » : régénère le jeton, coupe les connexions, confirme.
- [ ] « Vider le journal ».

### Lot D — Textes et accessibilité

- [ ] Libellés relus avec le guide UI ; navigation clavier ; contraste.
- [ ] Messages d'erreur de la passerelle traduits via `lib/errors.ts`.

## 5. Critères d'acceptation

- [ ] Un utilisateur qui découvre la fonction connecte Claude Code en moins de
      2 minutes (test avec 3 personnes, consigné).
- [ ] Révocation : l'agent connecté reçoit une erreur à l'appel suivant.
- [ ] Désactivation : la socket disparaît, l'indicateur aussi.

## 6. Tests

| Test | Attendu |
|---|---|
| Installation neuve | Interrupteur désactivé |
| Copie de la ligne de configuration | Aucun jeton dans le texte |
| Changement de permission | Effet immédiat sur l'appel suivant |
| Révocation | Connexions coupées, nouveau jeton |
| Journal | Aucun argument ni résultat affiché |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Écran trop technique | Textes courts, lignes prêtes à copier, guide |
| Permissions mal comprises | Valeurs par défaut sûres, bouton « Rétablir » |

## 8. Definition of Done

- [ ] Tests verts ; `ui:check` vert.
- [ ] Guide utilisateur : section « Connecter un agent IA ».
