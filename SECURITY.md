# Security

Siakap Terminal stores SSH sessions, saved passwords and macros on your machine. This page explains what it protects,
what it doesn't, and how to report a problem.

## Reporting a vulnerability

Contact the maintainer directly rather than opening an issue. Include the version, steps to reproduce, and what an
attacker could do with it.

## What is protected

**The vault file.** Everything is kept in a single file, `vault.json`. The master password goes through Argon2id
(64 MiB of memory, 3 passes, 1 lane, with a random 16-byte salt) to produce a 256-bit key. The data is encrypted with
XChaCha20-Poly1305, using a fresh random 24-byte nonce on every save. Someone who copies the file, from a stolen
laptop, a backup or a synced folder, has to guess your password, and every guess costs them a full Argon2id run.

**Tampering.** The ciphertext is authenticated, and so is the file header (version, KDF settings and salt). Changing
any of it makes unlocking fail. The app also refuses KDF settings outside sane limits, so a modified file can't quietly
weaken the key derivation.

**File transfers can't destroy files.** SFTP uploads never open the existing remote file. Data goes to a new,
randomly named temporary file next to it, created exclusively, and is only moved into place once the transfer has
finished. That uses OpenSSH's atomic `posix-rename` where the server supports it. Otherwise the old file is moved aside,
the new one moved in, and the old one restored if that fails. If a file already exists, Siakap asks before replacing it
and keeps its permissions. A failed or cancelled upload removes only its own temporary file. Downloads work the same
way on your PC: an unpredictable temporary name, created exclusively, renamed over the target only when complete.

