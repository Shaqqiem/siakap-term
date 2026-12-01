// Generated from the approved update-animation previews, then adjusted by hand
// where noted. Plain JavaScript (drawing code), typed by the .d.ts next to it.
/* eslint-disable */
export const CTL = { loading: null, prog: null, version: "" };
const VER = () => CTL.version || "0.10.0";
function makeSampanFirst() {
  let g;
  const cap = { innerHTML: "" };
  const W = 180, H = 120;
  const ACCENT = "#5aa9e6";

  // The same pixel siakap as the app (22 x 10, facing right).
  const FISH = [
    "........F.F.F.F.......",
    ".......FFFFFFFFF......",
    "T.....BBBBBBBBBBBB....",
    "TT..BBBBBBBBBBBBBBBB..",
    "TTTBBSSSSSSSSSSSSEPB..",
    "TTTSSSSSSSSSSSSSSSSSS.",
    "TTTLLLLLLLLLLLLLLLLS..",
    "TT..LLLLLLLLLLLLLLL...",
    "T.....LLFFLLLLFFL.....",
    ".........F....F.......",
  ];
  const COL = { B: "#4f6274", S: "#b9c6d2", L: "#e6ecf1", F: "#6d7f91", T: "#7d8d9c", E: "#ffb02e", P: "#1b1b1b" };

  // The fisherman, two poses (12 wide). H hat, K skin, J jacket (accent), D trousers, O boots, R rod hand.
  const MAN_ROD = [
    "...HHHHH....",
    "..HHHHHHH...",
    "....KKK.....",
    "....KKK.....",
    "...JJJJJRR..",
    "..JJJJJJ....",
    "..JJJJJJ....",
    "..JJJJJJ....",
    "...DDDD.....",
    "...DD.DD....",
    "...DD.DD....",
    "..OOO.OOO...",
  ];
  const MAN_SHOW = [
    ".R........R.",
    ".R...HH...R.",
    ".RRHHHHHHRR.",
    "..R.KKK..R..",
    "..R.KKK..R..",
    "...JJJJJJ...",
    "...JJJJJJ...",
    "...JJJJJJ...",
    "...JJJJJJ...",
    "....DDDD....",
    "....DD.DD...",
    "...OOO.OOO..",
  ];
  const MANCOL = { H: "#3b3b3b", K: "#e0b48a", J: ACCENT, D: "#2f3d55", O: "#1f1f1f", R: "#e0b48a" };

  function sprite(rows, col, x, y, opts = {}) {
    const { flip = false, wag = 0, mouthOpen = false } = opts;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      for (let i = 0; i < row.length; i++) {
        const k = row[i];
        if (k === ".") continue;
        // Open mouth: the front of the face (rows 5-6, last columns) shows water.
        if (mouthOpen && rows === FISH && (r === 5 || r === 6) && i >= 18) continue;
        const sx = flip ? row.length - 1 - i : i;
        const dy = k === "T" ? wag : 0;
        g.fillStyle = col[k];
        g.fillRect(Math.round(x + sx), Math.round(y + r + dy), 1, 1);
      }
    }
  }
  // The fish rotated 90° (head up), for when it's lifted out of the water.
  function fishUp(x, y, wag) {
    for (let r = 0; r < FISH.length; r++)
      for (let i = 0; i < FISH[r].length; i++) {
        const k = FISH[r][i];
        if (k === ".") continue;
        g.fillStyle = COL[k];
        g.fillRect(Math.round(x + r + (k === "T" ? wag : 0)), Math.round(y + (FISH[r].length - 1 - i)), 1, 1);
      }
  }

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  // Timeline (seconds).
  const T_INSTALL = 7, T_REEL = 3.2, T_SHOW = 2.6, T_BOOM = 1.4;
  let t0 = performance.now(), speed = 1, skip = 0;
  const bubbles = Array.from({ length: 14 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 6 + Math.random() * 10 }));
  const crumbs = [];
  let lastNow = performance.now();

  function water(top) {
    const grad = g.createLinearGradient(0, top, 0, H);
    grad.addColorStop(0, "#1f6a86");
    grad.addColorStop(1, "#07202d");
    g.fillStyle = grad;
    g.fillRect(0, top, W, H - top);
  }
  function sky() {
    const grad = g.createLinearGradient(0, 0, 0, 60);
    grad.addColorStop(0, "#132239");
    grad.addColorStop(1, "#33557a");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, 60);
    g.fillStyle = "#f3efd6";
    g.fillRect(150, 10, 5, 5);
  }
  function drawBubbles(dt, top) {
    g.fillStyle = "rgba(255,255,255,.35)";
    for (const b of bubbles) {
      b.y -= b.v * dt;
      if (b.y < top) ((b.y = H), (b.x = Math.random() * W));
      g.fillRect(Math.round(b.x), Math.round(b.y), 1, 1);
    }
  }

  // 1. Installing: a siakap swims above; another eats the fishing line (the progress bar).
  function install(time, dt) {
    const p = clamp(time / T_INSTALL);
    // Simulated progress with a few pauses, like a real install.
    const shown = CTL.prog ?? clamp(ease(p) * 1.0);
    water(0);
    drawBubbles(dt, 0);
    // Seaweed.
    g.fillStyle = "#2f6b3a";
    for (let i = 0; i < 9; i++) for (let k = 0; k < 6; k++) g.fillRect(8 + i * 21 + Math.round(Math.sin(time * 2 + k + i) * 1), 118 - k * 3, 1, 3);
    // Swimming siakap: across and back, bobbing.
    const lap = (time * 0.18) % 2;
    const dir = lap < 1 ? 1 : -1;
    const sx = dir === 1 ? -24 + (lap % 1) * (W + 26) : W + 2 - (lap % 1) * (W + 26);
    sprite(FISH, COL, sx, 22 + Math.sin(time * 2.2) * 3, { flip: dir === -1, wag: Math.round(Math.sin(time * 9)) });
    // The line: from left to right at y=78; the part already eaten is gone.
    const x0 = 18, x1 = 162, y = 80;
    const head = x0 + (x1 - x0) * shown;
    g.fillStyle = "rgba(255,255,255,.12)";
    g.fillRect(x0, y, x1 - x0, 1);
    g.fillStyle = "#e9eef3";
    for (let x = Math.ceil(head); x <= x1; x += 2) g.fillRect(x, y, 1, 1);
    // Hook at the far end, float at the start.
    g.fillStyle = "#c8c8c8";
    g.fillRect(x1 + 1, y, 1, 3);
    g.fillRect(x1, y + 3, 2, 1);
    // The eater: its mouth on the line, chomping.
    const chomp = Math.floor(time * 8) % 2 === 0;
    sprite(FISH, COL, head - 21, y - 5, { wag: Math.round(Math.sin(time * 12)), mouthOpen: chomp });
    if (chomp && Math.random() < 0.5) crumbs.push({ x: head - 1, y: y + 1, vy: 4 + Math.random() * 6, life: 0.8 });
    for (const cr of crumbs) ((cr.y += cr.vy * dt), (cr.life -= dt));
    for (let i = crumbs.length - 1; i >= 0; i--) if (crumbs[i].life <= 0) crumbs.splice(i, 1);
    g.fillStyle = "rgba(233,238,243,.7)";
    for (const cr of crumbs) g.fillRect(Math.round(cr.x), Math.round(cr.y), 1, 1);
    // Percentage under the line.
    cap.innerHTML = `Installing your new Siakap… ${Math.round(shown * 100)}%<small>Siakap will open again by itself when it's done.</small>`;
  }

  // 2. Reeling in: the fisherman on his jetty pulls the siakap up out of the water.
  function reel(time) {
    const p = clamp(time / T_REEL);
    sky();
    water(60);
    // Ripples.
    g.fillStyle = "rgba(255,255,255,.25)";
    for (let x = 0; x < W; x += 9) g.fillRect(x + Math.round(time * 6) % 9, 61, 3, 1);
    // Jetty.
    g.fillStyle = "#5a4330";
    g.fillRect(0, 56, 44, 3);
    for (let x = 4; x < 44; x += 12) g.fillRect(x, 59, 2, 12);
    // Fisherman (feet on the jetty).
    const mx = 14, my = 44;
    sprite(MAN_ROD, MANCOL, mx, my);
    // Rod: from his hand, bending more while he pulls.
    const hand = { x: mx + 8, y: my + 4 };
    const bend = 6 + Math.sin(time * 18) * (p < 0.75 ? 2 : 0.5);
    const tip = { x: hand.x + 26, y: hand.y - 18 + bend * 0.6 };
    g.strokeStyle = "#c9a46a";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(hand.x, hand.y);
    g.quadraticCurveTo(hand.x + 16, hand.y - 14, tip.x, tip.y);
    g.stroke();
    // The fish: struggles under water, then is pulled up and out towards him.
    const struggle = clamp(p / 0.6);
    const lift = clamp((p - 0.6) / 0.4);
    let fx, fy;
    if (lift <= 0) {
      fx = 140 - ease(struggle) * 60 + Math.sin(time * 14) * 3;
      fy = 90 - ease(struggle) * 22 + Math.sin(time * 11) * 2;
      sprite(FISH, COL, fx - 22, fy - 5, { flip: true, wag: Math.round(Math.sin(time * 22)) });
    } else {
      // Out of the water, swinging up to just under the rod tip.
      const e = ease(lift);
      fx = 80 + (tip.x + 2 - 80) * e;
      fy = 68 + (tip.y + 6 - 68) * e - Math.sin(e * Math.PI) * 6;
      fishUp(fx - 5, fy, Math.round(Math.sin(time * 26)));
    }
    // Line from the rod tip to its mouth.
    g.strokeStyle = "rgba(230,230,230,.85)";
    g.beginPath();
    g.moveTo(tip.x, tip.y);
    g.lineTo(lift > 0 ? fx : fx - 22, lift > 0 ? fy : fy);
    g.stroke();
    // Splashes when it breaks the surface.
    if (p > 0.55 && p < 0.85) {
      g.fillStyle = "rgba(255,255,255,.8)";
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI;
        const r = (p - 0.55) * 60;
        g.fillRect(Math.round(80 + Math.cos(a) * r), Math.round(60 - Math.sin(a) * r * 0.6), 1, 1);
      }
    }
    cap.innerHTML = p < 0.6 ? "Done! Reeling it in…<small>Installed. Siakap is on the line.</small>" : "Up it comes…<small>&nbsp;</small>";
  }

  // 3. Showing off the catch: arms up, siakap held high, sparkles.
  function show(time) {
    const p = clamp(time / T_SHOW);
    sky();
    water(60);
    g.fillStyle = "#5a4330";
    g.fillRect(0, 56, 70, 3);
    for (let x = 4; x < 70; x += 12) g.fillRect(x, 59, 2, 12);
    // A little jump of joy.
    const hop = Math.max(0, Math.sin(p * Math.PI * 3)) * 2;
    const mx = 30, my = 44 - hop;
    sprite(MAN_SHOW, MANCOL, mx, my);
    // The siakap held above his head, wiggling.
    sprite(FISH, COL, mx - 5, my - 11, { wag: Math.round(Math.sin(time * 10)) });
    // Sparkles.
    g.fillStyle = "#fff6b0";
    for (let i = 0; i < 7; i++) {
      const a = time * 2 + i * 0.9;
      const r = 18 + (i % 3) * 5;
      if (Math.sin(time * 6 + i) > 0.2) g.fillRect(Math.round(mx + 6 + Math.cos(a) * r), Math.round(my - 6 + Math.sin(a) * r * 0.6), 1, 1);
    }
    // Speech bubble, in a 3x5 pixel font so it stays crisp.
    if (p > 0.25) {
      const msg = ("Siakap " + VER() + "!");
      const w = pixWidth(msg) + 6, bx = 54, by = 16;
      g.fillStyle = "#f4f7fa";
      g.fillRect(bx, by, w, 11);
      g.fillRect(bx + 1, by - 1, w - 2, 13);
      g.fillRect(bx - 3, by + 9, 4, 2);
      g.fillRect(bx - 5, by + 11, 2, 1);
      pixText(msg, bx + 3, by + 3, "#0b1622");
    }
    cap.innerHTML = ("What a catch!<small>Siakap " + VER() + " is installed.</small>");
  }

  // Tiny 3x5 pixel font for the few characters we need.
  const GLYPHS = {
    S: ["111","100","111","001","111"], i: ["010","000","010","010","010"],
    a: ["000","110","001","111","111"], k: ["100","101","110","101","101"],
    p: ["000","111","101","111","100"], "0": ["111","101","101","101","111"],
    "1": ["010","110","010","010","111"], ".": ["000","000","000","000","010"],
    "!": ["010","010","010","000","010"], " ": ["000","000","000","000","000"],
  };
  const glyphW = (c) => (c === "." || c === "!" || c === "i" ? 1 : 3);
  function pixWidth(t) { return [...t].reduce((n, c) => n + glyphW(c) + 1, -1); }
  function pixText(t, x, y, col) {
    g.fillStyle = col;
    for (const c of t) {
      const gl = GLYPHS[c] || GLYPHS[" "], w = glyphW(c), off = w === 1 ? 1 : 0;
      for (let r = 0; r < 5; r++) for (let k = 0; k < w; k++) if (gl[r][k + off] === "1") g.fillRect(x + k, y + r, 1, 1);
      x += w + 1;
    }
  }

  // 4. Boom: a burst that fills the window, then the new Siakap opens.
  function boom(time) {
    const p = clamp(time / T_BOOM);
    show(T_SHOW);
    const r = ease(p) * 140;
    const grad = g.createRadialGradient(36, 30, 0, 36, 30, Math.max(1, r));
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.6, "rgba(160,210,250,.95)");
    grad.addColorStop(1, "rgba(90,169,230,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    // Rays.
    g.strokeStyle = `rgba(255,255,255,${1 - p})`;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(36 + Math.cos(a) * r * 0.3, 30 + Math.sin(a) * r * 0.3);
      g.lineTo(36 + Math.cos(a) * r, 30 + Math.sin(a) * r);
      g.stroke();
    }
    cap.innerHTML = p < 0.7 ? "Boom!<small>Opening Siakap…</small>" : "Opening Siakap…<small>(In the app, the new window appears here.)</small>";
  }

  return { draw(ctx, t, dt, now) {
    g = ctx;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    if (CTL.loading ?? t < T_INSTALL) install(t, dt);
    else if (t < T_INSTALL + T_REEL) reel(t - T_INSTALL);
    else if (t < T_INSTALL + T_REEL + T_SHOW) show(t - T_INSTALL - T_REEL);
    else boom(Math.min(T_BOOM, t - T_INSTALL - T_REEL - T_SHOW));
    return cap.innerHTML.replace(/<small>/, " · ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, "").replace(/ · $/, "").trim();
  } };
}
function makeSampan() {
  let g;
  const cap = { innerHTML: "" };
  const W = 180, H = 120;
  const ACCENT = "#5aa9e6";

  // The same pixel siakap as the app (22 x 10, facing right).
  const FISH = [
    "........F.F.F.F.......",
    ".......FFFFFFFFF......",
    "T.....BBBBBBBBBBBB....",
    "TT..BBBBBBBBBBBBBBBB..",
    "TTTBBSSSSSSSSSSSSEPB..",
    "TTTSSSSSSSSSSSSSSSSSS.",
    "TTTLLLLLLLLLLLLLLLLS..",
    "TT..LLLLLLLLLLLLLLL...",
    "T.....LLFFLLLLFFL.....",
    ".........F....F.......",
  ];
  const COL = { B: "#4f6274", S: "#b9c6d2", L: "#e6ecf1", F: "#6d7f91", T: "#7d8d9c", E: "#ffb02e", P: "#1b1b1b" };

  // The fisherman (14 x 20, facing right). Y/y straw hat, X hair/eye, K/k skin,
  // M mouth (a grin when he's happy), J/j shirt, D/d trousers, O boots.
  const MAN = [
    ".....yYYy.....",
    "....yYYYYy....",
    ".yyYYYYYYYYyy.",
    ".....XXKKK....",
    ".....XKKXK....",
    ".....KKKKKk...",
    "......KMMK....",
    "......kKK.....",
    ".....JJJJJ....",
    "....JJJJJJJ...",
    "....jJJJJJJ...",
    "....jJJJJJJ...",
    "....jJJJJJj...",
    "....jjJJJJj...",
    ".....dDDDd....",
    ".....DDDDD....",
    ".....DD.DD....",
    ".....DD.DD....",
    ".....DD.DD....",
    ".....OOO.OOO..",
  ];
  const MANCOL = { Y: "#e2c27a", y: "#a9863f", X: "#1a1a1a", K: "#dca170", k: "#b47a4c", M: "#b47a4c", J: ACCENT, j: "#3a78ad", D: "#34425e", d: "#222c40", O: "#4a3424" };

  function sprite(rows, col, x, y, opts = {}) {
    const { flip = false, wag = 0, mouthOpen = false, s = 1, shift = null } = opts;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const dx = shift ? shift(r) : 0;
      for (let i = 0; i < row.length; i++) {
        const k = row[i];
        if (k === ".") continue;
        // Open mouth: the front of the face (rows 5-6, last columns) shows water.
        if (mouthOpen && rows === FISH && (r === 5 || r === 6) && i >= 18) continue;
        const sx = flip ? row.length - 1 - i : i;
        const dy = k === "T" ? wag : 0;
        g.fillStyle = col[k];
        g.fillRect(Math.round(x + (sx + dx) * s), Math.round(y + (r + dy) * s), s, s);
      }
    }
  }

  /** Draws him; lean < 0 leans back. Returns his shoulder. */
  function man(x, y, lean, grin) {
    const col = grin ? { ...MANCOL, M: "#ffffff" } : MANCOL;
    sprite(MAN, col, x, y, { shift: (r) => (r <= 7 ? lean : r <= 13 ? Math.round(lean / 2) : 0) });
    return { x: x + 7 + Math.round(lean / 2), y: y + 9 };
  }
  function arm(a, b) {
    const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      g.fillStyle = t < 0.5 ? "#4f97d1" : MANCOL.K;
      g.fillRect(Math.round(a.x + (b.x - a.x) * t), Math.round(a.y + (b.y - a.y) * t), 2, 2);
    }
  }
  function hand(p) { g.fillStyle = MANCOL.K; g.fillRect(Math.round(p.x), Math.round(p.y), 2, 2); g.fillStyle = MANCOL.k; g.fillRect(Math.round(p.x), Math.round(p.y) + 1, 2, 1); }
  /** A rod from the hand, pointing `ang`, its tip curling by `bend`. Returns the tip. */
  function rod(h, ang, bend, len = 46) {
    let x = h.x, y = h.y;
    for (let i = 0; i <= len; i++) {
      const t = i / len, a = ang + bend * 1.6 * t * t;
      g.fillStyle = i < 7 ? "#3b2a1a" : i > len - 4 ? "#d94c3a" : "#9b7444";
      g.fillRect(Math.round(x), Math.round(y), i < 7 ? 2 : 1, i < 7 ? 2 : 1);
      x += Math.cos(a); y += Math.sin(a);
    }
    return { x, y };
  }
  function pline(a, b, col) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    g.fillStyle = col;
    for (let i = 0; i <= n; i++) g.fillRect(Math.round(a.x + ((b.x - a.x) * i) / n), Math.round(a.y + ((b.y - a.y) * i) / n), 1, 1);
  }

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOutBack = (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // Timeline (seconds).
  const T_INSTALL = 7, T_REEL = 4.4, T_SHOW = 3.6, T_BOOM = 2.8;
  let t0 = performance.now(), speed = 1, skip = 0, clock = 0;
  let shakeX = 0, shakeY = 0;
  const bubbles = Array.from({ length: 14 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 6 + Math.random() * 10 }));
  const crumbs = [], drops = [], rings = [], confetti = [];
  const flags = { yank: false, boom: false, cycle: -1 };
  let lastNow = performance.now();

  function water(top) {
    const grad = g.createLinearGradient(0, top, 0, H);
    grad.addColorStop(0, "#1f6a86");
    grad.addColorStop(1, "#07202d");
    g.fillStyle = grad;
    g.fillRect(0, top, W, H - top);
  }
  function sky() {
    const grad = g.createLinearGradient(0, 0, 0, 60);
    grad.addColorStop(0, "#132239");
    grad.addColorStop(1, "#33557a");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, 60);
    g.fillStyle = "#f3efd6";
    g.fillRect(150, 10, 5, 5);
  }
  function drawBubbles(dt, top) {
    g.fillStyle = "rgba(255,255,255,.35)";
    for (const b of bubbles) {
      b.y -= b.v * dt;
      if (b.y < top) ((b.y = H), (b.x = Math.random() * W));
      g.fillRect(Math.round(b.x), Math.round(b.y), 1, 1);
    }
  }

  // 1. Installing: a siakap swims above; another eats the fishing line (the progress bar).
  function install(time, dt) {
    const p = clamp(time / T_INSTALL);
    // Simulated progress with a few pauses, like a real install.
    const shown = CTL.prog ?? clamp(ease(p) * 1.0);
    water(0);
    drawBubbles(dt, 0);
    // Seaweed.
    g.fillStyle = "#2f6b3a";
    for (let i = 0; i < 9; i++) for (let k = 0; k < 6; k++) g.fillRect(8 + i * 21 + Math.round(Math.sin(time * 2 + k + i) * 1), 118 - k * 3, 1, 3);
    // Swimming siakap: across and back, bobbing.
    const lap = (time * 0.18) % 2;
    const dir = lap < 1 ? 1 : -1;
    const sx = dir === 1 ? -24 + (lap % 1) * (W + 26) : W + 2 - (lap % 1) * (W + 26);
    sprite(FISH, COL, sx, 22 + Math.sin(time * 2.2) * 3, { flip: dir === -1, wag: Math.round(Math.sin(time * 9)) });
    // The line: from left to right at y=78; the part already eaten is gone.
    const x0 = 18, x1 = 162, y = 80;
    const head = x0 + (x1 - x0) * shown;
    g.fillStyle = "rgba(255,255,255,.12)";
    g.fillRect(x0, y, x1 - x0, 1);
    g.fillStyle = "#e9eef3";
    for (let x = Math.ceil(head); x <= x1; x += 2) g.fillRect(x, y, 1, 1);
    // Hook at the far end, float at the start.
    g.fillStyle = "#c8c8c8";
    g.fillRect(x1 + 1, y, 1, 3);
    g.fillRect(x1, y + 3, 2, 1);
    // The eater: its mouth on the line, chomping.
    const chomp = Math.floor(time * 8) % 2 === 0;
    sprite(FISH, COL, head - 21, y - 5, { wag: Math.round(Math.sin(time * 12)), mouthOpen: chomp });
    if (chomp && Math.random() < 0.5) crumbs.push({ x: head - 1, y: y + 1, vy: 4 + Math.random() * 6, life: 0.8 });
    for (const cr of crumbs) ((cr.y += cr.vy * dt), (cr.life -= dt));
    for (let i = crumbs.length - 1; i >= 0; i--) if (crumbs[i].life <= 0) crumbs.splice(i, 1);
    g.fillStyle = "rgba(233,238,243,.7)";
    for (const cr of crumbs) g.fillRect(Math.round(cr.x), Math.round(cr.y), 1, 1);
    // Percentage under the line.
    cap.innerHTML = `Installing your new Siakap… ${Math.round(shown * 100)}%<small>Siakap will open again by itself when it's done.</small>`;
  }

  // Tiny 3x5 pixel font for the few characters we need.
  const GLYPHS = {
    S: ["111","100","111","001","111"], I: ["111","010","010","010","111"],
    A: ["010","101","111","101","101"], K: ["101","110","100","110","101"],
    P: ["110","101","110","100","100"], "0": ["111","101","101","101","111"],
    "1": ["010","110","010","010","111"], ".": ["000","000","000","000","010"],
    "!": ["010","010","010","000","010"], " ": ["000","000","000","000","000"],
    ">": ["100","010","001","010","100"], _: ["000","000","000","000","111"],
  };
  const glyphW = (c) => (c === "." || c === "!" ? 1 : 3);
  function pixWidth(t, s = 1) { return [...t].reduce((n, c) => n + glyphW(c) + 1, -1) * s; }
  function pixText(t, x, y, col, s = 1) {
    g.fillStyle = col;
    for (const c of t) {
      const gl = GLYPHS[c] || GLYPHS[" "], w = glyphW(c), off = w === 1 ? 1 : 0;
      for (let r = 0; r < 5; r++) for (let k = 0; k < w; k++) if (gl[r][k + off] === "1") g.fillRect(x + k * s, y + r * s, s, s);
      x += (w + 1) * s;
    }
  }

  // ---- The fishing scene: sunset, islands, sea, a sampan. ----
  const HZ = 58, BX = 6, WL = 88, SUN = 134;
  const STARS = Array.from({ length: 16 }, (_, i) => ({ x: (i * 53 + 7) % 180, y: 2 + ((i * 29) % 26), tw: i * 1.3 }));
  function island(x0, x1, h, y) {
    for (let x = x0; x < x1; x++) {
      const t = (x - x0) / (x1 - x0);
      const hh = Math.round(h * Math.sin(Math.PI * t) * (0.85 + 0.15 * Math.sin(x * 0.7)));
      g.fillRect(x, y - hh, 1, hh);
    }
  }
  function scene(time) {
    const sk = g.createLinearGradient(0, 0, 0, HZ);
    sk.addColorStop(0, "#141a3c");
    sk.addColorStop(0.55, "#5d3a73");
    sk.addColorStop(1, "#f08a4b");
    g.fillStyle = sk;
    g.fillRect(0, 0, W, HZ);
    g.fillStyle = "rgba(255,255,255,.75)";
    for (const s of STARS) if (Math.sin(time * 2 + s.tw) > -0.4) g.fillRect(s.x, s.y, 1, 1);
    // Setting sun with retro bands.
    const R = 14;
    for (let y = -R; y < 0; y++) {
      if (y > -8 && (y + 30) % 3 === 0) continue;
      const w = Math.round(Math.sqrt(R * R - y * y));
      g.fillStyle = y < -8 ? "#ffe08f" : "#ffad5a";
      g.fillRect(SUN - w, HZ + y, w * 2, 1);
    }
    // Islands and a palm.
    g.fillStyle = "#2d2041";
    island(-4, 64, 11, HZ);
    island(150, 196, 5, HZ);
    g.fillStyle = "#3a2950";
    island(70, 104, 4, HZ);
    g.fillStyle = "#2d2041";
    for (let i = 0; i < 12; i++) g.fillRect(30 + Math.round(Math.sin(i / 4) * 2), HZ - 9 - i, 1, 1);
    for (const [dx, dy] of [[-4, 0], [-3, -1], [-2, -1], [-1, -1], [1, -1], [2, -1], [3, -1], [4, 0], [-3, 1], [3, 1], [0, -2], [-5, 1], [5, 1]]) g.fillRect(32 + dx, HZ - 21 + dy, 1, 1);
    // The sea.
    const wg = g.createLinearGradient(0, HZ, 0, H);
    wg.addColorStop(0, "#3d4f88");
    wg.addColorStop(1, "#0a1530");
    g.fillStyle = wg;
    g.fillRect(0, HZ, W, H - HZ);
    // The sun's reflection.
    for (let i = 0; i < 10; i++) {
      const w = 26 - i * 2 + Math.round(Math.sin(time * 3 + i) * 2);
      g.fillStyle = i < 3 ? "#ffc26e" : `rgba(255,170,90,${0.65 - i * 0.05})`;
      g.fillRect(Math.round(SUN - w / 2 + Math.sin(time * 2 + i * 1.7) * 2), HZ + 1 + i * 3, w, 1);
    }
    // Wave glints, faster and longer nearer the front.
    g.fillStyle = "rgba(255,255,255,.16)";
    for (let i = 0; i < 26; i++) {
      const y = HZ + 3 + ((i * 7) % 60);
      const x = ((i * 37 + time * 6 * (1 + (y - HZ) / 25)) % (W + 12)) - 6;
      g.fillRect(Math.round(x), y, 2 + Math.round((y - HZ) / 15), 1);
    }
  }
  function boat(time) {
    const bob = Math.round(Math.sin(time * 2.2));
    const y = WL + bob;
    for (let r = 0; r < 7; r++) {
      const x0 = BX + 2 + Math.round(r * 1.3), x1 = BX + 60 - Math.round(r * 2.2);
      g.fillStyle = r === 0 ? "#b07c4a" : r === 1 ? "#c4452f" : r < 4 ? "#6b4428" : "#4e301b";
      g.fillRect(x0, y - 6 + r, x1 - x0, 1);
    }
    g.fillStyle = "#b07c4a";
    g.fillRect(BX + 58, y - 8, 2, 2); g.fillRect(BX + 60, y - 10, 2, 2); g.fillRect(BX + 62, y - 11, 1, 1);
    g.fillRect(BX, y - 8, 2, 2); g.fillRect(BX + 1, y - 7, 2, 1);
    g.fillStyle = "rgba(255,255,255,.35)";
    for (let x = BX + 2; x < BX + 60; x += 5) g.fillRect(x + Math.round(Math.sin(time * 3 + x)), y + 1, 2, 1);
    return bob;
  }

  // ---- Effects ----
  function splash(x, y, n, power) {
    for (let i = 0; i < n; i++) drops.push({ x: x + rnd(-6, 6), y, vx: rnd(-0.5, 0.5) * power, vy: -rnd(0.4, 1) * power * 1.6, life: rnd(0.6, 1.1) });
    rings.push({ x, y: y + 2, r: 2, life: 1 });
  }
  function effects(dt) {
    for (const d of drops) ((d.vy += 260 * dt), (d.x += d.vx * dt), (d.y += d.vy * dt), (d.life -= dt));
    for (let i = drops.length - 1; i >= 0; i--) if (drops[i].life <= 0) drops.splice(i, 1);
    for (const d of drops) ((g.fillStyle = d.life > 0.5 ? "#eaf6ff" : "#9fd0f0"), g.fillRect(Math.round(d.x), Math.round(d.y), 1, 1));
    for (const r of rings) ((r.r += 22 * dt), (r.life -= dt * 1.2));
    for (let i = rings.length - 1; i >= 0; i--) if (rings[i].life <= 0) rings.splice(i, 1);
    for (const r of rings) {
      g.fillStyle = `rgba(220,240,255,${r.life * 0.7})`;
      for (let a = 0; a < Math.PI * 2; a += 0.3) g.fillRect(Math.round(r.x + Math.cos(a) * r.r), Math.round(r.y + Math.sin(a) * r.r * 0.3), 1, 1);
    }
  }
  const SHADOW = Object.fromEntries(Object.keys(COL).map((k) => [k, "rgba(6,16,38,.6)"]));

  // ---- 2. Reeling in ----
  const YANK = 0.62;
  /** Where the hooked fish's mouth is while it fights (it comes closer bit by bit). */
  function fightPos(time) {
    const q = clamp(time / (T_REEL * YANK));
    return { x: 150 - q * 36 + Math.sin(time * 2.6) * 7, y: 104 - q * 4 + Math.sin(time * 3.3) * 2 };
  }
  function reel(time, dt) {
    const p = clamp(time / T_REEL);
    scene(time);
    const bob = boat(time);
    const mx = BX + 16, my = WL + bob - 26;
    let lean, bend, ang, fish, fishTop, flying = false;
    if (p < YANK) {
      const cyc = (time % 0.8) / 0.8;
      const pull = Math.sin(Math.min(1, cyc / 0.55) * Math.PI);
      lean = -Math.round(pull * 3);
      bend = 0.6 + pull * 0.4 + Math.sin(time * 30) * 0.03;
      ang = -1.05 - pull * 0.25;
      fish = fightPos(time);
      const ci = Math.floor(time / 0.8);
      if (ci !== flags.cycle && cyc > 0.25) ((flags.cycle = ci), splash(fish.x + 8, fish.y - 3, 8, 40));
      fishTop = pull;
    } else {
      const q = clamp((p - YANK) / (1 - YANK));
      if (!flags.yank) {
        flags.yank = true;
        const f0 = fightPos(T_REEL * YANK);
        splash(f0.x + 8, f0.y - 3, 46, 75);
        rings.push({ x: f0.x + 8, y: f0.y, r: 4, life: 1 });
      }
      flying = true;
      lean = q < 0.5 ? -4 : -Math.round(4 * (1 - ease((q - 0.5) / 0.5)));
      ang = lerp(-1.3, -1.75, ease(clamp(q * 2.5)));
      bend = 0.3 * (1 - q);
      const from = fightPos(T_REEL * YANK), to = { x: mx - 3, y: my + 12 };
      fish = { x: lerp(from.x, to.x, q), y: lerp(from.y, to.y, q) - 72 * 4 * q * (1 - q) };
      if (q < 0.8 && Math.random() < 0.7) drops.push({ x: fish.x + rnd(6, 20), y: fish.y + rnd(0, 6), vx: rnd(-10, 10), vy: rnd(-5, 10), life: 0.6 });
    }
    // Fisherman, arms, rod, hands.
    const s = man(mx, my, lean, false);
    const back = { x: s.x + 1, y: s.y + 4 };
    const front = { x: back.x + Math.cos(ang) * 8, y: back.y + Math.sin(ang) * 8 };
    arm(s, back);
    arm({ x: s.x + 1, y: s.y }, front);
    const tip = rod(back, ang, bend);
    hand(back);
    hand(front);
    // The fish: a shadow under the surface while it fights, its back fin breaking
    // the water when it pulls; then out it flies.
    const wag = Math.round(Math.sin(time * (flying ? 30 : 22)));
    if (!flying) {
      sprite(FISH, SHADOW, fish.x - 1, fish.y - 5, { flip: true, wag });
      if (fishTop > 0.4) sprite(FISH.slice(0, 3), COL, fish.x - 1, fish.y - 5, { flip: true });
      g.fillStyle = "rgba(255,255,255,.55)";
      for (let i = 0; i < 9; i++) g.fillRect(Math.round(fish.x + rnd(-2, 22)), Math.round(fish.y + rnd(-6, -3)), 1, 1);
      pline(tip, fish, "rgba(235,235,235,.8)");
    } else {
      pline(tip, fish, "rgba(235,235,235,.9)");
      sprite(FISH, COL, fish.x - 1, fish.y - 5, { flip: true, wag });
    }
    effects(dt);
    const q = (p - YANK) / (1 - YANK);
    cap.innerHTML = p < YANK ? "Done installing! Something's biting…<small>Reeling in your new Siakap</small>" : q < 0.45 ? "PULL!<small>&nbsp;</small>" : "Got it!<small>&nbsp;</small>";
  }

  // ---- 3. Showing off the catch: zoom in, a big grin, then a photo. ----
  const SNAP = 1.6;
  function show(time, dt) {
    const ft = Math.min(time, SNAP); // after the photo the picture stands still
    const wt = T_REEL + ft;
    const z = 1 + 2 * ease(clamp(time / 0.9));
    const bob0 = Math.round(Math.sin(wt * 2.2));
    const mx = BX + 16, my = WL + bob0 - 26;
    const fx = mx + 7, fy = my + 11;
    const ox = clamp(90 - fx * z, W - W * z, 0), oy = clamp(64 - fy * z, H - H * z, 0);
    g.setTransform(z, 0, 0, z, Math.round(ox) + shakeX, Math.round(oy) + shakeY);
    scene(wt);
    const bob = boat(wt);
    rod({ x: BX + 34, y: WL + bob - 7 }, -0.45, 0, 26);
    const hop = ft < 0.6 ? Math.round(Math.abs(Math.sin(ft * Math.PI * 2.5)) * 2) : 0;
    const s = man(mx, my - hop, 0, true);
    const fxp = mx - 4, fyp = my - hop + 7;
    const lh = { x: fxp + 4, y: fyp + 7 }, rh = { x: fxp + 15, y: fyp + 7 };
    arm({ x: s.x - 2, y: s.y }, lh);
    arm(s, rh);
    sprite(FISH, COL, fxp, fyp, { flip: true, wag: Math.round(Math.sin(wt * 9)) });
    hand(lh);
    hand(rh);
    // Sparkles round the catch.
    for (let i = 0; i < 6; i++) {
      const v = Math.sin(wt * 5 + i * 2.1);
      if (v < 0.3) continue;
      const a = i * 1.05 + 0.4, x = Math.round(fxp + 11 + Math.cos(a) * 17), y = Math.round(fyp + 4 + Math.sin(a) * 11);
      g.fillStyle = "#fff4b0";
      g.fillRect(x, y, 1, 1);
      if (v > 0.7) (g.fillRect(x - 1, y, 3, 1), g.fillRect(x, y - 1, 1, 3));
    }
    effects(time < SNAP ? dt : 0);
    g.setTransform(1, 0, 0, 1, shakeX, shakeY);
    if (time >= SNAP) {
      // The photo: a white frame with the version written on it.
      g.fillStyle = "#f3efe4";
      g.fillRect(0, 0, W, 6); g.fillRect(0, 0, 6, H); g.fillRect(W - 6, 0, 6, H); g.fillRect(0, H - 22, W, 22);
      g.fillStyle = "rgba(0,0,0,.18)";
      g.fillRect(6, 6, W - 12, 1); g.fillRect(6, 6, 1, H - 28);
      const msg = ("SIAKAP " + VER());
      pixText(msg, Math.round((W - pixWidth(msg, 2)) / 2), H - 16, "#1f2c3b", 2);
      // Camera flash.
      const fl = 1 - (time - SNAP) / 0.35;
      if (fl > 0) ((g.fillStyle = `rgba(255,255,255,${fl})`), g.fillRect(0, 0, W, H));
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (dt !== null) cap.innerHTML = time < SNAP ? "Look at this one!<small>Say cheese…</small>" : ("What a catch!<small>Siakap " + VER() + ", freshly installed.</small>");
  }

  // ---- 4. Boom: the photo shakes, blows up in confetti, and the new window pops open. ----
  const BLAST = 0.55;
  function newWindow(t) {
    if (t <= 0) return;
    const e = easeOutBack(t), cx = 90, cy = 58;
    g.setTransform(e, 0, 0, e, cx - cx * e + shakeX, cy - cy * e + shakeY);
    g.fillStyle = "#0f1823"; g.fillRect(14, 12, 152, 92);
    g.fillStyle = "#2a3b50"; g.fillRect(14, 12, 152, 1); g.fillRect(14, 103, 152, 1); g.fillRect(14, 12, 1, 92); g.fillRect(165, 12, 1, 92);
    g.fillStyle = "#16222f"; g.fillRect(15, 13, 150, 9);
    pixText("SIAKAP", 19, 15, "#9fb3c8");
    g.fillStyle = "#9fb3c8"; g.fillRect(146, 17, 3, 1); g.fillRect(152, 15, 3, 3);
    g.fillStyle = "#e06c6c"; g.fillRect(158, 15, 3, 3);
    sprite(FISH, COL, 57, 30, { s: 3, wag: Math.round(Math.sin(clock * 8)) });
    const msg = ("SIAKAP " + VER());
    pixText(msg, Math.round(90 - pixWidth(msg) / 2), 68, "#e6eef6");
    pixText(">", 22, 90, ACCENT);
    if (Math.floor(clock * 2.5) % 2 === 0) ((g.fillStyle = "#e6eef6"), g.fillRect(28, 90, 3, 5));
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  function boom(time, dt) {
    const sh = time < BLAST ? (time / BLAST) * 2.5 : Math.max(0, 1 - (time - BLAST) / 0.7) * 7;
    shakeX = Math.round(rnd(-1, 1) * sh);
    shakeY = Math.round(rnd(-1, 1) * sh);
    g.fillStyle = "#0b111a";
    g.fillRect(0, 0, W, H);
    const cx = 90, cy = 64;
    if (time < BLAST) {
      show(T_SHOW, null);
      // The catch starts to glow…
      const gl = g.createRadialGradient(cx, cy, 0, cx, cy, 10 + (time / BLAST) * 50);
      gl.addColorStop(0, `rgba(255,250,220,${(time / BLAST) * 0.95})`);
      gl.addColorStop(1, "rgba(255,220,150,0)");
      g.fillStyle = gl;
      g.fillRect(0, 0, W, H);
    } else {
      if (!flags.boom) {
        flags.boom = true;
        const cols = [ACCENT, "#ffd25e", "#ff7a59", "#7ee0b0", "#ffffff", "#c79bff"];
        for (let i = 0; i < 160; i++) {
          const a = rnd(0, Math.PI * 2), v = rnd(30, 170);
          confetti.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, col: cols[i % cols.length], ph: rnd(0, 6) });
        }
      }
      newWindow(clamp((time - BLAST - 0.2) / 0.5));
      // Shockwaves.
      const k = time - BLAST;
      for (const [mul, col] of [[260, "255,255,255"], [180, "90,169,230"]]) {
        const r = k * mul, al = 1 - k / 0.6;
        if (al <= 0) continue;
        g.fillStyle = `rgba(${col},${al})`;
        for (let a = 0; a < Math.PI * 2; a += 1.5 / Math.max(r, 4)) g.fillRect(Math.round(cx + Math.cos(a) * r) + shakeX, Math.round(cy + Math.sin(a) * r) + shakeY, 2, 2);
      }
    }
    // Confetti.
    for (const c of confetti) {
      c.vx *= 1 - 1.6 * dt; c.vy = c.vy * (1 - 1.6 * dt) + 120 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt;
      g.fillStyle = c.col;
      const flat = Math.sin(clock * 12 + c.ph) > 0;
      g.fillRect(Math.round(c.x) + shakeX, Math.round(c.y) + shakeY, flat ? 2 : 1, flat ? 1 : 2);
    }
    // The flash.
    if (time >= BLAST) {
      const fl = 1 - (time - BLAST) / 0.4;
      if (fl > 0) ((g.fillStyle = `rgba(255,255,255,${fl})`), g.fillRect(0, 0, W, H));
    }
    shakeX = shakeY = 0;
    cap.innerHTML = time < BLAST ? ("What a catch!<small>Siakap " + VER() + ", freshly installed.</small>") : time < BLAST + 0.6 ? "BOOM!<small>&nbsp;</small>" : ("Siakap " + VER() + " is ready<small>Opening the new window…</small>");
  }

  return { draw(ctx, t, dt, now) {
    g = ctx;
    clock = now;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    if (CTL.loading ?? t < T_INSTALL) install(t, dt);
    else if (t < T_INSTALL + T_REEL) reel(t - T_INSTALL, dt);
    else if (t < T_INSTALL + T_REEL + T_SHOW) show(t - T_INSTALL - T_REEL, dt);
    else boom(Math.min(T_BOOM, t - T_INSTALL - T_REEL - T_SHOW), dt);
    return cap.innerHTML.replace(/<small>/, " · ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, "").replace(/ · $/, "").trim();
  } };
}

export const designs = { sampanFirst: { make: makeSampanFirst }, sampan: { make: makeSampan } };
export function run(d, ctx, t, dt, st, now) {
  st.inst = st.inst || d.make();
  return st.inst.draw(ctx, t, dt, now);
}
