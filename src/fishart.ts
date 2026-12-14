// Cartoon fish for the games: round bodies, ink outlines, big shiny eyes.
// Shared by Fishing and Siakap Hunter.

export interface Look { top: string; mid: string; belly: string; fin: string; eye: string; tall: number; spiny?: boolean; stripes?: "bars" | "waves" | "spots"; whiskers?: boolean; spikes?: boolean; long?: boolean }
export const LOOKS: Record<string, Look> = {
  siakap: { top: "#4d6a86", mid: "#9db8cf", belly: "#f3f7fa", fin: "#6f8ea9", eye: "#f2b134", tall: 0.42, spiny: true },
  golden: { top: "#e09a10", mid: "#ffd24a", belly: "#fff6cc", fin: "#f0ae1e", eye: "#8a4b00", tall: 0.42, spiny: true },
  giant: { top: "#243341", mid: "#4f6476", belly: "#c4d0da", fin: "#34485a", eye: "#ff4d4f", tall: 0.42, spiny: true },
  tilapia: { top: "#4c7a52", mid: "#8fbf8f", belly: "#eef6e6", fin: "#6c9c70", eye: "#ff6a4d", tall: 0.55, stripes: "bars" },
  keli: { top: "#3b332f", mid: "#6a5c54", belly: "#b8a89a", fin: "#4c423c", eye: "#ffd86a", tall: 0.3, whiskers: true },
  kembung: { top: "#1d4f8f", mid: "#4f8fd6", belly: "#f2f8ff", fin: "#4f8fd6", eye: "#ffd23f", tall: 0.34, stripes: "waves" },
  ghost: { top: "#9fd8ee", mid: "#d8f3fc", belly: "#ffffff", fin: "#bfe8f6", eye: "#5fd0ff", tall: 0.42, spiny: true },
};

/** A colour darker (t < 0) or lighter (t > 0). */
export function shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}

export interface FishDraw { kind: string; look?: Look; wag: number; ghost?: boolean; crown?: boolean; glint?: number; flash?: boolean; angry?: boolean }

