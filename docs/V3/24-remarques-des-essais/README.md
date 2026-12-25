# Phase 24 — Remarques des essais

> **Objectif** : corriger ce que les essais réels et les revues ont relevé.

**Références** : [`PLAN-V4.101.md`](../PLAN-V4.101.md).
**Dépend de** : 18.
**Débloque** : jalon G.
**Profil** : senior full-stack ; 3–4 jours.

---

## 1. Contexte

Plusieurs remarques faites pendant la V4 sont notées sans phase dédiée. Celles
qui touchent les modèles, la devise et la langue sont traitées en 18 à 23.

## 2. Périmètre

**Inclus** : issues ouvertes, exemples variés, essais manquants.

**Exclu** : nouvelle fonction.

## 3. Livrables

- [x] Issues #1 et #2 vérifiées : déjà corrigées et testées. #9 attend la machine de référence.
- [x] Exemples et modèles de projets issus de régions différentes.
- [ ] Tableau `compatibilite.md` complété (Linux fait en partie).

## 4. Tâches détaillées

### Lot A — Défauts connus

- [x] #1 : appels d'outils conservés à la relecture d'une conversation.
- [x] #2 : une requête de référentiel mal formée ne bloque plus la validation du brief.
- [ ] #9 : mesure sur la machine de référence, puis découpage de `App.tsx` si elle le justifie.
- [x] PR #12 : comparée ; décision proposée en §9.

### Lot B — Ouverture

- [x] Phrase d'exemple de l'entretien neutre, sans pays supposé.
- [x] Référentiels : dire clairement quand aucun ne couvre le pays du projet.

### Lot C — Essais

- [ ] Codex, Gemini CLI, Claude Desktop, Inspector MCP ; Windows et macOS.
- [ ] Relecture de sécurité de l'ADR 0024 par une autre personne.

## 5. Critères d'acceptation

- [ ] Aucune remarque connue sans décision écrite.
- [x] Un nouvel utilisateur de n'importe quel pays ne voit pas d'exemple qui suppose le sien.

## 6. Tests

| Test | Attendu |
|---|---|
| Conversation avec outils relue | Même contexte envoyé au modèle |
| Projet dans un pays sans référentiel | Message clair, aucune valeur empruntée à un autre pays |

## 7. Risques

| Risque | Mitigation |
|---|---|
| Phase fourre-tout | Liste fermée ci-dessus ; le reste devient une issue |

## 8. Definition of Done

- [ ] Issues fermées avec leur preuve ; CHANGELOG à jour.

## 9. Notes d'implémentation (2026-12-25)

- **Référentiels** : sans pays, la recherche renvoyait la valeur du premier pack, donc celle
  d'un autre pays. Elle ne garde plus que les valeurs mondiales. Le lieu du brief est lu à un
  seul endroit (`see_benchmarks.places`), par mots entiers : « Mercado » n'est plus lu « RCA »,
  et « Congo » seul reste inconnu car il désigne deux pays. L'agent interne n'impose plus le
  secteur de l'alimentation à tous les projets. Protocole `1.31.0` (`place`).
- **Limite** : seuls les pays des packs livrés (Congo, Centrafrique) sont reconnus dans un
  texte libre. Un pack importé pour un autre pays répond aux agents qui donnent son code ISO,
  mais l'écran Hypothèses ne le propose pas encore.
- **Textes longs** : `npm run layout:check` affiche neuf vues avec des textes 40 % plus longs
  dans un vrai Chromium, à 800 et 1 100 px. Ajouté à la CI sous Linux. Il a révélé que la
  valeur d'une hypothèse sortait de sa colonne dans le cockpit étroit ; corrigé. L'écran
  Branches et la fenêtre de validation ne sont pas couverts.
- **Agents** : Inspector MCP officiel essayé ; défaut d'environnement réduit corrigé (voir
  [`compatibilite.md`](../09-durcissement-distribution/compatibilite.md)).
- **#9** : la mesure exige la machine de référence (Pentium 6405U). `App.tsx` n'est pas
  découpé sans elle.
- **PR #12** : quatre de ses cinq points sont déjà livrés (#11, #15). Restent deux idées :
  « Demande 1 sur 2 » et une phrase d'attente par étape. Elles devraient être reprises après la
  fusion de la pile, avec leurs traductions et en créditant leur auteur.
- **Reste** : Codex, Gemini CLI, Claude Desktop, Windows, macOS, relecture humaine de
  l'ADR 0024.
