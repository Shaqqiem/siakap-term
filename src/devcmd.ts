// Developer mode: pure helpers for pasted commands (tested in devcmd.test.ts).

/** A short default name: the first word of the first command, e.g. `usbipd`. */
export function nameFromCommand(script: string): string {
  const first = script.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? "";
  const word = first.split(/\s+/)[0].split(/[\\/]/).pop() ?? "";
  return word.replace(/\.exe$/i, "").replace(/[\p{C}]/gu, "").slice(0, 24) || "Action";
}

/** The pasted lines, trimmed of blank lines at the ends; null if there is nothing to run. */
export function cleanScript(script: string): string | null {
  const lines = script.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trimEnd());
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.length ? lines.join("\n") : null;
}
