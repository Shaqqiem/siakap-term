// Pure, render-time chrome colours. Never write corrections into a saved theme or the terminal palette.
import type { Settings } from "./api";
import { DEFAULT_PALETTE } from "./themes.ts";

type ColourSettings = Pick<Settings, "background" | "foreground" | "accent" | "palette" | "uiColors" | "appSkin">;
type RGB = [number, number, number];

const hex = (c: unknown): RGB | null => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(typeof c === "string" ? c.trim() : "");
  if (!m) return null;
  const v = m[1].length === 3 ? m[1].split("").map((x) => x + x).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)) as RGB;
};
const toHex = (c: RGB) => "#" + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lum = (c: RGB) => {
  const f = (x: number) => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
const contrast = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** The accent colour: the theme's own, else its blue, else Siakap blue. */
export function accentOf(s: ColourSettings): string {
  if (hex(s.accent)) return s.accent;
  const pal = s.palette?.length === 16 ? s.palette : null;
  return pal && hex(pal[12]) ? pal[12] : "#5aa9e6";
}

/** CSS variables for the app, from the terminal colours. */
function rawSkinVars(s: ColourSettings): Record<string, string> | null {
  const bg = hex(s.background);
  const fg = hex(s.foreground);
  if (!bg || !fg) return null;
  const light = lum(bg) > 0.4;
  const black: RGB = [0, 0, 0];
  const white: RGB = [255, 255, 255];
  // Panels sit a little darker (dark themes) or lighter (light themes) than the terminal.
  const base = light ? mix(bg, white, 0.35) : mix(bg, black, 0.18);
  let text = fg;
  if (contrast(text, base) < 7) text = light ? mix(fg, black, 0.5) : mix(fg, white, 0.5);
  const accent = hex(accentOf(s))!;
  const pal = (s.palette?.length === 16 ? s.palette : DEFAULT_PALETTE).map((c) => hex(c)!);
  const status = (i: number, fallback: string) => {
    const c = pal[i] ?? hex(fallback)!;
    return contrast(c, base) >= 2.2 ? toHex(c) : fallback;
  };
  return {
    "--bg": toHex(base),
    "--bg2": toHex(mix(base, text, light ? 0.03 : 0.035)),
    "--bg3": toHex(mix(base, text, light ? 0.07 : 0.08)),
    "--hover": toHex(mix(base, text, light ? 0.1 : 0.12)),
    "--line": toHex(mix(base, text, light ? 0.14 : 0.14)),
    "--fg": toHex(text),
    "--muted": toHex(mix(text, base, 0.42)),
    "--accent": toHex(accent),
    "--accent-fg": contrast(accent, black) > contrast(accent, white) ? "#07131d" : "#ffffff",
    "--ok": status(light ? 2 : 10, "#3fb950"),
    "--warn": status(light ? 3 : 11, "#d29922"),
    "--err": status(light ? 1 : 9, "#f85149"),
  };
}

/** Theme app-colour names and the CSS variables they set. */
const UI_VARS: Record<string, string> = { bg: "--bg", panel: "--bg2", surface: "--bg3", hover: "--hover", line: "--line", text: "--fg", muted: "--muted", accentText: "--accent-fg", ok: "--ok", warn: "--warn", err: "--err" };

/** The theme's own app colours as CSS variables. */
export function uiOverrides(s: ColourSettings): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(s.uiColors ?? {})) if (Object.hasOwn(UI_VARS, k) && hex(v)) out[UI_VARS[k]] = v;
  return out;
}

// The existing unthemed app palette; keep the stylesheet fallback in sync.
export const DEFAULT_CHROME: Readonly<Record<string, string>> = Object.freeze({
  "--bg": "#0f1216", "--bg2": "#15191f", "--bg3": "#1c2129", "--hover": "#222833", "--line": "#262c36",
  "--fg": "#e3e7ed", "--muted": "#8a94a3", "--accent": "#5aa9e6", "--accent-fg": "#07131d",
  "--ok": "#3fb950", "--warn": "#d29922", "--err": "#f85149",
});
export const CHROME_SURFACES = ["--bg", "--bg2", "--bg3", "--hover"] as const;
export const CHROME_TEXT = ["--fg", "--muted", "--accent", "--ok", "--warn", "--err"] as const;
const BLACK: RGB = [0, 0, 0];
const WHITE: RGB = [255, 255, 255];
const rounded = (c: RGB) => hex(toHex(c))!;
const meets = (c: RGB, surfaces: RGB[], min: number) => surfaces.every((bg) => contrast(c, bg) >= min);
const distance = (a: RGB, b: RGB) => a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0);

