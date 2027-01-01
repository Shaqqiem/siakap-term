import { decorativeMotionAllowed } from "./motion";
import { sessionMatches } from "./sessionorg";
import { parseQuickConnect, quickSession } from "./quickconnect";
import "./styles.css";
import { buildFishing } from "./fishing";
import { buildHunter } from "./hunter";
import { buildSwarm } from "./swarm";
import { buildKopitiam } from "./kopitiam";
import { isMac, isWindows, keyButtonVisible, keyState } from "./platform";
import { openPalette, type PaletteAction } from "./palette";
import { actionFor, setCustomKeys } from "./keys";
import "./looks.css";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { api, errorOf, messageOf, type KeyAvailability, type KeyDevice, type KeyOutcome, type RedactedSession, type KeyPresence, type Settings, type WslCheck } from "./api";
import { hydrateIcons, iconPackFor, iconVariant } from "./icons";
import { installDiag } from "./diag";
import { installEggs } from "./eggs";
import { loader } from "./loader";
import { askAdminPassword, buildAdmin } from "./admin";
import { openReport } from "./report";
import { applyWallpaper } from "./wallpaper";
import { accentOf, applyIcon, applySkin, drawIcon, setGlass } from "./skin";
import { configure as configureSound, play } from "./sound";
import { Screensaver, fishIcon, swimBy } from "./screensaver";
import { Companion, kapi } from "./companion";
import { preloadLook, showSplash } from "./splash";
import { MacroRunner } from "./runner";
import { SettingsPanel } from "./settings";
import { SftpPanel } from "./sftp";
import { Sidebar } from "./sidebar";
import { TabManager, chooseShell, type Pane, type Slot, type Where } from "./tabs";
import { $, alertDialog, closeAllModals, closeMenu, confirmDialog, h, isModalOpen, modal, promptDialog, showMenu, toast } from "./ui";
import { icon } from "./icons";
import { workspaceColour, workspaceTabs, type Workspace } from "./workspace";
import { closeTaskView, openTaskView } from "./taskview";
import { devAddDialog, renderRailButtons } from "./devmode";
import { loadPlugins, skipPluginsOnce } from "./plugins";
import { APP_VERSION, FIRST_SEEN, compareVersions, markSeen, pendingTour, readSeen, runTour, stepsSince, tourRunning, type TourStep } from "./tour";

// Lets CSS adapt to the platform (e.g. macOS keeps its own window buttons).
document.documentElement.dataset.os = isMac ? "mac" : isWindows ? "windows" : "linux";
// The Key button (move a key to WSL) only shows where it can work: Windows
// with usbipd-win and WSL installed (Settings > Security can force it).
// Hidden until checked.
$("btn-security-key").classList.add("hidden");
let keyAvail: KeyAvailability | null = null;
let keyPresence: KeyPresence | null = null;
function updateKeyButton() {
  const btn = $("btn-security-key");
  btn.classList.toggle("hidden", !keyButtonVisible(isWindows, tabs.settings?.keyButton, keyAvail));
  // Its glow: green = attached to WSL, amber = plugged in but on Windows, grey = no key / can't be used here.
  const k = keyState(isWindows && !!keyAvail?.usbipd && !!keyAvail?.wsl, keyPresence);
  btn.dataset.keyState = k.state;
  btn.title = k.title;
}
async function refreshKeyAvailability() {
  if (isWindows) {
    keyAvail = await api.securityKeyAvailable().catch(() => null);
    keyPresence = (await api.securityKeyPresence().catch(() => null)) ?? keyPresence;
  }
  settingsPanel.keyAvailability = keyAvail;
  updateKeyButton();
}
void listen<KeyPresence | null>("security-key-presence", (e) => {
  keyPresence = e.payload;
  updateKeyButton();
});

// Note unexpected errors for "Report a problem" (kept in memory only).
let lastCrashNotice = 0;
let siakapAccent = "#5aa9e6";
installDiag(() => {
  if (Date.now() - lastCrashNotice < 60_000) return;
  lastCrashNotice = Date.now();
  toast("Something went wrong inside Siakap. To tell the developer, use Settings → About → Report a problem.", "error", 8000);
});

type PanelName = "sessions" | "macros" | "sftp" | "settings" | `plugin-${number}`;

hydrateIcons();

// Siakap never opens other pages or windows (the backend also blocks navigation).
window.open = () => null;

// ------------------------------------------------------------------ title bar
// The native title bar is hidden: the tab bar is the title bar, with these controls.
const appWindow = getCurrentWindow();
async function syncMaxButton() {
  const max = await appWindow.isMaximized().catch(() => false);
  const b = $("win-max");
  b.title = max ? "Restore" : "Maximize";
  b.setAttribute("aria-label", b.title);
  b.replaceChildren(icon(max ? "win-restore" : "win-max", 14));
  document.documentElement.classList.toggle("maximized", max);
}
$("win-min").addEventListener("click", () => void appWindow.minimize());
$("win-max").addEventListener("click", () => void appWindow.toggleMaximize());
// Windows 11's snap layouts menu when the pointer rests on maximise, as on other apps' buttons.
if (isWindows) {
  let snapTimer = 0;
  $("win-max").addEventListener("pointerenter", () => {
    snapTimer = window.setTimeout(() => void api.windowSnapLayouts().catch(() => {}), 600);
  });
  for (const ev of ["pointerleave", "pointerdown"]) $("win-max").addEventListener(ev, () => clearTimeout(snapTimer));
}
$("win-close").addEventListener("click", async () => {
  const live = tabs.allPanes().filter((p) => p.status === "connected").length;
  if (live && !$("app").classList.contains("hidden") && tabs.settings?.confirmQuit !== false) {
    const ok = await confirmDialog("Close Siakap Terminal?", `${live} session${live === 1 ? " is" : "s are"} still open and will be disconnected.`, "Close", { danger: true });
    if (!ok) return;
  }
  await tabs.closeAll();
  void appWindow.close();
});
void appWindow.onResized(() => void syncMaxButton());
void syncMaxButton();

const tabs = new TabManager();
const runner = new MacroRunner(tabs);
const sidebar = new Sidebar(tabs, runner);
tabs.onSaveAsSession = (p, linked) => void sidebar.saveAsSession(p, linked);
let currentPanel: PanelName = "sessions";
let collapsed = false;
const screensaver = new Screensaver();
const companion = new Companion();
$("btn-lock").before(companion.el);
tabs.broadcastAvailable = () => !runner.busy && !screensaver.running && !isModalOpen() && $("lock").classList.contains("hidden") && !$("app").classList.contains("hidden") && document.visibilityState === "visible";
const sftp = new SftpPanel(tabs, () => !collapsed && currentPanel === "sftp" && !$("app").classList.contains("hidden"));
const settingsPanel = new SettingsPanel((s) => applySettings(s), (kind) => void startTour(kind, kind === "whatsNew" ? previousMinor() : undefined));
settingsPanel.onPasswordModeChanged = () => void refreshVaultStatus().catch(() => {});
settingsPanel.onPreviewScreensaver = () => { tabs.disarmBroadcast(); screensaver.start(); };
settingsPanel.onPlayFishing = () => openFishing();
settingsPanel.onPlayHunter = () => tabs.openPage("hunter", "Siakap Hunter (Beta)", "play", buildHunter);
settingsPanel.onPlaySwarm = () => tabs.openPage("swarm", "Cyber Swarm (Beta)", "play", buildSwarm);
settingsPanel.onPlayKopitiam = () => tabs.openPage("kopitiam", "Kopitiam Chaos (Beta)", "play", buildKopitiam);
settingsPanel.onPluginsChanged = () => void startPlugins();
settingsPanel.macroCounts = () => ({ total: sidebar.macros.length, asking: sidebar.macros.filter((m) => m.editBeforeRun).length });
settingsPanel.onMacroReview = async (review) => {
  try {
    const n = await api.macrosSetReview("", review);
    toast(review ? `${n} macro${n === 1 ? "" : "s"} will show the whole command before running.` : `${n} macro${n === 1 ? "" : "s"} now run straight away.`, "ok", 2500);
  } catch (e) {
    toast(messageOf(e), "error");
  }
  await sidebar.reload();
  void settingsPanel.render(true);
};
tabs.beforePageClose = (p) => (p.id === "settings" ? settingsPanel.confirmLeave() : Promise.resolve(true));
settingsPanel.onImportBackup = () => void sidebar.macroPanel.importBackup().then(() => settingsPanel.render());
settingsPanel.onDeleteAll = (kind) => void sidebar.deleteAll(kind).then(() => settingsPanel.render());
/** The fishing game, in its own tab. */
function openFishing() {
  tabs.openPage("fishing", "Fishing (Beta)", "play", () => buildFishing(() => siakapAccent));
  window.setTimeout(() => (document.querySelector(".fish-canvas") as HTMLElement | null)?.focus(), 50);
}
settingsPanel.prepareInstall = async () => {
  const live = tabs.allPanes().filter((p) => p.status === "connected").length;
  if (live && !(await confirmDialog("Install the update now?", `Siakap will close to install the update and then open again. ${live} open session${live === 1 ? "" : "s"} will be disconnected.`, "Install now"))) return false;
  await tabs.closeAll();
  return true;
};

/** For "What's new" from Settings: show what this version added. */
function previousMinor(): string {
  const [maj, min] = APP_VERSION.split(".").map(Number);
  return min > 0 ? `${maj}.${min - 1}.999` : `${maj - 1}.999.999`;
}

/** Tabs top/bottom/left/right and the side panel left/right. */
function applyLayout(s: Settings) {
  const pos = s.tabsPosition ?? "top";
  const app = $("app");
  for (const p of ["bottom", "left", "right"]) app.classList.toggle(`tabs-${p}`, pos === p);
  app.classList.toggle("side-right", s.sidePanel === "right");
  const strip = $("tabs");
  const dock = $("tab-dock");
  const bar = document.querySelector(".tabbar")!;
  if (pos === "top") {
    if (strip.parentElement !== bar) bar.prepend(strip);
  } else {
    if (strip.parentElement !== dock) dock.prepend(strip);
    // DOM order follows the screen, so Tab moves through the window in reading order.
    $("workspace").insertAdjacentElement(pos === "left" ? "beforebegin" : "afterend", dock);
  }
  dock.classList.toggle("hidden", pos === "top");
}
$("btn-dock-new").addEventListener("click", () => $("btn-new-local").click());

