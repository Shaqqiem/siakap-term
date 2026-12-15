import { BroadcastPanel } from "./broadcast-ui";
import { validWorkspace, type WorkspaceNode } from "./workspace";
import { sessionColor } from "./sessionorg";
import { ConnectionAttempt } from "./connection";
import { ConnectionScope, cycleIndex, PromptWaits } from "./workflow";
// Tabs, each holding a binary split tree of terminal panes.
import { actionFor } from "./keys";
import { icon, type IconName } from "./icons";
import { kapi } from "./companion";
import { localWhere } from "./platform";
import { record } from "./diag";
import { loader } from "./loader";
import { Terminal, type FontWeight, type ITheme } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import "@xterm/xterm/css/xterm.css";

import { api, b64ToBytes, Channel, errorOf, messageOf, type ForwardStatus, type KbdRequest, type SshNotice, type RedactedSession, type SerialConfig, type Settings, type TermOut } from "./api";
import { serialSummary } from "./serial";
import { DEFAULT_PALETTE, xtermTheme } from "./themes";
import { KeywordHighlighter } from "./keywords";
import { play } from "./sound";
import { attachTouch } from "./touch";
import { aggregate, TabCommandStatus } from "./status";
import { $, alertDialog, fill, confirmDialog, field, h, isModalOpen, modal, promptDialog, showMenu, toast, type MenuEntry } from "./ui";

export type PaneStatus = "connecting" | "connected" | "closed";

/** The icon on a tab: how this pane connects (SSH, serial) or which shell it runs. */
export function kindOf(p: { kind: string; shellId?: string }): { icon: IconName; label: string } {
  if (p.kind === "ssh") return { icon: "remote", label: "SSH" };
  if (p.kind === "serial") return { icon: "serial", label: "Serial" };
  const id = p.shellId ?? "";
  if (id.startsWith("wsl")) return { icon: "wsl", label: "WSL" };
  if (id === "pwsh" || id === "powershell") return { icon: "powershell", label: "PowerShell" };
  if (id === "cmd") return { icon: "cmd", label: "Command Prompt" };
  return { icon: "terminal", label: "Terminal" };
}

export interface Pane {
  uid: number;
  attempt: ConnectionAttempt;
  retryTimer?: number;
  /** Find in the scrollback (Ctrl+Shift+F). */
  search?: SearchAddon;
  findBar?: HTMLElement;
  /** Port forwards started with this SSH connection. */
  forwards?: ForwardStatus[];
  termId: number | null;
  term: Terminal;
  fit: FitAddon;
  el: HTMLElement;
  kind: "local" | "ssh" | "serial";
  title: string;
  shellId?: string;
  session?: RedactedSession;
  serial?: SerialConfig;
  status: PaneStatus;
  tab: Tab;
  disposed: boolean;
  /** Command status for the tab dot (null when switched off). */
  cmd: TabCommandStatus | null;
  /** Last ~4 KB of output with escape codes removed (used to spot a prompt). */
  tail: string;
  decoder: TextDecoder;
  keywords?: KeywordHighlighter;
  /** Input typed before the backend returned the terminal id. */
  pending: string[];
  /** Zoom: points added to (or taken from) the font size in Settings. */
  zoom?: number;
  /** Reconnect in place after the connection ended (R key). */
  reconnect?: () => void;
  /** When the running command started (for the finish chime). */
  cmdStart?: number;
  /** Automatic reconnect attempts since the last successful connection. */
  retries?: number;
  /** Title set by the program running in the pane (OSC 0/2). */
  programTitle?: string;
  /** File this pane's output is being logged to. */
  logPath?: string;
  /** Size last given to the shell or server ("cols x rows"). */
  sentSize?: string;
  /** SSH cipher negotiated for this connection. */
  cipher?: string;
  /** When the terminal connected (for the status bar's uptime). */
  connectedAt?: number;
  /** Last measured SSH round trip in ms (null: no reply). */
  rtt?: number | null;
}

/** Turn low-level errors into something a non-technical colleague can act on. */
export function friendlyError(kind: Pane["kind"], raw: string, target = ""): string {
  const m = raw.toLowerCase();
  const has = (...xs: string[]) => xs.some((x) => m.includes(x));
  let nice = "";
  if (kind === "serial") {
    if (has("in use", "access is denied", "busy")) nice = `${target} is already open in another program (PuTTY, MobaXterm or another tab). Close it there and try again.`;
    else if (has("not find", "no such file", "not found", "os error 2")) nice = `${target} isn't there. Check the console cable is plugged in, or pick a different port.`;
  } else if (has("refused", "os error 111", "10061")) nice = `${target} refused the connection. Check the address and port, and that the server is running SSH.`;
  else if (has("timed out", "timeout", "10060")) nice = `${target} didn't answer. Check the address, your network or VPN, and that the device is switched on.`;
  else if (has("lookup", "no such host", "name or service not known", "11001", "nodename nor servname")) nice = `Couldn't find a server called ${target}. Check the spelling of the address.`;
  else if (has("unreachable", "10051", "10065")) nice = `This PC can't reach ${target}. Are you connected to the right network or VPN?`;
  else if (has("authentication failed", "password was rejected")) nice = "Sign-in failed: wrong username or password, or the server doesn't accept this sign-in method.";
  else if (has("reset by peer", "10054", "broken pipe")) nice = `The connection to ${target} was dropped.`;
  return nice ? `${nice}\n(Details: ${raw})` : raw;
}

/** An empty pane made by Split: it shows a picker until something opens in it. */
export interface Slot {
  type: "slot";
  id: number;
  el: HTMLElement;
  tab: Tab;
}
type SplitNode = { type: "leaf"; pane: Pane } | Slot | { type: "split"; dir: "h" | "v"; ratio: number; a: SplitNode; b: SplitNode };

/** Tabs already drawn once (only new tabs animate in). */
const shownTabs = new WeakSet<object>();

export interface Tab {
  uid: number;
  root: SplitNode;
  focused: Pane;
  el: HTMLElement;
  tabEl: HTMLElement;
  /** Name set with "Rename tab" (otherwise the focused pane's title). */
  customTitle?: string;
  /** A bell rang while the tab was in the background. */
  bell?: boolean;
  /** Which desktop (`Desk.id`) the tab is on. */
  desk: number;
}

/** A virtual desktop: its own set of tabs, like Windows' Task View desktops. */
export interface Desk {
  id: number;
  name: string;
  /** The tab last shown on it. */
  last?: Tab;
  /** Opened from (or saved as) this workspace: Save updates it. */
  workspace?: string;
}

/** A non-terminal tab, such as Settings. */
export interface Page {
  id: string;
  title: string;
  icon: string;
  el: HTMLElement;
}

/** Where a new pane goes: "tab" fills an empty pane of the active tab, else a new tab. */
export type Where = "tab" | "newtab" | "h" | "v";

/** Most panes one tab can hold. */
export const MAX_PANES = 4;

type Listener<T> = (v: T) => void;

let uidSeq = 1;

function slotsOf(n: SplitNode): Slot[] {
  return n.type === "slot" ? [n] : n.type === "leaf" ? [] : [...slotsOf(n.a), ...slotsOf(n.b)];
}

/** Panes plus empty slots: what counts toward MAX_PANES. */
function cellsOf(n: SplitNode): number {
  return n.type === "split" ? cellsOf(n.a) + cellsOf(n.b) : 1;
}

function firstPane(n: SplitNode): Pane | null {
  return n.type === "leaf" ? n.pane : n.type === "slot" ? null : (firstPane(n.a) ?? firstPane(n.b));
}

/** Replace one node (by identity) in the tree. */
function replaceNode(n: SplitNode, target: SplitNode, by: SplitNode): SplitNode {
  if (n === target) return by;
  if (n.type !== "split") return n;
  return { ...n, a: replaceNode(n.a, target, by), b: replaceNode(n.b, target, by) };
}

/** Remove the nodes matching `drop`, collapsing their parent splits. */
function removeNode(n: SplitNode, drop: (x: SplitNode) => boolean): SplitNode | null {
  if (n.type !== "split") return drop(n) ? null : n;
  const a = removeNode(n.a, drop);
  const b = removeNode(n.b, drop);
  if (!a) return b;
  if (!b) return a;
  return { ...n, a, b };
}

function leafOf(n: SplitNode, pane: Pane): SplitNode | null {
  if (n.type === "leaf") return n.pane === pane ? n : null;
  if (n.type === "slot") return null;
  return leafOf(n.a, pane) ?? leafOf(n.b, pane);
}

function panesOf(n: SplitNode): Pane[] {
  return n.type === "leaf" ? [n.pane] : n.type === "slot" ? [] : [...panesOf(n.a), ...panesOf(n.b)];
}

export class TabManager {
  /** Every tab on every desktop; the tab bar shows the current desktop's. */
  tabs: Tab[] = [];
  active: Tab | null = null;
  desks: Desk[] = [{ id: 1, name: "Desktop 1" }];
  desk = 1;
  /** Set by main.ts: the current desktop or the list of desktops changed. */
  onDeskChange: () => void = () => {};
  settings!: Settings;
  private vaultLocked = false;
  private connectionScope = new ConnectionScope();
  /** Macro and screensaver state are provided by the application controller. */
  broadcastAvailable: () => boolean = () => false;
  private broadcast = new BroadcastPanel(
    () => this.active && !this.activePage && !this.vaultLocked ? panesOf(this.active.root) : [],
    () => !this.vaultLocked && !this.activePage && this.broadcastAvailable(),
    () => { const p = this.focusedPane; if (p && !p.disposed) p.term.focus(); },
  );

  get broadcastActive() { return this.broadcast.active; }
  configureBroadcast() { return this.broadcast.configure(); }
  disarmBroadcast() { this.broadcast.disarm(); }


  get isVaultLocked(): boolean { return this.vaultLocked; }

  setVaultLocked(locked: boolean) {
    this.vaultLocked = locked;
    if (!locked) return;
    this.connectionScope.invalidate();
    this.promptWaiters.cancelAll();
    this.disarmBroadcast();
    for (const pane of this.allPanes()) {
      this.clearRetry(pane);
      if (pane.status === "connecting") this.failPane(pane, "Connection cancelled because the vault locked.");
    }
    this.renderTabs();
  }
  private focusListeners: Listener<Pane | null>[] = [];
  private closeListeners: Listener<Pane>[] = [];
  onConnected: (pane: Pane) => void = () => {};

  constructor(private workspace = $("workspace"), private tabbar = $("tabs")) {}

  // ------------------------------------------------------------ page tabs (Settings)

  /** Non-terminal tabs, such as Settings. */
  pages: Page[] = [];
  activePage: Page | null = null;
  /** Called when the page in front changes (null: a terminal tab is in front). */
  onPageChange: (p: Page | null) => void = () => {};

  /** Open (or switch to) a page tab. `build` runs only when it's created. */
  openPage(id: string, title: string, iconName: string, build: () => HTMLElement): Page {
    let p = this.pages.find((x) => x.id === id);
    if (!p) {
      p = { id, title, icon: iconName, el: h("div", { class: "page-content", "data-page": id }) };
      p.el.append(build());
      this.pages.push(p);
      this.workspace.append(p.el);
    }
    this.activatePage(p);
    return p;
  }

  activatePage(p: Page) {
    this.disarmBroadcast();
    this.activePage = p;
    for (const t of this.tabs) t.el.classList.add("hidden");
    for (const x of this.pages) x.el.classList.toggle("hidden", x !== p);
    $("empty").classList.add("hidden");
    this.renderTabs();
    this.onPageChange(p);
  }

