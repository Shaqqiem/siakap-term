// In-house plugins, like userscripts, served by the siakapplugin: protocol.
// - Full access: a classic <script> in the app window. Pasted in by the admin
//   (admin password), or installed from a file signed by a key built into Siakap.
// - Limited: any installed plugin file without `// @grant full`. It runs in a
//   sandboxed frame that can't reach the app or the backend, and can only ask
//   for the few things handled in `fromFrame` below.

import { invoke } from "@tauri-apps/api/core";
import { api, messageOf } from "./api";
import { kapiTap, type KapiEvent } from "./companion";
import { icon } from "./icons";
import { isWindows } from "./platform";
import { $, confirmDialog, h, toast } from "./ui";
import type { TabManager } from "./tabs";

export interface Plugin {
  id: string;
  name: string;
  code: string;
  enabled: boolean;
  version?: string;
  author?: string;
  description?: string;
  /** Set for plugins installed from a file signed by your team. */
  signature?: string;
  /** "full" (app window) or "" (limited, sandboxed). */
  grant?: string;
  /** Installed from a file by the user (after the full-access warning). */
  fromFile?: boolean;
}

/** A `.siakap-plugin` file whose signature the backend has checked. */
export interface SignedPlugin {
  format: number;
  name: string;
  version: string;
  author: string;
  description: string;
  grant: string;
  code: string;
  signature: string;
}

export const pluginApi = {
  list: () => invoke<{ on: boolean; plugins: Plugin[] }>("plugins_list"),
  setOn: (on: boolean, password: string | null = null) => invoke<void>("plugins_set_on", { on, password }),
  save: (plugin: Plugin) => invoke<string>("plugin_save", { plugin }),
  remove: (id: string) => invoke<void>("plugin_delete", { id }),
  setEnabled: (id: string, enabled: boolean) => invoke<void>("plugin_set_enabled", { id, enabled }),
  readFile: (path: string) => invoke<SignedPlugin>("plugin_read_file", { path }),
  installSigned: (file: SignedPlugin) => invoke<string>("plugin_install_signed", { file }),
  sources: () => invoke<PluginSourceView[]>("plugin_sources_list"),
  addSource: (input: string, branch: string, token: string) => invoke<PluginSourceView>("plugin_source_add", { input, branch, token }),
  removeSource: (id: string) => invoke<void>("plugin_source_remove", { id }),
  setSourceToken: (id: string, token: string) => invoke<void>("plugin_source_set_token", { id, token }),
  /** Reads every source's index.json (network: only call on a click). */
  market: () => invoke<MarketSource[]>("plugin_market_list"),
  marketGet: (sourceId: string, file: string, sha256: string) => invoke<SignedPlugin>("plugin_market_get", { sourceId, file, sha256 }),
};

/** A plugin source as the web view sees it (its token stays in the backend). */
export interface PluginSourceView {
  id: string;
  url: string;
  branch: string;
  hasToken: boolean;
}
export interface MarketEntry {
  name: string;
  version: string;
  author: string;
  description: string;
  file: string;
  sha256: string;
}
export interface MarketSource {
  source: PluginSourceView;
  plugins: MarketEntry[];
  error: string | null;
}

const BASE = isWindows ? "http://siakapplugin.localhost/" : "siakapplugin://localhost/";
const loaded = new Map<string, string>(); // script url → plugin name (full access)
const loadedIds = new Set<string>();
// Names running this run: a plugin removed and installed again (new id) must not start a second copy.
const loadedNames = new Set<string>();
let skipThisRun = false;

/** Hold Shift while unlocking to start without plugins (if one breaks the app). */
export function skipPluginsOnce() {
  skipThisRun = true;
}

let panelSeq = 0;
let loadSeq = 0;
type Listener = (ev: KapiEvent | { e: "ready" }) => void;
const listeners = new Set<Listener>();

/** What one loaded plugin added, so it can be removed or reloaded without a restart. */
interface Owned {
  name: string;
  els: HTMLElement[];
  listeners: Listener[];
  timers: Set<number>;
  cleanups: (() => void)[];
  url?: string;
  script?: HTMLScriptElement;
  frame?: { win: Window; el: HTMLIFrameElement };
}
const owned = new Map<string, Owned>(); // plugin id → what it added

