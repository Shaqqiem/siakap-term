// Generated from the approved update-animation previews, then adjusted by hand
// where noted. Plain JavaScript (drawing code), typed by the .d.ts next to it.
/* eslint-disable */
export const CTL = { loading: null, prog: null, version: "" };
const VER = () => CTL.version || "0.10.0";

  const W = 192, H = 120;
  let g, clock = 0, speed = 1;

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
  const GOLD = { B: "#b07a12", S: "#f2c94c", L: "#fff2b0", F: "#d99a1e", T: "#e0a82e", E: "#ff4d4d", P: "#1b1b1b" };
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
  const MANPAL = { Y: "#e2c27a", y: "#a9863f", X: "#1a1a1a", K: "#dca170", k: "#b47a4c", M: "#b47a4c", G: "#ffffff", J: "#5aa9e6", j: "#3a78ad", D: "#34425e", d: "#222c40", O: "#4a3424" };
  const SLEEVE = "#4f97d1", SKIN = "#dca170";

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutBack = (t) => (t <= 0 ? 0 : 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2));
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function seeded(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(",")})`; };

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
  const solid = (c) => Object.fromEntries("BSLFTEP".split("").map((k) => [k, c]));
  function man(x, y, lean, grin) {
    sprite(MAN, grin ? { ...MANPAL, M: MANPAL.G } : MANPAL, x, y, { shift: (r) => (r <= 7 ? lean : r <= 13 ? Math.round(lean / 2) : 0) });
    return { x: x + 7 + Math.round(lean / 2), y: y + 9 };
  }
  function arm(a, b) {
    const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
    for (let i = 0; i <= n; i++) { const t = i / n; px(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 2, 2, t < 0.5 ? SLEEVE : SKIN); }
  }
  function rod(h, ang, bend, len) {
    let x = h.x, y = h.y;
    for (let i = 0; i <= len; i++) {
      const t = i / len, a = ang + bend * 1.6 * t * t;
      px(x, y, i < 5 ? 2 : 1, i < 5 ? 2 : 1, i > len - 3 ? "#d94c3a" : "#9b7444");
      x += Math.cos(a); y += Math.sin(a);
    }
    return { x, y };
  }
  /** The fisherman with his rod; returns the rod tip. */
  function fisher(mx, ground, lean, ang, bend) {
    const s = man(mx, ground - 20, lean, false);
    const back = { x: s.x + 1, y: s.y + 4 }, front = { x: back.x + Math.cos(ang) * 8, y: back.y + Math.sin(ang) * 8 };
    arm(s, back); arm({ x: s.x + 1, y: s.y }, front);
    const tip = rod(back, ang, bend, 34);
    px(back.x, back.y, 2, 2, SKIN); px(front.x, front.y, 2, 2, SKIN);
    return tip;
  }
  /** Arms up, the catch held over his head. */
  function holder(mx, ground, hop, pal, wag) {
    const my = ground - 20 - hop;
    man(mx, my, 0, true);
    const lh = { x: mx + 1, y: my - 2 }, rh = { x: mx + 13, y: my - 2 };
    arm({ x: mx + 4, y: my + 9 }, lh); arm({ x: mx + 10, y: my + 9 }, rh);
    sprite(FISH, pal, mx - 4, my - 11, { flip: true, wag });
    px(lh.x, lh.y, 2, 2, SKIN); px(rh.x, rh.y, 2, 2, SKIN);
    return { x: mx + 7, y: my - 6 };
  }
  function pline(a, b, c) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let i = 0; i <= n; i++) px(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, 1, 1, c);
  }
  function circleFill(cx, cy, r, c) { for (let dy = -r; dy <= r; dy++) { const w = Math.round(Math.sqrt(r * r - dy * dy)); px(cx - w, cy + dy, 2 * w + 1, 1, c); } }
  function ring(cx, cy, r, c, step = 2) { for (let a = 0; a < Math.PI * 2; a += step / Math.max(r, 3)) px(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2, c); }
  function glow(x, y, r, rgb, a) {
    if (r <= 0 || a <= 0) return;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.globalCompositeOperation = "lighter"; g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.globalCompositeOperation = "source-over";
  }
  function rays(x, y, n, len, spin, rgb, a) {
    g.globalCompositeOperation = "lighter";
    g.fillStyle = `rgba(${rgb},${a})`;
    for (let i = 0; i < n; i++) {
      const an = (i / n) * Math.PI * 2 + spin;
      g.beginPath(); g.moveTo(x, y);
      g.lineTo(x + Math.cos(an - 0.07) * len, y + Math.sin(an - 0.07) * len);
      g.lineTo(x + Math.cos(an + 0.07) * len, y + Math.sin(an + 0.07) * len);
      g.fill();
    }
    g.globalCompositeOperation = "source-over";
  }

  const FONT = {
    A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111",
    F: "111100110100100", G: "011100101101011", H: "101101111101101", I: "111010010010111", J: "001001001101010",
    K: "101110100110101", L: "100100100100111", M: "101111111101101", N: "110101101101101", O: "010101101101010",
    P: "110101110100100", Q: "010101101110011", R: "110101110101101", S: "111100111001111", T: "111010010010010",
    U: "101101101101111", V: "101101101101010", W: "101101111111101", X: "101101010101101", Y: "101101010010010",
    Z: "111001010100111", 0: "111101101101111", 1: "010110010010111", 2: "110001010100111", 3: "110001010001110",
    4: "101101111001001", 5: "111100110001110", 6: "011100111101111", 7: "111001010010010", 8: "111101111101111",
    9: "111101111001110", ".": "000000000000010", "!": "010010010000010", ":": "000010000010000", "-": "000000111000000",
    ">": "100010001010100", "%": "101001010100101", " ": "000000000000000",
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
  /** Text with a drop shadow and a bright band sweeping across it. */
  function shinyText(t, y, s, col, shadow, time) {
    const x = Math.round(W / 2 - pixW(t, s) / 2);
    pixText(t, x + 1, y + 1, shadow, s);
    pixText(t, x, y, col, s);
    const band = ((time * 110) % (W + 60)) - 30;
    g.save(); g.beginPath(); g.moveTo(band, 0); g.lineTo(band + 10, 0); g.lineTo(band + 4, H); g.lineTo(band - 6, H); g.clip();
    pixText(t, x, y, "#ffffff", s); g.restore();
  }

  function emit(st, o) { st.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, drag: 0, life: 1, size: 1, col: "#fff" }, o)); }
  function stepParts(st, dt, offY = 0, draw = true) {
    for (const p of st.parts) { p.vx *= 1 - p.drag * dt; p.vy = p.vy * (1 - p.drag * dt) + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    st.parts = st.parts.filter((p) => p.life > 0);
    if (!draw) return;
    for (const p of st.parts) {
      const y = p.y - offY;
      if (p.coin) { const w = Math.sin(clock * 10 + p.ph) > 0 ? 3 : 1; px(p.x, y, w, 3, "#e8a92a"); px(p.x, y, w, 1, "#fff3b0"); }
      else if (p.glow) { px(p.x, y, p.size, p.size, p.col); glow(p.x, y, 4, p.glow, 0.35 * clamp(p.life)); }
      else px(p.x, y, p.size, p.size, p.col);
    }
  }

  function newWindow(P, sx, sy = sx, alpha = 1) {
    if (sx <= 0 || sy <= 0) return;
    g.globalAlpha = alpha;
    g.setTransform(sx, 0, 0, sy, 96 - 96 * sx, 60 - 60 * sy);
    px(20, 14, 152, 92, P.border); px(21, 15, 150, 90, P.bg); px(21, 15, 150, 8, P.bar);
    pixText("SIAKAP", 25, 17, P.title);
    px(152, 19, 3, 1, P.title); px(158, 17, 3, 3, P.title); px(164, 17, 3, 3, P.close);
    sprite(FISH, P.fish, 74, 32, { s: 2, wag: Math.round(Math.sin(clock * 8)) });
    const m = ("SIAKAP " + VER());
    pixText(m, Math.round(96 - pixW(m) / 2), 62, P.text);
    pixText(">", 26, 94, P.accent);
    if (Math.floor(clock * 2.5) % 2 === 0) px(31, 94, 3, 5, P.text);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
  }

  // =====================================================================
  // 7. ABYSS: deep sea glow, the camera rides the catch up to the surface.
  // =====================================================================
  const abyss = (() => {
    const T_L = 5.5, T_C = 3.6, T_S = 2.6, T_B = 2.6, TOTAL = T_L + T_C + T_S + T_B + 1.4;
    const SURF = 60, DEEP = 300, X0 = 28, X1 = 172;
    const barY = (x) => 262 + Math.round(Math.sin(x * 0.07) * 3);
    const r = seeded(3);
    const motes = Array.from({ length: 70 }, (_, i) => ({ x: r() * W, y: r() * DEEP, f: i % 3 ? 1 : 0.6, s: i % 9 ? 1 : 2, ph: r() * 6 }));
    const jellies = [[36, 150], [150, 188], [92, 118], [168, 236], [16, 222], [120, 140]].map(([x, y], i) => ({ x, y, ph: i * 1.3 }));
    const school = Array.from({ length: 24 }, (_, i) => ({ a: i * 0.26, r: 6 + ((i * 7) % 16), sp: 1 + (i % 3) * 0.3 }));
    const stars = Array.from({ length: 24 }, () => ({ x: r() * W, y: r() * 40, ph: r() * 6 }));
    const JELLY = ["..aaa..", ".aaaaa.", "abaaaba", "aaaaaaa", "a.a.a.a", "a.a.a..", ".a..a.."];
    const GLOWFISH = { ...FISHCOL, L: "#f4fbff", S: "#cfe7f5", E: "#7ff6ff" };
    // Where the window's pixels are, so the light can build it.
    const targets = [];
    for (let x = 20; x < 172; x += 2) targets.push([x, 14], [x, 105], [x, 22]);
    for (let y = 14; y < 106; y += 2) targets.push([20, y], [171, y]);
    FISH.forEach((row, ri) => [...row].forEach((k, ci) => k !== "." && targets.push([74 + ci * 2, 32 + ri * 2])));
    const tr = seeded(9);
    const builders = targets.map(([x, y]) => ({ x, y, d: tr() * 0.35, a: tr() * Math.PI * 2, rr: tr() * 6 }));

    function scene(t, camY, st, opts = {}) {
      const sy = (y) => y - camY;
      // Sky and the setting sun.
      if (camY < SURF) {
        const sk = g.createLinearGradient(0, sy(0), 0, sy(SURF));
        sk.addColorStop(0, "#160f38"); sk.addColorStop(0.6, "#6b3368"); sk.addColorStop(1, "#ff9a5a");
        g.fillStyle = sk; g.fillRect(0, sy(0), W, SURF);
        const sa = opts.stars || 0;
        for (const s of stars) if (Math.sin(t * 2 + s.ph) > -0.3) px(s.x, sy(s.y), 1, 1, `rgba(255,255,255,${0.8 * sa})`);
        g.save(); g.beginPath(); g.rect(0, sy(0), W, SURF); g.clip();
        glow(142, sy(SURF - 4), 46, "255,160,90", 0.5);
        for (let y = -16; y < 0; y++) { if (y > -8 && y % 3 === 0) continue; const w = Math.round(Math.sqrt(256 - y * y)); px(142 - w, sy(SURF + y), 2 * w, 1, y < -8 ? "#ffe08f" : "#ffad5a"); }
        g.restore();
      }
      // Water, getting darker with depth.
      const wg = g.createLinearGradient(0, sy(SURF), 0, sy(DEEP));
      wg.addColorStop(0, "#1f6f98"); wg.addColorStop(0.35, "#0b3150"); wg.addColorStop(1, "#02070f");
      g.fillStyle = wg; g.fillRect(0, sy(SURF), W, DEEP - SURF + 40);
      // Light from above.
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < 6; i++) {
        const x = 20 + i * 32 + Math.sin(t * 0.6 + i) * 8, top = sy(SURF);
        const gr = g.createLinearGradient(0, top, 0, top + 170);
        gr.addColorStop(0, "rgba(140,210,255,.14)"); gr.addColorStop(1, "rgba(140,210,255,0)");
        g.fillStyle = gr; g.beginPath(); g.moveTo(x, top); g.lineTo(x + 8, top); g.lineTo(x + 30, top + 170); g.lineTo(x + 6, top + 170); g.fill();
      }
      g.globalCompositeOperation = "source-over";
      // A whale far behind.
      if (opts.whale) {
        const wx = 230 - ((t % 8) / 8) * 330, wy = sy(226) + camY * 0.15;
        g.fillStyle = "#0a1d33";
        for (let dx = 0; dx < 74; dx++) { const h = Math.round(Math.sin((dx / 74) * Math.PI) * 10 + (dx < 20 ? (20 - dx) * 0.2 : 0)); g.fillRect(Math.round(wx + dx), Math.round(wy - h), 1, h * 2 - 3); }
        const tf = Math.sin(t * 1.5) * 3;
        g.fillRect(Math.round(wx + 74), Math.round(wy - 2 + tf / 2), 6, 3); g.fillRect(Math.round(wx + 79), Math.round(wy - 7 + tf), 3, 14);
        px(wx + 10, wy - 3, 1, 1, "#2f6a9a");
      }
      // Drifting motes.
      for (const m of motes) {
        const y = ((((m.y - camY * m.f + t * 3) % DEEP) + DEEP) % DEEP) - 20;
        if (y > -2 && y < H) px(m.x + Math.sin(t + m.ph) * 2, y, m.s, m.s, `rgba(170,230,255,${0.25 + 0.25 * Math.sin(t * 2 + m.ph)})`);
      }
      // Jellyfish.
      for (const j of jellies) {
        const y = sy(j.y) + Math.sin(t * 1.4 + j.ph) * 4, pulse = 0.5 + 0.5 * Math.sin(t * 3 + j.ph);
        if (y < -12 || y > H + 12) continue;
        glow(j.x + 3, y + 2, 12, "190,120,255", 0.3 + 0.2 * pulse);
        sprite(JELLY, { a: "#c69bff", b: "#ffffff" }, j.x, y);
      }
      // A school of small fish.
      const sc = { x: 70 + Math.sin(t * 0.5) * 30, y: sy(150) };
      for (const f of school) { const a = f.a + t * f.sp; px(sc.x + Math.cos(a) * f.r * 1.6, sc.y + Math.sin(a) * f.r * 0.6, 2, 1, "#9fd8f0"); }
      // Surface.
      const s0 = sy(SURF);
      if (s0 > -2 && s0 < H + 2) {
        for (let x = 0; x < W; x += 3) px(x, s0 + Math.round(Math.sin(t * 3 + x * 0.25)), 2, 1, "rgba(220,245,255,.8)");
      }
    }
    function boat(t, camY) {
      const y = SURF - camY;
      if (y < -40 || y > H + 10) return;
      for (let r = 0; r < 6; r++) px(8 + r * 1.3, y - 6 + r, 54 - r * 2.6, 1, r === 0 ? "#b07c4a" : r === 1 ? "#c4452f" : "#4e301b");
      px(58, y - 9, 2, 3, "#b07c4a"); px(60, y - 11, 2, 2, "#b07c4a"); px(8, y - 8, 2, 2, "#b07c4a");
    }

    function draw(t, dt, st) {
      let cap;
      const MX = 24, GROUND = SURF - 6;
      if (CTL.loading ?? t < T_L) {
        const camY = 180, prog = (CTL.prog ?? clamp(ease(t / T_L))), head = X0 + (X1 - X0) * prog;
        scene(t, camY, st, { whale: true });
        // The swimming siakap.
        const lap = (t * 0.18) % 2, dir = lap < 1 ? 1 : -1, sx = dir === 1 ? -24 + (lap % 1) * (W + 26) : W + 2 - (lap % 1) * (W + 26);
        sprite(FISH, GLOWFISH, sx, 208 - camY + Math.sin(t * 2) * 2, { flip: dir < 0, wag: Math.round(Math.sin(t * 9)) });
        // The line from far above, with a glowing lure at the end.
        pline({ x: 176, y: 0 }, { x: 176, y: barY(176) - camY }, "rgba(220,240,255,.5)");
        glow(176, barY(176) - camY + 2, 9, "120,255,240", 0.6 + 0.3 * Math.sin(t * 6));
        px(175, barY(176) - camY + 1, 3, 3, "#bffff6");
        // The plankton line, eaten as it installs.
        for (let x = X0; x <= X1; x += 3) {
          if (x <= head) continue;
          const y = barY(x) - camY, tw = 0.6 + 0.4 * Math.sin(t * 5 + x);
          px(x, y, 1, 1, `rgba(150,255,235,${tw})`);
          if (x % 9 === 0) glow(x, y, 4, "90,255,220", 0.25 * tw);
        }
        if (Math.floor(t * 8) % 2 === 0 && Math.random() < 0.6) for (let i = 0; i < 3; i++) emit(st, { x: head + 1, y: barY(head), vx: rnd(-14, 14), vy: rnd(-14, 8), drag: 3, life: 0.5, col: "#b4fff0", glow: "90,255,220" });
        const fy = barY(head) - camY;
        glow(head - 8, fy, 18, "120,220,255", 0.35);
        sprite(FISH, GLOWFISH, head - 21, fy - 5, { wag: Math.round(Math.sin(t * 12)), mouthOpen: Math.floor(t * 8) % 2 === 0 });
        stepParts(st, dt, camY);
        const pct = `${Math.round(prog * 100)}%`;
        pixText(pct, W - 6 - pixW(pct), H - 9, "#bffff6");
        cap = `Installing your new Siakap… ${Math.round(prog * 100)}%`;
      } else if (t < T_L + T_C) {
        const k = t - T_L;
        let fish, flip = false, slow = 1;
        if (k < 0.5) fish = { x: 176, y: barY(176) };
        else if (k < 2.6) { const u = ease((k - 0.5) / 2.1); fish = { x: lerp(176, 118, u), y: lerp(barY(176), SURF + 6, u) }; }
        else {
          const kk = (k - 2.6) / 1.0, u = kk < 0.45 ? 0.22 * (kk / 0.45) : 0.22 + 0.78 * ((kk - 0.45) / 0.55);
          slow = kk < 0.45 ? 0.25 : 1;
          const to = { x: MX - 3, y: GROUND - 26 };
          fish = { x: lerp(118, to.x, u), y: lerp(SURF + 6, to.y, u) - 44 * 4 * u * (1 - u) };
          flip = true;
          if (!st.breach) { st.breach = true; for (let i = 0; i < 50; i++) emit(st, { x: 118 + rnd(-4, 22), y: SURF, vx: rnd(-50, 50), vy: -rnd(40, 130), g: 230, life: rnd(0.8, 1.4), col: i % 3 ? "#dff6ff" : "#8fd3f5" }); }
        }
        const camY = clamp(fish.y - 70, 0, 180);
        scene(t, camY, st, { whale: false });
        boat(t, camY);
        const pulling = k >= 0.5;
        const tip = fisher(MX, GROUND - camY, pulling ? -3 : 0, pulling ? -1.3 : -0.9, pulling && k < 2.6 ? 0.9 : 0.2);
        const mouth = { x: flip ? fish.x : fish.x + 20, y: fish.y - camY };
        pline(tip, mouth, "rgba(230,240,255,.75)");
        glow(fish.x + 10, fish.y - camY, 20, "120,220,255", 0.45);
        sprite(FISH, GLOWFISH, flip ? fish.x - 1 : fish.x - 1, fish.y - camY - 5, { flip, wag: Math.round(Math.sin(t * 30)) });
        if (k < 0.5 && k > 0.12) { const kk = (k - 0.12) / 0.38; ring(178, barY(176) - camY, kk * 30, `rgba(150,255,240,${1 - kk})`); }
        if (k > 0.5 && k < 2.6 && Math.random() < 0.8) emit(st, { x: fish.x + rnd(0, 22), y: fish.y + rnd(4, 10), vx: rnd(-6, 6), vy: rnd(20, 50), life: 0.7, col: "rgba(200,240,255,.8)" });
        stepParts(st, dt * slow, camY);
        if (slow < 1) px(0, 0, W, H, "rgba(255,255,255,.08)");
        cap = k < 0.5 ? "Installed! Something bit the lure…" : k < 2.6 ? "Reeling it up from the deep…" : "Got it!";
      } else if (t < T_L + T_C + T_S) {
        const k = t - T_L - T_C;
        scene(t, 0, st, { stars: clamp(k / 1.2) });
        boat(t, 0);
        const hop = k < 0.6 ? Math.round(Math.abs(Math.sin(k * Math.PI * 2.5)) * 2) : 0;
        const c = holder(MX, GROUND, hop, GLOWFISH, Math.round(Math.sin(t * 9)));
        glow(c.x, c.y, 26 + Math.sin(t * 4) * 4, "140,230,255", 0.45);
        for (let i = 0; i < 7; i++) { const a = t * 1.6 + i * 0.9, v = Math.sin(t * 5 + i); if (v > 0.3) px(c.x + Math.cos(a) * 20, c.y + Math.sin(a) * 12, 1, 1, "#e6fbff"); }
        stepParts(st, dt, 0);
        if (k > 0.3) shinyText(("SIAKAP " + VER()), 8, 2, "#bff4ff", "#160f38", k);
        cap = "What a catch!";
      } else {
        const k = Math.min(T_B, t - T_L - T_C - T_S);
        const MXc = MX + 7, start = { x: MXc, y: GROUND - 26 }, mid = { x: 96, y: 48 };
        if (k < 0.9) {
          scene(t, 0, st, { stars: 1 });
          boat(t, 0);
          const u = ease(clamp(k / 0.6)), c = { x: lerp(start.x, mid.x, u), y: lerp(start.y, mid.y, u) };
          man(MX, GROUND - 20, 0, true);
          rays(c.x, c.y, 14, 30 + k * 160, k * 1.4, "200,245,255", 0.18 + 0.3 * clamp(k / 0.6));
          glow(c.x, c.y, 20 + k * 70, "160,235,255", 0.6);
          sprite(FISH, GLOWFISH, c.x - 11, c.y - 5, { flip: true, wag: Math.round(Math.sin(t * 20)) });
          if (k > 0.55) px(0, 0, W, H, `rgba(240,252,255,${clamp((k - 0.55) / 0.35)})`);
        } else {
          px(0, 0, W, H, "#060d16");
          const kk = (k - 0.9) / 1.1;
          if (kk < 1) {
            for (const b of builders) {
              const e = easeOut(clamp((kk * 1.35 - b.d) / 1));
              const sx = mid.x + Math.cos(b.a) * b.rr, sy2 = mid.y + Math.sin(b.a) * b.rr;
              const x = lerp(sx, b.x, e) + Math.sin(b.a + t * 6) * (1 - e) * 6, y = lerp(sy2, b.y, e);
              px(x, y, 2, 2, e > 0.98 ? "#e6fbff" : "#7fe9ff");
            }
            glow(96, 60, 60 * (1 - kk) + 10, "120,230,255", 0.35 * (1 - kk));
          }
          if (kk > 0.75) newWindow({ bg: "#0b1622", border: "#7fe9ff", bar: "#10263a", title: "#bff4ff", close: "#ff8a7a", text: "#e6fbff", accent: "#7fe9ff", fish: GLOWFISH }, 1, 1, clamp((kk - 0.75) / 0.25));
          if (kk > 1) glow(96, 60, 90, "120,230,255", 0.12 + 0.06 * Math.sin(t * 3));
          const fl = 1 - (k - 0.9) / 0.3;
          if (fl > 0) px(0, 0, W, H, `rgba(240,252,255,${fl})`);
        }
        cap = k < 0.9 ? "Boom!" : ("Opening Siakap " + VER() + "…");
      }
      return cap;
    }
    return {
      name: "Abyss",
      desc: "Starts in the deep dark: glowing jellyfish, a whale gliding past, and a line of glowing plankton the siakap eats. When it bites, the camera rides it all the way up to the surface. It breaches in slow motion against the sunset and lands in his hands. For the boom it bursts into light, and that light builds the new window pixel by pixel.",
      TOTAL, draw,
    };
  })();

  // =====================================================================
  // 8. STORM: a golden legend, lightning, then the storm clears.
  // =====================================================================
  const storm = (() => {
    const T_L = 5.5, T_C = 4.0, T_S = 2.8, T_B = 2.6, TOTAL = T_L + T_C + T_S + T_B + 1.4;
    const SEA = 66, UND = 86;
    const r = seeded(11);
    const rain = Array.from({ length: 150 }, () => ({ x: r() * (W + 60), y: r() * H, l: 3 + Math.floor(r() * 4), v: 160 + r() * 90 }));
    const clouds = Array.from({ length: 18 }, (_, i) => ({ x: (i / 18) * (W + 40) - 20 + r() * 10, y: 4 + r() * 22, rr: 8 + r() * 10, c: r() < 0.5 ? "#161c29" : "#1e2636" }));
    const STRIKES = [1.0, 2.7, 4.3];
    const bolts = STRIKES.map((_, i) => { const br = seeded(40 + i); let x = 40 + br() * 120; const pts = [{ x, y: 18 }]; for (let y = 18; y < SEA; y += 5) { x += (br() - 0.5) * 14; pts.push({ x, y: y + 5 }); } return pts; });
    const RAINBOW = ["#ff5a5a", "#ffa94d", "#ffe066", "#69db7c", "#4dabf7", "#9775fa"];
    const off = document.createElement("canvas"); off.width = 90; off.height = 70;
    const og = off.getContext("2d");
    const waveY = (x, t, a) => SEA + (Math.sin(x * 0.05 + t * 1.6) * 4 + Math.sin(x * 0.13 - t * 2.3) * 2) * a;
    const BX = 50;

    function sky(t, cl, flash) {
      const sk = g.createLinearGradient(0, 0, 0, SEA);
      sk.addColorStop(0, mix("#06080f", "#3a5c9e", cl)); sk.addColorStop(1, mix("#1a2130", "#ffb36b", cl));
      g.fillStyle = sk; g.fillRect(0, 0, W, SEA);
      if (cl > 0) {
        glow(96, SEA - 2, 70, "255,190,110", 0.55 * cl);
        circleFill(96, SEA, Math.round(13 * cl), "#ffe39a");
        g.globalCompositeOperation = "lighter";
        for (let i = 0; i < 9; i++) {
          const a = Math.PI + 0.25 + (i / 8) * (Math.PI - 0.5);
          g.fillStyle = `rgba(255,220,150,${0.1 * cl})`;
          g.beginPath(); g.moveTo(96, SEA); g.lineTo(96 + Math.cos(a - 0.05) * 140, SEA + Math.sin(a - 0.05) * 140); g.lineTo(96 + Math.cos(a + 0.05) * 140, SEA + Math.sin(a + 0.05) * 140); g.fill();
        }
        g.globalCompositeOperation = "source-over";
        RAINBOW.forEach((c, i) => {
          const rr = 74 - i * 2;
          g.globalAlpha = 0.65 * clamp((cl - 0.3) / 0.7);
          for (let a = Math.PI; a <= Math.PI * 2; a += 0.012) { const y = SEA + 8 + Math.sin(a) * rr; if (y < SEA) px(96 + Math.cos(a) * rr * 1.2, y, 2, 2, c); }
          g.globalAlpha = 1;
        });
      }
      for (const c of clouds) {
        const part = Math.sign(c.x - 96 || 1) * cl * 120;
        circleFill(c.x + part + Math.sin(t * 0.3 + c.y) * 3, c.y, Math.round(c.rr), flash > 0.3 ? "#5a6680" : c.c);
      }
    }
    function sea(t, amp, cl) {
      const back = mix("#10283a", "#3f6f9a", cl), front = mix("#0c2231", "#2f5f8f", cl);
      for (let x = 0; x < W; x++) { const y = Math.round(SEA - 3 + Math.sin(x * 0.08 + t) * 2 * amp); px(x, y, 1, UND - y, back); }
      for (let x = 0; x < W; x++) {
        const y = Math.round(waveY(x, t, amp));
        px(x, y, 1, UND - y + 1, front);
        if (Math.sin(x * 0.05 + t * 1.6) > 0.75) px(x, y, 1, 1, cl > 0.5 ? "#fff1d6" : "#a9c3cf");
      }
      const ug = g.createLinearGradient(0, UND, 0, H);
      ug.addColorStop(0, mix("#081a26", "#1d4a75", cl)); ug.addColorStop(1, mix("#02080d", "#0d2a4a", cl));
      g.fillStyle = ug; g.fillRect(0, UND, W, H - UND);
      for (let x = 0; x < W; x += 2) px(x, UND, 1, 1, "rgba(160,200,220,.25)");
    }
    function rainFx(t, dt, a) {
      if (a <= 0) return;
      g.fillStyle = `rgba(170,195,225,${0.55 * a})`;
      for (const d of rain) {
        d.y += d.v * dt; d.x -= d.v * dt * 0.35;
        if (d.y > H) ((d.y -= H + 10), (d.x = Math.random() * (W + 60)));
        if (d.x < -10) d.x += W + 60;
        for (let i = 0; i < d.l; i++) g.fillRect(Math.round(d.x + i * 0.35), Math.round(d.y - i), 1, 1);
      }
    }
    function bolt(pts, a, target) {
      const p = target ? [...pts.slice(0, -1), target] : pts;
      for (let i = 0; i < p.length - 1; i++) { pline(p[i], p[i + 1], `rgba(255,255,255,${a})`); pline({ x: p[i].x + 1, y: p[i].y }, { x: p[i + 1].x + 1, y: p[i + 1].y }, `rgba(190,210,255,${a * 0.7})`); }
      glow(p[p.length - 1].x, p[p.length - 1].y, 24, "200,220,255", 0.5 * a);
    }
    /** Draw the boat and him into the small canvas, then tip it with the waves. Returns a converter to screen coords. */
    function boatGroup(t, amp, paint) {
      const prev = g; g = og; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 90, 70);
      for (let r = 0; r < 7; r++) px(14 + r * 1.3, 50 + r, 62 - r * 2.6, 1, r === 0 ? "#b07c4a" : r === 1 ? "#c4452f" : r < 4 ? "#6b4428" : "#4e301b");
      px(73, 47, 2, 3, "#b07c4a"); px(75, 45, 2, 2, "#b07c4a"); px(14, 47, 2, 3, "#b07c4a");
      const out = paint();
      g = prev;
      const by = waveY(BX, t, amp) - 4, ang = Math.atan2(waveY(BX + 20, t, amp) - waveY(BX - 20, t, amp), 40) * 0.9;
      g.save(); g.translate(BX, by); g.rotate(ang); g.drawImage(off, -45, -54); g.restore();
      const toScreen = (p) => ({ x: BX + (p.x - 45) * Math.cos(ang) - (p.y - 54) * Math.sin(ang), y: by + (p.x - 45) * Math.sin(ang) + (p.y - 54) * Math.cos(ang) });
      return { out, toScreen };
    }
    const MXo = 32, GRo = 50;

    function draw(t, dt, st) {
      let cap;
      if (CTL.loading ?? t < T_L) {
        const prog = (CTL.prog ?? clamp(ease(t / T_L))), head = 30 + (178 - 30) * prog;
        const tl = t % T_L;
        const fl = Math.max(0, ...STRIKES.map((s) => (tl >= s ? Math.exp(-(tl - s) * 9) : 0)));
        sky(t, 0, fl);
        STRIKES.forEach((s, i) => { if (tl >= s && tl < s + 0.25) bolt(bolts[i], 1 - (tl - s) / 0.25); });
        sea(t, 1, 0);
        const { out: tipO, toScreen } = boatGroup(t, 1, () => fisher(MXo, GRo, 0, -0.9, 0.15 + Math.sin(t * 2) * 0.04));
        const tip = toScreen(tipO);
        pline(tip, { x: tip.x + 2, y: waveY(tip.x, t, 1) }, "rgba(220,230,240,.6)");
        // The legend, only seen in a lightning flash.
        if (fl > 0.15) sprite(FISH, solid(`rgba(0,0,0,${0.55 * fl})`), 30 + (t * 10) % 60, UND - 2, { s: 3 });
        // The golden line, eaten.
        for (let x = Math.ceil(head); x <= 178; x += 2) px(x, 108, 1, 1, "#ffd25e");
        for (let x = Math.ceil(head) + 4; x <= 178; x += 12) glow(x, 108, 5, "255,200,80", 0.3);
        sprite(FISH, FISHCOL, -24 + ((t * 30) % (W + 30)), 92 + Math.sin(t * 2) * 2, { wag: Math.round(Math.sin(t * 9)) });
        glow(head - 10, 108, 16, "255,200,80", 0.45);
        sprite(FISH, GOLD, head - 21, 103, { wag: Math.round(Math.sin(t * 12)), mouthOpen: Math.floor(t * 8) % 2 === 0 });
        if (Math.random() < 0.5) emit(st, { x: head, y: 109, vx: rnd(-8, 8), vy: rnd(-10, 6), drag: 2, life: 0.6, col: "#ffe9a0", glow: "255,200,80" });
        stepParts(st, dt);
        rainFx(t, dt, 1);
        if (fl > 0) px(0, 0, W, H, `rgba(220,230,255,${fl * 0.55})`);
        const pct = `${Math.round(prog * 100)}%`;
        pixText(pct, W - 6 - pixW(pct), 112, "#ffe9a0");
        cap = `Installing your new Siakap… ${Math.round(prog * 100)}%`;
      } else if (t < T_L + T_C) {
        const k = t - T_L, STRIKE = 2.2, amp = 1.5;
        const fl = k >= STRIKE ? Math.exp(-(k - STRIKE) * 6) : 0;
        sky(t, 0, fl);
        sea(t, amp, 0);
        let lean = 0, ang = -1.0, bend = 0.9;
        if (k < STRIKE) { const cyc = (k % 0.55) / 0.55, pull = Math.sin(Math.min(1, cyc / 0.6) * Math.PI); lean = -Math.round(pull * 3); ang = -0.95 - pull * 0.25; bend = 0.75 + pull * 0.25; }
        else { const u = (k - STRIKE) / (T_C - STRIKE); lean = u < 0.5 ? -4 : -Math.round(4 * (1 - (u - 0.5) * 2)); ang = lerp(-1.3, -1.7, clamp(u * 3)); bend = 0.3 * (1 - u); }
        const { out: tipO, toScreen } = boatGroup(t, amp, () => fisher(MXo, GRo, lean, ang, bend));
        const tip = toScreen(tipO);
        let fish, flip = true;
        const f0 = { x: 150 + Math.sin(STRIKE * 3) * 8, y: 104 };
        if (k < STRIKE) {
          fish = { x: 150 + Math.sin(k * 3) * 8, y: 104 + Math.sin(k * 7) * 2 };
          if (Math.random() < 0.7) emit(st, { x: fish.x + rnd(0, 20), y: waveY(fish.x, t, amp), vx: rnd(-20, 20), vy: -rnd(20, 60), g: 200, life: 0.6, col: "#cfe3ee" });
        } else {
          const u = clamp((k - STRIKE) / (T_C - STRIKE - 0.1)), to = toScreen({ x: MXo - 3, y: GRo - 26 });
          fish = { x: lerp(f0.x, to.x, u), y: lerp(f0.y, to.y, u) - 52 * 4 * u * (1 - u) };
          if (!st.breach && fish.y < SEA) { st.breach = true; for (let i = 0; i < 50; i++) emit(st, { x: fish.x + rnd(0, 20), y: SEA, vx: rnd(-50, 50), vy: -rnd(40, 120), g: 220, life: rnd(0.7, 1.2), col: i % 2 ? "#e3f0f7" : "#ffe9a0" }); }
          if (Math.random() < 0.9) emit(st, { x: fish.x + rnd(4, 20), y: fish.y + rnd(0, 8), vx: rnd(-10, 10), vy: rnd(-5, 15), g: 60, life: 0.6, col: "#fff1b0", glow: "255,200,80" });
        }
        const mouth = { x: fish.x, y: fish.y };
        pline(tip, mouth, "rgba(230,235,245,.8)");
        glow(fish.x + 10, fish.y, 18, "255,200,80", fish.y > UND ? 0.4 : 0.6);
        sprite(FISH, GOLD, fish.x - 1, fish.y - 5, { flip, wag: Math.round(Math.sin(t * 28)) });
        stepParts(st, dt);
        rainFx(t, dt, 1);
        if (k >= STRIKE && k < STRIKE + 0.3) bolt(bolts[1], 1 - (k - STRIKE) / 0.3, tip);
        if (k >= STRIKE && k < STRIKE + 0.13) {
          // Impact frame: everything black on white.
          px(0, 0, W, H, "#ffffff");
          g.save(); g.filter = "brightness(0)";
          const by = waveY(BX, t, amp) - 4, a2 = Math.atan2(waveY(BX + 20, t, amp) - waveY(BX - 20, t, amp), 40) * 0.9;
          g.translate(BX, by); g.rotate(a2); g.drawImage(off, -45, -54); g.restore();
          sprite(FISH, solid("#000"), fish.x - 1, fish.y - 5, { flip });
          bolt(bolts[1], 1, tip);
          pline(tip, mouth, "#000");
        } else if (fl > 0) px(0, 0, W, H, `rgba(230,235,255,${fl * 0.6})`);
        if (k > 1.0 && k < STRIKE && Math.floor(k * 5) % 2) pixText("PULL!", 120, 30, "#ffe9a0", 2);
        cap = k < STRIKE ? "Installed! It's a big one… pull!" : "Got it!";
      } else if (t < T_L + T_C + T_S) {
        const k = t - T_L - T_C, cl = ease(clamp(k / 1.6)), amp = lerp(1.5, 0.3, cl);
        sky(t, cl, 0);
        sea(t, amp, cl);
        const hop = k < 0.6 ? Math.round(Math.abs(Math.sin(k * Math.PI * 2.5)) * 2) : 0;
        const { out: cO, toScreen } = boatGroup(t, amp, () => holder(MXo, GRo, hop, GOLD, Math.round(Math.sin(t * 9))));
        const c = toScreen(cO);
        glow(c.x, c.y, 24 + Math.sin(t * 4) * 4, "255,200,80", 0.5);
        for (let i = 0; i < 8; i++) { const a = t * 1.5 + i * 0.8, v = Math.sin(t * 5 + i); if (v > 0.2) px(c.x + Math.cos(a) * 20, c.y + Math.sin(a) * 12, 1, 1, "#fff1b0"); }
        stepParts(st, dt);
        rainFx(t, dt, 1 - cl);
        if (k > 0.9) {
          if (Math.floor(k * 4) % 2 || k > 1.6) { const m = "LEGENDARY CATCH!"; pixText(m, Math.round(W / 2 - pixW(m) / 2) + 20, 6, "#fff1b0"); }
          shinyText(("SIAKAP " + VER()), 14, 2, "#ffd25e", "#6b3a10", k);
        }
        cap = "A legendary catch!";
      } else {
        const k = Math.min(T_B, t - T_L - T_C - T_S), amp = 0.3;
        const sh = k < 0.7 ? (k / 0.7) * 2 : Math.max(0, 1 - (k - 0.7) / 0.5) * 7;
        g.setTransform(1, 0, 0, 1, Math.round(rnd(-1, 1) * sh), Math.round(rnd(-1, 1) * sh));
        sky(t, 1, 0);
        sea(t, amp, 1);
        const { out: hO, toScreen } = boatGroup(t, amp, () => { man(MXo, GRo - 20, 0, true); return { x: MXo + 7, y: GRo - 26 }; });
        const st0 = toScreen(hO), mid = { x: 96, y: 46 };
        if (k < 0.7) {
          const u = ease(clamp(k / 0.55)), c = { x: lerp(st0.x, mid.x, u), y: lerp(st0.y, mid.y, u) };
          rays(c.x, c.y, 16, 20 + k * 140, k * 2, "255,215,120", 0.12 + 0.3 * u);
          glow(c.x, c.y, 16 + k * 60, "255,200,80", 0.7);
          sprite(FISH, GOLD, c.x - 11, c.y - 5, { flip: Math.floor(k * (5 + k * 18)) % 2 === 0, wag: Math.round(Math.sin(t * 20)) });
        } else {
          if (!st.coins) {
            st.coins = true;
            for (let i = 0; i < 110; i++) { const a = rnd(0, Math.PI * 2), v = rnd(40, 170); emit(st, { x: mid.x, y: mid.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 140, drag: 0.9, life: 3, coin: true, ph: rnd(0, 6) }); }
          }
          px(-10, -10, W + 20, H + 20, "rgba(10,8,4,.8)");
          const kk = (k - 0.7);
          for (const [mul, col] of [[260, "255,225,140"], [170, "255,180,60"]]) { const al = 1 - kk / 0.6; if (al > 0) ring(mid.x, mid.y, kk * mul, `rgba(${col},${al})`); }
          newWindow({ bg: "#14110a", border: "#ffd25e", bar: "#2a2210", title: "#ffd25e", close: "#ff6b5a", text: "#fff2c0", accent: "#ffd25e", fish: GOLD }, easeOutBack(clamp((kk - 0.1) / 0.45)));
          if (kk > 0.55) glow(96, 60, 80, "255,200,80", 0.1 + 0.05 * Math.sin(t * 3));
        }
        stepParts(st, dt);
        g.setTransform(1, 0, 0, 1, 0, 0);
        const fl = 1 - (k - 0.7) / 0.35;
        if (k >= 0.7 && fl > 0) px(0, 0, W, H, `rgba(255,248,225,${fl})`);
        cap = k < 0.7 ? "Boom!" : ("Opening Siakap " + VER() + "…");
      }
      return cap;
    }
    return {
      name: "Storm",
      desc: "Night storm at sea with rain and big waves, and the boat tips with the swell. In each lightning flash you glimpse a giant shadow, and underwater a golden siakap eats a golden line. When he yanks, lightning strikes the rod for a black-and-white impact frame. Then the storm clears into a sunrise with a rainbow. For the boom the golden fish spins, glows and bursts into coins.",
      TOTAL, draw,
    };
  })();

  
export const designs = { abyss, storm };
export function run(d, ctx, t, dt, st, now) {
  g = ctx; clock = now;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  return d.draw(t, dt, st);
}