  /** Asked before a page tab is closed from its tab; false keeps it open. */
  beforePageClose: (p: Page) => Promise<boolean> = async () => true;

  requestClosePage(p: Page) {
    void this.beforePageClose(p).then((ok) => ok && this.pages.includes(p) && this.closePage(p));
  }

  closePage(p: Page) {
    p.el.remove();
    this.pages = this.pages.filter((x) => x !== p);
    if (this.activePage !== p) return this.renderTabs();
    // activate() clears activePage itself and tells onPageChange (the full-page layout ends).
    if (this.active) return this.activate(this.active);
    this.activePage = null;
    if (this.pages.length) this.activatePage(this.pages[this.pages.length - 1]);
    else {
      $("empty").classList.toggle("hidden", this.deskTabs().length > 0);
      this.renderTabs();
      this.onPageChange(null);
    }
  }

  onFocus(l: Listener<Pane | null>) {
    this.focusListeners.push(l);
  }
  private connectedListeners: Listener<Pane>[] = [];
  /** A pane finished connecting. */
  onPaneConnected(l: Listener<Pane>) {
    this.connectedListeners.push(l);
  }
  onPaneClosed(l: Listener<Pane>) {
    this.closeListeners.push(l);
  }
  get focusedPane(): Pane | null {
    return this.active?.focused ?? null;
  }
  allPanes(): Pane[] {
    return this.tabs.flatMap((t) => panesOf(t.root));
  }

  private emitFocus() {
    const p = this.focusedPane;
    this.focusListeners.forEach((l) => l(p));
  }

  theme(): ITheme {
    return xtermTheme(this.settings);
  }

  /** xterm options that come from Settings. */
  private termOptions(s: Settings) {
    return {
      fontFamily: s.fontFamily,
      fontSize: s.fontSize,
      scrollback: s.scrollback,
      theme: this.theme(),
      cursorStyle: s.cursorStyle ?? "block",
      cursorBlink: s.cursorBlink ?? true,
      lineHeight: Math.min(2, Math.max(1, (s.lineHeight || 100) / 100)),
      minimumContrastRatio: s.minContrast ? 4.5 : 1,
      wordSeparator: s.wordSeparators ?? " ()[]{}',\"`",
      fontWeight: (s.fontWeight === "300" || s.fontWeight === "500" ? Number(s.fontWeight) : (s.fontWeight ?? "normal")) as FontWeight,
      fontWeightBold: "bold" as FontWeight,
      letterSpacing: s.letterSpacing ?? 0,
      drawBoldTextInBrightColors: s.boldIsBright ?? true,
      cursorInactiveStyle: s.cursorInactive ?? "outline",
      scrollSensitivity: s.scrollSpeed ?? 1,
      scrollOnUserInput: s.scrollOnInput ?? true,
      tabStopWidth: s.tabStopWidth ?? 8,
    } as const;
  }

  applySettings(s: Settings) {
    this.settings = s;
    for (const p of this.allPanes()) {
      if (!s.tabStatus) p.cmd = null;
      else if (!p.cmd) this.attachStatus(p);
      else p.cmd.fallback = s.tabStatusFallback;
      Object.assign(p.term.options, this.termOptions(s));
      if (p.zoom) p.term.options.fontSize = Math.min(72, Math.max(6, s.fontSize + p.zoom));
      this.refit(p);
      p.keywords?.schedule();
    }
  }

  private keywordColours() {
    const s = this.settings;
    if (!s?.highlightKeywords) return null;
    const pal = s.palette?.length === 16 ? s.palette : DEFAULT_PALETTE;
    return { good: pal[10], bad: pal[9], warn: pal[11] };
  }

  // ------------------------------------------------------------ command status & prompts

  private promptWaiters = new PromptWaits<Pane>();
  private clearTimers = new Map<Pane, number>();

  private attachStatus(pane: Pane) {
    if (!this.settings?.tabStatus) return;
    pane.cmd = new TabCommandStatus((state) => {
      // Chime when work finishes (long enough to have been waited for).
      if (state === "running") pane.cmdStart = Date.now();
      if (pane.tab === this.active && (state === "running" || state === "success" || state === "error")) kapi({ e: state === "running" ? "running" : state === "success" ? "ok" : "fail" });
      if ((state === "success" || state === "error") && pane.cmdStart) {
        const secs = (Date.now() - pane.cmdStart) / 1000;
        pane.cmdStart = undefined;
        if (secs >= (this.settings?.chimeMinSecs ?? 5)) play(state === "success" ? "chime" : "fail");
      }
      // A command finished in a tab you're not looking at.
      if ((state === "success" || state === "error") && this.settings?.notifyBackground && (pane.tab !== this.active || this.activePage)) {
        const name = pane.tab.customTitle ?? pane.title;
        toast(state === "success" ? `Command finished in "${name}".` : `Command failed in "${name}".`, state === "success" ? "ok" : "error", 5000);
      }
      // On the tab you're looking at, show the result briefly; background tabs keep it until opened.
      if ((state === "success" || state === "error") && this.active === pane.tab) {
        window.clearTimeout(this.clearTimers.get(pane));
        this.clearTimers.set(pane, window.setTimeout(() => pane.cmd?.clearNotification(), 4000));
      }
      this.scheduleTabs();
    }, this.settings.tabStatusFallback);
  }

  /** Called for text a macro sends, so the tab dot also tracks macro commands. */
  noteInput(pane: Pane, text: string) {
    pane.cmd?.input(text);
  }

