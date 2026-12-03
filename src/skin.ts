// The app's own colours ("skin") and window icon, derived from the terminal
// theme, so a theme changes the whole app, not just the terminals.
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Settings } from "./api";

import { accentOf, chromeColours, isLightChrome } from "./skin-colours";
export { accentOf, appColours, chromeColours, skinVars } from "./skin-colours";

/** Apply the effective skin, without changing the stored terminal theme. */
export function applySkin(s: Settings) {
  const root = document.documentElement;
  const vars = chromeColours(s);
  const light = isLightChrome(vars["--bg"]);
  root.style.colorScheme = light ? "light" : "dark";
  root.classList.toggle("skin-light", light);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
}

/** The Siakap icon (prompt, cursor and a dot) drawn in the theme's colours. */
export function drawIcon(s: Settings, size = 256): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const u = size / 64;
  const bg = s.background || "#11151c";
  const accent = accentOf(s);
  const fg = s.foreground || "#d8dee9";
  const r = 14 * u;
  const rect = (x: number, y: number, w: number, h: number, rad: number) => {
    g.beginPath();
    g.moveTo(x + rad, y);
    g.arcTo(x + w, y, x + w, y + h, rad);
    g.arcTo(x + w, y + h, x, y + h, rad);
    g.arcTo(x, y + h, x, y, rad);
    g.arcTo(x, y, x + w, y, rad);
    g.closePath();
  };
  rect(3 * u, 3 * u, 58 * u, 58 * u, r);
  g.fillStyle = bg;
  g.fill();
  g.lineWidth = 3.5 * u;
  g.strokeStyle = accent;
  g.stroke();
  g.lineCap = "round";
  g.lineJoin = "round";
  g.lineWidth = 6 * u;
  g.beginPath();
  g.moveTo(17 * u, 21 * u);
  g.lineTo(29 * u, 32 * u);
  g.lineTo(17 * u, 43 * u);
  g.stroke();
  g.strokeStyle = fg;
  g.beginPath();
  g.moveTo(33 * u, 43 * u);
  g.lineTo(48 * u, 43 * u);
  g.stroke();
  g.fillStyle = accent;
  g.save();
  g.translate(44 * u, 23 * u);
  g.rotate(Math.PI / 4);
  g.fillRect(-3.2 * u, -3.2 * u, 6.4 * u, 6.4 * u);
  g.restore();
  return c;
}

let lastIcon = "";
/** Set the window (taskbar) icon to match the theme. */
export async function applyIcon(s: Settings) {
  const key = s.themeIcon === false ? "default" : `${s.background}|${s.foreground}|${accentOf(s)}`;
  if (key === lastIcon) return;
  lastIcon = key;
  if (s.themeIcon === false) return; // the default icon stays until the next start
  const blob = await new Promise<Blob | null>((res) => drawIcon(s).toBlob(res, "image/png"));
  if (!blob) return;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  await getCurrentWindow()
    .setIcon(bytes)
    .catch(() => {});
}

/** Glass style: how see-through the glass is (percent) and how much it blurs (px). */
export function setGlass(transparency: number, blur: number, terminal = 30) {
  const root = document.documentElement.style;
  root.setProperty("--g-term-opacity", `${100 - Math.min(90, Math.max(0, terminal))}%`);
  root.setProperty("--t-opacity", `${100 - Math.min(90, Math.max(0, terminal))}%`);
  root.setProperty("--g-opacity", `${100 - Math.min(90, Math.max(0, transparency))}%`);
  root.setProperty("--g-blur-px", `${Math.min(60, Math.max(0, blur))}px`);
}