let shownHidden: boolean | undefined;
function applySettings(s: Settings) {
  setCustomKeys(s.keybindings);
  // Cheap (only looks for the programs); also catches usbipd-win or WSL installed later.
  window.setTimeout(() => void refreshKeyAvailability());
  tabs.applySettings(s);
  $("btn-dev-add").classList.toggle("hidden", !s.devMode);
  const root = document.documentElement.style;
  root.setProperty("--term-bg", s.background);
  // Interface zoom applies to the app's own controls, never inside terminals.
  root.setProperty("--ui-zoom", String((s.uiScale || 100) / 100));
  root.setProperty("--term-pad", `${Math.min(32, s.termPadding ?? 6)}px`);
  const app = $("app").classList;
  app.toggle("no-rail-labels", s.railLabels === false);
  app.toggle("tabs-compact", s.tabWidth === "compact");
  app.toggle("tabs-wide", s.tabWidth === "wide");
  app.toggle("tab-close-hover", !!s.tabCloseOnHover);
  app.toggle("no-tab-badges", s.tabBadges === false);
  app.toggle("no-status-bar", s.statusBar === false);
  applyLayout(s);
  if (shownHidden !== s.sftpShowHidden) {
    shownHidden = s.sftpShowHidden;
    void sftp.refresh();
  }
  applySkin(s);
  void applyIcon(s);
  document.documentElement.dataset.ui = s.uiStyle ?? "standard";
  document.documentElement.dataset.anim = s.animations ?? "fluid";
  document.documentElement.dataset.icons = iconPackFor(s.iconPack, s.uiStyle);
  document.documentElement.dataset.iv = iconVariant(s.iconPack, s.uiStyle, !!s.iconDots, !!s.iconHandDrawn);
  document.documentElement.style.setProperty("--icon-w", String((s.iconWeight || 18) / 10));
  setGlass(s.glassTransparency ?? 42, s.glassBlur ?? 30, s.glassTerminal ?? 30);
  void applyWallpaper(s);
  siakapAccent = accentOf(s);
  siakapLook = s;
  drawSiakapButton();
  configureSound({ ui: s.soundUi !== false, chime: s.soundChime !== false, volume: s.soundVolume ?? 40 });
  screensaver.configure(s.screensaverMinutes ?? 0, s);
  companion.configure(s.companion !== false, !!s.companionQuiet, s.companionPet ?? "siakap", !!s.companionMotion);
  // Needed before the vault is unlocked, so kept on this PC (not secret).
  try {
    localStorage.setItem("siakap.splash", s.splash === false ? "0" : "1");
    localStorage.setItem("siakap.skin", JSON.stringify({ bg: s.background, fg: s.foreground, accent: s.accent, palette: s.palette, appSkin: s.appSkin, ui: s.uiStyle, anim: s.animations, gt: s.glassTransparency, gb: s.glassBlur, gx: s.glassTerminal }));
  } catch {
    /* per-PC convenience only */
  }
}

// The Siakap Terminal logo at the top of the rail. Five clicks turn it into a
// pixel siakap; after that, each click sends a school swimming across the app.
let siakapClicks = 0;
let siakapFish = false;
let siakapLook: Settings | null = null;
function drawSiakapButton() {
  const btn = $("btn-siakap");
  let art: HTMLCanvasElement;
  if (siakapFish) art = fishIcon(siakapAccent);
  else {
    art = siakapLook ? drawIcon(siakapLook, 64) : drawIcon({ background: "#11151c", foreground: "#d8dee9", accent: "", palette: [] } as unknown as Settings, 64);
    art.classList.add("rail-logo");
  }
  btn.title = siakapFish ? "Siakap! Click to swim" : "Siakap Terminal";
  btn.replaceChildren(art, h("span", {}, "Siakap"));
}
drawSiakapButton();
$("btn-siakap").addEventListener("click", () => {
  const btn = $("btn-siakap");
  if (siakapFish) {
    play("splash");
    swimBy(siakapAccent);
    backToLogoLater();
    return;
  }
  siakapClicks++;
  if (siakapClicks < 5) {
    play("click");
    btn.classList.remove("wiggle");
    void btn.offsetWidth; // restart the animation
    btn.classList.add("wiggle");
    return;
  }
  siakapFish = true;
  play("chime");
  drawSiakapButton();
  btn.classList.remove("wiggle", "morph");
  void btn.offsetWidth;
  btn.classList.add("morph");
  toast("You found the siakap! Click it again to watch it swim.", "ok", 4000);
  backToLogoLater();
});
/** The fish turns back into the logo a minute after it was last clicked. */
let backToLogoTimer = 0;
function backToLogoLater() {
  window.clearTimeout(backToLogoTimer);
  backToLogoTimer = window.setTimeout(() => {
    siakapFish = false;
    siakapClicks = 0;
    drawSiakapButton();
    const btn = $("btn-siakap");
    btn.classList.remove("morph");
    void btn.offsetWidth;
    btn.classList.add("morph");
  }, 60_000);
}
$("btn-siakap").addEventListener("contextmenu", (e) => {
  if (!siakapFish) return;
  showMenu(e as MouseEvent, [
    {
      label: "Back to the Siakap Terminal logo",
      action: () => {
        siakapFish = false;
        siakapClicks = 0;
        drawSiakapButton();
      },
    },
  ]);
});

installEggs(() => siakapAccent);

// Material style: a ripple where a button is pressed.
document.addEventListener(
  "pointerdown",
  (e) => {
    const root = document.documentElement;
    if (root.dataset.ui !== "material" || !decorativeMotionAllowed()) return;
    const b = (e.target as HTMLElement).closest?.("button");
    if (!b || (b as HTMLButtonElement).disabled) return;
    const r = b.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2.2;
    const z = parseFloat(getComputedStyle(b).zoom || "1") || 1;
    const dot = h("span", { class: "ripple" });
    dot.style.cssText = `width:${size / z}px;height:${size / z}px;left:${(e.clientX - r.left - size / 2) / z}px;top:${(e.clientY - r.top - size / 2) / z}px`;
    if (getComputedStyle(b).position === "static") b.style.position = "relative";
    b.style.overflow = "hidden";
    b.append(dot);
    window.setTimeout(() => dot.remove(), 600);
  },
  true,
);

function syncRailSelection() {
  const page = tabs.activePage;
  document.querySelectorAll<HTMLButtonElement>(".rail button[data-panel]").forEach(b => {
    const selected = page ? b.dataset.panel === page.id : b.dataset.panel === currentPanel && !collapsed;
    b.classList.toggle("active", selected);
    b.setAttribute("aria-pressed", String(selected));
  });
}

// A full-page tab (Settings) hides the side panel while it's in front.
tabs.onPageChange = (p) => {
  $("app").classList.toggle("page-full", !!p);
  syncRailSelection();
};

/** Settings opens as its own tab. */
function openSettings(section = "") {
  tabs.openPage("settings", "Settings", "settings", () => settingsPanel.el);
  if (section) settingsPanel.show(section);
  else void settingsPanel.render();
}

// ------------------------------------------------------------------ preview panel

function adminOn(): boolean {
  try {
    return localStorage.getItem("siakap.admin") === "1";
  } catch {
    return false;
  }
}
function showAdminButton() {
  $("btn-admin").classList.toggle("hidden", !adminOn());
}
function openAdmin() {
  tabs.openPage("admin", "Preview", "shield", () =>
    buildAdmin({
      version: APP_VERSION,
      accent: () => siakapAccent,
      settings: () => api.settingsGet(),
      saveSettings: async (patch) => applySettings(await api.settingsSave({ ...(await api.settingsGet()), ...patch })),
      openSettings,
      tour: (kind) => void startTour(kind, kind === "whatsNew" ? previousMinor() : undefined),
      screensaver: () => screensaver.start(),
      morphLogo: () => {
        for (let i = 0; i < 5; i++) $("btn-siakap").click();
      },
      report: () => void openReport(),
      trust: (h, p, k, f) => tabs.askTrust(h, p, k, f),
      keyChanged: (m, k, f, t) => tabs.keyChanged(m, k, f, t),
      // These two show on a terminal: switch to it first (the preview tab stays open).
      find: () => {
        leavePage();
        tabs.openFind();
      },
      touchBox: (server) => {
        leavePage();
        const p = tabs.focusedPane;
        if (!p) return toast("Open a terminal first.", "info");
        tabs.touchNotice(p, server);
        window.setTimeout(() => tabs.touchNotice(p, null), 8000);
      },
      forwards: (list) => {
        const p = tabs.focusedPane;
        if (p) tabs.showForwards(p, list);
      },
      askReplace: (name, dir, folder) => sftp.askReplace(name, dir, true, folder),
      keyNotice,
      touchToast,
      wakeToast,
      chooseKey: (devices, wsl) => chooseKey(devices, wsl).then(() => undefined),
      fishing: () => openFishing(),
      loadPlugins: startPlugins,
      lock: () => void lockNow(),
      leave: () => {
        try {
          localStorage.removeItem("siakap.admin");
        } catch {
          /* nothing stored */
        }
        showAdminButton();
        const page = tabs.pages.find((p) => p.id === "admin");
        if (page) tabs.closePage(page);
      },
    }),
  );
}
settingsPanel.onAdmin = async () => {
  if (!(await askAdminPassword())) return;
  try {
    localStorage.setItem("siakap.admin", "1");
  } catch {
    /* the button still opens it this time */
  }
  showAdminButton();
  play("chime");
  openAdmin();
};
$("btn-admin").addEventListener("click", openAdmin);
showAdminButton();

// ------------------------------------------------------------------ guided tour