  private observeOutput(pane: Pane, text: string) {
    if (!text) return;
    pane.cmd?.output(text);
    // eslint-disable-next-line no-control-regex
    const clean = text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "").replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "");
    pane.tail = (pane.tail + clean).slice(-4096);
    this.promptWaiters.notify(pane);
  }

  /** Capture the target before any async review, clipboard read or prompt wait. */
  captureConnection(pane: Pane, allowConnecting = false): (() => boolean) | null {
    if (this.vaultLocked) return null;
    const valid = this.connectionScope.capture(pane, allowConnecting);
    return valid ? () => !this.vaultLocked && valid() : null;
  }

  /** Only a prompt belonging to the captured connection can release startup commands. */
  waitForPrompt(pane: Pane, timeoutMs: number, valid: () => boolean): Promise<boolean> {
    return this.promptWaiters.wait(pane, valid, timeoutMs);
  }

  private tabsTimer: number | null = null;
  private scheduleTabs() {
    if (this.tabsTimer !== null) return;
    this.tabsTimer = window.setTimeout(() => {
      this.tabsTimer = null;
      this.renderTabs();
    }, 40);
  }

  // ------------------------------------------------------------ pane creation

  private makePane(kind: Pane["kind"], title: string, tab: Tab | null): Pane {
    const s = this.settings;
    const term = new Terminal({
      ...this.termOptions(s),
      // Needed by the search highlights (xterm marks decorations as a "proposed" API:
      // it may change between versions; it grants nothing extra).
      allowProposedApi: true,
      macOptionIsMeta: true,
      // macOS: Option+click selects text even when a program (tmux, vim) uses the mouse.
      macOptionClickForcesSelection: true,
      rightClickSelectsWord: false,
      // Links printed by a program or server (OSC 8) are never opened: Siakap
      // makes no web requests. Show the address so it can be copied instead.
      linkHandler: { activate: (_e: MouseEvent, uri: string) => void showLink(uri), allowNonHttpProtocols: false },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    const search = new SearchAddon({ highlightLimit: 2000 });
    term.loadAddon(search);
    const el = h("div", { class: "pane" });
    const pane: Pane = { attempt: new ConnectionAttempt(), search, uid: uidSeq++, termId: null, term, fit, el, kind, title, status: "connecting", tab: tab as Tab, disposed: false, pending: [], cmd: null, tail: "", decoder: new TextDecoder() };
    this.attachStatus(pane);
    pane.keywords = new KeywordHighlighter(term, () => this.keywordColours());

    // The fit measures its parent's height, which with border-box includes the
    // pane's padding and border: a bare inner box keeps the last row on screen.
    const host = h("div", { class: "pane-term" });
    el.append(host);
    term.open(host);
    attachTouch({
      element: term.element!,
      focus: () => term.focus(),
      getFontSize: () => term.options.fontSize ?? 14,
      rowHeight: () => ((term.element?.querySelector(".xterm-screen") as HTMLElement | null)?.clientHeight ?? 0) / Math.max(1, term.rows),
      scrollLines: (n) => term.scrollLines(n),
      programScrolls: () => term.buffer.active.type === "alternate" || term.modes.mouseTrackingMode !== "none",
      setFontSize: (px) => {
        term.options.fontSize = px;
        pane.zoom = px - (this.settings?.fontSize ?? px);
        this.refit(pane);
      },
    });
    // Ctrl + mouse wheel zooms this terminal (a trackpad's small steps add up).
    let wheel = 0;
    el.addEventListener(
      "wheel",
      (e) => {
        if (!e.ctrlKey || e.altKey) return;
        e.preventDefault();
        e.stopPropagation();
        wheel += e.deltaMode === 0 ? e.deltaY : e.deltaY * 40;
        // One step per wheel notch (about 100); a trackpad's small steps add up.
        while (Math.abs(wheel) >= 100) {
          this.zoom(pane, wheel < 0 ? 1 : -1);
          wheel -= Math.sign(wheel) * 100;
        }
      },
      { capture: true, passive: false },
    );
    term.attachCustomKeyEventHandler((e) => this.keyHandler(pane, e));
    term.onData((d) => {
      if (pane.termId !== null && pane.status === "connected") {
        api.termWrite(pane.termId, d).catch(() => {});
        pane.cmd?.input(d);
      } else if (pane.status === "connecting") {
        // Output can arrive before the open call returns; keep keystrokes.
        if (pane.pending.length < 256) pane.pending.push(d);
      } else if (pane.status === "closed" && d === "\r") {
        this.closePane(pane);
      } else if (pane.status === "closed" && (d === "r" || d === "R") && pane.reconnect) {
        this.reconnectPane(pane);
      }
    });
    // Scrolled up to read: new output keeps the view where it is, and a
    // "Scroll down" button goes back to the bottom (which follows again).
    const down = h("button", { class: "scroll-down hidden", title: "Go to the newest output and follow it" }, icon("chevron-down"), "Scroll down");
    down.addEventListener("mousedown", (e) => e.preventDefault());
    down.addEventListener("click", () => {
      term.scrollToBottom();
      term.focus();
    });
    el.append(down);
    let unseen = false;
    const syncDown = () => {
      const b = term.buffer.active;
      const up = b.viewportY < b.baseY;
      if (!up) unseen = false;
      down.classList.toggle("hidden", !up);
      down.classList.toggle("new", up && unseen);
    };
    term.onScroll(syncDown);
    term.onWriteParsed(() => {
      const b = term.buffer.active;
      if (b.viewportY < b.baseY) unseen = true;
      syncDown();
    });
    term.onBell(() => this.bell(pane));
    term.onTitleChange((t) => {
      pane.programTitle = t.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 80) || undefined;
      if (this.settings?.programTitles) this.scheduleTabs();
    });
    term.onSelectionChange(() => {
      if (this.settings.copyOnSelect && term.hasSelection()) api.clipboardWrite(this.copyText(term.getSelection())).catch(() => {});
    });
    // Paste protection: intercept the browser paste before xterm sees it.
    el.addEventListener(
      "paste",
      (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        const text = e.clipboardData?.getData("text/plain") ?? "";
        void this.guardedPaste(pane, text);
      },
      true,
    );
    el.addEventListener("focusin", () => this.focus(pane));
    el.addEventListener("mousedown", () => this.focus(pane));
    el.addEventListener("contextmenu", (e) => this.paneMenu(pane, e), true);
    const closeBtn = h("button", { class: "pane-close", "aria-label": `Close ${pane.title} (pane ${pane.uid})`, title: "Close this pane (Ctrl+Shift+W)" }, icon("x", 13));
    closeBtn.addEventListener("mousedown", (e) => e.stopPropagation());
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      void this.closePane(pane);
    });
    el.append(closeBtn);
    new ResizeObserver(() => this.refit(pane)).observe(el);
    return pane;
  }

  /** Terminal bell: flash the pane; mark the tab if it isn't in front. */
  private bell(pane: Pane) {
    if (this.settings?.bell === "off") return;
    pane.el.classList.remove("bell");
    void pane.el.offsetWidth; // restart the animation
    pane.el.classList.add("bell");
    window.setTimeout(() => pane.el.classList.remove("bell"), 400);
    if (pane.tab !== this.active || this.activePage) {
      pane.tab.tabEl.classList.add("tab-bell");
      pane.tab.bell = true;
    }
  }

  /** Right-click inside a terminal. */
  private paneMenu(pane: Pane, e: MouseEvent) {
    const sel = pane.term.hasSelection() ? pane.term.getSelection() : "";
    if (this.settings?.rightClickPaste && !e.shiftKey) {
      // Like Windows Terminal and PuTTY: copy a selection, otherwise paste.
      e.preventDefault();
      e.stopPropagation();
      this.focus(pane);
      if (sel) {
        void api.clipboardWrite(this.copyText(sel)).then(() => toast("Copied.", "ok", 1200), () => toast("Clipboard is not available.", "error"));
        pane.term.clearSelection();
      } else if (pane.status !== "closed") {
        this.pasteClipboard(pane);
      }
      return;
    }
    const count = cellsOf(pane.tab.root);
    const canSplit = count < MAX_PANES;
    const entries: MenuEntry[] = [
      { label: "Copy", disabled: !sel, action: () => api.clipboardWrite(this.copyText(sel)) },
      {
        label: "Paste",
        disabled: pane.status === "closed",
        action: () => this.pasteClipboard(pane),
      },
      { label: "Select all", action: () => pane.term.selectAll() },
      { label: "Find...", action: () => this.openFind(pane) },
      { label: "Clear screen", action: () => pane.term.clear() },
      { label: "Save output to file...", action: () => this.saveOutput(pane) },
      pane.logPath
        ? { label: "Stop logging to file", action: () => this.stopLog(pane) }
        : { label: "Log to file...", disabled: pane.termId === null || pane.status !== "connected", action: () => this.startLog(pane) },
      { label: "Split side by side", disabled: !canSplit, action: () => this.splitEmpty(pane, "h") },
      { label: "Split top and bottom", disabled: !canSplit, action: () => this.splitEmpty(pane, "v") },
      ...(pane.status === "closed" && pane.reconnect ? [{ label: "Reconnect", action: () => this.reconnectPane(pane) }] : []),
      count > 1
        ? { label: "Close this pane", danger: true, action: () => this.closePane(pane) }
        : { label: "Close tab", danger: true, action: () => this.closeTab(pane.tab) },
    ];
    showMenu(e, entries);
  }

  // ------------------------------------------------------------ saving output and logs

  /** Everything in the terminal (scrollback included) as plain text. */
  private bufferText(pane: Pane): string {
    const b = pane.term.buffer.active;
    const lines: string[] = [];
    for (let i = 0; i < b.length; i++) {
      const line = b.getLine(i);
      if (!line) continue;
      const text = line.translateToString(true);
      if (line.isWrapped && lines.length) lines[lines.length - 1] += text;
      else lines.push(text);
    }
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.join("\n") + "\n";
  }

  private fileBase(pane: Pane) {
    const name = (pane.tab.customTitle ?? pane.title).replace(/[^\w.@]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 60) || "session";
    return `${name}_${stamp()}`;
  }

  async saveOutput(pane: Pane) {
    try {
      const path = await api.pickSave("text", `${this.fileBase(pane)}.txt`);
      if (!path) return;
      await api.saveTextFile(path, this.bufferText(pane));
      toast(`Saved to ${path}`, "ok");
    } catch (e) {
      toast(messageOf(e), "error");
    }
  }

  async startLog(pane: Pane) {
    if (pane.termId === null) return;
    try {
      const path = await api.pickSave("log", `${this.fileBase(pane)}.log`);
      if (!path || pane.termId === null) return;
      pane.logPath = await api.termLogStart(pane.termId, path, pane.title);
      this.showLogging(pane);
      toast(`Logging to ${pane.logPath}`, "ok");
    } catch (e) {
      toast(messageOf(e), "error");
    }
  }

  async stopLog(pane: Pane) {
    const path = pane.logPath;
    pane.logPath = undefined;
    this.showLogging(pane);
    if (pane.termId !== null) await api.termLogStop(pane.termId).catch(() => {});
    if (path) toast(`Stopped logging. The log is in ${path}`, "info", 6000);
  }

  /** Automatic logging (Settings): start a log in the chosen folder. */
  private autoLog(pane: Pane) {
    const s = this.settings;
    if (!s?.logAuto || !s.logDir || pane.termId === null) return;
    api
      .termLogAuto(pane.termId, pane.title, stamp())
      .then((p) => {
        pane.logPath = p;
        this.showLogging(pane);
      })
      .catch((e) => toast(`Couldn't start the session log: ${messageOf(e)}`, "error"));
  }

  private showLogging(pane: Pane) {
    pane.el.querySelector(".pane-rec")?.remove();
    if (pane.logPath) pane.el.append(h("span", { class: "pane-rec", title: `Logging to ${pane.logPath}` }, "REC"));
    this.renderTabs();
  }

  private clearRetry(pane: Pane) {
    if (pane.retryTimer !== undefined) window.clearTimeout(pane.retryTimer);
    pane.retryTimer = undefined;
  }

  private reconnectPane(pane: Pane) {
    if (pane.status !== "closed" || !pane.reconnect || pane.disposed || this.vaultLocked) return;
    if (pane.tab === this.active) this.disarmBroadcast();
    this.clearRetry(pane);
    pane.attempt.invalidate();
    this.promptWaiters.cancel(pane);
    pane.decoder = new TextDecoder();
    pane.tail = "";
    pane.sentSize = undefined;
    const old = pane.termId;
    pane.status = "connecting";
    pane.termId = null;
    if (old !== null) void api.termClose(old).catch(() => {});
    pane.term.write("\r\n");
    this.renderTabs();
    pane.reconnect();
  }

  private keyHandler(pane: Pane, e: KeyboardEvent): boolean {
    if (e.type !== "keydown") return true;
    if (this.broadcastActive) this.disarmBroadcast();
    if (e.key === "Enter" && !e.repeat && pane.status === "connected") play("enter");
    const act = actionFor(e, "terminal");
    if (act === "copy") {
      // A copy key without Shift (Ctrl+C) with nothing selected stays the
      // terminal's own: it stops the running program.
      if (!pane.term.hasSelection() && !e.shiftKey && !e.metaKey) return true;
      if (pane.term.hasSelection()) {
        api.clipboardWrite(this.copyText(pane.term.getSelection())).catch(() => {});
        // Like Windows Terminal: the next Ctrl+C stops the program again.
        if (!e.shiftKey) pane.term.clearSelection();
      }
      e.preventDefault();
      return false;
    }
    if (act === "paste") {
      e.preventDefault();
      this.pasteClipboard(pane);
      return false;
    }
    if (act === "find") {
      e.preventDefault();
      this.openFind(pane);
      return false;
    }
    if (act === "sendBreak" && pane.kind === "serial") {
      e.preventDefault();
      void this.sendBreak(pane);
      return false;
    }
    if (act === "zoomIn" || act === "zoomOut" || act === "zoomReset") {
      e.preventDefault();
      this.zoom(pane, act === "zoomIn" ? 1 : act === "zoomOut" ? -1 : 0);
      return false;
    }
    // App shortcuts bubble to the window handler instead of reaching the program.
    if (actionFor(e, "app")) return false;
    return true;
  }

  /** Zoom one terminal in (+1) or out (-1) a step, or back to the size in Settings (0). */
  zoom(pane: Pane, step: number) {
    const base = this.settings?.fontSize ?? 14;
    const now = pane.term.options.fontSize ?? base;
    const size = step === 0 ? base : Math.min(72, Math.max(6, now + step));
    pane.zoom = size - base;
    if (size !== now) {
      pane.term.options.fontSize = size;
      this.refit(pane);
    }
    pane.el.querySelector(".zoom-badge")?.remove();
    const badge = h("div", { class: "zoom-badge" }, `${Math.round((size / base) * 100)}%`);
    pane.el.append(badge);
    window.setTimeout(() => badge.remove(), 900);
  }

  /** "Touch your security key" over the pane while a FIDO key waits. */
  touchNotice(pane: Pane, server: string | null) {
    pane.el.querySelector(".touch-notice")?.remove();
    if (!server || pane.disposed || this.settings?.keyNotices === false) return kapi({ e: "touchDone" });
    kapi({ e: "touch" });
    pane.el.append(
      h(
        "div",
        { class: "touch-notice", role: "status" },
        h("span", { class: "touch-key" }, icon("key", 28)),
        h("div", {}, h("strong", {}, "Touch your security key"), h("div", { class: "small muted" }, `Signing in to ${server}. The key's light blinks until you touch it.`)),
      ),
    );
  }

  /** Which port forwards started with this connection. */
  showForwards(pane: Pane, list: ForwardStatus[]) {
    pane.forwards = list;
    const ok = list.filter((f) => f.ok);
    const bad = list.filter((f) => !f.ok);
    if (ok.length) toast(`Forwarding for ${pane.title}:\n${ok.map((f) => f.text + (f.public ? " (open to the network)" : "")).join("\n")}`, "ok", 6000);
    for (const f of bad) toast(`${f.text} didn't start: ${f.error ?? "unknown error"}`, "error", 10000);
  }

  private promptChannel(pane: Pane, session: RedactedSession, attempt: number): Channel<SshNotice> {
    const ch = new Channel<SshNotice>();
    ch.onmessage = async (msg) => {
      if (pane.disposed || !pane.attempt.current(attempt) || this.vaultLocked) {
        if ("id" in msg) void api.sshPromptAnswer(msg.id, null).catch(() => {});
        return;
      }
      if ("forwards" in msg) return this.showForwards(pane, msg.forwards);
      if ("touch" in msg) return this.touchNotice(pane, msg.touch);
      if ("cipher" in msg) { pane.cipher = msg.cipher; return this.renderTabs(); }
      const req = msg;
      if (pane.disposed) return void api.sshPromptAnswer(req.id, null).catch(() => {});
      const answers = await signInDialog(req, `${session.user}@${session.host}`);
      api.sshPromptAnswer(req.id, pane.disposed || !pane.attempt.current(attempt) || this.vaultLocked ? null : answers).catch(() => {});
    };
    return ch;
  }

  /** Find in a terminal's output and scrollback. */
  openFind(pane: Pane | null = this.focusedPane) {
    if (!pane?.search) return;
    if (pane.findBar) {
      const input = pane.findBar.querySelector("input") as HTMLInputElement;
      const sel = pane.term.getSelection();
      if (sel && !sel.includes("\n")) input.value = sel;
      input.focus();
      input.select();
      return;
    }
    const search = pane.search;
    // xterm only takes #RRGGBB colours for search highlights.
    const css = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    const accent = /^#[0-9a-f]{6}$/i.test(css) ? css : "#5aa9e6";
    const opts = { caseSensitive: false, wholeWord: false, regex: false };
    const input = h("input", { type: "text", placeholder: "Find", spellcheck: "false", "aria-label": "Find in terminal" }) as HTMLInputElement;
    const count = h("span", { class: "find-count muted small" });
    const toggle = (key: keyof typeof opts, label: string, title: string) => {
      const b = h("button", { type: "button", class: "find-opt", title, "aria-pressed": "false" }, label) as HTMLButtonElement;
      b.addEventListener("click", () => {
        opts[key] = !opts[key];
        b.classList.toggle("on", opts[key]);
        b.setAttribute("aria-pressed", String(opts[key]));
        run(true);
        input.focus();
      });
      return b;
    };
    const decorations = { matchBackground: "#6b5a1e", matchBorder: "#ffd166", matchOverviewRuler: "#ffd166", activeMatchBackground: accent, activeMatchBorder: "#ffffff", activeMatchColorOverviewRuler: accent };
    const run = (forward: boolean, incremental = false) => {
      const q = input.value;
      if (!q) {
        search.clearDecorations();
        count.textContent = "";
        input.classList.remove("bad");
        return;
      }
      if (opts.regex) {
        try {
          new RegExp(q);
        } catch {
          input.classList.add("bad");
          count.textContent = "Bad pattern";
          return;
        }
      }
      input.classList.remove("bad");
      const o = { ...opts, decorations, incremental };
      const found = forward ? search.findNext(q, o) : search.findPrevious(q, o);
      if (!found) count.textContent = "No results";
    };
    const sub = search.onDidChangeResults(({ resultIndex, resultCount }) => {
      count.textContent = resultCount === 0 ? "No results" : resultIndex < 0 ? `${resultCount}+ matches` : `${resultIndex + 1} of ${resultCount}${resultCount >= 2000 ? "+" : ""}`;
    });
    const close = () => {
      sub.dispose();
      search.clearDecorations();
      bar.remove();
      pane.findBar = undefined;
      pane.term.focus();
    };
    input.addEventListener("input", () => run(true, true));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") (e.preventDefault(), run(!e.shiftKey));
      else if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), close());
      else if (e.key === "F3") (e.preventDefault(), run(!e.shiftKey));
    });
    const bar = h(
      "div",
      { class: "find-bar", role: "search" },
      input,
      count,
      toggle("caseSensitive", "Aa", "Match case"),
      toggle("wholeWord", "ab", "Whole word"),
      toggle("regex", ".*", "Regular expression"),
      h("button", { type: "button", class: "icon", title: "Previous (Shift+Enter)", onclick: () => run(false) }, icon("chevron-down", 14, "flip-up")),
      h("button", { type: "button", class: "icon", title: "Next (Enter)", onclick: () => run(true) }, icon("chevron-down", 14)),
      h("button", { type: "button", class: "icon", title: "Close (Esc)", onclick: close }, icon("x", 14)),
    );
    pane.findBar = bar;
    pane.el.append(bar);
    const sel = pane.term.getSelection();
    if (sel && !sel.includes("\n")) {
      input.value = sel;
      run(true);
    }
    input.focus();
  }

  /** Selected text as copied: optionally without spaces at line ends. */
  copyText(sel: string): string {
    return this.settings?.trimCopyWhitespace === false ? sel : sel.replace(/[ \t]+$/gm, "");
  }

  /** Show a multi-line paste so it can be checked and edited. Enter pastes, Shift+Enter adds a line. */
  private pasteReview(pane: Pane, text: string): Promise<string | null> {
    const original = text.replace(/\r\n|\r/g, "\n");
    return modal<string | null>(
      "Paste these lines?",
      (close) => {
        const lines = () => box.value.split("\n").length;
        const box = h("textarea", { class: "mono paste-edit", spellcheck: "false", "data-f": "paste-text", rows: String(Math.min(16, Math.max(4, original.split("\n").length + 1))) }) as HTMLTextAreaElement;
        box.value = original;
        const count = h("span", {}, "");
        const showCount = () => (count.textContent = `${lines()} line${lines() === 1 ? "" : "s"}. Each line break can run a command.`);
        showCount();
        const done = () => {
          if (pane.status === "closed" || pane.disposed) return close(null);
          // Unchanged: send exactly what was copied.
          close(box.value === original ? text : box.value);
        };
        box.addEventListener("input", showCount);
        box.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            done();
          }
        });
        return {
          body: h(
            "div",
            { class: "form" },
            h("p", { class: "muted small" }, count, ` Change anything you need first. Enter pastes, Shift+Enter adds a new line. Pastes into ${pane.title} (pane ${pane.uid}).`),
            box,
          ),
          actions: [h("button", { "data-f": "paste-cancel", onclick: () => close(null) }, "Cancel"), h("button", { class: "primary", "data-f": "paste-ok", onclick: done }, "Paste")],
          focus: box,
        };
      },
      { wide: true, dismissValue: null },
    );
  }

  private async pasteClipboard(pane: Pane) {
    this.disarmBroadcast();
    const valid = this.captureConnection(pane, true);
    if (!valid) return;
    let text: string;
    try { text = await api.clipboardRead(); }
    catch { if (valid()) toast("Clipboard is not available.", "error"); return; }
    await this.guardedPaste(pane, text, valid);
  }

  async guardedPaste(pane: Pane, text: string, valid = this.captureConnection(pane, true)) {
    if (!text || !valid?.()) return;
    this.disarmBroadcast();
    // A single line copied with its line break would run at once: drop the break.
    if (this.settings?.trimPasteNewline !== false && /^[^\r\n]*(\r?\n)+$/.test(text)) text = text.replace(/(\r?\n)+$/, "");
    if (this.settings.confirmMultilinePaste && /[\r\n]/.test(text)) {
      const edited = await this.pasteReview(pane, text);
      if (edited === null) return;
      text = edited;
    }
    // A review or clipboard read may finish after a reconnect or lock/reunlock.
    if (!valid()) return;
    pane.term.paste(text);
    pane.term.focus();
  }

  /**
   * Fit the terminal to its pane and tell the shell or server whenever the
   * size differs from what it was last told. Comparing with the size last
   * *sent* (not the size before this fit) matters: a fit that happens while
   * the connection is still opening must still be sent once it is open.
   */
  private refit(p: Pane) {
    if (p.disposed || !p.el.isConnected || p.el.clientWidth === 0) return;
    try {
      p.fit.fit();
    } catch {
      return;
    }
    const size = `${p.term.cols}x${p.term.rows}`;
    if (p.termId !== null && p.sentSize !== size) {
      p.sentSize = size;
      api.termResize(p.termId, p.term.cols, p.term.rows).catch(() => {});
    }
  }

  /** Measure the pane now, so a new shell or server starts at the right size. */
  private sizeForOpen(p: Pane): [number, number] {
    this.refit(p);
    p.sentSize = `${p.term.cols}x${p.term.rows}`;
    return [p.term.cols, p.term.rows];
  }

  private wireChannel(pane: Pane, attempt: number): Channel<TermOut> {
    const ch = new Channel<TermOut>();
    ch.onmessage = (m) => {
      if (pane.disposed || !pane.attempt.current(attempt)) return;
      if (m.kind === "data") {
        const bytes = b64ToBytes(m.b64);
        pane.term.write(bytes);
        this.observeOutput(pane, pane.decoder.decode(bytes, { stream: true }));
      } else {
        if (!pane.attempt.end(attempt)) return;
        this.promptWaiters.cancel(pane);
        if (pane.tab === this.active) this.disarmBroadcast();
        pane.pending = [];
        pane.status = "closed";
        this.touchNotice(pane, null);
        record("info", `Terminal ${pane.uid} (${pane.kind}) ended${m.code !== null ? ` with code ${m.code}` : " (connection dropped)"}`);
        pane.cmd?.closed();
        if (pane.kind === "ssh" && m.code === null) kapi({ e: "drop" });
        pane.term.write(`\r\n\x1b[2m[${pane.kind === "ssh" ? "connection closed" : pane.kind === "serial" ? "port closed" : "process exited"}${m.code !== null ? ` with code ${m.code}` : ""}. Press R to reconnect or Enter to close.]\x1b[0m\r\n`);
        this.renderTabs();
        this.closeListeners.forEach((l) => l(pane));
        // A dropped SSH connection (no exit code, so not a normal "exit"): try again.
        if (!this.vaultLocked && pane.kind === "ssh" && m.code === null && this.settings?.autoReconnect && pane.reconnect && (pane.retries ?? 0) < 3) {
          pane.retries = (pane.retries ?? 0) + 1;
          pane.term.write(`\x1b[2m[Reconnecting in 3 seconds (try ${pane.retries} of 3)...]\x1b[0m\r\n`);
          this.clearRetry(pane);
          pane.retryTimer = window.setTimeout(() => {
            pane.retryTimer = undefined;
            if (!pane.disposed && pane.attempt.latest(attempt) && pane.status === "closed" && this.settings?.autoReconnect && !this.vaultLocked) this.reconnectPane(pane);
            this.renderTabs();
          }, 3000);
          this.renderTabs();
        }
      }
    };
    return ch;
  }

  // ------------------------------------------------------------ open

  /** Open a serial console. Each port can only be open once. */
  async openSerial(config: SerialConfig, title?: string, where: Where = "tab", session?: RedactedSession) {
    const pane = this.place(this.makePane("serial", title || config.port, null), where);
    pane.serial = config;
    pane.session = session; // enables its post-connect macro
    pane.reconnect = () => void this.connectSerial(pane);
    await this.connectSerial(pane);
  }

  private async connectSerial(pane: Pane) {
    const attempt = pane.attempt.begin();
    const config = pane.serial!;
    pane.term.write(`\x1b[2mOpening ${serialSummary(config)}... \x1b[0m\r\n\x1b[2mPress Enter if nothing appears. Ctrl+Shift+B sends a break.\x1b[0m\r\n`);
    try {
      const id = await api.termOpenSerial(config, this.wireChannel(pane, attempt));
      this.acceptOpen(pane, attempt, id);
    } catch (e) {
      if (!pane.disposed && pane.attempt.current(attempt)) this.failPane(pane, friendlyError("serial", errorOf(e).message, config.port));
    }
  }

  async sendBreak(pane = this.focusedPane) {
    if (!pane || pane.kind !== "serial" || pane.termId === null || pane.status !== "connected") return;
    try {
      await api.termSerialBreak(pane.termId);
      toast("Break sent.", "ok", 1500);
    } catch (e) {
      toast(messageOf(e), "error");
    }
  }

  async openLocal(shellId: string, label: string, where: Where = "tab", session?: RedactedSession) {
    const pane = this.place(this.makePane("local", label, null), where);
    pane.shellId = shellId;
    pane.session = session; // enables its startup commands
    pane.reconnect = () => void this.connectLocal(pane);
    await this.connectLocal(pane);
  }

  private async connectLocal(pane: Pane) {
    const attempt = pane.attempt.begin();
    try {
      const [cols, rows] = this.sizeForOpen(pane);
      const id = await api.termOpenLocal(pane.shellId ?? "", cols, rows, this.wireChannel(pane, attempt));
      this.acceptOpen(pane, attempt, id);
    } catch (e) {
      if (!pane.disposed && pane.attempt.current(attempt)) this.failPane(pane, errorOf(e).message);
    }
  }

  async openSsh(session: RedactedSession, where: Where = "tab") {
    const pane = this.place(this.makePane("ssh", session.name, null), where);
    pane.session = session;
    pane.reconnect = () => void this.connectSsh(pane);
    await this.connectSsh(pane);
  }

  private async connectSsh(pane: Pane) {
    const session = pane.session!;
    const target = session.port && session.port !== 22 ? `${session.host}:${session.port}` : session.host;
    pane.term.write(`\x1b[2mConnecting to ${session.user}@${target}...\x1b[0m\r\n`);
    let password: string | undefined;
    let passphrase: string | undefined;
    for (let retry = 0; retry < 6; retry++) {
      if (pane.disposed || this.vaultLocked) return;
      const attempt = pane.attempt.begin();
      try {
        const [cols, rows] = this.sizeForOpen(pane);
        const channel = this.wireChannel(pane, attempt);
        const prompts = this.promptChannel(pane, session, attempt);
        const id = await (session.id === ""
          ? api.termOpenSshQuick(session.host, session.user, session.port, cols, rows, channel, prompts, password)
          : api.termOpenSsh(session.id, cols, rows, channel, prompts, password, passphrase));
        password = passphrase = undefined;
        this.acceptOpen(pane, attempt, id);
        return;
      } catch (raw) {
        const e = errorOf(raw);
        if (pane.disposed || !pane.attempt.current(attempt) || this.vaultLocked) return;
        if (e.kind === "hostKeyUnknown") {
          if (await this.askTrust(e.host!, e.port!, e.keyType!, e.fingerprint!)) {
            if (pane.disposed || !pane.attempt.current(attempt) || this.vaultLocked) return;
            try {
              await api.trustHostKey(e.host!, e.port!, e.fingerprint!, e.publicKey!);
              if (pane.disposed || !pane.attempt.current(attempt) || this.vaultLocked) return;
              continue;
            } catch (e2) {
              if (!pane.disposed && pane.attempt.current(attempt)) this.failPane(pane, errorOf(e2).message);
              return;
            }
          }
          if (pane.disposed || !pane.attempt.current(attempt) || this.vaultLocked) return;
          this.failPane(pane, "Host key not trusted; connection aborted.");
          return;
        }
        if (e.kind === "hostKeyChanged") {
          this.failPane(pane, e.message, true);
          await this.keyChanged(e.message, e.knownFingerprint ?? "", e.fingerprint ?? "", e.keyType ?? "");
          return;
        }
        if (e.kind === "cancelled") return this.failPane(pane, "Sign-in cancelled.");
        if (e.kind === "passwordRequired") {
          const pw = await promptDialog("Password", e.message, { password: true });
          if (pane.disposed || !pane.attempt.current(attempt) || this.vaultLocked) return;
          if (pw === null) return this.failPane(pane, "Cancelled.");
          password = pw;
          continue;
        }
        if (e.kind === "passphraseRequired" && session.id !== "") {
          const pp = await promptDialog("Key passphrase", `Passphrase for ${session.keyPath}`, { password: true });
          if (pane.disposed || !pane.attempt.current(attempt) || this.vaultLocked) return;
          if (pp === null) return this.failPane(pane, "Cancelled.");
          passphrase = pp;
          continue;
        }
        if (e.kind === "auth" && session.auth !== "key" && session.auth !== "agent") {
          const pw = await promptDialog(
            "Sign-in failed",
            `The username or password wasn't accepted. Enter the password for ${session.user}@${session.host} to try again.`,
            { password: true, okLabel: "Try again" },
          );
          if (pane.disposed || !pane.attempt.current(attempt) || this.vaultLocked) return;
          if (pw === null) return this.failPane(pane, "Cancelled.");
          password = pw;
          continue;
        }
        this.failPane(pane, friendlyError("ssh", e.message, target));
        return;
      }
    }
    this.failPane(pane, "Too many attempts.");
  }

  /** The loud warning shown when a server's key changed. */
  keyChanged(message: string, known: string, fp: string, keyType: string): Promise<void> {
    kapi({ e: "changed" });
    return modal<void>(
      "Host key changed: possible man-in-the-middle attack",
      (close) => ({
        body: h(
          "div",
          {},
          h("p", {}, h("strong", {}, "Don't continue. This server's identity has changed since you last connected. Contact your IT team before trying again.")),
          h("p", { class: "pre muted small" }, message),
          h("dl", { class: "kv" }, h("dt", {}, "Stored"), h("dd", { class: "mono" }, known), h("dt", {}, "Presented"), h("dd", { class: "mono" }, `${fp} (${keyType})`)),
        ),
        actions: [h("button", { class: "danger", onclick: () => close() }, "Close")],
      }),
      { danger: true },
    ).finally(() => kapi({ e: "changedDone" }));
  }

  askTrust(host: string, port: number, keyType: string, fp: string): Promise<boolean> {
    kapi({ e: "newkey" });
    return modal<boolean>(
      "First connection to this server",
      (close) => ({
        body: h(
          "div",
          {},
          h("p", {}, `You haven't connected to ${host}${port !== 22 ? `:${port}` : ""} before, so Siakap can't be sure it's the right server yet.`),
          h("dl", { class: "kv" }, h("dt", {}, "Key type"), h("dd", {}, keyType), h("dt", {}, "Fingerprint"), h("dd", { class: "mono" }, fp)),
          h("p", { class: "muted" }, "If you have the server's fingerprint from your IT team, check it matches. On a trusted network, connecting to a server for the first time is normally fine. Siakap will remember it and warn you loudly if it ever changes."),
        ),
        actions: [h("button", { onclick: () => close(false) }, "Cancel"), h("button", { class: "primary", onclick: () => close(true) }, "Trust and connect")],
      }),
      { dismissValue: false },
    ).then((trusted) => {
      kapi({ e: "newkeyDone", trusted });
      return trusted;
    });
  }

  private acceptOpen(pane: Pane, attempt: number, id: number) {
    if (pane.disposed || !pane.attempt.current(attempt) || this.vaultLocked) {
      void api.termClose(id).catch(() => {});
      return;
    }
    pane.termId = id;
    this.markConnected(pane);
  }

  private markConnected(pane: Pane) {
    pane.status = "connected";
    pane.connectedAt = Date.now();
    pane.rtt = undefined;
    record("info", `Terminal ${pane.uid} (${pane.kind}) connected`);
    pane.retries = 0;
    const queued = pane.pending.join("");
    pane.pending = [];
    if (queued && pane.termId !== null) api.termWrite(pane.termId, queued).catch(() => {});
    this.refit(pane);
    this.renderTabs();
    // A reconnect is a new terminal: a manual log ended with the old one.
    if (pane.logPath) {
      pane.logPath = undefined;
      this.showLogging(pane);
    }
    this.autoLog(pane);
    this.connectedListeners.forEach((l) => l(pane));
    if (pane.kind === "ssh") kapi({ e: "connect" });
    this.onConnected(pane);
  }

  private failPane(pane: Pane, msg: string, danger = false) {
    if (pane.disposed) return;
    if (pane.tab === this.active) this.disarmBroadcast();
    pane.attempt.invalidate();
    this.promptWaiters.cancel(pane);
    this.clearRetry(pane);
    this.touchNotice(pane, null);
    pane.status = "closed";
    record("error", `Terminal ${pane.uid} (${pane.kind}) failed to open`);
    pane.pending = [];
    const [main, details] = msg.split("\n(Details: ");
    const hint = pane.reconnect && !danger ? "Press R to try again or Enter to close." : "Press Enter to close.";
    pane.term.write(
      `\r\n\x1b[${danger ? "1;31" : "31"}m${main.replace(/\n/g, "\r\n")}\x1b[0m\r\n` +
        (details ? `\x1b[2mDetails: ${details.replace(/\)$/, "").replace(/\n/g, "\r\n")}\x1b[0m\r\n` : "") +
        `\x1b[2m[${hint}]\x1b[0m\r\n`,
    );
    this.renderTabs();
  }

  // ------------------------------------------------------------ layout

  /** The current desktop's tabs as saved layouts (session references and shell names only). */
  snapshotDesk(): WorkspaceNode[] {
    const capture = (n: SplitNode): WorkspaceNode => n.type === "split"
      ? { type: "split", dir: n.dir, ratio: n.ratio, a: capture(n.a), b: capture(n.b) }
      : n.type === "leaf" && !n.pane.session?.id && n.pane.kind === "local"
        ? { type: "leaf", session: null, shell: n.pane.shellId || "default" } // a WSL or other shell tab from +
        : { type: "leaf", session: n.type === "leaf" ? n.pane.session?.id || null : null };
    return this.deskTabs().slice(0, 16).map((t) => capture(t.root));
  }

  /**
   * Open a workspace as a desktop named after it and connect every pane. If
   * that desktop is already open, just switch to it. An empty current desktop
   * is reused instead of adding another.
   */
  openWorkspace(name: string, roots: WorkspaceNode[], sessions: RedactedSession[]) {
    if (this.vaultLocked || !roots.length || !roots.every((r) => validWorkspace(r))) return toast("Cannot open this workspace.", "error");
    const open = this.desks.find((d) => d.workspace === name);
    if (open && this.deskTabs(open.id).length) return this.switchDesk(open.id);
    if (open) this.switchDesk(open.id);
    else if (this.deskTabs().length) this.newDesk();
    const desk = this.desks.find((d) => d.id === this.desk)!;
    desk.name = name.slice(0, 40);
    desk.workspace = name;
    const start: (() => void)[] = [];
    const made = roots.map((r) => this.restoreTab(r, sessions, start));
    if (made[0]) this.activate(made[0]);
    this.onDeskChange();
    // One after another: host-key and password prompts then come in order.
    for (const go of start) go();
  }

  private restoreTab(root: WorkspaceNode, sessions: RedactedSession[], start: (() => void)[]): Tab {
    const tab: Tab = { uid: uidSeq++, root: null as unknown as SplitNode, focused: null as unknown as Pane,
      el: h("div", { class: "tab-content" }), tabEl: h("div", { class: "tab" }), desk: this.desk };
    const shells: Pane[] = [];
    const build = (n: WorkspaceNode): SplitNode => {
      if (n.type === "split") return { ...n, a: build(n.a), b: build(n.b) };
      const session = sessions.find(s => s.id === n.session);
      if (!session && n.shell) {
        // A plain shell (WSL, PowerShell...): local and no secrets, so it starts right away.
        const id = n.shell === "default" ? "" : n.shell;
        const pane = this.makePane("local", id.startsWith("wsl:") ? `${id.slice(4)} (WSL)` : kindOf({ kind: "local", shellId: id }).label, tab);
        pane.shellId = id;
        pane.reconnect = () => void this.connectLocal(pane);
        shells.push(pane);
        if (!tab.focused) tab.focused = pane;
        return { type: "leaf", pane };
      }
      if (!session && tab.focused) return this.makeSlot(tab);
      const pane = this.makePane(session?.kind ?? "local", session?.name ?? "Empty workspace pane", tab);
      pane.status = "closed";
      if (session) {
        pane.session = session;
        pane.shellId = session.shell;
        pane.serial = session.serial;
        pane.reconnect = () => {
          if (session.kind === "ssh") void this.connectSsh(pane);
          else if (session.kind === "serial") void this.connectSerial(pane);
          else void this.connectLocal(pane);
        };
        start.push(() => this.reconnectPane(pane));
      } else {
        pane.term.write("No saved session for this pane. Split or open a saved session to continue.\r\n");
      }
      if (!tab.focused) tab.focused = pane;
      return { type: "leaf", pane };
    };
    tab.root = build(root);
    this.tabs.push(tab);
    this.workspace.append(tab.el);
    this.activate(tab);
    for (const p of shells) start.push(() => void this.connectLocal(p));
    return tab;
  }

  private place(pane: Pane, where: Where): Pane {
    this.disarmBroadcast();
    // A split tab with an empty pane: open there instead of in a new tab.
    if (where === "tab" && this.active) {
      const slots = slotsOf(this.active.root);
      const slot = slots.find((s) => s === this.targetSlot) ?? slots[0];
      if (slot) return this.fillSlot(slot, pane);
    }
    if (where === "newtab") where = "tab";
    const target = this.focusedPane;
    if (where !== "tab" && target && cellsOf(target.tab.root) >= MAX_PANES) {
      toast(`A tab holds up to ${MAX_PANES} panes, so this opened in a new tab.`, "info");
      where = "tab";
    }
    if (where === "tab" || !target) {
      const tab: Tab = {
        uid: uidSeq++,
        root: { type: "leaf", pane },
        focused: pane,
        el: h("div", { class: "tab-content" }),
        tabEl: h("div", { class: "tab" }),
        desk: this.desk,
      };
      pane.tab = tab;
      play("open");
      const at = this.settings?.newTabPosition === "next" && this.active ? this.tabs.indexOf(this.active) + 1 : this.tabs.length;
      this.tabs.splice(at, 0, tab);
      this.workspace.append(tab.el);
      this.activate(tab);
    } else {
      const tab = target.tab;
      pane.tab = tab;
      const leaf = leafOf(tab.root, target)!;
      tab.root = replaceNode(tab.root, leaf, { type: "split", dir: where, ratio: 0.5, a: leaf, b: { type: "leaf", pane } });
      tab.focused = pane;
      this.renderTab(tab);
    }
    this.renderTabs();
    requestAnimationFrame(() => {
      this.refit(pane);
      pane.term.focus();
    });
    return pane;
  }

  // ------------------------------------------------------------ empty panes

  /** The empty pane that the next opened session fills (if it is in the active tab). */
  targetSlot: Slot | null = null;
  /** Builds the picker shown in an empty pane (set by main.ts). */
  slotContent: (slot: Slot) => HTMLElement = () => h("div");

  private makeSlot(tab: Tab): Slot {
    const slot: Slot = { type: "slot", id: uidSeq++, el: h("div", { class: "pane pane-slot", tabindex: 0 }), tab };
    slot.el.addEventListener("mousedown", () => this.selectSlot(slot));
    slot.el.addEventListener("focusin", () => this.selectSlot(slot));
    return slot;
  }

  private selectSlot(slot: Slot) {
    this.disarmBroadcast();
    this.targetSlot = slot;
    slot.tab.el.querySelectorAll(".pane-slot").forEach((el) => el.classList.toggle("target", el === slot.el));
  }

  private refreshSlot(slot: Slot) {
    // Don't rebuild under the user's cursor (e.g. while typing in its search box).
    const a = document.activeElement;
    if (a && a !== slot.el && slot.el.contains(a) && a.tagName === "INPUT") return;
    slot.el.replaceChildren(this.slotContent(slot));
  }

  /** Rebuild every picker (open tabs and sessions may have changed). */
  refreshSlots() {
    for (const t of this.tabs) for (const s of slotsOf(t.root)) this.refreshSlot(s);
  }

  private fillSlot(slot: Slot, pane: Pane): Pane {
    this.disarmBroadcast();
    const tab = slot.tab;
    tab.root = replaceNode(tab.root, slot, { type: "leaf", pane });
    pane.tab = tab;
    tab.focused = pane;
    slot.el.remove();
    this.targetSlot = slotsOf(tab.root)[0] ?? null;
    if (this.active !== tab) this.activate(tab);
    this.renderTab(tab);
    this.renderTabs();
    this.emitFocus();
    requestAnimationFrame(() => {
      this.refit(pane);
      pane.term.focus();
    });
    return pane;
  }

  /** Move an open pane (from any tab) into an empty pane. */
  movePane(pane: Pane, slot: Slot) {
    this.disarmBroadcast();
    const src = pane.tab;
    const dst = slot.tab;
    const leaf = leafOf(src.root, pane);
    if (!leaf || pane.disposed) return;
    const rest = removeNode(src.root, (n) => n === leaf);
    if (src !== dst) {
      if (!rest || !firstPane(rest)) {
        // The tab it came from is now empty (or only empty panes): drop it.
        this.tabs = this.tabs.filter((t) => t !== src);
        src.el.remove();
      } else {
        src.root = rest;
        if (src.focused === pane) src.focused = firstPane(rest)!;
        this.renderTab(src);
      }
    } else if (rest) {
      dst.root = rest;
    }
    this.fillSlot(slot, pane);
  }

  /** Close an empty pane. */
  removeSlot(slot: Slot) {
    this.disarmBroadcast();
    const tab = slot.tab;
    const rest = removeNode(tab.root, (n) => n === slot);
    slot.el.remove();
    if (this.targetSlot === slot) this.targetSlot = null;
    if (!rest || !firstPane(rest)) return;
    tab.root = rest;
    this.renderTab(tab);
    this.renderTabs();
    if (this.active === tab) requestAnimationFrame(() => tab.focused.term.focus());
  }

  /** Put an empty pane next to `pane`. */
  splitEmpty(pane: Pane, dir: "h" | "v") {
    this.disarmBroadcast();
    const tab = pane.tab;
    if (cellsOf(tab.root) >= MAX_PANES) return toast(`A tab holds up to ${MAX_PANES} panes.`, "info");
    const leaf = leafOf(tab.root, pane);
    if (!leaf) return;
    const slot = this.makeSlot(tab);
    tab.root = replaceNode(tab.root, leaf, { type: "split", dir, ratio: 0.5, a: leaf, b: slot });
    this.renderTab(tab);
    this.renderTabs();
    this.selectSlot(slot);
  }

  /**
   * The toolbar layouts (side by side, top and bottom, 4 panes). They add
   * empty panes where you pick what to show: an open tab, a terminal or a
   * saved session. They only split a tab that has one pane, so clicking
   * again does nothing.
   */
  layout(kind: "h" | "v" | "grid"): boolean {
    this.disarmBroadcast();
    const p = this.focusedPane;
    if (!p) return false;
    const tab = p.tab;
    if (cellsOf(tab.root) > 1) {
      toast("This tab is already split. To change it, close a pane (right-click it, or the x in its corner).", "info");
      return true;
    }
    if (kind !== "grid") {
      this.splitEmpty(p, kind);
      return true;
    }
    const leaf = tab.root;
    const [s1, s2, s3] = [this.makeSlot(tab), this.makeSlot(tab), this.makeSlot(tab)];
    tab.root = {
      type: "split",
      dir: "h",
      ratio: 0.5,
      a: { type: "split", dir: "v", ratio: 0.5, a: leaf, b: s2 },
      b: { type: "split", dir: "v", ratio: 0.5, a: s1, b: s3 },
    };
    this.renderTab(tab);
    this.renderTabs();
    this.selectSlot(s1);
    return true;
  }

  /** Open the focused tab's shell or session again, in a new tab. */
  duplicateTab(tab: Tab) {
    const p = tab.focused;
    if (p.kind === "serial") return toast("A serial port can only be open once.", "error");
    this.activate(tab);
    if (p.kind === "ssh" && p.session) void this.openSsh(p.session, "newtab");
    else void this.openLocal(p.shellId ?? "", p.title, "newtab", p.session);
  }

  splitFocused(dir: "h" | "v") {
    const p = this.focusedPane;
    if (!p) return;
    if (cellsOf(p.tab.root) >= MAX_PANES) {
      toast(`A tab holds up to ${MAX_PANES} panes.`, "info");
      return;
    }
    if (p.kind === "serial") {
      toast("A serial port can only be open in one pane at a time.", "error");
      return;
    }
    if (p.kind === "ssh" && p.session) void this.openSsh(p.session, dir);
    else void this.openLocal(p.shellId ?? "", p.title, dir);
  }

  /** Turn the focused pane into a 2×2 grid of the same shell or session. */
  splitGrid() {
    const topLeft = this.focusedPane;
    if (!topLeft) return;
    if (topLeft.kind === "serial") {
      toast("A serial port can only be open in one pane at a time.", "error");
      return;
    }
    this.splitFocused("h"); // panes are placed synchronously, so focus is already on the new one
    const topRight = this.focusedPane;
    this.focus(topLeft);
    this.splitFocused("v");
    if (topRight && topRight !== topLeft) {
      this.focus(topRight);
      this.splitFocused("v");
    }
    this.focus(topLeft);
    requestAnimationFrame(() => topLeft.term.focus());
  }

  cyclePane(direction: 1 | -1) {
    if (!this.active || this.activePage) return;
    const panes = panesOf(this.active.root).filter((p) => !p.disposed);
    const index = cycleIndex(panes.length, panes.indexOf(this.active.focused), direction);
    if (index === null) return;
    const pane = panes[index];
    this.focus(pane);
    pane.term.focus();
  }

  focus(pane: Pane) {
    if (pane.disposed) return;
    this.disarmBroadcast();
    const changed = this.active !== pane.tab || pane.tab.focused !== pane;
    pane.tab.focused = pane;
    if (this.active !== pane.tab) this.activate(pane.tab);
    pane.tab.el.querySelectorAll(".pane").forEach((el) => el.classList.toggle("focused", el === pane.el));
    if (changed) {
      this.renderTabs();
      this.emitFocus();
    }
  }

  activate(tab: Tab) {
    this.disarmBroadcast();
    // Opening a tab means its command results have been seen.
    for (const p of panesOf(tab.root)) {
      const st = p.cmd?.state;
      if (st === "success" || st === "error") {
        window.clearTimeout(this.clearTimers.get(p));
        this.clearTimers.set(p, window.setTimeout(() => p.cmd?.clearNotification(), 4000));
      }
    }
    this.active = tab;
    tab.bell = false;
    const deskChanged = tab.desk !== this.desk;
    this.desk = tab.desk;
    const d = this.desks.find((x) => x.id === tab.desk);
    if (d) d.last = tab;
    const hadPage = !!this.activePage;
    this.activePage = null;
    if (hadPage) this.onPageChange(null);
    for (const x of this.pages) x.el.classList.add("hidden");
    for (const t of this.tabs) t.el.classList.toggle("hidden", t !== tab);
    $("empty").classList.add("hidden");
    this.renderTab(tab);
    this.renderTabs();
    requestAnimationFrame(() => tab.focused.term.focus());
    this.emitFocus();
    if (deskChanged) this.onDeskChange();
  }

  cycle(delta: number) {
    const list = this.deskTabs();
    if (!this.active || list.length < 2) return;
    const i = list.indexOf(this.active);
    this.activate(list[(i + delta + list.length) % list.length]);
  }

  /** The tabs on a desktop (the current one by default), in tab-bar order. */
  deskTabs(id = this.desk): Tab[] {
    return this.tabs.filter((t) => t.desk === id);
  }

  /** Show a desktop: its last tab, or the welcome screen if it has none. */
  switchDesk(id: number) {
    const d = this.desks.find((x) => x.id === id);
    if (!d) return;
    const list = this.deskTabs(id);
    const t = d.last && list.includes(d.last) ? d.last : list[list.length - 1];
    if (t) {
      if (t !== this.active || this.activePage || id !== this.desk) this.activate(t);
      return;
    }
    this.disarmBroadcast();
    this.desk = id;
    this.active = null;
    if (this.activePage) {
      this.activePage = null;
      this.onPageChange(null);
    }
    for (const x of this.pages) x.el.classList.add("hidden");
    for (const x of this.tabs) x.el.classList.add("hidden");
    $("empty").classList.remove("hidden");
    this.renderTabs();
    this.emitFocus();
    this.onDeskChange();
  }

  /** Move by `delta` desktops (no wrap, like Windows). */
  stepDesk(delta: number) {
    const i = this.desks.findIndex((d) => d.id === this.desk);
    const next = this.desks[i + delta];
    if (next) this.switchDesk(next.id);
  }

  newDesk(): Desk {
    const id = Math.max(...this.desks.map((d) => d.id)) + 1;
    const d: Desk = { id, name: `Desktop ${this.desks.length + 1}` };
    this.desks.push(d);
    this.switchDesk(id);
    return d;
  }

  renameDesk(id: number, name: string) {
    const d = this.desks.find((x) => x.id === id);
    if (d && name.trim()) d.name = name.trim().slice(0, 40);
    this.onDeskChange();
  }

  /** Close a desktop; its tabs move to the one before it (or after), like Windows. */
  removeDesk(id: number) {
    const i = this.desks.findIndex((d) => d.id === id);
    if (i < 0 || this.desks.length < 2) return;
    const to = this.desks[i > 0 ? i - 1 : 1];
    for (const t of this.deskTabs(id)) t.desk = to.id;
    this.desks.splice(i, 1);
    if (this.desk === id) this.switchDesk(to.id);
    else {
      this.renderTabs();
      this.onDeskChange();
    }
  }

  /** Move a tab to another desktop. The current desktop shows its next tab. */
  moveTabToDesk(tab: Tab, id: number) {
    if (tab.desk === id || !this.desks.some((d) => d.id === id)) return;
    const wasActive = tab === this.active;
    tab.desk = id;
    const d = this.desks.find((x) => x.id === id)!;
    d.last = tab;
    if (wasActive) {
      tab.el.classList.add("hidden");
      this.switchDesk(this.desk);
    } else {
      this.renderTabs();
      this.onDeskChange();
    }
  }

  /** The last lines of a tab's focused pane, for the desktop overview. */
  previewLines(tab: Tab, n: number): string[] {
    const b = tab.focused.term.buffer.active;
    const end = b.baseY + b.cursorY + 1;
    const out: string[] = [];
    for (let y = Math.max(0, end - n); y < end; y++) out.push(b.getLine(y)?.translateToString(true) ?? "");
    return out;
  }

  async closePane(pane: Pane) {
    if (pane.disposed) return;
    if (pane.tab === this.active) this.disarmBroadcast();
    play("close");
    pane.disposed = true;
    pane.attempt.invalidate();
    this.promptWaiters.cancel(pane);
    this.clearRetry(pane);
    if (pane.termId !== null) api.termClose(pane.termId).catch(() => {});
    pane.status = "closed";
    this.closeListeners.forEach((l) => l(pane));
    pane.term.dispose();
    pane.el.remove();
    const tab = pane.tab;
    const root = removeNode(tab.root, (n) => n.type === "leaf" && n.pane === pane);
    if (!root || !firstPane(root)) {
      // Last real pane gone: the tab closes, empty panes included.
      if (this.targetSlot?.tab === tab) this.targetSlot = null;
      this.tabs = this.tabs.filter((t) => t !== tab);
      tab.el.remove();
      if (this.active === tab) {
        this.active = null;
        const left = this.deskTabs();
        if (this.activePage) {
          // A page (Settings) is in front: keep it there.
          if (left.length) this.active = left[left.length - 1];
          this.emitFocus();
        } else if (left.length) this.activate(left[left.length - 1]);
        else {
          $("empty").classList.remove("hidden");
          this.emitFocus();
        }
      }
      this.renderTabs();
      return;
    }
    tab.root = root;
    if (tab.focused === pane) tab.focused = firstPane(root)!;
    this.renderTab(tab);
    this.renderTabs();
    if (this.active === tab) {
      this.emitFocus();
      requestAnimationFrame(() => tab.focused.term.focus());
    }
  }

  async closeTab(tab: Tab) {
    const panes = panesOf(tab.root);
    const live = panes.filter((p) => p.status === "connected").length;
    if (live > 1 && this.settings?.confirmCloseTab !== false && !(await confirmDialog("Close tab?", `This tab has ${live} open sessions.`, "Close all"))) return;
    for (const p of panes) await this.closePane(p);
  }

  async closeAll() {
    for (const p of this.allPanes()) await this.closePane(p);
  }

  private renderTab(tab: Tab) {
    const build = (n: SplitNode): HTMLElement => {
      if (n.type === "slot") {
        this.refreshSlot(n);
        return n.el;
      }
      if (n.type === "leaf") {
        n.pane.el.classList.toggle("focused", n.pane === tab.focused);
        return n.pane.el;
      }
      const a = build(n.a);
      const b = build(n.b);
      const wrapA = h("div", { class: "split-child" });
      const wrapB = h("div", { class: "split-child" });
      wrapA.append(a);
      wrapB.append(b);
      wrapA.style.flex = `${n.ratio} 1 0`;
      wrapB.style.flex = `${1 - n.ratio} 1 0`;
      const div = h("div", { class: `divider ${n.dir}` });
      const box = h("div", { class: `split ${n.dir}` }, wrapA, div, wrapB);
      div.addEventListener("pointerdown", (e) => {
        div.setPointerCapture(e.pointerId);
        const rect = box.getBoundingClientRect();
        const move = (ev: PointerEvent) => {
          const r = n.dir === "h" ? (ev.clientX - rect.left) / rect.width : (ev.clientY - rect.top) / rect.height;
          n.ratio = Math.min(0.9, Math.max(0.1, r));
          wrapA.style.flex = `${n.ratio} 1 0`;
          wrapB.style.flex = `${1 - n.ratio} 1 0`;
        };
        const up = () => {
          div.removeEventListener("pointermove", move);
          div.removeEventListener("pointerup", up);
        };
        div.addEventListener("pointermove", move);
        div.addEventListener("pointerup", up);
      });
      return box;
    };
    tab.el.replaceChildren(build(tab.root));
    tab.el.classList.toggle("multi", cellsOf(tab.root) > 1);
  }

  /** Set by main.ts: open the session editor filled in from this pane. */
  onSaveAsSession: (p: Pane, linked: (s: RedactedSession) => void) => void = () => {};

  private tabMenu(t: Tab, e: MouseEvent) {
    const list = this.deskTabs(t.desk);
    const i = list.indexOf(t);
    const others = list.filter((x) => x !== t);
    const right = list.slice(i + 1);
    const closed = panesOf(t.root).filter((p) => p.status === "closed" && p.reconnect);
    showMenu(e, [
      { label: "Rename tab...", action: () => this.renameTab(t) },
      { label: "Save output to file...", action: () => this.saveOutput(t.focused) },
      t.focused.logPath
        ? { label: "Stop logging to file", action: () => this.stopLog(t.focused) }
        : { label: "Log to file...", disabled: t.focused.status !== "connected", action: () => this.startLog(t.focused) },
      { label: "Duplicate tab", disabled: t.focused.kind === "serial", action: () => this.duplicateTab(t) },
      ...(t.focused.session?.id ? [] : [{ label: "Save as session...", action: () => {
        const p = t.focused;
        this.onSaveAsSession(p, (saved) => { p.session = saved; p.title = saved.name; this.renderTabs(); });
      } }]),
      ...(closed.length ? [{ label: "Reconnect", action: () => closed.forEach((p) => this.reconnectPane(p)) }] : []),
      ...this.desks.filter((d) => d.id !== t.desk).map((d) => ({ label: `Move to ${d.name}`, action: () => this.moveTabToDesk(t, d.id) })),
      { label: "Move to a new desktop", action: () => { const here = this.desk; const d = this.newDesk(); this.moveTabToDesk(t, d.id); if (here !== d.id) this.activate(t); } },
      { label: "Close tab", danger: true, action: () => this.closeTab(t) },
      { label: "Close other tabs", disabled: !others.length, action: () => this.closeTabs(others) },
      { label: "Close tabs to the right", disabled: !right.length, action: () => this.closeTabs(right) },
    ]);
  }

  private async renameTab(t: Tab) {
    const name = await promptDialog("Rename tab", "Tab name (leave empty to use the session name)", { value: t.customTitle ?? t.focused.title, okLabel: "Rename" });
    if (name === null) return;
    t.customTitle = name.trim().slice(0, 80) || undefined;
    this.renderTabs();
  }

  private async closeTabs(list: Tab[]) {
    const live = list.flatMap((t) => panesOf(t.root)).filter((p) => p.status === "connected").length;
    if (live > 1 && !(await confirmDialog("Close tabs?", `${list.length} tabs with ${live} open sessions will close.`, "Close"))) return;
    for (const t of list) for (const p of panesOf(t.root)) await this.closePane(p);
  }

  /** Drag a tab along the strip (sideways, or up and down when tabs are on the side) to move it. */
  private bindTabDrag(el: HTMLElement) {
    el.addEventListener("pointerdown", (down) => {
      if (down.button !== 0 || (down.target as HTMLElement).closest(".tab-close")) return;
      const vertical = getComputedStyle(this.tabbar).flexDirection === "column";
      const at = (e: PointerEvent) => (vertical ? e.clientY : e.clientX);
      const sx = at(down);
      const els = ([...this.tabbar.children] as HTMLElement[]).filter((x) => !x.classList.contains("page-tab"));
      const rects = els.map((x) => x.getBoundingClientRect());
      const from = els.indexOf(el);
      let active = false;
      let to = from;
      const move = (e: PointerEvent) => {
        const dx = at(e) - sx;
        if (!active) {
          if (Math.abs(dx) < 6) return;
          active = true;
          el.setPointerCapture(e.pointerId);
          el.classList.add("tab-dragging");
          document.body.classList.add("is-dragging");
        }
        el.style.transform = vertical ? `translateY(${dx}px)` : `translateX(${dx}px)`;
        to = rects.findIndex((r) => (vertical ? e.clientY < r.top + r.height / 2 : e.clientX < r.left + r.width / 2));
        if (to === -1) to = rects.length - 1;
        else if (to > from) to -= 1;
        els.forEach((x, k) => {
          x.classList.toggle("tab-drop-before", k === to && to < from);
          x.classList.toggle("tab-drop-after", k === to && to > from);
        });
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
        if (!active) return;
        document.body.classList.remove("is-dragging");
        const block = (c: Event) => (c.stopPropagation(), c.preventDefault());
        window.addEventListener("click", block, true);
        setTimeout(() => window.removeEventListener("click", block, true), 0);
        if (to !== from && to >= 0) {
          // The bar shows only this desktop's tabs: reorder them within the full list.
          const shown = this.deskTabs();
          const moved = shown[from];
          const target = shown[to];
          this.tabs.splice(this.tabs.indexOf(moved), 1);
          this.tabs.splice(this.tabs.indexOf(target) + (to > from ? 1 : 0), 0, moved);
        }
        this.renderTabs();
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    });
  }

  renderTabs() {
    this.broadcast.validate();
    const oldFocus = document.activeElement;
    const focusKey = oldFocus instanceof HTMLElement && this.tabbar.contains(oldFocus) ? oldFocus.dataset.tabFocus : undefined;
    this.tabbar.replaceChildren(
      ...this.deskTabs().map((t) => {
        const panes = panesOf(t.root);
        const status: PaneStatus = panes.some((p) => p.status === "connected")
          ? "connected"
          : panes.some((p) => p.status === "connecting")
            ? "connecting"
            : "closed";
        const cmdState = this.settings?.tabStatus ? aggregate(panes.map((p) => p.cmd?.state ?? "idle")) : null;
        const shown = cmdState && cmdState !== "closed" && status !== "closed" ? `cmd-${cmdState}` : status;
        const detail = panes.map((p) => p.cmd?.detail).find(Boolean);
        const dotTitle =
          shown === "cmd-running" ? "Command running" : shown === "cmd-success" ? `Success: ${detail ?? ""}` : shown === "cmd-error" ? `Failure: ${detail ?? ""}` : status === "connected" ? "Connected" : status === "connecting" ? "Connecting" : "Closed";
        const base = t.customTitle ?? ((this.settings?.programTitles && t.focused.programTitle) || t.focused.title);
        const label = base + (t.focused.session?.environment ? ` [${t.focused.session.environment}]` : "") + (panes.length > 1 ? ` (${panes.length})` : "");
        const selected = t === this.active && !this.activePage;
        const recording = panes.some((p) => p.logPath);
        const description = `${label} — ${dotTitle}${panes.some((p) => p.retryTimer !== undefined) ? " (reconnect scheduled)" : ""}${recording ? " (recording)" : ""}`;
        const marker = shown === "connecting" ? Object.assign(loader(10), { title: dotTitle }) : h("span", { class: `dot ${shown}`, title: dotTitle });
        marker.setAttribute("aria-hidden", "true");
        const el = h(
          "div",
          { class: `tab ${sessionColor(t.focused.session?.color)}${selected ? " active" : ""}${t.bell ? " tab-bell" : ""}${shownTabs.has(t) ? "" : " tab-enter"}`, title: description, onclick: () => this.activate(t) },
          h("button", { class: "tab-select", type: "button", "aria-pressed": String(selected), "aria-label": description, "data-tab-focus": `term-${t.uid}-select` },
            marker, h("span", { class: `tab-kind ${t.focused.kind}`, title: kindOf(t.focused).label }, icon(kindOf(t.focused).icon, 13)),
            h("span", { class: "tab-title" }, label), recording ? h("span", { class: "tab-rec", title: "Logging to a file" }, "REC") : null),
          h("button", {
            class: "tab-close", type: "button", "aria-label": `Close tab ${label}`, "data-tab-focus": `term-${t.uid}-close`,
            title: "Close tab",
            onclick: (e: Event) => {
              e.stopPropagation();
              void this.closeTab(t);
            },
          }, icon("x", 13)),
        );
        el.addEventListener("auxclick", (e) => {
          if ((e as MouseEvent).button === 1 && this.settings?.middleClickClose !== false) void this.closeTab(t);
        });
        el.addEventListener("contextmenu", (e) => this.tabMenu(t, e));
        this.bindTabDrag(el);
        t.tabEl = el;
        shownTabs.add(t);
        return el;
      }),
      ...this.pages.map((p) => {
        const el = h(
          "div",
          { class: `tab page-tab${p === this.activePage ? " active" : ""}${shownTabs.has(p) ? "" : " tab-enter"}`, title: p.title, "data-page-tab": p.id, onclick: () => this.activatePage(p) },
          h("button", { class: "tab-select", type: "button", "aria-pressed": String(p === this.activePage), "aria-label": p.title, "data-tab-focus": `page-${p.id}-select` }, icon(p.icon, 14), h("span", { class: "tab-title" }, p.title)),
          h("button", { class: "tab-close", type: "button", "aria-label": `Close ${p.title}`, "data-tab-focus": `page-${p.id}-close`, title: `Close ${p.title}`, onclick: (e: Event) => (e.stopPropagation(), this.requestClosePage(p)) }, icon("x", 13)),
        );
        el.addEventListener("auxclick", (e) => (e as MouseEvent).button === 1 && this.requestClosePage(p));
        el.addEventListener("contextmenu", (e) => showMenu(e, [{ label: `Close ${p.title}`, action: () => this.requestClosePage(p) }]));
        shownTabs.add(p);
        return el;
      }),
    );
    // Status changes rebuild the tab strip. Keep keyboard focus on the same control
    // (or the selected tab if it was closed), never restore behind a modal or lock.
    if (focusKey && !this.vaultLocked && !isModalOpen()) {
      const buttons = Array.from(this.tabbar.querySelectorAll<HTMLButtonElement>("button[data-tab-focus]"));
      const restore = buttons.find(b => b.dataset.tabFocus === focusKey) ?? buttons.find(b => b.getAttribute("aria-pressed") === "true");
      restore?.focus({ preventScroll: true });
    }
    this.refreshSlots();
    this.renderStatusBar();
  }

  /**
   * Bottom bar for the focused pane: what it is, where it points, the SSH
   * round trip and cipher, then how long it has been connected and which pane.
   */
  private renderStatusBar() {
    const bar = $("status-bar");
    const p = this.activePage ? undefined : this.active?.focused;
    bar.classList.toggle("hidden", !p);
    if (!p || !this.active) return;
    const s = p.kind === "ssh" ? p.session : undefined;
    const host = s ? (s.host.includes(":") ? `[${s.host}]` : s.host) : "";
    const local = p.kind === "local" ? localWhere(p.shellId ?? "", p.title) : null;
    const target = s ? `${s.user}@${host}${s.port === 22 ? "" : `:${s.port}`}` : local ? local.folder : p.title;
    const panes = panesOf(this.active.root);
    const sep = () => h("span", { class: "sb-sep", "aria-hidden": "true" }, "|");
    const kind = kindOf(p);
    fill(bar,
      h("span", { class: "sb-group" },
        h("span", { class: `dot ${p.status}`, "aria-hidden": "true" }),
        h("span", { class: "mono sb-kind", title: kind.label }, kind.label.toUpperCase()),
        ...(local?.distro ? [sep(), h("span", { class: "mono sb-distro", title: "WSL distribution" }, local.distro)] : []),
        target ? sep() : null,
        target ? h("span", { class: "mono sb-target", title: target }, target) : null,
        ...(p.kind === "ssh" && p.status === "connected" ? [sep(), h("span", { class: "mono sb-rtt", "data-k": "rtt", title: "Round trip to the server" })] : []),
        ...(p.kind === "ssh" && p.cipher ? [sep(), h("span", { class: "mono muted sb-cipher", title: "Encryption negotiated with the server" }, p.cipher)] : []),
      ),
      h("span", { class: "sb-group sb-right mono" },
        this.broadcastActive ? h("span", { class: "sb-broadcast" }, "BROADCAST") : null,
        h("span", {}, "UTF-8"),
        ...(p.status === "connected" ? [sep(), h("span", { "data-k": "up", title: "Connected for" })] : []),
        sep(),
        h("span", { class: "sb-pane", title: `Pane ${panes.indexOf(p) + 1} of ${panes.length}` }, `PANE ${panes.indexOf(p) + 1}`),
      ),
    );
    if (p !== this.rttPane) {
      this.rttPane = p;
      this.rttAt = 0; // measure the newly focused connection right away
    }
    if (!this.statusTimer) this.statusTimer = window.setInterval(() => this.tickStatus(), 1000);
    this.tickStatus();
  }

  private rttPane: Pane | undefined;
  private rttAt = 0;
  private rttBusy = false;
  private statusTimer = 0;

  /** Once a second: the uptime, and every 5 s the focused SSH connection's round trip. */
  private tickStatus() {
    const bar = $("status-bar");
    const p = this.rttPane;
    if (document.hidden || bar.classList.contains("hidden") || !p || p !== this.active?.focused) return;
    const up = bar.querySelector("[data-k=up]");
    if (up && p.connectedAt) {
      const t = Math.floor((Date.now() - p.connectedAt) / 1000);
      const two = (n: number) => String(n).padStart(2, "0");
      up.textContent = `UP ${two(Math.floor(t / 3600))}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}`;
    }
    const rtt = bar.querySelector<HTMLElement>("[data-k=rtt]");
    if (rtt) {
      rtt.textContent = p.rtt === undefined ? "RTT ..." : p.rtt === null ? "RTT no reply" : `RTT ${p.rtt}ms`;
      rtt.dataset.level = p.rtt == null ? "bad" : p.rtt < 100 ? "ok" : p.rtt < 300 ? "slow" : "bad";
    }
    if (p.kind !== "ssh" || p.status !== "connected" || p.termId === null || this.rttBusy || Date.now() - this.rttAt < 5000) return;
    this.rttBusy = true;
    this.rttAt = Date.now();
    const id = p.termId;
    api.termRtt(id).then(
      (ms) => {
        if (p.termId === id) p.rtt = ms;
      },
      () => {},
    ).finally(() => {
      this.rttBusy = false;
      this.tickStatus();
    });
  }
}

