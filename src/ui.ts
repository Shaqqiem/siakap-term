import { nextIndex } from "./panelkeys";
import { play } from "./sound";
import { record } from "./diag";
// Tiny DOM + modal helpers. All text goes through textContent (never
// innerHTML with data), so names from the vault can't inject markup.

type Attrs = Record<string, string | number | boolean | EventListener | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "class") el.className = String(v);
    else if (k === "value" && "value" in el) (el as HTMLInputElement).value = String(v);
    else if (k === "checked" && "checked" in el) (el as HTMLInputElement).checked = Boolean(v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  if (tag === "button" && typeof attrs.title === "string" && !el.hasAttribute("aria-label") && !children.some((c) => typeof c === "string" && c.trim())) {
    el.setAttribute("aria-label", attrs.title);
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return el;
}

/** replaceChildren that skips null/false entries. */
export function fill(el: Element, ...children: (Node | string | null | undefined | false)[]) {
  el.replaceChildren(...(children.filter((c) => c !== null && c !== undefined && c !== false) as (Node | string)[]));
}

export function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el;
}

export function toast(msg: string, kind: "info" | "error" | "ok" = "info", ms = 4000) {
  if (kind === "error") {
    play("error");
    record("error", "Error message shown");
  }
  // The same message again replaces the old one instead of stacking.
  for (const old of $("toasts").children) if ((old as HTMLElement).textContent === msg) old.remove();
  const t = h("div", { class: `toast ${kind}`, role: kind === "error" ? "alert" : "status" }, msg);
  $("toasts").append(t);
  setTimeout(() => t.remove(), kind === "error" ? Math.max(ms, 7000) : ms);
}

const dialogs: { cancel: () => void; backdrop: HTMLElement }[] = [];
let modalId = 0;
function syncDialogs() {
  const active = dialogs.at(-1);
  for (const d of dialogs) d.backdrop.inert = d !== active;
  for (const id of ["app", "lock", "win-controls"]) $(id).inert = !!active;
}
export function isModalOpen() {
  return dialogs.length > 0;
}

/** Close every open dialog at once (used when the vault locks). */
export function closeAllModals() {
  for (const d of [...dialogs].reverse()) d.cancel();
}

/** Show a modal; resolves with whatever `close` is called with. */
export function modal<T>(
  title: string,
  build: (close: (v: T) => void) => { body: Node; actions?: Node[]; focus?: HTMLElement },
  opts: { wide?: boolean; danger?: boolean; dismissValue?: T; className?: string } = {},
): Promise<T> {
  return new Promise((resolve) => {
    const prev = document.activeElement as HTMLElement | null;
    const backdrop = h("div", { class: "modal-backdrop" });
    let done = false;
    const finish = (v: T, restore: boolean) => {
      if (done) return;
      done = true;
      const i = dialogs.findIndex((d) => d.backdrop === backdrop);
      if (i >= 0) dialogs.splice(i, 1);
      backdrop.remove();
      syncDialogs();
      if (restore && prev?.isConnected && !prev.closest("[inert]")) prev.focus();
      resolve(v);
    };
    const close = (v: T) => finish(v, true);
    const { body, actions = [], focus } = build(close);
    if (done) return;
    const heading = `dialog-title-${++modalId}`;
    const box = h(
      "div",
      { class: `modal${opts.wide ? " wide" : ""}${opts.danger ? " danger" : ""}${opts.className ? ` ${opts.className}` : ""}`, role: "dialog", "aria-modal": "true", "aria-labelledby": heading, tabindex: -1 },
      h("h2", { id: heading }, title),
      body,
      actions.length ? h("div", { class: "modal-actions" }, ...actions) : null,
    );
    backdrop.append(box);
    backdrop.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        const items = [...box.querySelectorAll<HTMLElement>("button,input,select,textarea,a[href],[tabindex]")].filter((el) => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length > 0 && !el.closest("[inert]"));
        const first = items[0], last = items.at(-1);
        if (!first || !items.includes(document.activeElement as HTMLElement) || (e.shiftKey ? document.activeElement === first : document.activeElement === last)) {
          e.preventDefault();
          (e.shiftKey ? last ?? box : first ?? box).focus();
        }
      }
      if (e.key === "Escape") {
        // preventDefault too: otherwise the Esc can reach the terminal that
        // gets the focus back, and eat the next key typed there.
        e.preventDefault();
        e.stopPropagation();
        close(opts.dismissValue as T);
      }
    });
    dialogs.push({ backdrop, cancel: () => finish(opts.dismissValue as T, false) });
    $("modal-root").append(backdrop);
    syncDialogs();
    (focus ?? box.querySelector<HTMLElement>("input,textarea,select,button") ?? box).focus();
    if (!box.contains(document.activeElement)) box.focus();
  });
}