/** Everything the app hands to plugins as `window.siakap`. */
export interface PluginHost {
  version: string;
  [k: string]: unknown;
}

function makeApi(host: PluginHost, own?: Owned) {
  const keep = <T extends HTMLElement>(el: T) => (own?.els.push(el), el);
  return {
    ...host,
    /** The app's whole backend API (sessions, terminals, settings, security key...). */
    api,
    /** Call any backend command by name. */
    invoke,
    h,
    icon,
    toast,
    /** Add a rail button. `before`: the id of a rail button to sit above, e.g. "btn-security-key". */
    addButton(opts: { label: string; icon?: string; title?: string; before?: string; onClick: () => unknown }) {
      return keep(railButton(opts.label, opts.icon ?? "play", opts.title ?? opts.label, opts.before ?? "", () => {
        try {
          void Promise.resolve(opts.onClick()).catch((e) => toast(`${opts.label}: ${messageOf(e)}`, "error"));
        } catch (e) {
          toast(`${opts.label}: ${messageOf(e)}`, "error");
        }
      }));
    },
    /**
     * Run one command in the background and get its output; nothing is typed into a terminal.
     * shell: "wsl:<distro>", "pwsh", "powershell" or "cmd" (default: the first WSL distro, else PowerShell).
     */
    async run(command: string, opts: { shell?: string; timeoutSecs?: number } = {}) {
      let shell = opts.shell;
      if (!shell) {
        const all = await api.shellsList();
        shell = (all.find((s) => s.id.startsWith("wsl:")) ?? all.find((s) => s.id === "pwsh" || s.id === "powershell") ?? all[0])?.id ?? "";
      }
      return invoke<{ ok: boolean; stdout: string; stderr: string }>("plugin_run", { shell, command, timeoutSecs: opts.timeoutSecs ?? 30 });
    },
    /** A side panel of the plugin's own, opened by a rail button like Sessions. Returns the panel to fill. */
    panel(opts: { label: string; icon?: string; title?: string }) {
      const id = `plugin-${++panelSeq}`;
      const el = h("section", { id: `panel-${id}`, class: "panel-body plugin-panel hidden" });
      $("panel").append(keep(el));
      const b = keep(railButton(opts.label, opts.icon ?? "grid", opts.title ?? opts.label, "", () => {}));
      Object.assign(b.dataset, { panel: id });
      b.setAttribute("aria-controls", el.id);
      b.setAttribute("aria-pressed", "false");
      return el;
    },
    /** Listen for app events: ready, unlock, connect, drop, running, ok, fail, touch, newkey, macroStart... */
    on(event: string, fn: (ev: KapiEvent | { e: "ready" }) => void) {
      const l: Listener = (ev) => {
        if (event === "*" || ev.e === event) fn(ev);
      };
      listeners.add(l);
      own?.listeners.push(l);
      return () => listeners.delete(l);
    },
    /** Called when the plugin is removed, switched off, updated or refreshed: undo anything Siakap can't see. */
    onUnload(fn: () => void) {
      own?.cleanups.push(fn);
    },
  };
}

// Each full-access plugin's code runs inside a function given its own `siakap`
// and timers that are tracked (the backend wraps it: see wrap_plugin).
(window as unknown as { __siakapPlugin: (id: string) => unknown[] }).__siakapPlugin = (id: string) => {
  const own = owned.get(id);
  const timer = (start: typeof window.setTimeout, once: boolean) =>
    (fn: (...a: unknown[]) => void, ms?: number, ...args: unknown[]) => {
      const t: number = start((...a: unknown[]) => {
        if (once) own?.timers.delete(t);
        fn(...a);
      }, ms, ...args);
      own?.timers.add(t);
      return t;
    };
  return [makeApi(hostRef!, own), timer(window.setTimeout.bind(window), true), timer(window.setInterval.bind(window), false)];
};