const ALL_STEPS: TourStep[] = [
  { since: "0.1.0", frame: true, title: "Welcome to Siakap Terminal", text: "A quick tour of the main parts. It takes about a minute. You can skip it and replay it any time from Settings." },
  {
    since: "0.1.0",
    title: "Sessions",
    text: "Your saved servers and devices live here, sorted into folders. Use + SSH for a server, + Local for a terminal on this PC and + Serial for a console cable. Double-click a session to connect.",
    target: '.rail button[data-panel="sessions"]',
    before: railStep,
    action: "click",
  },
  { since: "0.1.0", title: "New terminal", text: "Opens your default terminal: PowerShell, WSL, cmd and so on. Shortcut: Ctrl+Shift+T. Right-click it to pick any terminal or saved session.", target: "#btn-new-local", before: leavePage, action: "click" },
  { since: "0.1.0", title: "Split the screen", text: "Split the current tab side by side or top and bottom. The new pane asks what to show: one of your open sessions, a terminal or a saved session. Drag the divider to resize.", target: "#btn-split-h", before: leavePage, action: "click" },
  { since: "0.2.0", title: "Four panes at once", text: "Ctrl+Shift+G (or this button) splits a tab into a 2×2 grid. Close a pane with the x in its corner.", target: "#btn-grid", before: leavePage },
  {
    since: "0.2.0",
    title: "Choose what opens at start",
    text: "Here in Settings, under General, pick a terminal (for example your WSL distro) or a saved session, in one, two or four panes.",
    target: "#set-startup",
    before: () => openSettings("startup"),
  },
  {
    since: "0.3.0",
    title: "Serial consoles",
    text: "Plug in a console cable and click + Serial. The COM port is found automatically; pick the speed (usually 9600) and connect. Ctrl+Shift+B sends a break.",
    target: '#panel-sessions button[title^="Connect a console"]',
    before: () => showPanel("sessions"),
  },
  {
    since: "0.1.0",
    title: "Macros",
    text: "A macro types a list of commands for you, into the terminal you clicked last. Click a macro to run it; Esc stops it.",
    target: '.rail button[data-panel="macros"]',
    before: railStep,
    action: "click",
  },
  {
    since: "0.3.0",
    title: "Smarter macros",
    text: "Highlight a value in a macro and click Make input to be asked for it on each run. Drag macros into folders, right-click to duplicate or rename, and import your Siakap backups with the import button.",
    target: "#panel-macros .toolbar",
    before: () => showPanel("macros"),
  },
  {
    since: "0.4.0",
    title: "Bring your MobaXterm sessions and macros",
    text: "In MobaXterm, export your sessions (.mxtsessions) and macros (.mxtmacros). Then click the import button here and pick both files at once. Folders, serial ports, WSL, SSH and login macros come across.",
    target: '#panel-macros button[title^="Import"]',
    before: () => showPanel("macros"),
  },
  {
    since: "0.15.0",
    title: "Developer mode",
    text: "Turn on Developer mode here to get a + button on the left rail. Paste a command into it to make a button that runs it in a new tab, or to run it each time Siakap starts.",
    target: "#set-startup",
    before: () => openSettings("startup"),
  },
  {
    since: "0.16.0",
    title: "Desktops and workspaces",
    text: "Like desktops in Windows: each one has its own tabs. Click here to see them all, add a desktop, or drag a tab onto another desktop. Save a desktop as a workspace, and opening it later connects all its sessions again. Ctrl+Alt+Left and Right switch desktops.",
    target: "#btn-workspace",
  },
  {
    since: "0.14.0",
    title: "Status bar",
    text: "The bar along the bottom shows the focused pane: its type, the WSL distro or the SSH server with its round-trip time, how long it has been open and its pane number. You can turn it off in Settings.",
    target: "#status-bar",
  },
  {
    since: "0.14.0",
    title: "Meet Kapi",
    text: "Kapi reacts when long commands finish, connections drop or keys change. Click it to give it a name. In Settings > Appearance > Sound and effects you can pick a siakap, a cat or a dog, or turn it off.",
    target: ".kapi-bowl",
  },
  {
    since: "0.13.0",
    title: "Settings, rearranged",
    text: "Settings now has eight categories, and search looks through all of them at once. Changes show straight away and are kept when you click Save (or press Ctrl+S); Discard puts them back.",
    target: ".settings-nav",
    before: () => openSettings("general"),
  },
  {
    since: "0.13.0",
    title: "Your layout",
    text: "Under Appearance > Interface > Layout, put the tabs at the top, bottom, left or right, and the side panel on the left or right.",
    target: "#set-interface",
    before: () => openSettings("interface"),
  },
  {
    since: "0.13.0",
    title: "Quick connect and Save as session",
    text: "Type user@host in the Sessions search and press Enter to connect. To keep it, right-click its tab and choose Save as session.",
    target: "#panel-sessions",
    before: () => showPanel("sessions"),
  },
  {
    since: "0.12.0",
    title: "Commands",
    text: "Click Commands (top right) to search everything: your saved sessions, splits, panes and settings. Type a few letters and press Enter. It also has Quick SSH connect (user@host, nothing saved) and Workspaces (save a split layout and bring it back).",
    target: "#btn-palette",
  },
  {
    since: "0.12.0",
    title: "Favorites, tags and colours",
    text: "Edit a session and open Organise to star it, give it tags, an environment like Production (shown as a red tag) and a colour. The star button beside search shows only favourites, and search finds tags too.",
    target: "#panel-sessions",
    before: () => showPanel("sessions"),
  },
  {
    since: "0.12.0",
    title: "Broadcast input",
    text: "Type one command into several panes at once: open Commands, choose Broadcast input and tick the panes. Only the yellow broadcast box sends to all of them; Esc stops it.",
    target: "#btn-palette",
  },
  {
    since: "0.11.1",
    title: "Ctrl+C, Ctrl+V and macro warnings",
    text: "Ctrl+C copies when text is selected (otherwise it still stops the program) and Ctrl+V pastes. A macro can now carry your own warning, like \"This command is destructive\": edit the macro and fill in Warning before it runs.",
    target: "#panel-macros",
    before: () => showPanel("macros"),
  },
  {
    since: "0.11.0",
    title: "Zoom and your own shortcuts",
    text: "Zoom a terminal with Ctrl and + or -, or Ctrl and the mouse wheel (Ctrl+0 resets it). Every shortcut can now be changed here: click Change and press the keys you want.",
    target: "#set-keys",
    before: () => openSettings("keys"),
  },
  {
    since: "0.10.1",
    title: "Update access",
    text: "Siakap's releases are private now. Paste your GitHub access token under Update access here, and Check for updates and Download and install keep working. It's kept encrypted in your vault.",
    target: "#set-about",
    before: () => openSettings("about"),
  },
  {
    since: "0.10.0",
    title: "Updates you can watch",
    text: "When you install an update, a small window now plays a surprise animation while it installs (a different one each time), then the new Siakap opens.",
    target: "#set-about",
    before: () => openSettings("about"),
  },
  {
    since: "0.9.7",
    title: "Run macros straight away",
    text: "Imported macros show their whole command before they run. To skip that, use Settings > Shortcuts > Macros > Run all without editing, or right-click a folder > Run these without editing. When importing your own file, tick This is my own file.",
    target: "#set-macros",
    before: () => openSettings("macros"),
  },
  {
    since: "0.9.6",
    title: "Delete many at once",
    text: "Settings > Backup > Sessions and Settings > Shortcuts > Macros can delete everything (after an optional backup and typing the number), and right-clicking a folder deletes it with what's inside.",
    target: "#set-sessions",
    before: () => openSettings("sessions"),
  },
  {
    since: "0.9.5",
    title: "Fishing (Beta)",
    text: "Take a break: Settings > Appearance > Sound and effects > Games > Play opens a little fishing game in its own tab. Hold to cast, strike when a fish bites, and reel in without snapping the line. Look out for the golden siakap.",
    target: "#set-sound",
    before: () => openSettings("sound"),
  },
  {
    since: "0.9.3",
    title: "Touch alerts for a key in WSL",
    text: "When your security key is attached to WSL and something there waits for a touch, Siakap now says Touch your security key (and sends a Windows notification if Siakap is in the background). Turn it off under Settings > Security.",
    target: "#btn-security-key",
  },
  {
    since: "0.9.2",
    title: "Attached, but not working in WSL?",
    text: "After the laptop sleeps or WSL restarts, a security key can look attached but not work in WSL. Siakap now checks: the Key window says so and Re-attach fixes it, and after waking Siakap tells you. Settings > Security also has Send a test notification.",
    target: "#btn-security-key",
  },
  {
    since: "0.9.1",
    title: "Security key notices",
    text: "Siakap now tells you when your security key waits for a touch while signing in, when it's plugged in or removed, and (on Windows) when it moves to WSL or back. While Siakap is in the background, these also come as system notifications. Turn them off under Security key notices.",
    target: "#set-security",
    before: () => openSettings("security"),
  },
  {
    since: "0.9.0",
    title: "Find in the terminal",
    text: `Press ${isMac ? "⌘F" : "Ctrl+Shift+F"} in a terminal to search everything it has shown. Enter goes to the next match, Shift+Enter to the previous one; Aa matches case, ab whole words, .* a regular expression.`,
  },
  {
    since: "0.9.0",
    title: "Two-step sign-in",
    text: "Servers that ask for a one-time code, a token or another question at sign-in now work: Siakap shows the server's question and sends your answer. Nothing you type there is saved.",
  },
  {
    since: "0.9.0",
    title: "Whole folders over SFTP",
    text: "Upload (the upload button or drag a folder in), download and delete whole folders. Right-click a file or folder for its menu. Links inside folders are never followed.",
    target: ".rail button[data-panel=sftp]",
    before: () => showPanel("sftp"),
  },
  {
    since: "0.9.0",
    title: "Jump hosts and port forwarding",
    text: "Edit an SSH session and open Advanced settings: pick a Jump host to reach the server through another saved session, and add port forwards (-L, -R, or a SOCKS proxy with -D). They start when you connect and stop when the tab closes.",
    target: "#panel-sessions",
    before: () => showPanel("sessions"),
  },
  {
    since: "0.8.2",
    title: "New icon packs",
    text: "Under Icons, choose from nine packs, each drawn on its own: Line, Solid, Pixel, Tiles, Neon, Isometric 3D, Badges, Doodle and Emoji. Pixel can be drawn as dots, and Line can be hand-drawn and thicker or thinner.",
    target: "#set-appearance",
    before: () => openSettings("appearance"),
  },
  {
    since: "0.8.1",
    title: "More themes, app colours and icon packs",
    text: "There are 23 new themes, and the theme editor now sets the app's own colours too: panels, text, lines and more. Under Icons, pick an icon pack.",
    target: "#set-appearance",
    before: () => openSettings("appearance"),
  },
  {
    since: "0.8.0",
    title: "Wallpapers and a see-through window",
    text: "Under Appearance, give the app and the terminal their own wallpaper: a colour, your own picture, or see-through to your desktop. Each style has its own default, and Glass shows your desktop through the window.",
    target: "#set-style",
    before: () => openSettings("style"),
  },
  {
    since: "0.7.5",
    title: "Pick a style and how things move",
    text: "Choose how Siakap looks: Standard, Glass, Material, Fluent, Dot matrix, Retro or Minimal. Then pick the animations: Fluid, Bouncy, Slide, Subtle or Off.",
    target: "#set-style",
    before: () => openSettings("style"),
  },
  {
    since: "0.7.5",
    title: "The Siakap Terminal logo",
    text: "The logo now sits at the top of this bar. Some say clicking it a few times does something.",
    target: "#btn-siakap",
    before: leavePage,
  },
  {
    since: "0.7.4",
    title: "Theme editor with a live preview",
    text: "Edit colours opens the theme editor. A small Siakap window shows every change as you pick it; click any part of it to change that colour. Save uses the colours, and Save as... keeps them as a new theme you can reuse.",
    target: "#set-appearance",
    before: () => openSettings("appearance"),
  },
  {
    since: "0.7.3",
    title: "Orchid themes and Report a problem",
    text: "Two new themes, Orchid and Orchid Light, in pink, purple, green and gold. If something goes wrong, Report a problem here makes a report you can read, save or copy and send to the developer. Nothing is sent by the app.",
    target: "#set-about",
    before: () => openSettings("about"),
  },
  {
    since: "0.7.2",
    title: "Touchscreen",
    text: "On a touchscreen, swipe a terminal to scroll (flick for speed), tap it to type, and pinch to make its text bigger or smaller. In the side lists, swipe to scroll and press and hold to drag.",
    target: "#workspace",
    before: leavePage,
  },
  {
    since: "0.7.1",
    title: "Update with one click",
    text: "Check for updates, then Download and install: Siakap downloads the new version, checks it, and after a short countdown closes, updates itself and opens again.",
    target: "#set-about",
    before: () => openSettings("about"),
  },
  {
    since: "0.7.0",
    title: "Themes colour the whole app",
    text: "A theme now recolours the panels, tabs and menus too (light themes give a light app), and the app icon matches it. Changes show at once; Save keeps them and Discard puts them back.",
    target: "#set-appearance",
    before: () => openSettings("appearance"),
  },
  {
    since: "0.7.0",
    title: "Sounds, screensaver and a welcome splash",
    text: "A chime plays when a tab finishes a long command, with soft sounds for clicks and Enter. After a few idle minutes, pixel siakap swim across the screen. All of it, and the splash, can be changed or turned off here.",
    target: "#set-sound",
    before: () => openSettings("sound"),
  },
  {
    since: "0.7.0",
    title: "The tour now shows you around",
    text: "This tour opens the screens it talks about, and you can click what it highlights. Some steps carry on by themselves when you try them.",
  },
  {
    since: "0.6.2",
    title: "Check for updates",
    text: "Settings, under About, has a Check for updates button. It asks GitHub for the newest version only when you click it, and offers the download page if there's a newer one.",
    target: "#set-about",
    before: () => openSettings("about"),
  },
  {
    since: "0.6.1",
    title: "Many more settings",
    text: "Settings now covers the interface size, tab behaviour, the window, SSH keep-alive and automatic reconnect, paste and copy, hidden SFTP files and timestamps in session logs. The version is shown at the top of Settings.",
    target: "#set-connections",
    before: () => openSettings("connections"),
  },
  {
    since: "0.6.0",
    title: "A new Settings tab",
    text: "Settings now opens as its own tab, with sections and a search box. Pick from a gallery of colour themes, customise every colour, and import or export themes, including Windows Terminal colour schemes. Changes save as you make them.",
    target: '.rail button[data-panel="settings"]',
    before: leavePage,
    action: "click",
  },
  {
    since: "0.5.4",
    title: "Save and log terminal output",
    text: "Right-click a tab (or Shift+right-click in a terminal) to save everything on screen to a file, or to log the session to a file while it runs. Settings, under Session logs, can log every terminal automatically.",
    target: "#tabs",
    before: leavePage,
  },
  {
    since: "0.5.3",
    title: "Choose what goes in a split",
    text: "Split now adds an empty pane that asks what to show: move one of your open sessions into it, open a terminal, or pick a saved session. Double-clicking a session in the Sessions panel also fills the empty pane.",
    target: "#btn-split-h",
  },
  {
    since: "0.5.1",
    title: "Right-click to paste",
    text: "Right-click in a terminal to paste. If text is selected, right-click copies it instead. Shift+right-click shows the menu. You can turn this off in Settings, under Mouse and clipboard.",
    target: "#workspace",
    before: leavePage,
  },
  {
    since: "0.5.0",
    title: "Folders, right-click menus and tidier tabs",
    text: "Make folders with the folder button and drag sessions onto them. Right-click sessions, folders, tabs and terminals for more options, including Copy and Paste. Drag tabs to reorder them, and pick any installed font in Settings.",
    target: '.rail button[data-panel="sessions"]',
    before: () => showPanel("sessions"),
  },
  {
    since: "0.4.3",
    title: "Skip the master password if you like",
    text: "In Settings, under Security, you can untick Ask for the master password when Siakap opens. Siakap then opens straight away on this PC, for your Windows account only. Lock still asks for it.",
    target: "#set-security",
    before: () => openSettings("security"),
  },
  {
    since: "0.4.1",
    title: "Choose which security key to move",
    text: "Key now lists your connected security keys. Pick one, then Attach to WSL or Detach. Siakap checks afterwards that the key really moved.",
    target: "#btn-security-key",
  },
  {
    since: "0.4.0",
    title: "One clean title bar",
    text: "The tabs now sit in the window's title bar. Drag the empty space to move the window, double-click it to maximise, and use the buttons on the right to minimise, maximise or close.",
    target: "#win-controls",
  },
  {
    since: "0.3.1",
    title: "Easier pauses in macros",
    text: "Write @wait 1000 to pause for a second; the # in front is optional and spacing doesn't matter. While you edit a macro, Siakap shows what each line will do, so mistakes show up before you run it.",
    target: '.rail button[data-panel="macros"]',
    before: () => showPanel("macros"),
  },
  {
    since: "0.3.0",
    title: "Command status on tabs",
    text: "The dot on each tab turns blue while a command runs, green when it succeeds and red when it fails, so you can keep an eye on other tabs.",
    target: "#tabs",
    before: leavePage,
  },
  {
    since: "0.3.0",
    title: "Startup commands",
    text: "A saved session can type commands for you once it's connected, for example terminal length 0. Find them under Advanced settings when you edit a session.",
    target: '.rail button[data-panel="sessions"]',
    before: () => showPanel("sessions"),
  },
  {
    since: "0.1.0",
    title: "Files (SFTP)",
    text: "Browse, upload and download files on the server you're connected to. Drag files from Explorer onto this panel to upload them.",
    target: '.rail button[data-panel="sftp"]',
    before: railStep,
    action: "click",
  },
  { since: "0.1.0", title: "Security key", text: "Moves your USB security key between Windows and WSL (needs usbipd-win). Pick the key, then Attach to WSL or Detach.", target: "#btn-security-key", before: leavePage },
  {
    since: "0.1.0",
    title: "Lock",
    text: "Locks Siakap and wipes your saved passwords from memory. Siakap also locks itself when you're away; you can change the time in Settings.",
    target: "#btn-lock",
    before: () => showPanel("sessions"),
  },
  { since: "0.1.0", frame: true, title: "You're all set", text: "You can replay this tour any time from Settings > Show the tour again." },
];

