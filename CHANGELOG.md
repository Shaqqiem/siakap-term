# Changelog

All notable changes to Siakap Terminal. Versions follow [Semantic Versioning](https://semver.org/); dates are
release dates. Each release on the [Releases page](https://github.com/Shaqqiem/siakap-term/releases) shows its section
from this file.

## [Unreleased]

## [0.18.7] - 2027-01-01

### Added
- Kapi earns a coin for every command that finishes without an error, on top of the coins from games and catches.
  Coins now buy its food too: the shop sells five foods (some fill it more, one cheers it up), nine decorations and
  three hats, and Kapi wears the hat you pick.
- Kapi is livelier: it blinks, does a hop, a dash or a somersault now and then, and shows hearts, crumbs, sparkles
  and coins when you feed, play, clean or it earns something.
- Settings → Kapi: **Always animate Kapi**, for when animations are off in Windows or in Look and you'd still
  like it to move.

### Fixed
- Kapi's card no longer runs off the top of a short window.

## [0.18.6] - 2026-12-29

### Fixed
- SSH: with the sign-in method on Auto, a saved password is now tried before the keys in your SSH agent.
  An agent holding many keys could use up the server's tries (OpenSSH allows 6), so the server hung up with
  "Too many authentication failures" and Siakap showed "Channel send error". Without a saved password, Siakap
  now asks for it in that case.
- SSH: when a server closes the connection during sign-in, Siakap shows the server's reason instead of
  "Channel send error" or "Disconnected".

## [0.18.5] - 2026-12-16

### Added
- Plugin sources (Settings → Plugins): add a GitHub repository, on github.com or a company GitHub server, as a
  source. Browse plugins lists what each source offers and shows which plugins can be installed or updated. Each
  source can have its own read-only token for private repositories. Nothing is fetched until you click Browse
  plugins, and every file is checked against the source's index.json checksum and the usual plugin signature rules.
- Plugin authors: `node scripts/plugin-index.mjs <repo-folder>` writes the index.json for a plugin source.

## [0.18.4] - 2026-12-16

### Added
- Plugins: an Update... button on each plugin picks a newer file of that plugin and starts it straight away. Refresh
  restarts one plugin, and Refresh all restarts every plugin. Installing a new version of a running plugin also
  restarts it at once, with no Siakap restart.
- Plugin authors: `siakap.onUnload(fn)` runs when the plugin is removed, switched off, updated or refreshed.

### Fixed
- A removed or switched-off plugin disappears at once (its buttons, panels and timers) instead of staying until Siakap
  restarts.

## [0.18.3] - 2026-12-15

### Fixed
- The blue "running" dot on a tab no longer stays on while a program sits waiting for you, for example at a
  "Password:" or "Ticket number/URL:" prompt. After 1.5 seconds of quiet it clears (hover says "Waiting for input"),
  and turns blue again when you press Enter.

## [0.18.2] - 2026-12-15

### Added
- Status-word highlighting also colours in-service (green) and out-of-service (red). Hyphenated words are matched
  whole first, then part by part, so link-down colours "down".

## [0.18.1] - 2026-12-15

### Added
- Status words in terminal output are coloured, like MobaXterm's keyword highlighting: up, ok, match and connected in
  green; down, error, failed and mismatch in red; warning in yellow. Only plain text is coloured (colours a program
  sets itself are kept), whole words only, and full-screen programs such as vim are left alone. Turn it off in
  Settings → Terminal text → Highlight status words.

## [0.18.0] - 2026-12-15

### Added
- Three new games in Settings → Games: Siakap Hunter, a deep-sea harpoon game with waves and bosses; Cyber Swarm, a
  survival shooter with upgrade modules and bosses; and Kopitiam Chaos, a night-market cooking stall where you take
  orders, cook and serve before customers lose patience.
- Medals in every game, paid in Kapi coins, plus pause (Esc or P), sound and best scores kept per game.
- Siakap Hunter: harpoon, net and torpedo, new enemies, a boss every few waves, chests, and a darker deep with a
  headlamp.
- Kopitiam Chaos: more dishes, VIP orders, a dinner rush and stall upgrades.
- Fishing: a smoother scene, a skill-based reel, a tournament, a tackle shop and a daily catch bonus.

### Fixed
- Colour for programs in WSL: Linux apps now see that Siakap supports 24-bit colour (and your NO_COLOR, if set), so
  they no longer fall back to fewer colours. SSH sessions also offer 24-bit colour to servers that accept it.

## [0.17.0] - 2026-12-13

### Added
- Kapi needs looking after: food, fun, energy and clean, with Feed, Play, Clean and Lights buttons on its card. Fish you
  catch go into its pantry and earn coins (ten more each day you visit) to spend in Kapi's shop on things for the bowl
  or room. A dot on the bowl means something is low. Needs drop slowly, more slowly while Siakap is closed, and never
  below 15 then.
- Fishing: the sky follows your clock, from sunrise to night with the real moon phase. It rains now and then, and fish
  bite more in the rain. Splashes, the catch leaping out of the water, the rod bending, and big banners for new fish,
  records and streaks.
- Fishing: let go at full power for a perfect cast (points ×1.5). New catches: a giant siakap that fights hard, and
  treasure chests.

## [0.16.8] - 2026-12-13

### Security
- Updated the P-521 key library to 0.14.1 (RUSTSEC-2026-0662: it could leak private keys used with its prehash
  signing functions).

## [0.16.7] - 2026-12-13

### Added
- Fishing: a fish book (Fish book button) with every kind you have caught, how many, the biggest and the day of the
  first catch. Kinds you haven't caught yet are dark shapes.
- Fishing: catch fish in a row for a streak. Each fish after the first adds 10% to the points, up to double; losing a
  fish ends the streak. Your longest streak is kept.

## [0.16.6] - 2026-12-09

### Fixed
- Installing a new version of a plugin that is running, or installing a removed plugin again, no longer starts a
  second copy next to the first. Siakap says to restart to use the new version.
- A plugin command run in WSL (`siakap.run`) now stops at its time limit inside WSL too, instead of running on there.
- A plugin command that prints a huge amount keeps the first 4 MB of its output instead of filling memory.
- Icon names given by plugins are checked before they are shown.

## [0.16.5] - 2026-12-09

### Added
- **Snap layouts on Windows 11.** Rest the pointer on Siakap's maximise button to get the same snap layouts menu as
  other windows.

## [0.16.4] - 2026-12-08

### Fixed
- A plugin's `siakap.run` in WSL now passes the command to bash unchanged. Before, WSL's default shell read it first,
  so `$variables` and `$(...)` were filled in too early and checks such as a service's status came back empty.

## [0.16.3] - 2026-12-08

### Added
- **Move plugin buttons.** Drag a plugin's rail button anywhere on the rail, or focus it and press Alt+Up or
  Alt+Down. Siakap remembers the place.

### Fixed
- A plugin that failed to load (for example because Siakap locked while it was loading) now loads at the next unlock
  instead of only after a restart.

## [0.16.2] - 2026-12-08

### Fixed
- Plugins installed from a file without a signature ran but didn't appear in Settings → Security → Plugins, so they
  couldn't be switched off or removed.
- After closing Settings by locking (or any other way while a terminal tab was open), the side panel could stay hidden
  and its rail buttons did nothing until Siakap restarted.

## [0.16.1] - 2026-12-07

### Changed
- **Plugins work like extensions in other apps.** Any plugin file installs after a full-access warning (signed ones
  say they're from your team). Plugins can now have their own side panel (`siakap.panel`) and run a command in the
  background and read its output (`siakap.run`), so a status monitor no longer types into your terminal. Reinstall a
  plugin installed as *limited* to give it full access.

### Fixed
- Opening a workspace ran the startup commands of only one session; the others were refused because a macro was
  already running. Each session's startup commands now wait their turn.

## [0.16.0] - 2026-12-07

### Added
- **Desktops.** Like desktops in Windows: each desktop has its own tabs, and the others keep running. The switcher
  left of the tabs (Ctrl+Alt+Up) opens an overview with every desktop along the bottom, *New desktop*, and the chosen
  desktop's tabs as live previews. Drag a tab onto a desktop to move it. Ctrl+Alt+Left/Right switch desktops.
- **Workspaces are saved desktops.** *Save this desktop as a workspace* keeps all of a desktop's tabs and sessions.
  Opening the workspace brings them back on their own desktop and connects every session by itself. Settings can open
  a workspace each time Siakap starts. Workspaces saved by earlier versions open as one tab.
- **Plugins from your team.** *Settings → Security → Plugins* installs plugin files. A plain `.js` plugin installs as
  *limited*: it runs sandboxed and can add rail buttons, show messages and type into the focused terminal (asking
  first for anything with a line break), with no access to your sessions, passwords or files. A plugin that needs
  full access must be signed by your team; Siakap refuses it if it was changed or signed by anyone else.
  `scripts/plugin-sign.mjs` makes your signing key, adds it to the build, and signs plugins.
- **Terminal type for SSH sessions.** *Advanced settings* can set what the server is told the terminal is (default
  `xterm-256color`). MobaXterm imports keep MobaXterm's type (`xterm`).

### Fixed
- Updated `serde_json` to 1.0.157 for two security advisories (RUSTSEC-2026-0649, RUSTSEC-2026-0650).
- **MobaXterm import keeps login macros and asks for passwords.** Sessions imported before their macros file now get
  their login macros when the macros arrive, and importing the sessions file again fills in startup commands an earlier
  import missed. Because MobaXterm's export files never hold passwords, the import summary now asks for each login's
  password once and saves it, encrypted, for every session that shares that login.
- The terminal's last line (where you type) could sit half under the status bar. The terminal now fits the space
  inside its padding.

## [0.15.0] - 2026-12-04

### Added
- **Developer mode.** Turn it on in *Settings → General*, and a + button appears on the left rail. Paste a command
  (one or more lines), pick the terminal it runs in (PowerShell, cmd or a WSL distro), and Siakap makes a rail button
  for it, runs it each time Siakap starts, or both. It is saved as a session in a *Developer* folder, and the lines
  are typed into a terminal you can see. Right-click a rail button to edit it or take it off the rail.
- **Share now for security keys.** When a key isn't shared with WSL yet, the message has a *Share now* button. Windows
  asks for administrator rights for `usbipd bind` only, and Siakap then attaches the key. Nothing runs unless you agree.

## [0.14.0] - 2026-12-04

### Added
- **Kapi, the companion.** A pixel pet above Lock: a siakap in a bowl, or a cat or a dog in a little room. It cheers when a long command finishes, worries
  when one fails, follows your connections, hides when a server's key has changed, and grows as you catch fish in
  the fishing game. Click the bowl to see it up close and give it a name. Kapi only learns that something happened
  (a command finished, a connection dropped), never what was on screen, and it is never shown on the lock screen.
  Pick the pet, switch it off or make it quiet in *Settings → Appearance → Sound and effects*.
- **Workspace switcher.** A button left of the tabs lists saved workspaces with their pane count, saves the current tab
  as a workspace and opens the manager. Workspaces now remember local shells too (PowerShell, cmd, each WSL distro),
  and those panes start again when the workspace opens.

### Changed
- **Tab icons instead of text badges.** Each tab shows an icon for its type: SSH, serial, PowerShell, Command Prompt,
  WSL or another terminal. Hover the icon for its name. The SSH label in the connection bar is an icon too.
- **Status bar for every tab.** It now shows on local tabs too: the type, the WSL distro and folder, uptime and pane
  number. SSH tabs add `user@host:port`, round-trip time and the cipher.

## [0.13.0] - 2026-12-04

### Added
- **Quick connect from Sessions.** Type `user@host` (or `user@host:port`) in the Sessions search and press Enter.
- **Save as session.** Right-click a tab opened by quick connect, a terminal or a serial port and choose *Save as
  session...*: the editor opens filled in (never with a password you typed), and the tab is linked to the new session.
- **Tab badges and connection bar.** SSH and SERIAL tabs carry a small badge, and a bar under an SSH terminal shows
  the user, server and the encryption agreed with the server. Both can be switched off in *Settings → General*.
- **Layout.** Tabs can sit at the top, bottom, left or right (as a list with *+ New tab*), and the side panel on the
  left or right: *Settings → Appearance → Interface → Layout*.

### Changed
- **Settings** has eight categories: General, Terminal, Connections, Appearance, Shortcuts, Security, Backup and
  About. Search looks through all of them, shows how many settings match in each and highlights the words; Esc clears
  it. Appearance opens with a live preview and six themes. The categories can sit on the left or on top.
- **Settings are kept when you click Save** (or Ctrl+S). Changes still show at once; *Discard* puts back the saved
  settings, and closing Settings with unsaved changes asks first. This replaces Undo and Revert all.
- **Backups are scrambled.** Exports can't be read at a glance, only Siakap opens them, and a changed file is refused.
  Older plain backups still import. *Export plain file (not scrambled)* is there for the Siakap Tabby plugin, after a
  warning about what anyone could read. Saved passwords are never included. See SECURITY.md for the limits.
- **Security** shows plainly that new servers ask before they are trusted and changed host keys are always refused.

## [0.12.2] - 2026-12-03

### Changed
- **Sessions list.** The environment shows as a small tag after the name (Production in red) and favourites have a
  star icon, so the server address no longer gets pushed out. Session colours no longer shift the row sideways, and the
  empty gap under the search box is gone.
- **Session editor.** The basic form is back to type, address, user, password, name and folder. Favourite, tags,
  environment and colour live in a new *Organise* section, and the colour is picked from swatches.
- **Drop-downs** match the text fields in every style instead of showing a light system button.
- **Command palette.** Plain rows with an icon each, the shortcut key on the right, and sections for commands, panels,
  the current tab and saved sessions (favourites first). The row Enter will run is highlighted.
- **SFTP.** With no connected SSH terminal in focus, the panel lists the connected servers to pick from, or offers to
  open Sessions.
- **Settings → Appearance** shows ten themes (yours and the one in use included) with *Show all themes* for the rest.

### Fixed
- Right-click menus opened with the mouse no longer show a keyboard focus ring on the first item.

## [0.12.1] - 2026-12-03

This release includes everything planned for 0.12.0, which was never published.

### New
- **Broadcast input.** Choose at least two connected panes in one tab from Commands, arm them, then type
  one line in the dedicated command field. Ordinary typing, pastes and macros stay single-target.
  Disarm with Esc; switching tabs, returning to a terminal, locking or losing a connection also disarms.
- **Workspaces.** Save the current split layout from Commands and restore it disconnected.
  Only saved session references and split geometry are stored in the encrypted vault.
- **Session organization.** Edit a saved session to set a favorite, tags, environment label and color.
  Filter favorites or search tags in Sessions. Metadata stays in the encrypted vault.
- **Quick SSH connect.** Open Commands and enter `user@host:port` to connect without saving a session.
  Host-key verification still applies.
- Next and previous pane actions in Commands and Keyboard shortcuts. No default keys are changed.
- **Command palette.** Click Commands to search saved sessions and common actions, including switching focus
  between panes. Use the arrow keys and Enter, or set your own shortcut under Keyboard shortcuts.

### Fixed
- Added a repeatable synthetic terminal output fixture and a native Windows release checklist for comparing
  startup, idle resources, output speed, accessibility and hardware behavior against 0.11.6.
- Cancel startup commands waiting for a prompt when their terminal reconnects, closes or the vault locks.
  A previous prompt timeout cannot remove a new connection's waiter.
- Keep clipboard reads and multiline paste reviews bound to the original connection and vault unlock.
  Ignore late results after a reconnect or lock, and identify the target pane in the paste review.
- Long font names that contain non-ASCII characters no longer panic when Settings trims them to its byte limit.
- Windows builds now run the Tauri backend tests, legacy vault migration fixtures, strict frontend build and Clippy
  before packaging installers. The local release check stops at the first failed gate.
- File and folder picker results from an earlier vault unlock no longer grant access after locking or unlocking again.
  Drops while locked and stale upload retries cannot restore those grants.
- Locking cancels pending SSH keyboard-interactive questions. Ignore old answers and reject new questions from an
  earlier unlock. Close obsolete connections before opening a shell or starting forwards where possible.
- Consume the exact pending host key and store the trust decision together, so a vault lock cannot split the two steps.
- Do not register an SFTP transfer from an earlier unlock or replace a live transfer's cancellation flag. Reject stale
  SFTP channel opens. Already running operations keep the existing connection and cancellation policy.
- Sessions and Macros keep the search field focused while results change, show the result count and let you
  open folders and row actions with the keyboard. Enter on an action button no longer also runs the parent row.
- Menus support Up, Down, Home, End and Esc, return focus to their opening control and fit the scaled window.
  Macros can now be moved to another folder from their actions menu without dragging.
- SFTP keeps file selection in place, supports arrow-key selection and shows loading, empty and error states.
  Ignore old folder listings and stop pending file actions if the original SSH connection changes or the vault locks.
- Decorative fish, credits and Material ripples follow reduced motion. The screensaver shows a still scene with
  motion off and removes its wake listeners when stopped.
- App colours now keep readable text, status colours and button labels across light and dark themes. Saved theme and
  terminal colours are not changed. Dialogs use solid backgrounds so warnings stay readable over wallpapers.
- Settings fields and switches have clearer edges and checked states. Recording labels and macro warnings use the
  readable error and warning colours. Switches stop animating when animations are off or reduced motion is requested.
- Terminal and Settings tabs have keyboard-accessible activate and close buttons. Keep tab-strip focus on status redraws.
- Rail buttons announce their selected state; focused close buttons remain visible. More CSS animations stop with reduced motion.
- Reject terminal opens and pending host keys from an earlier vault unlock, even after unlocking again.
- Ignore output and sign-in callbacks from replaced connections, and close terminals that finish opening after cancellation.
- Cancel scheduled reconnects on vault lock or pane close, and recheck the reconnect setting before retrying.
- Macros reserve their runner before review and stop if the original terminal connection changes.
- File transfers show when cancellation is requested and prevent repeated cancellation clicks.
- Settings search finds customization blocks and matches words in any order.
- Split panes have a stronger focus outline, and command palette results support Up from the search field.
- Interface transitions and decorative rail animations stop when reduced motion is requested.
- Crash reports now record only the time and where in Siakap's code it happened (for example `model.rs:723`), never
  the crash message, which could contain a host name or other text you typed.
- Problem reports include selected operational settings instead of full settings and omit the data folder path.
- Dialogs now cancel their waiting actions when the vault locks, and keep keyboard focus inside the open dialog.
- Settings saves are queued so an older response cannot replace a newer edit. Pending edits are cancelled on lock.
- Added accessible names to the main controls, status announcements, visible focus and initial High Contrast support.
- Loading indicators stop animating when Windows requests reduced motion.
- Frontend diagnostics record error categories rather than arbitrary error messages that may contain private data.

### Changed
- Panel and section headings use sentence case instead of spaced capitals.
- Status lights are small solid lights without a glow; a running command blinks instead of pulsing.
- The tour highlight is a plain outline that appears once instead of a pulsing glow.
- The lock screen and start-up screen use the plain background.
- Favorites only is now a star button beside the session search, and the match count appears only while
  filtering.

## [0.11.6] - 2026-12-02

### New
- **Edit a multi-line paste before it goes in.** Pasting more than one line now shows the text in a box you can
  change: fix a line, remove one, add one. **Enter** pastes, **Shift+Enter** adds a new line, **Esc** cancels.
- **Scroll down button.** Scroll up while a command is still printing and the view stays where you are instead of
  jumping to the bottom. A **Scroll down** button shows at the bottom of the terminal (highlighted when new lines
  have arrived); click it to go to the newest output and follow it again.
- **Enter runs a macro from its review window.** In the window that lets you check or edit a macro before it runs,
  **Enter** now runs it; **Shift+Enter** adds a new line.

### Fixed
- Closing a dialog with Esc no longer sends the Esc to the terminal behind it (it could swallow the next key you
  typed there).

## [0.11.5] - 2026-12-02

### Fixed
- **Long pastes into a serial console no longer get cut off.** Siakap used to send a paste to the COM port all at
  once; switches, routers and boards without flow control dropped what they couldn't take in, so a script pasted
  into vim (or a config pasted into a router) arrived with lines missing. Pastes and macros now go out no faster
  than the port's speed, with a short pause after each line. Typing is unchanged.
- New settings in **Settings > Connections > Serial consoles**: *Pause after each line when pasting* (25 ms by
  default; raise it if a slow device still loses text) and *Pause after each character* (0 by default, for very
  slow devices).

## [0.11.4] - 2026-12-02

### Fixed
- **The Key button's colour now follows the key between Windows and WSL:** **green** when it's attached to WSL,
  **amber** when it's plugged in but on Windows, **grey** when no key is found (or usbipd-win / WSL is missing). In
  0.11.3 it stayed green whenever a key was plugged in. It also changes straight after you use the Key button, and
  within about 12 seconds when another tool attaches or detaches the key.

## [0.11.3] - 2026-12-02

### New
- **The Key button shows your security key at a glance:** its key glows **green** when a key is connected (the
  tooltip also says when it's attached to WSL), **amber** when none is found, and **grey** when it can't be used on
  this PC (no usbipd-win or WSL). It updates by itself within a couple of seconds of plugging the key in or out.

## [0.11.2] - 2026-12-02

### Changed
- **Danger** macro warnings no longer ask you to type the macro's name: click **Run**, then click it again (**Click
  again to run**). A quick double-click doesn't count, and after 4 seconds it goes back to **Run**.

## [0.11.1] - 2026-12-01

**Ctrl+C / Ctrl+V and macro warnings.**

### New
- **Ctrl+C copies and Ctrl+V pastes** in the terminal, as in Windows Terminal. Ctrl+C only copies when text is
  selected (and then clears the selection); with nothing selected it still stops the running program. Ctrl+Shift+C
  and Ctrl+Shift+V work as before. Change or turn them off in Settings → Keyboard shortcuts.
- **Macro warnings.** In a macro's editor, **Warning before it runs** takes your own words, for example *This
  command is destructive: it reboots the switch.* The warning shows every time before the macro runs, with the
  terminal it will type into, and nothing is sent until you confirm. **Caution** asks for a click; **Danger** asks
  you to type the macro's name. Macros with a warning get a *caution* or *danger* badge in the list, and warnings
  are kept in backups.

## [0.11.0] - 2026-12-01

**Zoom, your own shortcuts, and a fishing splash.**

### New
- **Zoom a terminal** with `Ctrl` and `+` / `-` (or the numeric keypad), or `Ctrl` and the mouse wheel; `Ctrl+0` goes
  back to the size in Settings. Each terminal zooms on its own, and a small label shows the size.
- **Change the keyboard shortcuts** in Settings → Keyboard shortcuts: click **Change** and press the keys you want,
  or choose **No shortcut**. If another action already uses those keys, they move to the new one, and Siakap warns you
  when a key would no longer reach the terminal (such as `Ctrl+C`). **Reset** puts one back; **Reset all** puts them all
  back.
- **The welcome splash** is sometimes a short fishing animation now (a siakap eating the line, then a new window
  bursting out), and sometimes the logo and greeting as before. Click or press a key to skip it.

### Changed
- The update animation is a surprise: each update plays a random one. The **Update animation** choice and the list
  of previews are gone from Settings → About.
- Releases are Windows only from now on: the Mac disk image is no longer built automatically. To run Siakap on a Mac,
  build it there with `npm run tauri build -- --target universal-apple-darwin` (see the README).

## [0.10.1] - 2026-12-01

**Updates from private releases.**

### New
- Siakap's repository and releases are now private. **Settings → About → Update access** takes your GitHub access
  token, so **Check for updates** and **Download and install** keep working. Make a fine-grained token on GitHub with
  access to `Shaqqiem/siakap-term` only and **Contents: Read-only**. The token is kept encrypted in your vault, only
  its last four characters are ever shown, and it's only sent to GitHub's API when you check or download.
- Without a token (or with one that can't see the releases), Check for updates now says so instead of failing with
  a general error.

**Updating from 0.10.0:** 0.10.0 can't see private releases, so install 0.10.1 by hand once (get the setup.exe from
the release page while logged in to GitHub). After that, add your token and updates work from the app again.

## [0.10.0] - 2026-11-30

**Updates you can watch.**

### New
- **Download and install** no longer freezes the screen and then shows the installer's own window. Once the update
  has downloaded (and passed the checksum), Siakap steps aside and a small window plays an animation while the
  update installs: a siakap swims and eats the fishing line as the progress bar, gets reeled in and shown off, and
  the new window bursts out. Then the new Siakap opens by itself.
- **22 update animations**: Sampan (and its first draft), Pocket, Ink, Terminal, Sunset, Ice fishing, Arcade, Abyss,
  Storm, Kampung, Wayang, Cosmic, Koi pond, First person, Paper craft, Tiny island, From below, Comic, LED board,
  Watercolour and Hologram. **Settings → About → Update animation** picks one, or a random one each time (the
  default). **All update animations** lists them with a **Preview** button for each.
- The installing part follows the real install, and the version shown is the one being installed.

### Changed
- **Settings → Appearance:** the theme list now folds away (**All themes**). Settings remembers whether you left it
  open.
- The installer now runs silently; if it fails, the update window says so and can open your current Siakap again.

## [0.9.9] - 2026-11-29

### Security
- Updated `curve25519-dalek` (used for SSH key exchange and ed25519 signatures) from 5.0.0 to 5.1.0, which fixes an
  arithmetic bug in its AVX-512 code path (RUSTSEC-2026-0620). Newer Intel and AMD processors can use that path.
  Nothing else changes.

## [0.9.8] - 2026-11-29

**The Key button only where it can work.**

### Changed
- The **Key** button (move a security key between Windows and WSL) now only shows on Windows PCs that have
  **usbipd-win** and **WSL** installed. If you use your key in a virtual machine instead, it no longer shows a button
  that can't do anything. **Settings → Security → Show the Key button** can set it to Always or Never, and says what
  was found.
- The WSL touch-alert switch, and WSL in the notice descriptions, only show when WSL is installed.

## [0.9.7] - 2026-11-29

**Run macros straight away.**

### New
- **Settings → Macros → Edit the whole command before running** shows how many macros ask to be edited before they
  run, with **Run all without editing** (and **Edit all before run** to go back).
- **Right-click a macro folder → Run these without editing** (or **Edit these before run**), for the folder and its
  subfolders.
- **Import → "This is my own file"**: each macro keeps the *edit before run* setting saved in the file. Left
  unticked (the default), imported macros still show their whole command before their first run, which is safer for
  files from someone else.

Macros with `{{inputs}}` still ask for those values; that's separate from editing the whole command.

## [0.9.6] - 2026-11-29

**Delete many sessions or macros at once.**

### New
- **Settings → Macros → Delete all macros** and a new **Settings → Sessions** section with **Delete all sessions**.
  Both offer to export a backup first, and Delete only works once you type how many will go.
- **Delete folder and its macros / sessions**: right-click a folder that isn't empty. Deletes the folder, its
  subfolders and everything inside, after the same confirmation. Empty folders delete as before.
- Deleting sessions also removes their saved passwords and clears anything that pointed at them (another session's
  jump host, the session to open at startup). Open tabs keep running and trusted servers are kept.

### Fixed
- A macro made with **Duplicate macro** couldn't be renamed (it said the macro "already does the same thing"). Only a
  save that creates a new duplicate is refused now.
- Deleting a single session left other sessions pointing at it as their jump host.

## [0.9.5] - 2026-11-29

**Fishing (Beta).**

### New
- **Fishing**, a small pixel-art game in its own tab (Settings → Sound and effects → Games → *Play*). Hold to cast
  (longer = further), move the hook up or down, strike when a fish bites, then reel in: hold to pull, and let go when
  the line turns red or it snaps. Siakap, tilapia, keli and kembung swim at different depths and fight differently;
  now and then there's a golden siakap, or an old boot. Your best score and biggest catch are remembered on this PC.
  It's a beta: tell us what to improve. The game only runs while its tab is in front.

## [0.9.4] - 2026-11-29

### Changed
- Internal clean-ups in how a few dialogs are built (sign-in questions, SFTP delete confirmation, security key
  notices). Nothing changes in how Siakap looks or works.

## [0.9.3] - 2026-11-29

**"Touch your security key" when the key is attached to WSL.**

### New
- **The key blinks for something in WSL? Siakap tells you.** When the key is attached to WSL and something there
  (ssh, git, gpg) waits for a touch, Siakap now shows *Touch your security key*, plus a Windows notification while
  Siakap is in the background. Siakap watches only the key's own touch requests
  inside WSL, as root (`wsl -u root`, fixed commands, no shell), only while the key is attached and WSL is running.
  - FIDO2 keys report "touch needed" themselves, so those alerts are certain; U2F is a reliable inference; smart-card
    (PIV/OpenPGP) alerts are estimates, as a slow operation looks the same.
  - On by default; turn it off in Settings → Security → *Tell me when the key wants a touch in WSL*.
  - If the WSL kernel has no USB monitor (`usbmon`), Siakap says so once and doesn't retry for a while.

### Fixed
- Clicking **Settings** again now closes it and brings back what was there, like the other buttons on the left.

## [0.9.2] - 2026-11-28

**A security key that looks attached but doesn't work in WSL: Siakap now notices and fixes it.**

### New
- **Does WSL really see the key?** The Key window now also asks WSL itself, not only usbipd. After the laptop
  sleeps, or WSL restarts, usbipd can still say *Attached* while WSL can't use the key. Siakap then shows *Attached,
  but WSL can't see it* and picks that key for you.
- **Re-attach** in the Key window detaches the key, attaches it again and checks that WSL can see it. If WSL isn't
  running, Siakap says so and offers *Detach* instead (attaching needs a running WSL). Siakap never starts WSL to
  check, and only asks a distro that is already running.
- **After the computer wakes:** if an attached key isn't visible in WSL, a notice says so, with an **Open Key**
  button (and a Windows notification while Siakap is in the background). Nothing is changed until you click.
- **Send a test notification** in Settings → Security → *Security key notices*: shows a sample notification and
  changes no USB device. Useful to check that Windows (or Do not disturb) lets Siakap's notifications through.

### Changed
- Attach, Detach and Re-attach results now also come as a Windows notification when Siakap isn't the window in front
  when they finish, so you see them if you switched away while the key was moving.
- Security key messages use one format: *Security key - attached*, "BUSID 1-7. Ready for WSL USB access.", *Security
  key - detached*, "BUSID 1-3. Available to Windows again.", *Security key - connected* / *removed*.
- Product and brand names are no longer shown: notices say *security key*, not the device's own name.

## [0.9.1] - 2026-11-28

**Security key notices.**

### New
- **Touch your security key:** while signing in waits for you to touch a FIDO security key (used through the SSH
  agent), the terminal shows *Touch your security key* until you do.
- **Plugged in and removed:** Siakap tells you when a security key is connected or unplugged.
- **Moved to WSL and back (Windows):** Siakap tells you when a key is attached to WSL or detached back to Windows,
  also when another tool (such as `usbipd` in a terminal) moved it.
- **System notifications:** while Siakap isn't the window in front, these notices also appear as Windows (or macOS)
  notifications.
- Both can be turned off in Settings → Security → *Security key notices*. Nothing is shown while Siakap is locked.

## [0.9.0] - 2026-11-28

**Siakap on the Mac, two-step sign-in, whole-folder transfers, jump hosts and port forwarding.**

### New
- **macOS version.** One app for Apple silicon and Intel Macs (macOS 11 or later), as a `.dmg` on the Releases page.
  It uses the Mac's own window buttons, ⌘ shortcuts (⌘T, ⌘C, ⌘V, ⌘F, ⌘W), zsh and bash, and the frosted
  see-through window. See the README for the first launch (right-click → Open).
- **Find in the terminal:** `Ctrl+Shift+F` (⌘F on a Mac), or *Find...* in the pane menu, searches everything the
  terminal has shown. Enter and Shift+Enter step through the matches; options for match case, whole word and regular
  expressions.
- **Two-step sign-in (2FA, one-time codes).** Servers that ask questions at sign-in (keyboard-interactive login) now
  work: Siakap shows the server's question and sends your answer. A saved password answers the usual "Password:"
  question by itself. Answers are never saved.
- **Whole folders over SFTP.** Upload a folder (from the upload button's menu, or drag it onto the panel), download a
  folder, and delete a folder with everything in it, with progress per file. Uploading a folder that already exists
  offers to merge it. Right-click a file or folder for Open, Download, Rename and Delete.
- **Jump hosts.** In a session's Advanced settings, pick another saved SSH session to connect through (like
  `ProxyJump`; jump hosts can chain, up to four). Each host's key is checked separately.
- **Port forwarding.** Give a session local (`-L`), remote (`-R`) and SOCKS5 (`-D`) forwards, typed as fields or as
  OpenSSH-style shorthand such as `-L 8080:db:5432`. They start when you connect, report any port that's already in
  use, and stop when the tab closes. Ports listen only on this computer unless you choose otherwise.
- Backups now include each session's jump host and port forwards (Tabby's `jumpHost` and `forwardedPorts`).

### Fixed
- Replacing a file on the server after Siakap asked *Replace file on the server?* failed with "Choose the file with
  the file dialog first".

## [0.8.5] - 2026-11-28

**Reliability and security fixes from a full code review.**

### Fixed
- **The app could freeze** while pasting a lot of text into a program that wasn't reading its input (or into a slow
  serial line): everything stopped until the program caught up. Input is now sent in the background, in order.
- **Opening a terminal could hang** if the WSL service was stuck, because Siakap asked WSL for its distros (with no
  time limit) every time a terminal opened. It now asks once, with a time limit, and only again when needed.
- **Importing a backup could close the app** when a key file path contained a percent sign followed by certain
  non-English characters. Non-English characters in imported key paths are now also read correctly.
- New users got a 39-step tour; the full tour now covers the essentials, and later additions stay in *What's new*.
- The welcome splash said "Welcome back" the very first time Siakap opened.
- Small leaks when the tour or the screensaver closed.

### Security
- Master password attempts now run one at a time, so many attempts sent at once can't skip the growing delay
  between wrong guesses. *Change master password* now has the same delay.
- Unexpected errors are recorded in a small file in Siakap's data folder, so *Report a problem* can include a crash
  from an earlier run.

## [0.8.4] - 2026-11-28

### Fixed
- In Settings → Appearance → Icons, the sample icons on each pack's card spilled over into the next card.

## [0.8.3] - 2026-11-28

**Icon packs that each look different.**

### New
- **Four new icon packs**, drawn from scratch for every icon:
  - **Neon:** glowing tubes in bright colours.
  - **Isometric 3D:** little 3D objects, such as a server stack, a padlock, a monitor and a globe.
  - **Badges:** letter marks on shapes that group the icons (round for actions, hexagons for system things, squares
    for documents, pills for window and navigation buttons).
  - **Doodle:** hand-drawn cartoon stickers, some with faces.
- **Tiles** now has its own bold symbols made for the tiles.
- **Options instead of look-alike packs:** *Draw the pixels as dots* for Pixel, and *Hand-drawn lines* plus the
  thickness slider for Line.

### Changed
- The Dot matrix and Sketch packs from 0.8.2 became those options; your choice is kept.

## [0.8.2] - 2026-11-28

**Real icon packs.**

### New
- **Six new icon packs**, each drawn on its own, for every icon in the app:
  - **Solid:** filled shapes.
  - **Pixel:** 12×12 pixel art.
  - **Dot matrix:** the pixel art drawn as round dots.
  - **Tiles:** white symbols on coloured rounded tiles, like phone settings.
  - **Sketch:** hand-drawn pencil lines.
  - **Emoji.**
- **Line thickness slider** for the Line and Sketch packs, from hairline to bold.
- Each style picks a pack by default: Tiles for Glass, Solid for Material, Dot matrix for Dot matrix and Pixel for
  Retro.

### Changed
- The Bold, Thin, Sharp and Duotone packs from 0.8.1 are replaced by Line and the thickness slider. A Bold or Thin
  choice is kept as a thick or thin line.

## [0.8.1] - 2026-11-28

**Themes that colour the whole app, 23 new themes and icon packs.**

### New
- **The theme editor now edits the app too.** A new *App colours* group sets the window background, panels and
  bars, cards and fields, hover, lines, text, quiet text, text on the accent, and the success, warning and error
  colours. Each one is *auto* (worked out from the terminal colours) until you change it, and *Auto* puts it back.
  Click any part of the preview to jump to its colour.
- **23 more themes:** Catppuccin Mocha and Latte, Rosé Pine and Rosé Pine Dawn, Monokai, Ayu Dark and Light,
  Everforest, Kanagawa, Night Owl, Synthwave, Palenight, Iceberg, Horizon, Oxocarbon and Material Ocean, plus Siakap
  originals Laut Dalam, Teh Tarik, Pandan, Batik, Sunset, Paper and High Contrast. Many of them bring their own app
  colours, shown as a strip on the left of each theme card.
- **Icon packs** in Settings → Appearance → Icons: Outline, Bold, Thin, Sharp, Duotone and Emoji, or the style's
  default.
- Theme files keep their app colours when exported and imported.

## [0.8.0] - 2026-11-28

**Wallpapers, a truly see-through Glass, and loading animations for every style.**

### New
- **Wallpapers** in Settings → Appearance, separately for the app and for the terminal:
  - **App:** the style's default, a colour, your own picture (with darken and blur), or **see-through**: the window
    itself becomes transparent and shows your desktop, blurred (acrylic) or clear, on Windows 10 and 11.
  - **Terminal:** the style's default, the theme's solid background, a colour, your own picture (with blur), or
    see-through to the app wallpaper, with a transparency slider so text stays readable.
  - **Each style has its own defaults.** Glass shows your desktop through the window, and its terminals show it too.
    Material, Fluent, Dot matrix and Retro have their own terminal patterns. Standard and Minimal stay solid.
- **Loading animations that match the style**: a ring (Standard), iOS-like spokes (Glass), a Material arc, orbiting
  dots (Fluent), a blinking dot grid (Dot matrix), an ASCII spinner (Retro) and a thin bar (Minimal). They show while
  the vault opens, tabs connect, updates are checked, SFTP folders load and macros run.
- **Interface font.** Choose the font for menus, panels and Settings, or keep the style's own.
- **Dot matrix uses a dot-matrix font** (Doto, built into the app) for everything by default. It's also available for
  terminals in the font list.

### Improved
- **Glass is truly see-through**: by default your desktop shows through the panels, tabs and terminals, instead of a
  painted backdrop.

### Fixed
- The new tab, split and window buttons in the title bar looked like large coloured blobs in some styles; they're
  plain again in every style.
- Labels under the left-hand buttons (such as *Sessions* and *Settings*) no longer run out of space in Dot matrix,
  Retro and Material.
- Dot matrix showed a circle around a left-hand button on hover; the selected button now has a line under its label.

## [0.7.8] - 2026-11-27

### New
- **See-through terminals with Glass.** A *Terminal transparency* slider lets the backdrop show through the terminals,
  softened by the glass blur. The default is a light 30%; set it to 0% for solid terminals.

### Improved
- The Glass backdrop now fills the whole window, so the glass and the terminals pick up colour everywhere.

### Fixed
- The Siakap Terminal logo at the top of the left-hand bar was shown far too large.

## [0.7.7] - 2026-11-27

### New
- **Glass transparency and blur.** With the Glass style, two sliders in Settings → Appearance set how see-through
  the glass is (from solid to almost clear) and how soft the backdrop looks through it. The app changes as you drag.

## [0.7.6] - 2026-11-27

**A redesigned Glass style, and a calmer Material style.**

### Improved
- **Glass** is now modelled on iOS:
  - floating glass panels over a soft colour backdrop made from your theme's accent
  - Settings laid out like the iOS Settings app: large title, grouped rounded lists with fine separators and coloured
    icon tiles
  - capsule buttons, iOS-style green switches, and rounded sheets, menus and banners
- **Material** is cleaner and follows Material 3 more closely:
  - one calm surface colour, with outlined buttons; only the main action is filled
  - outlined text fields, and accent-coloured section headings without boxes or lines
  - a pill behind the selected icon only

## [0.7.5] - 2026-11-27

**Choose your style and your animations.**

### New
- **Styles** in Settings → Appearance, each shown as a small preview:
  - **Standard:** Siakap's own look.
  - **Glass:** frosted, see-through panels over a soft colour backdrop, rounded corners (Apple-like).
  - **Material:** soft tonal surfaces, pill buttons, a pill behind the selected icon, and ripples when you press.
  - **Fluent:** clean and layered like Windows 11, with accent markers and dialog footers.
  - **Dot matrix:** black, white and red, a dotted backdrop and dot-matrix headings (Nothing OS-like).
  - **Retro:** square corners, glowing text and CRT scan lines.
  - **Minimal:** no borders or boxes, just content.

  Your theme's colours still apply. All styles are part of the app; nothing is downloaded.
- **Animations:** Fluid (default), Bouncy, Slide, Subtle or Off. Dialogs, menus, messages, panels and new tabs animate
  in, and buttons and cards respond to the pointer. When Windows is set to reduce animations, Siakap keeps fades and
  drops movement.
- **The Siakap Terminal logo** now sits at the top of the left-hand bar, in your theme's colours. It may hide a fish.

## [0.7.4] - 2026-11-27

**A theme editor with a live preview, and a siakap to say hello.**

### New
- **Theme editor** (Settings → Appearance → *Edit colours...*, or right-click a theme → *Edit...*). A live preview
  window shows a small Siakap (tabs, side panel, terminal output, a dialog and messages) and changes the moment you
  pick a colour. Click any part of the preview to jump to its colour. Every colour has a hex box too.
  - **Save** uses the colours. On one of your own themes it updates that theme; on a built-in theme it keeps the
    original as it is.
  - **Save as...** keeps the colours as a new theme of your own, ready to reuse or to start other themes from.
  - *Start from another theme*, *Reset* and *Cancel*. Nothing in the app changes until you save.
- **The siakap button** at the top of the left-hand bar: click it and a school of pixel siakap swims across the screen.

## [0.7.3] - 2026-11-26

**A pink and gold theme, problem reports, and a sturdier update check.**

### New
- **Orchid** and **Orchid Light** themes: pink, purple, green and gold.
- **Report a problem** in Settings → About. It makes a plain-text report of the app and Windows versions, your
  settings, counts of sessions and macros, and the errors the app ran into since it started. Read it, then save it to
  a file or copy it and send it to the developer. Server names, user names and IP addresses are hidden by default.
  Nothing is sent by the app, and terminal output, passwords and keys are never included.
- If something unexpected goes wrong inside Siakap, a message points you to *Report a problem*.

### Fixed
- **Check for updates** could fail with *GitHub answered with an error (403)* on networks where many people share one
  address, because GitHub limits how often its update service can be asked. Siakap now falls back to reading the
  Releases page, so the check and *Download and install* still work.

## [0.7.2] - 2026-11-26

**Touchscreen support.** Use Siakap with your fingers on a touch laptop or tablet.

### New
- **Swipe to scroll** a terminal with one finger. The text follows your finger, and a quick flick keeps scrolling and
  slows down naturally.
- Swiping also works inside full-screen programs such as `less`, `vim` and `htop`.
- **Tap** a terminal to focus it, so the on-screen keyboard types into it.
- **Pinch** with two fingers to make a pane's text bigger or smaller.

### Improved
- In the Sessions and Macros lists, a swipe now scrolls the list. To drag a session or macro into a folder, press and
  hold it for about half a second first.

## [0.7.1] - 2026-11-26

**Update with one click.**

### New
- **Download and install** in Settings → About. After *Check for updates* finds a newer version, Siakap downloads it
  with a progress bar, checks it against the release's SHA-256 checksum, and after a short countdown closes, updates
  itself and opens again. It asks first if sessions are open, and *Not now* lets you install later.

### Security
- Downloads only come from this repository's release files, the file must match `SHA256SUMS.txt` before anything
  runs, and only that exact file is run. See [SECURITY.md](SECURITY.md) for what this does and doesn't protect against.

## [0.7.0] - 2026-11-26

**Themes that reskin everything, sounds, a screensaver and a welcome splash.**

### New
- **App skin:** a theme now colours the whole app (panels, tabs, menus, dialogs and the lock screen), not just the
  terminals. Light themes give a light app.
- **Themed app icon:** the window and taskbar icon is redrawn in the theme's colours.
- **Chime** when a tab finishes a command that took a while (a different sound if it failed), with a threshold so
  quick commands stay quiet.
- **Interface sounds** for clicks, Enter, opening and closing tabs and errors, with a volume control. All sounds are
  generated in the app; there are no sound files.
- **Screensaver:** pixel-art siakap swim across the screen after a few idle minutes. The key that wakes the app is never
  typed into a terminal.
- **Welcome splash** with the logo, a greeting and the version when Siakap starts.
- **Undo** (`Ctrl+Z`) and **Revert all** for settings.

### Fixed
- The guided tour now brings up the screen each step talks about (it used to point at things hidden behind Settings),
  and the highlighted part can be clicked. Some steps carry on by themselves when you try them, and the tour never
  takes keystrokes meant for a terminal.

## [0.6.3] - 2026-11-25

**A Siakap-branded installer that updates in place.**

### Improved
- The installer has Siakap artwork, its own welcome and finish pages and the app icon; the MSI matches.
- Installing a newer version no longer asks to uninstall the old one first. It installs over it and keeps your
  sessions, macros and settings.

### Fixed
- Avoids the uninstaller's *Delete the application data* box during updates, which could delete your vault if ticked.

## [0.6.2] - 2026-11-25

### New
- **Check for updates** in Settings → About. Only when you click it, Siakap asks GitHub for the newest release and shows
  its notes and a download link.

## [0.6.1] - 2026-11-25

**Many more settings.**

### New
- Interface size, rail labels, tab width and close-on-hover.
- Text weight, letter spacing, padding, inactive cursor, mouse-wheel speed and tab stops.
- Open new tabs next to the current one, program titles on tabs, a notice when a command finishes in another tab,
  start maximised, and confirm before closing the window.
- **Connections:** SSH keep-alive, connection timeout, automatic reconnect, and a default user and port for new
  sessions.
- Don't run a single pasted line by itself; trim spaces from copied lines.
- Show hidden SFTP files; timestamps in session logs; lock when minimised.
- The version is shown at the top of Settings and on the welcome screen.

## [0.6.0] - 2026-11-25

**Settings, rebuilt.**

### New
- Settings opens as its own tab, with sections, a search box and changes that save as you make them.
- A gallery of colour themes (Campbell, One Half Dark, Dracula, Nord, Gruvbox, Tokyo Night, Solarized and more), a
  full colour editor with all 16 terminal colours and the app accent, and your own saved themes.
- Import and export themes as JSON, including Windows Terminal colour schemes.
- Line spacing, cursor shape and blinking, better contrast for hard-to-read colours, the terminal bell and word
  boundaries.

## [0.5.4] - 2026-11-23

### New
- **Save output to file:** everything in a terminal, scrollback included, as plain text.
- **Session logs:** log a terminal to a file while it runs, or log every terminal automatically into a folder you choose.
  A red REC badge shows while recording.

### Changed
- The + button always opens a new tab.

## [0.5.3] - 2026-11-23

### Improved
- **Split** now adds an empty pane that asks what to show: move one of your open sessions into it, open a terminal, or
  pick a saved session. Opening a session from the Sessions panel fills the empty pane.

### Fixed
- The SFTP panel now refreshes when the SSH session it follows finishes connecting.

## [0.5.2] - 2026-11-23

### Fixed
- Terminals now start at the pane's real size. They used to start at 80×24, which squeezed and overlapped the output of
  full-screen tools (seen with WSL).

## [0.5.1] - 2026-11-23

### New
- **Right-click pastes** in a terminal; with text selected, right-click copies. Shift+right-click opens the menu.

### Fixed
- Copy and paste now work reliably on Windows: they go through the app instead of the web view, which could refuse
  clipboard access.

## [0.5.0] - 2026-11-23

### New
- **Folders** for sessions, with right-click menus for sessions, folders, tabs and terminals.
- Drag tabs to reorder them; drag sessions and macros onto folders.
- A close button on every pane, and the split buttons only split a tab once (up to four panes).
- A font picker that lists the fonts installed on your PC.

### Changed
- The automatic Local shells and Serial ports lists were removed from the Sessions panel; right-click + to open any
  terminal or saved session.

## [0.4.4] - 2026-11-23

### New
- On first launch you can choose **not to use a master password** on this PC. The vault is still encrypted and opens
  with your Windows account only.

## [0.4.3] - 2026-11-23

### New
- **Open without the master password** (Settings → Security). The vault key is kept for your Windows account only;
  Lock and auto-lock still ask for the password.

## [0.4.2] - 2026-11-23

### Improved
- Moving a security key confirms the result faster, with a progress message while it works.

## [0.4.1] - 2026-11-23

### Improved
- The security key button lists your keys so you can choose which one to attach to WSL or detach, and checks that the
  key really moved.

## [0.4.0] - 2026-11-23

### New
- **Import from MobaXterm:** sessions (`.mxtsessions`) and macros (`.mxtmacros`), including folders, serial ports,
  WSL and login macros.
- `@key` in macros to press keys such as Enter, Tab, arrows or Ctrl+C.
- The tabs now sit in the window's title bar, with your own minimise, maximise and close buttons.

### Fixed
- The security key button failed with a TypeError on Windows.

## [0.3.3] - 2026-11-23

### Security
- Second security review: the web view is treated as untrusted. File commands only accept paths you picked, host keys
  can only be trusted after a server presented them, everything is refused while locked, and the app can't navigate
  away or open windows.

## [0.3.2] - 2026-11-23

### Security
- Safer file transfers (uploads never overwrite a file until they're complete), stronger master password rules, and a
  pinned, audited build pipeline.

## [0.3.1] - 2026-11-23

### Improved
- Macros accept `@wait` and `@type` without the `#`, and the editor explains what each line will do.

## [0.3.0] - 2026-11-23

### New
- **Serial consoles** with COM port detection and a speed list, like MobaXterm.
- The macro features of Siakap 2.1.15: inputs, review before running, folders, search and import of Siakap backups.
- A guided tour for new installs, and a "What's new" tour after updates.

### Improved
- A friendlier interface for new users, with advanced options tucked away.

## [0.2.0] - 2026-11-23

### New
- Choose what opens at startup (for example your WSL distro), a 2×2 grid split, and a default shell.

## [0.1.0] - 2026-11-23

First release.

- SSH and local terminals (PowerShell, cmd, WSL) in tabs with split panes.
- An encrypted vault for sessions, macros, known hosts and saved passwords.
- Siakap-style macros, an SFTP panel and a security key button for WSL.

[0.11.4]: https://github.com/Shaqqiem/siakap-term/compare/v0.11.3...v0.11.4
[0.11.3]: https://github.com/Shaqqiem/siakap-term/compare/v0.11.2...v0.11.3
[0.11.2]: https://github.com/Shaqqiem/siakap-term/compare/v0.11.1...v0.11.2
[0.11.1]: https://github.com/Shaqqiem/siakap-term/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/Shaqqiem/siakap-term/compare/v0.10.1...v0.11.0
[0.10.1]: https://github.com/Shaqqiem/siakap-term/compare/v0.10.0...v0.10.1
[0.10.0]: https://github.com/Shaqqiem/siakap-term/compare/v0.9.9...v0.10.0
[0.9.9]: https://github.com/Shaqqiem/siakap-term/compare/v0.9.8...v0.9.9
[0.9.8]: https://github.com/Shaqqiem/siakap-term/compare/v0.9.7...v0.9.8
[0.9.7]: https://github.com/Shaqqiem/siakap-term/compare/v0.9.6...v0.9.7
[0.9.6]: https://github.com/Shaqqiem/siakap-term/compare/v0.9.5...v0.9.6
[0.9.5]: https://github.com/Shaqqiem/siakap-term/compare/v0.9.4...v0.9.5
[0.9.4]: https://github.com/Shaqqiem/siakap-term/compare/v0.9.3...v0.9.4
[0.9.3]: https://github.com/Shaqqiem/siakap-term/compare/v0.9.2...v0.9.3
[0.9.2]: https://github.com/Shaqqiem/siakap-term/compare/v0.9.1...v0.9.2
[0.9.1]: https://github.com/Shaqqiem/siakap-term/compare/v0.9.0...v0.9.1
[0.9.0]: https://github.com/Shaqqiem/siakap-term/compare/v0.8.5...v0.9.0
[0.8.5]: https://github.com/Shaqqiem/siakap-term/compare/v0.8.4...v0.8.5
[0.8.4]: https://github.com/Shaqqiem/siakap-term/compare/v0.8.3...v0.8.4
[0.8.3]: https://github.com/Shaqqiem/siakap-term/compare/v0.8.2...v0.8.3
[0.8.2]: https://github.com/Shaqqiem/siakap-term/compare/v0.8.1...v0.8.2
[0.8.1]: https://github.com/Shaqqiem/siakap-term/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/Shaqqiem/siakap-term/compare/v0.7.8...v0.8.0
[0.7.8]: https://github.com/Shaqqiem/siakap-term/compare/v0.7.7...v0.7.8
[0.7.7]: https://github.com/Shaqqiem/siakap-term/compare/v0.7.6...v0.7.7
[0.7.6]: https://github.com/Shaqqiem/siakap-term/compare/v0.7.5...v0.7.6
[0.7.5]: https://github.com/Shaqqiem/siakap-term/compare/v0.7.4...v0.7.5
[0.7.4]: https://github.com/Shaqqiem/siakap-term/compare/v0.7.3...v0.7.4
[0.7.3]: https://github.com/Shaqqiem/siakap-term/compare/v0.7.2...v0.7.3
[0.7.2]: https://github.com/Shaqqiem/siakap-term/compare/v0.7.1...v0.7.2
[0.7.1]: https://github.com/Shaqqiem/siakap-term/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/Shaqqiem/siakap-term/compare/v0.6.3...v0.7.0
[0.6.3]: https://github.com/Shaqqiem/siakap-term/compare/v0.6.2...v0.6.3
[0.6.2]: https://github.com/Shaqqiem/siakap-term/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/Shaqqiem/siakap-term/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/Shaqqiem/siakap-term/compare/v0.5.4...v0.6.0
[0.5.4]: https://github.com/Shaqqiem/siakap-term/compare/v0.5.3...v0.5.4
[0.5.3]: https://github.com/Shaqqiem/siakap-term/compare/v0.5.2...v0.5.3
[0.5.2]: https://github.com/Shaqqiem/siakap-term/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/Shaqqiem/siakap-term/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/Shaqqiem/siakap-term/compare/v0.4.4...v0.5.0
[0.4.4]: https://github.com/Shaqqiem/siakap-term/compare/v0.4.3...v0.4.4
[0.4.3]: https://github.com/Shaqqiem/siakap-term/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/Shaqqiem/siakap-term/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/Shaqqiem/siakap-term/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/Shaqqiem/siakap-term/compare/v0.3.3...v0.4.0
[0.3.3]: https://github.com/Shaqqiem/siakap-term/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/Shaqqiem/siakap-term/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/Shaqqiem/siakap-term/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/Shaqqiem/siakap-term/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Shaqqiem/siakap-term/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Shaqqiem/siakap-term/releases/tag/v0.1.0
