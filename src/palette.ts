import { matchesSearch } from "./searchmatch";
import { icon } from "./icons";
import { comboLabel, keysFor, type ActionId } from "./keys";
import { h, modal } from "./ui";

export interface PaletteAction {
  label: string;
  detail?: string;
  /** Icon name from icons.ts. */
  icon?: string;
  /** Mirror the icon (a "previous" arrow from the "next" one). */
  flip?: boolean;
  /** Shows the action's current shortcut, if it has one. */
  keys?: ActionId;
  /** Section heading; actions keep the order they are given within it. */
  group?: string;
  run: () => unknown;
}

/** Select an action, then close the dialog before running it. */
export async function openPalette(actions: PaletteAction[]) {
  const chosen = await modal<PaletteAction | null>("Command palette", (close) => {
    const search = h("input", { placeholder: "Search commands or sessions", "aria-label": "Search commands or sessions", autocomplete: "off", spellcheck: "false" });
    const list = h("div", { class: "palette-results" });
    // Read out by screen readers; shown only when nothing matches.
    const status = h("div", { class: "muted small palette-status", role: "status" });
    let matches: PaletteAction[] = [];
    const row = (a: PaletteAction, first: boolean) => {
      const combo = a.keys ? keysFor(a.keys)[0] : undefined;
      return h(
        "button",
        { class: `palette-result${first ? " top" : ""}`, onclick: () => close(a) },
        h("span", { class: "pl-ico" }, a.icon ? icon(a.icon, 15, a.flip ? "flip-x" : "") : null),
        h("span", { class: "pl-label" }, a.label),
        a.detail ? h("small", { class: "pl-detail muted" }, a.detail) : null,
        combo ? h("kbd", {}, comboLabel(combo)) : null,
      );
    };
    const render = () => {
      matches = actions.filter((a) => matchesSearch(search.value, a.label, a.detail ?? ""));
      const groups = new Map<string, PaletteAction[]>();
      for (const a of matches) {
        const g = a.group ?? "";
        groups.set(g, [...(groups.get(g) ?? []), a]);
      }
      // Enter runs the first match: keep that one first on screen too.
      matches = [...groups.values()].flat();
      const out: HTMLElement[] = [];
      for (const [g, items] of groups) {
        if (g) out.push(h("div", { class: "palette-group", "aria-hidden": "true" }, g));
        for (const a of items) out.push(row(a, a === matches[0]));
      }
      list.replaceChildren(...out);
      status.textContent = matches.length ? `${matches.length} results` : "No matching commands or sessions.";
      status.classList.toggle("sr-only", matches.length > 0);
    };
    search.addEventListener("input", render);
    search.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "Enter" && matches[0]) { e.preventDefault(); close(matches[0]); }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const buttons = list.querySelectorAll("button");
        buttons[e.key === "ArrowDown" ? 0 : buttons.length - 1]?.focus();
      }
    });
    list.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const buttons = [...list.querySelectorAll("button")];
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      (buttons[i + (e.key === "ArrowDown" ? 1 : -1)] ?? search).focus();
    });
    render();
    return { body: h("div", { class: "palette-body" }, search, status, list), focus: search, actions: [h("button", { onclick: () => close(null) }, "Cancel")] };
  }, { dismissValue: null, wide: true });
  if (chosen) await chosen.run();
}