/** Steps added up to this version are the basics; later ones only appear as "What's new". */
const FULL_TOUR_UNTIL = "0.3.0";
// The security key button (usbipd / WSL) and the custom window buttons are Windows-only.
const ALL_TOUR = ALL_STEPS.filter((s) => isWindows || (s.target !== "#btn-security-key" && !/title bar|window buttons/i.test(s.title)));

async function startTour(kind: "full" | "whatsNew", sinceVersion?: string) {
  // Steps about the Key button only where it shows.
  const keyShown = !$("btn-security-key").classList.contains("hidden");
  const TOUR = ALL_TOUR.filter((s) => keyShown || s.target !== "#btn-security-key");
  // The full tour covers the essentials; later additions are "What's new" steps.
  if (kind === "full") return runTour(TOUR.filter((s) => s.frame || compareVersions(s.since, FULL_TOUR_UNTIL) <= 0), "Tour");
  const seen = sinceVersion ?? readSeen() ?? FIRST_SEEN;
  const fresh = stepsSince(TOUR.filter((s) => !s.frame), seen);
  if (!fresh.length) return markSeen();
  const steps: TourStep[] = [
    { since: APP_VERSION, title: `What's new in ${APP_VERSION}`, text: `Siakap Terminal was updated. Here ${fresh.length === 1 ? "is the 1 new thing" : `are the ${fresh.length} new things`} since you last used it.` },
    ...fresh,
    { since: APP_VERSION, title: "That's everything new", text: "See the full tour any time from Settings > Show the tour again." },
  ];
  await runTour(steps, "What's new");
  showPanel("sessions");
}

