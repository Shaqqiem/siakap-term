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
  const DEF_STYLE = { pal: MANPAL, sleeve: SLEEVE, skin: SKIN, rod: "#9b7444", tip: "#d94c3a" };
  let STYLE = DEF_STYLE;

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
    sprite(MAN, grin ? { ...STYLE.pal, M: STYLE.pal.G } : STYLE.pal, x, y, { shift: (r) => (r <= 7 ? lean : r <= 13 ? Math.round(lean / 2) : 0) });
    return { x: x + 7 + Math.round(lean / 2), y: y + 9 };
  }
  function arm(a, b) {
    const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
    for (let i = 0; i <= n; i++) { const t = i / n; px(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 2, 2, t < 0.5 ? STYLE.sleeve : STYLE.skin); }
  }
  function rod(h, ang, bend, len) {
    let x = h.x, y = h.y;
    for (let i = 0; i <= len; i++) {
      const t = i / len, a = ang + bend * 1.6 * t * t;
      px(x, y, i < 5 ? 2 : 1, i < 5 ? 2 : 1, i > len - 3 ? STYLE.tip : STYLE.rod);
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
    px(back.x, back.y, 2, 2, STYLE.skin); px(front.x, front.y, 2, 2, STYLE.skin);
    return tip;
  }
  /** Arms up, the catch held over his head. */
  function holder(mx, ground, hop, pal, wag) {
    const my = ground - 20 - hop;
    man(mx, my, 0, true);
    const lh = { x: mx + 1, y: my - 2 }, rh = { x: mx + 13, y: my - 2 };
    arm({ x: mx + 4, y: my + 9 }, lh); arm({ x: mx + 10, y: my + 9 }, rh);
    sprite(FISH, pal, mx - 4, my - 11, { flip: true, wag });
    px(lh.x, lh.y, 2, 2, STYLE.skin); px(rh.x, rh.y, 2, 2, STYLE.skin);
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

  function newWindow(P, sx, sy = sx, alpha = 1, oy = 0) {
    if (sx <= 0 || sy <= 0) return;
    g.globalAlpha = alpha;
    g.setTransform(sx, 0, 0, sy, 96 - 96 * sx, 60 - 60 * sy + oy);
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

  // Shared by 9-11: the hooked fight, then the flight into his hands.
  function catchState(k, T, hookT, from, to, arcH) {
    if (k < hookT) {
      const cyc = (k % 0.55) / 0.55, pull = Math.sin(Math.min(1, cyc / 0.6) * Math.PI);
      return { lean: -Math.round(pull * 3), ang: -0.95 - pull * 0.25, bend: 0.75 + pull * 0.25, fish: { x: from.x + Math.sin(k * 3) * 6, y: from.y + Math.sin(k * 7) * 1.5 }, flying: false, pull };
    }
    const u = clamp((k - hookT) / (T - hookT - 0.1));
    return { lean: u < 0.5 ? -4 : -Math.round(4 * (1 - (u - 0.5) * 2)), ang: lerp(-1.3, -1.7, clamp(u * 3)), bend: 0.3 * (1 - u), fish: { x: lerp(from.x, to.x, u), y: lerp(from.y, to.y, u) - arcH * 4 * u * (1 - u) }, flying: true, u };
  }
  const hopFor = (k) => (k < 0.6 ? Math.round(Math.abs(Math.sin(k * Math.PI * 2.5)) * 2) : 0);

  // =====================================================================
  // 9. KAMPUNG: river at night, lanterns light up, fireworks spell it out.
  // =====================================================================
  const kampung = (() => {
    const T_L = 5.5, T_C = 3.4, T_S = 3.0, T_B = 3.0, TOTAL = T_L + T_C + T_S + T_B + 1.4;
    const SURF = 62, MX = 72, GROUND = 58, X0 = 24, X1 = 178, BY = 100;
    const r = seeded(21);
    const stars = Array.from({ length: 40 }, () => ({ x: r() * W, y: r() * 46, ph: r() * 6 }));
    const flies = Array.from({ length: 18 }, () => ({ x: r() * 60 + (r() < 0.5 ? 0 : 100), y: 30 + r() * 26, ph: r() * 6, sp: 0.5 + r() }));
    const LCOL = [["#ff5a4a", "255,90,74"], ["#ffb347", "255,179,71"], ["#ffd25e", "255,210,94"], ["#ff7aa8", "255,122,168"]];
    const LAN = 10;
    const lanterns = Array.from({ length: LAN }, (_, i) => { const u = i / (LAN - 1); return { x: Math.round(lerp(66, 184, u)), y: Math.round(lerp(13, 17, u) + Math.sin(Math.PI * u) * 9), c: LCOL[i % 4] }; });
    const PALMS = [100, 122, 150, 172];
    const FROND = [[-6, 2], [-5, 1], [-4, 0], [-3, 0], [-2, -1], [-1, -1], [1, -1], [2, -1], [3, 0], [4, 0], [5, 1], [6, 2], [-7, 3], [7, 3], [0, -2], [-1, 1], [1, 1], [-3, 2], [3, 2]];
    let textPix = [], textFor = "";
    function makeTextPix() {
      if (textFor === VER()) return;
      textFor = VER(); textPix = [];
      const m = VER(), s = 3;
      let x = Math.round(96 - pixW(m, s) / 2);
      for (const ch of m) {
        const gl = FONT[ch], w = glyphW(ch), off = w === 1 ? 1 : 0;
        for (let rr = 0; rr < 5; rr++) for (let k = 0; k < w; k++) if (gl[rr * 3 + k + off] === "1") for (let a = 0; a < s; a++) for (let b = 0; b < s; b++) textPix.push([x + k * s + a, 30 + rr * s + b]);
        x += (w + 1) * s;
      }
    }
    const WARM = { bg: "#141026", border: "#ffcf6b", bar: "#231a3a", title: "#ffcf6b", close: "#ff5a4a", text: "#fff3c9", accent: "#ffb347", fish: FISHCOL };

    function scene(t, lit) {
      const sk = g.createLinearGradient(0, 0, 0, SURF);
      sk.addColorStop(0, "#090c26"); sk.addColorStop(1, "#2b2357");
      g.fillStyle = sk; g.fillRect(0, 0, W, SURF);
      for (const s of stars) if (Math.sin(t * 2 + s.ph) > -0.2) px(s.x, s.y, 1, 1, "rgba(255,255,255,.7)");
      glow(150, 24, 30, "255,240,200", 0.35);
      circleFill(150, 24, 10, "#fff3c9");
      px(146, 20, 3, 2, "#eadfae"); px(152, 26, 2, 2, "#eadfae"); px(151, 19, 1, 1, "#eadfae");
      // Far bank and coconut palms.
      g.fillStyle = "#0b1224";
      for (let x = 0; x < W; x++) g.fillRect(x, 54 - Math.round(Math.sin(x * 0.09) * 1.5 + 1.5), 1, 10);
      for (const p of PALMS) {
        for (let i = 0; i < 18; i++) g.fillRect(Math.round(p + Math.sin(i / 6) * 3), 53 - i, 1, 1);
        for (const [dx, dy] of FROND) g.fillRect(p + 3 + dx, 35 + dy + (Math.abs(dx) > 4 ? Math.round(Math.sin(t * 1.5 + p)) : 0), 1, 1);
      }
      // A house on stilts with a warm window.
      for (const x of [8, 20, 32, 44, 56]) px(x, 40, 2, 26, "#24160d");
      px(4, 38, 58, 3, "#5a3a24");
      px(8, 24, 48, 14, "#7a4e2e");
      for (let y = 26; y < 38; y += 3) px(8, y, 48, 1, "#6a4226");
      px(24, 27, 10, 7, "#ffcf6b"); px(28, 27, 1, 7, "#7a4e2e"); px(24, 30, 10, 1, "#7a4e2e");
      glow(29, 30, 20, "255,190,100", 0.45 + 0.08 * Math.sin(t * 9) * Math.sin(t * 4.3));
      px(42, 27, 6, 11, "#3a2414");
      for (let i = 0; i < 15; i++) { const w = 6 + i * 4.4; px(32 - w / 2, 10 + i, w, 1, i % 3 === 2 ? "#4a2e18" : "#6b4424"); }
      px(31, 7, 2, 3, "#6b4424");
      px(56, GROUND, 40, 2, "#5a3a24");
      for (const x of [62, 78, 92]) px(x, GROUND + 2, 2, 8, "#24160d");
      // The lantern string.
      pline({ x: 58, y: 12 }, lanterns[0], "#2a2018");
      for (let i = 0; i < LAN - 1; i++) pline(lanterns[i], lanterns[i + 1], "#2a2018");
      pline(lanterns[LAN - 1], { x: 192, y: 14 }, "#2a2018");
      // The river.
      const wg = g.createLinearGradient(0, SURF, 0, H);
      wg.addColorStop(0, "#14204a"); wg.addColorStop(1, "#050a1a");
      g.fillStyle = wg; g.fillRect(0, SURF, W, H - SURF);
      for (let i = 0; i < 9; i++) { const w = 14 - i; px(150 - w / 2 + Math.sin(t * 2 + i) * 2, SURF + 2 + i * 3, w, 1, `rgba(255,243,201,${0.55 - i * 0.05})`); }
      const on = Math.floor(lit * LAN + 1e-6);
      lanterns.forEach((l, i) => {
        const x = l.x + Math.sin(t * 2 + i) * 0.6, y = l.y;
        px(x, y, 1, 2, "#2a2018");
        if (i < on) {
          glow(x + 1, y + 5, 12, l.c[1], 0.55 + 0.1 * Math.sin(t * 7 + i));
          px(x - 1, y + 2, 4, 6, l.c[0]); px(x - 1, y + 2, 4, 1, "#5a2a10"); px(x - 1, y + 7, 4, 1, "#5a2a10"); px(x, y + 8, 2, 2, l.c[0]);
          for (let k = 0; k < 4; k++) px(l.x - 1 + Math.sin(t * 3 + k + i), SURF + 3 + k * 4, 3, 1, `rgba(${l.c[1]},${0.4 - k * 0.08})`);
        } else { px(x - 1, y + 2, 4, 6, "#3a3048"); px(x - 1, y + 2, 4, 1, "#241c30"); }
      });
      for (let x = 0; x < W; x += 4) px(x + Math.round(Math.sin(t * 2 + x)), SURF, 2, 1, "rgba(200,210,255,.35)");
      for (const f of flies) {
        const v = Math.sin(t * 3 * f.sp + f.ph);
        if (v > 0.2) { const x = f.x + Math.sin(t * f.sp + f.ph) * 6, y = f.y + Math.cos(t * f.sp * 1.3 + f.ph) * 4; px(x, y, 1, 1, "#e6ff8a"); glow(x, y, 4, "200,255,120", 0.35 * v); }
      }
    }
    function fireworks(st, k, dt) {
      st.rk = st.rk || [];
      const n = Math.floor(k / 0.45);
      if (n !== st.rkN) { st.rkN = n; st.rk.push({ x: rnd(104, 186), y: SURF, ty: rnd(16, 40), c: LCOL[n % 4] }); }
      for (const rk of st.rk) {
        rk.y -= 120 * dt;
        px(rk.x, rk.y, 1, 2, "#fff3c9");
        if (Math.random() < 0.8) emit(st, { x: rk.x, y: rk.y + 2, vy: rnd(5, 15), life: 0.3, col: "#ffcf6b" });
        if (rk.y <= rk.ty) {
          rk.done = true;
          for (let i = 0; i < 34; i++) { const a = (i / 34) * Math.PI * 2, v = rnd(30, 46); emit(st, { x: rk.x, y: rk.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 30, drag: 1.4, life: rnd(0.9, 1.3), col: rk.c[0], glow: rk.c[1] }); }
        }
      }
      st.rk = st.rk.filter((rk) => !rk.done);
    }

    function draw(t, dt, st) {
      let cap;
      const wag = Math.round(Math.sin(t * 9));
      if (CTL.loading ?? t < T_L) {
        const prog = (CTL.prog ?? clamp(ease(t / T_L))), head = X0 + (X1 - X0) * prog;
        scene(t, prog);
        const lap = (t * 0.18) % 2, dir = lap < 1 ? 1 : -1, sx = dir === 1 ? -24 + (lap % 1) * (W + 26) : W + 2 - (lap % 1) * (W + 26);
        sprite(FISH, FISHCOL, sx, 78 + Math.sin(t * 2) * 2, { flip: dir < 0, wag });
        const tip = fisher(MX, GROUND, 0, -0.9, 0.15 + Math.sin(t * 2) * 0.04);
        pline(tip, { x: tip.x, y: SURF }, "rgba(230,230,210,.6)");
        px(tip.x - 1, SURF - 1, 3, 2, "#ff5a4a");
        for (let x = Math.ceil(head); x <= X1; x += 2) px(x, BY, 1, 1, "#d8d0a8");
        px(X1 + 1, BY, 1, 3, "#b8b8b8"); px(X1, BY + 3, 2, 1, "#b8b8b8");
        const chomp = Math.floor(t * 8) % 2 === 0;
        sprite(FISH, FISHCOL, head - 21, BY - 5, { wag: Math.round(Math.sin(t * 12)), mouthOpen: chomp });
        if (chomp && Math.random() < 0.4) emit(st, { x: head, y: BY + 1, vy: rnd(4, 10), life: 0.7, col: "#d8d0a8" });
        stepParts(st, dt);
        const pct = `${Math.round(prog * 100)}%`;
        pixText(pct, W - 6 - pixW(pct), H - 9, "#ffd25e");
        cap = `Installing your new Siakap… ${Math.round(prog * 100)}%  (lanterns: ${Math.floor(prog * LAN + 1e-6)}/10)`;
      } else if (t < T_L + T_C) {
        const k = t - T_L, cs = catchState(k, T_C, 1.3, { x: X1, y: BY }, { x: MX - 3, y: GROUND - 26 }, 40);
        scene(t, 1);
        const tip = fisher(MX, GROUND, cs.lean, cs.ang, cs.bend);
        if (!cs.flying && Math.random() < 0.6) emit(st, { x: cs.fish.x + rnd(0, 20), y: SURF, vx: rnd(-10, 10), vy: -rnd(20, 50), g: 200, life: 0.5, col: "#c8d4ff" });
        if (cs.flying && !st.breach && cs.fish.y < SURF) { st.breach = true; for (let i = 0; i < 40; i++) emit(st, { x: cs.fish.x + rnd(0, 20), y: SURF, vx: rnd(-40, 40), vy: -rnd(40, 110), g: 220, life: rnd(0.7, 1.1), col: i % 3 ? "#dfe6ff" : "#ffcf6b" }); }
        if (cs.flying && Math.random() < 0.5) emit(st, { x: cs.fish.x + rnd(6, 20), y: cs.fish.y + rnd(0, 6), vy: rnd(0, 10), g: 60, life: 0.5, col: "#ffe9a0" });
        pline(tip, cs.fish, "rgba(230,230,210,.8)");
        sprite(FISH, FISHCOL, cs.fish.x - 1, cs.fish.y - 5, { flip: true, wag: Math.round(Math.sin(t * 28)) });
        stepParts(st, dt);
        cap = cs.flying ? "Got it!" : "Installed! Something's on the line…";
      } else if (t < T_L + T_C + T_S) {
        const k = t - T_L - T_C;
        scene(t, 1);
        fireworks(st, k, dt);
        const c = holder(MX, GROUND, hopFor(k), FISHCOL, wag);
        for (let i = 0; i < 6; i++) { const a = t * 1.6 + i, v = Math.sin(t * 5 + i * 2); if (v > 0.3) px(c.x + Math.cos(a) * 18, c.y + Math.sin(a) * 10, 1, 1, "#fff3c9"); }
        stepParts(st, dt);
        if (k > 0.3) shinyText(("SIAKAP " + VER()), 2, 2, "#ffe7a8", "#2b2357", k);
        cap = "What a catch! Fireworks over the kampung.";
      } else {
        const k = Math.min(T_B, t - T_L - T_C - T_S), top = { x: 96, y: 36 }, c0 = { x: MX + 7, y: GROUND - 26 };
        scene(t, 1);
        man(MX, GROUND - 20, 0, true);
        if (k < 0.6) {
          const u = ease(k / 0.6), p = { x: lerp(c0.x, top.x, u), y: lerp(c0.y, top.y, u) };
          glow(p.x, p.y, 14, "255,220,140", 0.6);
          sprite(FISH, FISHCOL, p.x - 11, p.y - 5, { flip: true, wag: Math.round(Math.sin(t * 24)) });
          for (let i = 0; i < 3; i++) emit(st, { x: p.x + rnd(-3, 3), y: p.y + 4, vx: rnd(-8, 8), vy: rnd(10, 30), g: 40, life: 0.6, col: i ? "#ffcf6b" : "#ffffff", glow: "255,200,100" });
        } else {
          const kk = k - 0.6;
          if (!st.big) {
            st.big = true;
            makeTextPix(); st.ts = textPix.map(([x, y]) => ({ x, y, c: LCOL[Math.floor(Math.random() * 4)], d: Math.random() * 0.15 }));
            for (let i = 0; i < 80; i++) { const a = rnd(0, Math.PI * 2), v = rnd(40, 120); emit(st, { x: top.x, y: top.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 40, drag: 1.2, life: rnd(1, 1.6), col: LCOL[i % 4][0], glow: LCOL[i % 4][1] }); }
          }
          if (kk > 1.6) {
            const e = clamp((kk - 1.6) / 0.6);
            px(0, 0, W, H, `rgba(5,5,20,${0.55 * e})`);
            newWindow(WARM, 1, 1, clamp((kk - 1.6) / 0.3), lerp(90, 0, easeOutBack(e)));
            glow(96, 60, 80, "255,200,110", 0.12 * e);
          }
          glow(96, 38, 50, "255,210,150", 0.3 * clamp(1.4 - kk));
          for (const p of st.ts) {
            const e = easeOut(clamp((kk - p.d) / 0.45));
            let x = lerp(top.x, p.x, e), y = lerp(top.y, p.y, e);
            let a = 1;
            if (kk > 1.15) { const f = kk - 1.15; y += 60 * f * f + f * 8; a = clamp(1 - f / 0.42); }
            if (a > 0) px(x, y, 1, 1, kk < 1.15 && Math.sin(t * 20 + p.x * 3 + p.y) > 0.4 ? "#ffffff" : p.c[0]);
          }
          if (kk < 0.15) px(0, 0, W, H, `rgba(255,240,210,${0.7 * (1 - kk / 0.15)})`);
        }
        stepParts(st, dt);
        cap = k < 2 ? ("Boom! Fireworks spell " + VER()) : ("Opening Siakap " + VER() + "…");
      }
      return cap;
    }
    return {
      name: "Kampung",
      desc: ("Night on a river by a stilt house, with coconut palms, a full moon and fireflies. The lanterns strung over the river light up one by one as it installs, while the siakap eats the line below. When he lands the catch, fireworks go up. For the boom he launches the siakap like a rocket, it bursts into sparks that spell " + VER() + ", and the window rises from the river like a lantern."),
      TOTAL, draw,
    };
  })();

  // =====================================================================
  // 10. WAYANG: shadow puppets behind a lamp-lit screen.
  // =====================================================================
  const wayang = (() => {
    const T_L = 5.5, T_C = 3.4, T_S = 2.8, T_B = 3.0, TOTAL = T_L + T_C + T_S + T_B + 1.4;
    const SW = 96, SH = 60, SURF = 42, MX = 12, GROUND = 36, X0 = 24, X1 = 90, BY = 52;
    const DARK = "#1a0d05";
    const stage = document.createElement("canvas"); stage.width = SW; stage.height = SH;
    const sg = stage.getContext("2d");
    const PUP = { pal: Object.fromEntries("YyXKkMGJjDdO".split("").map((k) => [k, DARK])), sleeve: DARK, skin: DARK, rod: DARK, tip: DARK };
    const SIL = solid(DARK);
    // The gunungan (the leaf-shaped puppet that opens and closes a show), drawn once.
    const gun = document.createElement("canvas"); gun.width = 84; gun.height = 100;
    {
      const gg = gun.getContext("2d");
      gg.fillStyle = DARK;
      const hwAt = (y) => { const t = y / 100; if (t < 0.86) return Math.round(40 * Math.pow(Math.sin(Math.PI * (t / 0.86) * 0.9), 0.6)); return t < 0.92 ? 18 : 12; };
      for (let y = 0; y < 100; y++) { const hw = hwAt(y); gg.fillRect(42 - hw, y, hw * 2, 1); }
      for (let y = 4; y < 84; y++) {
        const hw = hwAt(y) - 3;
        for (let x = 42 - hw; x < 42 + hw; x++) {
          const dx = Math.abs(x - 42);
          if (dx <= 1 && y > 18) continue;
          if ((x * 2 + y * 3) % 7 === 0 || (dx + (y % 12)) % 12 === 0) gg.clearRect(x, y, 1, 1);
        }
      }
      for (let y = 88; y < 98; y += 3) gg.clearRect(36, y, 12, 1);
    }
    const WARMW = { bg: "#2a1408", border: "#ffd9a0", bar: "#3a1d0b", title: "#ffd9a0", close: "#ff7a4a", text: "#ffe9c8", accent: "#ffb35c", fish: { B: "#7a3a12", S: "#e8a868", L: "#ffe2ad", F: "#a85a22", T: "#c06a2a", E: "#ffe9c8", P: DARK } };

    function punch() {
      const id = sg.getImageData(0, 0, SW, SH), d = id.data, A = (x, y) => d[(y * SW + x) * 4 + 3];
      const out = [];
      for (let y = 1; y < SH - 1; y++) for (let x = 1; x < SW - 1; x++) if (A(x, y) && A(x - 1, y) && A(x + 1, y) && A(x, y - 1) && A(x, y + 1) && (x * 2 + y * 3) % 7 === 0) out.push((y * SW + x) * 4 + 3);
      for (const i of out) d[i] = 0;
      sg.putImageData(id, 0, 0);
    }
    const stick = (x, y) => pline({ x, y }, { x: x - 2, y: SH }, DARK);
    function boatAndWaves(t) {
      for (let r = 0; r < 6; r++) px(2 + r * 1.2, GROUND + r, 40 - r * 2.4, 1, DARK);
      px(40, 33, 2, 3, DARK); px(42, 31, 2, 2, DARK); px(43, 29, 1, 2, DARK); px(41, 29, 2, 1, DARK);
      stick(24, GROUND + 5);
      const off = Math.sin(t * 1.3) * 4;
      for (let x = 0; x < SW; x++) px(x, SURF + Math.round(Math.sin((x + off) * 0.3) * 1.2), 1, 3, DARK);
      stick(34, SURF + 3); stick(76, SURF + 3);
    }
    function leaper(t) {
      const p = (t % 2.6) / 2.6;
      if (p >= 0.5) return;
      const u = p / 0.5, x = lerp(50, 80, u), y = 50 - 22 * 4 * u * (1 - u);
      sprite(FISH, SIL, x, y - 5, { wag: Math.round(Math.sin(t * 12)) });
      stick(x + 11, y + 4);
    }
    function stageBegin() { const prev = g; g = sg; STYLE = PUP; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SW, SH); return prev; }
    function stageEnd(prev) { punch(); g = prev; STYLE = DEF_STYLE; }
    function backdrop(t, flare = 0) {
      const fy = 48 + Math.sin(t * 9) * 0.6;
      const gr = g.createRadialGradient(96, fy, 4, 96, fy, 130);
      gr.addColorStop(0, mix("#ffe2ad", "#ffffff", flare)); gr.addColorStop(0.5, mix("#e08a36", "#ffd08a", flare)); gr.addColorStop(1, "#4a1d08");
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    function showStage() {
      g.imageSmoothingEnabled = true; g.globalAlpha = 0.28; g.drawImage(stage, 5, 4, W, H);
      g.globalAlpha = 1; g.imageSmoothingEnabled = false; g.drawImage(stage, 0, 0, W, H);
    }
    function theatre(t) {
      px(0, 0, W, 5, "#2a1408");
      for (let x = 0; x < W; x += 12) circleFill(x + 6, 5, 4, "#2a1408");
      px(0, 0, 4, H, "#2a1408"); px(W - 4, 0, 4, H, "#2a1408");
      px(0, 110, W, 10, "#5b6b2e"); px(0, 110, W, 1, "#7a8a40");
      for (let x = 0; x < W; x += 7) px(x, 112 + (x % 3), 5, 1, "#46561f");
      px(0, 0, W, H, `rgba(40,10,0,${0.06 + 0.06 * Math.sin(t * 13) * Math.sin(t * 7.3)})`);
    }
    function drawGun(gx, gy, sc, sx, split) {
      if (Math.abs(sx) < 0.04) return;
      g.save(); g.imageSmoothingEnabled = false;
      g.translate(gx, gy); g.scale(sx * sc, sc);
      g.drawImage(gun, 0, 0, 42, 100, -42 - split / sc, -50, 42, 100);
      g.drawImage(gun, 42, 0, 42, 100, split / sc, -50, 42, 100);
      g.restore();
    }

    function draw(t, dt, st) {
      let cap;
      if (CTL.loading ?? t < T_L) {
        const prog = (CTL.prog ?? clamp(ease(t / T_L))), head = X0 + (X1 - X0) * prog;
        const prev = stageBegin();
        leaper(t);
        const tip = fisher(MX, GROUND, 0, -0.9, 0.15 + Math.sin(t * 2) * 0.04);
        stick(MX + 9, GROUND - 10);
        boatAndWaves(t);
        pline(tip, { x: tip.x, y: SURF }, DARK);
        for (let x = Math.ceil(head); x <= X1; x += 2) px(x, BY, 1, 1, DARK);
        sprite(FISH, SIL, head - 21, BY - 5, { wag: Math.round(Math.sin(t * 12)), mouthOpen: Math.floor(t * 8) % 2 === 0 });
        stick(head - 10, BY + 4);
        stageEnd(prev);
        backdrop(t);
        showStage();
        theatre(t);
        const pct = `${Math.round(prog * 100)}%`;
        pixText(pct, W - 10 - pixW(pct), 100, DARK);
        cap = `Installing your new Siakap… ${Math.round(prog * 100)}%`;
      } else if (t < T_L + T_C) {
        const k = t - T_L, cs = catchState(k, T_C, 1.3, { x: X1 - 1, y: BY }, { x: MX - 3, y: GROUND - 26 }, 18);
        const prev = stageBegin();
        const tip = fisher(MX, GROUND, cs.lean, cs.ang, cs.bend);
        stick(MX + 9 + cs.lean, GROUND - 10);
        boatAndWaves(t);
        if (cs.flying && !st.breach && cs.fish.y < SURF) { st.breach = true; for (let i = 0; i < 18; i++) emit(st, { x: cs.fish.x + rnd(0, 18), y: SURF, vx: rnd(-25, 25), vy: -rnd(20, 60), g: 120, life: rnd(0.6, 1), col: DARK }); }
        pline(tip, cs.fish, DARK);
        sprite(FISH, SIL, cs.fish.x - 1, cs.fish.y - 5, { flip: true, wag: Math.round(Math.sin(t * 28)) });
        stick(cs.fish.x + 10, cs.fish.y + 4);
        stepParts(st, dt);
        stageEnd(prev);
        backdrop(t);
        showStage();
        theatre(t);
        cap = cs.flying ? "Got it!" : "Installed! The puppet fisherman pulls…";
      } else if (t < T_L + T_C + T_S || true) {
        const showK = t - T_L - T_C, inBoom = showK >= T_S, k = inBoom ? showK - T_S : 0;
        const kb = Math.min(T_B, k);
        const sk = inBoom ? T_S : showK;
        if (!inBoom || kb < 1.4) {
          const prev = stageBegin();
          leaper(t);
          const jig = sk < 1 ? Math.round(Math.abs(Math.sin(sk * 14))) : 0;
          holder(MX, GROUND, hopFor(sk) + jig, SIL, Math.round(Math.sin(t * 9)));
          stick(MX + 1, GROUND - 22); stick(MX + 14, GROUND - 22);
          boatAndWaves(t);
          if (!inBoom) stepParts(st, dt);
          stageEnd(prev);
        }
        if (!inBoom) {
          backdrop(t);
          showStage();
          if (sk > 0.4) {
            const m = ("SIAKAP " + VER()), x = W - 12 - pixW(m, 2);
            g.globalAlpha = 0.3; pixText(m, x + 3, 13, DARK, 2); g.globalAlpha = 1;
            pixText(m, x, 11, DARK, 2);
          }
          theatre(t);
          cap = "What a catch! The puppet shows it off.";
        } else {
          backdrop(t, clamp(kb / 1.2) * 0.85);
          if (kb < 1.4) showStage();
          let gx = 96, sc = 2.6, sx = 1, split = 0;
          if (kb < 1.0) { const u = ease(kb / 1.0); gx = lerp(250, 96, u); sc = lerp(0.6, 1.05, u); sx = Math.cos(kb * Math.PI * 3); }
          else if (kb < 1.4) { const u = ease((kb - 1) / 0.4); sc = lerp(1.05, 2.6, u); }
          else split = easeOut(clamp((kb - 1.4) / 0.7)) * 160;
          if (kb >= 1.4) { glow(96, 60, 90, "255,240,210", 0.4); newWindow(WARMW, easeOutBack(clamp((kb - 1.45) / 0.5))); }
          g.globalAlpha = 0.3; drawGun(gx + 5, 64, sc, sx, split); g.globalAlpha = 1;
          drawGun(gx, 60, sc, sx, split);
          theatre(t);
          cap = kb < 1.4 ? "Boom! The gunungan sweeps in…" : ("Opening Siakap " + VER() + "…");
        }
      }
      return cap;
    }
    return {
      name: "Wayang",
      desc: "A shadow puppet show behind a lamp-lit screen. Every figure is a cut-out silhouette on control rods, and the lamp flickers. The boat and waves are puppets too, and a siakap puppet leaps over the waves. The puppet fisherman jigs about with his catch. For the boom a gunungan, the leaf-shaped puppet that opens a show, spins in, fills the screen and parts to reveal the window.",
      TOTAL, draw,
    };
  })();

  // =====================================================================
  // 11. COSMIC: fishing off a tiny planet, a black hole, then a big bang.
  // =====================================================================
  const cosmic = (() => {
    const T_L = 5.5, T_C = 3.2, T_S = 3.0, T_B = 3.2, TOTAL = T_L + T_C + T_S + T_B + 1.4;
    const PC = { x: 36, y: 102 }, PR = 24, MX = 29, GROUND = 79;
    const r = seeded(33);
    const layers = [[50, 2, "rgba(255,255,255,.35)"], [30, 5, "rgba(200,220,255,.6)"], [14, 9, "#ffffff"]].map(([n, sp, c]) => ({ sp, c, s: Array.from({ length: n }, () => ({ x: r() * W, y: r() * H, ph: r() * 6 })) }));
    const ASTRO = { pal: { Y: "#e8eef5", y: "#aab6c4", X: "#1a1a1a", K: "#f0c49a", k: "#c99872", M: "#c99872", G: "#ffffff", J: "#e8eef5", j: "#b9c4d0", D: "#cfd8e2", d: "#9aa7b5", O: "#6b7a8c" }, sleeve: "#dfe6ee", skin: "#f0c49a", rod: "#b0b8c8", tip: "#ff6b9a" };
    const PATH = Array.from({ length: 10 }, (_, i) => ({ x: 70 + i * 12, y: Math.round(54 + (i % 2 ? -7 : 5) - i * 0.6) }));
    const segLen = PATH.slice(1).map((p, i) => Math.hypot(p.x - PATH[i].x, p.y - PATH[i].y));
    const total = segLen.reduce((a, b) => a + b, 0);
    const posAt = (d) => { for (let i = 0; i < segLen.length; i++) { if (d <= segLen[i]) { const u = d / segLen[i]; return { x: lerp(PATH[i].x, PATH[i + 1].x, u), y: lerp(PATH[i].y, PATH[i + 1].y, u), i }; } d -= segLen[i]; } return { ...PATH[PATH.length - 1], i: PATH.length - 1 }; };
    const starAt = (i) => segLen.slice(0, i).reduce((a, b) => a + b, 0);
    const END = PATH[PATH.length - 1];
    const off = document.createElement("canvas"); off.width = W; off.height = H;
    const offg = off.getContext("2d");
    const SPACEW = { bg: "#0b0a1f", border: "#9c7bff", bar: "#16133a", title: "#cfe3ff", close: "#ff6b9a", text: "#e8ecff", accent: "#6fd6ff", fish: FISHCOL };
    const BANG = ["#ff6b9a", "#9c7bff", "#6fd6ff", "#ffd25e", "#ffffff", "#7ee0b0"];

    function space(t, neb = 1) {
      px(0, 0, W, H, "#05030f");
      glow(130, 52, 64 * neb, "140,70,255", (0.22 + 0.04 * Math.sin(t)) * neb);
      glow(165, 30, 46 * neb, "50,190,255", 0.18 * neb);
      glow(105, 80, 42 * neb, "255,80,170", 0.15 * neb);
      glow(60, 22, 30 * neb, "80,255,200", 0.08 * neb);
      for (const L of layers) for (const s of L.s) { const x = (((s.x - t * L.sp) % W) + W) % W; if (Math.sin(t * 3 + s.ph) > -0.5) px(x, s.y, 1, 1, L.c); }
      // Ringed planet.
      for (let a = Math.PI; a < Math.PI * 2; a += 0.08) px(166 + Math.cos(a) * 17, 24 + Math.sin(a) * 4, 1, 1, "#d9b98a");
      circleFill(166, 24, 9, "#c98a5a"); px(158, 21, 17, 1, "#e0a878"); px(159, 26, 15, 1, "#a8683e"); px(161, 18, 6, 1, "#e8bc90");
      for (let a = 0; a < Math.PI; a += 0.08) px(166 + Math.cos(a) * 17, 24 + Math.sin(a) * 4, 1, 1, "#f0d4a4");
      // A comet now and then.
      const cu = (t % 7) / 1.6;
      if (cu < 1) { const x = lerp(-10, 200, cu), y = lerp(8, 36, cu); for (let i = 0; i < 14; i++) px(x - i * 2, y - i * 0.27, 1, 1, `rgba(200,230,255,${1 - i / 14})`); glow(x, y, 5, "200,230,255", 0.6); }
      // The little planet he stands on.
      circleFill(PC.x, PC.y, PR, "#3e3560"); circleFill(PC.x - 3, PC.y - 3, PR - 5, "#4f4580");
      circleFill(28, 96, 3, "#352d55"); circleFill(46, 108, 4, "#352d55"); circleFill(22, 110, 2, "#352d55");
      for (let a = -2.4; a < -0.6; a += 0.05) px(PC.x + Math.cos(a) * PR, PC.y + Math.sin(a) * PR, 1, 1, "#8f80d0");
      px(47, 69, 1, 12, "#cfd8e2"); px(48, 69, 7, 4, "#5aa9e6"); px(50, 70, 3, 1, "#e6ecf1");
    }
    function constellation(t, headD) {
      for (let i = 0; i < PATH.length - 1; i++) {
        const a = starAt(i), b = a + segLen[i];
        if (b <= headD) continue;
        const from = a >= headD ? PATH[i] : posAt(headD);
        pline(from, PATH[i + 1], "rgba(170,200,255,.35)");
      }
      PATH.forEach((p, i) => {
        if (starAt(i) <= headD + 1 && i < PATH.length - 1) return;
        const v = 0.7 + 0.3 * Math.sin(t * 4 + i);
        glow(p.x, p.y, 6, "255,240,180", 0.35 * v);
        px(p.x - 1, p.y, 3, 1, "#fff7c2"); px(p.x, p.y - 1, 1, 3, "#fff7c2");
      });
    }

    function draw(t, dt, st) {
      STYLE = ASTRO;
      let cap;
      const wag = Math.round(Math.sin(t * 9));
      if (CTL.loading ?? t < T_L) {
        const prog = (CTL.prog ?? clamp(ease(t / T_L))), d = total * prog, hp = posAt(d);
        space(t);
        const lap = (t * 0.16) % 2, dir = lap < 1 ? 1 : -1, sx = dir === 1 ? -24 + (lap % 1) * (W + 26) : W + 2 - (lap % 1) * (W + 26);
        sprite(FISH, FISHCOL, sx, 30 + Math.sin(t * 2) * 3, { flip: dir < 0, wag });
        if (Math.random() < 0.5) emit(st, { x: sx + (dir > 0 ? 0 : 22), y: 35 + rnd(-2, 2), vx: -dir * 6, life: 0.6, col: "#cfe3ff", glow: "180,210,255" });
        const tip = fisher(MX, GROUND, 0, -0.75, 0.1 + Math.sin(t * 2) * 0.04);
        pline(tip, END, "rgba(200,210,255,.3)");
        constellation(t, d);
        const eaten = posAt(d).i;
        if (eaten > (st.eaten ?? 0)) { st.eaten = eaten; const p = PATH[eaten]; for (let i = 0; i < 14; i++) { const a = rnd(0, Math.PI * 2), v = rnd(15, 40); emit(st, { x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2, life: 0.6, col: BANG[i % 6], glow: "255,240,200" }); } }
        glow(hp.x - 10, hp.y, 16, "150,190,255", 0.35);
        sprite(FISH, FISHCOL, hp.x - 21, hp.y - 5, { wag: Math.round(Math.sin(t * 12)), mouthOpen: Math.floor(t * 8) % 2 === 0 });
        stepParts(st, dt);
        const pct = `${Math.round(prog * 100)}%`;
        pixText(pct, W - 6 - pixW(pct), H - 9, "#cfe3ff");
        cap = `Installing your new Siakap… ${Math.round(prog * 100)}%`;
      } else if (t < T_L + T_C) {
        const k = t - T_L, cs = catchState(k, T_C, 1.1, { x: END.x, y: END.y }, { x: MX - 3, y: GROUND - 26 }, 26);
        space(t);
        const tip = fisher(MX, GROUND, cs.lean, cs.ang, cs.bend);
        if (!cs.flying && Math.random() < 0.6) emit(st, { x: cs.fish.x + rnd(0, 20), y: cs.fish.y + rnd(-6, 6), vx: rnd(-15, 15), vy: rnd(-15, 15), drag: 2, life: 0.5, col: BANG[Math.floor(rnd(0, 6))], glow: "200,210,255" });
        if (cs.flying && !st.burst) { st.burst = true; for (let i = 0; i < 40; i++) { const a = rnd(0, Math.PI * 2), v = rnd(20, 70); emit(st, { x: END.x, y: END.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.5, life: 1, col: BANG[i % 6], glow: "220,220,255" }); } }
        if (cs.flying) for (let i = 1; i < 8; i++) px(cs.fish.x + 22 + i * 3, cs.fish.y - 2 + (i % 3), 3, 1, `rgba(200,220,255,${0.55 - i * 0.07})`);
        pline(tip, cs.fish, "rgba(220,225,255,.7)");
        glow(cs.fish.x + 10, cs.fish.y, 16, "150,190,255", 0.35);
        sprite(FISH, FISHCOL, cs.fish.x - 1, cs.fish.y - 5, { flip: true, wag: Math.round(Math.sin(t * 28)) });
        stepParts(st, dt);
        cap = cs.flying ? "Got it! Reeling it across the stars…" : "Installed! Something bit out there…";
      } else if (t < T_L + T_C + T_S) {
        const k = t - T_L - T_C;
        space(t);
        const hop = Math.round(Math.sin(clamp(k / 1.8) * Math.PI) * 10);
        const c = holder(MX, GROUND, hop, FISHCOL, wag);
        glow(c.x, c.y, 22, "170,200,255", 0.35);
        const su = ((k + 0.4) % 1.3) / 0.5;
        if (su < 1) { const x = lerp(200, 90, su), y = lerp(4, 40, su); for (let i = 0; i < 10; i++) px(x + i * 2, y - i * 0.65, 1, 1, `rgba(255,255,255,${1 - i / 10})`); }
        const sx = lerp(-20, 210, k / T_S);
        px(sx, 14, 3, 3, "#cfd8e2"); px(sx - 5, 15, 4, 1, "#5aa9e6"); px(sx + 4, 15, 4, 1, "#5aa9e6");
        if (Math.floor(t * 3) % 2) px(sx + 1, 13, 1, 1, "#ff6b6b");
        for (let i = 0; i < 6; i++) { const a = t * 1.4 + i, v = Math.sin(t * 5 + i * 2); if (v > 0.3) px(c.x + Math.cos(a) * 18, c.y + Math.sin(a) * 10, 1, 1, "#fff7c2"); }
        stepParts(st, dt);
        if (k > 0.3) shinyText(("SIAKAP " + VER()), 4, 2, "#cfe3ff", "#3a2a7a", k);
        cap = "What a catch! (Low gravity.)";
      } else {
        const k = Math.min(T_B, t - T_L - T_C - T_S);
        if (k < 1.1) {
          const prev = g; g = offg; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
          space(t); holder(MX, GROUND, 0, FISHCOL, wag);
          g = prev;
          px(0, 0, W, H, "#000");
          const u = ease(clamp(k / 1.0));
          g.save(); g.translate(96, 56); g.rotate(u * u * 5); g.scale(1 - u * 0.95, 1 - u * 0.95); g.drawImage(off, -96, -56); g.restore();
          const R = 3 + u * 10;
          glow(96, 56, R * 3.5, "255,140,90", 0.35);
          for (let a = 0; a < Math.PI * 2; a += 0.05) px(96 + Math.cos(a + t * 6) * R * 1.9, 56 + Math.sin(a + t * 6) * R * 0.5, 1, 1, ["#ffb347", "#ff6b9a", "#9c7bff"][Math.floor(a * 2) % 3]);
          circleFill(96, 56, Math.round(R * 0.6), "#000");
          cap = "Boom… everything falls into a black hole";
        } else if (k < 1.3) {
          px(0, 0, W, H, "#000");
          const s = 1 + Math.round(Math.sin(k * 60));
          px(96 - s / 2, 56 - s / 2, s, s, "#ffffff");
          glow(96, 56, 8, "255,255,255", 0.8);
          cap = "…";
        } else {
          const kk = k - 1.3;
          if (!st.bang) { st.bang = true; for (let i = 0; i < 180; i++) { const a = rnd(0, Math.PI * 2), v = rnd(30, 220); emit(st, { x: 96, y: 56, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 1.3, life: rnd(1.2, 2.2), col: BANG[i % 6], glow: i % 4 ? null : "220,220,255" }); } }
          space(t, clamp(kk / 0.8));
          px(0, 0, W, H, `rgba(5,3,15,${clamp(1 - kk / 0.6) * 0.9})`);
          if (kk < 0.9) for (let i = 0; i < 70; i++) { const a = i * 2.39996, d = kk * 220 * (0.5 + (i % 5) / 5), dx = Math.cos(a), dy = Math.sin(a); pline({ x: 96 + dx * d * 0.6, y: 56 + dy * d * 0.6 }, { x: 96 + dx * d, y: 56 + dy * d }, `rgba(210,225,255,${0.6 * (1 - kk / 0.9)})`); }
          for (const [mul, c] of [[260, "255,255,255"], [170, "156,123,255"]]) { const al = 1 - kk / 0.6; if (al > 0) ring(96, 56, kk * mul, `rgba(${c},${al})`); }
          newWindow(SPACEW, easeOutBack(clamp((kk - 0.2) / 0.5)));
          if (kk > 0.7) glow(96, 60, 90, "156,123,255", 0.1 + 0.05 * Math.sin(t * 3));
          if (kk < 0.25) px(0, 0, W, H, `rgba(255,255,255,${1 - kk / 0.25})`);
          cap = ("BIG BANG! Opening Siakap " + VER() + "…");
        }
        stepParts(st, dt);
      }
      return cap;
    }
    return {
      name: "Cosmic",
      desc: "He's an astronaut fishing off a tiny planet with a flag, in front of nebulae, a ringed planet and passing comets. The line is a constellation, and the siakap eats it star by star with a pop at each one. The catch streaks across space, and he floats up in low gravity to show it off. For the boom the whole universe swirls into a black hole, collapses to a point, then a big bang throws out the new window.",
      TOTAL, draw,
    };
  })();

  
export const designs = { kampung, wayang, cosmic };
export function run(d, ctx, t, dt, st, now) {
  g = ctx; clock = now;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  STYLE = DEF_STYLE;
  return d.draw(t, dt, st);
}
