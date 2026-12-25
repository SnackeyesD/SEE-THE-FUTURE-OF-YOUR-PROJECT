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

- [ ] Issues #1, #2 et #9 vérifiées, puis corrigées ou fermées.
- [ ] Exemples et modèles de projets issus de régions différentes.
- [ ] Tableau `compatibilite.md` complété.

## 4. Tâches détaillées

### Lot A — Défauts connus

- [ ] #1 : appels d'outils conservés à la relecture d'une conversation.
- [ ] #2 : une requête de référentiel mal formée ne bloque plus la validation du brief.
- [ ] #9 : mesure sur la machine de référence, puis découpage de `App.tsx` si elle le justifie.
- [ ] PR #12 : comparer avec ce qui est déjà livré, puis décider.

### Lot B — Ouverture

- [ ] Phrase d'exemple de l'entretien neutre, sans pays supposé.
- [ ] Référentiels : dire clairement quand aucun ne couvre le pays du projet.

### Lot C — Essais

- [ ] Codex, Gemini CLI, Claude Desktop, Inspector MCP ; Windows et macOS.
- [ ] Relecture de sécurité de l'ADR 0024 par une autre personne.

## 5. Critères d'acceptation

- [ ] Aucune remarque connue sans décision écrite.
- [ ] Un nouvel utilisateur de n'importe quel pays ne voit pas d'exemple qui suppose le sien.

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