/** WCAG relative-luminance contrast for valid, opaque hex colours. */
export function contrastRatio(a: string, b: string): number {
  const x = hex(a), y = hex(b);
  if (!x || !y) throw new Error("Invalid hex colour");
  return contrast(x, y);
}

export function isLightChrome(bg: string): boolean {
  const c = hex(bg) ?? hex(DEFAULT_CHROME["--bg"])!;
  return contrast(BLACK, c) >= contrast(WHITE, c);
}

// Along a blend to black or white, a valid contrast interval ends at that pole.
// Binary search the quantized colour, then check the result (including rounding).
function towards(c: RGB, pole: RGB, accept: (candidate: RGB) => boolean): RGB {
  if (accept(c)) return c;
  let lo = 0, hi = 1, best = pole;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const candidate = rounded(mix(c, pole, mid));
    if (accept(candidate)) { best = candidate; hi = mid; } else lo = mid;
  }
  return best;
}

function readable(c: RGB, surfaces: RGB[], min: number): RGB {
  if (meets(c, surfaces, min)) return c;
  const choices = [BLACK, WHITE].filter((pole) => meets(pole, surfaces, min))
    .map((pole) => towards(c, pole, (candidate) => meets(candidate, surfaces, min)));
  if (!choices.length) throw new Error("Incompatible chrome surfaces");
  return choices.reduce((a, b) => distance(c, a) <= distance(c, b) ? a : b);
}

/** Keep valid colours exactly; minimally adjust only colours that fail. A custom
 * mixed-polarity surface may also need adjustment to support shared text tokens.
 * This guarantees the opaque token pairs, not arbitrary translucent composites. */
export function readableChrome(raw: Readonly<Record<string, string>>): Record<string, string> {
  const p = { ...DEFAULT_CHROME };
  for (const k of Object.keys(DEFAULT_CHROME)) p[k] = toHex(hex(raw[k]) ?? hex(DEFAULT_CHROME[k])!);
  const darkText = isLightChrome(p["--bg"]);
  const textPole = darkText ? BLACK : WHITE;
  const surfacePole = darkText ? WHITE : BLACK;
  for (const k of CHROME_SURFACES) {
    p[k] = toHex(towards(hex(p[k])!, surfacePole, (candidate) => contrast(candidate, textPole) >= 4.5));
  }
  const surfaces = CHROME_SURFACES.map((k) => hex(p[k])!);
  for (const k of CHROME_TEXT) p[k] = toHex(readable(hex(p[k])!, surfaces, 4.5));
  p["--control-border"] = toHex(readable(hex(p["--line"])!, surfaces, 3));
  const accent = hex(p["--accent"])!, err = hex(p["--err"])!;
  p["--accent-fg"] = toHex(readable(hex(p["--accent-fg"])!, [accent], 4.5));
  p["--err-fg"] = toHex(readable(WHITE, [err], 4.5));
  const dotAccent = readable(hex("#d71921")!, surfaces, 4.5);
  p["--dot-accent"] = toHex(dotAccent);
  p["--dot-accent-fg"] = toHex(readable(WHITE, [dotAccent], 4.5));
  return p;
}

export function skinVars(s: ColourSettings): Record<string, string> | null {
  const raw = rawSkinVars(s);
  return raw ? readableChrome(raw) : null;
}

export function appColours(s: ColourSettings): Record<string, string> | null {
  const raw = rawSkinVars(s);
  return raw ? readableChrome({ ...raw, ...uiOverrides(s) }) : null;
}

/** Effective palette for the actual app and the theme editor preview. */
export function chromeColours(s: ColourSettings): Record<string, string> {
  if (s.appSkin !== false) {
    const p = appColours(s);
    if (p) return p;
  }
  return readableChrome({ ...DEFAULT_CHROME, ...(hex(s.accent) ? { "--accent": s.accent } : {}), ...uiOverrides(s) });
}
