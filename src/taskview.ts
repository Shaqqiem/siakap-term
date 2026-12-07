// Desktops overview, like Windows Task View: the chosen desktop's tabs as
// cards on top, every desktop along the bottom with "New desktop". Click a
// tab to open it, a desktop to show its tabs (double-click to switch), drag a
// tab onto a desktop to move it there.

import type { TabManager, Tab } from "./tabs";
import { h, promptDialog, confirmDialog } from "./ui";
import { icon } from "./icons";

let open: { el: HTMLElement; close: () => void } | null = null;

export const closeTaskView = () => open?.close();

export function openTaskView(tabs: TabManager, extra: { savedLayouts: () => void }) {
  if (open) return open.close();
  let shown = tabs.desk;
  const back = document.activeElement as HTMLElement | null;
  const el = h("div", { class: "taskview", role: "dialog", "aria-modal": "true", "aria-label": "Desktops" });

  const close = () => {
    el.remove();
    document.removeEventListener("keydown", onKey, true);
    open = null;
    if (back?.isConnected) back.focus();
  };
  const go = (fn: () => void) => {
    close();
    fn();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), close());
  };

  const status = (t: Tab) => {
    const ps = [t.focused];
    return ps.some((p) => p.status === "connected") ? "connected" : ps.some((p) => p.status === "connecting") ? "connecting" : "closed";
  };

  const tabCard = (t: Tab) => {
    const title = t.customTitle ?? t.focused.title;
    const card = h("button", { type: "button", class: `tv-tab${t === tabs.active ? " current" : ""}`, title: `Open ${title}. Drag onto a desktop to move it.` },
      h("span", { class: "tv-tab-head" }, h("span", { class: `dot ${status(t)}`, "aria-hidden": "true" }), h("span", { class: "tv-tab-title" }, title)),
      h("pre", { class: "tv-preview", "aria-hidden": "true" }, tabs.previewLines(t, 10).join("\n")),
    );
    card.addEventListener("click", () => go(() => tabs.activate(t)));
    dragToDesk(card, t);
    return card;
  };

  // Pointer drag (HTML drag and drop is taken by file drops on Windows).
  const dragToDesk = (card: HTMLElement, t: Tab) => {
    card.addEventListener("pointerdown", (down) => {
      if (down.button !== 0) return;
      let ghost: HTMLElement | null = null;
      const move = (e: PointerEvent) => {
        if (!ghost) {
          if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 8) return;
          ghost = h("div", { class: "tv-ghost" }, t.customTitle ?? t.focused.title);
          el.append(ghost);
          card.classList.add("dragging");
        }
        ghost.style.transform = `translate(${e.clientX + 8}px, ${e.clientY + 8}px)`;
        for (const d of el.querySelectorAll(".tv-desk")) d.classList.toggle("drop", d.contains(document.elementFromPoint(e.clientX, e.clientY)));
      };
      const up = (e: PointerEvent) => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        if (!ghost) return;
        ghost.remove();
        card.classList.remove("dragging");
        const block = (c: Event) => (c.stopPropagation(), c.preventDefault());
        window.addEventListener("click", block, true);
        setTimeout(() => window.removeEventListener("click", block, true), 0);
        const target = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>(".tv-desk");
        const id = Number(target?.dataset.desk);
        if (id && id !== t.desk) {
          const keep = tabs.desk;
          tabs.moveTabToDesk(t, id);
          if (tabs.desk !== keep) tabs.switchDesk(keep);
          draw();
        }
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    });
  };

  const draw = () => {
    if (!tabs.desks.some((d) => d.id === shown)) shown = tabs.desk;
    const list = tabs.deskTabs(shown);
    const desk = tabs.desks.find((d) => d.id === shown)!;
    const windows = h("div", { class: "tv-tabs" },
      ...(list.length ? list.map(tabCard) : [h("p", { class: "tv-empty" }, `${desk.name} has no tabs. Open one there, or drag a tab onto it.`)]));
    const desks = h("div", { class: "tv-desks", role: "list" },
      ...tabs.desks.map((d) => {
        const n = tabs.deskTabs(d.id).length;
        const card = h("div", { role: "listitem", class: `tv-desk${d.id === tabs.desk ? " current" : ""}${d.id === shown ? " shown" : ""}`, "data-desk": String(d.id) },
          h("button", { type: "button", class: "tv-desk-main", title: `Switch to ${d.name}`, "aria-label": `${d.name}, ${n} ${n === 1 ? "tab" : "tabs"}` },
            h("span", { class: "tv-desk-name" }, d.name),
            h("span", { class: "tv-desk-thumb", "aria-hidden": "true" }, ...tabs.deskTabs(d.id).slice(0, 6).map((t) => h("span", { class: "tv-mini" }, t.customTitle ?? t.focused.title))),
            h("span", { class: "tv-desk-count muted" }, n === 1 ? "1 tab" : `${n} tabs`)),
          h("span", { class: "tv-desk-tools" },
            h("button", { type: "button", class: "icon-btn", title: `Rename ${d.name}`, "aria-label": `Rename ${d.name}`, onclick: async () => {
              const name = await promptDialog("Rename desktop", "Name", { value: d.name, okLabel: "Rename" });
              if (name !== null) tabs.renameDesk(d.id, name);
              if (open) draw();
            } }, icon("edit", 13)),
            tabs.desks.length > 1
              ? h("button", { type: "button", class: "icon-btn", title: `Close ${d.name}`, "aria-label": `Close ${d.name}`, onclick: async () => {
                  if (n && !(await confirmDialog("Close desktop?", `Its ${n === 1 ? "tab moves" : `${n} tabs move`} to the desktop next to it. Nothing is disconnected.`, "Close desktop"))) return;
                  tabs.removeDesk(d.id);
                  if (open) draw();
                } }, icon("x", 13))
              : null),
        );
        const main = card.querySelector<HTMLElement>(".tv-desk-main")!;
        main.addEventListener("mouseenter", () => { if (shown !== d.id) { shown = d.id; draw(); el.querySelector<HTMLElement>(`[data-desk="${d.id}"] .tv-desk-main`)?.focus({ preventScroll: true }); } });
        main.addEventListener("click", () => go(() => tabs.switchDesk(d.id)));
        return card;
      }),
      h("button", { type: "button", class: "tv-desk tv-new", title: "New desktop", onclick: () => go(() => tabs.newDesk()) }, icon("plus", 18), h("span", {}, "New desktop")),
    );
    el.replaceChildren(
      h("div", { class: "tv-top" },
        h("h2", { class: "tv-title" }, desk.name),
        h("button", { type: "button", class: "small-btn", onclick: () => go(extra.savedLayouts) }, "Saved layouts..."),
        h("button", { type: "button", class: "icon-btn", title: "Close (Esc)", "aria-label": "Close", onclick: close }, icon("x", 16))),
      windows,
      desks,
    );
  };

  el.addEventListener("click", (e) => { if (e.target === el) close(); });
  document.addEventListener("keydown", onKey, true);
  document.body.append(el);
  open = { el, close };
  draw();
  el.querySelector<HTMLElement>(".tv-desk.current .tv-desk-main")?.focus();
}
