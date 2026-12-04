// Developer preview panel: buttons that show every screen, dialog, animation
// and message the app has, with made-up sample data. Nothing here connects,
// changes sessions or reads secrets; style buttons change settings like the
// Appearance page does.
import { api, messageOf, type AnimStyle, type ForwardStatus, type KeyDevice, type Settings, type UiStyle, type WslCheck } from "./api";
import { diagEvents } from "./diag";
import { showCredits } from "./eggs";
import { icon } from "./icons";
import { loader, type LoaderStyle } from "./loader";
import { swimBy } from "./screensaver";
import { play, type SoundName } from "./sound";
import { showSplash } from "./splash";
import { isMac, isWindows } from "./platform";
import { confirmDelete } from "./sftp";
import { signInDialog } from "./tabs";
import { alertDialog, confirmDialog, h, promptDialog, toast } from "./ui";
import { resolveApp, resolveTerm } from "./wallpaper";
import { STARTUP_IDS, UPDATE_ANIMATIONS, animById } from "./anim/index";
import { previewAnimation } from "./anim/overlay";
import { isLoaded, pluginApi, type Plugin } from "./plugins";

export interface AdminContext {
  version: string;
  accent: () => string;
  settings: () => Promise<Settings>;
  saveSettings: (patch: Partial<Settings>) => Promise<void>;
  openSettings: (section?: string) => void;
  tour: (kind: "full" | "whatsNew") => void;
  screensaver: () => void;
  morphLogo: () => void;
  report: () => void;
  trust: (host: string, port: number, keyType: string, fp: string) => Promise<boolean>;
  keyChanged: (message: string, known: string, fp: string, keyType: string) => Promise<void>;
  lock: () => void;
  leave: () => void;
  // ---- 0.9 previews
  find: () => void;
  touchBox: (server: string) => void;
  forwards: (list: ForwardStatus[]) => void;
  askReplace: (name: string, dir: string, folder: boolean) => Promise<unknown>;
  keyNotice: (title: string, text: string, kind: "ok" | "info") => void;
  touchToast: (message: string) => void;
  wakeToast: (title: string, check: WslCheck) => void;
  chooseKey: (devices: KeyDevice[], wsl: WslCheck | null) => Promise<void>;
  fishing: () => void;
  /** Load newly enabled plugins now. */
  loadPlugins: () => Promise<void>;
}

const PLUGIN_TEMPLATE = `// Runs in the app with full access. window.siakap has the helpers:
//   siakap.addButton({ label, icon, title, before: "btn-security-key", onClick })
//   siakap.on("ready" | "unlock" | "connect" | "drop" | "ok" | "fail" | "touch" | "*", fn)
//   siakap.api.*  siakap.invoke(cmd, args)  siakap.tabs  siakap.sidebar  siakap.toast(text)
siakap.addButton({ label: "Hello", icon: "play", before: "btn-security-key", onClick: () => siakap.toast("Hello from a plugin") });
`;