/** Stop a loaded plugin and take away what it added. False if it wasn't running. */
export function unloadPlugin(id: string): boolean {
  const o = owned.get(id);
  if (!o) return false;
  owned.delete(id);
  for (const fn of o.cleanups) {
    try {
      fn();
    } catch (e) {
      toast(`Plugin "${o.name}": ${messageOf(e)}`, "error");
    }
  }
  for (const t of o.timers) {
    clearTimeout(t);
    clearInterval(t);
  }
  for (const l of o.listeners) listeners.delete(l);
  for (const el of o.els) {
    // Its panel was open: go back to Sessions rather than an empty panel.
    if (el.classList.contains("plugin-panel") && !el.classList.contains("hidden")) document.querySelector<HTMLButtonElement>('.rail button[data-panel="sessions"]')?.click();
    el.remove();
  }
  if (o.frame) {
    frames.delete(o.frame.win);
    o.frame.el.remove();
  }
  o.script?.remove();
  if (o.url) loaded.delete(o.url);
  loadedIds.delete(id);
  loadedNames.delete(o.name);
  return true;
}

/** Stop every loaded plugin (before loading them all again). */
export function unloadAll() {
  for (const id of [...owned.keys()]) unloadPlugin(id);
}

/** Limited plugins: frame window → its plugin. */
const frames = new Map<Window, { name: string; buttons: number; frame: HTMLIFrameElement; own: Owned }>();
const MAX_BUTTONS = 8;
const FRAME_CSP = `default-src 'none'; script-src ${BASE}sandbox/`;

function railButton(label: string, iconName: string, title: string, before: string, onClick: () => void) {
  const b = h("button", { class: "plugin-btn", title, "aria-label": title, "data-key": `${label}|${title}` }, icon(iconName || "play", 18), h("span", {}, label));
  b.addEventListener("click", onClick);
  const rail = document.querySelector(".rail")!;
  const order = savedOrder();
  const key = b.dataset.key!;
  // Where the user dragged it last time: before the same neighbour, or last.
  // shortcut: a neighbour that is another plugin's button loading later isn't found, so the plugin's own spot is used.
  const mine = key in order ? (order[key] ? railChildren(rail).find((x) => railId(x) === order[key]) : null) : undefined;
  const at = before ? document.getElementById(before) : null;
  if (mine !== undefined) rail.insertBefore(b, mine ?? null);
  else if (at && at.parentElement === rail) rail.insertBefore(b, at);
  else rail.insertBefore(b, $("btn-lock"));
  bindRailMove(b, rail);
  return b;
}

// Plugin buttons can be dragged (or moved with Alt+Up/Down) anywhere on the rail.
const ORDER_KEY = "siakap.pluginRailOrder";
const railChildren = (rail: Element) => [...rail.children] as HTMLElement[];
const railId = (x: HTMLElement) => x.dataset.key || x.id || x.dataset.panel || (x.classList.contains("rail-spacer") ? "spacer" : "");
function savedOrder(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(ORDER_KEY) || "{}");
  } catch {
    return {};
  }
}
function rememberPlace(b: HTMLElement) {
  const o = savedOrder();
  let n = b.nextElementSibling as HTMLElement | null;
  while (n && !railId(n)) n = n.nextElementSibling as HTMLElement | null;
  o[b.dataset.key!] = n ? railId(n) : "";
  try {
    localStorage.setItem(ORDER_KEY, JSON.stringify(o));
  } catch {
    /* storage unavailable: the order lasts until restart */
  }
}
function bindRailMove(b: HTMLElement, rail: Element) {
  const visible = () => railChildren(rail).filter((x) => x !== b && railId(x) && x.getBoundingClientRect().height > 0);
  b.addEventListener("keydown", (e) => {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const others = visible();
    const y = b.getBoundingClientRect().top;
    if (e.key === "ArrowUp") {
      const prev = others.filter((x) => x.getBoundingClientRect().top < y).pop();
      if (prev) rail.insertBefore(b, prev);
    } else {
      const next = others.find((x) => x.getBoundingClientRect().top > y);
      if (next) rail.insertBefore(b, next.nextElementSibling);
    }
    b.focus();
    rememberPlace(b);
  });
  b.addEventListener("pointerdown", (down) => {
    if (down.button !== 0) return;
    let active = false;
    const move = (e: PointerEvent) => {
      if (!active) {
        if (Math.abs(e.clientY - down.clientY) < 6) return;
        active = true;
        try {
          b.setPointerCapture(e.pointerId);
        } catch {
          /* the pointer is already gone */
        }
        b.classList.add("rail-dragging");
        document.body.classList.add("is-dragging");
      }
      const over = visible().find((x) => {
        const r = x.getBoundingClientRect();
        return e.clientY >= r.top && e.clientY <= r.bottom;
      });
      if (!over) return;
      const r = over.getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        if (b.nextElementSibling !== over) rail.insertBefore(b, over);
      } else if (over.nextElementSibling !== b) rail.insertBefore(b, over.nextElementSibling);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!active) return;
      b.classList.remove("rail-dragging");
      document.body.classList.remove("is-dragging");
      // The drop isn't a click.
      const block = (c: Event) => (c.stopPropagation(), c.preventDefault());
      window.addEventListener("click", block, true);
      setTimeout(() => window.removeEventListener("click", block, true), 0);
      rememberPlace(b);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  });
}