let newInstall = false;
let tourChecked = false;
function maybeTour() {
  if (tourChecked) return;
  tourChecked = true;
  const kind = pendingTour(newInstall);
  if (kind) setTimeout(() => void startTour(kind).then(() => showPanel("sessions")), 900);
}

// ------------------------------------------------------------------ welcome screen

/** Shown whenever no tab is open: big, obvious ways to get started. */
function renderWelcome() {
  const sh = sidebar.shells.length ? pickShell() : undefined;
  const card = (ic: string, title: string, text: string, onclick: () => void) =>
    h("button", { class: "welcome-card", onclick }, h("span", { class: "welcome-icon" }, icon(ic, 22)), h("strong", {}, title), h("span", { class: "muted small" }, text));
  const recent = sidebar.sessions.slice(0, 8);
  $("empty").replaceChildren(
    h(
      "div",
      { class: "welcome" },
      h("h1", {}, "What would you like to open?"),
      h(
        "div",
        { class: "welcome-grid" },
        card("terminal", "Terminal on this PC", sh ? `Opens ${sh.label}` : "PowerShell, Command Prompt or WSL", () => void newLocal()),
        card("remote", "Connect to a server", "SSH to a Linux server, switch or router", () => void sidebar.newSession("ssh")),
        card("serial", "Serial console", "Use a console cable (COM port)", () => void sidebar.newSession("serial")),
        card("grid", "Four terminals", "A 2×2 grid of your default terminal", () => void layout("grid")),
      ),
      h("p", { class: "welcome-version muted small" }, `Siakap Terminal ${APP_VERSION}`),
      recent.length
        ? h(
            "div",
            { class: "welcome-recent" },
            h("h4", {}, "Saved sessions"),
            h(
              "div",
              { class: "chips" },
              ...recent.map((x) =>
                h(
                  "button",
                  { class: "chip", title: "Connect", onclick: () => sidebar.connectSession(x) },
                  icon(x.kind === "ssh" ? "remote" : x.kind === "serial" ? "serial" : "terminal", 14),
                  x.name,
                ),
              ),
            ),
          )
        : null,
      h(
        "p",
        { class: "muted small welcome-keys" },
        "Shortcuts: ",
        h("kbd", {}, "Ctrl+Shift+T"), " new terminal · ",
        h("kbd", {}, "Ctrl+Shift+D"), " split · ",
        h("kbd", {}, "Ctrl+Shift+G"), " four panes",
      ),
    ),
  );
}

// ------------------------------------------------------------------ lock screen

// The vault has no master password: locking only hides the window, and
// "Open" unlocks it with the Windows account.
let passwordless = false;
let rememberAvailable = false;

function showLock(mode: "create" | "unlock" | "open", hint = "") {
  closeTaskView(); // its previews show terminal text
  tabs.setVaultLocked(true);
  screensaver.stop();
  runner.stop("the vault was locked");
  // Wipe what the UI holds from the vault: lists, open dialogs, menus, messages.
  if (tabs.settings?.lockDisconnects) void tabs.closeAll();
  sidebar.clear();
  sftp.clear();
  settingsPanel.cancelPending();
  settingsPanel.el.replaceChildren();
  const settingsTab = tabs.pages.find((p) => p.id === "settings");
  if (settingsTab) tabs.closePage(settingsTab);
  closeAllModals();
  $("toasts").replaceChildren();
  closeMenu();
  $("empty").replaceChildren();
  $("app").classList.add("hidden");
  $("lock").classList.remove("hidden");
  const pass = $("lock-pass") as HTMLInputElement;
  const pass2 = $("lock-pass2") as HTMLInputElement;
  pass.value = pass2.value = "";
  const nopw = $("lock-nopw-box") as HTMLInputElement;
  nopw.checked = false;
  $("lock-nopw").classList.toggle("hidden", mode !== "create" || !rememberAvailable);
  $("lock-nopw-hint").classList.add("hidden");
  pass.classList.toggle("hidden", mode === "open");
  pass2.classList.toggle("hidden", mode !== "create");
  $("lock-note").classList.toggle("hidden", mode === "open");
  $("lock-submit").textContent = submitLabel(mode);
  $("lock-hint").textContent =
    hint ||
    (mode === "create"
      ? "Choose a master password to create your encrypted vault."
      : mode === "open"
        ? "Siakap is locked. It opens with your Windows account."
        : "Enter your master password.");
  $("lock-error").textContent = "";
  ($("lock-form") as HTMLFormElement).dataset.mode = mode;
  setTimeout(() => (mode === "open" ? $("lock-submit") : pass).focus(), 50);
}

function submitLabel(mode: string) {
  return mode === "create" ? "Create vault" : mode === "open" ? "Open" : "Unlock";
}

$("lock-nopw-box").addEventListener("change", () => {
  const on = ($("lock-nopw-box") as HTMLInputElement).checked;
  $("lock-pass").classList.toggle("hidden", on);
  $("lock-pass2").classList.toggle("hidden", on);
  $("lock-nopw-hint").classList.toggle("hidden", !on);
  $("lock-note").classList.toggle("hidden", on);
  $("lock-hint").textContent = on ? "Siakap will create your encrypted vault without a master password." : "Choose a master password to create your encrypted vault.";
  $("lock-error").textContent = "";
});

/** Lock screen for the current vault. */
function lockMode(): "unlock" | "open" {
  return passwordless ? "open" : "unlock";
}

async function refreshVaultStatus() {
  const st = await api.vaultStatus();
  passwordless = st.passwordless;
  rememberAvailable = st.rememberAvailable;
  return st;
}

/** In-house plugins get the app's main objects as window.siakap (see plugins.ts). */
function startPlugins() {
  return loadPlugins({ version: APP_VERSION, tabs, sidebar, sftp, settingsPanel, openSettings, applySettings, lock: () => lockNow() }).catch((e) =>
    toast(messageOf(e), "error"),
  );
}
// Shift held while unlocking: start without plugins this time.
$("lock-submit").addEventListener("click", (e) => {
  if (e.shiftKey) skipPluginsOnce();
});
$("lock-pass").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.shiftKey) skipPluginsOnce();
});

async function onUnlocked() {
  tabs.setVaultLocked(false);
  $("lock").classList.add("hidden");
  $("app").classList.remove("hidden");
  try {
    applySettings(await api.settingsGet());
    kapi({ e: "unlock" });
    await sidebar.reload();
    renderWelcome();
    if (currentPanel === "sftp") sftp.shown();
    void runStartup();
    void startPlugins();
    maybeTour();
  } catch (e) {
    toast(messageOf(e), "error");
  }
  tabs.focusedPane?.term.focus();
}

$("lock-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget as HTMLFormElement;
  const pass = $("lock-pass") as HTMLInputElement;
  const pass2 = $("lock-pass2") as HTMLInputElement;
  const err = $("lock-error");
  const btn = $("lock-submit") as HTMLButtonElement;
  err.textContent = "";
  const noPassword = form.dataset.mode === "create" && ($("lock-nopw-box") as HTMLInputElement).checked;
  if (form.dataset.mode === "create" && !noPassword) {
    if (pass.value.length < 12) return void (err.textContent = "Use at least 12 characters. A short sentence works well.");
    if (pass.value !== pass2.value) return void (err.textContent = "The passwords don't match.");
  }
  btn.disabled = true;
  btn.replaceChildren(h("span", { class: "lock-submit-loading" }, loader(14), form.dataset.mode === "create" ? "Creating..." : "Opening..."));
  try {
    if (noPassword) await api.vaultCreatePasswordless();
    else if (form.dataset.mode === "create") await api.vaultCreate(pass.value);
    else if (form.dataset.mode === "open") await api.vaultUnlockRemembered();
    else await api.vaultUnlock(pass.value);
    pass.value = pass2.value = "";
    await refreshVaultStatus().catch(() => {});
    await onUnlocked();
  } catch (x) {
    err.textContent = messageOf(x);
    if (form.dataset.mode !== "open") pass.select();
  } finally {
    btn.disabled = false;
    btn.textContent = submitLabel(form.dataset.mode ?? "");
  }
});

async function lockNow(reason = "") {
  await api.vaultLock().catch(() => {});
  showLock(lockMode(), passwordless ? "" : reason);
}

// ------------------------------------------------------------------ rail & panel

/** Bring the terminals back to the front if a page (Settings) is showing. */
function leavePage() {
  if (!tabs.activePage) return;
  if (tabs.active) tabs.activate(tabs.active);
  else tabs.requestClosePage(tabs.activePage);
}

/** For tour steps that ask you to click a rail button: start with the panel closed. */
function railStep() {
  leavePage();
  setCollapsed(true);
}

function showPanel(name: PanelName) {
  leavePage();
  currentPanel = name;
  setCollapsed(false);
  // Plugins can add their own panels (see plugins.ts).
  for (const el of document.querySelectorAll<HTMLElement>("#panel > .panel-body")) el.classList.toggle("hidden", el.id !== `panel-${name}`);
  syncRailSelection();
  if (name === "sftp") sftp.shown();
  if (name === "sessions") sidebar.renderSessions();
  if (name === "macros") sidebar.renderMacros();
}

function setCollapsed(c: boolean) {
  collapsed = c;
  $("app").classList.toggle("panel-collapsed", c);
  syncRailSelection();
}

// Delegated, so rail buttons that plugins add later work too.
document.querySelector(".rail")!.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-panel]");
  if (!b) return;
  {
    const name = b.dataset.panel as PanelName;
    // Settings works like the other buttons: a second click closes it and
    // brings back what was there before (the panel stays as it was).
    if (name === "settings") return tabs.activePage?.id === "settings" ? leavePage() : openSettings();
    if (tabs.activePage) return showPanel(name); // leave Settings, with this panel open
    if (name === currentPanel && !collapsed) setCollapsed(true);
    else showPanel(name);
  }
});

