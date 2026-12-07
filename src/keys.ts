// Keyboard shortcuts: the actions, their default keys, and the user's own keys
// (Settings > Keyboard shortcuts). A shortcut is written like "Ctrl+Shift+T",
// "Ctrl+=" or "Alt+F2": modifiers in the order Ctrl, Alt, Shift, Cmd, then the key.

import { isMac } from "./platform.ts";

export type ActionId =
  | "palette"
  | "newTab"
  | "taskView"
  | "nextDesk"
  | "prevDesk"
  | "splitH"
  | "splitV"
  | "grid"
  | "closePane"
  | "nextPane"
  | "prevPane"
  | "nextTab"
  | "prevTab"
  | "copy"
  | "paste"
  | "find"
  | "sendBreak"
  | "zoomIn"
  | "zoomOut"
  | "zoomReset";

export interface Action {
  id: ActionId;
  label: string;
  /** Default keys (the first is the one shown). */
  keys: string[];
  /** Handled inside the terminal (it must not reach the program running there). */
  terminal?: boolean;
}

export const ACTIONS: Action[] = [
  { id: "palette", label: "Command palette", keys: [] },
  { id: "newTab", label: "New tab", keys: ["Ctrl+Shift+T"] },
  { id: "splitH", label: "Split side by side", keys: ["Ctrl+Shift+D"] },
  { id: "splitV", label: "Split top and bottom", keys: ["Ctrl+Shift+E"] },
  { id: "grid", label: "Split into four panes", keys: ["Ctrl+Shift+G"] },
  { id: "closePane", label: "Close the focused pane", keys: ["Ctrl+Shift+W"] },
  { id: "nextPane", label: "Next pane", keys: [] },
  { id: "prevPane", label: "Previous pane", keys: [] },
  { id: "nextTab", label: "Next tab", keys: ["Ctrl+Tab"] },
  { id: "prevTab", label: "Previous tab", keys: ["Ctrl+Shift+Tab"] },
  { id: "taskView", label: "Show all desktops", keys: ["Ctrl+Alt+Up"] },
  { id: "nextDesk", label: "Next desktop", keys: ["Ctrl+Alt+Right"] },
  { id: "prevDesk", label: "Previous desktop", keys: ["Ctrl+Alt+Left"] },
  // Ctrl+C only copies when text is selected; otherwise it still reaches the
  // terminal (stopping the running program). See Tabs.keyHandler.
  { id: "copy", label: "Copy the selection", keys: ["Ctrl+C", "Ctrl+Shift+C"], terminal: true },
  { id: "paste", label: "Paste", keys: ["Ctrl+V", "Ctrl+Shift+V"], terminal: true },
  { id: "find", label: "Find in the terminal", keys: ["Ctrl+Shift+F"], terminal: true },
  { id: "sendBreak", label: "Send a break (serial consoles)", keys: ["Ctrl+Shift+B"], terminal: true },
  { id: "zoomIn", label: "Zoom the terminal in", keys: ["Ctrl+=", "Ctrl+Shift+=", "Ctrl+Num+"], terminal: true },
  { id: "zoomOut", label: "Zoom the terminal out", keys: ["Ctrl+-", "Ctrl+Num-"], terminal: true },
  { id: "zoomReset", label: "Reset the terminal zoom", keys: ["Ctrl+0", "Ctrl+Num0"], terminal: true },
];

const KEY_NAMES: Record<string, string> = {
  Equal: "=", Minus: "-", Comma: ",", Period: ".", Slash: "/", Backslash: "\\", Semicolon: ";", Quote: "'", Backquote: "`",
  BracketLeft: "[", BracketRight: "]", Space: "Space", Enter: "Enter", Tab: "Tab", Backspace: "Backspace", Delete: "Delete",
  Insert: "Insert", Home: "Home", End: "End", PageUp: "PageUp", PageDown: "PageDown", ArrowUp: "Up", ArrowDown: "Down",
  ArrowLeft: "Left", ArrowRight: "Right", Escape: "Esc", NumpadAdd: "Num+", NumpadSubtract: "Num-", NumpadMultiply: "Num*",
  NumpadDivide: "Num/", NumpadEnter: "NumEnter", NumpadDecimal: "Num.",
};

