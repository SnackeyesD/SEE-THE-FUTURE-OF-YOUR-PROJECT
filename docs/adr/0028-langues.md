# ADR 0028 — Cinq langues, hors ligne

- **Statut** : accepté
- **Date** : 2026-12-24
- **Contexte** : `docs/V3/PLAN-V4.101.md` ; ADR 0016, 0022

## Problème

L'application vise des porteurs de projet de tous pays, mais ses textes sont
écrits en français dans le code.

## Décision

- **Langues** : anglais, espagnol, français, allemand, portugais du Brésil. Les
  classements de langues des affaires consultés divergent ; ces cinq y reviennent
  et partagent l'écriture latine, de gauche à droite. Le chinois est écarté par
  choix produit.
- Catalogues JSON versionnés dans `packages/i18n`, lus par React et par Python,
  embarqués dans l'application. Aucun service de traduction à l'exécution.
- Module interne typé, fondé sur `Intl` : pas de bibliothèque supplémentaire.
- Premier lancement : langue du système, sinon anglais. Une clé absente se replie
  sur l'anglais, et la CI refuse une clé absente.
- Le **texte français du code est la clé** de traduction, en TypeScript comme en Python :
  pas de codes à inventer, et un texte non traduit reste lisible.
- L'application donne sa langue au sidecar (`app.setLanguage`), qui traduit rapports,
  provenance et explications avec les mêmes catalogues. Les motifs d'erreur techniques
  restent en français, introduits par une phrase traduite.
- La langue ne change ni la devise, ni les chiffres, ni les textes de l'utilisateur.
- Les outils MCP ont une description figée, identique dans toutes les langues ; son passage
  en anglais reste à faire.
- Une traduction peut être préparée par une IA ; une personne native la relit
  avant de retirer l'étiquette « bêta ».

## Conséquences

- Le validateur numérique de l'explication (ADR 0016) lit les formats des cinq
  langues.
- Les textes légaux français font foi jusqu'à la validation de leurs traductions.

## Alternatives écartées

- **n8n ou un service en ligne** : casse le fonctionnement hors ligne et envoie
  des textes à l'extérieur.
- **Traduction à la volée par un LLM** : instable, et impossible sans modèle.
