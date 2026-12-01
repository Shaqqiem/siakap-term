// Generated from the approved update-animation previews, then adjusted by hand
// where noted. Plain JavaScript (drawing code), typed by the .d.ts next to it.
/* eslint-disable */
export const CTL = { loading: null, prog: null, version: "" };
const VER = () => CTL.version || "0.10.0";

  const W = 160, H = 100, ACCENT = "#5aa9e6";
  const L = 5, R = 2.6, S = 2.4, B = 2.2, HOLD = 1.4, TOTAL = L + R + S + B + HOLD;
  let g, clock = 0, speed = 1;

  // ---------- Sprites ----------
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
  const FISHCOL = { B: "#4f6274", S: "#b9c6d2", L: "#e6ecf1", F: "#6d7f91", T: "#7d8d9c", E: "#ffb02e", P: "#1b1b1b" };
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

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOutBack = (t) => (t <= 0 ? 0 : 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2));
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function seeded(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  function px(x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); }
  function sprite(rows, col, x, y, o = {}) {
    const { flip = false, wag = 0, mouthOpen = false, s = 1, shift = null } = o;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r], dx = shift ? shift(r) : 0;
      for (let i = 0; i < row.length; i++) {
        const k = row[i];
        if (k === "." || col[k] == null) continue;
        if (mouthOpen && rows === FISH && (r === 5 || r === 6) && i >= 18) continue;
        const sx = flip ? row.length - 1 - i : i;
        g.fillStyle = col[k];
        g.fillRect(Math.round(x + (sx + dx) * s), Math.round(y + (r + (k === "T" ? wag : 0)) * s), s, s);
      }
    }
  }
  function man(x, y, lean, grin, P) {
    sprite(MAN, grin ? { ...P, M: P.G } : P, x, y, { shift: (r) => (r <= 7 ? lean : r <= 13 ? Math.round(lean / 2) : 0) });
    return { x: x + 7 + Math.round(lean / 2), y: y + 9 };
  }
  function arm(a, b, sleeve, skin) {
    const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
    for (let i = 0; i <= n; i++) { const t = i / n; px(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 2, 2, t < 0.5 ? sleeve : skin); }
  }
  const hand = (p, skin) => px(p.x, p.y, 2, 2, skin);
  function rod(h, ang, bend, len, col, tip) {
    let x = h.x, y = h.y;
    for (let i = 0; i <= len; i++) {
      const t = i / len, a = ang + bend * 1.6 * t * t;
      px(x, y, i < 5 ? 2 : 1, i < 5 ? 2 : 1, i > len - 3 ? tip : col);
      x += Math.cos(a); y += Math.sin(a);
    }
    return { x, y };
  }
  function pline(a, b, c) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let i = 0; i <= n; i++) px(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, 1, 1, c);
  }
  function circleFill(cx, cy, r, c) {
    for (let dy = -r; dy <= r; dy++) { const w = Math.round(Math.sqrt(r * r - dy * dy)); px(cx - w, cy + dy, 2 * w + 1, 1, c); }
  }
  function ring(cx, cy, r, c, step = 2) {
    for (let a = 0; a < Math.PI * 2; a += step / Math.max(r, 3)) px(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2, c);
  }

  // ---------- 3x5 pixel font ----------
  const FONT = {
    A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111",
    F: "111100110100100", G: "011100101101011", H: "101101111101101", I: "111010010010111", J: "001001001101010",
    K: "101110100110101", L: "100100100100111", M: "101111111101101", N: "110101101101101", O: "010101101101010",
    P: "110101110100100", Q: "010101101110011", R: "110101110101101", S: "111100111001111", T: "111010010010010",
    U: "101101101101111", V: "101101101101010", W: "101101111111101", X: "101101010101101", Y: "101101010010010",
    Z: "111001010100111", 0: "111101101101111", 1: "010110010010111", 2: "110001010100111", 3: "110001010001110",
    4: "101101111001001", 5: "111100110001110", 6: "011100111101111", 7: "111001010010010", 8: "111101111101111",
    9: "111101111001110", ".": "000000000000010", "!": "010010010000010", ":": "000010000010000", "-": "000000111000000",
    ">": "100010001010100", _: "000000000000111", "%": "101001010100101", "[": "110100100100110", "]": "011001001001011",
    "+": "000010111010000", " ": "000000000000000",
  };
  const glyphW = (c) => (".!:".includes(c) ? 1 : 3);
  const pixW = (t, s = 1) => ([...t.toUpperCase()].reduce((n, c) => n + glyphW(c) + 1, 0) - 1) * s;
  function pixText(t, x, y, c, s = 1) {
    for (const ch of t.toUpperCase()) {
      const gl = FONT[ch] || FONT[" "], w = glyphW(ch), off = w === 1 ? 1 : 0;
      for (let r = 0; r < 5; r++) for (let k = 0; k < w; k++) if (gl[r * 3 + k + off] === "1") px(x + k * s, y + r * s, s, s, c);
      x += (w + 1) * s;
    }
  }
  const pctText = (p, y, c) => { const m = `${Math.round(p * 100)}%`; pixText(m, W - 4 - pixW(m), y, c); };

  // ---------- Particles ----------
  function emit(st, o) { st.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, drag: 0, life: 1, size: 1, col: "#fff" }, o)); }
  function stepParts(st, dt) {
    for (const p of st.parts) {
      p.vx *= 1 - p.drag * dt; p.vy = p.vy * (1 - p.drag * dt) + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    }
    st.parts = st.parts.filter((p) => p.life > 0);
    for (const p of st.parts) {
      if (p.star) { px(p.x - 2, p.y, 5, 1, p.col); px(p.x, p.y - 2, 1, 5, p.col); }
      else if (p.flutter) { const f = Math.sin(clock * 12 + p.ph) > 0; px(p.x, p.y, f ? 2 : 1, f ? 1 : 2, p.col); }
      else px(p.x, p.y, p.size, p.size, p.col);
    }
  }

  // ---------- The new window (the "boom" lands here) ----------
  function newWindow(P, sx, sy = sx) {
    if (sx <= 0 || sy <= 0) return;
    g.setTransform(sx, 0, 0, sy, 80 - 80 * sx, 51 - 51 * sy);
    px(12, 10, 136, 82, P.border); px(13, 11, 134, 80, P.bg); px(13, 11, 134, 8, P.bar);
    pixText("SIAKAP", 17, 13, P.title);
    px(128, 15, 3, 1, P.title); px(134, 13, 3, 3, P.title); px(140, 13, 3, 3, P.close);
    sprite(FISH, P.fish, 58, 26, { s: 2, wag: Math.round(Math.sin(clock * 8)) });
    const m = ("SIAKAP " + VER());
    pixText(m, Math.round(80 - pixW(m) / 2), 54, P.text);
    pixText(">", 18, 80, P.accent);
    if (Math.floor(clock * 2.5) % 2 === 0) px(23, 80, 3, 5, P.text);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------- The story, shared by every design ----------
  function fisher(c, lean, ang, bend) {
    const M = c.man, s = man(M.x, M.ground - 20, lean, false, M.pal);
    const back = { x: s.x + 1, y: s.y + 4 }, front = { x: back.x + Math.cos(ang) * 8, y: back.y + Math.sin(ang) * 8 };
    arm(s, back, M.sleeve, M.skin);
    arm({ x: s.x + 1, y: s.y }, front, M.sleeve, M.skin);
    const tip = rod(back, ang, bend, 34, c.rod, c.tip);
    hand(back, M.skin); hand(front, M.skin);
    return tip;
  }
  function loadPhase(c, st, t, dt) {
    const prog = CTL.prog ?? clamp(ease(clamp(t / L)));
    c.bg(t, st);
    if (c.swimY != null) {
      const lap = (t * 0.2) % 2, dir = lap < 1 ? 1 : -1;
      const sx = dir === 1 ? -24 + (lap % 1) * (W + 26) : W + 2 - (lap % 1) * (W + 26);
      sprite(FISH, c.fishPal, sx, c.swimY + Math.round(Math.sin(t * 2.2) * 2), { flip: dir < 0, wag: Math.round(Math.sin(t * 9)) });
    }
    const tip = fisher(c, 0, -0.9, 0.12 + Math.sin(t * 2) * 0.03);
    const by = c.bobY + Math.round(Math.sin(t * 3) * 0.6);
    pline(tip, { x: tip.x, y: by }, c.line);
    px(tip.x - 1, by - 1, 3, 2, c.bob);
    const { x0, x1, y } = c.bar, head = x0 + (x1 - x0) * prog;
    c.drawBar(prog, head, t, st);
    const chomp = Math.floor(t * 8) % 2 === 0;
    sprite(FISH, c.fishPal, head - 21, y - 5, { wag: Math.round(Math.sin(t * 12)), mouthOpen: chomp });
    if (chomp && Math.random() < 0.4) emit(st, { x: head, y: y + 1, vy: rnd(4, 10), life: 0.7, col: c.crumb });
    stepParts(st, dt);
    c.loadExtras && c.loadExtras(t, prog, st);
    return `Installing your new Siakap… ${Math.round(prog * 100)}%`;
  }
  function reelPhase(c, st, t, dt) {
    const q = clamp(t / R), T = L + t, HOOK = 0.4;
    c.bg(T, st);
    const M = c.man, mx = M.x, my = M.ground - 20;
    const start = { x: c.bar.x1, y: c.bar.y };
    const hooked = (u) => ({ x: start.x - u * 8 + Math.sin(T * 20) * 2, y: start.y + Math.round(Math.sin(T * 15)) });
    const to = { x: mx - 3, y: my - 6 };
    let lean, ang, bend, fish;
    if (q < HOOK) {
      const cyc = (t % 0.5) / 0.5, pull = Math.sin(Math.min(1, cyc / 0.6) * Math.PI);
      lean = -Math.round(pull * 3); ang = -0.95 - pull * 0.2; bend = 0.75 + pull * 0.25;
      fish = hooked(q / HOOK);
      if (Math.random() < 0.5) emit(st, { x: fish.x + rnd(0, 20), y: fish.y + rnd(-5, 4), vy: -rnd(8, 18), life: 0.6, col: c.drop });
    } else {
      const u = (q - HOOK) / (1 - HOOK);
      lean = u < 0.5 ? -4 : -Math.round(4 * (1 - ease((u - 0.5) / 0.5)));
      ang = lerp(-1.2, -1.65, ease(clamp(u * 2.5))); bend = 0.3 * (1 - u);
      const f0 = hooked(1);
      fish = c.fishPath ? c.fishPath(u, f0, to) : { x: lerp(f0.x, to.x, u), y: lerp(f0.y, to.y, u) - (c.arc || 34) * 4 * u * (1 - u) };
      if (!st.broke && fish.y < c.surfY) {
        st.broke = true;
        for (let i = 0; i < 26; i++) emit(st, { x: fish.x + rnd(0, 16), y: c.surfY, vx: rnd(-30, 30), vy: -rnd(30, 90), g: 220, life: rnd(0.6, 1), col: c.drop });
      }
      if (u < 0.8 && Math.random() < 0.6) emit(st, { x: fish.x + rnd(4, 20), y: fish.y + rnd(0, 6), vx: rnd(-10, 10), vy: rnd(-5, 10), g: 120, life: 0.5, col: c.drop });
    }
    const tip = fisher(c, lean, ang, bend);
    pline(tip, fish, c.line);
    sprite(FISH, c.fishPal, fish.x - 1, fish.y - 5, { flip: true, wag: Math.round(Math.sin(T * 28)) });
    stepParts(st, dt);
    c.reelExtras && c.reelExtras(t, q, st);
    return q < HOOK ? "Installed! Reeling it in…" : "Got it!";
  }
  function showPhase(c, st, t, dt, frozen) {
    const T = L + R + t;
    c.bg(T, st);
    const M = c.man, mx = M.x;
    const hop = t < 0.6 ? Math.round(Math.abs(Math.sin(t * Math.PI * 2.5)) * 2) : 0;
    const my = M.ground - 20 - hop;
    rod({ x: mx + 13, y: M.ground - 1 }, -0.2, 0, 20, c.rod, c.tip);
    man(mx, my, 0, true, M.pal);
    const lh = { x: mx + 1, y: my - 2 }, rh = { x: mx + 13, y: my - 2 };
    arm({ x: mx + 4, y: my + 9 }, lh, M.sleeve, M.skin);
    arm({ x: mx + 10, y: my + 9 }, rh, M.sleeve, M.skin);
    sprite(FISH, c.fishPal, mx - 4, my - 11, { flip: true, wag: Math.round(Math.sin(T * 9)) });
    hand(lh, M.skin); hand(rh, M.skin);
    for (let i = 0; i < 6; i++) {
      const v = Math.sin(T * 5 + i * 2.1);
      if (v < 0.3) continue;
      const a = i * 1.05 + 0.4, x = mx + 7 + Math.cos(a) * 19, y = my - 6 + Math.sin(a) * 11;
      px(x, y, 1, 1, c.spark);
      if (v > 0.7) (px(x - 1, y, 3, 1, c.spark), px(x, y - 1, 1, 3, c.spark));
    }
    if (!frozen) stepParts(st, dt);
    c.showExtras && c.showExtras(t, clamp(t / S), st, frozen);
    return "What a catch!";
  }
  function drawDesign(c, st, t, dt) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    let cap;
    if (CTL.loading ?? t < L) cap = loadPhase(c, st, t, dt);
    else if (t < L + R) cap = reelPhase(c, st, t - L, dt);
    else if (t < L + R + S) cap = showPhase(c, st, t - L - R, dt, false);
    else {
      if (!st.inBoom) ((st.inBoom = true), (st.parts = []));
      const bt = Math.min(B, t - L - R - S);
      c.boom(bt, bt / B, st, dt, () => showPhase(c, st, S, 0, true));
      cap = bt / B < 0.4 ? "Boom!" : ("Opening Siakap " + VER() + "…");
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    c.post && c.post(t, st);
    return cap;
  }

  // ---------- 1. Pocket: four-colour handheld ----------
  const GB = ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"];
  const pocket = {
    name: "Pocket",
    desc: "Four-colour handheld palette. He fishes from the bank, the siakap eats a trail of pellets, and a dialog box types out the catch. The boom flickers, then stars burst out.",
    man: { x: 6, ground: 36, pal: { Y: GB[1], y: GB[0], X: GB[0], K: GB[2], k: GB[1], M: GB[0], G: GB[3], J: GB[1], j: GB[0], D: GB[0], d: GB[0], O: GB[0] }, sleeve: GB[1], skin: GB[2] },
    fishPal: { B: GB[0], S: GB[1], L: GB[3], F: GB[0], T: GB[1], E: GB[3], P: GB[0] },
    rod: GB[0], tip: GB[0], line: GB[0], bob: GB[0], drop: GB[3], crumb: GB[3], spark: GB[0],
    swimY: 47, bobY: 36, surfY: 36, bar: { x0: 44, x1: 150, y: 72 },
    bg(t) {
      px(0, 0, W, 36, GB[3]);
      for (let i = 0; i < 2; i++) { const x = ((i * 80 + t * 5) % 190) - 30, y = 8 + i * 10; px(x, y, 16, 3, GB[2]); px(x + 4, y - 2, 8, 2, GB[2]); }
      px(0, 36, W, 64, GB[2]);
      for (let x = 30; x < W; x += 6) px(x + (Math.floor(t * 6) % 6), 37, 3, 1, GB[1]);
      px(0, 92, W, 8, GB[1]);
      for (let x = 2; x < W; x += 9) px(x, 90 - (x % 3), 1, 3, GB[1]);
      px(0, 36, 28, 64, GB[1]); px(0, 36, 28, 2, GB[0]); px(28, 38, 2, 62, GB[0]);
      for (const x of [33, 36, 40]) px(x, 29 + (x % 3), 1, 8, GB[0]);
    },
    drawBar(p, head) {
      const { x0, x1, y } = this.bar;
      for (let x = x0; x <= x1; x += 6) if (x > head + 1) px(x, y - 1, 2, 2, GB[1]);
    },
    loadExtras(t, p) { pctText(p, 94, GB[3]); },
    showExtras(t) {
      if (t < 0.4) return;
      px(3, 64, 154, 33, GB[0]); px(5, 66, 150, 29, GB[3]);
      const lines = ["YOU CAUGHT A", ("SIAKAP " + VER() + "!")];
      let n = Math.floor((t - 0.4) * 26);
      lines.forEach((l, i) => { const s = l.slice(0, Math.max(0, n)); n -= l.length; pixText(s, 10, 71 + i * 10, GB[0]); });
      if (n > 0 && Math.floor(t * 3) % 2) (px(147, 89, 5, 1, GB[0]), px(148, 90, 3, 1, GB[0]), px(149, 91, 1, 1, GB[0]));
    },
    boom(t, q, st, dt, show) {
      const fc = { x: this.man.x + 7, y: this.man.ground - 26 };
      if (q < 0.28) {
        show();
        if (Math.floor(t * 14) % 2 === 0) {
          px(0, 0, W, H, GB[0]);
          sprite(FISH, { B: GB[3], S: GB[3], L: GB[3], F: GB[3], T: GB[3], E: GB[0], P: GB[0] }, fc.x - 11, fc.y - 5, { flip: true });
        }
        return;
      }
      if (!st.stars) {
        st.stars = true;
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          emit(st, { x: fc.x, y: fc.y, vx: Math.cos(a) * 95, vy: Math.sin(a) * 95, life: 2, star: true, col: GB[0] });
          emit(st, { x: fc.x, y: fc.y, vx: Math.cos(a + 0.4) * 50, vy: Math.sin(a + 0.4) * 50, life: 2, star: true, col: GB[1] });
        }
      }
      px(0, 0, W, H, GB[3]);
      stepParts(st, dt);
      newWindow({ bg: GB[3], border: GB[0], bar: GB[0], title: GB[3], close: GB[2], text: GB[0], accent: GB[1], fish: this.fishPal }, easeOutBack(clamp((q - 0.42) / 0.3)));
    },
  };

  // ---------- 2. Ink: paper, ink and one red ----------
  const INK = { paper: "#f2ecdf", tint: "#e5ddcb", ink: "#1f1f1f", red: "#d23c2c" };
  const inkFish = { B: INK.ink, S: INK.ink, L: INK.paper, F: INK.ink, T: INK.ink, E: INK.red, P: INK.ink };
  const ink = {
    name: "Ink",
    desc: ("Brush-print look: an ink silhouette on a rock, a red sun, and a red line for the bar. The catch gets a red seal stamped with " + VER() + ", and the boom is the sun swallowing the screen."),
    man: { x: 6, ground: 44, pal: { Y: INK.ink, y: INK.ink, X: INK.ink, K: INK.ink, k: INK.ink, M: INK.ink, G: INK.red, J: INK.ink, j: INK.ink, D: INK.ink, d: INK.ink, O: INK.ink }, sleeve: INK.ink, skin: INK.ink },
    fishPal: inkFish,
    rod: INK.ink, tip: INK.red, line: INK.ink, bob: INK.red, drop: INK.ink, crumb: INK.red, spark: INK.red,
    swimY: 55, bobY: 46, surfY: 46, bar: { x0: 42, x1: 150, y: 76 },
    bg(t) {
      px(0, 0, W, H, INK.paper);
      circleFill(120, 24, 13, INK.red);
      px(0, 46, W, H - 46, INK.tint);
      px(0, 46, W, 1, INK.ink);
      for (let x = 0; x < W; x += 11) px(x + (Math.floor(t * 4) % 11), 45, 3, 1, INK.ink);
      for (const [y, s] of [[58, 3], [70, 5], [88, 2]]) for (let x = 0; x < W; x += 23) px(((x + t * s * 3) % (W + 20)) - 10, y, 6, 1, "#cfc5b0");
      px(0, 44, 26, 56, INK.ink); px(26, 47, 3, 53, INK.ink); px(29, 52, 2, 48, INK.ink);
    },
    drawBar(p, head) {
      const { x1, y } = this.bar;
      if (head < x1) px(head, y, x1 - head, 1, INK.red);
      for (let x = 58; x < x1; x += 16) if (x > head) px(x, y - 1, 1, 3, INK.ink);
      px(x1 + 1, y, 1, 3, INK.ink); px(x1 - 1, y + 3, 2, 1, INK.ink);
    },
    loadExtras(t, p) { pctText(p, 92, INK.ink); },
    showExtras(t, q, st, frozen) {
      if (t < 0.45) return;
      const k = clamp((t - 0.45) / 0.14), s = lerp(3, 1, ease(k));
      g.globalAlpha = 0.4 + 0.6 * k;
      g.setTransform(s, 0, 0, s, 118 - 118 * s, 66 - 66 * s);
      px(100, 58, 36, 16, INK.red); px(101, 59, 34, 14, INK.paper); px(102, 60, 32, 12, INK.red);
      const m = (VER());
      pixText(m, Math.round(118 - pixW(m) / 2), 64, INK.paper);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      if (k >= 1) pixText("SIAKAP", 107, 50, INK.ink);
      if (k >= 1 && !st.inked && !frozen) {
        st.inked = true;
        for (let i = 0; i < 16; i++) emit(st, { x: 118 + rnd(-18, 18), y: 66 + rnd(-8, 8), vx: rnd(-50, 50), vy: rnd(-50, 10), g: 90, life: 0.5, col: INK.red });
      }
    },
    boom(t, q, st, dt, show) {
      show();
      if (!st.splat && q > 0.04) {
        st.splat = true;
        for (let i = 0; i < 40; i++) { const a = rnd(0, Math.PI * 2), v = rnd(40, 150); emit(st, { x: 120, y: 24, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 60, drag: 1, life: rnd(0.6, 1.4), size: Math.random() < 0.3 ? 2 : 1, col: INK.ink }); }
      }
      circleFill(120, 24, Math.round(13 + ease(clamp(q / 0.4)) * 190), INK.red);
      newWindow({ bg: INK.paper, border: INK.ink, bar: INK.ink, title: INK.paper, close: INK.red, text: INK.ink, accent: INK.red, fish: inkFish }, easeOutBack(clamp((q - 0.4) / 0.3)));
      stepParts(st, dt);
    },
  };

  // ---------- 3. Terminal: green phosphor CRT ----------
  const TM = { bg: "#05170c", fg: "#43ff7f", dim: "#1f8a46", dark: "#0c3019" };
  const tmFish = { B: TM.dim, S: TM.fg, L: TM.fg, F: TM.dim, T: TM.dim, E: TM.bg, P: TM.bg };
  const LOG = () => CTL.startup ? [["> SIAKAP", 0], ["LOADING...", 0.4]] : [["> SIAKAP UPDATE", 0], ["DOWNLOAD OK", 0.8], ["SHA256 OK", 1.6], ["INSTALLING...", 2.4], ["DONE. > REEL --IN", L], [("CAUGHT: SIAKAP " + VER()), L + R + 0.3]];
  const off = document.createElement("canvas"); off.width = W; off.height = H;
  const offg = off.getContext("2d");
  const term = {
    name: "Terminal",
    desc: "Green phosphor screen with scanlines. A log types itself above him, and the bar is a dashed line the siakap eats, leaving a solid bar behind. The boom is a CRT switching off and back on.",
    man: { x: 6, ground: 52, pal: { Y: TM.fg, y: TM.dim, X: TM.dark, K: TM.fg, k: TM.dim, M: TM.dark, G: TM.bg, J: TM.dim, j: TM.dim, D: TM.dim, d: TM.dim, O: TM.fg }, sleeve: TM.dim, skin: TM.fg },
    fishPal: tmFish,
    rod: TM.fg, tip: TM.fg, line: TM.dim, bob: TM.fg, drop: TM.fg, crumb: TM.fg, spark: TM.fg,
    swimY: 62, bobY: 54, surfY: 54, bar: { x0: 40, x1: 148, y: 84 },
    bg(t) {
      px(0, 0, W, H, TM.bg);
      px(0, 52, 34, 1, TM.dim);
      for (let y = 57; y < H; y += 8) for (let x = 0; x < W; x += 9) { const o = Math.floor(t * 4 + y) % 9; px(x + o, y, 2, 1, TM.dark); px(x + o + 2, y - 1, 2, 1, TM.dark); }
    },
    drawBar(p, head) {
      const { x0, x1, y } = this.bar;
      px(x0 - 4, y - 2, 1, 5, TM.fg); px(x1 + 4, y - 2, 1, 5, TM.fg);
      if (head - 20 > x0) px(x0, y - 1, head - 20 - x0, 3, TM.dim);
      for (let x = Math.ceil(head); x <= x1; x += 3) px(x, y, 2, 1, TM.fg);
    },
    loadExtras(t, p) { pctText(p, 92, TM.fg); },
    post(t) {
      if (t < L + R + S) {
        const shown = LOG().filter(([, at]) => at <= t).slice(-4);
        shown.forEach(([s, at], i) => {
          const n = Math.floor((t - at) * 30);
          pixText(s.slice(0, n), 44, 4 + i * 8, i === shown.length - 1 ? TM.fg : TM.dim);
          if (i === shown.length - 1 && n < s.length + 6 && Math.floor(t * 4) % 2) px(44 + pixW(s.slice(0, n)) + 2, 4 + i * 8, 3, 5, TM.fg);
        });
      }
      for (let y = 1; y < H; y += 2) px(0, y, W, 1, "rgba(0,0,0,.28)");
    },
    boom(t, q, st, dt, show) {
      px(0, 0, W, H, TM.bg);
      if (q < 0.16) {
        const prev = g; g = offg; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); show(); g = prev;
        const h = Math.max(1, H * (1 - ease(q / 0.16)));
        g.drawImage(off, 0, (H - h) / 2, W, h);
        px(0, (H - h) / 2, W, Math.max(1, h), `rgba(210,255,225,${(q / 0.16) * 0.6})`);
      } else if (q < 0.28) {
        const w = Math.max(2, W * (1 - (q - 0.16) / 0.12));
        px(80 - w / 2, 49, w, 2, "#e8fff0");
      } else if (q < 0.36) {
        px(78, 48, 4, 4, `rgba(232,255,240,${1 - (q - 0.28) / 0.08})`);
      } else if (q > 0.4) {
        const k = clamp((q - 0.4) / 0.22);
        if (k < 0.35) px(12, 50, 136 * (k / 0.35), 1, "#e8fff0");
        else newWindow({ bg: TM.bg, border: TM.fg, bar: TM.dark, title: TM.fg, close: TM.fg, text: TM.fg, accent: TM.fg, fish: tmFish }, 1, ease((k - 0.35) / 0.65));
      }
    },
  };

  // ---------- 4. Sunset: the sampan, kept simple ----------
  const SS = { s1: "#2a1d4a", s2: "#55306c", s3: "#a3456c", s4: "#ee7d4f", sun: "#ffd27a", sea: "#29336a", sea2: "#1b2250", ref: "#ffb35c" };
  const sunset = {
    name: "Sunset",
    desc: "Flat sunset bands and a little sampan, a simpler take on the last one. The version bounces in as wavy letters, and the boom is confetti and shockwaves with the window popping out.",
    man: { x: 14, ground: 52, pal: { Y: "#e2c27a", y: "#a9863f", X: "#1a1a1a", K: "#dca170", k: "#b47a4c", M: "#b47a4c", G: "#ffffff", J: ACCENT, j: "#3a78ad", D: "#34425e", d: "#222c40", O: "#4a3424" }, sleeve: "#4f97d1", skin: "#dca170" },
    fishPal: FISHCOL,
    rod: "#9b7444", tip: "#d94c3a", line: "rgba(240,240,255,.85)", bob: "#ff5a4a", drop: "#cfe0ff", crumb: "#efe6ff", spark: "#ffe9a0",
    swimY: 68, bobY: 60, surfY: 58, bar: { x0: 48, x1: 150, y: 84 },
    bg(t) {
      [[0, 10, SS.s1], [10, 22, SS.s2], [22, 34, SS.s3], [34, 44, SS.s4]].forEach(([a, b, c]) => px(0, a, W, b - a, c));
      for (let y = -12; y < 0; y++) { if (y > -6 && y % 3 === 0) continue; const w = Math.round(Math.sqrt(144 - y * y)); px(120 - w, 44 + y, 2 * w, 1, SS.sun); }
      px(0, 44, W, 56, SS.sea); px(0, 74, W, 26, SS.sea2);
      for (let i = 0; i < 7; i++) { const w = 22 - i * 3; px(120 - w / 2 + Math.round(Math.sin(t * 2 + i) * 2), 46 + i * 3, w, 1, SS.ref); }
      for (let i = 0; i < 14; i++) { const y = 50 + ((i * 7) % 48); px(((i * 37 + t * 8) % (W + 10)) - 5, y, 3, 1, "rgba(255,255,255,.14)"); }
      for (let r = 0; r < 6; r++) px(2 + r, 52 + r, 46 - r * 2.5, 1, r === 0 ? "#b07c4a" : r === 1 ? "#c4452f" : "#5b3a22");
      px(44, 49, 2, 3, "#b07c4a"); px(46, 47, 2, 2, "#b07c4a"); px(2, 50, 2, 2, "#b07c4a");
    },
    drawBar(p, head) { const { x1, y } = this.bar; for (let x = Math.ceil(head); x <= x1; x += 2) px(x, y, 1, 1, "#efe6ff"); },
    loadExtras(t, p) { pctText(p, 92, "#efe6ff"); },
    showExtras(t) {
      const m = ("SIAKAP " + VER());
      let x = Math.round(80 - pixW(m, 2) / 2);
      [...m].slice(0, Math.floor(t * 16)).forEach((ch, i) => {
        const y = 6 + Math.round(Math.sin(t * 8 - i * 0.6) * 2);
        pixText(ch, x + 1, y + 1, SS.s1, 2);
        pixText(ch, x, y, SS.sun, 2);
        x += (glyphW(ch) + 1) * 2;
      });
    },
    boom(t, q, st, dt, show) {
      const fc = { x: this.man.x + 7, y: this.man.ground - 26 };
      const sh = q < 0.25 ? (q / 0.25) * 2 : Math.max(0, 1 - (q - 0.25) / 0.3) * 6;
      g.setTransform(1, 0, 0, 1, Math.round(rnd(-1, 1) * sh), Math.round(rnd(-1, 1) * sh));
      show();
      if (q < 0.25) {
        const gl = g.createRadialGradient(fc.x, fc.y, 0, fc.x, fc.y, 8 + (q / 0.25) * 40);
        gl.addColorStop(0, `rgba(255,250,220,${(q / 0.25) * 0.95})`); gl.addColorStop(1, "rgba(255,220,150,0)");
        g.fillStyle = gl; g.fillRect(0, 0, W, H);
      } else {
        px(-10, -10, W + 20, H + 20, "rgba(12,10,30,.85)");
        if (!st.conf) {
          st.conf = true;
          const cols = [ACCENT, "#ffd25e", "#ff7a59", "#7ee0b0", "#ffffff", "#c79bff"];
          for (let i = 0; i < 120; i++) { const a = rnd(0, Math.PI * 2), v = rnd(30, 150); emit(st, { x: fc.x, y: fc.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, g: 90, drag: 1.6, life: 4, col: cols[i % 6], flutter: true, ph: rnd(0, 6) }); }
        }
        const k = (q - 0.25) * B;
        for (const [mul, col] of [[220, "255,255,255"], [150, "90,169,230"]]) { const al = 1 - k / 0.6; if (al > 0) ring(fc.x, fc.y, k * mul, `rgba(${col},${al})`); }
        newWindow({ bg: "#0f1823", border: "#2a3b50", bar: "#16222f", title: "#9fb3c8", close: "#e06c6c", text: "#e6eef6", accent: ACCENT, fish: FISHCOL }, easeOutBack(clamp((q - 0.33) / 0.25)));
      }
      stepParts(st, dt);
      g.setTransform(1, 0, 0, 1, 0, 0);
      const fl = 1 - ((q - 0.25) * B) / 0.35;
      if (q >= 0.25 && fl > 0) px(0, 0, W, H, `rgba(255,255,255,${fl})`);
    },
  };

  // ---------- 5. Ice: ice fishing through a hole ----------
  const IC = { sky: "#cfe7f6", mtn: "#e6f2fa", mtn2: "#b6d3e6", snow: "#f7fcff", ice: "#a9d8f0", ice2: "#7fbfe2", water: "#1f4f7c", deep: "#163a5e", red: "#d9483b", red2: "#9e2f26", wood: "#8a5a34", wood2: "#6b4426" };
  const rc = seeded(7);
  const CRACKS = Array.from({ length: 8 }, (_, i) => {
    let a = (i / 8) * Math.PI * 2 + rc() * 0.5, x = 94, y = 42;
    const pts = [{ x, y }];
    for (let k = 0; k < 28; k++) { a += (rc() - 0.5) * 0.9; x += Math.cos(a) * 5; y += Math.sin(a) * 2.6; pts.push({ x, y }); }
    return pts;
  });
  const ice = {
    name: "Ice hole",
    desc: "Ice fishing in falling snow. He's in a red parka over a hole, the siakap leaps straight out of it, and a wooden sign pops up with the version. For the boom the ice cracks and shatters.",
    man: { x: 66, ground: 38, pal: { Y: IC.red, y: IC.red2, X: "#4a3424", K: "#f0c49a", k: "#c99872", M: "#c99872", G: "#ffffff", J: IC.red, j: IC.red2, D: "#2d3a55", d: "#1e2740", O: "#3b2a1e" }, sleeve: IC.red, skin: "#f0c49a" },
    fishPal: FISHCOL,
    rod: "#6b4426", tip: IC.red, line: "rgba(255,255,255,.9)", bob: IC.red, drop: "#ffffff", crumb: "#e8f4ff", spark: "#ffd25e",
    swimY: 56, bobY: 40, surfY: 40, bar: { x0: 30, x1: 150, y: 78 },
    fishPath(u, f0, to) {
      if (u < 0.3) { const k = ease(u / 0.3); return { x: lerp(f0.x, 90, k), y: lerp(f0.y, 52, k) }; }
      const k = (u - 0.3) / 0.7;
      return { x: lerp(90, to.x, k), y: lerp(52, to.y, k) - 22 * 4 * k * (1 - k) };
    },
    bg(t) {
      px(0, 0, W, 38, IC.sky);
      for (let x = 0; x < 80; x++) { const h = Math.round(16 - Math.abs(x - 40) * 0.6); if (h > 0) px(x, 38 - h, 1, h, IC.mtn2); }
      for (let x = 60; x < W; x++) { const h = Math.round(11 - Math.abs(x - 118) * 0.32); if (h > 0) px(x, 38 - h, 1, h, IC.mtn); }
      px(0, 36, W, 4, IC.snow); px(0, 40, W, 6, IC.ice); px(0, 45, W, 1, IC.ice2);
      px(0, 46, W, 54, IC.water); px(0, 84, W, 16, IC.deep);
      px(86, 38, 16, 8, IC.water); px(85, 38, 1, 8, IC.ice2); px(102, 38, 1, 8, IC.ice2);
      for (let i = 0; i < 26; i++) {
        const x = (((i * 37 + Math.sin(t + i) * 6 + t * 5) % W) + W) % W, y = (i * 23 + t * (9 + (i % 4) * 2)) % 38;
        px(x, y, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1, "#ffffff");
      }
    },
    drawBar(p, head) { const { x1, y } = this.bar; if (head < x1) px(head, y, x1 - head, 1, "#e8f4ff"); px(x1 + 1, y, 1, 3, "#c8d8e4"); px(x1, y + 3, 2, 1, "#c8d8e4"); },
    loadExtras(t, p) { pctText(p, 92, "#e8f4ff"); },
    showExtras(t, q, st, frozen) {
      const k = clamp((t - 0.35) / 0.3);
      if (k <= 0) return;
      const dy = Math.round((1 - easeOutBack(k)) * 26);
      g.save(); g.beginPath(); g.rect(0, 0, W, 38); g.clip();
      px(132, 26 + dy, 2, 14, IC.wood2);
      px(116, 12 + dy, 34, 17, IC.wood2); px(117, 13 + dy, 32, 15, IC.wood);
      pixText("SIAKAP", 121, 15 + dy, "#fff4dc"); pixText((VER()), 123, 22 + dy, "#ffd25e");
      g.restore();
      if (k > 0.2 && !st.puff && !frozen) { st.puff = true; for (let i = 0; i < 14; i++) emit(st, { x: 133 + rnd(-8, 8), y: 37, vx: rnd(-30, 30), vy: -rnd(10, 40), g: 80, life: 0.6, col: "#ffffff" }); }
    },
    boom(t, q, st, dt, show) {
      if (q < 0.3) {
        show();
        const n = Math.floor(ease(q / 0.3) * 28);
        for (const c of CRACKS) for (let i = 0; i < n; i++) { pline({ x: c[i].x, y: c[i].y + 1 }, { x: c[i + 1].x, y: c[i + 1].y + 1 }, IC.ice2); pline(c[i], c[i + 1], "#ffffff"); }
        return;
      }
      if (!st.shatter) {
        st.shatter = true;
        const cols = [IC.snow, IC.ice, IC.ice2, "#ffffff"];
        for (let i = 0; i < 90; i++) {
          const x = rnd(0, W), y = rnd(0, H), dx = x - 94, dy = y - 42, d = Math.max(8, Math.hypot(dx, dy)), v = rnd(60, 160);
          emit(st, { x, y, vx: (dx / d) * v, vy: (dy / d) * v - 30, g: 200, life: 1.6, size: Math.random() < 0.5 ? 3 : 4, col: cols[i % 4] });
        }
      }
      px(0, 0, W, H, "#dff1fb");
      newWindow({ bg: "#f4fbff", border: IC.ice2, bar: "#d3ebf7", title: "#2d4a66", close: IC.red, text: "#1f3550", accent: IC.red, fish: FISHCOL }, easeOutBack(clamp((q - 0.4) / 0.3)));
      stepParts(st, dt);
      const fl = 1 - (q - 0.3) / 0.12;
      if (fl > 0) px(0, 0, W, H, `rgba(255,255,255,${fl})`);
    },
  };

  // ---------- 6. Arcade: neon, score, "new record" ----------
  const AR = { bg: "#0a0616", mag: "#ff3df2", cyan: "#3de8ff", yel: "#ffe14a", grid: "#26124d", brick: "#a3239b" };
  const arFish = { B: AR.cyan, S: "#26a9cc", L: "#e9fbff", F: AR.mag, T: AR.mag, E: AR.yel, P: AR.bg };
  const STARS = Array.from({ length: 22 }, (_, i) => ({ x: (i * 53 + 11) % W, y: 10 + ((i * 31) % 30), p: i }));
  const arcade = {
    name: "Arcade",
    desc: ("Neon arcade screen with a running score. The siakap gobbles a row of dots, the catch flashes NEW RECORD! with fireworks, and the boom is a chunky pixel blast into STAGE " + VER() + "."),
    man: { x: 6, ground: 40, pal: { Y: AR.mag, y: AR.brick, X: AR.bg, K: "#ffd1a8", k: "#d99a74", M: "#d99a74", G: "#ffffff", J: AR.cyan, j: "#1f9fb8", D: "#5a3cff", d: "#3a24b0", O: AR.mag }, sleeve: AR.cyan, skin: "#ffd1a8" },
    fishPal: arFish,
    rod: AR.cyan, tip: AR.mag, line: "#bfefff", bob: AR.yel, drop: AR.cyan, crumb: AR.yel, spark: AR.yel,
    arc: 22, swimY: 56, bobY: 44, surfY: 44, bar: { x0: 44, x1: 146, y: 80 },
    bg(t) {
      px(0, 0, W, H, AR.bg);
      for (const s of STARS) if (Math.sin(t * 3 + s.p) > -0.2) px(s.x, s.y, 1, 1, "#5c4a8a");
      for (const y of [50, 58, 69, 84]) px(0, y, W, 1, AR.grid);
      for (let i = -6; i <= 6; i++) pline({ x: 98 + i * 6, y: 45 }, { x: 98 + i * 22, y: H }, AR.grid);
      px(0, 44, W, 1, AR.cyan);
      for (let x = 36; x < W; x += 4) px(x, 43 + Math.round(Math.sin(t * 4 + x * 0.3)), 2, 1, AR.cyan);
      px(0, 40, 32, 8, AR.mag);
      for (let x = 0; x < 32; x += 6) (px(x, 43, 1, 1, AR.bg), px(x + 3, 46, 1, 1, AR.bg));
      px(0, 43, 32, 1, AR.brick);
    },
    drawBar(p, head) {
      const { x1, y } = this.bar;
      for (let x = Math.ceil(head) + 1; x <= x1; x += 4) px(x, y, 2, 2, AR.yel);
      if (Math.floor(clock * 4) % 2 && head < x1) px(x1 + 3, y - 1, 4, 4, AR.yel);
    },
    loadExtras(t, p, st) { st.score = Math.round(p * 1000); },
    reelExtras(t, q, st) { st.score = 1000; if (q < 0.4 && Math.floor(t * 6) % 2) pixText("PULL!", 100, 24, AR.yel, 2); },
    showExtras(t, q, st, frozen) {
      st.score = 1000 + Math.round(clamp(t / 1.2) * 9000);
      if (!(t < 1.2 && Math.floor(t * 6) % 2)) {
        let x = 68;
        [..."NEW RECORD!"].forEach((ch, i) => { pixText(ch, x, 16, [AR.mag, AR.cyan, AR.yel][(i + Math.floor(t * 8)) % 3], 2); x += (glyphW(ch) + 1) * 2; });
      }
      pixText("+1 SIAKAP", 90, 32, AR.yel);
      if (!frozen) {
        const k = Math.floor(t / 0.45);
        if (k !== st.fw) {
          st.fw = k;
          const x = rnd(80, 150), y = rnd(52, 76), col = [AR.mag, AR.cyan, AR.yel][k % 3];
          for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; emit(st, { x, y, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, g: 40, drag: 2, life: 0.8, col }); }
        }
      }
    },
    boom(t, q, st, dt, show) {
      st.score = 10000;
      const fc = { x: this.man.x + 7, y: this.man.ground - 26 };
      const sh = q < 0.2 ? (q / 0.2) * 2 : Math.max(0, 1 - (q - 0.2) / 0.3) * 7;
      g.setTransform(1, 0, 0, 1, Math.round(rnd(-1, 1) * sh), Math.round(rnd(-1, 1) * sh));
      if (q < 0.2) show();
      else {
        this.bg(L + R + S + t);
        if (!st.ex) {
          st.ex = true;
          const cols = [AR.mag, AR.cyan, AR.yel, "#ffffff"];
          for (let i = 0; i < 60; i++) { const a = rnd(0, Math.PI * 2), v = rnd(40, 170); emit(st, { x: fc.x, y: fc.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 100, drag: 0.8, life: 1.6, size: Math.random() < 0.5 ? 3 : 4, col: cols[i % 4] }); }
        }
        const k = (q - 0.2) * B;
        if (k < 0.5) (ring(fc.x, fc.y, k * 200, AR.yel), ring(fc.x, fc.y, k * 130, AR.mag));
        if (q < 0.55) { if (Math.floor(t * 8) % 2 === 0) { const m = ("STAGE " + VER()); pixText(m, Math.round(80 - pixW(m, 2) / 2), 46, AR.yel, 2); } }
        else newWindow({ bg: "#120a26", border: AR.mag, bar: "#1d0f3d", title: AR.cyan, close: AR.mag, text: AR.cyan, accent: AR.yel, fish: arFish }, easeOutBack(clamp((q - 0.55) / 0.28)));
      }
      stepParts(st, dt);
      g.setTransform(1, 0, 0, 1, 0, 0);
      const fl = 1 - (q - 0.2) / 0.1;
      if (q >= 0.2 && fl > 0) px(0, 0, W, H, `rgba(255,61,242,${fl * 0.8})`);
    },
    post(t, st) {
      pixText(`SCORE ${String(st.score || 0).padStart(5, "0")}`, 3, 2, AR.yel);
      pixText((VER()), W - 3 - pixW((VER())), 2, AR.cyan);
    },
  };

  
export const designs = { pocket, ink, term, sunset, ice, arcade };
export function run(d, ctx, t, dt, st, now) {
  g = ctx; clock = now;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  return drawDesign(d, st, t, dt);
}