/** A request from a limited plugin's frame. Everything in `m` is untrusted. */
async function fromFrame(host: PluginHost, f: { name: string; buttons: number; frame: HTMLIFrameElement; own: Owned }, m: Record<string, unknown>) {
  const str = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max);
  if (m.op === "toast") {
    const kind = m.kind === "ok" || m.kind === "error" ? m.kind : "info";
    // Named, so a plugin can't pass itself off as Siakap.
    toast(`${f.name}: ${str(m.text, 300)}`, kind);
  } else if (m.op === "error") {
    toast(`Plugin "${f.name}": ${str(m.message, 300)}`, "error", 8000);
  } else if (m.op === "button") {
    if (++f.buttons > MAX_BUTTONS) return;
    const id = m.id;
    const label = str(m.label, 12) || f.name.slice(0, 12);
    const title = `${label}${m.title ? `: ${str(m.title, 80)}` : ""} (plugin ${f.name})`;
    f.own.els.push(railButton(label, str(m.icon, 40), title, str(m.before, 40), () => f.frame.contentWindow?.postMessage({ op: "click", id }, "*")));
  } else if (m.op === "type") {
    // Tabs, line breaks and printable text only: no escape sequences.
    const text = String(m.text ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").slice(0, 4096);
    const tabs = host.tabs as TabManager;
    const pane = tabs.focusedPane;
    if (!text) return;
    if (!pane) return void toast(`${f.name}: no terminal is focused.`, "info");
    if (/[\r\n]/.test(text)) {
      const body = h("div", {}, h("p", {}, `The plugin "${f.name}" wants to type this into the focused terminal. It may run when typed:`), h("pre", { class: "plugin-type-preview" }, text));
      if (!(await confirmDialog("Plugin wants to type", body, "Type it"))) return;
      if (tabs.focusedPane !== pane || pane.disposed) return;
    }
    pane.term.paste(text);
  }
}

window.addEventListener("message", (e) => {
  const f = e.source ? frames.get(e.source as Window) : undefined;
  if (!f || !e.data || typeof e.data !== "object" || e.data.siakapPlugin !== 1) return;
  void fromFrame(hostRef!, f, e.data as Record<string, unknown>);
});
let hostRef: PluginHost | null = null;

let tapped = false;
function emit(ev: KapiEvent | { e: "ready" }) {
  // Limited plugins get the event's name only (its details may name hosts or sessions).
  if (ev.e !== "ready") for (const [w] of frames) w.postMessage({ op: "event", e: ev.e }, "*");
  for (const l of listeners) {
    try {
      l(ev);
    } catch (e) {
      toast(`A plugin failed: ${messageOf(e)}`, "error");
    }
  }
}