/** The plugin manager: turn plugins on (admin password), add, edit, switch off, delete. */
function pluginsSection(ctx: AdminContext): HTMLElement {
  const box = h("section", { class: "set-section admin-group admin-plugins" });
  const draw = async () => {
    const { on, plugins } = await pluginApi.list();
    const head = h("h2", {}, "Plugins");
    if (!on) {
      const turnOn = h("button", { class: "primary", type: "button" }, "Turn plugins on...");
      turnOn.addEventListener("click", async () => {
        const pw = await promptDialog("Turn plugins on", "Admin password", { password: true, okLabel: "Turn on", hint: "Plugins run with full access to Siakap, your sessions and the vault while it is unlocked. Only add code you or your team wrote." });
        if (pw === null) return;
        try {
          await pluginApi.setOn(true, pw);
          await draw();
        } catch (e) {
          toast(messageOf(e), "error");
        }
      });
      box.replaceChildren(head, h("p", { class: "muted small set-block" }, "Off. In-house scripts that add buttons and behaviour, like userscripts."), h("div", { class: "admin-buttons" }, turnOn));
      return;
    }
    const edit = async (p: Plugin | null) => {
      const r = await pluginEditor(p);
      if (!r) return;
      try {
        await pluginApi.save(r);
        await ctx.loadPlugins();
        if (p && isLoaded(p.id)) toast("Saved. Restart Siakap to run the changed code.", "info", 6000);
        await draw();
      } catch (e) {
        toast(messageOf(e), "error");
      }
    };
    const rows = plugins.map((p) => {
      const sw = h("input", { type: "checkbox", checked: p.enabled, "aria-label": `Run ${p.name}` }) as HTMLInputElement;
      sw.addEventListener("change", async () => {
        await pluginApi.save({ ...p, enabled: sw.checked }).catch((e) => toast(messageOf(e), "error"));
        if (sw.checked) await ctx.loadPlugins();
        else if (isLoaded(p.id)) toast(`"${p.name}" stops after Siakap restarts.`, "info");
        await draw();
      });
      const del = h("button", { type: "button", class: "danger" }, "Delete");
      del.addEventListener("click", async () => {
        if (!(await confirmDialog("Delete plugin?", `"${p.name}" will be removed.`, "Delete", { danger: true }))) return;
        await pluginApi.remove(p.id).catch((e) => toast(messageOf(e), "error"));
        await draw();
      });
      const ed = h("button", { type: "button" }, "Edit");
      ed.addEventListener("click", () => void edit(p));
      return h("div", { class: "plugin-row" }, h("label", { class: "check" }, sw, " ", p.name), h("span", { class: "small muted" }, isLoaded(p.id) ? "running" : p.enabled ? "on" : "off"), ed, del);
    });
    const add = h("button", { type: "button", class: "primary" }, "Add plugin...");
    add.addEventListener("click", () => void edit(null));
    const off = h("button", { type: "button" }, "Turn plugins off");
    off.addEventListener("click", async () => {
      await pluginApi.setOn(false).catch((e) => toast(messageOf(e), "error"));
      toast("Plugins are off. Ones already running stop after Siakap restarts.", "info", 6000);
      await draw();
    });
    box.replaceChildren(
      head,
      h("p", { class: "muted small set-block" }, "On. Plugins run when the vault is unlocked. Hold Shift while unlocking to start without them."),
      ...rows,
      h("div", { class: "admin-buttons" }, add, off),
    );
  };
  void draw().catch((e) => box.replaceChildren(h("h2", {}, "Plugins"), h("p", { class: "error" }, messageOf(e))));
  return box;
}

async function pluginEditor(p: Plugin | null): Promise<Plugin | null> {
  const { modal } = await import("./ui");
  return modal<Plugin | null>(
    p ? `Edit ${p.name}` : "Add plugin",
    (close) => {
      const name = h("input", { value: p?.name ?? "", maxlength: 64, spellcheck: "false", placeholder: "Name" }) as HTMLInputElement;
      const code = h("textarea", { rows: 18, spellcheck: "false", class: "plugin-code" }) as HTMLTextAreaElement;
      code.value = p?.code ?? PLUGIN_TEMPLATE;
      const enabled = h("input", { type: "checkbox", checked: p?.enabled ?? true }) as HTMLInputElement;
      const err = h("div", { class: "error" });
      const save = () => {
        if (!name.value.trim()) return void (err.textContent = "Give it a name.");
        close({ id: p?.id ?? "", name: name.value.trim(), code: code.value, enabled: enabled.checked });
      };
      return {
        body: h("div", { class: "plugin-editor" }, h("label", { class: "field" }, h("span", {}, "Name"), name), h("label", { class: "field" }, h("span", {}, "Code (JavaScript)"), code), h("label", { class: "check" }, enabled, " Run it"), err),
        actions: [h("button", { onclick: () => close(null) }, "Cancel"), h("button", { class: "primary", onclick: save }, "Save")],
        focus: name,
      };
    },
    { wide: true, dismissValue: null },
  );
}

const STYLES: [UiStyle, string][] = [
  ["standard", "Standard"],
  ["glass", "Glass"],
  ["material", "Material"],
  ["fluent", "Fluent"],
  ["dot", "Dot matrix"],
  ["retro", "Retro"],
  ["minimal", "Minimal"],
];
const ANIMS: AnimStyle[] = ["fluid", "bouncy", "slide", "subtle", "off"];
const SOUNDS: SoundName[] = ["click", "enter", "open", "close", "chime", "fail", "error", "toggle", "splash"];
const DAYS: [string, Date][] = [
  ["Normal day", new Date(2026, 5, 10)],
  ["Merdeka (31 Aug)", new Date(2026, 7, 31)],
  ["Hari Malaysia (16 Sep)", new Date(2026, 8, 16)],
  ["New Year", new Date(2027, 0, 1)],
  ["App birthday (23 Nov)", new Date(2026, 10, 23)],
  ["April Fools", new Date(2027, 3, 1)],
  ["Friday the 13th", new Date(2026, 10, 13)],
];
const FP = "SHA256:q6Hn3cU1v0xJ2lB9fKpR8tYwE4aZ7mDsQe5LgVhN0uI";