(() => {
  const res = $("panel-resizer");
  const app = $("app");
  try {
    const w = Number(localStorage.getItem("panelWidth"));
    if (w >= 180 && w <= 800) app.style.setProperty("--panel-width", `${w}px`);
  } catch {
    /* storage unavailable */
  }
  res.addEventListener("dblclick", () => setCollapsed(!collapsed));
  res.addEventListener("pointerdown", (e) => {
    if (collapsed) return;
    res.setPointerCapture(e.pointerId);
    const box = $("panel").getBoundingClientRect();
    const right = app.classList.contains("side-right");
    const move = (ev: PointerEvent) => {
      const w = Math.min(800, Math.max(180, right ? box.right - ev.clientX : ev.clientX - box.left));
      app.style.setProperty("--panel-width", `${w}px`);
      try {
        localStorage.setItem("panelWidth", String(w));
      } catch {
        /* ignore */
      }
    };
    const up = () => {
      res.removeEventListener("pointermove", move);
      res.removeEventListener("pointerup", up);
    };
    res.addEventListener("pointermove", move);
    res.addEventListener("pointerup", up);
  });
})();

$("btn-lock").addEventListener("click", () => void lockNow("Locked."));

let keyBusy = false;

/** Pick a security key and an action. Nothing is pre-selected when there is a choice. */
type KeyPick = { action: "attach" | "detach" | "reattach"; device: KeyDevice };

function chooseKey(devices: KeyDevice[], wsl: WslCheck | null): Promise<KeyPick | null> {
  return modal<KeyPick | null>(
    "Security key",
    (close) => {
      // An attached key WSL can't see is picked for you: it's the one to fix.
      const stuck = wsl?.problem ? devices.filter((d) => d.attached) : [];
      let chosen: KeyDevice | null = devices.length === 1 ? devices[0] : stuck.length === 1 ? stuck[0] : null;
      const attachBtn = h("button", { class: "primary", onclick: () => chosen && close({ action: "attach", device: chosen }) }, "Attach to WSL");
      const detachBtn = h("button", { onclick: () => chosen && close({ action: "detach", device: chosen }) }, "Detach");
      const reattachBtn = h(
        "button",
        { "data-f": "reattach", title: "Detach and attach again, then check that WSL can see the key", onclick: () => chosen && close({ action: "reattach", device: chosen }) },
        "Re-attach",
      );
      const sync = () => {
        (attachBtn as HTMLButtonElement).disabled = !chosen || chosen.attached;
        (detachBtn as HTMLButtonElement).disabled = !chosen || !chosen.attached;
        // Re-attach needs a running WSL (attaching fails otherwise).
        (reattachBtn as HTMLButtonElement).disabled = !chosen || !chosen.attached || wsl?.problem === "notRunning";
        reattachBtn.classList.toggle("primary", !!chosen?.attached && wsl?.problem === "stale");
      };
      const rows = devices.map((d) => {
        const radio = h("input", { type: "radio", name: "seckey", "aria-label": `BUSID ${d.busId}` }) as HTMLInputElement;
        radio.checked = chosen === d;
        const row = h(
          "label",
          { class: "key-row" },
          radio,
          h("span", { class: "key-bus" }, d.busId ?? ""),
          h("span", { class: `key-state ${d.attached ? "on" : d.shared ? "" : "warn"}` }, d.state),
          h(
            "span",
            { class: "key-name" },
            h("span", {}, d.description || "(no name)", d.recommended ? h("span", { class: "badge" }, "usual key") : null),
            h("span", { class: "muted small key-id" }, d.instanceId),
          ),
        );
        radio.addEventListener("change", () => {
          chosen = d;
          sync();
        });
        return row;
      });
      sync();
      return {
        body: h(
          "div",
          {},
          wsl?.problem
            ? h(
                "div",
                { class: "key-warn", role: "alert" },
                icon("shield", 18),
                h("div", {}, h("strong", {}, wsl.problem === "notRunning" ? "Attached, but WSL isn't running" : "Attached, but WSL can't see it"), h("div", { class: "small" }, wsl.message)),
              )
            : wsl && wsl.attached > 0
              ? h("div", { class: "key-ok small" }, wsl.message)
              : null,
          h(
            "p",
            { class: "muted" },
            devices.length > 1 && !stuck.length
              ? "More than one security key is connected. Choose the one to move; none is picked for you."
              : "Attach gives the key to WSL (Windows apps lose it until you detach). Detach gives it back to Windows. Re-attach fixes a key that is attached but not working in WSL.",
          ),
          h("div", { class: "key-list" }, ...rows),
        ),
        actions: [h("button", { onclick: () => close(null) }, "Cancel"), detachBtn, reattachBtn, attachBtn],
        focus: chosen ? (chosen.attached ? (wsl?.problem === "stale" ? reattachBtn : detachBtn) : attachBtn) : undefined,
      };
    },
    { wide: true, dismissValue: null },
  );
}

$("btn-security-key").addEventListener("click", async () => {
  if (keyBusy) return;
  keyBusy = true;
  const btn = $("btn-security-key");
  btn.classList.add("busy");
  try {
    const live = (await api.securityKeyState()).filter((d) => d.busId);
    if (!live.length) {
      await alertDialog("Security key", "No security key is connected.\n\nPlug it in, wait a moment and try again.");
      return;
    }
    // Is an attached key really usable in WSL? (Asks only an already-running WSL.)
    const wsl = live.some((d) => d.attached) ? await api.securityKeyWslCheck().catch(() => null) : null;
    const pick = await chooseKey(
      live.sort((a, b) => Number(b.recommended) - Number(a.recommended)),
      wsl,
    );
    if (!pick) return;
    toast(
      pick.action === "attach" ? `Attaching ${pick.device.busId} to WSL…` : pick.action === "reattach" ? `Re-attaching ${pick.device.busId}…` : `Detaching ${pick.device.busId}…`,
      "info",
      2500,
    );
    let r: KeyOutcome;
    try {
      r = pick.action === "reattach" ? await api.securityKeyReattach(pick.device) : await api.securityKeyAction(pick.action, pick.device);
    } catch (e) {
      // Sharing needs administrator rights once: offer it, and let Windows ask.
      if (errorOf(e).kind !== "keyNotShared" || !(await confirmDialog("Security key", messageOf(e), "Share now"))) throw e;
      toast(`Sharing ${pick.device.busId}… Windows will ask for administrator rights.`, "info", 4000);
      r = await api.securityKeyAction("share", pick.device);
    }
    if (r.kind === "already") await alertDialog(r.title, r.message);
    else keyNotice(r.title, r.message, "ok");
  } catch (e) {
    if (errorOf(e).kind === "cancelled") toast(messageOf(e), "info");
    else await alertDialog("Security key", messageOf(e));
  } finally {
    keyBusy = false;
    btn.classList.remove("busy");
    // The watcher has just looked again: show the new state straight away.
    keyPresence = (await api.securityKeyPresence().catch(() => null)) ?? keyPresence;
    updateKeyButton();
  }
});

/** A shell by id, falling back to the configured default, then the first one found. */
function pickShell(id = "") {
  const all = sidebar.shells;
  return all.find((x) => x.id === id) ?? all.find((x) => x.id === tabs.settings?.defaultShell) ?? all[0];
}

/** What the + button opens: the default shell, or a saved session chosen in Settings. */
async function newLocal(where: Where = "newtab") {
  const def = tabs.settings?.defaultShell ?? "";
  if (def.startsWith("session:")) {
    const ses = sidebar.sessions.find((x) => x.id === def.slice(8));
    if (ses) return sidebar.connectSession(ses, where);
  }
  const sh = pickShell() ?? (await chooseShell());
  if (sh) await tabs.openLocal(sh.id, sh.label, where);
}

/** The picker inside an empty pane made by Split. */
tabs.slotContent = (slot: Slot) => {
  const pick = (open: () => unknown) => {
    tabs.targetSlot = slot;
    void open();
  };
  const item = (ico: string, label: string, sub: string, run: () => unknown) =>
    h("button", { class: "slot-item", onclick: run }, icon(ico, 15), h("span", { class: "name" }, label), sub ? h("span", { class: "sub" }, sub) : null);
  const open = tabs.allPanes().filter((p) => p.tab !== slot.tab);
  const list = h("div", { class: "slot-list" });
  const search = h("input", { type: "search", placeholder: "Search saved sessions", spellcheck: "false" }) as HTMLInputElement;
  const drawSessions = () => {
    const q = search.value.toLowerCase();
    const hits = sidebar.sessions
      .filter((s) => sessionMatches(s, q))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 40);
    list.replaceChildren(
      ...hits.map((s) =>
        item(s.kind === "ssh" ? "remote" : s.kind === "serial" ? "serial" : "terminal", s.name, s.kind === "ssh" ? `${s.user}@${s.host}` : s.folder, () =>
          pick(() => sidebar.connectSession(s)),
        ),
      ),
      ...(hits.length ? [] : [h("p", { class: "muted small" }, sidebar.sessions.length ? "No saved session matches." : "No saved sessions yet.")]),
    );
  };
  search.addEventListener("input", drawSessions);
  drawSessions();
  return h(
    "div",
    { class: "slot-body" },
    h("button", { class: "pane-close", title: "Close this empty pane", onclick: () => tabs.removeSlot(slot) }, icon("x", 13)),
    h("h3", {}, "What should open here?"),
    open.length
      ? h(
          "section",
          {},
          h("h4", {}, "Move an open session here"),
          ...open.map((p) =>
            item(p.kind === "ssh" ? "remote" : p.kind === "serial" ? "serial" : "terminal", p.tab.customTitle ?? p.title, p.status === "connected" ? "open" : p.status, () => tabs.movePane(p, slot)),
          ),
        )
      : null,
    h(
      "section",
      {},
      h("h4", {}, "New terminal on this PC"),
      ...sidebar.shells.map((sh) => item("terminal", sh.label, "", () => pick(() => tabs.openLocal(sh.id, sh.label)))),
      item("serial", "Serial console...", "", () => pick(() => sidebar.quickSerial())),
    ),
    h("section", {}, h("h4", {}, "Saved session"), search, list),
    h("p", { class: "muted small" }, "You can also double-click a session in the Sessions panel: it opens in this pane."),
  );
};

