import { matchesSearch } from "./searchmatch";
import { h, modal } from "./ui";
export interface PaletteAction { label: string; detail?: string; run: () => unknown }
/** Select an action, then close the dialog before running it. */
export async function openPalette(actions: PaletteAction[]) {
  const chosen = await modal<PaletteAction | null>("Command palette", (close) => {
    const search = h("input", { placeholder: "Search commands or sessions...", "aria-label": "Search commands or sessions", autocomplete: "off", spellcheck: "false" });
    const list = h("div", { class: "palette-results" });
    const status = h("div", { class: "muted small", role: "status" });
    let matches: PaletteAction[] = [];
    const render = () => {
      matches = actions.filter((a) => matchesSearch(search.value, a.label, a.detail ?? ""));
      list.replaceChildren(...matches.map((a) => h("button", { class: "palette-result", onclick: () => close(a) }, h("span", {}, a.label), a.detail ? h("small", { class: "muted" }, a.detail) : null)));
      status.textContent = matches.length ? `${matches.length} results` : "No matching commands.";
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
