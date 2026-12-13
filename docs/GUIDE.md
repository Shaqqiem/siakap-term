# Siakap Terminal guide

Everything the [README](../README.md) leaves out: installing on each platform, everyday use, macros, imports,
security keys and building from source. For what's new in each version, see the [changelog](../CHANGELOG.md).

- [Features in detail](#features-in-detail)
- [Installing](#installing)
- [Using it](#using-it)
- [Building from source](#building-from-source)
- [Known limitations](#known-limitations)

## Features in detail

- **Tabs and split panes.** Local shells (PowerShell 7, Windows PowerShell, cmd, and any WSL distro) and SSH
  sessions, in tabs that split side by side, top and bottom, or straight into a 2×2 grid. You can drag the dividers.
- **Commands.** Click *Commands* (top right) to search saved sessions, splits, panes and settings, then press Enter.
  It also holds *Quick SSH connect* (type `user@host` or `user@host:port`; nothing is saved, the host key is still
  checked), *Workspaces*, *Desktops* and
  next/previous pane.
- **Developer mode.** *Settings → General → Developer mode* adds a + button to the left rail. Paste a command, choose
  the terminal (PowerShell, cmd or a WSL distro) and choose a rail button, running it when Siakap starts, or both. It
  becomes a session in the *Developer* folder whose startup commands are your lines, typed into a new tab you can
  see. Right-click a rail button to edit it or remove it from the rail.
- **Plugins from your team.** *Settings → Security → Plugins → Install plugin file...* opens a plugin file. Siakap
  shows its name, version, author, description and access level, and installs it when you click Install. Switch a
  plugin off or remove it in the same place (it stops after a restart). Hold Shift while unlocking to start without
  plugins.
  Plugins get full access, like extensions in other apps, so Siakap warns you before installing one and says whether
  your team signed it. Only install plugins from people you trust. Drag a plugin's rail button to put it anywhere on
  the rail (or focus it and press Alt+Up or Alt+Down); Siakap remembers the place.

  Writing a plugin: start the file with `// @name`, `// @version`, `// @author` and `// @description` lines. Besides
  everything in the app window, a plugin gets `siakap.panel({ label, icon, title })` (its own side panel with a rail
  button; returns the element to fill), `siakap.run(command, { shell, timeoutSecs })` (runs one command in the
  background, e.g. in `"wsl:Ubuntu"` or `"pwsh"`, and returns `{ ok, stdout, stderr }` without touching a terminal),
  `siakap.addButton({ label, icon, title, before, onClick })`, `siakap.toast(text, "info" | "ok" | "error")`,
  `siakap.on("ready" | "connect" | ... | "*", fn)` and `siakap.version`. To mark it as from your team, sign it: run
  `node scripts/plugin-sign.mjs keygen` once, then `node scripts/plugin-sign.mjs sign plugin.js`, and send the
  `.siakap-plugin` file it writes.
- **Desktops.** Like desktops in Windows: each desktop has its own tabs, and the others keep running in the background.
  The switcher left of the tabs (or Ctrl+Alt+Up) shows every desktop along the bottom and the chosen one's tabs as
  previews above. Click a tab to open it, a desktop to switch to it, *New desktop* to add one, or drag a tab onto a
  desktop to move it there. Ctrl+Alt+Left and Ctrl+Alt+Right switch desktops; a tab's right-click menu can also move
  it. Rename or close a desktop from its card; closing one moves its tabs to the desktop next to it.
- **Workspaces.** A workspace is a saved desktop: its tabs, their splits and the sessions in them. Set up a desktop the
  way you like it, open the overview and click *Save this desktop as a workspace*. Opening the workspace later (from
  the overview) makes a desktop with its name and connects every session again by itself: saved SSH and serial
  sessions, PowerShell, cmd and WSL. If it is already open, Siakap just switches to it. Changes you make on that
  desktop are not saved until you click *Update "name"* in the overview. *Settings → General → When Siakap starts →
  Open a workspace* opens one each time Siakap starts. Only session names and layouts are stored in a workspace;
  passwords stay with their sessions, and new servers still ask you to check their host key.
- **Status bar.** Along the bottom for the focused pane: its type, the WSL distro and folder, or for SSH the
  `user@host:port`, round-trip time (measured over the open connection every 5 s while the tab is focused) and cipher,
  then uptime and pane number. Turn it off in Settings. You can give it a shortcut in Settings → Shortcuts.
- **Favorites, tags and colours.** In the session editor's *Organise* section, star a session, give it tags, an
  environment such as Production (shown as a tag, Production in red) and a colour. The star beside search shows only
  favourites, and search finds tags and environments too.
- **Broadcast input.** Send one command to several panes at once: *Commands → Broadcast input*, tick 2 to 4 panes, then
  type in the yellow broadcast box. Only that box broadcasts; normal typing, pastes and macros never do. Esc stops it.
- **Keyboard and screen readers.** Tabs, menus, Sessions, Macros and SFTP work fully from the keyboard, buttons are
  labelled for screen readers, colours keep readable contrast in every theme, and animations stop when Windows asks
  for reduced motion.
- **Starts where you left off.** Pick what opens when the app starts: nothing, a shell such as your WSL distro, or a
  saved session, in one, two or four panes. You can also choose which shell new tabs use.
- **Encrypted vault.** Sessions, folders, macros, known hosts, settings and saved passwords all live in one file,
  encrypted with Argon2id and XChaCha20-Poly1305. It locks itself after a configurable idle time, or when you click
  Lock.
- **SSH.** Authentication tries the SSH agent first (the Windows OpenSSH agent, then Pageant; on a Mac the system
  agent), then a key file (with a passphrase prompt) or a password. Servers that ask for a one-time code or other
  2FA question at sign-in (keyboard-interactive) show you the question. FIDO security keys work through the agent.
  Host keys are trusted on first use, and a changed key is refused, full stop.
- **Jump hosts and port forwarding.** Reach a server through another saved session (like `ProxyJump`, up to four
  hops), and give a session local (`-L`), remote (`-R`) and SOCKS (`-D`) forwards that start with it. Ports listen on
  127.0.0.1 unless you choose otherwise, and stop when the tab closes.
- **Find in the terminal.** `Ctrl+Shift+F` (⌘F on a Mac) searches everything a terminal has shown, with match case,
  whole word and regular expression options.
- **Macros (Siakap compatible).** A macro types a list of commands into the terminal you clicked last. Highlight a
  value and click *Make input* to be asked for it on every run (`{{Switch port}}`), with a live preview and a paste
  button. Optionally edit the whole command before a run without changing the saved macro, or give a macro your own
  warning (*"This command is destructive"*) that must be confirmed before every run (one click, or two for *danger*). Organise them in folders
  with drag and drop, duplicate, rename, search across folders (and inside commands), and import or export Siakap
  backups, including the ones made by the Siakap Tabby plugin.
- **Startup commands.** A saved session can type commands once its prompt is ready, optionally in a start folder.
- **Command status on tabs.** The dot on each tab turns blue while a command runs, green on success and red on
  failure.
- **Serial consoles.** Connect to switches, routers and other devices over a COM port, like you would in PuTTY or
  MobaXterm. Ports are detected automatically (plug in a USB console cable and it shows up), the speed is picked
  from a dropdown (9600 by default, up to 921600, or a custom rate), and data bits, parity, stop bits and flow
  control can be changed. `Ctrl+Shift+B` sends a break for password recovery. Pastes and macros are paced to the
  port's speed with a short pause after each line, so long pastes aren't cut off (Settings > Connections > Serial and SFTP).
- **SFTP.** The side panel follows whichever SSH tab is focused and reuses its connection. Browse, create folders,
  rename, delete, download and upload with the native file dialogs, or drag files onto the panel. Whole folders
  upload, download and delete too (links inside are never followed). Transfers stream in
  chunks, show progress and can be cancelled. An interrupted upload never damages the file already on the server, and
  Siakap asks before replacing an existing file.
- **Security key notices.** *Touch your security key* while a sign-in waits for you, and a notice when a key is plugged
  in or removed, or (on Windows) moved to WSL and back, also by other tools. While Siakap is in the background they
  also come as Windows or macOS notifications. Settings has a *Send a test notification* button. Both can be turned
  off.
- **Touch alerts for a key in WSL (Windows).** When the key is attached to WSL and something there waits for a
  touch, Siakap says *Touch your security key*, by watching the key's own touch requests
  inside WSL. On by default, with a switch in Settings.
- **A key that looks attached but doesn't work.** After sleep or a WSL restart, usbipd can say a key is attached while
  WSL can't see it. The Key window checks WSL itself, says so, and **Re-attach** fixes it. After the computer wakes,
  Siakap checks and tells you. It never starts WSL to check, and never changes anything without a click.
- **Security keys in WSL (Windows).** Shown when usbipd-win and WSL are installed (or always/never, in Settings →
  Security). The Key button glows green when your key is attached to WSL, amber when it's plugged in but on Windows,
  and grey when no key is found (or usbipd-win / WSL is missing). It lists your connected security keys, and lets you attach one to WSL or
  detach it back to Windows with `usbipd`. Siakap checks afterwards that the key really moved.
- **Themes that reskin everything.** A theme colours the terminals, the whole app (light themes give a light app) and
  the app icon.
- **Sound and fun.** A chime when long commands finish, soft interface sounds, a pixel-siakap screensaver and a
  welcome splash, all optional. And **Fishing (Beta)**: a pixel-art fishing game in its own tab. The sky follows your clock, it rains now and then, and the Fish book keeps every kind you've caught.
- **Themes.** Nearly 40 colour themes (Catppuccin, Rosé Pine, Dracula, Nord, Gruvbox, Tokyo Night, Kanagawa,
  Everforest, Solarized and Siakap originals such as Laut Dalam, Teh Tarik and Batik). A theme editor with a live
  preview sets the terminal colours and the app's own colours (Save, or Save as a new theme to reuse), and themes
  import and export as JSON, including Windows Terminal colour schemes.
- **Icon packs.** Line, Solid, Pixel, Tiles, Neon, Isometric 3D, Badges, Doodle or Emoji, each drawn on its own. Line can
  be hand-drawn and thicker or thinner; Pixel can be drawn as dots.
- **Styles and animations.** Pick a style for the whole interface (Standard, Glass, Material, Fluent, Dot matrix, Retro
  or Minimal) and how it moves (Fluid, Bouncy, Slide, Subtle or Off). Loading indicators match the style. All built in.
- **Wallpapers.** A colour or your own picture behind the app and, separately, behind the terminal, or a see-through
  window that shows your desktop (blurred or clear; Windows 10/11 and macOS). Each style has its own default; Glass shows your
  desktop. You can also pick the interface font; Dot matrix uses the built-in Doto dot-matrix font.
- **No phoning home.** There is no telemetry, no automatic update check and no analytics, and the app loads no remote
  fonts or scripts. The only network connections it makes are the SSH sessions you open, and a request to GitHub when
  you click **Check for updates** in Settings → About.
- **Report a problem** (Settings → About) makes a report you can read, then save or copy and send yourself: versions,
  settings and the app's recent errors, with server names, user names and IP addresses hidden. The app never sends it.

## Installing

**[Download the latest version from the Releases page](https://github.com/Shaqqiem/siakap-term/releases/latest)**
(you need access to this repository).

1. On the Releases page, scroll down to **Assets** under the newest version.
2. Download **`Siakap.Terminal_<version>_x64-setup.exe`**, for example `Siakap.Terminal_0.5.2_x64-setup.exe`.
   It installs for your Windows user only, so you don't need admin rights. The `.msi` file is the same app for
   IT-managed installs; you only need one of the two.
3. Run the file you downloaded. If Windows shows *"Windows protected your PC"*, click **More info**, then
   **Run anyway**. The installer isn't code-signed yet, which is why Windows asks.
4. Open **Siakap Terminal** from the Start menu.

**On a Mac** (macOS 11 Big Sur or later, Apple silicon or Intel): releases from 0.11.0 on are Windows only. Releases
0.9.0 to 0.10.1 include a Mac disk image; for a newer version, build it yourself (see *Building* below), which gives
you the same `.dmg`.

1. Download **`Siakap.Terminal_<version>_universal.dmg`** from the Assets list of one of those releases.
2. Open it and drag **Siakap Terminal** into **Applications**.
3. The first time, right-click (or Control-click) Siakap Terminal in Applications and choose **Open**, then **Open**
   again. The app is signed for your Mac but not notarised by Apple, so a plain double-click is refused the first
   time. If macOS says the app "is damaged", run `xattr -dr com.apple.quarantine "/Applications/Siakap Terminal.app"`
   in Terminal, then open it.

To update on a Mac, use **Check for updates** in Settings → About, then **Open download page**, and drag the new
version into Applications to replace the old one. Your vault in `~/Library/Application Support/dev.siakap.terminal`
is kept. On a Mac, ⌘ replaces Ctrl+Shift in the shortcuts (⌘T new tab, ⌘C copy, ⌘V paste, ⌘F find, ⌘W close
pane); Ctrl+C still goes to the terminal. The security-key button and *open without the master password* are
Windows-only.

**On Linux** (x64; tested on Ubuntu 24.04): there's no ready-made download, so you build the package once on your
machine. It takes about 5 minutes.

1. Install the build tools. On Ubuntu or Debian:

   ```bash
   sudo apt install build-essential curl wget file git libssl-dev libxdo-dev libudev-dev libwebkit2gtk-4.1-dev librsvg2-dev libayatana-appindicator3-dev
   ```

   On Fedora (not tested):

   ```bash
   sudo dnf install @c-development curl wget file git openssl-devel libxdo-devel systemd-devel webkit2gtk4.1-devel librsvg2-devel libappindicator-gtk3-devel
   ```

2. Install Rust from [rustup.rs](https://rustup.rs) and Node.js 22 or newer (from [nodejs.org](https://nodejs.org)
   or your distribution).
3. Get the code and build the package (you need access to this repository):

   ```bash
   git clone https://github.com/Shaqqiem/siakap-term.git
   cd siakap-term
   npm ci
   npm run tauri build -- --bundles deb
   ```

   On Fedora, use `--bundles rpm`. For one file that runs without installing, use `--bundles appimage`.
4. Install it. On Ubuntu or Debian:

   ```bash
   sudo apt install ./target/release/bundle/deb/*.deb
   ```

   On Fedora, run `sudo dnf install ./target/release/bundle/rpm/*.rpm`. The AppImage is in
   `target/release/bundle/appimage/`: make it executable with `chmod +x` and run it.
5. Open **Siakap Terminal** from your applications menu, or run `siakap-terminal`.

To update on Linux, run `git pull` in the `siakap-term` folder, then repeat steps 3 and 4. Your vault in
`~/.local/share/dev.siakap.terminal` is kept. **Check for updates** in Settings → About still tells you when there's
a new version, but **Download and install** is Windows-only. Opening without the master password and the security-key
button are Windows-only too. Local tabs use your login shell (bash, zsh and others).

**Updating:** Siakap's releases are private, so first add your GitHub access token under **Settings → About → Update
access** (a fine-grained token with access to `Shaqqiem/siakap-term` only and **Contents: Read-only**). Then click
**Check for updates** in Settings → About, then **Download and install**: Siakap downloads the
new version, checks it against the release's checksum, and after a 3-second countdown closes. A small window then plays
an animation (a siakap swimming, getting caught and the new window bursting out) while the update installs, and the new
Siakap opens by itself. Each update plays a different one, picked at random. (Or download the newer `setup.exe` from the Releases page and run it.) It installs over the old version without uninstalling it first, and your sessions, macros and
settings are kept. After an update, Siakap shows a short tour of what's new.

> Installers up to 0.6.2 asked "Uninstall before installing?" when updating. If you see that, choose **Do not
> uninstall**, or if you do uninstall, leave **Delete the application data** unticked: that box deletes your vault.

You need Windows 10 or 11 (x64). The app uses WebView2, which Windows 11 already has; on Windows 10 the installer
adds it if it's missing. If you want agent authentication, turn on the OpenSSH agent service or run Pageant. The
security key button needs [usbipd-win](https://github.com/dorssel/usbipd-win) 4.x.

<details>
<summary>Checking the download (optional)</summary>

Each release also has a `SHA256SUMS.txt` with a fingerprint for each installer. To check that your download is
exactly what GitHub built, run this in PowerShell in your Downloads folder and compare the result with the matching
line in `SHA256SUMS.txt` (capital letters don't matter):

```powershell
Get-FileHash -Algorithm SHA256 .\Siakap.Terminal_0.5.2_x64-setup.exe
```

</details>

The first time it starts, Siakap asks you to choose a master password and creates the vault at
`%APPDATA%\dev.siakap.terminal\vault.json`. Use at least 12 characters (a short sentence works well). There's no recovery if you forget the password.

If you'd rather not type it every time, untick **Settings → Security → Ask for the master password when Siakap
opens** (it asks for the password once to confirm). Siakap then opens straight away on this PC, for your Windows
account only. The Lock button and auto-lock still ask for the password. Tick the box again to go back.

On Windows you can also skip the master password entirely: on the first-launch screen, tick **Don't use a master
password on this PC**. The vault is still encrypted, but only your Windows account on this PC can open it, and Lock
just hides the window behind an **Open** button. If your Windows account is reset or you move to a new PC, that vault
can't be opened, so export a backup now and then. You can add a password later with **Settings → Security → Set a
master password**.

## Using it

| What | How |
| --- | --- |
| New tab | `Ctrl+Shift+T` or the + button always open a new tab (with what *Settings → New tabs open* says). Right-click + for any terminal or saved session |
| Split a tab | `Ctrl+Shift+D` side by side, `Ctrl+Shift+E` top and bottom, `Ctrl+Shift+G` four panes. Each new pane starts empty and asks what to show: move one of your open sessions into it, open a terminal, or pick a saved session. Double-clicking a session in the Sessions panel also fills the empty pane. A tab is split once; close a pane to change it (up to 4 panes) |
| Open a serial console | **+ Serial** in the Sessions panel, or right-click + |
| Send a break (serial) | `Ctrl+Shift+B` |
| Close a pane | The x in the pane's corner, right-click → *Close this pane*, `Ctrl+Shift+W`, or Enter once the session has ended |
| Move a tab | Drag it left or right. Right-click a tab to rename, duplicate or close tabs |
| Switch tabs | `Ctrl+Tab` and `Ctrl+Shift+Tab` |
| Zoom | `Ctrl` and `+` / `-`, or `Ctrl` and the mouse wheel, zoom the terminal you're in; `Ctrl+0` resets it |
| Shortcuts | Every keyboard shortcut can be changed (or turned off) in Settings → Shortcuts |
| Copy and paste | Right-click pastes; with text selected, right-click copies it. Shift+right-click for the menu. Also `Ctrl+C` (copies when text is selected; otherwise it still stops the program) and `Ctrl+V`, or `Ctrl+Shift+C` and `Ctrl+Shift+V`. Mouse options are in *Settings → Terminal → Mouse and clipboard*, keys in *Settings → Shortcuts* |
| Organise sessions | The folder button makes a folder; drag sessions onto it. Right-click a session or folder for more. Click a folder to collapse it |
| Save what's on screen | Right-click a tab, or Shift+right-click in the terminal → *Save output to file...* (scrollback included, as plain text) |
| Log a session | Same menus → *Log to file...*; a red REC badge shows while it records. *Settings → Terminal → Session logs* can log every terminal automatically into a folder you choose |
| Settings | The gear in the left rail opens Settings as its own tab, in eight categories: General, Terminal, Connections, Appearance, Shortcuts, Security, Backup and About. The search box looks through all of them, shows how many settings match in each category and highlights the words; Esc clears it. The categories sit on the left, or on top (*Appearance → Interface → Settings menu*). Changes show at once; **Save** keeps them |
| Change the look | *Settings → Appearance*: a live preview and your themes are at the top; *All themes* shows every one. Pick a theme from the gallery, customise every colour (including the 16 terminal colours and the app's accent), save your own themes, and import or export them. Windows Terminal colour schemes can be imported directly |
| Touchscreen | Swipe a terminal to scroll (flick to go faster; works in `less` and `vim` too), tap to type, pinch to zoom its text. In the Sessions and Macros lists, swipe to scroll and press and hold to drag |
| Layout | *Settings → Appearance → Interface → Layout*: tabs at the top, bottom, left or right (on the sides they form a list with *+ New tab*; drag to reorder), and the side panel on the left or right |
| Quick connect | Type `user@host` or `user@host:port` in the Sessions search and press Enter. Right-click the tab and choose *Save as session...* to keep it; each tab has an icon for its type (SSH, serial, PowerShell, Command Prompt, WSL, other terminals), and a bar under SSH terminals shows the server and its encryption |
| Kapi, the companion | The pixel pet above Lock (a siakap, a cat or a dog) reacts to finished commands, connections and warnings, and needs looking after: food, fun, energy and clean. Fish you catch go into its pantry and earn coins. Click the bowl for its card: Feed, Play, Clean, Lights off, the shop and its name. A dot on the bowl means something is low. Its needs drop slowly, more slowly while Siakap is closed, and never below 15 then. It only learns that something happened, never what was on screen. Pick the pet, turn it off or make it quiet in *Settings → Appearance → Sound and effects* |
| Sounds and effects | *Settings → Appearance → Sound and effects*: a chime when a tab finishes a long command (adjustable threshold), soft interface sounds, volume, the pixel-siakap screensaver and the welcome splash |
| Save settings | Changes show at once but are only kept when you click **Save** (or press `Ctrl+S`) at the bottom of the Settings menu. **Discard** puts back the settings as they were last saved. Closing Settings with unsaved changes asks whether to save them |
| Change the font | *Settings → Appearance → Text and cursor* lists the fonts installed on your PC, fixed-width ones first, with line spacing and cursor shape and blinking. History length and the terminal bell are under *Settings → Terminal* |
| Stop a running macro | `Esc`, or the Stop button in the macro bar |
| Hide the side panel | Click the active icon in the left rail, or double-click the panel edge |

When the clipboard contains more than one line, the app shows what's about to be pasted in a box you can edit first.
Enter pastes, Shift+Enter adds a line, Esc cancels. You can turn this off in Settings, but I'd leave it on.

Scroll up to read earlier output and the view stays where you put it while new lines keep arriving. A **Scroll down**
button appears at the bottom of the terminal; click it to jump to the newest output and follow it again.

### Writing macros

```text
# Lines starting with # are notes.
show interface {{Switch port}} status
# @wait 1500
# @type y
```

Each ordinary line is typed and followed by Enter; blank lines are skipped. The `#` before `@wait` and `@type` is
optional, and `@ wait 100` or `@WAIT 100` work too; other lines starting with `@` (such as `@echo off`) are typed as
normal. The editor shows what each line will do as you write it. `# @wait 1500` pauses for 1.5 seconds
(the limit is one hour, and Stop cancels the wait). `# @type y` types `y` without pressing Enter. `@key tab` presses a key: enter, tab, up, down, left, right, esc, backspace, home, end, pageup,
pagedown, delete, or ctrl+c/d/z/l/a/e/u/r. `{{Switch port}}` is
an input: it's asked for once per run, however many times it appears, and its name can contain spaces. The easiest
way to make one is to highlight the value in the editor, type a name and click **Make input**.

By default, placeholder values may only contain letters, digits, spaces and `_ . / : @ , + -`, which keeps a stray
`;` or `$(...)` out of your commands. You can switch to unrestricted mode in Settings; control characters are still
rejected there, so a value can never sneak in an extra Enter.

A macro only types into the pane that had focus when you started it. If that pane closes or you click into another
one, the macro stops.

### Moving from the Siakap Tabby plugin

In the Siakap plugin, export a backup (*Export sessions and macros*). In Siakap Terminal, open **Macros** and click
the import button, then pick that file. Macros, folders and SSH, local and serial sessions come across, along with their
startup commands. Two things are deliberate:

- Imported macros ask you to review them before their first run.
- Imported startup commands are switched off until you turn them on in each session.

Passwords are never part of a backup.

Backups made by Siakap Terminal are scrambled, so they can't be read at a glance and only Siakap can open them. Siakap
refuses a scrambled file that was changed. To move data back to the Siakap Tabby plugin, use **Export plain file (not
scrambled)** in the Sessions or Macros *More* menu; that file is readable by anyone, so delete it when you are done.

### Moving from MobaXterm

In MobaXterm, right-click **User sessions** > **Export all sessions to file** (`.mxtsessions`), and export your macros
(`.mxtmacros`). You can also use your `MobaXterm.ini`. In Siakap Terminal, click the import button in the **Macros**
panel and pick both files at once.

- **Sessions:** SSH, SFTP (as SSH), serial and WSL sessions come across in the same folders. Other session types
  (RDP, VNC, Telnet, FTP, ...) are listed as skipped.
- **Macros:** recorded steps are turned into Siakap macros: typed text, Enter, Tab and arrow keys (`@key`), and pauses
  (`@wait`).
- **Login macros:** a session's login macro, whether its own steps or a named macro, and its "execute command" become
  startup commands. They are imported switched off; check one, then turn them all on from the import summary. If you
  import the sessions file before the macros file, the login macros link once the macros arrive. Importing the
  sessions file again fills in startup commands that an earlier import missed.
- **Terminal type:** each session keeps MobaXterm's terminal type (usually `xterm`), which is what the server
  is told the terminal is. Change it under the session's Advanced settings.
- **Passwords:** MobaXterm keeps passwords out of its export files, so they can't come across. The import summary
  asks once per login (user@host:port) and saves the password, encrypted, for every session that uses it.

### Guided tour

The first time you start Siakap Terminal, a short tour points out each part of the app. After an update, it only
shows what's new since the version you last used. Replay it any time from **Settings > About > Show the tour again**.

### Startup

Under Settings > General you can choose what opens when Siakap starts:

- **When Siakap starts:** nothing, a local shell, or one of your saved sessions.
- **Layout:** one pane, two side by side, or a 2×2 grid of that shell or session.
- **Default shell for new tabs:** for example `WSL: Ubuntu`, so `Ctrl+Shift+T` opens WSL instead of PowerShell.

The startup action runs once, the first time you unlock the vault after starting the app.

### Security keys and WSL

usbipd has to share the key once, and that needs administrator rights. When Siakap finds a key that isn't shared,
click **Share now**: Windows asks for administrator rights for that one command, and Siakap then attaches the key.
Or run it yourself in an administrator terminal:

```powershell
usbipd list
usbipd bind --busid <BUSID>
```

After that, click **Key** in the left rail. It lists the security keys that are plugged in, with your usual key marked
and shown first, and their BUSID and state. Pick one, then choose **Attach to WSL** or **Detach**:

- If more than one key is connected, nothing is selected for you.
- Right before acting, Siakap reads the device list again. If the key was unplugged, moved to another port or swapped,
  it stops instead of acting on a different device.
- If the key is already where you asked, nothing is sent.
- Afterwards Siakap waits for Windows (at most 6 seconds) to re-detect the key, and confirms the new state by the key's
  sharing identity. A key that disappeared is never reported as a success.
- Anything unexpected in usbipd's output stops with an error rather than a guess.

## Building from source

On Windows you need [Rust](https://rustup.rs) (stable, MSVC toolchain), the "Desktop development with C++" workload
from the Visual Studio Build Tools, and [Node.js](https://nodejs.org) 22 or newer.

```powershell
npm ci
npm run tauri dev
```

`npm run tauri build` produces the installers in `target\release\bundle\nsis` and `target\release\bundle\msi`.

On a Mac you need the Xcode command line tools (`xcode-select --install`), Rust and Node.js. For one app that runs on
both Apple silicon and Intel:

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm run tauri build -- --target universal-apple-darwin
```

On Linux, install the packages listed under *Installing → On Linux*, then build a package with
`npm run tauri build -- --bundles deb` (or `rpm`, `appimage`).

### Tests

```powershell
cargo test -p siakap-core
npm test
npm run build
```

The Rust tests cover the vault, the macro parser, folder handling, usbipd output parsing and host-key checks. `npm test`
runs the TypeScript macro parser tests with Node's built-in runner. `npm run build` type-checks the frontend and
builds it.

There's also a live SSH and SFTP test. It only runs when you point it at a real server whose home directory contains a
file called `big.bin`:

```powershell
$env:SIAKAP_TEST_SSH = "user:password@127.0.0.1:22"
cargo test -p siakap-core --test ssh_live
```

CI runs the tests on `windows-latest` and builds the Windows installers on every push (see
[`.github/workflows/build.yml`](../.github/workflows/build.yml)). The first time a new version number reaches `main`,
CI also publishes a release for it with the installers and a `SHA256SUMS.txt`. The Mac app isn't built by CI any more
(GitHub's Mac machines are often busy, and on a private repository they use ten times the minutes); build it on a Mac
as above when you need it. To ship an update, bump `version` in
`src-tauri/tauri.conf.json` and `package.json`, then push to `main`.

## Project layout

```text
core/              Rust library with no Tauri dependency
  vault.rs           encrypted storage
  remember.rs        optional Windows-protected key (open without the master password)
  model.rs           sessions, macros, settings, folder rules
  macros.rs          macro parser and input validation
  backup.rs          import and export (Siakap backups)
  mobaxterm.rs       MobaXterm session and macro import
  fonts.rs           installed font list for the font picker
  process.rs         running programs with fixed arguments and time limits
  pty.rs             local shells (ConPTY on Windows)
  ssh.rs             SSH client, host-key checks, jump hosts, 2FA questions
  forward.rs         port forwarding (-L, -R, SOCKS5 -D)
  sftp.rs            SFTP over an existing SSH connection
  serial.rs          serial ports and consoles
  security_key.rs    usbipd integration
src-tauri/         Tauri commands, app state and capabilities
src/               TypeScript frontend built on xterm.js
screenshots/  images used in this README
```

## Known limitations

- If an agent offers OpenSSH certificates, those are skipped; plain keys work.
- Locking the vault hides your terminals but doesn't disconnect them, unless you turn on *Disconnect all sessions
  when Siakap locks* in Settings. SECURITY.md explains why.
- The Mac app isn't notarised by Apple yet, so the first launch needs right-click → Open.
- A jump host signs in with its own saved password, key or agent; Siakap doesn't ask for the jump host's password
  when connecting (2FA questions from the jump host are asked).