// Sample security keys and WSL answers (made up; nothing is read from the PC).
const KEY_ATTACHED: KeyDevice = {
  busId: "1-7",
  description: "USB Input Device, Microsoft Usbccid Smartcard Reader (WUDF)",
  instanceId: "USB\\VID_0000&PID_0000\\SAMPLE",
  persistedGuid: "00000000-0000-4000-8000-000000000001",
  shared: true,
  attached: true,
  state: "Attached",
  recommended: true,
};
const KEY_OTHER: KeyDevice = { ...KEY_ATTACHED, busId: "2-1", description: "FIDO only", instanceId: "USB\\VID_0000&PID_0001\\SAMPLE", persistedGuid: null, shared: false, attached: false, state: "Not shared", recommended: false };
const WSL_VIEW = { running: true, distro: "OracleLinux_9_1", yubicoDevices: 0 };
const CHECK_STALE: WslCheck = {
  attached: 1,
  wsl: WSL_VIEW,
  problem: "stale",
  message: "usbipd says the security key is attached to WSL, but WSL (OracleLinux_9_1) can't see it. This often happens after the laptop sleeps or WSL restarts. Re-attach rebuilds the connection.",
};
const CHECK_OFF: WslCheck = {
  attached: 1,
  wsl: { running: false, distro: null, yubicoDevices: 0 },
  problem: "notRunning",
  message: "usbipd says the security key is attached to WSL, but WSL isn't running, so nothing can use it. Open your WSL terminal and choose Re-attach, or Detach to give the key back to Windows.",
};
const CHECK_OK: WslCheck = { attached: 1, wsl: { ...WSL_VIEW, yubicoDevices: 1 }, problem: null, message: "WSL (OracleLinux_9_1) can see the key." };
// The same texts the backend sends.
const TOUCH_FIDO = "Something in WSL is waiting for you to touch your security key. Touch it to continue.";
const TOUCH_CARD = "A smart-card operation in WSL is waiting. If your security key is blinking, touch it. (A slow operation can also cause this.)";

/** Show the Mac window layout (Siakap's own buttons hidden, room for the system's), with stand-in dots. */
function macLayout(on: boolean) {
  const root = document.documentElement;
  if (on) {
    root.dataset.adminRealOs ??= root.dataset.os ?? "";
    root.dataset.os = "mac";
    if (!document.querySelector(".admin-traffic")) {
      for (const [i, c] of ["#ff5f57", "#febc2e", "#28c840"].entries()) {
        const d = h("div", { class: "admin-traffic" });
        d.style.cssText = `position:fixed;z-index:9999;width:12px;height:12px;border-radius:50%;top:12px;left:${14 + i * 20}px;background:${c};pointer-events:none`;
        document.body.append(d);
      }
    }
  } else {
    root.dataset.os = root.dataset.adminRealOs || (isMac ? "mac" : isWindows ? "windows" : "linux");
    delete root.dataset.adminRealOs;
    document.querySelectorAll(".admin-traffic").forEach((d) => d.remove());
  }
}

