// Pixel fish for the games: the screensaver's siakap sprite, recoloured per kind.
// Shared by Fishing and Siakap Hunter.
import { COLOURS, GOLD, paintFish } from "./screensaver";

/** Colours for a kind of fish (Hunter's fish bring their own). */
export interface Look { top: string; mid: string; belly: string; fin: string; eye: string; tall: number; spiny?: boolean; stripes?: "bars" | "waves" | "spots"; whiskers?: boolean; spikes?: boolean }

const PALETTES: Record<string, Record<string, string>> = {
  siakap: COLOURS,
  golden: GOLD,
  tilapia: { B: "#55705a", S: "#9db59c", L: "#d7e3cf", F: "#6b8a6b", T: "#7a9878", E: "#e05a47", P: "#1b1b1b" },
  keli: { B: "#2f2b29", S: "#4b4440", L: "#8b7f75", F: "#3a3431", T: "#3a3431", E: "#d9c36a", P: "#111111" },
  kembung: { B: "#2c5b8f", S: "#7fb0d8", L: "#e8f1f8", F: "#3d6fa3", T: "#3d6fa3", E: "#f1c40f", P: "#111111" },
  giant: { B: "#2e3a46", S: "#6f7f8f", L: "#c9d3dc", F: "#3a4856", T: "#3a4856", E: "#e5484d", P: "#111111" },
  ghost: { B: "#cfe6f0", S: "#e9f6fb", L: "#ffffff", F: "#bcdbe8", T: "#bcdbe8", E: "#6fd3ff", P: "#0b2a3a" },
};
const FLASH = { B: "#fff", S: "#fff", L: "#fff", F: "#fff", T: "#fff", E: "#fff", P: "#fff" };
const BOOT = ["..BBBB....", "..BBBB....", "..BBBB....", "..BBBBBBB.", ".BBBBBBBBB", "SSSSSSSSSS"];
const BOOT_C = { B: "#4a3a2a", S: "#2a2a2a" };
const CHEST = ["..CCCCCC..", ".CGGGGGGC.", "CCCCYYCCCC", "CGGGYYGGGC", "CGGGGGGGGC", "CCCCCCCCCC"];
const CHEST_C = { C: "#5a3a1e", G: "#8a5a2e", Y: "#f5c542" };

/** A colour darker (t < 0) or lighter (t > 0). */
export function shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}

/** Draw a sprite from rows of letters; "." is empty. */
function sprite(g: CanvasRenderingContext2D, rows: string[], colours: Record<string, string>, x: number, y: number, s: number) {
  rows.forEach((row, ry) => [...row].forEach((c, rx) => c !== "." && ((g.fillStyle = colours[c]), g.fillRect(x + rx * s, y + ry * s, s, s))));
}

export interface FishDraw { kind: string; look?: Look; wag: number; ghost?: boolean; crown?: boolean; glint?: number; flash?: boolean; angry?: boolean }

/** A pixel fish (or boot, or chest) centred on x, y, about `len` long, facing dir. */
export function drawFish(g: CanvasRenderingContext2D, x: number, y: number, len: number, dir: 1 | -1, f: FishDraw) {
  if (f.kind === "boot" || f.kind === "chest") {
    const s = Math.max(1, Math.round(len / 10));
    sprite(g, f.kind === "boot" ? BOOT : CHEST, f.flash ? FLASH : f.kind === "boot" ? BOOT_C : CHEST_C, Math.round(x - 5 * s), Math.round(y - 3 * s), s);
    return;
  }
  const L = f.look;
  const pal = f.flash ? FLASH : f.ghost ? PALETTES.ghost : L ? { B: L.top, S: L.mid, L: L.belly, F: L.fin, T: L.fin, E: L.eye, P: "#111111" } : (PALETTES[f.kind] ?? COLOURS);
  const px = Math.max(1, Math.round(len / 22));
  paintFish(g, Math.round(x - 11 * px), Math.round(y - 5 * px), px, dir, null, f.wag, pal, f.crown);
}