/** Local date and time for file names: 2026-11-24_14-05-09. */
function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

/** A link in terminal output was clicked: show it as text, offer to copy. */
function showLink(uri: string) {
  return modal<void>("Link in terminal output", (close) => ({
    body: h(
      "div",
      { class: "form" },
      h("p", {}, "The program or server printed this link. Siakap doesn't open web pages; copy it if you want to visit it in your browser."),
      h("p", { class: "mono link-text" }, uri.length > 2000 ? uri.slice(0, 2000) + "..." : uri),
    ),
    actions: [
      h("button", { onclick: () => close() }, "Close"),
      h("button", { class: "primary", onclick: () => (api.clipboardWrite(uri).catch(() => {}), toast("Link copied.", "ok", 1500), close()) }, "Copy link"),
    ],
  }));
}

export async function chooseShell(): Promise<{ id: string; label: string } | null> {
  const shells = await api.shellsList();
  if (!shells.length) {
    await alertDialog("No shells", "No local shell was found.");
    return null;
  }
  return shells[0];
}

/** The server's keyboard-interactive questions (one-time codes, 2FA): the answers, or null if cancelled. */
export function signInDialog(req: Pick<KbdRequest, "name" | "instructions" | "prompts" | "server">, fallbackServer: string): Promise<string[] | null> {
  return modal<string[] | null>(
    req.name || "Sign-in question",
    (close) => {
      const inputs = req.prompts.map((p) => h("input", { type: p.echo ? "text" : "password", autocomplete: p.echo ? "off" : "one-time-code", spellcheck: "false" }) as HTMLInputElement);
      const submit = () => close(inputs.map((i) => i.value));
      inputs.forEach((i, n) =>
        i.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (n < inputs.length - 1) inputs[n + 1].focus();
          else submit();
        }),
      );
      return {
        body: h(
          "div",
          { class: "kbd-prompt" },
          h("p", { class: "muted small" }, `${req.server || fallbackServer} is asking:`),
          req.instructions ? h("p", { class: "pre" }, req.instructions) : null,
          ...req.prompts.map((p, n) => field(p.prompt.trim() || "Answer", inputs[n])),
        ),
        actions: [h("button", { type: "button", onclick: () => close(null) }, "Cancel"), h("button", { type: "button", class: "primary", onclick: submit }, "Sign in")],
        focus: inputs[0],
      };
    },
    { dismissValue: null },
  );
}
