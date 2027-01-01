import { matchesSearch } from "./searchmatch";
// Settings, shown as its own tab: a section list on the left (with search) and
// compact rows on the right. Every change is saved straight away.
import { SaveQueue } from "./savequeue";
import { isMac, isWindows } from "./platform";
import { icon, iconPackFor, iconVariant, type IconPack } from "./icons";

const PACK_NAMES: Record<IconPack, string> = { line: "Line", solid: "Solid", pixel: "Pixel", tiles: "Tiles", neon: "Neon", iso: "Isometric 3D", badges: "Badges", doodle: "Doodle", emoji: "Emoji" };
import { api, Channel, messageOf, type AnimStyle, type UiStyle, type KnownHost, type RedactedSession, type Settings, type ShellInfo, type TerminalTheme } from "./api";
import { BUILTIN_THEMES, DEFAULT_PALETTE, currentTheme, exportTheme, parseThemes, uniqueName, withTheme } from "./themes";
import { alertDialog, confirmDialog, field, h, modal, promptDialog, select, showMenu, toast } from "./ui";
import { play } from "./sound";
import { openReport } from "./report";
import { loader } from "./loader";
import DOTO_OFL from "./assets/fonts/Doto-OFL.txt?raw";
import { openThemeEditor } from "./themeeditor";
import { searchEgg, versionClicked } from "./eggs";
import { accentOf, appColours, setGlass } from "./skin";
import { wallpaperChanged } from "./wallpaper";
import { version as APP_VERSION } from "../package.json";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ACTIONS, comboLabel, comboOf, keysFor, stealsFromTerminal, usableCombo, usedBy, type ActionId } from "./keys";
import { pickAnimation } from "./anim/index";
import { SCRAMBLED_NOTE, exportBackup } from "./bulk";
import type { Workspace } from "./workspace";
import { pluginApi, unloadAll, unloadPlugin, type Plugin, type SignedPlugin } from "./plugins";
import { browsePlugins, sourcesBlock } from "./pluginmarket";

let fontCache: { name: string; monospace: boolean }[] | null = null;

interface Section {
  id: string;
  title: string;
  icon: string;
  build: () => (HTMLElement | null)[];
  /** Spans both columns. */
  wide?: boolean;
}

interface Category {
  id: string;
  title: string;
  icon: string;
  sections: Section[];
}

type Opt = [string, string];

/** Mouse and fixed keys (not changeable). */
const FIXED_SHORTCUTS: [string, string][] = [
  ["Ctrl + mouse wheel", "Zoom the terminal in or out"],
  ["Right-click", "Paste, or copy when text is selected (if turned on under Mouse and clipboard)"],
  ["Shift+right-click", "Terminal menu"],
  ["Esc", "Stop a running macro"],
  ["Middle-click a tab", "Close it"],
];

export class SettingsPanel {
  /** The page's content (id "panel-settings"). */
  readonly el = h("div", { id: "panel-settings", class: "settings-page" });
  private s!: Settings;
  private saves = new SaveQueue();
  private revision = 0;
  private generation = 0;
  /** The settings as last saved; Discard goes back to these. */
  private saved: Settings | null = null;

  /** Lock: drop unsaved changes. */
  cancelPending() {
    this.generation++;
    this.revision++;
    this.saved = null;
  }

  /** Changes shown but not saved yet. */
  get dirty(): boolean {
    return !!this.saved && JSON.stringify(this.saved) !== JSON.stringify(this.s);
  }
  private status = h("span", { class: "save-status muted small", role: "status" });
  private query = "";
  /** Which collapsible lists are open (kept across redraws). */
  private folds: Record<string, boolean> = {};
  private scrollTo = "";
  private saveBtn = h("button", { type: "button", class: "primary small-btn", "data-f": "settings-save", title: "Keep these changes (Ctrl+S)" }, "Save") as HTMLButtonElement;
  private discardBtn = h("button", { type: "button", class: "small-btn", "data-f": "settings-discard", title: "Put back the settings as they were last saved" }, "Discard") as HTMLButtonElement;
  /** Set by main.ts: show the screensaver now. */
  onPreviewScreensaver?: () => void;
  /** Set by main.ts: open the fishing game. */
  onPlayFishing?: () => void;
  /** Set by main.ts: open Siakap Hunter. */
  onPlayHunter?: () => void;
  /** Set by main.ts: open Cyber Swarm. */
  onPlaySwarm?: () => void;
  /** Set by main.ts: open Kopitiam Chaos. */
  onPlayKopitiam?: () => void;
  /** Set by main.ts: delete all sessions or macros (asks first). */
  onDeleteAll?: (kind: "sessions" | "macros") => void;
  /** Set by main.ts: how many macros there are, and how many ask to be edited before running. */
  macroCounts?: () => { total: number; asking: number };
  /** Set by main.ts: turn "edit before run" on or off for all macros. */
  onMacroReview?: (review: boolean) => Promise<void>;
  /** Set by main.ts: whether usbipd-win and WSL are installed (Windows). */
  keyAvailability: { usbipd: boolean; wsl: boolean } | null = null;

