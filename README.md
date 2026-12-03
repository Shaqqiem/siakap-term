<div align="center">

<img src="assets/icon.svg" width="88" alt="">

# Siakap Terminal

A calm terminal and SSH client for Windows, with saved sessions, SFTP, serial consoles and macros in one place.

[Download](https://github.com/Shaqqiem/siakap-term/releases/latest) · [Guide](docs/GUIDE.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

</div>

<br>

![Siakap Terminal with saved sessions and an SSH tab](docs/screenshots/sessions.png)

## Why

I wanted Tabby's polish, MobaXterm's file browser next to the terminal, and the Siakap macros I already rely on, in
one app that keeps everything encrypted and stays quiet on the network. So I built it.

## Highlights

- **Tabs and splits.** PowerShell, cmd, WSL and SSH side by side, up to four panes per tab.
- **Sessions that stay organised.** Folders, favourites, tags and environments, all searchable.
- **SSH done carefully.** Agent, key or password sign-in, 2FA prompts, jump hosts and port forwarding. Host keys are
  trusted on first use and a changed key is always refused.
- **SFTP beside the terminal.** Browse, upload and download over the connection you already have.
- **Serial consoles.** COM ports for switches and routers, with paced pastes and a break key.
- **Macros.** Type a list of commands into one pane, with inputs, waits and an optional preview. Imports Siakap
  and MobaXterm backups.
- **Security keys and WSL.** Move a hardware key between Windows and WSL in one click, and get a nudge when it wants
  a touch.
- **Make it yours.** Around 40 themes, a theme editor, interface styles and wallpapers.

## Private by default

Sessions, macros, known hosts and saved passwords live in one encrypted vault (Argon2id + XChaCha20-Poly1305) that
locks when you step away. No telemetry, no analytics, no background update checks. The only connections Siakap makes
are the ones you open, plus GitHub when you click **Check for updates**.

## Install

1. Open the [latest release](https://github.com/Shaqqiem/siakap-term/releases/latest) and download
   `Siakap.Terminal_<version>_x64-setup.exe`.
2. Run it. It installs for your user only, so no admin rights needed. If Windows SmartScreen appears, choose
   **More info → Run anyway** (the installer isn't code-signed yet).
3. Open Siakap Terminal and choose a master password.

Updates install from **Settings → About**. Windows 10 or 11 (x64) is required. Mac and Linux builds, checksums and
other details are in the [guide](docs/GUIDE.md#installing).

## Build from source

You need Rust (stable), Node.js 22+ and, on Windows, the Visual Studio C++ build tools.

```bash
npm ci
npm run tauri dev      # run it
npm run tauri build    # make the installers
```

Tests: `cargo test -p siakap-core` and `npm test`. More in the [guide](docs/GUIDE.md#building-from-source).

## License

Proprietary, for internal use only. The bundled Doto font is under the SIL Open Font License 1.1.
