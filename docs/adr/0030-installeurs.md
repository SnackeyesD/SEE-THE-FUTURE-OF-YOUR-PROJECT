# ADR 0030 — Installeurs et moteur embarqué

- **Statut** : accepté
- **Date** : 2026-12-26
- **Contexte** : `docs/V3/25-installeurs`, `docs/release/checklist.md`

## Problème

L'application dépend d'un moteur Python. Jusqu'ici, il fallait installer Python, Node et
Rust et compiler soi-même : seuls des développeurs pouvaient l'essayer. Un paquet Tauri
seul s'ouvrirait, mais sans moteur.

## Décision

- **PyInstaller, en dossier** (`--onedir`) : le moteur et Python 3.11 sont copiés dans les
  ressources de l'application, sous `sidecar/`. Rien n'est extrait au lancement.
- PyInstaller est un outil de construction, dans le groupe `package` du sidecar et dans son
  propre environnement. Il n'entre pas dans les dépendances du moteur.
- `tauri.release.conf.json` complète la configuration à la construction seulement : le
  développement et les tests n'ont pas besoin du moteur empaqueté.
- **Un format par système** : `.exe` NSIS sans droits administrateur (Windows), `.dmg` pour
  Apple Silicon (macOS), `.deb` (Ubuntu 22.04 et plus récents, Debian 12 et plus récents).
- **`self-test`** : l'application installée vérifie son moteur, ses exemples, sa base et une
  simulation dans un dossier temporaire, sans fenêtre et sans toucher aux projets.
- La CI construit, installe, contrôle, ouvre et désinstalle sur les trois systèmes. Elle ne
  publie rien : les fichiers restent des artefacts.
- **Bêta non signée**, annoncée comme telle, avec une empreinte SHA-256 par fichier. macOS
  reçoit une signature locale, sans identité, exigée par Apple Silicon.

## Alternatives écartées

- **Un seul fichier** (`--onefile`) : extrait tout à chaque lancement, donc plus lent, et
  plus souvent signalé par les antivirus.
- **Nuitka** : compilation bien plus longue, pour un gain non mesuré.
- **AppImage** : son chemin change à chaque lancement, ce qui casserait la commande donnée
  aux agents IA. À reprendre avec un chemin stable.
- **MSI** : n'accepte pas un numéro comme `3.0.0-beta.3`.

## Conséquences

- Windows et macOS avertissent l'utilisateur tant que l'application n'est pas signée.
- Un correctif de sécurité de Python ou d'une bibliothèque exige un nouvel installeur.
- Pour `dpkg`, `3.0.0-beta.3` est plus récent que `3.0.0` : avant la version finale, le numéro
  du paquet Debian devra s'écrire autrement (`3.0.0~beta.3`).
- Mac Intel, Linux ARM, AppImage et mise à jour automatique ne sont pas couverts.