export function confirmDialog(
  title: string,
  message: string | Node,
  okLabel = "OK",
  opts: { danger?: boolean } = {},
): Promise<boolean> {
  return modal<boolean>(
    title,
    (close) => {
      const ok = h("button", { class: opts.danger ? "danger" : "primary", onclick: () => close(true) }, okLabel);
      return {
        body: typeof message === "string" ? h("p", { class: "pre" }, message) : message,
        actions: [h("button", { onclick: () => close(false) }, "Cancel"), ok],
        focus: opts.danger ? undefined : ok,
      };
    },
    { danger: opts.danger, dismissValue: false },
  );
}

export function alertDialog(title: string, message: string): Promise<void> {
  return modal<void>(title, (close) => {
    const ok = h("button", { class: "primary", onclick: () => close() }, "OK");
    return { body: h("p", { class: "pre" }, message), actions: [ok], focus: ok };
  });
}

/** Ask for one value. `validate` returns an error message or null. */
export function promptDialog(
  title: string,
  label: string,
  opts: { value?: string; password?: boolean; validate?: (v: string) => string | null; okLabel?: string; hint?: string } = {},
): Promise<string | null> {
  return modal<string | null>(
    title,
    (close) => {
      const input = h("input", {
        type: opts.password ? "password" : "text",
        value: opts.value ?? "",
        spellcheck: "false",
        autocomplete: "off",
      });
      const err = h("div", { class: "error" });
      const submit = () => {
        const v = input.value;
        const e = opts.validate?.(v) ?? null;
        if (e) {
          err.textContent = e;
          return;
        }
        close(v);
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          submit();
        }
      });
      return {
        body: h("label", { class: "field" }, h("span", {}, label), input, opts.hint ? h("small", { class: "muted" }, opts.hint) : null, err),
        actions: [
          h("button", { onclick: () => close(null) }, "Cancel"),
          h("button", { class: "primary", onclick: submit }, opts.okLabel ?? "OK"),
        ],
        focus: input,
      };
    },
    { dismissValue: null },
  );
}

export function field(label: string, input: HTMLElement, hint?: string): HTMLElement {
  return h("label", { class: "field" }, h("span", {}, label), input, hint ? h("small", { class: "muted" }, hint) : null);
}

export function select(options: [string, string][], value: string): HTMLSelectElement {
  const s = h("select", {});
  for (const [v, l] of options) s.append(h("option", { value: v }, l));
  s.value = value;
  return s;
}

export function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  const u = ["KiB", "MiB", "GiB", "TiB"];
  let i = -1;
  do {
    n /= 1024;
    i++;
  } while (n >= 1024 && i < u.length - 1);
  return `${n.toFixed(n < 10 ? 1 : 0)} ${u[i]}`;
}