export function buildAdmin(ctx: AdminContext): HTMLElement {
  const btn = (label: string, run: () => unknown, cls = "") =>
    h(
      "button",
      {
        type: "button",
        class: cls,
        onclick: async () => {
          try {
            await run();
          } catch (e) {
            toast(messageOf(e), "error");
          }
        },
      },
      label,
    );
  const group = (title: string, note: string, ...items: Node[]) =>
    h("section", { class: "set-section admin-group" }, h("h2", {}, title), note ? h("p", { class: "muted small set-block" }, note) : null, h("div", { class: "admin-buttons" }, ...items));

  const info = h("pre", { class: "admin-info" }, "Loading...");
  const refreshInfo = async () => {
    const s = await ctx.settings();
    info.textContent = [
      `Version        ${ctx.version}`,
      `Platform       ${navigator.platform} · ${navigator.userAgent.match(/(Windows NT [\d.]+|Linux|Mac OS X [\d_]+)/)?.[0] ?? "?"}`,
      `Style          ${s.uiStyle} · animations ${s.animations}`,
      `Wallpaper      app ${s.wallpaper} → ${resolveApp(s)} · terminal ${s.termWallpaper} → ${resolveTerm(s)}`,
      `Theme          ${s.themeName}`,
      `Key notices    ${s.keyNotices ? "on" : "off"} · touch alerts in WSL ${s.touchWsl ? "on" : "off"} · system notifications ${s.systemNotifications ? "on" : "off"}`,
      `Layout         ${document.documentElement.dataset.os ?? "?"}${document.documentElement.dataset.adminRealOs !== undefined ? " (preview)" : ""}`,
      `Window         ${innerWidth}×${innerHeight} @ ${devicePixelRatio}x`,
      `Events logged  ${diagEvents().length}`,
    ].join("\n");
  };
  void refreshInfo();

  const loaders = h(
    "div",
    { class: "admin-loaders" },
    ...STYLES.map(([id, name]) => h("div", { class: "admin-loader" }, loader(28, id as LoaderStyle), loader(16, id as LoaderStyle), h("span", { class: "small muted" }, name))),
  );

  const events = h("pre", { class: "admin-info admin-events" });
  const showEvents = () => {
    const evs = diagEvents();
    events.textContent = evs.length ? evs.slice(-40).map((e) => `${new Date(e.t).toLocaleTimeString()} ${e.kind.toUpperCase().padEnd(5)} ${e.text}`).join("\n") : "(no events yet)";
  };
  showEvents();

  const page = h(
    "div",
    { class: "settings-body admin-page" },
    h(
      "div",
      { class: "admin-head" },
      h("h1", {}, icon("shield", 22), " Preview panel"),
      h("p", { class: "muted" }, "Every screen, dialog, animation and message, with sample data. Nothing here connects anywhere or touches your sessions."),
      h("div", { class: "inline" }, btn("Refresh info", refreshInfo), btn("Leave preview mode", ctx.leave, "danger")),
    ),
    h("section", { class: "set-section admin-group" }, h("h2", {}, "This app"), info),
    group(
      "Styles",
      "Switches the style for real (same as Settings → Appearance).",
      ...STYLES.map(([id, name]) => btn(name, () => ctx.saveSettings({ uiStyle: id }).then(refreshInfo))),
    ),
    group("Animations", "", ...ANIMS.map((a) => btn(a[0].toUpperCase() + a.slice(1), () => ctx.saveSettings({ animations: a }).then(() => toast(`Animations: ${a}`, "ok", 2000))))),
    h("section", { class: "set-section admin-group" }, h("h2", {}, "Loading animations"), h("p", { class: "muted small set-block" }, "Each style's loader, large and small."), loaders),
    group(
      "Start-up",
      "The welcome splash, including the special days.",
      ...DAYS.map(([label, date]) => btn(label, () => showSplash({ force: true, date, kind: "logo" }))),
      btn("Random (as at start)", () => showSplash({ force: true })),
      ...STARTUP_IDS.map((id) => btn(`Animation: ${animById(id)?.name ?? id}`, () => showSplash({ force: true, kind: id }))),
      btn("Screensaver now", ctx.screensaver),
      btn("Lock screen", ctx.lock),
    ),
    group("Guided tour", "", btn("Full tour", () => ctx.tour("full")), btn("What's new", () => ctx.tour("whatsNew"))),
    group(
      "Fish",
      "",
      btn("School swims by", () => swimBy(ctx.accent())),
      btn("Golden siakap", () => swimBy(ctx.accent(), { giant: true })),
      btn("Logo turns into the fish", ctx.morphLogo),
      btn("Credits and fish tank", () => showCredits(ctx.version)),
    ),
    group(
      "Messages",
      "",
      btn("Info", () => toast("Connected to web-01.", "info")),
      btn("Success", () => toast("Saved.", "ok")),
      btn("Error", () => toast("Connection refused by db.example.com:22.", "error")),
      btn("Unexpected error notice", () => {
        window.setTimeout(() => {
          throw new Error("Preview: something unexpected happened");
        });
      }),
      btn("Alert", () => alertDialog("Security key", "No security key is connected.\n\nPlug it in, wait a moment and try again.")),
      btn("Confirm", () => confirmDialog("Close 3 sessions?", "The tab has three panes. Closing it ends their sessions.", "Close tab")),
      btn("Danger confirm", () => confirmDialog("Delete folder?", "Delete the folder Production and its 4 sessions?", "Delete", { danger: true })),
      btn("Text prompt", () => promptDialog("Macro input", "Value for {{hostname}}", { hint: "Letters, numbers and . _ - only.", validate: (v) => (/^[\w.-]+$/.test(v) ? null : "Only letters, numbers and . _ -") })),
      btn("Password prompt", () => promptDialog("Password", "Password for deploy@web01.example.com", { password: true })),
    ),
    group(
      "Security dialogs",
      "Shown with sample data; nothing is trusted or saved.",
      btn("New server fingerprint", () => ctx.trust("web01.example.com", 22, "ssh-ed25519", FP)),
      btn("Changed key warning", () => ctx.keyChanged("The host key for db1.example.com:22 does not match the one you trusted.", "SHA256:Zk2p0b7QeXq1rR9mWc4vT8yLs3aH6dJ5uNfG2iKoP1E", FP, "ssh-ed25519")),
      btn("Multi-line paste", () =>
        confirmDialog(
          "Paste multiple lines?",
          h("div", {}, h("p", {}, "The clipboard contains 3 lines. Each line break may run a command."), h("pre", { class: "paste-preview" }, "cd /srv/app\ngit pull\nsudo systemctl restart app")),
          "Paste",
          { danger: true },
        ),
      ),
    ),
    group(
      "Screens",
      "",
      btn("Settings", () => ctx.openSettings()),
      btn("Appearance", () => ctx.openSettings("appearance")),
      btn("About and updates", () => ctx.openSettings("about")),
      btn("Report a problem", ctx.report),
    ),
    group(
      "Terminal",
      "Find and the touch box switch to your terminal to show there (the Preview tab stays open). Sample servers; nothing connects.",
      btn("Find bar", ctx.find),
      btn("Sign-in question (2FA)", () =>
        signInDialog({ server: "deploy@web01.example.com", name: "Two-step sign-in", instructions: "Enter the 6-digit code from your authenticator app.", prompts: [{ prompt: "Verification code:", echo: false }] }, ""),
      ),
      btn("Sign-in, two questions", () =>
        signInDialog({ server: "admin@bastion.example.com", name: "", instructions: "", prompts: [{ prompt: "Password:", echo: false }, { prompt: "Token serial (shown):", echo: true }] }, ""),
      ),
      btn("Touch your security key (box)", () => ctx.touchBox("deploy@web01.example.com")),
    ),
    group(
      "Port forwarding and jump hosts",
      "The notices shown after connecting.",
      btn("Forwards started", () =>
        ctx.forwards([
          { text: "-L 127.0.0.1:8080 → db.internal:5432", ok: true, error: null, public: false },
          { text: "-D SOCKS 127.0.0.1:1080", ok: true, error: null, public: false },
          { text: "-R server 0.0.0.0:9000 → 127.0.0.1:3000", ok: true, error: null, public: true },
        ]),
      ),
      btn("Port already in use", () => ctx.forwards([{ text: "-L 127.0.0.1:8080 → db.internal:5432", ok: false, error: "Port 8080 on 127.0.0.1 is already in use.", public: false }])),
      btn("Jump host sign-in failed", () => toast("Jump host bastion.example.com:22: Authentication failed: the password was rejected.", "error")),
      btn("Jump host loop", () => alertDialog("Save session", "A session can't be its own jump host (directly or through others).")),
    ),
    group(
      "SFTP folders",
      "Sample names; nothing on any server is touched.",
      btn("Folder already on the server", () => ctx.askReplace("project", "/home/deploy", true)),
      btn("Replace file?", () => ctx.askReplace("notes.txt", "/home/deploy", false)),
      btn("Delete folder", () => confirmDelete("/home/deploy/old-builds", true)),
      btn("Folder uploaded, some skipped", () => toast("Uploaded project: 42 files. Skipped 2 (links, special files or names this side can't store): build/latest, run/socket", "info", 8000)),
      btn("Folder downloaded", () => toast("Downloaded project: 42 files, 3.1 MiB.", "ok", 3000)),
    ),
    group(
      "Security key",
      "Sample keys and WSL answers; nothing reads the key, usbipd or WSL. Key window buttons do nothing here.",
      btn("Connected", () => ctx.keyNotice("Security key - connected", "A security key was plugged in.", "ok")),
      btn("Removed", () => ctx.keyNotice("Security key - removed", "A security key was unplugged.", "info")),
      btn("Attached to WSL", () => ctx.keyNotice("Security key - attached", "BUSID 1-7. Ready for WSL USB access.", "ok")),
      btn("Back on Windows", () => ctx.keyNotice("Security key - detached", "BUSID 1-3. Available to Windows again.", "ok")),
      btn("Re-attached", () => ctx.keyNotice("Security key - re-attached", "BUSID 1-7. WSL can see the key again.", "ok")),
      btn("Touch alert (WSL, FIDO)", () => ctx.touchToast(TOUCH_FIDO)),
      btn("Touch alert (WSL, smart card)", () => ctx.touchToast(TOUCH_CARD)),
      btn("Touch alerts unavailable", () =>
        ctx.keyNotice("Touch alerts for WSL are off", "This WSL kernel has no USB monitor (usbmon), so Siakap can't see when a key attached to WSL wants a touch.", "info"),
      ),
      btn("After waking: WSL can't see it", () => ctx.wakeToast("Security key: WSL can't see it", CHECK_STALE)),
      btn("After waking: WSL not running", () => ctx.wakeToast("Security key attached, but WSL isn't running", CHECK_OFF)),
      btn("Key window: WSL can't see it", () => ctx.chooseKey([KEY_ATTACHED, KEY_OTHER], CHECK_STALE)),
      btn("Key window: WSL not running", () => ctx.chooseKey([KEY_ATTACHED, KEY_OTHER], CHECK_OFF)),
      btn("Key window: all fine", () => ctx.chooseKey([KEY_ATTACHED], CHECK_OK)),
      btn("Key window: not attached", () => ctx.chooseKey([{ ...KEY_ATTACHED, busId: "1-3", attached: false, state: "Shared" }, KEY_OTHER], null)),
      btn("Real test notification", () => api.notifyTest().then(() => toast("Test notification sent.", "ok", 2500))),
    ),
    group(
      "Mac layout",
      "Shows the Mac window layout here: Siakap's own window buttons hidden and room for the Mac's (coloured dots stand in for them).",
      btn("Mac layout on", () => (macLayout(true), refreshInfo())),
      btn("Back to normal", () => (macLayout(false), refreshInfo())),
    ),
    (() => {
      const sim = h("input", { type: "checkbox" }) as HTMLInputElement;
      const ver = h("input", { value: "0.10.0", spellcheck: "false", size: 8, title: "Version shown in the animation" }) as HTMLInputElement;
      return group(
        `Update animations (${UPDATE_ANIMATIONS.length})`,
        "Each one as it plays in the update window. Users always get a random one; the first list picks which one plays on this PC's own updates. With \"pretend install\", the installing part follows made-up progress (with a pause) like a real install, and the catch starts when it reaches 100%. Arrow keys step through them.",
        (() => {
          // Which one plays on this PC's own updates (users always get a random one).
          const sel = h("select", { title: "Animation for this PC's updates" }, h("option", { value: "random" }, "My updates: random"), ...UPDATE_ANIMATIONS.map((a) => h("option", { value: a.id }, `My updates: ${a.name}`))) as HTMLSelectElement;
          void ctx.settings().then((s) => (sel.value = s.updateAnimation || "random"));
          sel.addEventListener("change", () => void ctx.saveSettings({ updateAnimation: sel.value }).then(() => toast(sel.value === "random" ? "This PC's updates: random animation." : `This PC's updates: ${sel.selectedOptions[0].text.slice(12)}.`, "ok", 2500)));
          return sel;
        })(),
        h("label", { class: "check small" }, sim, " Pretend install"),
        h("label", { class: "small" }, "Version ", ver),
        ...UPDATE_ANIMATIONS.map((a) => btn(a.name, () => previewAnimation(a.id, { version: ver.value.trim() || ctx.version, simulateInstall: sim.checked }))),
      );
    })(),
    pluginsSection(ctx),
    group("Games", "", btn("Fishing (Beta)", ctx.fishing)),
    group("Sounds", "", ...SOUNDS.map((n) => btn(n, () => play(n)))),
    h("section", { class: "set-section admin-group" }, h("h2", {}, "Recent events"), h("div", { class: "admin-buttons" }, btn("Refresh", showEvents)), events),
  );
  return h("div", { class: "admin-wrap" }, page);
}

/** Ask for the password; true when it was right. */
export async function askAdminPassword(): Promise<boolean> {
  const pw = await promptDialog("Preview panel", "Password", { password: true, okLabel: "Open" });
  if (pw === null) return false;
  if (await api.adminCheck(pw).catch(() => false)) return true;
  toast("That's not it.", "error", 2500);
  return false;
}
