# Install See The Future

[Français](installation.md) · **English**

> Beta version, **not signed**: Windows and macOS show a warning. Download the app only from
> the project's
> [releases page](https://github.com/SnackeyesD/SEE-THE-FUTURE-OF-YOUR-PROJECT/releases)
> and check its fingerprint before you open it.

| System | File |
|---|---|
| Windows 10 or 11, 64-bit | `.exe` |
| macOS on Apple Silicon (M1 and later) | `.dmg` |
| Ubuntu 22.04+, Debian 12+, 64-bit | `.deb` |

## Check the fingerprint

The result must match the `.sha256` file published next to the installer.

- Windows (PowerShell): `Get-FileHash .\file.exe`
- macOS: `shasum -a 256 file.dmg`
- Linux: `sha256sum file.deb`

## Install

**Windows**: open the `.exe`. Windows may say "Windows protected your PC", because it does not
know the publisher yet. If the fingerprint matches and you decide to continue, choose
**More info**, then **Run anyway**. No administrator rights are needed.

**macOS**: open the `.dmg` and drag the app into **Applications**. macOS blocks the first
launch. If the fingerprint matches and you decide to continue, go to **System Settings →
Privacy & Security → Open Anyway**.

**Linux**:

```bash
sudo apt install ./file.deb
```

A system keychain (such as GNOME Keyring) must be running to keep your API keys.

## Check the installation

This command tests the engine with a simulation, without touching your projects. On Linux:

```bash
see-the-future-desktop self-test
```

## Uninstall

- Windows: **Settings → Apps**.
- macOS: move the app to the Bin.
- Linux: `sudo apt remove see-the-future`.

Your projects stay on your computer after you uninstall.

## Something wrong?

[Open an issue](https://github.com/SnackeyesD/SEE-THE-FUTURE-OF-YOUR-PROJECT/issues) with your
system, the message you see and, if you can, the diagnostic export from Settings.
