# ADR 0029 — Génération des fichiers Office

- **Statut** : accepté
- **Date** : 2026-12-25
- **Contexte** : `docs/V3/PLAN-V4.1-V4.2.md`, phases 16 et 17 ; ADR 0018, 0019

## Problème

Banques et associés demandent un tableur. Si un agent le construit, il recopie les
chiffres et peut se tromper. L'application doit donc produire le fichier elle-même,
hors ligne et de façon vérifiable.

## Décision

- `packages/reporting` écrit directement le format Office Open XML, une archive ZIP de
  documents XML, avec la bibliothèque standard de Python. `see_reporting.ooxml` porte
  ce qui est commun aux formats, `see_reporting.xlsx` le classeur,
  `see_reporting.pptx` la présentation.
- Les lignes de résultats sont définies une seule fois, dans `see_reporting.facts`. Le
  Markdown et le PDF les arrondissent, le classeur écrit la valeur brute du moteur dans
  une cellule numérique typée.
- **Aucune formule** : le tableur ne recalcule rien. Tout texte est une chaîne littérale,
  donc un texte de l'utilisateur commençant par `=` n'est jamais exécuté.
- Une valeur absente s'écrit « non disponible », jamais `0`. La graine est un texte : un
  tableur n'a que 15 chiffres significatifs.
- Dates d'archive fixes et aucune métadonnée personnelle : deux exports identiques
  donnent les mêmes octets.
- La présentation suit un plan fixe de dix diapositives au plus ; une diapositive sans donnée
  est omise. Ses graphiques sont natifs et embarquent leurs valeurs dans un classeur.
- La place des textes est estimée avec des largeurs majorées (`see_reporting.textfit`) : un
  texte trop long est coupé, et repris en entier dans les notes de l'orateur.
- Une seule méthode, `report.buildOffice`, reçoit le format (`xlsx` ou `pptx`). L'outil externe
  `export_report` l'accepte et reste toujours validé dans l'application.
- Si le scénario a changé depuis le run, tous les formats du dossier omettent hypothèses
  et événements et le disent.

## Alternatives écartées

- **openpyxl, XlsxWriter** : licences libres et bibliothèques maintenues, mais une
  dépendance de plus dans le sidecar pour cinq feuilles sans formule ni graphique.
- **python-pptx** (phase 17) : dépend de `lxml` et de Pillow, deux paquets compilés.
- **CSV** : ni types, ni feuilles, et les formules y sont interprétées.

## Conséquences

- La compatibilité avec Excel, LibreOffice et les autres tableurs est à notre charge :
  elle se vérifie à la main avant une version publiée.
- Le classeur n'a pas de graphique ; la mise en page de la présentation n'est pas réglable.