**Folder transfers stay inside the folder you chose.** When a folder is downloaded, every name the server sends is
checked before it becomes a local path: names with `/`, `\`, `:`, `..`, control characters, or that Windows would
treat as a device (`CON`, `NUL`, `COM1`...) are skipped and listed, so a hostile server can't write outside the
target folder. The download goes into a new folder and refuses to merge into one that already exists. Symlinks are
never followed in either direction: links on the server aren't downloaded, links on this computer (including Windows
junctions) aren't uploaded, and deleting a folder on the server removes links inside it as links, never what they
point to. Deleting a folder asks first, says it includes everything inside, and refuses `/`.

**Partial writes.** Saves go to a temporary file first, which is flushed to disk and then renamed over the old one. A
crash or power cut leaves you with either the old vault or the new one, never half of each.

**Secrets in the UI.** Saved passwords never reach the web view. The interface only learns *whether* a session has a
saved password; the Rust side looks it up when connecting. The master password and any one-off password you type do
pass through the web view once, on their way in.

**Secrets in memory.** On the Rust side, the vault key and saved passwords are zeroed when they're dropped. Locking the
vault, by hand or after the idle timeout, drops the key and all decrypted data. When the vault locks, the interface also forgets what it showed from the vault: session and macro lists,
settings, SFTP listings, open dialogs and messages. You can choose to have every terminal disconnected on lock as
well (Settings > Security).

**Guessing the master password.** After three wrong attempts, each further attempt waits 1, 2, 4 and so on, up to 30
seconds, before it is checked. On Linux and macOS the vault file is readable by your user only (0600); on Windows it
sits in your per-user AppData folder.

**Opening without the master password (optional, off by default).** If you untick *Ask for the master password when
Siakap opens*, Siakap saves the vault key in `remember.json` next to the vault, encrypted by Windows (DPAPI,
`CryptProtectData`) for your Windows account, with an app-specific extra value. Only your Windows account on this PC
can decrypt it; copying the files to another PC or account doesn't open the vault. Turning the option off needs the
master password. Ticking the box again deletes the file, and changing the master password replaces it. If the saved key
can't be used, Siakap deletes it and asks for the password. The Lock button and auto-lock still need the password.
The option isn't offered on Linux or macOS.

**No master password at all (optional, Windows only).** On first launch you can create the vault without a master
password. Siakap then encrypts it with a random 256-bit password that is never shown or stored anywhere except as the
Windows-protected key in `remember.json`. Locking only hides the window; **Open** unlocks with your Windows account. If
that key can't be read, Siakap never deletes it, because it is the only way in. Losing your Windows profile means
losing the vault. **Set a master password** re-encrypts the vault under a password you choose, deletes the saved key,
and from then on the vault behaves like any other.

**SSH host keys.** The first time you connect to a host, you see its SHA-256 fingerprint and decide whether to trust
it. Trusted keys are stored inside the vault, not in a plain `known_hosts` file. If a host later presents a different
key, the connection is refused with a warning, and nothing in the UI lets you click past it. This includes a key of a
different type, so an attacker can't turn the hard stop into a "trust this new key?" prompt by offering another
algorithm. To accept a legitimately changed key, remove the old entry under Settings > Trusted servers and connect again.

**The web view.** The content security policy only allows the app's own bundled files:

```text
default-src 'self'; script-src 'self' siakapplugin: http://siakapplugin.localhost; style-src 'self' 'unsafe-inline';
img-src 'self' data:; connect-src ipc: http://ipc.localhost
```

`siakapplugin:` is the app's own protocol for in-house plugins. It serves a plugin only while the vault is unlocked
and that plugin is switched on.

**Installed plugins have full access**, like extensions in other apps: they run in the app window and can do everything
the app can, including running commands on the PC and in WSL (`plugin_run`: one command through the chosen shell, with a
time limit, refused unless a full-access plugin is switched on), using sessions and saved passwords, and reading and
typing in terminals. Before installing, Siakap shows a full-access warning and whether the file is signed. This is a
deliberate trade-off chosen by the owner: a plugin is as trusted as any program you run, so install only plugins from
people you trust, and read unsigned ones first.

- A `.siakap-plugin` file signed with Ed25519 by a key built into this build (`core/plugin-keys.txt`) is marked as
  signed by your team. The signature covers the name, version, author, description, access level and code, and the
  backend checks it when the file is opened, when it is installed, and each time the code is served, so a signed file
  that was changed, or one signed by another key, is refused. The private signing key stays with whoever signs
  (`~/.siakap/plugin-key.pem` by default, outside the project) and is never in this repository.
- Plugins installed by earlier versions as *limited* keep running in the sandboxed frame (`sandbox="allow-scripts"`,
  opaque origin, CSP `default-src 'none'`) until they are installed again.
- Plugins pasted in by the maintainer need the maintainer password (checked by the backend, the same slow Argon2id as
  the vault).

An unsigned file can't replace a signed plugin. Holding Shift while unlocking starts without plugins. Anyone who holds a
signing key can make plugins that every copy of that build shows as signed by your team; if a key leaks, remove its line from
`core/plugin-keys.txt` and release a new version.

What isn't verified: the sandbox was tested on Linux (WebKitGTK). On Windows, WebView2 also puts Tauri's IPC script
into child frames, so a limited plugin may see `__TAURI_INTERNALS__`; its calls are still refused because they come
from a non-app origin, and the frame's CSP blocks the request itself.

Text from the vault is always inserted with `textContent`, never as HTML. The web view can't navigate away from the
app's own pages (enforced by the backend), and it can't open new windows. Links that a program or server prints into
the terminal (OSC 8 hyperlinks) are never opened. Clicking one shows the address as text, with a button to copy it.

**Access to your system.** The web view gets Tauri's core defaults plus the window controls the title bar needs
(minimise, maximise, close, drag, and checking whether the window is maximised) and setting the window icon (so it can
match the theme), and nothing else: no dialog, shell,
filesystem or clipboard permission. The backend treats the web view as untrusted, as if it could be running injected script, and limits what
it can ask for:

- **Files:** file dialogs are opened by the backend. Each path you pick, or drop onto the window, becomes a one-time
  grant, and file commands (import, export, upload, download) refuse any other path. Injected script can't read or
  write files you didn't choose. Picker grants are bound to the unlocked vault lifetime; locking invalidates them.
  Results from an earlier unlock and drops while locked cannot grant access.
- **Host keys:** `trust_host_key` only accepts the exact key a server presented in a connection that was just refused.
  A key can't be planted for a host you never connected to.
- **Locked means locked:** while the vault is locked, every command that opens, types into or lists terminals, files,
  serial ports, the clipboard, installed fonts or the security key is refused. Pending keyboard-interactive SSH waits
  are cancelled when locking. New terminal registration and transfer registration reject previous unlock lifetimes.
  A lock is not an atomic recall of an already sent command, accepted file operation, SSH handshake or agent touch;
  use Disconnect all sessions on lock when disconnecting retained terminals is required.
- **Clipboard:** copy and paste go through two backend commands, because the web view may refuse to read the
  clipboard itself. They work only while the vault is unlocked and handle at most 8 MB of text. This does mean that
  script running in the web view while it is unlocked could read the clipboard, the same as any program running as you.
- **Programs:** shells are picked from a detected list by id. Host names, user names and serial port names are
  validated, SFTP names can't contain `/` or be `..`, and usbipd bus ids may only contain digits and dashes.

**Session logs and saved output (opt-in).** *Save output to file* and *Log to file* write only to a file you pick in
a save dialog (a one-time grant, like other file commands). Automatic logs go only to the folder you choose with the
folder button in Settings: that dialog is run by the backend, which stores the folder itself, and saving settings
from the web view can't change it. Log file names are built from a timestamp and the session name with path
characters removed, and existing files are never overwritten. Logs are written in the Rust backend as output arrives,
with colour and cursor codes removed.

**Sounds, splash and screensaver.** Sounds are generated in the app (Web Audio); there are no sound files and nothing
is loaded from anywhere. The splash and the lock screen use the theme colours and the splash on/off choice, which are
kept in the web view's local storage on this PC because they're needed before the vault is unlocked; they are not
secret. The screensaver swallows the key or click that wakes it, so that key is never typed into a terminal; it
doesn't lock the app (auto-lock does that, and covers the screensaver).

**Font list.** The font picker reads the name and fixed-width flag from font files in the system and per-user font
folders. Only those two small tables are read, malformed files are skipped, and only family names reach the web view.

**Running other programs.** `usbipd`, `wsl` and the shells are started with fixed argument lists, never through a
shell command line. On Windows they run without a console window. Program locations are resolved to absolute paths:
`usbipd` from its standard install folder first, then `PATH`, ignoring any relative `PATH` entries. The current folder
is never searched. Every usbipd call has a time limit, and its output is validated strictly (bus id format, sharing
identity, client address, consistent states, no repeated bus ids). The security key action re-checks that the chosen
device is still the same one before it runs. It asks for administrator rights in one case only: when a key isn't
shared yet and you click **Share now**. Windows then shows its own administrator prompt for exactly
`usbipd bind --busid <BUSID>` (the bus id checked to be digits, a dash and dots), and nothing runs unless you agree.
Siakap never elevates itself or anything else.

**Developer mode** (off by default) turns a pasted command into a saved session. That session's startup commands
are the pasted lines, the same as a session you set up by hand. They are typed into a terminal tab you can see, after
a preview of exactly what will be typed and where. Developer mode adds no way to run programs hidden or outside a
terminal, and the lines are stored in the encrypted vault like any other session.

**Pasting.** Pasting text that contains line breaks shows you the text (which you can edit) and asks before sending
it, whichever way you paste: right-click, the menu, `Ctrl+V` or `Ctrl+Shift+V`. Pasted text that is a single line is typed but not run, because
nothing presses Enter for you. Right-click pastes by default (it copies instead when text is selected); turn it off
under Settings > Look if you'd rather get a menu.

**Broadcast input.** Typing into several panes at once only happens through the separate broadcast box, after you tick
each pane and arm it. It accepts one line of plain printable text (no paste, no drop, no control characters), checks
every pane is still the same connection before each write, and switches off on Esc, a tab change, clicking a
terminal, locking or a lost connection. Ordinary typing, pastes and macros are never broadcast. Nothing is saved.

**Quick SSH connect.** Connecting to `user@host` from Commands uses the same host-key checks as a saved session and
saves no session or password. Accepting a new host key still stores it in the vault, as usual.

**Crash log.** If Siakap crashes, it records the time and the file and line in Siakap's own code where it happened.
The crash message itself is never written, because it could contain a host name, path or other text. Only this log's
last 20 lines can go into a problem report, and only lines in that exact format.

**Macro input.** In the default safe mode, placeholder values must match `^[A-Za-z0-9 _./:@,+-]+$`. Unrestricted mode
still rejects control characters, so a value can't add an Enter. The check runs in the Rust backend using the setting
stored in the vault, so it can't be bypassed from the web view. A macro only types into the pane it started in, and
stops if that pane closes or loses focus.

**Backups.** Imports are parsed and validated in the Rust backend (20 MB and 20,000-entry limits; every macro,
folder, host, user and serial setting is checked). Duplicate macros are skipped, and nothing existing is overwritten.
Imported macros must be reviewed before their first run, and imported startup commands stay switched off until you
enable them. Exports never contain passwords.

Exports are **scrambled**, not encrypted: XChaCha20-Poly1305 with a key built into Siakap. That stops a casual reader
(someone who opens the file in Notepad or finds it in a synced folder) and makes Siakap refuse a file that was edited
or damaged. It does **not** protect against anyone who has the Siakap installer, because the key is inside it. Treat a
backup like the session list it holds: host names, user names, key file paths and macro scripts. A plain export (for
the Siakap Tabby plugin) is readable by anyone and asks for confirmation first.

**Privacy.** The app has no telemetry, analytics, automatic crash reporting or automatic update check, and loads no remote
fonts or scripts. It doesn't log terminal output, passwords or keys on its own; session logs are only written when you
turn them on. The only network traffic is the SSH sessions you start, and requests you trigger yourself: the update
check below, and reading plugin sources.

**Check for updates (manual).** Clicking *Check for updates* in Settings → About sends one HTTPS request from the Rust
backend to `api.github.com` for this repository's latest release. It carries a fixed user agent and no identifiers,
and runs only when you click; it never runs in the background. If GitHub's API refuses (for example its rate limit
for shared networks), the same click instead reads where `github.com/Shaqqiem/siakap-term/releases/latest` points and
fetches that version's `CHANGELOG.md` from `raw.githubusercontent.com` for the notes; nothing else changes. GitHub sees your IP address, as with any visit to the
Releases page. *Open download page* only opens addresses under this repository's Releases page, which the backend
checks before handing the address to the browser.

**Update access token.** The repository and its releases are private, so checking and downloading need a GitHub
access token, which you paste under *Settings → About → Update access*. It is stored inside the encrypted vault (never in
settings, backups or logs), the web view only ever gets its last four characters, and the backend only sends it to
`api.github.com`: as a `Bearer` header on the release check, and on the release-file downloads, which go through
GitHub's asset API. GitHub answers those with a short-lived link to its file host, which Siakap follows *without* the
token. Use a fine-grained token limited to this repository with *Contents: Read-only*, so a leaked token can't do more
than download releases. Removing it in Settings deletes it from the vault.

**Plugin sources (manual).** Under *Settings → Security → Plugins* you can add GitHub repositories, on github.com or
a company's GitHub Enterprise server, that list plugins in an `index.json`. Nothing is fetched when you add one. Only
clicking *Browse plugins* reads each source's `index.json`, and only clicking *Install* or *Update* downloads a plugin
file, both through that server's contents API (`api.github.com`, or `https://<server>/api/v3`). Addresses are built in
the backend from the source's host, owner and repository (checked when added: https only, plain names); redirects
aren't followed. A downloaded file must match the SHA-256 the index gives for it, is then checked exactly like a file
you pick (a signature, if present, must be from a key built into Siakap), and installs only after the same full-access
warning. An unsigned plugin from a source warns *Not signed* the same way. A source's access token is optional, stored
in the vault, never sent to the web view, and only sent to that source's own API host; for github.com sources without
their own token the update access token is used. Removing a source keeps the plugins installed from it. Anyone who can
push to a source can offer unsigned plugins under any name; signing is what vouches for them.