/** Group items into a folder tree for rendering. */
export interface FolderNode<T> {
  name: string;
  path: string;
  children: Map<string, FolderNode<T>>;
  items: T[];
}
export function buildTree<T>(items: T[], folderOf: (t: T) => string, extraFolders: string[] = []): FolderNode<T> {
  const root: FolderNode<T> = { name: "", path: "", children: new Map(), items: [] };
  const ensure = (path: string) => {
    let node = root;
    if (!path) return node;
    let acc = "";
    for (const seg of path.split("/")) {
      acc = acc ? `${acc}/${seg}` : seg;
      let c = node.children.get(seg);
      if (!c) {
        c = { name: seg, path: acc, children: new Map(), items: [] };
        node.children.set(seg, c);
      }
      node = c;
    }
    return node;
  };
  for (const f of extraFolders) ensure(f);
  for (const it of items) ensure(folderOf(it)).items.push(it);
  return root;
}

export interface MenuEntry {
  label: string;
  action: () => unknown;
  danger?: boolean;
  disabled?: boolean;
  /** A coloured dot before the label. */
  dot?: string;
  /** Quiet text after the label (a count, a shortcut). */
  hint?: string;
}

let openMenu: HTMLElement | null = null;
let menuOrigin: HTMLElement | null = null;
export function closeMenu(restore = false) {
  openMenu?.remove();
  openMenu = null;
  const origin = menuOrigin;
  menuOrigin = null;
  if (restore && origin?.isConnected && !origin.closest("[inert]")) {
    if (!origin.getClientRects().length) {
      const row = origin.closest<HTMLElement>(".row");
      const parent = row?.tabIndex === 0 ? row : row?.querySelector<HTMLElement>(".folder-toggle");
      parent?.focus({ preventScroll: true });
    }
    origin.focus({ preventScroll: true });
  }
}

/** Small pop-up menu at the mouse (right-click) or under a button. */
export function showMenu(ev: MouseEvent | KeyboardEvent, entries: MenuEntry[]) {
  ev.preventDefault();
  ev.stopPropagation();
  closeMenu();
  menuOrigin = ev.currentTarget instanceof HTMLElement ? ev.currentTarget : document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const menu = h(
    "div",
    { class: "menu", role: "menu" },
    ...entries.map((e) =>
      h(
        "button",
        {
          class: `menu-item${e.danger ? " danger-text" : ""}`,
          role: "menuitem",
          tabindex: -1,
          disabled: e.disabled,
          onclick: () => {
            closeMenu(true);
            void Promise.resolve(e.action()).catch((x) => toast(String((x as Error)?.message ?? x), "error"));
          },
        },
        e.dot ? h("span", { class: "menu-dot", style: `background:${e.dot}`, "aria-hidden": "true" }) : null,
        e.label,
        e.hint ? h("span", { class: "menu-hint" }, e.hint) : null,
      ),
    ),
  );
  menu.tabIndex = -1;
  menu.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || e.key === "Tab") {
      // Tab returns to the origin, then follows the normal tab order.
      if (e.key === "Escape") e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
      return;
    }
    const items = [...menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const i = nextIndex(items.length, items.indexOf(document.activeElement as HTMLButtonElement), e.key);
    if (i !== null) {
      e.preventDefault();
      e.stopPropagation();
      items[i].focus();
    }
  });
  document.body.append(menu);
  const r = menu.getBoundingClientRect();
  const target = menuOrigin && (ev.type === "click" || ev instanceof KeyboardEvent) ? menuOrigin.getBoundingClientRect() : null;
  let x = target ? target.left : ev instanceof MouseEvent ? ev.clientX : 8;
  let y = target ? target.bottom + 2 : ev instanceof MouseEvent ? ev.clientY : 8;
  x = Math.min(x, window.innerWidth - r.width - 8);
  y = Math.min(y, window.innerHeight - r.height - 8);
  const zoom = Number.parseFloat(getComputedStyle(menu).zoom || "1") || 1;
  menu.style.left = `${Math.max(8, x) / zoom}px`;
  menu.style.top = `${Math.max(8, y) / zoom}px`;
  openMenu = menu;
  // Opened with the mouse: focus the menu itself so no item shows a keyboard ring;
  // the arrow keys still reach the items. From the keyboard (Shift+F10, Menu key, Enter
  // on a button), start on the first item.
  const byMouse = ev instanceof MouseEvent && performance.now() - lastPointerDown < 1500;
  ((byMouse ? null : menu.querySelector<HTMLElement>("button:not([disabled])")) ?? menu).focus();
}
let lastPointerDown = -Infinity;
window.addEventListener("pointerdown", () => { lastPointerDown = performance.now(); }, true);
window.addEventListener("keydown", () => { lastPointerDown = -Infinity; }, true);
window.addEventListener("mousedown", (e) => {
  if (openMenu && !openMenu.contains(e.target as Node)) closeMenu();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeMenu();
});
window.addEventListener("blur", () => closeMenu());

