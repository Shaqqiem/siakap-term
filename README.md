<div align="center">

<img src="assets/icon.svg" width="96" alt="">

# Siakap Terminal

**A calm, encrypted terminal and SSH client for Windows.**<br>
Saved sessions, SFTP, serial consoles and macros, side by side in one quiet app.

![Windows 10 and 11](https://img.shields.io/badge/Windows-10%20%7C%2011-2b6cb0?style=flat-square)
![Built with Tauri 2](https://img.shields.io/badge/Tauri-2-24c8db?style=flat-square)
![Rust and TypeScript](https://img.shields.io/badge/Rust%20%2B%20TypeScript-b7410e?style=flat-square)
![No telemetry](https://img.shields.io/badge/telemetry-none-399b65?style=flat-square)

[**Download**](https://github.com/Shaqqiem/siakap-term/releases/latest) &nbsp;·&nbsp;
[Guide](docs/GUIDE.md) &nbsp;·&nbsp;
[What's new](CHANGELOG.md) &nbsp;·&nbsp;
[Security](SECURITY.md)

</div>

<br>

![Siakap Terminal with saved sessions and an SSH tab](docs/screenshots/sessions.png)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/grid.png" alt="Four terminals in one tab"></td>
    <td width="50%"><img src="docs/screenshots/sftp.png" alt="SFTP panel next to an SSH session"></td>
  </tr>
  <tr>
    <td align="center"><sub>Four panes in one tab</sub></td>
    <td align="center"><sub>SFTP over the same SSH connection</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/macro-run.png" alt="A macro asking for a value"></td>
    <td width="50%"><img src="docs/screenshots/serial.png" alt="Serial console to a switch"></td>
  </tr>
  <tr>
    <td align="center"><sub>A macro asking for a value, with a live preview</sub></td>
    <td align="center"><sub>Serial console over a USB cable</sub></td>
  </tr>
</table>

## Why Siakap

I spend most days in SSH sessions and on console cables. I wanted Tabby's polish, MobaXterm's file browser right
next to the terminal, and the Siakap macros I already rely on, all in one app that keeps everything encrypted and
doesn't talk to anyone it shouldn't. Nothing did all of that, so I built it.

## Features

### Terminal

- **Tabs and split panes.** PowerShell 7, Windows PowerShell, cmd, any WSL distro and SSH, up to four panes per tab.
- **Find, zoom and scrollback.** Search everything a terminal has shown, zoom per pane, and scroll back without being
  dragged to the bottom by new output.
- **Safe pasting.** Multi-line pastes open in a box you can check and edit first.
- **Command palette.** Search sessions, splits, panes and settings from one box, with your shortcuts shown.
- **Broadcast input.** Type one command into several panes at once, only when you arm it.

### Connections

- **SSH.** Sign in with the Windows OpenSSH agent, Pageant, a key file or a password, including 2FA prompts.
  Host keys are trusted on first use and a changed key is always refused.
- **Jump hosts and forwarding.** ProxyJump-style hops plus local, remote and SOCKS port forwards per session.
- **SFTP.** Follows the focused SSH pane and reuses its connection: browse, upload, download, drag and drop, whole
  folders, with progress and cancel.
- **Serial consoles.** COM ports detected automatically, any baud rate, paced pastes and a break key for password
  recovery.
- **Security keys in WSL.** Move a hardware key between Windows and WSL in one click, and get a nudge when it needs
  a touch.

### Organising and automation

- **Sessions.** Folders with drag and drop, favourites, tags and environments (Production stands out in red).
- **Workspaces.** Save a split layout and bring it back later.
- **Macros.** Command lists typed into the focused pane, with inputs, waits and key presses. See the example below.
- **Imports.** Brings in Siakap backups and MobaXterm sessions and macros.

### Look and feel

- **Themes.** Around 40 themes, from Catppuccin and Rosé Pine to Siakap originals like Teh Tarik and Batik, plus an
  editor with live preview. Windows Terminal schemes import directly.
- **Styles.** Standard, Glass, Material, Fluent, Dot matrix, Retro and Minimal, with matching icon packs, animations
  and wallpapers.
- **Accessible.** Fully usable from the keyboard, labelled for screen readers, and respects reduced motion.

## Macros at a glance

```text
# Lines starting with # are notes
show interface {{Switch port}} status
# @wait 1500
# @type y
```

Each line is typed and followed by Enter. `{{Switch port}}` asks you for a value once per run, `@wait` pauses and
`@type` types without pressing Enter. Values are checked so a stray `;` or `$(...)` can't slip into a command, and a
macro stops if you switch to another pane. [More about macros](docs/GUIDE.md#writing-macros)

## Private by default

|  |  |
| --- | --- |
| **Encrypted vault** | Sessions, macros, known hosts, settings and saved passwords in one file, encrypted with Argon2id and XChaCha20-Poly1305 |
| **Auto-lock** | Locks after a few idle minutes, or with the Lock button |
| **No phoning home** | No telemetry, no analytics, no background update checks, no remote fonts or scripts |
| **Secrets stay put** | Passwords never reach the interface; the backend looks them up only when connecting |

The only connections Siakap makes are the ones you open, plus GitHub when you click **Check for updates**.
Details are in [SECURITY.md](SECURITY.md).

## Install

1. Open the [latest release](https://github.com/Shaqqiem/siakap-term/releases/latest) and download
   `Siakap.Terminal_<version>_x64-setup.exe`.
2. Run it. It installs for your user only, so no admin rights are needed. If SmartScreen appears, choose
   **More info → Run anyway** (the installer isn't code-signed yet).
3. Open Siakap Terminal and choose a master password, or skip it and let Windows protect the vault.

Later versions install from **Settings → About → Check for updates**. Every release ships a `SHA256SUMS.txt`, and
the updater checks it before installing. Mac builds and other details are in the
[guide](docs/GUIDE.md#installing).

## Shortcuts

| Action | Keys |
| --- | --- |
| New tab | `Ctrl+Shift+T` |
| Split side by side / top and bottom / four panes | `Ctrl+Shift+D` / `Ctrl+Shift+E` / `Ctrl+Shift+G` |
| Find in terminal | `Ctrl+Shift+F` |
| Close pane | `Ctrl+Shift+W` |
| Next / previous tab | `Ctrl+Tab` / `Ctrl+Shift+Tab` |
| Send a break (serial) | `Ctrl+Shift+B` |

Every shortcut can be changed in **Settings → Keyboard shortcuts**.

## Build from source

You need Rust (stable), Node.js 22+ and, on Windows, the Visual Studio C++ build tools.

```bash
npm ci
npm run tauri dev      # run in development
npm run tauri build    # build the installers
```

Run the tests with `cargo test -p siakap-core` and `npm test`. CI builds the installers on every push and publishes
a release when the version changes. [Build notes](docs/GUIDE.md#building-from-source)

## Documentation

| | |
| --- | --- |
| [Guide](docs/GUIDE.md) | Installing, everyday use, macros, imports, security keys |
| [Changelog](CHANGELOG.md) | What changed in each version |
| [Security](SECURITY.md) | What Siakap protects against, and what it doesn't |

## License

Proprietary, for internal use only. The bundled Doto font is © The Doto Project Authors, under the SIL Open Font
License 1.1.