**Download and install (manual).** If you then click *Download and install*:

- The backend downloads the release's `setup.exe` and `SHA256SUMS.txt`, and only from this repository's release
  files (`github.com/Shaqqiem/siakap-term/releases/download/...`); addresses come from GitHub's answer and are checked,
  never from the web view. The download is streamed to a new file in your temp folder, limited to 300 MB.
- Its SHA-256 must match the `setup.exe` line in `SHA256SUMS.txt`. If not, the file is deleted and nothing runs.
- Only that exact file is run (its path stays in the backend). Siakap first asks before disconnecting open sessions,
  then copies its own program into the same temp folder and starts that copy as a small **update window**, passing it
  the installer's path, the path of the installed Siakap, the animation to show and the new version number. Then
  Siakap locks the vault and closes. The copy checks those arguments: the installer must be a `Siakap-Terminal-*-setup.exe`
  in that temp folder, the program to open afterwards must be Siakap's own, and the rest must be a known animation
  name and a plain version number. Otherwise it stops. It waits for the old Siakap to close, runs the installer
  silently (`/S`, no installer window, no questions), then opens the installed Siakap and closes. It never opens the
  vault, and its window can only ask how the install is going and open Siakap. It keeps its web view data in the temp
  folder, apart from Siakap's own. If the installer fails, it says so and can open the old Siakap, which is still
  there.

