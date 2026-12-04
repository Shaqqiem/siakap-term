// In-house plugins: scripts run in the app window with full access (like a
// userscript). Either pasted in by the admin (needs the admin password), or
// installed from a .siakap-plugin file signed by a key built into Siakap.
// Each plugin is a classic <script> from the siakapplugin: protocol.

import { invoke } from "@tauri-apps/api/core";
import { api, messageOf } from "./api";
import { kapiTap, type KapiEvent } from "./companion";
import { icon } from "./icons";
import { isWindows } from "./platform";
import { $, h, toast } from "./ui";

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
}

/** A `.siakap-plugin` file whose signature the backend has checked. */
export interface SignedPlugin {
  format: number;
  name: string;
  version: string;
  author: string;
  description: string;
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
};

const BASE = isWindows ? "http://siakapplugin.localhost/" : "siakapplugin://localhost/";
const loaded = new Map<string, string>(); // url → plugin name
let skipThisRun = false;

/** Hold Shift while unlocking to start without plugins (if one breaks the app). */
export function skipPluginsOnce() {
  skipThisRun = true;
}

type Listener = (ev: KapiEvent | { e: "ready" }) => void;
const listeners = new Set<Listener>();

/** Everything the app hands to plugins as `window.siakap`. */
export interface PluginHost {
  version: string;
  [k: string]: unknown;
}

function makeApi(host: PluginHost) {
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
      const b = h("button", { class: "plugin-btn", title: opts.title ?? opts.label, "aria-label": opts.title ?? opts.label }, icon(opts.icon ?? "play", 18), h("span", {}, opts.label));
      b.addEventListener("click", () => {
        try {
          void Promise.resolve(opts.onClick()).catch((e) => toast(`${opts.label}: ${messageOf(e)}`, "error"));
        } catch (e) {
          toast(`${opts.label}: ${messageOf(e)}`, "error");
        }
      });
      const before = opts.before ? document.getElementById(opts.before) : null;
      const rail = document.querySelector(".rail")!;
      if (before && before.parentElement === rail) rail.insertBefore(b, before);
      else rail.insertBefore(b, $("btn-lock"));
      return b;
    },
    /** Listen for app events: ready, unlock, connect, drop, running, ok, fail, touch, newkey, macroStart... */
    on(event: string, fn: (ev: KapiEvent | { e: "ready" }) => void) {
      const l: Listener = (ev) => {
        if (event === "*" || ev.e === event) fn(ev);
      };
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

let tapped = false;
function emit(ev: KapiEvent | { e: "ready" }) {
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
  const { plugins } = await pluginApi.list().catch(() => ({ on: false, plugins: [] as Plugin[] }));
  if (!plugins.some((p) => p.enabled)) return;
  const w = window as unknown as { siakap?: unknown };
  w.siakap ??= makeApi(host);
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
  for (const p of plugins.filter((x) => x.enabled)) {
    const url = `${BASE}${p.id}.js`;
    if (loaded.has(url)) continue;
    loaded.set(url, p.name);
    await new Promise<void>((done) => {
      const s = h("script", { src: url, crossorigin: "anonymous", "data-plugin": p.name });
      s.addEventListener("load", () => done());
      s.addEventListener("error", () => {
        toast(`Plugin "${p.name}" could not be loaded.`, "error");
        done();
      });
      document.head.append(s);
    });
  }
  emit({ e: "ready" });
}

/** Plugins that were loaded this run (turning one off needs a restart). */
export const isLoaded = (id: string) => loaded.has(`${BASE}${id}.js`);
