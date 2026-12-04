// Developer mode: paste a command and Siakap makes a saved terminal session
// from it, shown as a button on the left rail and/or opened when Siakap starts.
// Nothing new runs here: the session opens a terminal you can see and types the
// lines into it, exactly like any session's startup commands.

import type { RedactedSession, ShellInfo } from "./api";
import { h, modal } from "./ui";
import { icon } from "./icons";
import { cleanScript, nameFromCommand } from "./devcmd";

export interface DevAction {
  name: string;
  shell: string;
  script: string;
  rail: boolean;
  startup: boolean;
}

export function devAddDialog(shells: ShellInfo[], defaultShell: string): Promise<DevAction | null> {
  return modal<DevAction | null>(
    "Add from a command",
    (close) => {
      const script = h("textarea", { rows: 4, spellcheck: "false", placeholder: "Paste a command, e.g. usbipd attach --wsl --busid 2-2" }) as HTMLTextAreaElement;
      const name = h("input", { spellcheck: "false", maxlength: 40, placeholder: "Name (optional)" }) as HTMLInputElement;
      const shell = h("select", {}, ...shells.map((s) => h("option", { value: s.id, selected: s.id === defaultShell }, s.label))) as HTMLSelectElement;
      const rail = h("input", { type: "checkbox", checked: true }) as HTMLInputElement;
      const startup = h("input", { type: "checkbox" }) as HTMLInputElement;
      const preview = h("p", { class: "muted small pre" });
      const err = h("div", { class: "error" });
      const update = () => {
        const s = cleanScript(script.value);
        const where = shells.find((x) => x.id === shell.value)?.label ?? "a terminal";
        preview.textContent = s ? `Opens ${where} in a new tab and types:\n${s}` : "";
        name.placeholder = s ? nameFromCommand(s) : "Name (optional)";
      };
      script.addEventListener("input", update);
      shell.addEventListener("change", update);
      const submit = () => {
        const s = cleanScript(script.value);
        if (!s) return void (err.textContent = "Paste a command first.");
        if (!shell.value) return void (err.textContent = "No terminal found to run it in.");
        if (!rail.checked && !startup.checked) return void (err.textContent = "Pick at least one: a rail button or when Siakap starts.");
        close({ name: name.value.trim() || nameFromCommand(s), shell: shell.value, script: s, rail: rail.checked, startup: startup.checked });
      };
      return {
        body: h("div", { class: "dev-add" },
          h("label", { class: "field" }, h("span", {}, "Command"), script,
            h("small", { class: "muted" }, "One or more lines. They are typed into a terminal you can see, never run hidden.")),
          h("label", { class: "field" }, h("span", {}, "Run it in"), shell),
          h("label", { class: "field" }, h("span", {}, "Name"), name),
          h("label", { class: "check" }, rail, " Add a button to the left rail"),
          h("label", { class: "check" }, startup, " Run it when Siakap starts (replaces the current start-up choice)"),
          preview,
          err,
        ),
        actions: [h("button", { onclick: () => close(null) }, "Cancel"), h("button", { class: "primary", onclick: submit }, "Add")],
        focus: script,
      };
    },
    { dismissValue: null },
  );
}

/** One rail button per session marked `rail`. */
export function renderRailButtons(
  box: HTMLElement,
  sessions: RedactedSession[],
  open: (s: RedactedSession) => void,
  menu: (ev: MouseEvent, s: RedactedSession) => void,
) {
  box.replaceChildren(
    ...sessions.filter((s) => s.rail).map((s) =>
      h("button", { class: "rail-custom-btn", title: s.name, "aria-label": `Open ${s.name}`, onclick: () => open(s), oncontextmenu: (ev: Event) => menu(ev as MouseEvent, s) },
        icon("play", 18), h("span", {}, s.name.length > 8 ? s.name.slice(0, 7) + "…" : s.name)),
    ),
  );
}