/** Right-click (or long-press) on +: every terminal and saved session. */
function newMenu(e: MouseEvent) {
  showMenu(e, [
    ...sidebar.shells.map((sh) => ({ label: sh.label, action: () => tabs.openLocal(sh.id, sh.label, "newtab") })),
    { label: "Serial console...", action: () => sidebar.quickSerial() },
    ...sidebar.sessions
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 30)
      .map((s) => ({ label: `Session: ${s.name}`, action: () => sidebar.connectSession(s, "newtab") })),
  ]);
}

// Runs once per app start, after the first unlock, if no tab is open yet.
let startupDone = false;
async function runStartup() {
  if (startupDone) return;
  startupDone = true;
  const s = tabs.settings;
  if (s.startMaximized && !(await appWindow.isMaximized().catch(() => true))) void appWindow.toggleMaximize();
  if (tabs.tabs.length) return;
  if (s.startupAction === "shell") {
    const sh = pickShell(s.startupShell);
    if (!sh) return;
    void tabs.openLocal(sh.id, sh.label);
  } else if (s.startupAction === "workspace") {
    const w = (await api.workspacesList().catch(() => [])).find((x) => x.id === s.startupWorkspace);
    if (!w) return toast("The startup workspace no longer exists. Pick another one in Settings.", "error");
    openWorkspace(w);
    return;
  } else if (s.startupAction === "session") {
    const ses = sidebar.sessions.find((x) => x.id === s.startupSession);
    if (!ses) return toast("The startup session no longer exists. Pick another one in Settings.", "error");
    if (ses.kind === "ssh") void tabs.openSsh(ses);
    else if (ses.kind === "serial") {
      void tabs.openSerial(ses.serial, ses.name, "tab", ses);
      return; // a serial port can only be open once, so no extra panes
    } else {
      const sh = pickShell(ses.shell);
      if (!sh) return;
      void tabs.openLocal(sh.id, ses.name);
    }
  } else return;
  // Panes are placed synchronously; the connections finish in the background.
  if (s.startupPanes === 2) tabs.splitFocused("h");
  else if (s.startupPanes === 4) tabs.splitGrid();
}
$("btn-new-local").addEventListener("click", () => void newLocal());
$("btn-new-local").addEventListener("contextmenu", (e) => newMenu(e));
$("btn-split-h").addEventListener("click", () => void layout("h"));
$("btn-split-v").addEventListener("click", () => void layout("v"));
$("btn-grid").addEventListener("click", () => void layout("grid"));

/** Toolbar layouts: only split a tab that has a single pane. */
async function layout(kind: "h" | "v" | "grid") {
  if (!tabs.focusedPane) {
    await newLocal();
    if (kind === "grid") tabs.layout("grid");
    else if (tabs.focusedPane) tabs.layout(kind);
    return;
  }
  tabs.layout(kind);
}

async function quickConnect() {
  const value = await promptDialog("Quick SSH connect", "SSH destination (user@host:port)", {
    hint: "Port 22 is the default. Use brackets for IPv6. This does not save a session; trusted host keys are saved as usual.",
    okLabel: "Connect without saving",
    validate: (v) => parseQuickConnect(v) ? null : "Enter a valid user@host or user@host:port.",
  });
  if (value === null || !$('lock').classList.contains('hidden')) return;
  const target = parseQuickConnect(value);
  if (target) { leavePage(); await tabs.openSsh(quickSession(target)); }
}

/** Save the current desktop's tabs as a workspace (asks before replacing one). */
async function saveWorkspace() {
  const roots = tabs.snapshotDesk();
  if (!roots.length) return toast("Open the sessions you want on this desktop first.", "info");
  const desk = tabs.desks.find((d) => d.id === tabs.desk)!;
  const suggested = desk.workspace ?? (/^Desktop \d+$/.test(desk.name) ? "" : desk.name);
  const name = await promptDialog("Save desktop as a workspace", "Workspace name", {
    value: suggested,
    okLabel: "Save",
    hint: `Its ${roots.length === 1 ? "tab" : `${roots.length} tabs`} and their sessions. Opening the workspace connects them all. Only session names and layouts are stored.`,
  });
  if (name === null || !$("lock").classList.contains("hidden")) return;
  try {
    const save = (replace: boolean) => api.workspaceSave(name, roots, replace);
    try {
      await save(false);
    } catch (e) {
      if (!/already exists/.test(messageOf(e))) throw e;
      if (!(await confirmDialog("Replace workspace?", `Replace the saved "${name.trim()}" with this desktop's tabs?`, "Replace"))) return;
      await save(true);
    }
    tabs.renameDesk(desk.id, name);
    desk.workspace = desk.name;
    toast(`Workspace "${desk.name}" saved.`, "ok");
  } catch (e) {
    toast(messageOf(e), "error");
  }
}

function openWorkspace(w: Workspace) {
  leavePage();
  tabs.openWorkspace(w.name, workspaceTabs(w), sidebar.sessions);
}

/** The desktop switcher at the start of the tab bar shows the current desktop. */
function showDesk() {
  const b = $("btn-workspace");
  const d = tabs.desks.find((x) => x.id === tabs.desk);
  b.querySelector<HTMLElement>(".ws-dot")!.style.background = d && (tabs.desks.length > 1 || d.workspace) ? workspaceColour(d.name) : "";
  b.querySelector(".ws-name")!.textContent = d?.name ?? "Desktop 1";
  b.classList.toggle("none", tabs.desks.length < 2 && !d?.workspace);
}
tabs.onDeskChange = showDesk;
const taskView = () =>
  openTaskView(tabs, {
    workspaces: () => api.workspacesList(),
    open: openWorkspace,
    save: () => saveWorkspace(),
    remove: async (w) => {
      if (!(await confirmDialog("Delete workspace?", `Delete the saved "${w.name}"? Its sessions are kept, and open tabs stay open.`, "Delete", { danger: true }))) return false;
      await api.workspaceDelete(w.id);
      return true;
    },
  });
$("btn-workspace").addEventListener("click", () => taskView());

// The palette uses existing terminal actions and the ephemeral SSH command.
function commandPalette() {
  if (isModalOpen() || !$('lock').classList.contains('hidden')) return;
  const C = "Commands";
  const actions: PaletteAction[] = [
    { group: C, icon: "terminal", keys: "newTab", label: "New terminal", run: () => newLocal() },
    { group: C, icon: "remote", label: "Quick SSH connect", run: () => quickConnect() },
    { group: C, icon: "serial", label: "Serial console", run: () => sidebar.quickSerial() },
    { group: C, icon: "split-h", keys: "splitH", label: "Split side by side", run: () => layout("h") },
    { group: C, icon: "split-v", keys: "splitV", label: "Split top and bottom", run: () => layout("v") },
    { group: C, icon: "grid", keys: "grid", label: "Split into four panes", run: () => layout("grid") },
    { group: C, icon: "keyboard", label: tabs.broadcastActive ? "Disarm broadcast input" : "Broadcast input", run: () => tabs.configureBroadcast() },
    { group: C, icon: "grid", keys: "taskView", label: "Show all desktops", run: () => taskView() },
    { group: C, icon: "plus", label: "New desktop", run: () => tabs.newDesk() },
    { group: C, icon: "folder-plus", label: "Save this desktop as a workspace", run: () => saveWorkspace() },
    { group: C, icon: "folder", label: "Workspaces", run: () => taskView() },
    { group: C, icon: "chevron-right", keys: "nextTab", label: "Next tab", run: () => tabs.cycle(1) },
    { group: C, icon: "chevron-right", flip: true, keys: "prevTab", label: "Previous tab", run: () => tabs.cycle(-1) },
    { group: C, icon: "lock", label: "Lock the vault", run: () => lockNow("Locked.") },
    { group: "Go to", icon: "sessions", label: "Sessions", run: () => showPanel("sessions") },
    { group: "Go to", icon: "macros", label: "Macros", run: () => showPanel("macros") },
    { group: "Go to", icon: "folder", label: "SFTP", run: () => showPanel("sftp") },
    { group: "Go to", icon: "settings", label: "Settings", run: () => openSettings() },
  ];
  if (tabs.focusedPane) {
    const P = "This tab";
    actions.push({ group: P, icon: "terminal", keys: "find", label: "Find in terminal", run: () => { leavePage(); tabs.openFind(); } });
    actions.push({ group: P, icon: "chevron-right", keys: "nextPane", label: "Next pane", run: () => { leavePage(); tabs.cyclePane(1); } }, { group: P, icon: "chevron-right", flip: true, keys: "prevPane", label: "Previous pane", run: () => { leavePage(); tabs.cyclePane(-1); } });
    for (const pane of tabs.allPanes().filter((p) => p.tab === tabs.active && !p.disposed)) {
      actions.push({ group: P, icon: "terminal", label: `Focus pane: ${pane.title}`, detail: `Pane ${pane.uid}`, run: () => { leavePage(); tabs.focus(pane); pane.term.focus(); } });
    }
  }
  for (const session of [...sidebar.sessions].sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || a.name.localeCompare(b.name))) {
    const where = session.kind === "ssh" ? `${session.user ? session.user + "@" : ""}${session.host}` : session.kind === "serial" ? "Serial console" : "This PC";
    actions.push({
      group: "Connect to a session",
      icon: session.kind === "ssh" ? "remote" : session.kind === "serial" ? "serial" : "terminal",
      label: session.name,
      detail: [where, session.environment, ...(session.tags ?? [])].filter(Boolean).join(" · "),
      run: () => sidebar.connectSession(session),
    });
  }
  void openPalette(actions).catch((e) => toast(messageOf(e), "error"));
}
$("btn-palette").addEventListener("click", commandPalette);

// ------------------------------------------------------------------ shortcuts & activity