  constructor(
    private onSaved: (s: Settings) => void,
    private onTour: (kind: "full" | "whatsNew") => void = () => {},
  ) {
    this.el.addEventListener("keydown", (e) => {
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void this.save();
      }
    });
    this.saveBtn.onclick = () => void this.save();
    this.discardBtn.onclick = () => this.discard();
  }

  /** Set by main.ts: load plugins that were just installed or switched on. */
  onPluginsChanged?: () => void;
  /** Set by main.ts: the vault's password mode changed. */
  onPasswordModeChanged?: () => void;
  /** Set by main.ts: import a backup (same flow as the Macros panel). */
  onImportBackup?: () => void;
  /** The category shown when not searching. */
  private category = "general";
  /** Set by main.ts: show a section (used by the tour). */
  show(section: string) {
    this.scrollTo = section;
    void this.render();
  }

  // ------------------------------------------------------------ saving

  /** Merge a change into the settings and show it at once; Save keeps it. */
  private set(patch: Partial<Settings>, rerender = false) {
    this.s = { ...this.s, ...patch };
    this.onSaved(this.s); // apply at once (theme, fonts, ...)
    this.syncSave();
    if (rerender) void this.render(true);
  }

  private syncSave() {
    const dirty = this.dirty;
    this.saveBtn.disabled = this.discardBtn.disabled = !dirty;
    this.status.textContent = dirty ? "Unsaved changes" : this.saved ? "All changes saved" : "";
    this.el.classList.toggle("dirty", dirty);
  }

  /** Keep the changes. Resolves false if saving failed. */
  save(): Promise<boolean> {
    const generation = this.generation;
    const snapshot = this.s;
    this.status.textContent = "Saving...";
    return this.saves.run(async () => {
      try {
        const saved = await api.settingsSave(snapshot);
        if (generation !== this.generation) return false;
        this.saved = saved;
        // A change made while saving stays unsaved.
        if (this.s === snapshot) this.s = saved;
        this.onSaved(this.s);
        this.syncSave();
        return true;
      } catch (e) {
        if (generation === this.generation) {
          this.syncSave();
          toast(messageOf(e), "error");
        }
        return false;
      }
    });
  }

  /** Put back the settings as they were last saved. */
  discard() {
    if (!this.saved || !this.dirty) return;
    this.s = this.saved;
    this.onSaved(this.s);
    this.syncSave();
    void this.render(true);
  }

  /** Before the Settings tab closes: ask about unsaved changes. False keeps it open. */
  async confirmLeave(): Promise<boolean> {
    if (!this.dirty) return true;
    const choice = await modal<"save" | "discard" | null>(
      "Save your changes?",
      (close) => ({
        body: h("p", {}, "Some settings were changed but not saved."),
        actions: [
          h("button", { type: "button", onclick: () => close(null) }, "Cancel"),
          h("button", { type: "button", "data-f": "leave-discard", onclick: () => close("discard") }, "Discard"),
          h("button", { type: "button", class: "primary", "data-f": "leave-save", onclick: () => close("save") }, "Save"),
        ],
      }),
      { dismissValue: null },
    );
    if (choice === "save") return this.save();
    if (choice === "discard") this.discard();
    return choice === "discard";
  }

  // ------------------------------------------------------------ controls

  private row(label: string, desc: string, control: HTMLElement | null, opts: { extra?: HTMLElement | null; cls?: string } = {}) {
    return h(
      "div",
      { class: `set-row ${opts.cls ?? ""}`, "data-search": `${label} ${desc}`.toLowerCase() },
      h("div", { class: "set-text" }, h("div", { class: "set-label" }, label), desc ? h("div", { class: "set-desc" }, desc) : null),
      h("div", { class: "set-control" }, control),
      opts.extra ?? null,
    );
  }

  /** On/off switch. A `label.check` so clicking the text toggles it too. */
  private toggle<K extends keyof Settings>(key: K, label: string, desc = "", after?: (v: boolean) => void) {
    const input = h("input", { type: "checkbox", class: "switch", checked: !!this.s[key] }) as HTMLInputElement;
    input.addEventListener("change", () => {
      this.set({ [key]: input.checked } as Partial<Settings>);
      after?.(input.checked);
    });
    return h(
      "label",
      { class: "set-row check", "data-search": `${label} ${desc}`.toLowerCase() },
      h("div", { class: "set-text" }, h("div", { class: "set-label" }, label), desc ? h("div", { class: "set-desc" }, desc) : null),
      h("div", { class: "set-control" }, input),
    );
  }

  private choice<K extends keyof Settings>(key: K, label: string, desc: string, options: Opt[], parse: (v: string) => Settings[K] = (v) => v as Settings[K], rerender = false) {
    const sel = select(options, String(this.s[key]));
    sel.addEventListener("change", () => this.set({ [key]: parse(sel.value) } as Partial<Settings>, rerender));
    return this.row(label, desc, sel);
  }

  private number<K extends keyof Settings>(key: K, label: string, desc: string, min: number, max: number, step: number, unit = "") {
    const input = h("input", { type: "number", min, max, step, value: String(this.s[key]) }) as HTMLInputElement;
    input.addEventListener("change", () => {
      const v = Math.min(max, Math.max(min, Number(input.value) || min));
      input.value = String(v);
      this.set({ [key]: v } as Partial<Settings>);
    });
    return this.row(label, desc, h("div", { class: "inline num" }, input, unit ? h("span", { class: "muted small" }, unit) : null));
  }

  private sub(title: string) {
    return h("div", { class: "set-subhead set-group", "data-search": title.toLowerCase() }, title);
  }

  private textSetting<K extends keyof Settings>(key: K, label: string, desc: string, placeholder = "") {
    const input = h("input", { value: String(this.s[key] ?? ""), spellcheck: "false", placeholder }) as HTMLInputElement;
    input.addEventListener("change", () => this.set({ [key]: input.value.trim() } as Partial<Settings>));
    return this.row(label, desc, input);
  }

  // ------------------------------------------------------------ render

  async render(keepScroll = false) {
    const el = this.el;
    const generation = this.generation;
    const revision = this.revision;
    let hosts: KnownHost[];
    let shells: ShellInfo[];
    let sessions: RedactedSession[];
    let vs: Awaited<ReturnType<typeof api.vaultStatus>>;
    let workspaces: Workspace[];
    try {
      // A redraw after a change keeps the settings being edited (a save may still be pending).
      // Unsaved changes stay on screen across redraws and reopening.
      const fresh = (keepScroll || this.dirty) && this.s ? Promise.resolve(this.s) : api.settingsGet();
      let loaded: Settings;
      [loaded, hosts, shells, { sessions }, vs, workspaces] = await Promise.all([fresh, api.knownHostsList(), api.shellsList(), api.sessionsList(), api.vaultStatus(), api.workspacesList().catch(() => [])]);
      if (generation !== this.generation) return;
      if (revision === this.revision) {
        if (!this.saved || !this.dirty) this.saved = loaded;
        this.s = loaded;
      }
    } catch (e) {
      if (generation === this.generation) el.replaceChildren(h("p", { class: "error" }, messageOf(e)));
      return;
    }
    fontCache ??= await api.fontsList().catch(() => []);
    if (generation !== this.generation) return;
    const scroller = el.querySelector(".settings-body") as HTMLElement | null;
    const top = keepScroll && scroller ? scroller.scrollTop : 0;

    const categories: Category[] = [
      { id: "general", title: "General", icon: "settings", sections: [
        { id: "startup", title: "Startup and window", icon: "play", build: () => this.startup(shells, sessions, workspaces) },
        { id: "tabs", title: "Tabs", icon: "grid", build: () => this.tabRows() },
      ] },
      { id: "terminal", title: "Terminal", icon: "terminal", sections: [
        { id: "terminal", title: "Scrolling and bell", icon: "terminal", build: () => this.terminal() },
        { id: "mouse", title: "Mouse and clipboard", icon: "paste", build: () => this.mouse() },
        { id: "logs", title: "Session logs", icon: "file", build: () => this.logs() },
      ] },
      { id: "connections", title: "Connections", icon: "remote", sections: [
        { id: "connections", title: "SSH", icon: "remote", build: () => this.connections() },
        { id: "serial", title: "Serial and SFTP", icon: "terminal", build: () => this.serialRows() },
      ] },
      { id: "appearance", title: "Appearance", icon: "palette", sections: [
        { id: "appearance", title: "Theme", icon: "palette", build: () => this.appearance(), wide: true },
        { id: "text", title: "Text and cursor", icon: "terminal", build: () => this.textAndCursor() },
        { id: "interface", title: "Interface", icon: "grid", build: () => this.interfaceRows() },
        { id: "style", title: "Style and motion", icon: "palette", build: () => this.styleAndMotion(), wide: true },
        { id: "sound", title: "Sound and effects", icon: "sound", build: () => this.sound() },
      ] },
      { id: "shortcuts", title: "Shortcuts", icon: "keyboard", sections: [
        { id: "keys", title: "Keyboard shortcuts", icon: "keyboard", build: () => this.shortcuts(), wide: true },
        { id: "macros", title: "Macros", icon: "macros", build: () => this.macros() },
      ] },
      { id: "security", title: "Security", icon: "lock", sections: [
        { id: "security", title: "Vault and security key", icon: "lock", build: () => this.security(vs) },
        { id: "hosts", title: `Trusted servers (${hosts.length})`, icon: "shield", build: () => this.hosts(hosts) },
        { id: "plugins", title: "Plugins", icon: "grid", build: () => this.plugins() },
      ] },
      { id: "backup", title: "Backup", icon: "export", sections: [
        { id: "backup", title: "Export and restore", icon: "export", build: () => this.backup() },
        { id: "sessions", title: "Sessions", icon: "sessions", build: () => this.sessionsSection(sessions.length) },
      ] },
      { id: "about", title: "About", icon: "logo", sections: [
        { id: "about", title: "About", icon: "logo", build: () => this.about() },
      ] },
    ];
    if (this.scrollTo) this.category = categories.find((c) => c.sections.some((x) => x.id === this.scrollTo) || c.id === this.scrollTo)?.id ?? this.category;

    const body = h("div", { class: "settings-body" });
    const nav = h("nav", { class: "settings-nav", "aria-label": "Settings categories" });
    const show = (id: string) => {
      this.category = id;
      body.querySelectorAll<HTMLElement>(".set-page").forEach((p) => p.classList.toggle("hidden", !this.query.trim() && p.dataset.cat !== id));
      nav.querySelectorAll<HTMLElement>(".set-nav-item").forEach((b) => {
        b.classList.toggle("active", b.dataset.target === id);
        b.setAttribute("aria-current", String(b.dataset.target === id));
      });
    };
    for (const cat of categories) {
      const grid = h("div", { class: "set-grid" });
      for (const sec of cat.sections) {
        const card = h("section", { class: `set-section${sec.wide ? " wide" : ""}`, id: `set-${sec.id}`, "data-section": sec.id }, h("h2", {}, icon(sec.icon, 17), sec.title), ...sec.build());
        if (sec.id === "about") {
          let n = 0;
          let timer = 0;
          card.querySelector("h2 .icon")?.addEventListener("click", () => {
            n++;
            window.clearTimeout(timer);
            timer = window.setTimeout(() => (n = 0), 3000);
            if (n >= 7) {
              n = 0;
              this.onAdmin?.();
            }
          });
        }
        grid.append(card);
      }
      body.append(h("div", { class: "set-page", "data-cat": cat.id }, h("h2", { class: "set-page-title" }, cat.title), grid));
      nav.append(
        h("button", { class: "set-nav-item", "data-target": cat.id, onclick: () => { if (search.value) clear(); show(cat.id); body.scrollTop = 0; } },
          icon(cat.icon, 15), h("span", {}, cat.title), h("span", { class: "set-count hidden" })),
      );
    }
    const empty = h("p", { class: "muted set-empty hidden", role: "status" }, "No setting matches your search.");
    body.append(empty);

    const search = h("input", { type: "search", class: "set-search", placeholder: "Search all settings", "aria-label": "Search all settings", spellcheck: "false", value: this.query }) as HTMLInputElement;
    const filter = () => {
      this.query = search.value;
      const q = search.value.trim().toLowerCase();
      unmark(body);
      let any = false;
      body.querySelectorAll<HTMLElement>(".set-page").forEach((page) => {
        let pageHits = 0;
        page.querySelectorAll<HTMLElement>(".set-section").forEach((sec) => {
          let shown = 0;
          const heading = sec.querySelector("h2")?.textContent ?? "";
          sec.querySelectorAll<HTMLElement>("[data-search]").forEach((r) => {
            const hit = matchesSearch(q, r.dataset.search ?? "", heading);
            r.classList.toggle("hidden", !hit);
            if (hit) shown++;
          });
          const blocks = sec.querySelectorAll(".set-block");
          blocks.forEach((b) => {
            if (!b.hasAttribute("data-search")) b.classList.toggle("hidden", !matchesSearch(q, heading));
          });
          const visible = shown > 0 || (!q && blocks.length > 0);
          sec.classList.toggle("hidden", !visible);
          pageHits += shown;
        });
        const count = nav.querySelector<HTMLElement>(`[data-target="${page.dataset.cat}"] .set-count`);
        if (count) {
          count.textContent = q && pageHits ? String(pageHits) : "";
          count.classList.toggle("hidden", !q || !pageHits);
        }
        nav.querySelector<HTMLElement>(`[data-target="${page.dataset.cat}"]`)?.classList.toggle("dim", !!q && !pageHits);
        page.classList.toggle("no-hits", !!q && !pageHits);
        any ||= !q || pageHits > 0;
      });
      body.classList.toggle("searching", !!q);
      show(this.category);
      if (q) mark(body, q);
      body.querySelectorAll<HTMLDetailsElement>("details.set-fold").forEach((d) => {
        if (q && d.querySelector("[data-search]:not(summary):not(.hidden)")) {
          d.open = true;
          d.querySelector("summary")?.classList.remove("hidden");
        }
      });
      empty.textContent = searchEgg(q, accentOf(this.s)) ? "No setting by that name, but here's one swimming past." : "No setting matches your search.";
      empty.classList.toggle("hidden", any);
    };
    const clear = () => {
      search.value = "";
      filter();
    };
    search.addEventListener("input", filter);
    search.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && search.value) {
        e.stopPropagation();
        clear();
      }
    });

    el.classList.toggle("menu-top", this.s.settingsMenu === "top");
    el.replaceChildren(
      h(
        "aside",
        { class: "settings-side" },
        h("h1", {}, "Settings"),
        h("div", { class: "settings-version muted small" }, `Siakap Terminal ${APP_VERSION}`),
        search,
        nav,
        h("div", { class: "undo-bar" }, this.discardBtn, this.saveBtn),
        this.status,
      ),
      body,
    );
    filter();
    this.syncSave();
    if (this.scrollTo) {
      const target = body.querySelector(`#set-${this.scrollTo}`);
      this.scrollTo = "";
      requestAnimationFrame(() => target?.scrollIntoView({ block: "start" }));
    } else if (top) body.scrollTop = top;
  }

  // ------------------------------------------------------------ sections

  private appearance(): HTMLElement[] {
    const s = this.s;
    const cur = currentTheme(s);
    const all = [...BUILTIN_THEMES, ...s.customThemes];
    const isCustom = (t: TerminalTheme) => s.customThemes.some((x) => x.name === t.name);
    const swatch = (t: TerminalTheme) => {
      const pal = t.palette.length === 16 ? t.palette : DEFAULT_PALETTE;
      const app = appColours(withTheme(this.s, t));
      return h(
        "div",
        { class: "theme-swatch", style: `background:${t.background};color:${t.foreground}` },
        app ? h("span", { class: "sw-app", style: `background:${app["--bg2"]};border-color:${app["--line"]}` }, h("i", { style: `background:${app["--accent"]}` })) : null,
        h("span", { class: "sw-text" }, "Aa ~$"),
        h("span", { class: "sw-dots" }, ...[1, 2, 3, 4, 5, 6].map((i) => h("i", { style: `background:${pal[i]}` }))),
      );
    };
    // Collapsed: the theme in use, your own themes, then built-ins up to ten cards.
    const showAll = this.folds["themes-all"] ?? false;
    const SHORT = 6;
    const shown = showAll
      ? all
      : (() => {
          const keep = new Set(all.filter((t) => t.name === s.themeName || isCustom(t)));
          for (const t of all) if (keep.size < SHORT) keep.add(t);
          return all.filter((t) => keep.has(t));
        })();
    const gallery = h(
      "div",
      { class: "theme-gallery" },
      ...shown.map((t) => {
        const active = t.name === s.themeName;
        const card = h(
          "button",
          { class: `theme-card${active ? " active" : ""}`, title: t.name, "data-theme": t.name, onclick: () => this.set(withTheme(this.s, t), true) },
          swatch(t),
          h("span", { class: "theme-name" }, t.name, isCustom(t) ? h("span", { class: "badge" }, "mine") : null),
        );
        card.addEventListener("contextmenu", (e) =>
          showMenu(e, [
            { label: "Use this theme", action: () => this.set(withTheme(this.s, t), true) },
            { label: isCustom(t) ? "Edit..." : "Edit a copy...", action: () => void this.editTheme(t) },
            { label: "Export...", action: () => this.exportTheme(t) },
            ...(isCustom(t)
              ? [
                  { label: "Rename...", action: () => this.renameTheme(t) },
                  { label: "Delete", danger: true, action: () => this.deleteTheme(t) },
                ]
              : []),
          ]),
        );
        return card;
      }),
    );

    const pal = s.palette.length === 16 ? s.palette : DEFAULT_PALETTE;
    // Live preview using the current colours.
    const c = (i: number, text: string) => h("span", { style: `color:${pal[i]}` }, text);
    const preview = h(
      "div",
      { class: "set-block term-preview", style: `background:${s.background};color:${s.foreground};font-family:${s.fontFamily};font-size:${Math.min(s.fontSize, 15)}px;line-height:${(s.lineHeight || 100) / 100}` },
      h("div", {}, c(2, "you@workstation"), ":", c(4, "~/projects"), "$ ls"),
      h("div", {}, c(4, "docs  "), c(2, "deploy.sh  "), c(1, "broken-link  "), c(3, "notes.txt  "), c(5, "photo.png  "), c(6, "socket")),
      h("div", {}, c(8, "# a comment in bright black")),
      h("div", {}, c(9, "error: "), "connection refused  ", c(10, "ok "), c(11, "warn "), c(12, "info "), c(13, "debug "), c(14, "trace")),
      h("div", {}, c(2, "you@workstation"), ":", c(4, "~"), "$ ", h("span", { class: "preview-sel", style: `background:${s.selection}` }, "selected text"), " ", h("span", { class: "preview-cursor", style: `background:${s.cursor}` }, " ")),
    );

    const tools = h("div", { class: "set-block theme-tools inline", "data-search": "theme themes all customise colours editor background text cursor selection accent ansi save" },
      h("button", { type: "button", class: "theme-more", "data-f": "themes-all", "aria-expanded": String(showAll), onclick: () => { this.folds["themes-all"] = !showAll; void this.render(true); } },
        showAll ? "Show fewer themes" : `All ${all.length} themes`),
      h("button", { type: "button", class: "primary", onclick: () => void this.editTheme(currentTheme(this.s)) }, icon("palette", 14), " Edit colours..."),
      h("button", { type: "button", onclick: () => void this.saveAsTheme() }, "Save current as..."));
    return [
      preview,
      h("div", { class: "set-block" }, gallery),
      tools,
      this.row("Theme", `Click a theme to use it. Right-click a theme to export it${s.customThemes.length ? ", or rename or delete your own" : ""}.`, h("span", { class: "muted small" }, cur.name)),
      this.row(
        "Import or export",
        "Theme files are JSON. Siakap also reads Windows Terminal colour schemes (a single scheme, or the \"schemes\" list from its settings file).",
        h(
          "div",
          { class: "inline" },
          h("button", { type: "button", onclick: () => this.importThemes() }, icon("import", 14), " Import..."),
          h("button", { type: "button", onclick: () => this.exportTheme(currentTheme(this.s)) }, icon("export", 14), " Export current"),
        ),
      ),
    ];
  }

  private interfaceRows(): HTMLElement[] {
    return [
      this.toggle("appSkin", "Colour the whole app with the theme", "Panels, tabs, menus and dialogs take the theme's colours too. App colours are adjusted for readability without changing terminal colours."),
      this.toggle("themeIcon", "Match the app icon to the theme", "The icon in the taskbar and title uses the theme's colours while Siakap runs."),
      this.choice("uiScale", "Interface size", "Makes menus, panels and tabs bigger or smaller. Terminal text has its own size under Terminal.", [["90", "Small (90%)"], ["100", "Normal"], ["110", "Large (110%)"], ["125", "Larger (125%)"], ["150", "Largest (150%)"]], (v) => Number(v)),
      this.toggle("railLabels", "Show labels under the left-hand buttons"),
      this.choice("tabWidth", "Tab width", "", [["compact", "Compact"], ["normal", "Normal"], ["wide", "Wide"]], (v) => v as Settings["tabWidth"]),
      this.toggle("tabCloseOnHover", "Show a tab's close button only when pointing at it"),
      this.sub("Layout"),
      this.choice("tabsPosition", "Tabs", "Where the tab strip sits. On the left or right, tabs are listed one under another.", [["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"]], (v) => v as Settings["tabsPosition"]),
      this.choice("sidePanel", "Side panel", "The buttons with Sessions, Macros and SFTP.", [["left", "Left"], ["right", "Right"]], (v) => v as Settings["sidePanel"]),
      this.choice("settingsMenu", "Settings menu", "Where the Settings categories sit.", [["left", "Left"], ["top", "Top"]], (v) => v as Settings["settingsMenu"], true),
    ];
  }

  private styleAndMotion(): HTMLElement[] {
    const s = this.s;
    const looks: [UiStyle, string, string][] = [
      ["standard", "Standard", "Siakap's own look"],
      ["glass", "Glass", "Floating glass and grouped lists (iOS-like)"],
      ["material", "Material", "Calm surfaces, outlined buttons, ripples"],
      ["fluent", "Fluent", "Clean and layered, like Windows 11"],
      ["dot", "Dot matrix", "Black, white and red with dotted type (Nothing OS-like)"],
      ["retro", "Retro", "Square, glowing, with CRT scan lines"],
      ["minimal", "Minimal", "No borders or boxes, just content"],
    ];
    const lookGallery = h(
      "div",
      { class: "look-gallery" },
      ...looks.map(([id, name, sub]) =>
        h(
          "button",
          { type: "button", class: `look-card${(s.uiStyle ?? "standard") === id ? " active" : ""}`, "data-look-id": id, title: sub, onclick: () => this.set({ uiStyle: id }, true) },
          h(
            "div",
            { class: "lc", "data-look": id },
            h("div", { class: "lc-rail" }),
            h("div", { class: "lc-body" }, h("div", { class: "lc-card" }, h("div", { class: "lc-line" }), h("div", { class: "lc-sw" })), h("div", { class: "lc-btns" }, h("div", { class: "lc-btn" }), h("div", { class: "lc-btn p" }))),
          ),
          h("span", { class: "look-name" }, name),
          h("span", { class: "look-sub" }, sub),
        ),
      ),
    );
    const anims: [AnimStyle, string, string][] = [
      ["fluid", "Fluid", "Smooth and quick"],
      ["bouncy", "Bouncy", "Playful overshoot"],
      ["slide", "Slide", "Things glide in"],
      ["subtle", "Subtle", "Gentle fades only"],
      ["off", "Off", "No animation"],
    ];
    const animGallery = h(
      "div",
      { class: "anim-gallery" },
      ...anims.map(([id, name, sub]) =>
        h(
          "button",
          { type: "button", class: `anim-card${(s.animations ?? "fluid") === id ? " active" : ""}`, "data-anim-id": id, title: sub, onclick: () => this.set({ animations: id }, true) },
          h("div", { class: "ac", "data-a": id }, h("i")),
          h("span", { class: "look-name" }, name),
          h("span", { class: "look-sub" }, sub),
        ),
      ),
    );
    const demo = h("button", { type: "button", onclick: () => toast("This is how messages move now.", "ok", 2500) }, "Try it");
    // Glass controls: they change the app live while dragging and save on release.
    const defaults = { glassTransparency: 42, glassBlur: 30, glassTerminal: 30 };
    const slider = (key: "glassTransparency" | "glassBlur" | "glassTerminal", max: number, unit: string) => {
      const input = h("input", { type: "range", min: 0, max, step: 1, value: String(this.s[key] ?? defaults[key]), "data-glass": key }) as HTMLInputElement;
      const out = h("span", { class: "muted small vol-pct" }, `${input.value}${unit}`);
      const live = () => {
        out.textContent = `${input.value}${unit}`;
        const v = { ...defaults, glassTransparency: this.s.glassTransparency, glassBlur: this.s.glassBlur, glassTerminal: this.s.glassTerminal, [key]: Number(input.value) };
        setGlass(v.glassTransparency ?? 42, v.glassBlur ?? 30, v.glassTerminal ?? 30);
      };
      input.addEventListener("input", live);
      input.addEventListener("change", () => this.set({ [key]: Number(input.value) } as Partial<Settings>));
      return h("div", { class: "inline vol" }, input, out);
    };
    const glass = (s.uiStyle ?? "standard") === "glass";
    return [
      this.sub("Style"),
      h("div", { class: "set-block", "data-search": "style look ui glass apple material fluent windows dot matrix nothing retro minimal" }, lookGallery),
      ...(glass
        ? [
            this.row("Glass transparency", "How much of the backdrop shows through the panels, tabs, menus and dialogs. 0% is solid.", slider("glassTransparency", 90, "%")),
            this.row("Glass blur", "How soft the backdrop looks through the glass and the terminals. 0 is clear glass.", slider("glassBlur", 60, " px")),
          ]
        : []),
      h("p", { class: "muted small set-block" }, "Styles change shapes, depth and type. Your theme's colours still apply (Dot matrix uses red for its accent). All styles are part of Siakap; nothing is downloaded."),
      this.sub("Animations"),
      h("div", { class: "set-block", "data-search": "animation motion fluid bouncy slide subtle off" }, animGallery),
      this.row("See it move", "Shows a message, so you can see the animation you picked. When Windows is set to reduce animations, Siakap keeps fades and drops movement.", demo),
      ...this.wallpapers(slider),
    ];
  }

  private wallpapers(slider: (key: "glassTransparency" | "glassBlur" | "glassTerminal", max: number, unit: string) => HTMLElement): HTMLElement[] {
    const s = this.s;
    const style = s.uiStyle ?? "standard";
    const styleName = { standard: "Standard", glass: "Glass", material: "Material", fluent: "Fluent", dot: "Dot matrix", retro: "Retro", minimal: "Minimal" }[style];
    const appDefault = style === "glass" ? "your desktop, see-through" : "plain";
    const termDefault = style === "glass" ? "shows the app wallpaper" : style === "standard" || style === "minimal" ? "solid" : "its own pattern";
    const card = <K extends "wallpaper" | "termWallpaper">(key: K, value: Settings[K], name: string, sub: string, swatch: string) =>
      h(
        "button",
        { type: "button", class: `wall-card${(s[key] ?? "style") === value ? " active" : ""}`, "data-wall-key": key, "data-wall-value": value, onclick: () => this.set({ [key]: value } as Partial<Settings>, true) },
        h("div", { class: "wall-swatch", style: swatch }),
        h("span", { class: "look-name" }, name),
        h("span", { class: "look-sub" }, sub),
      );
    const colourInput = (key: "wallpaperColor" | "termWallpaperColor") => {
      const c = h("input", { type: "color", value: s[key] || "#1b2233" }) as HTMLInputElement;
      c.addEventListener("input", () => document.documentElement.style.setProperty(key === "wallpaperColor" ? "--wall-color" : "--twall-color", c.value));
      c.addEventListener("change", () => this.set({ [key]: c.value } as Partial<Settings>));
      return c;
    };
    const pictureButtons = (target: "app" | "term") =>
      h(
        "div",
        { class: "inline" },
        h(
          "button",
          {
            type: "button",
            class: "primary",
            onclick: async () => {
              try {
                if (await api.wallpaperPick(target)) {
                  wallpaperChanged(target);
                  this.set({ [target === "app" ? "wallpaper" : "termWallpaper"]: "image" } as Partial<Settings>, true);
                  toast("Wallpaper set.", "ok", 2000);
                }
              } catch (e) {
                toast(messageOf(e), "error");
              }
            },
          },
          icon("image", 14),
          " Choose picture...",
        ),
        h(
          "button",
          {
            type: "button",
            onclick: async () => {
              await api.wallpaperClear(target).catch(() => {});
              wallpaperChanged(target);
              this.set({ [target === "app" ? "wallpaper" : "termWallpaper"]: "style" } as Partial<Settings>, true);
            },
          },
          "Remove",
        ),
      );
    const range = (key: "wallpaperDim" | "wallpaperBlur" | "termWallpaperBlur", max: number, unit: string, cssVar: string, scale = 1) => {
      const input = h("input", { type: "range", min: 0, max, step: 1, value: String(s[key] ?? 0) }) as HTMLInputElement;
      const out = h("span", { class: "muted small vol-pct" }, `${input.value}${unit}`);
      input.addEventListener("input", () => {
        out.textContent = `${input.value}${unit}`;
        document.documentElement.style.setProperty(cssVar, scale === 1 ? `${input.value}px` : String(Number(input.value) / scale));
      });
      input.addEventListener("change", () => this.set({ [key]: Number(input.value) } as Partial<Settings>));
      return h("div", { class: "inline vol" }, input, out);
    };
    const app = s.wallpaper ?? "style";
    const term = s.termWallpaper ?? "style";
    const fonts = (fontCache ?? []).map((f) => f.name.replace(/['";{}<>\\]/g, "").trim()).filter(Boolean);
    const fontSel = h("select", {}, h("option", { value: "" }, `${styleName}'s own`), h("option", { value: "Doto" }, "Doto (dot matrix, built in)"), ...fonts.map((n) => h("option", { value: n }, n))) as HTMLSelectElement;
    fontSel.value = s.uiFont ?? "";
    fontSel.addEventListener("change", () => this.set({ uiFont: fontSel.value }, true));
    const deskNote = /Windows/i.test(navigator.userAgent) ? "Your desktop shows through the window." : "Needs Windows 10 or 11; elsewhere it may show black.";
    return [
      this.sub("Wallpaper"),
      h(
        "div",
        { class: "set-block", "data-search": "wallpaper background picture image colour transparent desktop see-through acrylic" },
        h("div", { class: "set-label" }, "App"),
        h(
          "div",
          { class: "wall-gallery" },
          card("wallpaper", "style", "Style default", `${styleName}: ${appDefault}`, "background:linear-gradient(135deg,var(--bg2),var(--bg))"),
          card("wallpaper", "color", "Colour", "One colour behind everything", `background:${s.wallpaperColor}`),
          card("wallpaper", "image", "Picture", "A photo or image of yours", "background:linear-gradient(135deg,#355c7d,#6c5b7b,#c06c84)"),
          card("wallpaper", "desktop", "See-through", "Your desktop behind the app", "background:repeating-conic-gradient(#8884 0 25%,#0000 0 50%) 0 0/12px 12px"),
        ),
      ),
      ...(app === "color" ? [this.row("App colour", "", colourInput("wallpaperColor"))] : []),
      ...(app === "image"
        ? [
            this.row("App picture", "Stored on this PC in Siakap's data folder (not encrypted).", pictureButtons("app")),
            this.row("Darken", "Makes text easier to read over a busy picture.", range("wallpaperDim", 90, "%", "--wall-dim", 100)),
            this.row("Blur", "", range("wallpaperBlur", 60, " px", "--wall-blur")),
          ]
        : []),
      ...(app === "desktop"
        ? [this.choice("desktopEffect", "See-through", `${deskNote} Blurred is easier on the eyes; clear shows it as it is.`, [["acrylic", "Blurred (acrylic)"], ["clear", "Clear"]], (v) => v as Settings["desktopEffect"])]
        : []),
      h(
        "div",
        { class: "set-block", "data-search": "terminal wallpaper background picture image colour transparent see-through" },
        h("div", { class: "set-label" }, "Terminal"),
        h(
          "div",
          { class: "wall-gallery" },
          card("termWallpaper", "style", "Style default", `${styleName}: ${termDefault}`, "background:linear-gradient(135deg,var(--bg2),var(--term-bg))"),
          card("termWallpaper", "solid", "Solid", "The theme's background", "background:var(--term-bg)"),
          card("termWallpaper", "color", "Colour", "A colour of your own", `background:${s.termWallpaperColor}`),
          card("termWallpaper", "image", "Picture", "A photo or image of yours", "background:linear-gradient(135deg,#0f2027,#203a43,#2c5364)"),
          card("termWallpaper", "through", "See-through", "Shows the app wallpaper", "background:repeating-conic-gradient(#8884 0 25%,#0000 0 50%) 0 0/12px 12px"),
        ),
      ),
      ...(term === "color" ? [this.row("Terminal colour", "", colourInput("termWallpaperColor"))] : []),
      ...(term === "image" ? [this.row("Terminal picture", "Stored on this PC in Siakap's data folder (not encrypted).", pictureButtons("term")), this.row("Blur the picture", "", range("termWallpaperBlur", 60, " px", "--twall-blur"))] : []),
      ...(["color", "image", "through"].includes(term) || (term === "style" && style === "glass")
        ? [this.row("Terminal transparency", "How much of the wallpaper shows through the terminal's own background. Keep it low if text gets hard to read.", slider("glassTerminal", 90, "%"))]
        : []),
      this.sub("Icons"),
      h("div", { class: "set-block", "data-search": "icons icon pack line solid pixel dot matrix tiles neon isometric 3d badges doodle sketch hand-drawn emoji thickness bold thin" }, this.iconGallery()),
      ...this.iconOptions(),
      this.sub("Interface font"),
      this.row("Font for menus, panels and settings", "The terminal has its own font under Terminal.", fontSel),
    ];
  }

  private iconGallery(): HTMLElement {
    const s = this.s;
    const own = iconPackFor("style", s.uiStyle);
    const packs: [Settings["iconPack"], string, string][] = [
      ["style", "Style default", `${PACK_NAMES[own]} with this style`],
      ["line", "Line", "Clean outlines"],
      ["solid", "Solid", "Filled shapes"],
      ["pixel", "Pixel", "12×12 pixel art"],
      ["tiles", "Tiles", "Symbols on coloured tiles"],
      ["neon", "Neon", "Glowing tubes"],
      ["iso", "Isometric 3D", "Little 3D objects"],
      ["badges", "Badges", "Letter marks"],
      ["doodle", "Doodle", "Hand-drawn cartoons"],
      ["emoji", "Emoji", "Colourful emoji"],
    ];
    const sample = ["sessions", "macros", "folder", "settings", "lock"];
    return h(
      "div",
      { class: "icon-gallery" },
      ...packs.map(([id, name, sub]) =>
        h(
          "button",
          { type: "button", class: `icon-card${(s.iconPack ?? "style") === id ? " active" : ""}`, "data-iv": iconVariant(id, s.uiStyle, !!s.iconDots, !!s.iconHandDrawn), "data-pack": id, onclick: () => this.set({ iconPack: id }, true) },
          h("div", { class: "icon-row" }, ...sample.map((n) => icon(n, 19))),
          h("span", { class: "look-name" }, name),
          h("span", { class: "look-sub" }, sub),
        ),
      ),
    );
  }

  /** Options for the chosen pack: dots for Pixel, hand-drawn and thickness for Line. */
  private iconOptions(): HTMLElement[] {
    const pack = iconPackFor(this.s.iconPack, this.s.uiStyle);
    const redraw = () => void this.render(true);
    if (pack === "pixel") return [this.toggle("iconDots", "Draw the pixels as dots", "Round dots instead of squares, like a dot-matrix display.", redraw)];
    if (pack === "line") return [this.toggle("iconHandDrawn", "Hand-drawn lines", "Rough pencil strokes instead of clean lines.", redraw), this.iconWeight()];
    return [];
  }

  private iconWeight(): HTMLElement {
    const input = h("input", { type: "range", min: 8, max: 32, step: 1, value: String(this.s.iconWeight || 18), "data-icon-weight": "" }) as HTMLInputElement;
    const out = h("span", { class: "muted small vol-pct" }, (Number(input.value) / 10).toFixed(1));
    input.addEventListener("input", () => {
      out.textContent = (Number(input.value) / 10).toFixed(1);
      document.documentElement.style.setProperty("--icon-w", String(Number(input.value) / 10));
    });
    input.addEventListener("change", () => this.set({ iconWeight: Number(input.value) }));
    return this.row("Line thickness", "From hairline to bold.", h("div", { class: "inline vol" }, input, out));
  }

  private textAndCursor(): HTMLElement[] {
    const s = this.s;
    const clean = (n: string) => n.replace(/['";{}<>\\]/g, "").trim();
    const current = clean(s.fontFamily.split(",")[0] ?? "");
    const mono = (fontCache ?? []).filter((f) => f.monospace).map((f) => clean(f.name)).filter(Boolean);
    const other = (fontCache ?? []).filter((f) => !f.monospace).map((f) => clean(f.name)).filter(Boolean);
    const fontPick = h("select", {}) as HTMLSelectElement;
    const group = (label: string, names: string[]) => (names.length ? h("optgroup", { label }, ...names.map((n) => h("option", { value: n }, n))) : null);
    const known = new Set([...mono, ...other].map((n) => n.toLowerCase()));
    known.add("doto");
    for (const g of [known.has(current.toLowerCase()) ? null : group("Current", [current]), group("Built into Siakap", ["Doto"]), group("Fixed width (recommended)", mono), group("Other fonts", other)]) if (g) fontPick.append(g);
    fontPick.value = [...fontPick.options].find((o) => o.value.toLowerCase() === current.toLowerCase())?.value ?? current;
    fontPick.addEventListener("change", () => this.set({ fontFamily: `'${fontPick.value}', monospace` }, true));
    const fallback = h("input", { value: s.fontFamily, spellcheck: "false" }) as HTMLInputElement;
    fallback.addEventListener("change", () => this.set({ fontFamily: fallback.value }, true));

    const sizes: Opt[] = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24].map((n) => [String(n), `${n}${n === 14 ? " (normal)" : ""}`]);
    if (!sizes.some(([v]) => Number(v) === s.fontSize)) sizes.push([String(s.fontSize), String(s.fontSize)]);
    return [
      this.row("Font", fontCache?.length ? "Fonts installed on this PC. Fixed-width fonts line up columns properly." : "Couldn't list the fonts on this PC. Type a font name below.", fontPick),
      this.row("Font with fallbacks", "Tried in order, e.g. Cascadia Mono, Consolas, monospace.", fallback),
      this.choice("fontSize", "Text size", "", sizes, (v) => Number(v), true),
      this.choice("fontWeight", "Text weight", "", [["300", "Light"], ["normal", "Normal"], ["500", "Medium"], ["bold", "Bold"]], (v) => v as Settings["fontWeight"]),
      this.choice("lineHeight", "Line spacing", "", [["100", "Normal"], ["110", "Relaxed (110%)"], ["120", "Loose (120%)"], ["135", "Extra loose (135%)"]], (v) => Number(v), true),
      this.choice("letterSpacing", "Letter spacing", "", [["0", "Normal"], ["1", "+1 px"], ["2", "+2 px"], ["3", "+3 px"]], (v) => Number(v)),
      this.toggle("boldIsBright", "Show bold text in bright colours", "How many older programs highlight text."),
      this.toggle("highlightKeywords", "Highlight status words", "Shows words like up, ok and match in green, down, error and failed in red, and warning in yellow. Only plain text: colours a program sets itself are kept."),
      this.choice("termPadding", "Space around the text", "", [["0", "None"], ["4", "Small"], ["6", "Normal"], ["10", "Large"], ["16", "Extra large"]], (v) => Number(v)),
      this.choice("cursorStyle", "Cursor shape", "", [["block", "Block"], ["bar", "Bar"], ["underline", "Underline"]], (v) => v as Settings["cursorStyle"]),
      this.toggle("cursorBlink", "Blinking cursor"),
      this.choice("cursorInactive", "Cursor in terminals you're not typing in", "", [["outline", "Outline"], ["block", "Block"], ["bar", "Bar"], ["underline", "Underline"], ["none", "Hidden"]], (v) => v as Settings["cursorInactive"]),
      this.toggle("minContrast", "Improve hard-to-read colours", "Raises the contrast of text whose colour is too close to the background."),
    ];
  }

  private terminal(): HTMLElement[] {
    return [
      this.choice("scrollSpeed", "Mouse wheel speed", "", [["1", "Normal"], ["2", "Fast (2×)"], ["3", "Faster (3×)"], ["5", "Fastest (5×)"]], (v) => Number(v)),
      this.toggle("scrollOnInput", "Jump to the bottom when you type"),
      this.choice("tabStopWidth", "Tab stop width", "How far the Tab character moves the cursor.", [["2", "2 columns"], ["4", "4 columns"], ["8", "8 columns (standard)"]], (v) => Number(v)),
      this.number("scrollback", "Lines of history", "How far back you can scroll. More uses more memory.", 0, 200000, 1000, "lines"),
      this.choice("bell", "Terminal bell", "What happens when a program rings the bell.", [["flash", "Flash the pane and mark its tab"], ["off", "Nothing"]], (v) => v as Settings["bell"]),
      this.row("Word boundaries", "Characters that end a word when you double-click to select.", this.textInput("wordSeparators")),
    ];
  }

  private textInput<K extends keyof Settings>(key: K) {
    const input = h("input", { value: String(this.s[key] ?? ""), spellcheck: "false" }) as HTMLInputElement;
    input.addEventListener("change", () => this.set({ [key]: input.value } as Partial<Settings>));
    return input;
  }

  private startup(shells: ShellInfo[], sessions: RedactedSession[], workspaces: Workspace[]): HTMLElement[] {
    const s = this.s;
    const firstShell = shells[0]?.label ?? "none found";
    const shellOpts = (firstLabel: string): Opt[] => [["", firstLabel], ...shells.map((x): Opt => [x.id, x.label])];
    const sorted = sessions.slice().sort((a, b) => a.name.localeCompare(b.name));
    const sessionLabel = (x: RedactedSession) => (x.folder ? x.folder + "/" : "") + x.name;
    const defaults: Opt[] = [...shellOpts(`First available (${firstShell})`), ...sorted.map((x): Opt => [`session:${x.id}`, `Session: ${sessionLabel(x)}`])];
    const rows: (HTMLElement | null)[] = [
      this.choice("startupAction", "When Siakap starts", "", [["shell", "Open a terminal"], ["session", "Connect to a saved session"], ["workspace", "Open a workspace (connects all its sessions)"], ["nothing", "Show the welcome screen"]], (v) => v as Settings["startupAction"], true),
      s.startupAction === "shell" ? this.choice("startupShell", "Which terminal", "", shellOpts("My default terminal")) : null,
      s.startupAction === "session"
        ? this.choice("startupSession", "Which session", "", sessions.length ? sorted.map((x): Opt => [x.id, sessionLabel(x)]) : [["", "No saved sessions yet"]])
        : null,
      s.startupAction === "workspace"
        ? this.choice("startupWorkspace", "Which workspace", "", workspaces.length ? workspaces.map((w): Opt => [w.id, w.name]) : [["", "No workspaces yet: save a desktop as one first"]])
        : null,
      s.startupAction === "shell" || s.startupAction === "session" ? this.choice("startupPanes", "Layout at start", "", [["1", "One pane"], ["2", "Two panes side by side"], ["4", "Four panes (2×2)"]], (v) => Number(v) as Settings["startupPanes"]) : null,
      this.choice("defaultShell", "New tabs open", "What + and Ctrl+Shift+T open. Right-click + to pick something else.", defaults.some(([v]) => v === s.defaultShell) ? defaults : [...defaults, [s.defaultShell, s.defaultShell]]),
      this.toggle("devMode", "Developer mode", "Adds a + button to the left rail: paste a command to make a rail button for it, or run it when Siakap starts. The command is typed into a terminal you can see."),
      this.sub("Window"),
      this.toggle("startMaximized", "Start maximised"),
      this.toggle("confirmQuit", "Ask before closing the window while sessions are open"),
    ];
    return rows.filter((x): x is HTMLElement => !!x);
  }

  private tabRows(): HTMLElement[] {
    return [
      this.toggle("tabBadges", "Show an icon for each tab's type", "SSH, serial, PowerShell, Command Prompt, WSL or another terminal."),
      this.toggle("statusBar", "Show the status bar", "Under the terminals: what the focused pane is, where it's connected, the SSH round trip and encryption, how long it has been connected, and which pane it is."),
      this.choice("newTabPosition", "Open new tabs", "", [["end", "At the end"], ["next", "Next to the current tab"]], (v) => v as Settings["newTabPosition"]),
      this.toggle("programTitles", "Show the title a program sets on its tab", "For example the current folder or host, when your shell or server sets one. Renamed tabs keep your name."),
      this.toggle("middleClickClose", "Close a tab with a middle click"),
      this.toggle("confirmCloseTab", "Ask before closing a tab with several sessions"),
      this.toggle("notifyBackground", "Tell me when a command finishes in another tab", "Needs command status on tabs (below)."),
      this.toggle("tabStatus", "Command status on tabs", "Blue while a command runs, then green for success or red for failure."),
      this.toggle("tabStatusFallback", "Guess status from prompts and errors", "For devices and shells that don't report command results. Results are estimates."),
    ];
  }

  private connections(): HTMLElement[] {
    return [
      this.choice("sshKeepaliveSecs", "Keep SSH connections alive", "Sends a small message now and then so firewalls don't drop idle sessions. Applies to new connections.", [["0", "Off"], ["15", "Every 15 seconds"], ["30", "Every 30 seconds"], ["60", "Every minute"], ["120", "Every 2 minutes"]], (v) => Number(v)),
      this.choice("sshConnectTimeoutSecs", "Give up connecting after", "", [["10", "10 seconds"], ["20", "20 seconds"], ["30", "30 seconds"], ["60", "1 minute"]], (v) => Number(v)),
      this.toggle("autoReconnect", "Reconnect automatically if a connection drops", "Tries up to 3 times, 3 seconds apart. Typing exit doesn't count as a drop."),
      this.sub("New SSH sessions"),
      this.textSetting("defaultSshUser", "Default username", "Filled in when you add a server.", "e.g. admin"),
      this.number("defaultSshPort", "Default port", "", 1, 65535, 1),
    ];
  }

  private serialRows(): HTMLElement[] {
    return [
      this.sub("Serial consoles"),
      this.number("serialLineDelayMs", "Pause after each line when pasting", "Pastes and macros go no faster than the line's speed, with this pause after each line, so the device doesn't drop characters (a long paste into vim or a router getting cut off). Raise it if text still goes missing.", 0, 1000, 5, "ms"),
      this.number("serialCharDelayMs", "Pause after each character", "For very slow devices only. Usually 0.", 0, 100, 1, "ms"),
      this.sub("SFTP"),
      this.toggle("sftpShowHidden", "Show hidden files (names starting with a dot)"),
    ];
  }

  private sound(): HTMLElement[] {
    const vol = h("input", { type: "range", min: 0, max: 100, step: 5, value: String(this.s.soundVolume ?? 40) }) as HTMLInputElement;
    const pct = h("span", { class: "muted small vol-pct" }, `${vol.value}%`);
    vol.addEventListener("input", () => (pct.textContent = `${vol.value}%`));
    vol.addEventListener("change", () => {
      this.set({ soundVolume: Number(vol.value) });
      play("chime");
    });
    const test = (label: string, name: Parameters<typeof play>[0]) => h("button", { type: "button", onclick: () => play(name) }, label);
    return [
      this.toggle("soundChime", "Chime when a tab finishes its work", "Plays when a command finishes (a different sound if it failed). Needs command status on tabs."),
      this.choice("chimeMinSecs", "Only for commands that took at least", "So quick commands like ls stay quiet.", [["0", "Every command"], ["3", "3 seconds"], ["5", "5 seconds"], ["10", "10 seconds"], ["30", "30 seconds"], ["60", "1 minute"]], (v) => Number(v)),
      this.toggle("soundUi", "Interface sounds", "Soft clicks for buttons and tabs, a tap on Enter, and sounds for opening and closing tabs and for errors."),
      this.row("Volume", "", h("div", { class: "inline vol" }, vol, pct)),
      this.row("Try the sounds", "", h("div", { class: "inline" }, test("Chime", "chime"), test("Failed", "fail"), test("Click", "click"), test("Enter", "enter"))),
      this.sub("Screensaver"),
      this.choice("screensaverMinutes", "Show the swimming siakap after", "Pixel-art siakap swim across the screen when you're away. Move the mouse or press a key to come back; that key isn't typed anywhere.", [["0", "Never"], ["2", "2 minutes"], ["5", "5 minutes"], ["10", "10 minutes"], ["15", "15 minutes"], ["30", "30 minutes"]], (v) => Number(v)),
      this.row("Preview", "", h("button", { type: "button", onclick: () => this.onPreviewScreensaver?.() }, "Show it now")),
      this.sub("Companion"),
      this.toggle("companion", "Show Kapi, the companion", "A pixel pet above Lock. It reacts to finished commands, connections and warnings, and grows when you catch fish. It only learns that something happened, never what was on screen. Click the bowl to see it up close."),
      this.choice("companionPet", "Companion", "Kapi can be a siakap in a bowl, or a cat or a dog in a little room. It keeps its name and everything it has eaten.", [["siakap", "Siakap"], ["cat", "Cat"], ["dog", "Dog"]], (v) => v as Settings["companionPet"]),
      this.toggle("companionMotion", "Always animate Kapi", "Kapi keeps moving even when animations are off in Windows or in Look. Everything else stays still."),
      this.toggle("companionQuiet", "Quiet mode", "Kapi still moves but says nothing, except for a changed server key or a security key touch."),
      this.sub("Games"),
      this.row(
        "Fishing",
        "Cast, wait for a bite, and reel in siakap, tilapia, keli and kembung (and the odd boot). It's a beta: tell us what to improve.",
        h("div", { class: "inline" }, h("span", { class: "badge beta" }, "Beta"), h("button", { type: "button", "data-f": "play-fishing", onclick: () => this.onPlayFishing?.() }, "Play")),
      ),
      this.row(
        "Siakap Hunter",
        "Dive with a harpoon gun: swim, aim and fire, dash past puffers and sharks, keep your oxygen up, and take on a boss every wave. It's a beta too.",
        h("div", { class: "inline" }, h("span", { class: "badge beta" }, "Beta"), h("button", { type: "button", "data-f": "play-hunter", onclick: () => this.onPlayHunter?.() }, "Play")),
      ),
      this.row(
        "Cyber Swarm",
        "Fly a ship through an endless swarm: weapons fire on their own, pick a new module at every level up, beat three kinds of boss, and spend data shards on upgrades that last. A beta too.",
        h("div", { class: "inline" }, h("span", { class: "badge beta" }, "Beta"), h("button", { type: "button", "data-f": "play-swarm", onclick: () => this.onPlaySwarm?.() }, "Play")),
      ),
      this.row(
        "Kopitiam Chaos",
        "Run a night-market stall: slice and grill siakap, brew teh tarik, steam nasi lemak, and serve each counter before it walks out. Three kinds of shift and kitchen upgrades that last. A beta as well.",
        h("div", { class: "inline" }, h("span", { class: "badge beta" }, "Beta"), h("button", { type: "button", "data-f": "play-kopitiam", onclick: () => this.onPlayKopitiam?.() }, "Play")),
      ),
      this.sub("Welcome splash"),
      this.toggle("splash", "Show a welcome splash when Siakap starts", "The logo and a greeting, or a short fishing animation, for two or three seconds. Click or press a key to skip it."),
    ];
  }

  private mouse(): HTMLElement[] {
    return [
      this.toggle("rightClickPaste", "Right-click pastes", "With text selected, right-click copies it instead. Shift+right-click shows the menu."),
      this.toggle("copyOnSelect", "Copy as soon as text is selected"),
      this.toggle("confirmMultilinePaste", "Review before pasting more than one line", "Each line break can run a command, so Siakap shows the text first and lets you edit it. Enter pastes."),
      this.toggle("trimPasteNewline", "Don't run a single pasted line by itself", "Removes the line break at the end of one copied line, so you can check it before pressing Enter."),
      this.toggle("trimCopyWhitespace", "Remove spaces at the ends of copied lines"),
    ];
  }

  private macros(): HTMLElement[] {
    return [
      this.choice("activation", "Run a macro with", "", [["single", "A single click"], ["double", "A double click"]], (v) => v as Settings["activation"]),
      this.choice("macroSort", "Macro order", "", [["manual", "The order you saved them"], ["name", "Folder, then name"]], (v) => v as Settings["macroSort"]),
      this.toggle("searchInCommands", "Search inside macro commands", "Macro names and folders are always searched."),
      this.toggle("reviewAll", "Let me edit every macro before it runs", "On: every macro asks, whatever its own setting below."),
      this.reviewRow(),
      this.toggle("newMacroReview", "New macros ask to be reviewed before running"),
      this.number("lineDelayMs", "Pause between lines", "How long a macro waits after each line it types.", 0, 60000, 10, "ms"),
      this.choice("validationMode", "Input values allowed", "What you may type when a macro asks for a value.", [["safe", "Safe: letters, digits, space and _ . / : @ , + -"], ["unrestricted", "Anything except control characters"]], (v) => v as Settings["validationMode"]),
      this.toggle("startupMacrosEnabled", "Run sessions' startup commands"),
      this.number("startupTimeoutMs", "Wait for a prompt for up to", "If no prompt appears in time, the startup commands are skipped.", 1000, 60000, 1000, "ms"),
      this.sub("Delete"),
      this.row(
        "Delete all macros",
        "Every macro and macro folder. You can export a backup first, and you type the number of macros to confirm.",
        h("button", { type: "button", class: "danger", "data-f": "delete-all-macros", onclick: () => this.onDeleteAll?.("macros") }, "Delete all macros..."),
      ),
    ];
  }

  /** Settings > Security: when the Key button shows. */
  private keyButtonChoice(): HTMLElement {
    const a = this.keyAvailability;
    const missing = a ? [!a.usbipd ? "usbipd-win" : "", !a.wsl ? "WSL" : ""].filter(Boolean) : [];
    const found = !a
      ? "Checking what's installed..."
      : !missing.length
        ? "usbipd-win and WSL are installed, so Automatic shows it."
        : `${missing.join(" and ")} ${missing.length > 1 ? "aren't" : "isn't"} installed, so Automatic hides it.`;
    return this.choice(
      "keyButton",
      "Show the Key button",
      `The Key button moves a security key between Windows and WSL. Automatic shows it only when usbipd-win and WSL are installed; if you use the key in a virtual machine instead, it stays hidden. ${found}`,
      [
        ["auto", "Automatic"],
        ["always", "Always"],
        ["never", "Never"],
      ],
      (v) => v as Settings["keyButton"],
      true,
    );
  }

  /** "12 of 63 macros show the whole command before running" + run all / edit all. */
  private reviewRow(): HTMLElement {
    const c = this.macroCounts?.() ?? { total: 0, asking: 0 };
    const desc =
      c.total === 0
        ? "No macros yet."
        : c.asking === 0
          ? `All ${c.total} macros run straight away (they still ask for any {{input}} values).`
          : `${c.asking} of ${c.total} macros show the whole command for you to edit before running. Imported macros start like this.`;
    const run = h("button", { type: "button", class: "primary", "data-f": "review-off", disabled: c.asking === 0, onclick: () => void this.onMacroReview?.(false) }, "Run all without editing");
    const edit = h("button", { type: "button", "data-f": "review-on", disabled: c.asking === c.total, onclick: () => void this.onMacroReview?.(true) }, "Edit all before run");
    return this.row("Edit the whole command before running", desc, h("div", { class: "inline" }, run, edit));
  }

  private backup(): HTMLElement[] {
    return [
      this.row("Export sessions and macros", SCRAMBLED_NOTE,
        h("div", { class: "inline" },
          h("button", { type: "button", class: "primary", "data-f": "set-export", onclick: () => void exportBackup("all") }, icon("export", 14), " Export..."),
          h("button", { type: "button", onclick: () => void exportBackup("macros") }, "Macros only..."))),
      this.row("Export plain file (not scrambled)", "For the Siakap Tabby plugin. Anyone can read it, so Siakap asks first.",
        h("button", { type: "button", class: "link", "data-f": "set-export-plain", onclick: () => void exportBackup("all", true) }, "Export plain file...")),
      this.row("Restore or import", "Siakap backups (scrambled or plain), the Siakap Tabby plugin, and MobaXterm sessions and macros. Nothing you have is overwritten.",
        h("button", { type: "button", "data-f": "set-import", onclick: () => this.onImportBackup?.() }, icon("import", 14), " Import...")),
      this.row("Windows Terminal colour schemes", "A single scheme, or the \"schemes\" list from its settings file. They join your themes under Appearance.",
        h("button", { type: "button", onclick: () => this.importThemes() }, icon("import", 14), " Import schemes...")),
    ];
  }

  private sessionsSection(count: number): HTMLElement[] {
    return [
      this.row("Saved sessions", "", h("span", { class: "muted" }, `${count} saved`)),
      this.row(
        "Delete all sessions",
        "Every saved session, its saved password and the session folders. Open tabs keep running and trusted servers are kept. You can export a backup first, and you type the number of sessions to confirm.",
        h("button", { type: "button", class: "danger", "data-f": "delete-all-sessions", onclick: () => this.onDeleteAll?.("sessions") }, "Delete all sessions..."),
      ),
    ];
  }

  private logs(): HTMLElement[] {
    const s = this.s;
    const dir = h("span", { class: "mono small log-dir" }, s.logDir || "No folder chosen");
    const pick = h("button", {
      type: "button",
      onclick: async () => {
        try {
          const d = await api.logFolderPick();
          if (!d) return;
          // The backend stored it already; keep the page and the saved copy in step.
          this.s = { ...this.s, logDir: d };
          if (this.saved) this.saved = { ...this.saved, logDir: d };
          await this.render(true);
          toast(`Session logs will go to ${d}`, "ok");
        } catch (e) {
          toast(messageOf(e), "error");
        }
      },
    }, "Choose folder...");
    const auto = this.toggle("logAuto", "Log every terminal to a file automatically", "Each terminal gets its own .log file, named with the date, time and session.");
    const input = auto.querySelector("input") as HTMLInputElement;
    input.disabled = !s.logDir;
    return [
      auto,
      this.toggle("logTimestamps", "Start each logged line with the time", "Applies to logs started from now on."),
      this.row("Log folder", "Logs are plain text and contain everything the terminal shows, so keep this folder private. To log just one terminal, right-click its tab.", h("div", { class: "inline log-dir-row" }, dir, pick)),
    ];
  }

  /** Installed plugin files: install, switch on/off, remove. (Admin-pasted ones live in the admin panel.) */
  private plugins(): HTMLElement[] {
    const list = h("div", { class: "plugin-list" });
    const draw = async () => {
      const { plugins } = await pluginApi.list().catch(() => ({ plugins: [] as Plugin[] }));
      // Admin-pasted plugins are listed in the admin panel instead.
      const signed = plugins.filter((p) => p.grant !== "full" || p.signature || p.fromFile);
      const level = (p: { grant?: string; signature?: string }) => (p.grant !== "full" ? "Limited (reinstall it for full access)" : p.signature ? "Full access, signed by your team" : "Full access");
      list.replaceChildren(
        ...(signed.length
          ? signed.map((p) => {
              const sw = h("input", { type: "checkbox", class: "switch", checked: p.enabled, "aria-label": `Turn ${p.name} on or off` }) as HTMLInputElement;
              sw.addEventListener("change", async () => {
                try {
                  await pluginApi.setEnabled(p.id, sw.checked);
                  if (sw.checked) this.onPluginsChanged?.();
                  else unloadPlugin(p.id);
                  void draw();
                } catch (e) {
                  sw.checked = !sw.checked;
                  toast(messageOf(e), "error");
                }
              });
              const remove = h("button", { type: "button", class: "small-btn", "data-f": "plugin-remove", title: `Remove ${p.name}`, onclick: async () => {
                if (!(await confirmDialog("Remove plugin", `Remove ${p.name}?`, "Remove", { danger: true }))) return;
                try {
                  await pluginApi.remove(p.id);
                  unloadPlugin(p.id);
                  toast(`${p.name} removed.`, "ok");
                  void draw();
                } catch (e) {
                  toast(messageOf(e), "error");
                }
              } }, "Remove");
              const update = h("button", { type: "button", class: "small-btn", "data-f": "plugin-update", title: `Choose a newer file of ${p.name}`, onclick: () => void this.updatePlugin(p, draw) }, "Update...");
              const refresh = h("button", { type: "button", class: "small-btn", "data-f": "plugin-refresh", title: `Stop ${p.name} and start it again`, disabled: !p.enabled, onclick: () => {
                unloadPlugin(p.id);
                this.onPluginsChanged?.();
                toast(`${p.name} refreshed.`, "ok");
              } }, "Refresh");
              return this.row(`${p.name} ${p.version ?? ""}`.trim(), [level(p), p.author && `by ${p.author}`, p.description].filter(Boolean).join(". "), h("div", { class: "plugin-actions" }, update, refresh, remove, sw));
            })
          : [h("p", { class: "muted small" }, "No plugins installed.")]),
      );
    };
    void draw();
    const install = async () => {
      try {
        const [path] = await api.pickFiles("plugin", false);
        if (!path) return;
        const f = await pluginApi.readFile(path);
        const body = h("div", {},
          h("p", {}, h("strong", {}, `${f.name} ${f.version}`), ` by ${f.author}`),
          f.description ? h("p", { class: "pre" }, f.description) : "",
          h("div", { class: "callout danger plugin-level" },
            h("p", {}, h("strong", {}, "This plugin gets full access. "), "Like an app's extensions, it runs inside Siakap and can run commands on this PC and in WSL, use your sessions and saved passwords, and read and type in your terminals."),
            h("p", {}, f.signature ? "Signed by your team, and unchanged since." : "Not signed: nobody has vouched for this file. Read it first if you didn't write it.")),
          h("p", { class: "muted small" }, "Only install plugins from people you trust. Hold Shift while unlocking to start without plugins."),
        );
        if (!(await confirmDialog("Install plugin with full access?", body, "Install"))) return;
        // Same name and author replaces that plugin: stop the old copy before the new one starts.
        const replaced = unloadPlugin(await pluginApi.installSigned(f));
        toast(replaced ? `${f.name} ${f.version} installed and restarted.` : `${f.name} installed.`, "ok");
        void draw();
        this.onPluginsChanged?.();
      } catch (e) {
        toast(messageOf(e), "error");
      }
    };
    return [
      this.row("Install a plugin", "Opens a .siakap-plugin or .js file. Plugins get full access, so Siakap warns you first. A signed file that was changed is refused.", h("button", { type: "button", "data-f": "plugin-install", onclick: () => void install() }, "Install plugin file...")),
      this.row("Refresh plugins", "Stops every running plugin and starts it again, for example after it got stuck. To refresh one, use its Refresh button.", h("button", { type: "button", "data-f": "plugin-refresh-all", onclick: () => {
        unloadAll();
        this.onPluginsChanged?.();
        toast("Plugins refreshed.", "ok");
      } }, "Refresh all")),
      this.row("Plugin sources", "GitHub repositories, on github.com or your company's GitHub server, that offer plugins. Siakap only reads them when you click Browse plugins, and checks every file before it installs.", h("button", { type: "button", "data-f": "market-browse", onclick: () => void browsePlugins(() => (void draw(), this.onPluginsChanged?.())) }, "Browse plugins...")),
      h("div", { class: "set-block" }, sourcesBlock()),
      list,
    ];
  }

  /** Replace an installed plugin with a newer file of the same plugin, then restart it. */
  private async updatePlugin(p: Plugin, redraw: () => Promise<void>) {
    try {
      const [path] = await api.pickFiles("plugin", false);
      if (!path) return;
      const f: SignedPlugin = await pluginApi.readFile(path);
      if (f.name !== p.name || f.author !== (p.author ?? "")) {
        toast(`That file is "${f.name}"${f.author ? ` by ${f.author}` : ""}, not ${p.name}${p.author ? ` by ${p.author}` : ""}. To add a different plugin, use Install plugin file.`, "error", 8000);
        return;
      }
      const body = h("div", {},
        h("p", {}, h("strong", {}, p.name), ` ${p.version || "?"} → ${f.version}`),
        f.description ? h("p", { class: "pre" }, f.description) : "",
        h("p", { class: "callout danger plugin-level" }, f.signature ? "Signed by your team, and unchanged since. It keeps full access." : "Not signed: nobody has vouched for this file. Read it first if you didn't write it. It keeps full access."),
      );
      if (!(await confirmDialog(`Update ${p.name}?`, body, "Update"))) return;
      await pluginApi.installSigned(f);
      unloadPlugin(p.id);
      this.onPluginsChanged?.();
      toast(`${p.name} updated to ${f.version}.`, "ok");
      void redraw();
    } catch (e) {
      toast(messageOf(e), "error");
    }
  }

  private security(vs: Awaited<ReturnType<typeof api.vaultStatus>>): HTMLElement[] {
    const lockChoices: Opt[] = [["0", "Never"], ["5", "After 5 minutes"], ["15", "After 15 minutes"], ["30", "After 30 minutes"], ["60", "After 1 hour"], ["240", "After 4 hours"]];
    if (!lockChoices.some(([v]) => Number(v) === this.s.autoLockMinutes)) lockChoices.push([String(this.s.autoLockMinutes), `After ${this.s.autoLockMinutes} minutes`]);
    const rows: HTMLElement[] = [];
    if (vs.passwordless) {
      rows.push(
        this.row(
          "Master password",
          "None: Siakap opens with your Windows account on this PC, and Lock only hides the window.",
          h("button", { type: "button", onclick: () => void this.setMasterPassword() }, "Set a master password"),
        ),
      );
    } else {
      const ask = h("input", { type: "checkbox", class: "switch", checked: !vs.remembered, disabled: !vs.rememberAvailable }) as HTMLInputElement;
      ask.addEventListener("change", async () => {
        const want = ask.checked;
        ask.disabled = true;
        try {
          if (want) {
            await api.vaultSetRemember(false);
            toast("Siakap will ask for the master password when it opens.", "ok");
          } else {
            const pw = await promptDialog("Open without the master password", "Master password", {
              password: true,
              okLabel: "Turn off",
              hint: "Siakap will open straight away on this PC, for your Windows account only. Anyone who can sign in to your Windows account can then open your sessions and saved passwords.",
              validate: (v) => (v ? null : "Enter your master password."),
            });
            if (pw === null) {
              ask.checked = true;
              return;
            }
            await api.vaultSetRemember(true, pw);
            toast("Siakap will open without asking for the master password on this PC.", "ok");
          }
        } catch (e) {
          ask.checked = !want;
          toast(messageOf(e), "error");
        } finally {
          ask.disabled = !vs.rememberAvailable;
        }
      });
      const label = "Ask for the master password when Siakap opens";
      const desc = vs.rememberAvailable ? "Off: Siakap opens straight away on this PC, for your Windows account only. Lock and auto-lock still ask." : "Turning this off is only available on Windows.";
      rows.push(
        h("label", { class: "set-row check", "data-search": `${label} ${desc}`.toLowerCase() }, h("div", { class: "set-text" }, h("div", { class: "set-label" }, label), h("div", { class: "set-desc" }, desc)), h("div", { class: "set-control" }, ask)),
        this.row("Master password", "", h("button", { type: "button", onclick: () => this.changePassword() }, "Change master password")),
      );
    }
    rows.push(
      this.choice("autoLockMinutes", "Lock the app", "When nobody has used Siakap for this long.", lockChoices, (v) => Number(v)),
      this.toggle("lockDisconnects", "Disconnect all sessions when Siakap locks", "Off: terminals keep running but stay hidden until you unlock."),
      this.toggle("lockOnMinimize", "Lock when the window is minimised"),
      this.sub("Security key notices"),
      this.toggle(
        "keyNotices",
        "Tell me about my security key",
        isWindows && this.keyAvailability?.wsl
          ? "When a security key is plugged in or removed, moved to WSL or back to Windows (by Siakap or any other tool), when signing in waits for you to touch it, and when WSL can't see an attached key after the computer wakes."
          : "When a security key is plugged in or removed, and when signing in waits for you to touch it.",
      ),
      ...(isWindows ? [this.keyButtonChoice()] : []),
      ...(isWindows && this.keyAvailability?.wsl
        ? [
            this.toggle(
            "touchWsl",
            "Tell me when the key wants a touch in WSL",
            "When the key is attached to WSL and something there (ssh, git, gpg) waits for a touch. Siakap watches only the key's own touch requests inside WSL, as root, while the key is attached; nothing is stored. Smart-card (PIV) alerts are estimates.",
          ),
          ]
        : []),
      this.toggle(
        "systemNotifications",
        `Also as ${isMac ? "macOS" : isWindows ? "Windows" : "system"} notifications`,
        "While Siakap isn't the window in front, including the result of an attach, detach or re-attach you started before switching away.",
      ),
      this.row(
        "Test notification",
        `Sends a sample ${isMac ? "macOS" : isWindows ? "Windows" : "system"} notification. No USB device is changed. If none appears, check Do not disturb and the notification settings for Siakap Terminal.`,
        h("button", { type: "button", "data-f": "notify-test", onclick: () => api.notifyTest().then(() => toast("Test notification sent.", "ok", 2500), (e) => alertDialog("Test notification", messageOf(e))) }, "Send a test notification"),
      ),
    );
    return rows;
  }

  private hosts(hosts: KnownHost[]): HTMLElement[] {
    const policy = h("p", { class: "set-block host-policy", "data-search": "host key trust fingerprint new server changed refused man in the middle" },
      icon("shield", 14), " New servers ask before they are trusted. Changed host keys are always refused.");
    if (!hosts.length) return [policy, h("p", { class: "muted small set-block" }, "None yet. Servers appear here after you confirm their fingerprint the first time you connect.")];
    return [
      policy,
      h("p", { class: "muted small set-block" }, "Servers whose identity you confirmed. Remove one only if its administrator told you its key changed; you'll confirm the new fingerprint on the next connection."),
      ...hosts.map((k) =>
        h(
          "div",
          { class: "set-row kh-row", "data-search": `${k.host} ${k.port} ${k.keyType} ${k.fingerprint}`.toLowerCase() },
          h("div", { class: "set-text" }, h("div", { class: "set-label" }, `${k.host}:${k.port}`), h("div", { class: "set-desc mono" }, `${k.keyType} ${k.fingerprint}`)),
          h(
            "div",
            { class: "set-control" },
            h(
              "button",
              {
                class: "icon",
                title: "Forget this host key",
                onclick: async () => {
                  if (!(await confirmDialog("Forget host key?", `Remove the stored key for ${k.host}:${k.port}? You will be asked to verify the fingerprint again on the next connection.`, "Forget", { danger: true }))) return;
                  await api.knownHostRemove(k.host, k.port).catch((e) => toast(messageOf(e), "error"));
                  await this.render(true);
                },
              },
              icon("trash", 15),
            ),
          ),
        ),
      ),
    ];
  }

  private shortcuts(): HTMLElement[] {
    const kb = this.s.keybindings ?? {};
    const rows = ACTIONS.map((a) => {
      const keys = keysFor(a.id);
      const changed = a.id in kb;
      const row = this.row(
        a.label,
        "",
        h(
          "div",
          { class: "inline key-ctl" },
          ...(keys.length ? keys.map((k) => h("kbd", {}, comboLabel(k))) : [h("span", { class: "muted small" }, "None")]),
          h("button", { type: "button", class: "small-btn", "data-f": `key-change-${a.id}`, onclick: () => void this.recordKey(a.id) }, "Change"),
          changed
            ? h("button", { type: "button", class: "small-btn", title: `Back to ${a.keys.map(comboLabel).join(" or ") || "no shortcut"}`, onclick: () => this.setKey(a.id, null) }, "Reset")
            : null,
        ),
        { cls: "compact" },
      );
      row.dataset.search = `${a.label} ${keys.join(" ")}`.toLowerCase();
      return row;
    });
    const fixed = FIXED_SHORTCUTS.map(([k, what]) => h("div", { class: "set-row compact", "data-search": `${k} ${what}`.toLowerCase() }, h("div", { class: "set-text" }, h("div", { class: "set-label" }, what)), h("div", { class: "set-control" }, h("kbd", {}, k))));
    return [
      h("p", { class: "muted small set-block" }, "Click Change and press the keys you want. Shortcuts need Ctrl, Alt or ⌘, or a function key. On a Mac, ⌘ and a letter also works wherever Ctrl+Shift and that letter is set. Ctrl+C copies only when text is selected; with nothing selected it still stops the running program."),
      ...rows,
      Object.keys(kb).length
        ? this.row("All shortcuts", "", h("button", { type: "button", "data-f": "keys-reset-all", onclick: () => this.set({ keybindings: {} }, true) }, "Reset all"))
        : h("span"),
      this.sub("Mouse and fixed keys"),
      ...fixed,
    ];
  }

  /** Change one shortcut (null = back to the default, "" = none). */
  private setKey(id: ActionId, combo: string | null, alsoClear?: ActionId) {
    const kb = { ...(this.s.keybindings ?? {}) };
    if (combo === null) delete kb[id];
    else kb[id] = combo;
    if (alsoClear) {
      // The other action keeps any other keys it had, or has none.
      const rest = keysFor(alsoClear).filter((k) => k !== combo);
      kb[alsoClear] = rest[0] ?? "";
    }
    this.set({ keybindings: kb }, true);
  }

  /** Ask for a new shortcut: the next key press (with its modifiers). */
  private async recordKey(id: ActionId) {
    const action = ACTIONS.find((a) => a.id === id)!;
    let combo = "";
    const shown = h("kbd", { class: "key-record" }, "Press the keys...");
    const note = h("p", { class: "muted small" }, "Esc cancels.");
    const save = h("button", { class: "primary", disabled: true, "data-f": "key-save" }, "Save") as HTMLButtonElement;
    let onKey: ((e: KeyboardEvent) => void) | null = null;
    const result = await modal<string | null>(
      `Shortcut: ${action.label}`,
      (close) => {
        onKey = (e: KeyboardEvent) => {
          if (e.key === "Escape" && !e.ctrlKey && !e.altKey && !e.metaKey) return; // the dialog closes
          const c = comboOf(e);
          if (!c) return; // a modifier on its own
          if (!usableCombo(c)) {
            note.textContent = `${comboLabel(c)} can't be a shortcut: add Ctrl, Alt or ⌘, or use a function key.`;
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          combo = c;
          shown.textContent = comboLabel(c);
          const other = usedBy(c, id);
          const steals = id === "copy" && !c.includes("Shift") ? null : stealsFromTerminal(c);
          note.textContent = [other ? `${other.label} uses it now; saving moves it here.` : "", steals ? `The terminal won't get ${comboLabel(c)} any more (it's used for ${steals}).` : ""].filter(Boolean).join(" ") || "Free to use.";
          save.disabled = false;
        };
        window.addEventListener("keydown", onKey, true);
        save.onclick = () => close(combo);
        return {
          body: h("div", { class: "form" }, h("p", {}, `Press the keys for ${action.label.toLowerCase()}.`), shown, note),
          actions: [h("button", { "data-f": "key-none", onclick: () => close("") }, "No shortcut"), h("button", { onclick: () => close(null) }, "Cancel"), save],
        };
      },
      { dismissValue: null },
    );
    if (onKey) window.removeEventListener("keydown", onKey, true);
    if (result === null) return;
    const other = result ? usedBy(result, id) : undefined;
    this.setKey(id, result, other?.id);
    toast(result ? `${action.label}: ${comboLabel(result)}` : `${action.label}: no shortcut`, "ok", 2000);
  }

  private about(): HTMLElement[] {
    const result = h("div", { class: "update-result hidden" });
    const btn = h("button", { type: "button" }, icon("refresh", 14), " Check for updates") as HTMLButtonElement;
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      btn.replaceChildren(loader(14), " Checking...");
      result.classList.add("hidden");
      try {
        const u = await api.updateCheck();
        const open = h("button", { type: "button", onclick: () => api.openReleasePage(u.url).catch((e) => toast(messageOf(e), "error")) }, "Open download page");
        const install = h("button", { type: "button", class: "primary" }, icon("download", 14), " Download and install") as HTMLButtonElement;
        const bar = h("div", { class: "update-progress hidden" }, h("div", { class: "update-bar" }), h("span", { class: "muted small update-status" }));
        install.addEventListener("click", () => void this.downloadAndInstall(install, bar));
        const copy = h("button", { type: "button", onclick: () => api.clipboardWrite(u.url).then(() => toast("Link copied.", "ok", 1500)) }, "Copy link");
        result.replaceChildren(
          u.newer
            ? h("div", { class: "update-new" }, h("strong", {}, `Version ${u.latest} is available`), u.published ? h("span", { class: "muted small" }, ` (released ${u.published})`) : null, h("div", { class: "muted small" }, u.installerUrl ? `You have ${u.current}. Download and install updates Siakap and opens it again; your sessions and settings are kept.` : `You have ${u.current}. ${isMac ? "Open the download page and get the .dmg; drag Siakap into Applications to replace the old one." : "Open the download page to get it."} Your sessions and settings are kept.`))
            : h("div", { class: "update-ok" }, h("strong", {}, "You have the latest version"), h("span", { class: "muted small" }, ` (${u.current})`)),
          ...(u.newer && u.notes.trim() ? [h("details", {}, h("summary", { class: "small" }, "What's in it"), h("pre", { class: "update-notes" }, u.notes))] : []),
          h("div", { class: "inline" }, ...(u.newer ? (u.installerUrl ? [install, open, copy] : [open, copy]) : [])),
          ...(u.newer ? [bar] : []),
        );
        result.classList.remove("hidden");
      } catch (e) {
        result.replaceChildren(h("div", { class: "error" }, messageOf(e)));
        result.classList.remove("hidden");
      } finally {
        btn.disabled = false;
        btn.replaceChildren(icon("refresh", 14), " Check for updates");
      }
    });
    return [
      this.row("Version", "", h("span", { class: "mono", onclick: () => versionClicked(APP_VERSION) }, APP_VERSION)),
      this.row("Updates", "Asks GitHub for the newest release, only when you click. Siakap never checks on its own.", btn),
      this.updateAccess(),
      h("div", { class: "set-block update-block", "data-search": "update check version download" }, result),
      this.row(
        "Fonts",
        "The Doto dot-matrix font is built into Siakap under the SIL Open Font License.",
        h("button", { type: "button", onclick: () => void alertDialog("Doto font licence", DOTO_OFL) }, "Licence"),
      ),
      this.row(
        "Report a problem",
        "Makes a report of what went wrong (versions, settings and recent errors) for you to save or copy and send to the developer. Nothing is sent by the app.",
        h("button", { type: "button", onclick: () => void openReport() }, icon("bug", 14), " Report a problem"),
      ),
      this.row(
        "Guided tour",
        "",
        h("div", { class: "inline" }, h("button", { type: "button", onclick: () => this.onTour("whatsNew") }, "What's new"), h("button", { type: "button", onclick: () => this.onTour("full") }, "Show the tour again")),
      ),
      h("p", { class: "muted small set-block" }, "Siakap only connects to the servers and devices you open, and to GitHub when you click Check for updates or Download and install. It sends no usage data and never checks for anything on its own."),
    ];
  }

  /** GitHub access token: Siakap's releases are private, so updates need one. */
  private updateAccess(): HTMLElement {
    const status = h("span", { class: "muted small" }, "...");
    const input = h("input", { type: "password", placeholder: "github_pat_...", autocomplete: "off", spellcheck: "false", "data-f": "gh-token" }) as HTMLInputElement;
    const save = h("button", { type: "button", "data-f": "gh-token-save" }, "Save") as HTMLButtonElement;
    const remove = h("button", { type: "button", class: "hidden", "data-f": "gh-token-remove" }, "Remove") as HTMLButtonElement;
    const show = async () => {
      const last = await api.updateTokenStatus().catch(() => null);
      status.textContent = last ? `Saved (ends in ${last}).` : "No token saved.";
      remove.classList.toggle("hidden", !last);
      input.placeholder = last ? "Paste a new token to replace it" : "github_pat_...";
    };
    const set = async (token: string) => {
      try {
        await api.updateTokenSet(token);
        input.value = "";
        toast(token ? "Token saved. Check for updates to try it." : "Token removed.", "ok", 2500);
      } catch (e) {
        toast(messageOf(e), "error");
      }
      await show();
    };
    save.onclick = () => input.value.trim() && void set(input.value);
    input.addEventListener("keydown", (e) => e.key === "Enter" && input.value.trim() && void set(input.value));
    remove.onclick = () => void set("");
    void show();
    return this.row(
      "Update access",
      "Siakap's releases are private, so checking for and downloading updates needs your GitHub access token. Make one at github.com > Settings > Developer settings > Fine-grained tokens: Repository access: only Shaqqiem/siakap-term, and Repository permissions: Contents: Read-only. It's kept encrypted in your vault and only sent to GitHub, when you check or download.",
      h("div", { class: "token-ctl" }, h("div", { class: "inline" }, input, save, remove), status),
    );
  }

  /** Set by main.ts. */
  onAdmin?: () => void;

  /** Set by main.ts: confirm closing sessions and close them; false = not now. */
  prepareInstall?: () => Promise<boolean>;

  private async downloadAndInstall(btn: HTMLButtonElement, bar: HTMLElement) {
    const fill = bar.querySelector(".update-bar") as HTMLElement;
    const status = bar.querySelector(".update-status") as HTMLElement;
    const mb = (n: number) => (n / 1048576).toFixed(1);
    btn.disabled = true;
    bar.classList.remove("hidden");
    status.textContent = "Starting the download...";
    try {
      const ch = new Channel<{ done: number; total: number }>();
      ch.onmessage = ({ done, total }) => {
        const pct = total ? Math.round((done / total) * 100) : 0;
        fill.style.width = `${pct}%`;
        status.textContent = total ? `Downloading... ${mb(done)} of ${mb(total)} MB (${pct}%)` : `Downloading... ${mb(done)} MB`;
      };
      await api.updateDownload(ch);
      fill.style.width = "100%";
      status.textContent = "Downloaded and checked against the release's checksum.";
      play("chime");
      // Count down, so there's a moment to cancel.
      let left = 3;
      const cancel = h("button", { type: "button", class: "small-btn" }, "Not now") as HTMLButtonElement;
      const later = new Promise<boolean>((res) => {
        cancel.onclick = () => res(false);
        const tick = () => {
          if (left <= 0) return res(true);
          status.replaceChildren(`Installing in ${left}... Siakap will close, update, and open again.  `, cancel);
          left--;
          window.setTimeout(tick, 1000);
        };
        tick();
      });
      if (!(await later)) {
        status.replaceChildren("Downloaded. ", h("button", { type: "button", class: "small-btn", onclick: () => void this.installNow(status) }, "Install now"));
        return;
      }
      await this.installNow(status);
    } catch (e) {
      status.textContent = messageOf(e);
      status.classList.add("error");
      btn.disabled = false;
    }
  }

  private async installNow(status: HTMLElement) {
    status.textContent = "Ready to install.";
    if (this.prepareInstall && !(await this.prepareInstall())) {
      status.replaceChildren("Downloaded. ", h("button", { type: "button", class: "small-btn", onclick: () => void this.installNow(status) }, "Install now"));
      return;
    }
    status.textContent = "Starting the installer...";
    try {
      await api.updateInstall(pickAnimation(this.s.updateAnimation ?? "random").id);
      // Out of the way: the small update window takes over from here.
      void getCurrentWindow().minimize().catch(() => undefined);
    } catch (e) {
      status.textContent = messageOf(e);
      status.classList.add("error");
    }
  }

  // ------------------------------------------------------------ themes

  private async importThemes() {
    try {
      const [path] = await api.pickFiles("theme", false);
      if (!path) return;
      const found = parseThemes(await api.themeReadFile(path));
      const taken = [...BUILTIN_THEMES, ...this.s.customThemes].map((t) => t.name);
      const added = found.map((t) => {
        const name = uniqueName(t.name, taken);
        taken.push(name);
        return { ...t, name };
      });
      const custom = [...this.s.customThemes, ...added].slice(0, 100);
      this.set(added.length === 1 ? { ...withTheme(this.s, added[0]), customThemes: custom } : { customThemes: custom }, true);
      toast(added.length === 1 ? `Imported and applied "${added[0].name}".` : `Imported ${added.length} themes. Click one to use it.`, "ok");
    } catch (e) {
      toast(messageOf(e), "error");
    }
  }

  private async exportTheme(t: TerminalTheme) {
    try {
      const name = t.name.replace(/[^\w .@-]+/g, "-").trim() || "theme";
      const path = await api.pickSave("theme", `${name}.json`);
      if (!path) return;
      await api.saveTextFile(path, exportTheme(t));
      toast(`Exported "${t.name}" to ${path}`, "ok");
    } catch (e) {
      toast(messageOf(e), "error");
    }
  }

  private async editTheme(start: TerminalTheme) {
    const mine = (n: string) => this.s.customThemes.some((x) => x.name === n);
    const all = [...BUILTIN_THEMES, ...this.s.customThemes];
    const r = await openThemeEditor({
      start,
      settings: this.s,
      themes: all,
      isMine: mine,
      taken: all.map((t) => t.name.toLowerCase()),
      suggest: (b) => uniqueName(b, all.map((t) => t.name)),
    });
    if (!r) return;
    if (r.mode === "saveAs") {
      this.set({ ...withTheme(this.s, r.theme), customThemes: [...this.s.customThemes, r.theme].slice(0, 100) }, true);
      toast(`Saved "${r.theme.name}" to your themes and switched to it.`, "ok");
    } else if (mine(r.theme.name)) {
      this.set({ ...withTheme(this.s, r.theme), customThemes: this.s.customThemes.map((x) => (x.name === r.theme.name ? r.theme : x)) }, true);
      toast(`Saved "${r.theme.name}".`, "ok");
    } else {
      this.set(withTheme(this.s, r.theme), true);
      toast("Saved. To keep these colours as a theme of their own, use Save as...", "ok");
    }
  }

  private async saveAsTheme() {
    const taken = [...BUILTIN_THEMES, ...this.s.customThemes].map((t) => t.name.toLowerCase());
    const name = await promptDialog("Save theme", "Theme name", {
      value: uniqueName(this.s.themeName.replace(/ \(edited\)$/, "") || "My theme", taken),
      okLabel: "Save",
      validate: (v) => (!v.trim() ? "Enter a name." : taken.includes(v.trim().toLowerCase()) ? "A theme with this name already exists." : null),
    });
    if (!name) return;
    const theme = { ...currentTheme(this.s), name: name.trim().slice(0, 60) };
    this.set({ customThemes: [...this.s.customThemes, theme], themeName: theme.name }, true);
    toast(`Saved "${theme.name}". Right-click it to export it.`, "ok");
  }

  private async renameTheme(t: TerminalTheme) {
    const taken = [...BUILTIN_THEMES, ...this.s.customThemes].filter((x) => x.name !== t.name).map((x) => x.name.toLowerCase());
    const name = await promptDialog("Rename theme", "Theme name", {
      value: t.name,
      okLabel: "Rename",
      validate: (v) => (!v.trim() ? "Enter a name." : taken.includes(v.trim().toLowerCase()) ? "A theme with this name already exists." : null),
    });
    if (!name) return;
    const n = name.trim().slice(0, 60);
    this.set({ customThemes: this.s.customThemes.map((x) => (x.name === t.name ? { ...x, name: n } : x)), themeName: this.s.themeName === t.name ? n : this.s.themeName }, true);
  }

  private async deleteTheme(t: TerminalTheme) {
    if (!(await confirmDialog("Delete theme?", `Delete "${t.name}"? Terminals keep their current colours until you pick another theme.`, "Delete", { danger: true }))) return;
    this.set({ customThemes: this.s.customThemes.filter((x) => x.name !== t.name) }, true);
  }

  // ------------------------------------------------------------ passwords

  private async setMasterPassword() {
    const n1 = h("input", { type: "password", autocomplete: "off" });
    const n2 = h("input", { type: "password", autocomplete: "off" });
    const err = h("div", { class: "error" });
    const done = await modal<boolean>(
      "Set a master password",
      (close) => {
        const go = async () => {
          if (n1.value !== n2.value) return void (err.textContent = "The passwords don't match.");
          if (n1.value.length < 12) return void (err.textContent = "Use at least 12 characters. A short sentence works well.");
          try {
            await api.vaultSetMasterPassword(n1.value);
            n1.value = n2.value = "";
            close(true);
          } catch (e) {
            err.textContent = messageOf(e);
          }
        };
        return {
          body: h(
            "div",
            { class: "form" },
            h("p", { class: "muted small" }, "Siakap will ask for it when it opens and when it is locked. You can still turn off asking when it opens, in Settings."),
            field("Master password", n1),
            field("Repeat master password", n2),
            err,
          ),
          actions: [h("button", { onclick: () => close(false) }, "Cancel"), h("button", { class: "primary", onclick: () => void go() }, "Set password")],
          focus: n1,
        };
      },
      { dismissValue: false },
    );
    if (done) {
      toast("Master password set. Siakap will ask for it when it opens.", "ok");
      this.onPasswordModeChanged?.();
      await this.render(true);
    }
  }

  private async changePassword() {
    const old = h("input", { type: "password", autocomplete: "off" });
    const n1 = h("input", { type: "password", autocomplete: "off" });
    const n2 = h("input", { type: "password", autocomplete: "off" });
    const err = h("div", { class: "error" });
    await modal<void>("Change master password", (close) => {
      const go = async () => {
        if (n1.value !== n2.value) return void (err.textContent = "The new passwords don't match.");
        if (n1.value.length < 12) return void (err.textContent = "Use at least 12 characters. A short sentence works well.");
        try {
          await api.vaultChangePassword(old.value, n1.value);
          old.value = n1.value = n2.value = "";
          toast("Master password changed.", "ok");
          close();
        } catch (e) {
          err.textContent = messageOf(e);
        }
      };
      return {
        body: h("div", { class: "form" }, field("Current password", old), field("New password", n1), field("Repeat new password", n2), err),
        actions: [h("button", { onclick: () => close() }, "Cancel"), h("button", { class: "primary", onclick: () => void go() }, "Change")],
        focus: old,
      };
    });
  }
}

/** Highlight each search word inside setting labels and descriptions. */
function mark(root: HTMLElement, q: string) {
  const words = q.split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return;
  const re = new RegExp(`(${words.join("|")})`, "gi");
  root.querySelectorAll<HTMLElement>("[data-search]:not(.hidden) :is(.set-label, .set-desc)").forEach((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const t of nodes) {
      const parts = (t.nodeValue ?? "").split(re);
      if (parts.length < 2) continue;
      t.replaceWith(...parts.map((p, i) => (i % 2 ? h("mark", { class: "set-hit" }, p) : p)));
    }
  });
}

function unmark(root: HTMLElement) {
  root.querySelectorAll("mark.set-hit").forEach((m) => {
    const parent = m.parentNode;
    m.replaceWith(m.textContent ?? "");
    parent?.normalize();
  });
}