/** A fish (or boot, or chest) centred on x, y, `len` long, facing dir. */
export function drawFish(g: CanvasRenderingContext2D, x: number, y: number, len: number, dir: 1 | -1, f: FishDraw) {
  g.save();
  g.translate(x, y);
  // A little squash and stretch as it swims.
  g.scale(dir * (1 + f.wag * 0.035), 1 - f.wag * 0.035);
  g.lineJoin = "round";
  g.lineCap = "round";
  const ow = Math.max(1.4, len * 0.03);
  if (f.kind === "boot") {
    g.fillStyle = "#6b4a2e";
    g.strokeStyle = "#2a1a0e";
    g.lineWidth = ow;
    g.beginPath();
    g.moveTo(-len * 0.28, -len * 0.45);
    g.lineTo(len * 0.04, -len * 0.45);
    g.lineTo(len * 0.04, -len * 0.02);
    g.quadraticCurveTo(len * 0.45, -len * 0.02, len * 0.45, len * 0.22);
    g.lineTo(-len * 0.28, len * 0.22);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#2e2620";
    g.fillRect(-len * 0.3, len * 0.18, len * 0.77, len * 0.1);
    g.restore();
    return;
  }
  if (f.kind === "chest") {
    g.strokeStyle = "#3a200c";
    g.lineWidth = ow;
    g.fillStyle = "#9a5f2c";
    g.beginPath();
    g.roundRect(-len / 2, -len * 0.22, len, len * 0.48, 4);
    g.fill();
    g.stroke();
    g.fillStyle = "#b87536";
    g.beginPath();
    g.ellipse(0, -len * 0.22, len / 2, len * 0.2, 0, Math.PI, 0);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#ffd24a";
    g.beginPath();
    g.roundRect(-len * 0.08, -len * 0.3, len * 0.16, len * 0.2, 2);
    g.fill();
    g.stroke();
    if ((f.glint ?? 0) > 0.6) sparkle(g, len * 0.32, -len * 0.42, len * 0.1);
    g.restore();
    return;
  }
  const L = f.ghost ? LOOKS.ghost : (f.look ?? LOOKS[f.kind] ?? LOOKS.siakap);
  const ink = f.ghost ? "rgba(90,170,210,.8)" : shade(L.top, -0.55);
  const hh = len * L.tall;
  const nose = len * 0.5, tail = -len * 0.38;
  const paint = (fill: string | CanvasGradient, p?: Path2D) => {
    g.fillStyle = f.flash ? "#ffffff" : fill;
    g.strokeStyle = ink;
    g.lineWidth = ow;
    if (p) (g.fill(p), g.stroke(p));
    else (g.fill(), g.stroke());
  };
  if (f.ghost || f.kind === "golden") {
    g.shadowColor = f.ghost ? "rgba(140,220,255,.9)" : "rgba(255,210,90,.8)";
    g.shadowBlur = len * 0.3;
  }
  // Tail, swinging.
  g.save();
  g.translate(tail + len * 0.04, 0);
  g.rotate(f.wag * 0.4);
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-len * 0.06, -hh * 0.15, -len * 0.14, -hh * 0.75, -len * 0.22, -hh * 0.6);
  g.quadraticCurveTo(-len * 0.14, 0, -len * 0.22, hh * 0.6);
  g.bezierCurveTo(-len * 0.14, hh * 0.75, -len * 0.06, hh * 0.15, 0, 0);
  paint(L.fin);
  g.restore();
  // Dorsal and belly fins, behind the body.
  g.beginPath();
  g.moveTo(len * 0.16, -hh * 0.36);
  if (L.spiny) {
    g.lineTo(len * 0.1, -hh * 0.85);
    g.quadraticCurveTo(len * 0.04, -hh * 0.7, 0, -hh * 0.9);
    g.quadraticCurveTo(-len * 0.06, -hh * 0.72, -len * 0.1, -hh * 0.86);
    g.quadraticCurveTo(-len * 0.18, -hh * 0.6, -len * 0.26, -hh * 0.3);
  } else g.quadraticCurveTo(-len * 0.02, -hh * 0.95, -len * 0.26, -hh * 0.3);
  paint(L.fin);
  g.beginPath();
  g.moveTo(-len * 0.02, hh * 0.4);
  g.quadraticCurveTo(-len * 0.1, hh * 0.78, -len * 0.2, hh * 0.32);
  paint(L.fin);
  // Body: one round shape.
  const body = new Path2D();
  body.moveTo(nose, hh * 0.05);
  body.bezierCurveTo(nose + len * 0.02, -hh * 0.62, -len * 0.2, -hh * 0.66, tail, -hh * 0.08);
  body.quadraticCurveTo(tail - len * 0.03, 0, tail, hh * 0.08);
  body.bezierCurveTo(-len * 0.2, hh * 0.64, nose, hh * 0.6, nose, hh * 0.05);
  const grd = g.createLinearGradient(0, -hh / 2, 0, hh / 2);
  grd.addColorStop(0, L.top);
  grd.addColorStop(0.5, L.mid);
  grd.addColorStop(1, L.belly);
  g.fillStyle = f.flash ? "#ffffff" : grd;
  g.fill(body);
  g.shadowBlur = 0;
  g.save();
  g.clip(body);
  if (L.stripes === "bars") {
    g.fillStyle = "rgba(20,50,25,.25)";
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.ellipse(len * (0.18 - i * 0.13), 0, len * 0.03, hh * 0.6, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else if (L.stripes === "waves") {
    g.strokeStyle = "rgba(10,30,70,.6)";
    g.lineWidth = Math.max(1, len * 0.028);
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      for (let k = 0; k <= 8; k++) g.lineTo(len * (0.28 - k * 0.075), -hh * (0.22 + i * 0.1) + Math.sin(k * 1.6 + i) * hh * 0.05);
      g.stroke();
    }
  } else if (L.stripes === "spots") {
    g.fillStyle = "rgba(255,255,255,.35)";
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.arc(len * (0.2 - (i % 3) * 0.16), hh * (i < 3 ? -0.18 : 0.1), hh * 0.08, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (f.kind === "giant") {
    g.strokeStyle = "rgba(230,236,242,.45)";
    g.lineWidth = Math.max(1, len * 0.012);
    g.beginPath();
    g.moveTo(len * 0.05, -hh * 0.25);
    g.lineTo(-len * 0.06, hh * 0.05);
    g.moveTo(-len * 0.12, -hh * 0.3);
    g.lineTo(-len * 0.2, -hh * 0.05);
    g.stroke();
  }
  // Shine along the back.
  g.fillStyle = "rgba(255,255,255,.35)";
  g.beginPath();
  g.ellipse(len * 0.06, -hh * 0.3, len * 0.22, hh * 0.07, -0.08, 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.strokeStyle = ink;
  g.lineWidth = ow;
  g.stroke(body);
  if (L.spikes) {
    g.strokeStyle = ink;
    g.lineWidth = ow * 0.8;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rx = len * 0.42, ry = hh * 0.5;
      g.moveTo(Math.cos(a) * rx, Math.sin(a) * ry);
      g.lineTo(Math.cos(a) * rx * 1.18, Math.sin(a) * ry * 1.25);
    }
    g.stroke();
  }
  // Gill, side fin.
  g.beginPath();
  g.arc(nose - len * 0.22, hh * 0.02, hh * 0.3, -1, 1);
  g.lineWidth = ow * 0.7;
  g.stroke();
  g.beginPath();
  g.ellipse(nose - len * 0.32, hh * 0.18, len * 0.08, hh * 0.11, 0.6 + f.wag * 0.25, 0, Math.PI * 2);
  paint(L.fin);
  // The big eye.
  const er = Math.max(2.2, hh * 0.21);
  const ex = nose - len * 0.15, ey = -hh * 0.1;
  g.fillStyle = "#ffffff";
  g.strokeStyle = ink;
  g.lineWidth = ow * 0.8;
  g.beginPath();
  g.arc(ex, ey, er, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = L.eye;
  g.beginPath();
  g.arc(ex + er * 0.18, ey, er * 0.66, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#141414";
  g.beginPath();
  g.arc(ex + er * 0.24, ey, er * 0.4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(ex + er * 0.05, ey - er * 0.28, er * 0.22, 0, Math.PI * 2);
  g.fill();
  if (f.angry || f.kind === "giant") {
    g.strokeStyle = ink;
    g.lineWidth = ow * 1.3;
    g.beginPath();
    g.moveTo(ex - er * 1.1, ey - er * 1.35);
    g.lineTo(ex + er * 1.1, ey - er * 0.8);
    g.stroke();
  } else if (!f.ghost) {
    // Cheek.
    g.fillStyle = "rgba(255,120,130,.3)";
    g.beginPath();
    g.ellipse(ex - er * 0.2, ey + er * 1.4, er * 0.55, er * 0.3, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Mouth.
  g.strokeStyle = ink;
  g.lineWidth = ow * 0.7;
  g.beginPath();
  if (f.angry || f.kind === "giant") (g.moveTo(nose - len * 0.06, hh * 0.18), g.lineTo(nose - 1, hh * 0.1));
  else g.arc(nose - len * 0.05, hh * 0.08, hh * 0.08, 0.2, 1.6);
  g.stroke();
  if (L.whiskers) {
    g.strokeStyle = ink;
    g.lineWidth = Math.max(1, ow * 0.6);
    g.beginPath();
    for (const s of [0, 1]) {
      g.moveTo(nose - 2, hh * 0.12);
      g.quadraticCurveTo(nose + len * 0.12, hh * (0.2 + s * 0.2), nose + len * 0.2, hh * (0.1 + s * 0.45));
    }
    g.stroke();
  }
  if (f.crown) {
    const cx = nose - len * 0.22, cy = -hh * 0.55, c = hh * 0.34;
    g.fillStyle = "#ffd24a";
    g.strokeStyle = "#8a5a00";
    g.lineWidth = ow * 0.8;
    g.beginPath();
    g.moveTo(cx - c, cy);
    g.lineTo(cx - c, cy - c);
    g.lineTo(cx - c * 0.4, cy - c * 0.45);
    g.lineTo(cx, cy - c * 1.2);
    g.lineTo(cx + c * 0.4, cy - c * 0.45);
    g.lineTo(cx + c, cy - c);
    g.lineTo(cx + c, cy);
    g.closePath();
    g.fill();
    g.stroke();
  }
  if ((f.glint ?? 0) > 0.85 && f.kind === "golden") sparkle(g, nose - len * 0.4, -hh * 0.45, len * 0.08);
  g.restore();
}

function sparkle(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.fillStyle = "#fffbe0";
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.quadraticCurveTo(x, y, x, y + r);
  g.quadraticCurveTo(x, y, x - r, y);
  g.quadraticCurveTo(x, y, x, y - r);
  g.fill();
}
