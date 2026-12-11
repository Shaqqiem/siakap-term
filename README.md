<div align="center">
<br>
<img src="assets/icon.svg" width="80" alt="">

<h1>Siakap Terminal</h1>

<p>A calm terminal and SSH client for Windows.<br>
Sessions, SFTP, serial consoles and macros, all in one quiet place.</p>

<p>
<a href="https://github.com/Shaqqiem/siakap-term/releases/latest"><b>Download</b></a>
&nbsp;&nbsp;·&nbsp;&nbsp;
<a href="docs/GUIDE.md">Guide</a>
&nbsp;&nbsp;·&nbsp;&nbsp;
<a href="CHANGELOG.md">What's new</a>
</p>
<br>

<img src="docs/screenshots/sessions.png" alt="Siakap Terminal with saved sessions and an SSH tab">

</div>

<br>

<table>
<tr>
<td width="33%" valign="top">
<h3>Split and connect</h3>
PowerShell, WSL and SSH side by side, up to four panes in a tab.
</td>
<td width="33%" valign="top">
<h3>Files beside you</h3>
SFTP follows your SSH pane and reuses its connection.
</td>
<td width="33%" valign="top">
<h3>Console cables</h3>
Serial ports for switches and routers, found automatically.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<h3>Macros</h3>
Command lists with inputs and waits, typed into one pane.
</td>
<td width="33%" valign="top">
<h3>Careful SSH</h3>
Agent, key or password sign-in, jump hosts and strict host keys.
</td>
<td width="33%" valign="top">
<h3>Yours to style</h3>
Around 40 themes, styles and wallpapers, with tabs on any side.
</td>
</tr>
</table>

<br>

<div align="center">
<img src="docs/screenshots/grid.png" width="49%" alt="Four terminals in one tab">
<img src="docs/screenshots/sftp.png" width="49%" alt="SFTP panel next to an SSH session">
</div>

<br>

## Private by default

Everything you save lives in one encrypted vault that locks when you step away. Siakap has no telemetry and no
background checks. It only connects where you tell it to.
[How it's protected](SECURITY.md)

## Get started

1. Download `Siakap.Terminal_<version>_x64-setup.exe` from the [latest release](https://github.com/Shaqqiem/siakap-term/releases/latest).
2. Run it. It installs for your user only, no admin rights needed.
3. Choose a master password, and you're in.

Updates arrive through **Settings → About**. Windows 10 or 11, x64.

**On Linux**, build the package yourself in a few commands: see [Installing on Linux](docs/GUIDE.md#installing).

<details>
<summary><b>Build from source</b></summary>
<br>

Needs Rust (stable), Node.js 22+ and the Visual Studio C++ build tools.

```bash
npm ci
npm run tauri dev
npm run tauri build
```

Tests run with `cargo test -p siakap-core` and `npm test`; tests that drive the whole app are in
[tests/e2e](tests/e2e/README.md). See the [guide](docs/GUIDE.md#building-from-source) for more.

</details>

<br>

<div align="center">
<sub>
<a href="docs/GUIDE.md">Guide</a> &nbsp;·&nbsp; <a href="CHANGELOG.md">Changelog</a> &nbsp;·&nbsp; <a href="SECURITY.md">Security</a>
<br><br>
Proprietary, for internal use. Bundled Doto font under the SIL Open Font License 1.1.
</sub>
</div>