/** Load every enabled plugin not loaded yet. Call after unlocking and after changes. */
export async function loadPlugins(host: PluginHost) {
  if (skipThisRun) {
    skipThisRun = false;
    toast("Started without plugins (Shift was held).", "info");
    return;
  }
  // While the admin switch is off the backend lists (and serves) only signed plugins.
  hostRef = host;
  const { plugins } = await pluginApi.list().catch(() => ({ on: false, plugins: [] as Plugin[] }));
  if (!plugins.some((p) => p.enabled)) return;
  const fresh: Owned[] = [];
  if (!tapped) {
    tapped = true;
    kapiTap(emit);
    // Errors thrown later inside a plugin (timers, handlers): say which plugin
    // when the web view tells us, and keep them out of the app's crash notice.
    // Some systems hide details of scripts from another origin ("Script error.").
    window.addEventListener(
      "error",
      (e) => {
        const name = loaded.get(e.filename) ?? (!e.filename && e.message === "Script error." && loaded.size ? "" : null);
        if (name === null) return;
        e.stopImmediatePropagation();
        toast(name ? `Plugin "${name}": ${e.message}` : "A plugin hit an error. This system hides the details, so check your plugins' code.", "error", 8000);
      },
      true,
    );
  }
  for (const p of plugins.filter((x) => x.enabled && x.grant !== "full")) {
    if (loadedIds.has(p.id) || loadedNames.has(p.name)) continue;
    loadedIds.add(p.id);
    loadedNames.add(p.name);
    const own: Owned = { name: p.name, els: [], listeners: [], timers: new Set(), cleanups: [] };
    owned.set(p.id, own);
    // Opaque origin (no allow-same-origin): no access to this window, and the
    // backend refuses its calls. Its own CSP also blocks every request.
    const srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}"><script src="${BASE}sandbox/runtime.js"></script><script src="${BASE}sandbox/${p.id}.js?r=${++loadSeq}"></script>`;
    const frame = h("iframe", { sandbox: "allow-scripts", srcdoc, class: "plugin-frame", "aria-hidden": "true", tabindex: "-1", "data-plugin": p.name }) as HTMLIFrameElement;
    frame.addEventListener("load", () => {
      frame.contentWindow?.postMessage({ op: "init", version: host.version }, "*");
      frame.contentWindow?.postMessage({ op: "event", e: "ready" }, "*");
    });
    document.body.append(frame);
    own.frame = { win: frame.contentWindow!, el: frame };
    frames.set(frame.contentWindow!, { name: p.name, buttons: 0, frame, own });
  }
  const full = plugins.filter((x) => x.enabled && x.grant === "full");
  if (full.length) (window as unknown as { siakap?: unknown }).siakap ??= makeApi(host);
  for (const p of full) {
    if (loadedIds.has(p.id) || loadedNames.has(p.name)) continue;
    // A new address each load, so a refresh or update gets the current code.
    const url = `${BASE}${p.id}.js?r=${++loadSeq}`;
    loadedIds.add(p.id);
    loadedNames.add(p.name);
    loaded.set(url, p.name);
    const own: Owned = { name: p.name, els: [], listeners: [], timers: new Set(), cleanups: [], url };
    owned.set(p.id, own);
    fresh.push(own);
    await new Promise<void>((done) => {
      const s = h("script", { src: url, crossorigin: "anonymous", "data-plugin": p.name }) as HTMLScriptElement;
      own.script = s;
      s.addEventListener("load", () => done());
      s.addEventListener("error", () => {
        // Try again next time (e.g. Siakap locked while it loaded).
        unloadPlugin(p.id);
        toast(`Plugin "${p.name}" could not be loaded.`, "error");
        done();
      });
      document.head.append(s);
    });
  }
  // The first time everyone hears "ready"; after a refresh only the plugins just loaded do.
  if (!readySent) {
    readySent = true;
    emit({ e: "ready" });
  } else
    for (const l of fresh.flatMap((o) => o.listeners)) {
      try {
        l({ e: "ready" });
      } catch (e) {
        toast(`A plugin failed: ${messageOf(e)}`, "error");
      }
    }
}
let readySent = false;

/** Plugins running now. */
export const isLoaded = (id: string) => loadedIds.has(id);