/** The key part of a shortcut for this key press, or "" for a lone modifier. */
function keyName(code: string): string {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return "Num" + code.slice(6);
  if (/^F([1-9]|1\d|2[0-4])$/.test(code)) return code;
  return KEY_NAMES[code] ?? "";
}

/** "Ctrl+Shift+T" for a key press (or "" for a modifier on its own). */
export function comboOf(e: Pick<KeyboardEvent, "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">): string {
  const k = keyName(e.code);
  if (!k) return "";
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Cmd", k].filter(Boolean).join("+");
}

/** Split "Ctrl+Num+" into modifiers ["Ctrl"] and key "Num+". */
export function splitCombo(combo: string): { mods: string[]; key: string } {
  const t = combo.split("+");
  if (t.length >= 2 && t[t.length - 1] === "") return { mods: t.slice(0, -2), key: t[t.length - 2] + "+" };
  return { mods: t.slice(0, -1), key: t[t.length - 1] };
}

/** Is `combo` a shortcut Siakap can use? It needs Ctrl, Alt or Cmd, or a function key. */
export function usableCombo(combo: string): boolean {
  if (!combo || combo.length > 40) return false;
  const { mods, key } = splitCombo(combo);
  if (!key || !mods.every((m) => ["Ctrl", "Alt", "Shift", "Cmd"].includes(m)) || new Set(mods).size !== mods.length) return false;
  return mods.includes("Ctrl") || mods.includes("Alt") || mods.includes("Cmd") || /^F\d+$/.test(key);
}

/** Shortcuts that take a key the terminal needs (warned about when chosen). */
export function stealsFromTerminal(combo: string): string | null {
  const m = /^Ctrl\+([A-Z])$/.exec(combo);
  if (!m) return null;
  const known: Record<string, string> = { C: "stopping the running program", D: "ending input (logging out)", Z: "pausing the program", L: "clearing the screen", R: "searching your command history", A: "going to the start of the line", E: "going to the end of the line", W: "deleting a word", U: "deleting the line" };
  return known[m[1]] ?? "the program running in the terminal";
}

let custom: Record<string, string> = {};

/** The user's keys from Settings (action id -> combo, "" = no shortcut). */
export function setCustomKeys(map: Record<string, string> | undefined) {
  custom = { ...(map ?? {}) };
}

/** The keys for an action now: the user's own, or the defaults. */
export function keysFor(id: ActionId): string[] {
  if (id in custom) return custom[id] ? [custom[id]] : [];
  return ACTIONS.find((a) => a.id === id)?.keys ?? [];
}

/** Which action this key press is, if any. On a Mac, Cmd+key also works for Ctrl+Shift+key. */
export function actionFor(e: KeyboardEvent, scope?: "terminal" | "app"): ActionId | null {
  const combo = comboOf(e);
  if (!combo) return null;
  const mac = isMac && e.metaKey && !e.ctrlKey && !e.altKey ? combo.replace(/^(Shift\+)?Cmd\+/, "Ctrl+Shift+") : null;
  for (const a of ACTIONS) {
    if (scope === "terminal" && !a.terminal) continue;
    if (scope === "app" && a.terminal) continue;
    const ks = keysFor(a.id);
    if (ks.includes(combo) || (mac && ks.includes(mac))) return a.id;
  }
  return null;
}

/** How to show a shortcut: "Ctrl+Shift+T", or "⌘T" on a Mac for Ctrl+Shift+letter. */
export function comboLabel(combo: string): string {
  const shown = combo.replace(/\+Num\+$/, "+Numpad +").replace(/Num(\d|-|\*|\/|\.)$/, "Numpad $1");
  if (!isMac) return shown;
  return shown.replace(/^Ctrl\+Shift\+([A-Z])$/, "⌘$1").replace(/Cmd\+/g, "⌘");
}

/** Who else uses this combo (for "already used by ..."). */
export function usedBy(combo: string, except: ActionId): Action | undefined {
  return ACTIONS.find((a) => a.id !== except && keysFor(a.id).includes(combo));
}