window.addEventListener("keydown", (e) => {
  if (isModalOpen() || !$("lock").classList.contains("hidden")) return;
  const act = actionFor(e, "app");
  if (act === "palette") (e.preventDefault(), commandPalette());
  else if (act === "newTab") (e.preventDefault(), void newLocal());
  else if (act === "splitH") (e.preventDefault(), void layout("h"));
  else if (act === "splitV") (e.preventDefault(), void layout("v"));
  else if (act === "grid") (e.preventDefault(), void layout("grid"));
  else if (act === "closePane") (e.preventDefault(), tabs.focusedPane && void tabs.closePane(tabs.focusedPane));
  else if (act === "nextPane" || act === "prevPane") (e.preventDefault(), tabs.cyclePane(act === "prevPane" ? -1 : 1));
  else if (act === "nextTab" || act === "prevTab") (e.preventDefault(), tabs.cycle(act === "prevTab" ? -1 : 1));
  else if (act === "nextDesk" || act === "prevDesk") (e.preventDefault(), tabs.stepDesk(act === "prevDesk" ? -1 : 1));
  else if (act === "taskView") (e.preventDefault(), taskView());
  else if (e.key === "Escape" && runner.busy) runner.stop("stopped with Esc");
});

let lastTouch = 0;
const activity = () => {
  const now = Date.now();
  if (now - lastTouch > 15_000) {
    lastTouch = now;
    api.touch().catch(() => {});
  }
};
for (const ev of ["keydown", "mousedown", "wheel"]) window.addEventListener(ev, activity, { capture: true, passive: true });

// Interface sounds: a soft tick for buttons, tabs and menu items.
document.addEventListener(
  "click",
  (e) => {
    const t = e.target as HTMLElement;
    if (t.closest(".xterm")) return;
    if (t.closest("input.switch, input[type=checkbox]")) return play("toggle");
    if (t.closest("button, .tab, .row.item, .folder-row, .menu-item, .theme-card, .slot-item, .welcome-card, .set-nav-item")) play("click");
  },
  true,
);

// Lock when the window is minimised (Settings > Security).
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && tabs.settings?.lockOnMinimize && $("lock").classList.contains("hidden")) void lockNow("Locked when minimised.");
});

// Block the webview's own context menu / reload shortcuts in release builds.
window.addEventListener("contextmenu", (e) => {
  if (!(e.target as HTMLElement).closest("input,textarea")) e.preventDefault();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "F5" || (e.ctrlKey && e.code === "KeyR")) e.preventDefault();
}, true);

// Post-connect macros.
sidebar.onReload = () => {
  renderWelcome();
  tabs.refreshSlots();
  renderRailButtons($("rail-custom"), sidebar.sessions, (ses) => sidebar.connectSession(ses, "newtab"), (ev, ses) =>
    showMenu(ev, [
      { label: "Open", action: () => sidebar.connectSession(ses, "newtab") },
      { label: "Edit...", action: () => void sidebar.edit(ses) },
      { label: "Remove from the rail", action: () => void setRail(ses, false) },
    ]),
  );
};

async function setRail(ses: RedactedSession, rail: boolean) {
  try {
    await api.sessionSave({ ...ses, rail }, null, false);
    await sidebar.reload();
  } catch (e) {
    toast(messageOf(e), "error");
  }
}

// Developer mode: paste a command, get a rail button and/or a start-up action.
$("btn-dev-add").addEventListener("click", async () => {
  const a = await devAddDialog(sidebar.shells, tabs.settings?.defaultShell || sidebar.shells[0]?.id || "");
  if (!a) return;
  try {
    const base = { id: "", folder: "Developer", kind: "local" as const, host: "", port: 22, user: "", auth: "auto" as const, keyPath: "", postConnectMacro: null };
    const id = await api.sessionSave(
      { ...base, name: a.name, shell: a.shell, serial: { port: "", baud: 9600, dataBits: 8, parity: "none", stopBits: 1, flow: "none" }, startupScript: a.script, startupEnabled: true, startupDir: "", rail: a.rail },
      null,
      false,
    );
    if (a.startup) applySettings(await api.settingsSave({ ...(await api.settingsGet()), startupAction: "session", startupSession: id }));
    await sidebar.reload();
    toast(a.rail ? `Added "${a.name}" to the rail.` : `"${a.name}" will run when Siakap starts.`, "ok");
    if (!(tabs.settings?.startupMacrosEnabled ?? true)) toast("Sessions' startup commands are turned off in Settings > Macros, so it won't type anything yet.", "info", 6000);
  } catch (e) {
    toast(messageOf(e), "error");
  }
});

/** The command that changes folder, quoted for the shell the pane runs. */
function cdCommand(pane: Pane, dir: string): string {
  if (/[\r\n\0]/.test(dir)) throw new Error("The startup folder must be a single path.");
  const shell = pane.kind === "local" ? (pane.shellId ?? "") : "";
  if (shell === "cmd") {
    if (dir.includes('"')) throw new Error("Invalid startup folder.");
    return `cd /d "${dir}"`;
  }
  if (shell === "pwsh" || shell === "powershell") return `Set-Location -LiteralPath '${dir.replaceAll("'", "''")}'`;
  return `cd -- '${dir.replaceAll("'", "'\\''")}'`;
}

// Startup commands: once the session shows a ready prompt, type its startup
// commands (local and SSH sessions, like the Siakap plugin).
tabs.onConnected = async (pane) => {
  const ses = pane.session;
  if (!ses || pane.kind === "serial" || !tabs.settings.startupMacrosEnabled) return;
  let script = ses.startupEnabled !== false ? ses.startupScript ?? "" : "";
  const dir = ses.startupEnabled !== false ? (ses.startupDir ?? "").trim() : "";
  if (!script.trim() && !dir && ses.postConnectMacro) {
    script = sidebar.macros.find((x) => x.id === ses.postConnectMacro)?.script ?? ""; // older sessions
  }
  if (!script.trim() && !dir) return;
  const valid = tabs.captureConnection(pane);
  if (!valid) return;
  const ok = await tabs.waitForPrompt(pane, tabs.settings.startupTimeoutMs || 10000, valid);
  // Recheck even after a successful prompt: the vault or connection may have changed.
  if (!valid() || !tabs.settings.startupMacrosEnabled) return;
  if (!ok) return toast(`Startup commands for "${ses.name}" were skipped: no ready prompt was detected.`, "error");
  try {
    if (dir) script = `${cdCommand(pane, dir)}\n${script}`;
  } catch (e) {
    return toast(messageOf(e), "error");
  }
  // One macro runs at a time: a workspace connects several sessions at once, so wait our turn
  // (run() marks itself busy before its first await, so two waiters can't both start).
  while (runner.busy) {
    await new Promise((r) => setTimeout(r, 200));
    if (!valid() || !tabs.settings.startupMacrosEnabled) return;
  }
  await runner.run({ name: `Startup: ${ses.name}`, script }, pane, { quiet: true });
};

// Security key plugged in / removed / moved to WSL and back (the backend
// only sends these while unlocked and with the notice setting on).
void listen<{ event: { kind: string }; title: string; text: string }>("security-key", (e) => {
  const k = e.payload.event.kind;
  keyNotice(e.payload.title, e.payload.text, k === "removed" ? "info" : "ok");
});

function keyNotice(title: string, text: string, kind: "ok" | "info") {
  const t = h("div", { class: `toast key-toast ${kind}` }, h("span", { class: "key-toast-icon" }, icon("key", 18)), h("div", {}, h("strong", {}, title), h("div", { class: "small" }, text)));
  $("toasts").append(t);
  setTimeout(() => t.remove(), 6000);
}

// The key wants a touch (something in WSL is waiting for it).
function touchToast(message: string) {
  document.querySelectorAll(".key-toast.touch").forEach((t) => t.remove());
  const t = h(
    "div",
    { class: "toast key-toast ok touch", role: "alert" },
    h("span", { class: "key-toast-icon touch-key" }, icon("key", 18)),
    h("div", {}, h("strong", {}, "Touch your security key"), h("div", { class: "small" }, message)),
  );
  $("toasts").append(t);
  setTimeout(() => t.remove(), 15000);
}
void listen<{ kind: string; message: string }>("security-key-touch", (e) => touchToast(e.payload.message));
void listen<string>("security-key-touch-unavailable", (e) => keyNotice("Touch alerts for WSL are off", e.payload, "info"));

// After the laptop wakes: a key usbipd calls "attached" that WSL can't use.
function wakeToast(title: string, check: WslCheck) {
  const fix = h("button", { type: "button", "data-f": "key-fix", onclick: () => (t.remove(), $("btn-security-key").click()) }, "Open Key");
  const t = h(
    "div",
    { class: "toast key-toast info" },
    h("span", { class: "key-toast-icon" }, icon("key", 18)),
    h("div", {}, h("strong", {}, title), h("div", { class: "small" }, check.message), h("div", { class: "key-toast-actions" }, fix)),
  );
  $("toasts").append(t);
  setTimeout(() => t.remove(), 30000);
}
void listen<{ title: string; check: WslCheck }>("security-key-stale", (e) => wakeToast(e.payload.title, e.payload.check));

void listen("vault-locked", () => showLock(lockMode(), passwordless ? "" : "Locked after inactivity."));

// ------------------------------------------------------------------ boot

preloadLook();
void showSplash();
screensaver.canStart = () => {
  const ok = $("lock").classList.contains("hidden") && !isModalOpen() && !tourRunning() && document.visibilityState === "visible";
  if (ok) tabs.disarmBroadcast();
  return ok;
};

(async () => {
  try {
    const st = await refreshVaultStatus();
    newInstall = !st.exists;
    if (st.unlocked) await onUnlocked();
    else if (st.exists && st.remembered) {
      // The user turned off "ask for the master password when Siakap opens".
      try {
        await api.vaultUnlockRemembered();
        await onUnlocked();
      } catch (e) {
        await refreshVaultStatus().catch(() => {});
        showLock(lockMode(), messageOf(e));
      }
    } else showLock(st.exists ? "unlock" : "create");
  } catch (e) {
    showLock("unlock", messageOf(e));
  }
  showPanel("sessions");
})();
