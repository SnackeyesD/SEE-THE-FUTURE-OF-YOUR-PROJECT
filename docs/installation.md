# Installer See The Future

**Français** · [English](installation.en.md)

> Version bêta, **non signée** : Windows et macOS affichent un avertissement. Téléchargez
> l'application uniquement depuis la
> [page des versions](https://github.com/SnackeyesD/SEE-THE-FUTURE-OF-YOUR-PROJECT/releases)
> du projet et vérifiez son empreinte avant de l'ouvrir.

| Système | Fichier |
|---|---|
| Windows 10 ou 11, 64 bits | `.exe` |
| macOS sur Apple Silicon (M1 et plus récents) | `.dmg` |
| Ubuntu 22.04+, Debian 12+, 64 bits | `.deb` |

## Vérifier l'empreinte

Le résultat doit être identique au contenu du fichier `.sha256` publié à côté.

- Windows (PowerShell) : `Get-FileHash .\fichier.exe`
- macOS : `shasum -a 256 fichier.dmg`
- Linux : `sha256sum fichier.deb`

## Installer

**Windows** : ouvrez le `.exe`. Windows peut afficher « Windows a protégé votre ordinateur »,
car il ne connaît pas encore l'éditeur. Si l'empreinte est la bonne et que vous choisissez de
continuer : **Informations complémentaires**, puis **Exécuter quand même**. Aucun droit
administrateur n'est nécessaire.

**macOS** : ouvrez le `.dmg` et glissez l'application dans **Applications**. Au premier
lancement, macOS la bloque. Si l'empreinte est la bonne et que vous choisissez de continuer :
**Réglages Système → Confidentialité et sécurité → Ouvrir quand même**.

**Linux** :

```bash
sudo apt install ./fichier.deb
```

Le trousseau du système (GNOME Keyring, par exemple) doit être actif pour garder les clés API.

## Vérifier l'installation

Cette commande contrôle le moteur avec une simulation, sans toucher à vos projets. Sous Linux :

```bash
see-the-future-desktop self-test
```

## Désinstaller

- Windows : **Paramètres → Applications**.
- macOS : mettez l'application à la corbeille.
- Linux : `sudo apt remove see-the-future`.

Vos projets restent sur votre machine après la désinstallation.

## Un problème ?

[Ouvrez une issue](https://github.com/SnackeyesD/SEE-THE-FUTURE-OF-YOUR-PROJECT/issues) avec
votre système, le message affiché et, si possible, l'export de diagnostic des Réglages.