What this does and doesn't protect against: HTTPS and the checksum catch a damaged or swapped download in transit.
They don't protect against someone who controls this GitHub repository publishing a bad release, because the
installer and its checksum come from the same place, and the installer isn't code-signed. That is the same trust you
place in the Releases page when you download by hand.

**Report a problem (local only).** Settings → About → *Report a problem* builds a text report in the app and shows it
to you; it is only saved or copied when you click *Save report* or *Copy*, and the app never sends it. It holds the app,
Windows and WebView2 versions, your settings, counts of sessions, folders, macros, trusted servers and saved passwords
(numbers only), and a list of up to 500 recent events kept in memory since the app started: failed backend commands
with their error messages (never their arguments), messages shown, uncaught errors and terminals opening and closing.
It never holds terminal output, typed text, passwords, keys, macro contents or session details. *Hide server names,
user names and IP addresses* (on by default) replaces your sessions' and trusted servers' host and user names, IP and
e-mail addresses, and the user folder in paths with placeholders. The hiding works on names Siakap knows about, so read
the preview before you share it.

## What is not protected

- **Malware running as you while the vault is unlocked.** It can read memory, log keystrokes, watch the clipboard or
  drive the app. No desktop app can defend against that.
- **Your Windows account, if you open without the master password or have none.** With either option, anyone or any program that
  can use your signed-in Windows account can open the vault: someone at your unlocked PC, malware running as you, or
  an attacker who learns your Windows password. Keep the option off on shared PCs, and lock Windows when you walk away.