// ------------------------------------------------------------------ pointer drag
// HTML drag and drop is unreliable in the Windows web view while file drops
// are enabled, so rows are dragged with pointer events instead. Drop targets
// carry `data-drop="<value>"`; `onDrop` gets that value.

export interface DragOptions {
  label: string;
  /** Return false to refuse a target. */
  accept?: (target: string) => boolean;
  onDrop: (target: string) => void;
  /** Called on every move with the hovered target (or null). */
  onOver?: (target: HTMLElement | null, e: PointerEvent) => void;
  /** Use a live callback instead of drop targets (tab reordering). */
  ghost?: boolean;
  onEnd?: () => void;
}

export function enableDrag(el: HTMLElement, opts: DragOptions) {
  el.addEventListener("pointerdown", (down) => {
    if (down.button !== 0 || (down.target as HTMLElement).closest("button,input,select,textarea")) return;
    const sx = down.clientX;
    const sy = down.clientY;
    let active = false;
    // Touch: a swipe scrolls the list; press and hold (~0.45 s) to pick a row up.
    const touch = down.pointerType === "touch";
    let held = !touch;
    let holdTimer = 0;
    const noScroll = (e: TouchEvent) => active && e.preventDefault();
    if (touch) {
      holdTimer = window.setTimeout(() => {
        held = true;
        el.classList.add("drag-ready");
        navigator.vibrate?.(15);
      }, 450);
      el.addEventListener("touchmove", noScroll, { passive: false });
    }
    let ghost: HTMLElement | null = null;
    let over: HTMLElement | null = null;
    const setOver = (t: HTMLElement | null) => {
      if (over === t) return;
      over?.classList.remove("drop-target");
      over = t;
      over?.classList.add("drop-target");
    };
    const move = (e: PointerEvent) => {
      if (!active) {
        if (Math.hypot(e.clientX - sx, e.clientY - sy) < 6) return;
        if (!held) {
          // Moved before the hold: it's a scroll, not a drag.
          window.clearTimeout(holdTimer);
          return finish(false);
        }
        active = true;
        el.setPointerCapture(e.pointerId);
        el.classList.add("dragging");
        document.body.classList.add("is-dragging");
        if (opts.ghost !== false) {
          ghost = h("div", { class: "drag-ghost" }, opts.label);
          document.body.append(ghost);
        }
      }
      if (ghost) ghost.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 8}px)`;
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-drop]") ?? null;
      setOver(hit && (!opts.accept || opts.accept(hit.dataset.drop ?? "")) ? hit : null);
      opts.onOver?.(over, e);
    };
    const finish = (drop: boolean) => {
      window.clearTimeout(holdTimer);
      el.classList.remove("drag-ready");
      el.removeEventListener("touchmove", noScroll);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      if (!active) return;
      el.classList.remove("dragging");
      document.body.classList.remove("is-dragging");
      ghost?.remove();
      const target = over;
      setOver(null);
      // The click that ends a drag must not also activate the row.
      const block = (c: Event) => (c.stopPropagation(), c.preventDefault());
      window.addEventListener("click", block, true);
      setTimeout(() => window.removeEventListener("click", block, true), 0);
      if (drop && target) opts.onDrop(target.dataset.drop ?? "");
      opts.onEnd?.();
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  });
}
