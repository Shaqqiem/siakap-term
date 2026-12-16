// What a plugin listed by a source means for this PC: not installed, newer, the same, older, or a name clash.

export type MarketState = "install" | "update" | "installed" | "newer" | "clash";

interface Named {
  name: string;
  version?: string;
  author?: string;
}

/** Compare dotted version numbers ("v2.10" > "2.9"). Text parts compare as text. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => v.trim().replace(/^v/i, "").split(/[.\-+]/);
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = x[i] ?? "0", q = y[i] ?? "0";
    const n = Number(p), m = Number(q);
    const c = Number.isFinite(n) && Number.isFinite(m) && p !== "" && q !== "" ? n - m : p.localeCompare(q);
    if (c) return Math.sign(c);
  }
  return 0;
}

/** How a listed plugin relates to the installed ones (same name and author = the same plugin). */
export function marketState(entry: Named, installed: Named[]): { state: MarketState; have?: string } {
  const same = installed.find((p) => p.name === entry.name && (p.author ?? "") === entry.author);
  if (same) {
    const c = compareVersions(entry.version ?? "", same.version ?? "");
    return { state: c > 0 ? "update" : c < 0 ? "newer" : "installed", have: same.version };
  }
  // Another author's plugin of the same name: installing would give two plugins with one name.
  const other = installed.find((p) => p.name === entry.name);
  return other ? { state: "clash", have: other.author } : { state: "install" };
}