- **A weak master password.** Argon2id makes guessing slow, not impossible. New master passwords must be at least 12
  characters, use more than a handful of different characters and not be a well-known weak password, but these checks
  can't measure real strength. A short sentence of unrelated words is a good choice. Vaults created before this rule
  keep unlocking with their existing password; the rule applies when you set a new one.
- **Terminals left open after locking.** Locking wipes the vault from memory and hides the window contents, but open
  SSH and local sessions keep running, and their scrollback stays in memory. I chose this so a short idle timeout
  doesn't kill long-running jobs. Close the sessions you don't want left open.
- **JavaScript memory.** Passwords typed into the web view are JavaScript strings, which can't be wiped. They're
  dropped right after use, but may sit in freed memory until it is reused.
- **Swap, hibernation files and crash dumps.** These can contain decrypted data. Use full-disk encryption such as
  BitLocker.
- **File metadata.** The vault's size and modification time show roughly how much is stored and when it last changed.
- **Your SSH agent.** Any program running as you can ask the agent to sign. A FIDO key that requires a touch is the
  best protection here.
- **WebView2.** It's a Microsoft component that Windows updates on its own schedule. Siakap only loads its own files
  into it, and Tauri disables SmartScreen lookups, but the runtime itself is outside this app's control.
- **The servers you connect to**, and whatever they do with what you type.
- **Exported backups.** They are scrambled with a key built into Siakap, so anyone with Siakap can open them, and a
  plain export can be read by anyone. Don't put secrets in macros or startup commands.
- **Session logs and saved output.** They are plain, unencrypted text containing everything the terminal showed,
  including anything sensitive that was printed (a password you typed is normally not echoed, so it isn't logged).
  Logging is off unless you turn it on. Keep the log folder private, and delete logs you no longer need.

- **Wallpaper pictures.** A picture you choose as a wallpaper is copied unencrypted into Siakap's data folder
  (`%APPDATA%\dev.siakap.terminal`). It is checked to be a PNG, JPEG, GIF, WebP or BMP image and is only read after
  the vault is unlocked, but anyone who can read your files can see it. Don't use a picture you need to keep private.
- **See-through window.** With the see-through wallpaper, whatever is behind the Siakap window shows through it
  (blurred or clear). The lock screen is always solid.
- **Port forwards.** A forward is a door: a local (`-L`) or SOCKS (`-D`) port lets any program on this computer
  reach what the server can reach, as you, while the tab is open. Ports listen on 127.0.0.1 unless you change the
  listen address; another address (such as 0.0.0.0) lets other machines on your network use it too, and the session
  editor warns you. Forwards in an imported backup that listen on another address are imported switched off. A
  remote (`-R`) forward lets anyone who can reach that port on the server connect to the destination you set, from
  this computer. Siakap only accepts server connections for the ports it asked for, and only connects them to the
  destination you entered.
- **Jump hosts.** The jump host sees that you connect onward and to which host and port, but not what you send:
  the connection to the target is end-to-end encrypted through it, and the target's host key is checked against the
  vault as usual. Each jump host's own key is checked too.
- **Answers to sign-in questions.** One-time codes and other answers to a server's keyboard-interactive questions
  are sent to that server and not saved. Like typed passwords, they pass through the web view as JavaScript strings.
- **Security key notices.** To tell you when a security key is plugged in, removed or moved to WSL, Siakap looks at
  the computer's own USB device list every 2 seconds (Windows' device list, and `usbipd state` while a key is present;
  `/sys` on Linux; `ioreg` on a Mac). Only devices with that key maker's USB vendor id are looked at, nothing is
  stored, and nothing goes over the network. *Touch your security key* names the server you're signing in to, so it
  can appear on a screen others can see (and in the notification history). Nothing is shown while Siakap is locked,
  and both can be turned off in Settings → Security.
- **Touch alerts for a key in WSL.** To notice when a key attached to WSL wants a touch, Siakap runs, inside the
  running WSL distro and as root (`wsl -u root`, which needs no password): `modprobe usbmon`, mounts debugfs if
  needed, and reads `/sys/kernel/debug/usb/usbmon/0u`, all with fixed arguments and no shell. That monitor shows
  Siakap the first bytes of all USB traffic inside WSL; Siakap only looks at the key's own FIDO and smart-card
  endpoints, keeps a few bytes in memory, and stores or logs nothing. It runs only while the setting is on, Siakap is
  unlocked, a key is attached to WSL and WSL is running, and stops when the key is detached. Anyone who could
  already run commands as you could run `wsl -u root` too, so this gives no new access, but turn the setting off if
  you'd rather Siakap never runs anything as root in WSL.
- **The WSL check.** To see whether WSL can use an attached key, Siakap asks `wsl.exe` which distros are running and,
  only if one is, runs `find` and `grep` in it with fixed arguments (no shell) to list USB devices with that vendor
  id. It never starts WSL, reads nothing else, and Re-attach (detach + attach with usbipd) only runs when you click it.
- **The Mac app is not notarised.** It is ad-hoc signed by CI (so macOS can check it hasn't been altered after
  signing) but not signed with an Apple Developer ID. Check the `.dmg` against `SHA256SUMS.txt` before you open it
  the first time (`shasum -a 256 Siakap.Terminal_*_universal.dmg`). On a Mac, *open without the master password* is
  not available, and the vault lives in `~/Library/Application Support/dev.siakap.terminal`. Use FileVault for
  full-disk encryption.

## Supply chain

- Dependencies are locked (`Cargo.lock`, `package-lock.json`), and CI builds with `--locked` / `npm ci`.
- Every GitHub Action in the workflow is pinned to a full commit hash, not a movable tag.
- The clipboard uses `arboard`; on Windows the vault key protection uses `windows-sys` (DPAPI). Both are widely
  used crates and are covered by the audit below.
- CI runs `cargo audit` (RustSec) and `npm audit` on every push. At version 0.6.2, neither reported a known
  vulnerability. `cargo audit` lists advisories that are not vulnerabilities: `chrono`, `proc-macro-error` and
  `rustls-pemfile` (used to read the system's certificates for the update check) are unmaintained, as are `zbus_names`,
  `zvariant` and `zvariant_derive` (since 0.9.1, the Linux build's connection for desktop notifications), and `glib` has an unsoundness advisory, but `glib` is only used by the Linux build (GTK), not on
  Windows.

## Implementation details

- Cryptography uses the RustCrypto crates: `argon2` 0.5 and `chacha20poly1305` 0.10, with randomness from the
  operating system (`OsRng`). The SSH library is russh, built with the `ring` crypto backend.
- The vault file format is `{version: 1, kdf: {alg: "argon2id", m, t, p, salt}, nonce, ciphertext}`, with binary
  fields in base64. The authenticated header string is `siakap-vault|v<version>|<alg>|m=<m>|t=<t>|p=<p>|<salt>`.
- Changing the master password re-encrypts the vault with a new salt. It never lowers the KDF settings.
- The app is built on Tauri 2.12 with WebView2 on Windows.
- Tauri's `freezePrototype` option is off, because xterm.js modifies built-in prototypes when it loads and breaks with
  it enabled.
