// Generated from the approved update-animation previews, then adjusted by hand
// where noted. Plain JavaScript (drawing code), typed by the .d.ts next to it.
/* eslint-disable */
export const CTL = { loading: null, prog: null, version: "" };
const VER = () => CTL.version || "0.10.0";

  let g, clock = 0, speed = 1;
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeIn = (t) => t * t * t;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutBack = (t) => (t <= 0 ? 0 : 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2));
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(",")})`; };
  function px(x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); }
  function circleFill(cx, cy, r, c) { r = Math.round(r); cx = Math.round(cx); cy = Math.round(cy); for (let dy = -r; dy <= r; dy++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy))); px(cx - w, cy + dy, 2 * w + 1, 1, c); } }
  function pline(a, b, c, w = 1) { const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y))); for (let i = 0; i <= n; i++) px(a.x + ((b.x - a.x) * i) / n - (w - 1) / 2, a.y + ((b.y - a.y) * i) / n - (w - 1) / 2, w, w, c); }
  function spr(rows, col, x, y, flip = false) { for (let r = 0; r < rows.length; r++) for (let i = 0; i < rows[r].length; i++) { const k = rows[r][i]; if (k !== "." && col[k]) px(x + (flip ? rows[r].length - 1 - i : i), y + r, 1, 1, col[k]); } }
  function poly(pts, c) { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x ?? p[0], p.y ?? p[1]) : g.moveTo(p.x ?? p[0], p.y ?? p[1]))); g.closePath(); g.fill(); }

  const F5 = {
    0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"], 1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    2: ["01110", "10001", "00001", "00010", "00100", "01000", "11111"], 3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"], 5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    6: ["00110", "01000", "10000", "11110", "10001", "10001", "01110"], 7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"], 9: ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
    ".": ["00", "00", "00", "00", "00", "11", "11"], "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"], "!": ["1", "1", "1", "1", "1", "0", "1"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"], " ": ["000", "000", "000", "000", "000", "000", "000"],
    A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"], B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"], D: ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
    E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"], F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"], H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    I: ["111", "010", "010", "010", "010", "010", "111"], K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"], N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"], P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"], S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"], U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"], Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  };
  const f5W = (t, s = 1) => { let w = 0; for (const ch of t) w += (F5[ch] || F5[" "])[0].length + 1; return (w - 1) * s; };
  function font5(t, x, y, c, s = 1) { for (const ch of t) { const gl = F5[ch] || F5[" "], w = gl[0].length; for (let r = 0; r < 7; r++) for (let k = 0; k < w; k++) if (gl[r][k] === "1") px(x + k * s, y + r * s, s, s, typeof c === "function" ? c(x + k * s, y + r * s) : c); x += (w + 1) * s; } }
  function textPixels(t, s, cx, cy) { const out = []; let x = Math.round(cx - f5W(t, s) / 2); for (const ch of t) { const gl = F5[ch] || F5[" "], w = gl[0].length; for (let r = 0; r < 7; r++) for (let k = 0; k < w; k++) if (gl[r][k] === "1") out.push([x + k * s, cy + r * s]); x += (w + 1) * s; } return out; }
  function offscreen(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
  function within(ctx, fn) { const prev = g; g = ctx; g.save(); fn(); g.restore(); g = prev; }

  // =====================================================================
  // 15. TINY ISLAND: an isometric diorama floating in the sky.
  // =====================================================================
  const island = (() => {
    const W = 192, H = 120, T_L = 6, T_C = 3.6, T_S = 2.8, T_B = 2.8, TOTAL = T_L + T_C + T_S + T_B + 1.6;
    const OX = 96, OY = 22, N = 24, DEP = 18;
    let bob = 0;
    const P = (x, y, z = 0) => ({ x: OX + (x - y) * 2, y: OY + (x + y) - z * 2 + bob });
    const inPond = (x, y) => x >= 9 && x <= 20 && y >= 5 && y <= 20;
    const [isle, ig] = offscreen(W, H);
    within(ig, () => {
      bob = 0;
      const a = P(0, N), b = P(N, N), c = P(N, 0);
      poly([a, b, { x: b.x, y: b.y + DEP }, { x: a.x, y: a.y + DEP }], "#8a5a34");
      poly([b, c, { x: c.x, y: c.y + DEP }, { x: b.x, y: b.y + DEP }], "#6b4426");
      for (const d of [6, 11, 15]) { pline({ x: a.x, y: a.y + d }, { x: b.x, y: b.y + d }, "#7a4e2c"); pline({ x: b.x, y: b.y + d }, { x: c.x, y: c.y + d }, "#5a3820"); }
      const r = seeded(4);
      for (let i = 0; i <= 48; i++) { const p = i <= 24 ? P(i, N) : P(N, N - (i - 24)); px(p.x, p.y + DEP, 1, 2 + Math.floor(r() * 7), r() < 0.5 ? "#5a3a22" : "#4a2e1a"); }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let col;
        if (x === 0 || y === 0 || x === N - 1 || y === N - 1) col = "#ead9a2";
        else if (inPond(x, y)) col = x === 9 || x === 20 || y === 5 || y === 20 ? "#2f7898" : "#3d8fb0";
        else col = (x + y) % 2 ? "#6fb04a" : "#64a342";
        const p = P(x, y); px(p.x - 1, p.y, 2, 1, col); px(p.x - 2, p.y + 1, 4, 1, col);
      }
      pline(a, b, "#4f8a3a"); pline(b, c, "#3f7a2e");
    });
    const MAN = [".YYY.", "YYYYY", ".KKK.", ".JJJ.", "JJJJJ", ".JJJ.", ".DDD.", ".D.D.", ".D.D.", ".O.O."];
    const MANUP = [".YYY.", "KYYYK", "KKKKK", "KJJJK", ".JJJ.", ".JJJ.", ".DDD.", ".D.D.", ".D.D.", ".O.O."];
    const MC = { Y: "#e9c46a", K: "#e8b48a", J: "#e2553a", D: "#2f3d55", O: "#3a2a1e" };
    const FISHI = [".BBBBB...", "BSSSSSBT.", "SLLLLLSTT", ".LLLLL.T."];
    const FC = { B: "#4f6274", S: "#b9c6d2", L: "#eef2f5", T: "#7d8d9c" };
    const clouds = Array.from({ length: 6 }, (_, i) => ({ x: i * 40, y: 8 + (i * 23) % 70, s: 1 + (i % 3), front: i % 3 === 0 }));
    function cloud(c, t) { const x = ((c.x + t * (3 + c.s)) % (W + 60)) - 40; for (let i = 0; i < 3 + c.s; i++) circleFill(x + i * 5, c.y + (i % 2 ? -2 : 0), 3 + c.s, "#ffffff"); }
    function sky(t) {
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#9fd4ff"); gr.addColorStop(1, "#ffe7cf"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (const c of clouds) if (!c.front) cloud(c, t);
      for (const [x, y, s] of [[22, 96, 4], [170, 30, 3], [176, 100, 5]]) { const yy = y + Math.sin(t + x) * 2; poly([[x - s * 2, yy], [x + s * 2, yy], [x + s, yy + s * 2], [x - s, yy + s * 2]], "#8a5a34"); px(x - s * 2, yy - 1, s * 4, 2, "#6fb04a"); }
    }
    function hut() {
      const f = (x, y, z) => P(x, y, z);
      poly([f(3, 20, 0), f(6, 20, 0), f(6, 20, 3), f(3, 20, 3)], "#e9d3b0");
      poly([f(6, 17, 0), f(6, 20, 0), f(6, 20, 3), f(6, 17, 3)], "#cdb48e");
      const ap = f(4.5, 18.5, 6);
      poly([f(3, 20, 3), f(6, 20, 3), ap], "#c0503a"); poly([f(6, 20, 3), f(6, 17, 3), ap], "#9e3a28");
      const d = f(4.2, 20, 0); px(d.x - 1, d.y - 4, 2, 4, "#6b4426");
      const w = f(6, 18.2, 1.6); px(w.x, w.y - 1, 2, 2, "#ffd27a");
    }
    function palm(t) { const b = P(2.5, 3.5); for (let i = 0; i < 16; i++) px(b.x + Math.round(Math.sin(i / 5) * 2), b.y - i, 1, 1, "#8a6a3a"); const top = { x: b.x + Math.round(Math.sin(3) * 2), y: b.y - 16 }; for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.sin(t) * 0.1; for (let i = 1; i < 7; i++) px(top.x + Math.cos(a) * i, top.y + Math.sin(a) * i * 0.6 + i * i * 0.08, 1, 1, "#3f8a3a"); } }
    function plank(i, z) { const x0 = 8 + i * 1.2, a = P(x0, 12, z), b = P(x0 + 1, 12, z), c = P(x0 + 1, 14, z), d = P(x0, 14, z); poly([a, b, c, d], "#b07c4a"); pline(d, c, "#7a5030"); px(d.x, d.y + 1, 1, 1, "#5a3a22"); if (i % 2 === 0) { const p = P(x0 + 0.5, 14, 0); px(p.x, p.y, 1, 3, "#5a3a22"); } }
    function man(fx, fy, up, step) { const F = P(fx, fy, 0.6); spr(up ? MANUP : MAN, MC, F.x - 2, F.y - 10); if (step) px(F.x - 1 + (Math.floor(clock * 8) % 2) * 2, F.y - 1, 1, 1, MC.D); return F; }
    function seagulls(t) { for (let i = 0; i < 3; i++) { const a = t * 0.8 + i * 2.1, x = 96 + Math.cos(a) * (60 - i * 10), y = 20 + Math.sin(a) * 10 + i * 4, f = Math.sin(t * 8 + i) > 0 ? 1 : 0; px(x - 2, y - f, 2, 1, "#3a3a3a"); px(x, y, 1, 1, "#3a3a3a"); px(x + 1, y - f, 2, 1, "#3a3a3a"); } }
    function ripple(x, y, r, a) { for (let an = 0; an < Math.PI * 2; an += 0.3) { const p = P(x + Math.cos(an) * r, y + Math.sin(an) * r); px(p.x, p.y, 1, 1, `rgba(220,245,255,${a})`); } }
    const [buf, bg2] = offscreen(W, H);
    function scene(t, st, dt, mode, k) {
      bob = Math.round(Math.sin(t * 0.8) * 1.5);
      sky(t);
      g.drawImage(isle, 0, bob);
      for (let i = 0; i < 6; i++) { const x = 10 + Math.floor((Math.sin(t * 1.3 + i * 5) * 0.5 + 0.5) * 10), y = 6 + Math.floor((Math.cos(t * 1.1 + i * 3) * 0.5 + 0.5) * 14); const p = P(x, y); px(p.x - 1, p.y + 1, 2, 1, "#6fb6d0"); }
      palm(t); hut();
      const prog = mode === "load" ? k : 1;
      for (let i = 0; i < 10; i++) {
        const at = (i + 1) / 10;
        if (prog + 1e-6 < at - 0.1) continue;
        st.pl = st.pl || {};
        if (st.pl[i] == null) st.pl[i] = t;
        const a = clamp((t - st.pl[i]) / 0.35), z = 0.6 + (1 - easeOutBack(a)) * 6;
        plank(i, z);
      }
    }
    function sign(t, k) {
      const up = easeOutBack(clamp(k / 0.5)), b = P(22.5, 22.5), y = b.y - Math.round(14 * up);
      if (up <= 0) return;
      px(b.x, y + 8, 1, b.y - y - 8, "#6b4426");
      px(b.x - 17, y - 3, 35, 12, "#7a5030"); px(b.x - 16, y - 2, 33, 10, "#fff7e0");
      font5((VER()), b.x - 14, y - 1, "#c0503a");
    }
    function windowSlab(sx, t) {
      if (sx <= 0.02) return;
      g.save(); g.translate(96, 60); g.scale(sx, 1);
      const L = -62, T = -38, Wd = 124, Hd = 74;
      poly([[L + Wd, T], [L + Wd + 5, T + 4], [L + Wd + 5, T + Hd + 4], [L + Wd, T + Hd]], "#c9b48e");
      poly([[L, T + Hd], [L + Wd, T + Hd], [L + Wd + 5, T + Hd + 4], [L + 5, T + Hd + 4]], "#a8946e");
      px(L, T, Wd, Hd, "#fffaf0"); px(L, T, Wd, 10, "#64a342");
      font5("SIAKAP", L + 4, T + 2, "#fffaf0");
      px(L + Wd - 20, T + 4, 4, 3, "#d8ecc8"); px(L + Wd - 13, T + 4, 4, 3, "#d8ecc8"); px(L + Wd - 6, T + 4, 4, 3, "#e2553a");
      g.save(); g.translate(-18, -14); g.scale(4, 4); spr(FISHI, FC, 0, Math.round(Math.sin(t * 3) * 0.5)); g.restore();
      font5((VER()), -f5W((VER())) / 2, T + Hd - 14, "#4f8a3a");
      g.restore();
    }

    function draw(t, dt, st) {
      let cap;
      if (CTL.loading ?? t < T_L) {
        const prog = (CTL.prog ?? clamp(ease(t / T_L)));
        scene(t, st, dt, "load", prog);
        const fs = { x: 14.5 + Math.sin(t * 0.6) * 4, y: 13 + Math.cos(t * 0.8) * 5 }, sp = P(fs.x, fs.y);
        px(sp.x - 3, sp.y, 6, 2, "rgba(30,80,110,.6)");
        man(7.5, 13, false);
        for (const c of clouds) if (c.front) cloud(c, t);
        font5(`${Math.round(prog * 100)}%`, 4, H - 10, "#7a5030");
        cap = `Installing your new Siakap… ${Math.round(prog * 100)}%  (the pier is built plank by plank)`;
      } else if (t < T_L + T_C) {
        const k = t - T_L;
        scene(t, st, dt, "catch", k);
        const mx = lerp(7.5, 17.8, clamp(k / 0.8));
        const F = man(mx, 13, k > 3.4, k < 0.8);
        const tip = { x: F.x + 8, y: F.y - 14 }, bobber = P(18.5, 8);
        let fishP = null;
        if (k > 0.8 && k < 1.9) {
          const cast = clamp((k - 0.8) / 0.3), tg = { x: lerp(tip.x, bobber.x, cast), y: lerp(tip.y, bobber.y, cast) - Math.sin(Math.PI * cast) * 10 };
          pline({ x: F.x + 2, y: F.y - 6 }, tip, "#5a3a22"); pline(tip, tg, "rgba(255,255,255,.8)");
          const fx = lerp(14.5, 18.5, clamp((k - 1.1) / 0.5)), fy = lerp(13, 8, clamp((k - 1.1) / 0.5)), sp = P(fx, fy);
          px(sp.x - 3, sp.y, 6, 2, "rgba(30,80,110,.6)");
          if (cast >= 1) { const dip = k > 1.6 ? 2 : 0; px(bobber.x - 1, bobber.y - 1 + dip, 2, 2, "#e2553a"); if (k > 1.6) ripple(18.5, 8, (k - 1.6) * 8, 1 - (k - 1.6) / 0.3); }
        } else if (k >= 1.9) {
          const u = clamp((k - 1.9) / 1.4), x = lerp(18.5, 17.8, u), y = lerp(8, 13, u), z = Math.sin(Math.PI * u) * 14 + lerp(0, 6, u);
          fishP = P(x, y, z);
          const sh = P(x, y); px(sh.x - 3, sh.y, 6, 2, "rgba(30,80,110,.4)");
          if (!st.spl) { st.spl = true; st.drops = Array.from({ length: 18 }, () => ({ x: bobber.x, y: bobber.y, vx: rnd(-20, 20), vy: -rnd(20, 50), l: 0.8 })); }
          pline({ x: F.x + 2, y: F.y - 6 }, { x: F.x + 6, y: F.y - 16 }, "#5a3a22");
          if (k < 3.4) spr(FISHI, FC, fishP.x - 4, fishP.y - 2, Math.sin(t * 20) > 0);
        } else pline({ x: F.x + 2, y: F.y - 6 }, tip, "#5a3a22");
        for (const d of st.drops || []) { d.vy += 120 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.l -= dt; if (d.l > 0) px(d.x, d.y, 1, 1, "#dff4ff"); }
        if (k > 3.4) spr(FISHI, FC, F.x - 4, F.y - 15);
        for (const c of clouds) if (c.front) cloud(c, t);
        cap = k < 0.8 ? "Installed! The pier's done, he walks out…" : k < 1.9 ? "Cast… bite!" : "Up it jumps, onto the pier!";
      } else {
        const showK = t - T_L - T_C, inB = showK >= T_S, k = inB ? Math.min(T_B, showK - T_S) : showK;
        const drawShow = (tt, kk) => { scene(tt, st, 0, "show", kk); const F = man(17.8, 13, true); spr(FISHI, FC, F.x - 4, F.y - 15, Math.sin(tt * 6) > 0.6); seagulls(tt); sign(tt, kk); for (const c of clouds) if (c.front) cloud(c, tt); };
        if (!inB) { drawShow(t, k); cap = "What a catch! Even the seagulls came to look."; }
        else {
          within(bg2, () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); drawShow(t, T_S); });
          sky(t);
          if (k < 0.45) { const s = Math.cos((k / 0.45) * Math.PI / 2); g.save(); g.translate(96, 0); g.scale(Math.max(0.01, s), 1); g.drawImage(buf, -96, 0); g.restore(); }
          else windowSlab(easeOutBack(clamp((k - 0.45) / 0.55)), t);
          cap = k < 0.45 ? "The whole island flips over…" : ("…and its underside is the new window. Siakap " + VER());
        }
      }
      return cap;
    }
    return { name: "Tiny Island", W, H, pixel: true, TOTAL, draw,
      desc: ("An isometric diorama: a tiny island floating in a pastel sky, with a pond, a palm tree, a hut, clouds drifting in front and behind, and little rocks floating nearby. Progress is a wooden pier, built plank by plank as each plank drops in with a bounce. When it's done he walks to the end, casts, the fish bites, and it jumps up onto the pier. Seagulls circle and a sign pops out of the sand with " + VER() + ". For the ending the whole island flips over like a card, and its underside is the new window.") };
  })();

  // =====================================================================
  // 16. FROM BELOW: lying on the riverbed, looking up.
  // =====================================================================
  const below = (() => {
    const W = 192, H = 120, T_L = 6, T_C = 3.4, T_S = 3.0, T_B = 2.8, TOTAL = T_L + T_C + T_S + T_B + 1.6;
    const r = seeded(16);
    const motes = Array.from({ length: 40 }, () => ({ x: r() * W, y: r() * H, v: 2 + r() * 4 }));
    const weeds = Array.from({ length: 12 }, (_, i) => ({ x: 6 + i * 16 + r() * 6, h: 10 + r() * 16 }));
    const rocks = [[20, 112, 7], [60, 116, 5], [128, 114, 8], [176, 113, 6], [100, 118, 4]];
    function water(t, wx, wr) {
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#2e8fb5"); gr.addColorStop(0.5, "#13557a"); gr.addColorStop(1, "#06223a"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (let y = 0; y < 40; y++) {
        const dy = y + 6, hw = wr * wr - dy * dy; if (hw <= 0) continue;
        const w = Math.sqrt(hw), off = Math.sin(y * 0.7 + t * 3) * 1.5;
        px(wx - w + off, y, 2 * w, 1, mix("#eaf9ff", "#8fd8f0", y / 40));
      }
      for (let i = 0; i < 40; i++) { const x = (i * 37 + t * 6) % W, y = (i * 13) % 34; px(x + Math.sin(t * 2 + i) * 2, y, 3, 1, Math.abs(x - wx) < wr ? "rgba(255,255,255,.7)" : "rgba(120,200,230,.35)"); }
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < 5; i++) { const x = wx - wr * 0.7 + i * wr * 0.35 + Math.sin(t * 0.7 + i) * 4; const gr2 = g.createLinearGradient(0, 0, 0, 110); gr2.addColorStop(0, "rgba(200,240,255,.16)"); gr2.addColorStop(1, "rgba(200,240,255,0)"); g.fillStyle = gr2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 6, 0); g.lineTo(x + 6 + (x - 96) * 0.6 + 14, 110); g.lineTo(x + (x - 96) * 0.6, 110); g.fill(); }
      g.globalCompositeOperation = "source-over";
    }
    function bed(t) {
      const gr = g.createLinearGradient(0, 98, 0, H); gr.addColorStop(0, "#6b6a4a"); gr.addColorStop(1, "#3e3d2a"); g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 6) g.lineTo(x, 104 + Math.sin(x * 0.05) * 3); g.lineTo(W, H); g.fill();
      for (const [x, y, s] of rocks) { circleFill(x, y, s, "#4a4a42"); circleFill(x - 1, y - 2, s - 2, "#5c5c52"); }
      for (const w of weeds) for (let i = 0; i < w.h; i++) px(w.x + Math.sin(t * 1.5 + w.x + i * 0.25) * (i * 0.25), 108 - i, 2, 1, i % 4 === 0 ? "#3f7a3a" : "#2f6a2e");
    }
    function motesFx(t, dt) { for (const m of motes) { m.y -= m.v * dt; if (m.y < 0) m.y = H; px(m.x + Math.sin(t + m.x) * 2, m.y, 1, 1, "rgba(200,240,255,.35)"); } }
    function boat(t, rock) { const cx = 70 + Math.sin(t * 0.5) * 3, cy = 5 + rock; for (let dx = -32; dx <= 32; dx++) { const h = Math.round(5 * Math.sqrt(1 - (dx / 33) ** 2)); px(cx + dx, cy - h + Math.round(dx * rock * 0.04), 1, h * 2, "#0d2a3a"); } return { x: cx + 18, y: cy + 4 }; }
    /** A siakap seen from underneath: a dark shape against the light, white belly, fins spread. */
    function bellyFish(x, y, ang, s, t, lit = 0.5) {
      g.save(); g.translate(x, y); g.rotate(ang); g.scale(s, s);
      const fl = Math.sin(t * 9) * 2;
      poly([[-2, -3], [-6, -10 - fl], [3, -4]], "#2a4a5e"); poly([[-2, 3], [-6, 10 + fl], [3, 4]], "#2a4a5e");
      poly([[-14, 0], [-22, -6 + fl * 0.5], [-20, 0], [-22, 6 + fl * 0.5]], "#2a4a5e");
      g.fillStyle = "#1c3a4e"; g.beginPath(); g.ellipse(0, 0, 15, 4.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = mix("#5f8aa0", "#d8e6ee", lit); g.beginPath(); g.ellipse(1, 0, 11, 2.2, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffc23a"; g.fillRect(11, -3, 1, 1); g.fillRect(11, 2, 1, 1);
      g.restore();
    }
    function bubble(x, y, rr, t) { g.strokeStyle = "rgba(220,248,255,.85)"; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y, rr * (1 + Math.sin(t * 5) * 0.06), rr * (1 - Math.sin(t * 5) * 0.06), 0, 0, Math.PI * 2); g.stroke(); g.fillStyle = "rgba(200,240,255,.12)"; g.fill(); g.strokeStyle = "rgba(255,255,255,.9)"; g.beginPath(); g.arc(x, y, rr * 0.7, Math.PI * 1.1, Math.PI * 1.5); g.stroke(); }
    function winBelow(t) {
      const L = 36, T = 22, Wd = 120, Hd = 72;
      px(L + 3, T + 4, Wd, Hd, "rgba(6,34,58,.35)"); px(L, T, Wd, Hd, "#f4fbff"); px(L, T, Wd, 10, "#1d5f80");
      font5("SIAKAP", L + 4, T + 2, "#f4fbff"); px(L + Wd - 20, T + 4, 4, 3, "#9cc8dc"); px(L + Wd - 13, T + 4, 4, 3, "#9cc8dc"); px(L + Wd - 6, T + 4, 4, 3, "#ff8a7a");
      bellyFish(96 + Math.sin(t) * 10, T + 36, Math.sin(t) * 0.2, 1.6, t, 0.2);
      font5((VER()), 96 - f5W((VER())) / 2, T + Hd - 13, "#1d5f80");
    }

    function draw(t, dt, st) {
      let cap;
      const wx = 96 + Math.sin(t * 0.3) * 10;
      if (CTL.loading ?? t < T_L) {
        const prog = (CTL.prog ?? clamp(ease(t / T_L)));
        water(t, wx, 46); const hook = boat(t, 0); motesFx(t, dt);
        pline(hook, { x: 116, y: 60 }, "rgba(230,240,240,.5)"); px(116, 60, 1, 4, "#c8c8c8"); px(114, 63, 2, 1, "#c8c8c8");
        bellyFish(80 + Math.cos(t * 0.7) * 34, 64 + Math.sin(t * 0.7) * 14, t * 0.7 + Math.PI / 2, 1, t);
        bed(t);
        const by = lerp(102, 36, prog), br = 4 + prog * 8;
        bubble(156, by, br, t);
        for (let i = 0; i < 4; i++) { const yy = by + br + 4 + i * 5 + ((t * 10) % 5); px(156 + Math.sin(t * 3 + i) * 2, yy, 1, 1, "rgba(220,248,255,.7)"); }
        const pct = `${Math.round(prog * 100)}%`; font5(pct, 156 - f5W(pct) / 2, by + br + 4, "#d8f6ff");
        cap = `Installing your new Siakap… ${Math.round(prog * 100)}%  (the bubble rises with it)`;
      } else if (t < T_L + T_C) {
        const k = t - T_L;
        const rock = k > 1.2 ? Math.sin(k * 9) * 2 * clamp(2.4 - k) : 0;
        water(t, wx, 46); const hook = boat(t, rock); motesFx(t, dt);
        if (k < 0.35) { const rr = 12 + k * 60; g.strokeStyle = `rgba(230,250,255,${1 - k / 0.35})`; g.beginPath(); g.ellipse(156, 34, rr, rr * 0.3, 0, 0, Math.PI * 2); g.stroke(); }
        let fp, ang;
        const hk = { x: 116, y: 60 - (k > 1.2 ? Math.min(30, (k - 1.2) * 14) + Math.abs(Math.sin(k * 9)) * 3 : 0) };
        if (k < 1.2) { const u = ease(clamp((k - 0.2) / 1.0)), sx = 80 + Math.cos(t * 0.7) * 34, sy = 64 + Math.sin(t * 0.7) * 14; fp = { x: lerp(sx, hk.x - 14, u), y: lerp(sy, hk.y + 2, u) }; ang = lerp(t * 0.7 + Math.PI / 2, 0, u); }
        else if (k < 2.0) { fp = { x: hk.x - 14 + Math.sin(k * 14) * 2, y: hk.y + 2 }; ang = Math.sin(k * 14) * 0.3; if (Math.random() < 0.7) st.b = (st.b || []).concat({ x: fp.x + rnd(-6, 6), y: fp.y, v: rnd(20, 40) }); }
        else { const u = easeIn(clamp((k - 2.0) / 0.5)); fp = { x: hk.x - 14, y: lerp(hk.y + 2, -30, u) }; ang = -Math.PI / 2 * u; if (!st.burst && u > 0.7) { st.burst = true; st.b = (st.b || []).concat(Array.from({ length: 60 }, () => ({ x: hk.x + rnd(-30, 30), y: rnd(0, 30), v: rnd(10, 40) }))); } }
        pline(hook, { x: fp.x + 14 * Math.cos(ang), y: fp.y + 14 * Math.sin(ang) }, "rgba(230,240,240,.7)");
        if (k < 2.6) bellyFish(fp.x, fp.y, ang, 1, t);
        bed(t);
        for (const b of st.b || []) { b.y -= b.v * dt; if (b.y > 0) circleFill(b.x + Math.sin(t * 6 + b.x) , b.y, 1, "rgba(220,248,255,.7)"); }
        if (st.burst && k < 2.9) px(0, 0, W, 40, `rgba(255,255,255,${0.7 * clamp(1 - (k - 2.4) / 0.5)})`);
        cap = k < 0.35 ? "Installed! The bubble pops at the surface." : k < 1.2 ? "The siakap spots the hook…" : k < 2.0 ? "Bite! It's fighting the line…" : "…and it's yanked up into the light!";
      } else if (t < T_L + T_C + T_S) {
        const k = t - T_L - T_C;
        water(t, wx, 46); boat(t, Math.sin(t * 2) * 0.8); motesFx(t, dt);
        g.save(); g.beginPath(); g.ellipse(wx, -6, 46, 46, 0, 0, Math.PI * 2); g.clip();
        g.globalAlpha = 0.6; bellyFish(78 + Math.sin(t * 6) * 1, 4 + Math.sin(t * 2), Math.sin(t * 8) * 0.15, 1.2, t, 0); g.globalAlpha = 1; g.restore();
        bed(t);
        st.tb = st.tb || textPixels(VER(), 3, 96, 46).map(([x, y]) => ({ sx: rnd(10, 182), tx: x, ty: y, d: Math.random() * 0.6 }));
        for (const b of st.tb) { const e = easeOut(clamp((k - b.d) / 1.2)); const x = lerp(b.sx, b.tx, e) + Math.sin(t * 4 + b.tx) * (1 - e) * 4, y = lerp(112, b.ty, e) + Math.sin(t * 3 + b.tx * 0.3) * 0.6; g.strokeStyle = "rgba(225,250,255,.9)"; g.beginPath(); g.arc(x + 1, y + 1, 1.3, 0, Math.PI * 2); g.stroke(); }
        cap = ("He's holding it up there. Down here, bubbles spell " + VER());
      } else {
        const k = Math.min(T_B, t - T_L - T_C - T_S);
        const R = 46 + easeIn(clamp(k / 1.2)) * 220, cy = lerp(-6, 60, ease(clamp(k / 1.2)));
        water(t, wx, 46); boat(t, 0); bed(t);
        g.save(); g.beginPath(); g.arc(lerp(wx, 96, clamp(k / 1.2)), cy, R, 0, Math.PI * 2); g.clip();
        const gr = g.createRadialGradient(96, cy, 0, 96, cy, R); gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "#bfeaff"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        if (k > 0.6) { g.globalAlpha = clamp((k - 0.6) / 0.5); winBelow(t); g.globalAlpha = 1; }
        g.restore();
        cap = k < 0.8 ? "The light from above opens up…" : ("…into the new window. Siakap " + VER());
      }
      return cap;
    }
    return { name: "From Below", W, H, pixel: true, TOTAL, draw,
      desc: ("You're lying on the riverbed looking up. You see the bright circle of sky through the surface, light rays, the dark hull of his boat overhead, the hook hanging down, swaying weeds and drifting specks. The siakap is seen from underneath, a dark shape with a pale belly. Progress is a big air bubble slowly rising to the surface, where it pops at 100%. The fish bites, fights, and is yanked up into the light in a burst of bubbles. While he shows it off above, down here bubbles rise and spell " + VER() + ". For the ending the circle of sky grows until it fills the screen and becomes the new window.") };
  })();

  // =====================================================================
  // 17. COMIC: inked panels, halftone, sound effects, a page turn.
  // =====================================================================
  const comic = (() => {
    const W = 480, H = 300, T_L = 6, T_C = 3.2, T_S = 2.8, T_B = 3.2, TOTAL = T_L + T_C + T_S + T_B + 1.6;
    const FONT = "'Comic Sans MS','Chalkboard SE','Comic Neue','Marker Felt',system-ui,sans-serif";
    let dots = null;
    const half = (alpha = 0.35) => { if (!dots) { const [c, cg] = offscreen(6, 6); cg.fillStyle = "rgba(0,0,0,1)"; cg.beginPath(); cg.arc(3, 3, 1.3, 0, Math.PI * 2); cg.fill(); dots = c; } const p = g.createPattern(dots, "repeat"); g.globalAlpha = alpha; g.fillStyle = p; g.fill(); g.globalAlpha = 1; };
    const ink = (w = 2.5) => { g.strokeStyle = "#111"; g.lineWidth = w; g.lineJoin = "round"; g.lineCap = "round"; };
    const PANELS = [[10, 10, 146, 128], [166, 10, 148, 128], [324, 10, 146, 128], [10, 148, 460, 142]];
    function panel(i, appear, fn) {
      if (appear <= 0) return;
      const [x, y, w, h] = PANELS[i], s = lerp(0.8, 1, easeOutBack(clamp(appear / 0.35)));
      g.save(); g.translate(x + w / 2, y + h / 2); g.scale(s, s); g.rotate((1 - clamp(appear / 0.35)) * 0.08); g.translate(-w / 2, -h / 2);
      g.fillStyle = "#111"; g.fillRect(4, 4, w, h);
      g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
      g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(w, h); g.restore();
      ink(3); g.strokeRect(0, 0, w, h);
      g.restore();
    }
    function fishV(x, y, s, rot, wag = 0, flip = 1) {
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(s * flip, s); ink(2.2 / s);
      g.beginPath(); g.moveTo(-30, 0); g.lineTo(-46, -14 + wag); g.lineTo(-42, 0); g.lineTo(-46, 14 + wag); g.closePath(); g.fillStyle = "#7f93a8"; g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-12, -13); g.lineTo(-8, -25); g.lineTo(-4, -14); g.lineTo(0, -25); g.lineTo(4, -15); g.lineTo(8, -23); g.lineTo(13, -14); g.closePath(); g.fillStyle = "#6c8097"; g.fill(); g.stroke();
      g.beginPath(); g.moveTo(32, 2); g.quadraticCurveTo(18, -18, -8, -14); g.quadraticCurveTo(-26, -10, -32, 0); g.quadraticCurveTo(-26, 10, -6, 12); g.quadraticCurveTo(20, 14, 32, 2); g.closePath(); g.fillStyle = "#c7d2dc"; g.fill(); half(0.25); g.stroke();
      g.beginPath(); g.moveTo(-28, -2); g.quadraticCurveTo(0, -12, 26, -6); g.lineWidth = 1.5 / s; g.stroke();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(21, -4, 4, 0, Math.PI * 2); g.fill(); ink(1.8 / s); g.stroke(); g.fillStyle = "#111"; g.beginPath(); g.arc(22, -4, 1.8, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(32, 2); g.lineTo(24, 4); g.stroke();
      g.restore();
    }
    function manV(x, y, s, pose = {}) {
      g.save(); g.translate(x, y); g.scale(s, s); ink(2.2 / s);
      g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.lineTo(7, -24); g.lineTo(-7, -24); g.closePath(); g.fillStyle = "#e63946"; g.fill(); half(0.2); g.stroke();
      const arms = pose.up ? [[-5, -20, -10, -40], [5, -20, 10, -40]] : [[4, -18, 16, -26]];
      for (const [a, b, c, d] of arms) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.lineWidth = 5 / s; g.strokeStyle = "#111"; g.stroke(); g.lineWidth = 3 / s; g.strokeStyle = "#e63946"; g.stroke(); g.fillStyle = "#f4c095"; g.beginPath(); g.arc(c, d, 3, 0, Math.PI * 2); g.fill(); ink(1.5 / s); g.stroke(); }
      g.fillStyle = "#f4c095"; g.beginPath(); g.arc(0, -31, 8, 0, Math.PI * 2); g.fill(); ink(2.2 / s); g.stroke();
      g.fillStyle = "#111"; g.beginPath(); g.arc(3, -32, 1.2, 0, Math.PI * 2); g.fill();
      g.beginPath(); if (pose.grin) { g.arc(2, -28, 3.5, 0.1, Math.PI - 0.1); g.fillStyle = "#fff"; g.fill(); g.stroke(); } else { g.moveTo(1, -27); g.lineTo(5, -27); g.stroke(); }
      g.beginPath(); g.moveTo(-15, -36); g.lineTo(15, -36); g.lineTo(0, -48); g.closePath(); g.fillStyle = "#ffd23f"; g.fill(); half(0.2); g.stroke();
      g.restore();
    }
    function bubble(x, y, w, h, text, tail, size = 14) {
      ink(2.2); g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      if (tail) { g.beginPath(); g.moveTo(x - 6, y + h - 2); g.lineTo(tail[0], tail[1]); g.lineTo(x + 6, y + h - 2); g.fillStyle = "#fff"; g.fill(); g.stroke(); g.fillRect(x - 6, y + h - 4, 12, 4); }
      g.fillStyle = "#111"; g.font = `bold ${size}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, x, y + 1);
    }
    function sfx(text, x, y, size, rot, fill = "#ffd23f", stroke = "#e63946") {
      g.save(); g.translate(x, y); g.rotate(rot); g.font = `900 ${size}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
      g.lineWidth = size / 5; g.strokeStyle = "#111"; g.strokeText(text, 3, 3); g.strokeText(text, 0, 0); g.lineWidth = size / 9; g.strokeStyle = stroke; g.strokeText(text, 0, 0); g.fillStyle = fill; g.fillText(text, 0, 0); g.restore();
    }
    function burst(x, y, r, n, fill) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? r * 0.62 : r; i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fillStyle = fill; g.fill(); ink(3); g.stroke(); }
    function speedLines(cx, cy, w, h) { ink(1.5); for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40); g.lineTo(cx + Math.cos(a) * 400, cy + Math.sin(a) * 400); g.stroke(); } }
    function sea(w, h, top, t) { g.fillStyle = "#7ec8e3"; g.fillRect(0, 0, w, top); g.beginPath(); g.rect(0, 0, w, top); half(0.15); g.fillStyle = "#2a9dce"; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 10) g.lineTo(x, top + Math.sin(x * 0.08 + t * 2) * 3); g.lineTo(w, h); g.closePath(); g.fill(); half(0.25); ink(2); g.beginPath(); for (let x = 0; x <= w; x += 10) (x ? g.lineTo(x, top + Math.sin(x * 0.08 + t * 2) * 3) : g.moveTo(x, top)); g.stroke(); }
    function boatV(x, y) { ink(2.5); g.beginPath(); g.moveTo(x - 34, y); g.lineTo(x + 34, y); g.lineTo(x + 24, y + 12); g.lineTo(x - 24, y + 12); g.closePath(); g.fillStyle = "#a0522d"; g.fill(); half(0.25); g.stroke(); }
    function windowPage(t) {
      g.fillStyle = "#fffdf7"; g.fillRect(0, 0, W, H);
      const L = 70, T = 40, Wd = 340, Hd = 220;
      g.fillStyle = "#111"; g.fillRect(L + 6, T + 6, Wd, Hd); g.fillStyle = "#fff"; g.fillRect(L, T, Wd, Hd); ink(3); g.strokeRect(L, T, Wd, Hd);
      g.fillStyle = "#111"; g.fillRect(L, T, Wd, 30);
      g.fillStyle = "#fff"; g.font = `bold 16px ${FONT}`; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("Siakap", L + 12, T + 16);
      [["#ffd23f", 0], ["#7ec8e3", 1], ["#e63946", 2]].forEach(([c, i]) => { g.fillStyle = c; g.beginPath(); g.arc(L + Wd - 60 + i * 20, T + 15, 6, 0, Math.PI * 2); g.fill(); });
      fishV(240, 140 + Math.sin(t * 2) * 3, 1.5, Math.sin(t * 2) * 0.05, Math.sin(t * 8) * 3);
      g.fillStyle = "#ffd23f"; g.fillRect(150, 196, 180, 38); ink(2.5); g.strokeRect(150, 196, 180, 38);
      g.fillStyle = "#111"; g.font = `bold 20px ${FONT}`; g.textAlign = "center"; g.fillText(("Siakap " + VER() + "!"), 240, 216);
    }
    function pageTurn(s, page) {
      // the next page, then this page minus the corner beyond the fold line x + y = s, then the folded flap
      windowPage(clock);
      g.save(); g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.min(W, s), 0); g.lineTo(Math.max(0, s - H) < W ? Math.max(0, s - H) : W, Math.min(H, s)); g.lineTo(0, Math.min(H, s)); g.closePath();
      g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, Math.max(0, s - W)); g.lineTo(Math.max(0, s - H), H); g.lineTo(0, H); g.closePath();
      g.clip(); page(); g.restore();
      const A = { x: Math.min(W, s), y: Math.max(0, s - W) }, Bp = { x: Math.max(0, s - H), y: Math.min(H, s) };
      const C = { x: W, y: H }, refl = (p) => ({ x: s - p.y, y: s - p.x });
      const pts = [A, Bp]; const cr = refl(C);
      if (s > W && s > H) pts.splice(1, 0, cr);
      const gr = g.createLinearGradient(A.x, A.y, cr.x, cr.y); gr.addColorStop(0, "#e8e2d4"); gr.addColorStop(1, "#ffffff");
      g.fillStyle = gr; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(cr.x, cr.y); g.lineTo(Bp.x, Bp.y); g.closePath(); g.fill(); ink(2); g.stroke();
    }
    function page(t, k, mode, st) {
      g.fillStyle = "#fffdf7"; g.fillRect(0, 0, W, H);
      const prog = mode === "load" ? k : 1;
      panel(0, mode === "load" ? k * T_L + 0.35 : 9, (w, h) => { sea(w, h, 80, t); boatV(60, 82); manV(52, 82, 0.9, {}); ink(2); g.beginPath(); g.moveTo(66, 58); g.quadraticCurveTo(110, 30, 130, 100); g.stroke(); bubble(100, 30, 26, 14, "...", null); });
      panel(1, mode === "load" ? (k - 0.33) * T_L : 9, (w, h) => { g.fillStyle = "#1d6fa5"; g.fillRect(0, 0, w, h); g.beginPath(); g.rect(0, 0, w, h); half(0.3); ink(2); g.beginPath(); g.moveTo(110, 0); g.lineTo(110, 60); g.arc(106, 60, 4, 0, Math.PI); g.stroke(); fishV(60, 82, 0.9, -0.1, Math.sin(t * 6) * 2); bubble(102, 100, 14, 12, "?", null, 18); });
      panel(2, mode === "load" ? (k - 0.66) * T_L : 9, (w, h) => { sea(w, h, 70, t); g.fillStyle = "#e63946"; g.beginPath(); g.arc(74, 70 + Math.sin(t * 6) * 3, 8, Math.PI, 0); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(74, 70 + Math.sin(t * 6) * 3, 8, 0, Math.PI); g.fill(); ink(2); g.beginPath(); g.arc(74, 70 + Math.sin(t * 6) * 3, 8, 0, Math.PI * 2); g.stroke(); g.fillStyle = "#ffd23f"; g.fillRect(6, 6, 90, 22); ink(2); g.strokeRect(6, 6, 90, 22); g.fillStyle = "#111"; g.font = `bold 11px ${FONT}`; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("nibble… nibble…", 12, 17); if (mode !== "load") sfx("SPLOOSH!", 74, 104, 22, -0.15, "#7ec8e3", "#1d6fa5"); });
      panel(3, mode === "load" ? 9 : 9, (w, h) => {
        if (mode === "load") {
          g.fillStyle = "#ffd23f"; g.fillRect(10, 10, 270, 26); ink(2); g.strokeRect(10, 10, 270, 26); g.fillStyle = "#111"; g.font = `bold 14px ${FONT}`; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("Meanwhile, your new Siakap installs…", 18, 24);
          const bx = 30, by = 66, bw = 400, bh = 40;
          g.fillStyle = "#fff"; g.fillRect(bx, by, bw, bh); g.beginPath(); g.rect(bx, by, bw * prog, bh); g.fillStyle = "#e63946"; g.fill(); half(0.35); ink(3); g.strokeRect(bx, by, bw, bh);
          fishV(bx + bw * prog, by + bh / 2, 0.55, 0, Math.sin(t * 10) * 3);
          g.fillStyle = "#111"; g.font = `900 22px ${FONT}`; g.textAlign = "right"; g.fillText(`${Math.round(prog * 100)}%`, bx + bw, by + bh + 22);
        } else if (mode === "catch") {
          g.fillStyle = "#fff8d0"; g.fillRect(0, 0, w, h); speedLines(300, 70, w, h);
          sea(w, h, 110, t); g.fillStyle = "rgba(0,0,0,0)";
          boatV(80, 112); manV(70, 112, 1.1, { grin: k > 1.6 });
          const u = clamp((k - 0.5) / 1.8), fx = lerp(330, 150, ease(u)), fy = lerp(120, 60, ease(u)) - Math.sin(Math.PI * u) * 40;
          ink(2); g.beginPath(); g.moveTo(90, 80); g.lineTo(fx - 30, fy); g.stroke();
          fishV(fx, fy, 1.1, -0.3 + u * 0.3, Math.sin(t * 20) * 4, -1);
          if (k > 0.3) sfx("SPLASH!", 330, 40, 40, -0.12);
          if (k > 1.6) bubble(160, 30, 60, 20, "GOT IT!!", [110, 60], 18);
        } else {
          g.fillStyle = "#fff8d0"; g.fillRect(0, 0, w, h);
          burst(230, 72, 120 + Math.sin(t * 6) * 4, 16, "#ffd23f"); g.beginPath(); g.rect(0, 0, w, h);
          manV(230, 138, 1.4, { up: true, grin: true });
          fishV(232, 62, 0.9, 0, Math.sin(t * 10) * 3, -1);
          bubble(370, 44, 76, 24, ("SIAKAP " + VER() + "!"), [300, 70], 17);
        }
      });
    }
    function draw(t, dt, st) {
      g.setTransform(2, 0, 0, 2, 0, 0);
      let cap;
      if (CTL.loading ?? t < T_L) { page(t, (CTL.prog ?? clamp(ease(t / T_L))), "load", st); cap = `Installing your new Siakap… ${Math.round((CTL.prog ?? clamp(ease(t / T_L))) * 100)}%  (new panels pop in as it goes)`; }
      else if (t < T_L + T_C) { page(t, t - T_L, "catch", st); cap = "SPLASH! It's on the line…"; }
      else if (t < T_L + T_C + T_S) { page(t, t - T_L - T_C, "show", st); cap = "What a catch!"; }
      else {
        const k = Math.min(T_B, t - T_L - T_C - T_S);
        if (k < 1.0) {
          page(t, 9, "show", st);
          const s = easeOutBack(clamp(k / 0.6)) * 330;
          g.save(); burst(240, 150, s, 18, "#ffd23f"); g.restore();
          if (k > 0.15) sfx("BOOM!", 240, 150, 30 + clamp(k / 0.6) * 60, -0.1);
          cap = "BOOM!";
        } else {
          const u = ease(clamp((k - 1.0) / 1.3)), s = lerp(W + H, -80, u);
          pageTurn(s, () => { g.fillStyle = "#ffd23f"; g.fillRect(0, 0, W, H); burst(240, 150, 330, 18, "#ffd23f"); sfx("BOOM!", 240, 150, 90, -0.1); });
          cap = ("Turn the page… Siakap " + VER() + " is ready!");
        }
      }
      return cap;
    }
    return { name: "Comic", W, H, pixel: false, TOTAL, draw,
      desc: "A comic book page with inked outlines, halftone dots, panels and sound effects. While it installs, panels pop onto the page one by one: him waiting with a '…' thought bubble, the siakap eyeing the hook with a '?', and the float with 'nibble… nibble…'. Under them is an inked progress bar the siakap rides along. Then come a SPLOOSH! and a SPLASH! action panel with speed lines and a 'GOT IT!!' speech bubble, and a starburst panel of him holding it up. The ending is a giant BOOM! burst, then the page turns to reveal the new window on the next page." };
  })();

  // =====================================================================
  // 18. LED BOARD: a dot-matrix sign, then it powers down to the window.
  // =====================================================================
  const led = (() => {
    const W = 480, H = 300, T_L = 6, T_C = 3.2, T_S = 3.0, T_B = 3.2, TOTAL = T_L + T_C + T_S + T_B + 1.6;
    const GW = 60, GH = 34, PITCH = 7.4, OXl = (W - GW * PITCH) / 2 + PITCH / 2, OYl = 18 + PITCH / 2;
    const [lc, lg] = offscreen(GW, GH);
    const FISHL = ["....FFF.....", "T.BBBBBBBB..", "TTSSSSSSSES.", "T.LLLLLLLL..", "....F..F...."];
    const FCL = { F: "#4aa0ff", B: "#2f7bff", S: "#9fd0ff", L: "#ffffff", E: "#ffcc00", T: "#4aa0ff" };
    const MANL = [".YY.", "YYYY", ".KK.", "JJJJ", ".JJ.", ".DD.", ".D.D"];
    const MCL = { Y: "#ffcc00", K: "#ffb080", J: "#ff3b3b", D: "#3b6bff" };
    function marquee(text, t, col, speed2 = 22) { const w = f5W(text) + 20, off = Math.floor(t * speed2) % w; font5(text, GW - off, 1, col); font5(text, GW - off + w, 1, col); }
    function waterL(t) { for (let x = 0; x < GW; x++) { const y = 24 + Math.round(Math.sin(x * 0.4 + t * 3) * 0.8); px(x, y, 1, 1, "#6fd0ff"); px(x, y + 1, 1, GH - y - 1, "#0a3a8a"); } }
    function sceneLED(t, mode, k, st) {
      px(0, 0, GW, GH, "#000");
      waterL(t);
      px(0, 23, 10, 1, "#8a5a2a"); spr(MANL, MCL, 3, 16);
      if (mode === "load") {
        marquee("UPDATING SIAKAP  ", t, "#ffaa00");
        spr(FISHL, FCL, Math.round(((t * 9) % (GW + 14)) - 13), 27);
        px(2, GH - 2, Math.round((GW - 4) * k), 1, "#33ff66"); px(2 + Math.round((GW - 4) * k), GH - 2, GW - 4 - Math.round((GW - 4) * k), 1, "#0a2a12");
        const p = `${Math.round(k * 100)}%`; font5(p, GW - 1 - f5W(p), 12, "#ffffff");
        pline({ x: 7, y: 17 }, { x: 18, y: 10 }, "#c08040"); pline({ x: 18, y: 10 }, { x: 22, y: 24 }, "#cccccc");
      } else if (mode === "catch") {
        if (Math.floor(t * 6) % 2) marquee("!! FISH ON !!  ", t, "#ff3b3b", 30);
        const u = clamp((k - 0.8) / 2.0);
        pline({ x: 7, y: 17 }, { x: 14, y: 8 }, "#c08040");
        const fx = lerp(40, 6, u), fy = lerp(27, 10, u) - Math.sin(Math.PI * u) * 12;
        if (k < 0.8) { pline({ x: 14, y: 8 }, { x: 40, y: 27 }, "#cccccc"); spr(FISHL, FCL, 40 + Math.round(Math.sin(t * 20)), 26, true); for (let i = 0; i < 5; i++) px(40 + rnd(-3, 12), 23 + rnd(-2, 1), 1, 1, "#ffffff"); }
        else if (k < 2.8) { pline({ x: 14, y: 8 }, { x: fx, y: fy + 2 }, "#cccccc"); spr(FISHL, FCL, Math.round(fx), Math.round(fy), true); }
        else spr(FISHL, FCL, 0, 9, true);
      } else {
        marquee(("NEW CATCH  SIAKAP " + VER() + "  "), t, null);
        spr(FISHL, FCL, 0, 9 + Math.round(Math.sin(t * 8) * 0.5), true);
        const n = Math.floor(t / 0.5); if (n !== st.fw) { st.fw = n; st.fwp = { x: 25 + Math.random() * 30, y: 10 + Math.random() * 8, t0: t, c: ["#ff3b3b", "#33ff66", "#ffcc00", "#ff55ff", "#4aa0ff"][n % 5] }; }
        if (st.fwp) { const a = t - st.fwp.t0, rr = a * 14; if (a < 0.6) for (let i = 0; i < 10; i++) { const an = (i / 10) * Math.PI * 2; px(st.fwp.x + Math.cos(an) * rr, st.fwp.y + Math.sin(an) * rr, 1, 1, st.fwp.c); } }
      }
    }
    const rainbow = (x, y) => `hsl(${(x * 8 + clock * 200) % 360},100%,60%)`;
    let base = null;
    const [glc, glg] = offscreen(GW * 2, GH * 2);
    function render(alphaBoard = 1) {
      if (!base) { const [bc, bgc] = offscreen(W * 2, H * 2); within(bgc, () => { g.setTransform(2, 0, 0, 2, 0, 0); housing(); g.fillStyle = "#17171c"; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { g.beginPath(); g.arc(OXl + x * PITCH, OYl + y * PITCH, 2.5, 0, Math.PI * 2); g.fill(); } }); base = bc; }
      g.drawImage(base, 0, 0, W, H);
      const id = lg.getImageData(0, 0, GW, GH).data;
      g.save(); g.globalAlpha = alphaBoard;
      glg.clearRect(0, 0, GW * 2, GH * 2); glg.filter = "blur(1.5px)"; glg.imageSmoothingEnabled = true; glg.drawImage(lc, 0, 0, GW * 2, GH * 2); glg.filter = "none";
      g.globalCompositeOperation = "lighter"; g.imageSmoothingEnabled = true; g.globalAlpha = 0.6 * alphaBoard;
      g.drawImage(glc, OXl - PITCH / 2, OYl - PITCH / 2, GW * PITCH, GH * PITCH);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = alphaBoard;
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        const i = (y * GW + x) * 4, r = id[i], gg = id[i + 1], b = id[i + 2];
        if (r + gg + b <= 40) continue;
        g.fillStyle = `rgb(${r},${gg},${b})`;
        g.beginPath(); g.arc(OXl + x * PITCH, OYl + y * PITCH, 2.9, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(OXl + x * PITCH - 1.2, OYl + y * PITCH - 1.6, 1.2, 1.2);
      }
      g.restore();
    }
    function housing() {
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#2b2d33"); gr.addColorStop(1, "#141518"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = "#050506"; g.fillRect(8, 10, W - 16, GH * PITCH + 12);
      for (const [x, y] of [[14, 6], [W - 14, 6], [14, H - 8], [W - 14, H - 8]]) { g.fillStyle = "#5a5d66"; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); g.strokeStyle = "#2a2c30"; g.beginPath(); g.moveTo(x - 2, y); g.lineTo(x + 2, y); g.stroke(); }
      g.fillStyle = "#8a8d96"; g.fillRect(W / 2 - 34, H - 15, 68, 11); g.fillStyle = "#2b2d33"; g.font = "bold 8px system-ui"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("SIAKAP SIGNS", W / 2, H - 9.5);
    }
    function crispWindow(t, a) {
      g.globalAlpha = a; const L = 80, T = 46, Wd = 320, Hd = 200;
      g.fillStyle = "rgba(0,0,0,.4)"; g.fillRect(L + 6, T + 8, Wd, Hd);
      g.fillStyle = "#101218"; g.fillRect(L, T, Wd, Hd); g.fillStyle = "#1b1e27"; g.fillRect(L, T, Wd, 26);
      g.fillStyle = "#ffaa00"; g.font = "bold 13px ui-monospace, Menlo, Consolas, monospace"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("SIAKAP", L + 12, T + 14);
      [["#33ff66", 0], ["#ffcc00", 1], ["#ff3b3b", 2]].forEach(([c, i]) => { g.fillStyle = c; g.beginPath(); g.arc(L + Wd - 50 + i * 16, T + 13, 4.5, 0, Math.PI * 2); g.fill(); });
      g.save(); g.translate(L + Wd / 2 - 48, T + 60); g.scale(8, 8); g.imageSmoothingEnabled = false; const prev = g; spr(FISHL, FCL, 0, 0); g.restore();
      g.fillStyle = "#ffffff"; g.font = "bold 22px ui-monospace, Menlo, Consolas, monospace"; g.textAlign = "center"; g.fillText(("SIAKAP " + VER()), L + Wd / 2, T + 140);
      g.fillStyle = "#33ff66"; g.font = "13px ui-monospace, Menlo, Consolas, monospace"; g.fillText("READY", L + Wd / 2, T + 168);
      g.globalAlpha = 1;
    }
    function draw(t, dt, st) {
      g.setTransform(2, 0, 0, 2, 0, 0);
      let cap;
      if (CTL.loading ?? t < T_L) { const p = (CTL.prog ?? clamp(ease(t / T_L))); within(lg, () => sceneLED(t, "load", p, st)); render(); cap = `Installing your new Siakap… ${Math.round(p * 100)}%`; }
      else if (t < T_L + T_C) { const k = t - T_L; within(lg, () => sceneLED(t, "catch", k, st)); render(); cap = k < 0.8 ? "!! FISH ON !!" : "Up it comes, dot by dot!"; }
      else if (t < T_L + T_C + T_S) {
        const k = t - T_L - T_C; within(lg, () => { sceneLED(t, "show", k, st); g.fillStyle = "#000"; g.fillRect(0, 0, GW, 9); const w = f5W(("NEW CATCH  SIAKAP " + VER() + "  ")) + 20, off = Math.floor(t * 22) % w; font5(("NEW CATCH  SIAKAP " + VER() + "  "), GW - off, 1, rainbow); font5(("NEW CATCH  SIAKAP " + VER() + "  "), GW - off + w, 1, rainbow); }); render(); cap = "NEW CATCH! The sign goes wild.";
      } else {
        const k = Math.min(T_B, t - T_L - T_C - T_S);
        within(lg, () => {
          px(0, 0, GW, GH, "#000");
          if (k < 0.6) { for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (Math.random() < 0.6) px(x, y, 1, 1, `hsl(${Math.random() * 360},100%,${40 + Math.random() * 30}%)`); }
          else if (k < 1.4) { const rows = Math.floor(((k - 0.6) / 0.8) * GH); px(4, 2, GW - 8, GH - 4, "#ffffff"); px(5, 3, GW - 10, GH - 6, "#101218"); px(5, 3, GW - 10, 4, "#ffaa00"); spr(FISHL, FCL, 24, 12); font5((VER()), 30 - f5W((VER())) / 2 + 0, 20, "#ffffff"); g.fillStyle = "#000"; g.fillRect(0, rows, GW, GH); }
          else { px(4, 2, GW - 8, GH - 4, "#ffffff"); px(5, 3, GW - 10, GH - 6, "#101218"); px(5, 3, GW - 10, 4, "#ffaa00"); spr(FISHL, FCL, 24, 12); font5((VER()), 30 - f5W((VER())) / 2, 20, "#ffffff"); const off = Math.floor(((k - 1.4) / 0.6) * GH); g.fillStyle = "#000"; g.fillRect(0, 0, GW, Math.min(GH, off)); }
        });
        if (k < 1.9) render();
        else { const u = easeOut(clamp((k - 1.9) / 0.8)); g.fillStyle = "#0b0c10"; g.fillRect(0, 0, W, H); g.save(); g.translate(W / 2, H / 2); g.scale(1 - u * 0.85, 1 - u * 0.85); g.rotate(u * 0.3); g.globalAlpha = 1 - u; g.translate(-W / 2, -H / 2); housing(); g.restore(); crispWindow(t, u); }
        cap = k < 0.6 ? "The sign glitches out…" : k < 1.9 ? "…redraws itself… then powers down" : ("…and the real window is behind it. Siakap " + VER());
      }
      return cap;
    }
    return { name: "LED Board", W, H, pixel: false, TOTAL, draw,
      desc: ("A dot-matrix LED sign in a metal case with screws and a nameplate. Every 'pixel' is a round glowing bulb, and the unlit ones stay visible. A marquee scrolls 'UPDATING SIAKAP', a tiny fish swims along, and a green LED bar fills with the percentage. Then '!! FISH ON !!' flashes red, and the fish leaps dot by dot to the little fisherman. A rainbow marquee scrolls 'NEW CATCH SIAKAP " + VER() + "' with LED fireworks. For the ending the sign glitches into colourful static, redraws itself as the window in LEDs, powers down row by row, and spins away to show the real window behind it.") };
  })();

  // =====================================================================
  // 19. WATERCOLOUR: the painting is the progress bar.
  // =====================================================================
  const water = (() => {
    const W = 480, H = 300, S = 2, T_L = 6.5, T_C = 3.2, T_S = 3.0, T_B = 3.2, TOTAL = T_L + T_C + T_S + T_B + 1.6;
    const mk = () => offscreen(W * S, H * S);
    const r = seeded(19);
    function washTo(ctx, pathFn, col, layers = 6, blur = 2) {
      ctx.save(); ctx.scale(S, S);
      for (let i = 0; i < layers; i++) { ctx.save(); ctx.globalAlpha = 0.16; ctx.filter = `blur(${blur + i * 0.5}px)`; ctx.translate((r() - 0.5) * 4, (r() - 0.5) * 4); ctx.fillStyle = col; ctx.beginPath(); pathFn(ctx); ctx.fill(); ctx.restore(); }
      ctx.save(); ctx.globalAlpha = 0.35; ctx.filter = "blur(0.6px)"; ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.beginPath(); pathFn(ctx); ctx.stroke(); ctx.restore();
      ctx.restore();
    }
    const wob = (ctx, pts) => { pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + (r() - 0.5) * 3, y + (r() - 0.5) * 3) : ctx.moveTo(x, y))); ctx.closePath(); };
    const L = {};
    const BX = 150, BY = 196;
    [["paper"], ["sky"], ["sun"], ["hills"], ["water"], ["boat"], ["man"]].forEach(([n]) => (L[n] = mk()));
    {
      const [pc, pg] = L.paper; pg.fillStyle = "#fbf6ec"; pg.fillRect(0, 0, W * S, H * S); for (let i = 0; i < 9000; i++) { pg.fillStyle = r() < 0.5 ? "rgba(140,110,70,.05)" : "rgba(255,255,255,.4)"; pg.fillRect(r() * W * S, r() * H * S, 1 + r() * 2, 1 + r() * 2); }
      washTo(L.sky[1], (c) => wob(c, [[0, 0], [W, 0], [W, 150], [360, 160], [200, 150], [0, 158]]), "#f2b98a", 7, 4);
      washTo(L.sky[1], (c) => wob(c, [[0, 0], [W, 0], [W, 80], [0, 90]]), "#9cc3dd", 6, 6);
      washTo(L.sun[1], (c) => c.arc(360, 92, 26, 0, Math.PI * 2), "#f7d26a", 6, 3);
      washTo(L.hills[1], (c) => wob(c, [[0, 170], [60, 128], [130, 150], [200, 118], [290, 148], [380, 124], [W, 150], [W, 185], [0, 185]]), "#7aa68a", 7, 3);
      washTo(L.hills[1], (c) => wob(c, [[0, 180], [90, 150], [180, 172], [260, 146], [360, 168], [W, 160], [W, 190], [0, 190]]), "#5a8a72", 6, 2);
      washTo(L.water[1], (c) => wob(c, [[0, 182], [W, 180], [W, H], [0, H]]), "#5b9bbf", 8, 3);
      washTo(L.water[1], (c) => wob(c, [[0, 240], [W, 236], [W, H], [0, H]]), "#3f7fa6", 6, 3);
      const lg = L.water[1]; lg.save(); lg.scale(S, S); lg.strokeStyle = "rgba(255,255,255,.45)"; lg.lineWidth = 1.5; for (let i = 0; i < 14; i++) { const x = r() * W, y = 195 + r() * 90; lg.beginPath(); lg.moveTo(x, y); lg.quadraticCurveTo(x + 15, y - 3, x + 30, y); lg.stroke(); } lg.restore();
      washTo(L.boat[1], (c) => wob(c, [[BX - 60, BY - 6], [BX + 60, BY - 6], [BX + 44, BY + 14], [BX - 44, BY + 14]]), "#8b5a3c", 7, 1.5);
      washTo(L.man[1], (c) => wob(c, [[BX - 12, BY - 6], [BX + 8, BY - 6], [BX + 6, BY - 40], [BX - 10, BY - 40]]), "#c0392b", 6, 1.2);
      washTo(L.man[1], (c) => c.arc(BX - 2, BY - 49, 9, 0, Math.PI * 2), "#e8b48a", 5, 1);
      washTo(L.man[1], (c) => wob(c, [[BX - 26, BY - 54], [BX + 22, BY - 54], [BX - 2, BY - 72]]), "#e0b050", 6, 1);
    }
    const [fishC, fg2] = offscreen(120 * S, 70 * S);
    washTo(fg2, (c) => { c.moveTo(92, 36); c.quadraticCurveTo(70, 10, 40, 18); c.quadraticCurveTo(20, 24, 14, 36); c.quadraticCurveTo(22, 50, 44, 50); c.quadraticCurveTo(76, 52, 92, 36); }, "#8aa1b5", 7, 1.4);
    washTo(fg2, (c) => { c.moveTo(16, 36); c.lineTo(2, 20); c.lineTo(6, 36); c.lineTo(2, 52); c.closePath(); }, "#6d859a", 5, 1);
    washTo(fg2, (c) => { c.moveTo(36, 20); c.lineTo(46, 6); c.lineTo(60, 16); c.closePath(); }, "#6d859a", 4, 1);
    washTo(fg2, (c) => { c.moveTo(30, 40); c.quadraticCurveTo(60, 50, 88, 38); c.lineTo(80, 46); c.quadraticCurveTo(50, 54, 30, 40); }, "#e8eef3", 4, 1);
    { fg2.save(); fg2.scale(S, S); fg2.fillStyle = "#2b2d42"; fg2.beginPath(); fg2.arc(78, 30, 2.4, 0, Math.PI * 2); fg2.fill(); fg2.strokeStyle = "rgba(40,50,70,.6)"; fg2.lineWidth = 0.8; fg2.beginPath(); fg2.moveTo(92, 36); fg2.quadraticCurveTo(70, 10, 40, 18); fg2.quadraticCurveTo(20, 24, 14, 36); fg2.quadraticCurveTo(22, 50, 44, 50); fg2.quadraticCurveTo(76, 52, 92, 36); fg2.stroke(); fg2.restore(); }
    const ORDER = [["sky", 0, 0.18], ["sun", 0.14, 0.24], ["hills", 0.22, 0.38], ["water", 0.38, 0.56], ["boat", 0.56, 0.68], ["man", 0.68, 0.8]];
    function reveal(layer, f, t) {
      if (f <= 0) return;
      g.save();
      if (f < 1) { const edge = f * (W + 60) - 30; g.beginPath(); g.moveTo(-10, -10); for (let y = -10; y <= H + 10; y += 10) g.lineTo(edge + Math.sin(y * 0.09 + layer.length) * 14 + Math.sin(y * 0.31) * 5, y); g.lineTo(-10, H + 10); g.closePath(); g.clip(); }
      g.drawImage(L[layer][0], 0, 0, W, H); g.restore();
    }
    function brush(x, y) { g.save(); g.translate(x, y); g.rotate(-0.6); g.fillStyle = "#6d4c41"; g.fillRect(-2, -46, 4, 34); g.fillStyle = "#b0b0b0"; g.fillRect(-3, -14, 6, 6); g.fillStyle = "#3a2a1e"; g.beginPath(); g.moveTo(-3, -8); g.quadraticCurveTo(0, 6, 3, -8); g.fill(); g.restore(); }
    function fish(x, y, rot, sc, flip = 1) { g.save(); g.translate(x, y); g.rotate(rot); g.scale(sc * flip, sc); g.drawImage(fishC, -60, -36, 120, 70); g.restore(); }
    function drop(x, y, rr, col, a) { g.save(); g.globalAlpha = a; g.filter = "blur(1.5px)"; g.fillStyle = col; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill(); g.filter = "none"; g.globalAlpha = a * 0.7; g.strokeStyle = col; g.lineWidth = 1; g.stroke(); g.restore(); }
    let allC = null;
    function all() { if (!allC) { const [c, cg] = offscreen(W * S, H * S); cg.drawImage(L.paper[0], 0, 0); for (const [n] of ORDER) cg.drawImage(L[n][0], 0, 0); allC = c; } g.drawImage(allC, 0, 0, W, H); }
    function draw(t, dt, st) {
      g.setTransform(2, 0, 0, 2, 0, 0);
      let cap;
      if (CTL.loading ?? t < T_L) {
        const p = (CTL.prog ?? clamp(ease(t / T_L)));
        g.drawImage(L.paper[0], 0, 0, W, H);
        let bx = 0, by = 0;
        for (const [n, a, b] of ORDER) { const f = clamp((p - a) / (b - a)); reveal(n, f, t); if (f > 0 && f < 1) { bx = f * (W + 60) - 30; by = 150 + Math.sin(t * 9) * 80; } }
        const ff = clamp((p - 0.8) / 0.2);
        if (ff > 0) { g.save(); g.globalAlpha = ff; fish(330, 236, 0, 1); g.restore(); if (ff < 1) { bx = 330 + Math.sin(t * 10) * 40; by = 236 + Math.cos(t * 7) * 10; } }
        if (p < 1) brush(bx, by);
        g.fillStyle = "rgba(60,50,40,.55)"; g.font = "italic 16px Georgia, 'Times New Roman', serif"; g.textAlign = "right"; g.fillText(`${Math.round(p * 100)}%`, W - 16, H - 14);
        cap = `Installing your new Siakap… ${Math.round(p * 100)}%  (the painting is the progress bar)`;
      } else if (t < T_L + T_C) {
        const k = t - T_L; all();
        const u = clamp((k - 0.6) / 2.2), hx = BX + 12, hy = BY - 84;
        const fx = k < 0.6 ? 330 + Math.sin(k * 30) * 4 : lerp(330, hx, ease(u)), fy = k < 0.6 ? 236 : lerp(236, hy, ease(u)) - Math.sin(Math.PI * u) * 90;
        g.strokeStyle = "rgba(60,50,40,.7)"; g.lineWidth = 1; g.beginPath(); g.moveTo(BX + 4, BY - 40); g.quadraticCurveTo(BX + 60, BY - 120, BX + 110, BY - 96); g.lineTo(fx - 40, fy); g.stroke();
        if (k > 0.6 && !st.spl) { st.spl = true; st.d = Array.from({ length: 22 }, () => ({ x: 330 + rnd(-30, 30), y: 230, vx: rnd(-60, 60), vy: -rnd(60, 160), rr: rnd(2, 6), l: 1.4 })); }
        for (const d of st.d || []) { d.vy += 200 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.l -= dt; if (d.l > 0) drop(d.x, d.y, d.rr, "#5b9bbf", clamp(d.l)); }
        fish(fx, fy, k < 0.6 ? Math.sin(k * 30) * 0.1 : -u * 6.28 * 0.5 + Math.sin(t * 12) * 0.1, 0.9, -1);
        cap = k < 0.6 ? "Installed! The painted fish comes alive…" : "…and leaps out of the painting!";
      } else if (t < T_L + T_C + T_S) {
        const k = t - T_L - T_C; all();
        fish(BX - 2, BY - 92 + Math.sin(t * 3) * 2, Math.sin(t * 2) * 0.05, 0.8, -1);
        st.sp = st.sp || Array.from({ length: 16 }, (_, i) => ({ x: 40 + ((i * 97) % 400), y: 30 + ((i * 53) % 120), rr: 4 + (i % 5) * 3, c: ["#e76f51", "#f4a261", "#e9c46a", "#2a9d8f", "#c0392b", "#9b5de5"][i % 6], d: i * 0.12 }));
        for (const s of st.sp) { const a = clamp((k - s.d) / 0.3); if (a > 0) drop(s.x, s.y, s.rr * easeOutBack(a), s.c, 0.55); }
        const tw = clamp((k - 0.5) / 1.2);
        g.save(); g.beginPath(); g.rect(0, 0, 120 + tw * 300, H); g.clip(); g.fillStyle = "rgba(43,45,66,.85)"; g.font = "italic 600 34px Georgia, 'Times New Roman', serif"; g.textAlign = "center"; g.fillText(("Siakap " + VER()), 300, 66); g.restore();
        cap = "What a catch! Freshly painted.";
      } else {
        const k = Math.min(T_B, t - T_L - T_C - T_S); all();
        const rr = easeIn(clamp(k / 1.2)) * 420;
        g.save(); g.filter = "blur(8px)"; g.globalAlpha = 0.9; g.fillStyle = "#4f86a8"; g.beginPath(); for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.2) { const q = rr * (1 + Math.sin(a * 5 + t) * 0.08); a ? g.lineTo(BX + Math.cos(a) * q, BY - 92 + Math.sin(a) * q) : g.moveTo(BX + q, BY - 92); } g.fill(); g.restore();
        if (k > 1.1) {
          const a = clamp((k - 1.1) / 0.6), Lx = 90, Ty = 50, Wd = 300, Hd = 200;
          g.save(); g.globalAlpha = a; g.filter = "blur(2px)"; g.fillStyle = "#fbf6ec"; g.fillRect(Lx, Ty, Wd, Hd); g.filter = "none";
          g.drawImage(L.paper[0], Lx * S, Ty * S, Wd * S, Hd * S, Lx, Ty, Wd, Hd);
          g.strokeStyle = "rgba(43,45,66,.7)"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(Lx + 2, Ty + 1); g.lineTo(Lx + Wd - 1, Ty + 3); g.lineTo(Lx + Wd + 1, Ty + Hd - 2); g.lineTo(Lx - 1, Ty + Hd); g.closePath(); g.stroke();
          g.fillStyle = "rgba(79,134,168,.6)"; g.fillRect(Lx, Ty, Wd, 26); g.fillStyle = "#fbf6ec"; g.font = "italic 600 14px Georgia, serif"; g.textAlign = "left"; g.fillText("Siakap", Lx + 12, Ty + 18);
          g.restore();
          if (k > 1.6) { const b = clamp((k - 1.6) / 0.6); g.save(); g.globalAlpha = b; fish(240, 132 + Math.sin(t * 2) * 2, 0, 0.9); g.fillStyle = "rgba(43,45,66,.85)"; g.font = "italic 600 26px Georgia, serif"; g.textAlign = "center"; g.fillText(("Siakap " + VER()), 240, 208); g.font = "italic 14px Georgia, serif"; g.fillStyle = "rgba(43,45,66,.6)"; g.fillText("Freshly painted.", 240, 230); g.restore(); }
        }
        cap = k < 1.1 ? "A wash of colour floods the page…" : ("…and dries into the new window. Siakap " + VER());
      }
      return cap;
    }
    return { name: "Watercolour", W, H, pixel: false, TOTAL, draw,
      desc: ("A watercolour on textured paper. The progress bar is the painting itself: a brush paints the sky, sun, hills, water, boat and fisherman in turn, each with soft bleeding edges and wobbly wet borders. At the end it paints the siakap. Then the painted fish comes alive and leaps out of the water with watercolour droplets. Paint splatters bloom around him and 'Siakap " + VER() + "' is written across the sky by hand. For the ending a wash of blue floods the page and dries into the new window, painted on the same paper.") };
  })();

  // =====================================================================
  // 20. HOLOGRAM: a 3D wireframe scan in a dark room.
  // =====================================================================
  const holo = (() => {
    const W = 480, H = 300, T_L = 6, T_C = 3.4, T_S = 3.0, T_B = 3.2, TOTAL = T_L + T_C + T_S + T_B + 1.6;
    const MONO = "ui-monospace, Menlo, Consolas, monospace";
    let cam = { th: 0.6, ph: 0.42, d: 22, tx: 0, ty: 1, tz: 0 };
    function proj(p) {
      const ct = Math.cos(cam.th), stt = Math.sin(cam.th), cp = Math.cos(cam.ph), sp = Math.sin(cam.ph);
      let x = p[0] - cam.tx, y = p[1] - cam.ty, z = p[2] - cam.tz;
      let x1 = x * ct - z * stt, z1 = x * stt + z * ct;
      let y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      const zc = z2 + cam.d, f = 260 / Math.max(0.5, zc);
      return { x: W / 2 + x1 * f, y: H / 2 - y2 * f + 20, z: zc };
    }
    const lines = (segs, col, w = 1) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (const [a, b] of segs) { const A = proj(a), B = proj(b); if (A.z < 1 || B.z < 1) continue; g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); } g.stroke(); };
    const RINGS = 12, RP = 10;
    const prof = (u) => (u < 0.85 ? Math.pow(Math.sin(Math.PI * Math.min(1, (u + 0.04) / 0.9)), 0.7) : 0.12);
    /** The fish's wireframe, built ring by ring (head first). */
    function fishSegs(pos, yaw, built, t, s = 1) {
      const segs = [], rings = [], n = Math.floor(built * RINGS + 1e-6);
      const tf = (x, y, z) => { const c = Math.cos(yaw), si = Math.sin(yaw); return [pos[0] + (x * c - z * si) * s, pos[1] + y * s, pos[2] + (x * si + z * c) * s]; };
      for (let i = 0; i < RINGS; i++) {
        const u = i / (RINGS - 1), x = 3 - u * 6, ry = 1.25 * prof(u), rz = 0.55 * prof(u), wag = u > 0.5 ? Math.sin(t * 8) * 0.4 * (u - 0.5) : 0;
        rings.push(Array.from({ length: RP }, (_, j) => { const a = (j / RP) * Math.PI * 2; return tf(x, Math.sin(a) * ry + (Math.sin(a) > 0 ? 0.15 * prof(u) : 0), Math.cos(a) * rz + wag); }));
      }
      for (let i = 0; i < n; i++) { for (let j = 0; j < RP; j++) segs.push([rings[i][j], rings[i][(j + 1) % RP]]); if (i > 0) for (let j = 0; j < RP; j += 2) segs.push([rings[i - 1][j], rings[i][j]]); }
      if (n >= RINGS) { const wag = Math.sin(t * 8) * 0.25, a = tf(-3, 0, wag), b = tf(-4.4, 1.3, wag * 1.6), c = tf(-4.4, -1.3, wag * 1.6), d = tf(-3.8, 0, wag * 1.3); segs.push([a, b], [b, d], [d, c], [c, a]); const f1 = tf(-0.5, 1.2, 0), f2 = tf(0.2, 1.9, 0), f3 = tf(1.2, 1.25, 0); segs.push([f1, f2], [f2, f3]); }
      return { segs, scan: n < RINGS ? rings[Math.min(n, RINGS - 1)] : null, eye: tf(2.4, 0.35, 0.35) };
    }
    function grid(t, impact) {
      const segs = [], N = 10, S = 2.2, hgt = (x, z) => Math.sin(x * 0.5 + t * 1.5) * 0.18 + Math.sin(z * 0.6 - t) * 0.12 + (impact ? Math.sin(Math.hypot(x - impact[0], z - impact[2]) * 1.4 - (t - impact[3]) * 8) * 0.5 * Math.exp(-(t - impact[3]) * 1.2) * Math.exp(-Math.hypot(x - impact[0], z - impact[2]) * 0.12) : 0);
      for (let i = -N; i <= N; i++) for (let j = -N; j < N; j++) { segs.push([[i * S, hgt(i * S, j * S), j * S], [i * S, hgt(i * S, (j + 1) * S), (j + 1) * S]]); segs.push([[j * S, hgt(j * S, i * S), i * S], [(j + 1) * S, hgt((j + 1) * S, i * S), i * S]]); }
      return segs;
    }
    const BOAT = [-8, 0, 4];
    function boatMan(t, up) {
      const segs = [], b = (x, y, z) => [BOAT[0] + x, BOAT[1] + y, BOAT[2] + z];
      const hull = [[-3, 0.6, -1.2], [3, 0.6, -1.2], [4, 0.8, 0], [3, 0.6, 1.2], [-3, 0.6, 1.2], [-4, 0.8, 0]].map(([x, y, z]) => b(x, y, z));
      const keel = hull.map(([x, y, z]) => [x * 0.9 + BOAT[0] * 0.1, y - 0.9, (z - BOAT[2]) * 0.5 + BOAT[2]]);
      for (let i = 0; i < 6; i++) { segs.push([hull[i], hull[(i + 1) % 6]], [keel[i], keel[(i + 1) % 6]], [hull[i], keel[i]]); }
      const body = [0, 1, 2, 3].map((j) => { const a = (j / 4) * Math.PI * 2; return [b(Math.cos(a) * 0.45, 0.8, Math.sin(a) * 0.45), b(Math.cos(a) * 0.35, 2.4, Math.sin(a) * 0.35)]; });
      body.forEach(([lo, hi], j) => { segs.push([lo, hi], [lo, body[(j + 1) % 4][0]], [hi, body[(j + 1) % 4][1]]); });
      for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2, a2 = ((j + 1) / 8) * Math.PI * 2; segs.push([b(Math.cos(a) * 0.4, 2.9 + Math.sin(a) * 0.4, 0), b(Math.cos(a2) * 0.4, 2.9 + Math.sin(a2) * 0.4, 0)], [b(Math.cos(a) * 1.1, 3.25, Math.sin(a) * 1.1), b(Math.cos(a2) * 1.1, 3.25, Math.sin(a2) * 1.1)], [b(Math.cos(a) * 1.1, 3.25, Math.sin(a) * 1.1), b(0, 3.9, 0)]); }
      const sh = b(0, 2.2, 0);
      if (up) segs.push([sh, b(-0.6, 4.4, 0)], [sh, b(0.6, 4.4, 0)]);
      else segs.push([sh, b(1.2, 1.9, 0)], [b(1.2, 1.9, 0), b(6.5, 5.5, -1)]);
      return { segs, tip: b(6.5, 5.5, -1), hands: b(0, 5.2, 0) };
    }
    function glowLines(segs, a = 1, w = 1.2) { g.save(); g.globalCompositeOperation = "lighter"; lines(segs, `rgba(60,200,255,${0.18 * a})`, w + 3); lines(segs, `rgba(110,235,255,${0.75 * a})`, w); g.restore(); }
    function room(t) {
      const gr = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 320); gr.addColorStop(0, "#071a2a"); gr.addColorStop(1, "#01060c"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    function hud(t, label, pct) {
      g.save(); g.strokeStyle = "rgba(110,235,255,.7)"; g.lineWidth = 1.5;
      for (const [x, y, sx, sy] of [[14, 14, 1, 1], [W - 14, 14, -1, 1], [14, H - 14, 1, -1], [W - 14, H - 14, -1, -1]]) { g.beginPath(); g.moveTo(x, y + sy * 20); g.lineTo(x, y); g.lineTo(x + sx * 20, y); g.stroke(); }
      g.fillStyle = "rgba(150,240,255,.9)"; g.font = `11px ${MONO}`; g.textAlign = "left"; g.textBaseline = "top"; g.fillText(label, 24, 22);
      if (pct != null) { g.fillText(`SCAN ${String(Math.round(pct * 100)).padStart(3, " ")}%`, 24, 38); g.strokeRect(24, 54, 120, 6); g.fillRect(24, 54, 120 * pct, 6); }
      const cx = W - 52, cy = 52; g.beginPath(); g.arc(cx, cy, 26, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(cx, cy, 14, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(t * 3) * 26, cy + Math.sin(t * 3) * 26); g.stroke();
      g.restore();
      g.fillStyle = "rgba(0,0,0,.18)"; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
      if (Math.random() < 0.04) { g.fillStyle = "rgba(110,235,255,.06)"; g.fillRect(0, 0, W, H); }
    }
    function draw(t, dt, st) {
      g.setTransform(2, 0, 0, 2, 0, 0);
      let cap;
      room(t);
      const fishHome = [3, 0.2, -2];
      if (CTL.loading ?? t < T_L) {
        const p = (CTL.prog ?? clamp(ease(t / T_L)));
        cam = { th: 0.6 + t * 0.12, ph: 0.4, d: 22, tx: -1, ty: 1, tz: 0 };
        glowLines(grid(t, null), 0.35, 0.8);
        glowLines(boatMan(t, false).segs, 0.9);
        const f = fishSegs([fishHome[0], 1.6 + Math.sin(t * 2) * 0.2, fishHome[2]], t * 0.4, p, t);
        glowLines(f.segs, 1, 1.3);
        if (f.scan) { g.save(); g.globalCompositeOperation = "lighter"; g.strokeStyle = "rgba(255,120,220,.9)"; g.shadowColor = "#ff60d0"; g.shadowBlur = 10; g.lineWidth = 2; g.beginPath(); f.scan.forEach((q, j) => { const P2 = proj(q); j ? g.lineTo(P2.x, P2.y) : g.moveTo(P2.x, P2.y); }); g.closePath(); g.stroke(); g.restore(); }
        hud(t, ("> BUILDING MODEL: SIAKAP " + VER()), p);
        cap = `Installing your new Siakap… ${Math.round(p * 100)}%  (the model is scanned ring by ring)`;
      } else if (t < T_L + T_C) {
        const k = t - T_L;
        cam = { th: 0.6 + T_L * 0.12 + k * 0.25, ph: 0.4 + k * 0.03, d: 22 - k * 1.5, tx: lerp(-1, -6, clamp(k / 3)), ty: 1.5, tz: lerp(0, 3, clamp(k / 3)) };
        const u = clamp((k - 0.6) / 2.4), bm = boatMan(t, k > 3.0);
        let fp;
        if (k < 0.6) fp = [fishHome[0], lerp(1.6, -0.6, k / 0.6), fishHome[2]];
        else { if (!st.imp) st.imp = [fishHome[0], 0, fishHome[2], t]; fp = [lerp(fishHome[0], bm.hands[0], ease(u)), lerp(-0.6, bm.hands[1] + 0.6, ease(u)) + Math.sin(Math.PI * u) * 6, lerp(fishHome[2], bm.hands[2], ease(u))]; }
        glowLines(grid(t, st.imp), 0.35, 0.8);
        glowLines(bm.segs, 0.9);
        const f = fishSegs(fp, -0.8 + u * 2, 1, t, 0.8);
        glowLines(f.segs, 1, 1.3);
        if (k > 0.6 && k < 3.0) { const A = proj(bm.tip), B = proj(fp); g.save(); g.globalCompositeOperation = "lighter"; g.strokeStyle = "rgba(255,120,220,.8)"; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); g.restore(); }
        hud(t, k < 0.6 ? "> MODEL COMPLETE. DIVING…" : "> TARGET HOOKED. RETRIEVING", null);
        cap = k < 0.6 ? "Installed! The model dives into the grid…" : "…and he hauls it out in 3D.";
      } else if (t < T_L + T_C + T_S) {
        const k = t - T_L - T_C;
        cam = { th: 0.6 + T_L * 0.12 + T_C * 0.25 + k * 0.7, ph: 0.32, d: 15, tx: -8, ty: 3, tz: 4 };
        const bm = boatMan(t, true);
        glowLines(grid(t, st.imp), 0.3, 0.8); glowLines(bm.segs, 0.9);
        const f = fishSegs([bm.hands[0], bm.hands[1] + 0.6, bm.hands[2]], t * 0.5, 1, t, 0.55); glowLines(f.segs, 1, 1.3);
        const E = proj([bm.hands[0], bm.hands[1] + 2.2, bm.hands[2]]);
        g.save(); g.strokeStyle = "rgba(110,235,255,.8)"; g.beginPath(); g.moveTo(E.x, E.y); g.lineTo(E.x + 50, E.y - 30); g.lineTo(E.x + 170, E.y - 30); g.stroke(); g.fillStyle = "rgba(150,240,255,.95)"; g.font = `bold 13px ${MONO}`; g.textAlign = "left"; g.textBaseline = "bottom"; g.fillText(("SIAKAP " + VER()), E.x + 54, E.y - 33); g.font = `10px ${MONO}`; g.textBaseline = "top"; g.fillText("STATUS: CAUGHT", E.x + 54, E.y - 27); g.restore();
        hud(t, "> TARGET ACQUIRED", null);
        cap = "What a catch! The camera circles him.";
      } else {
        const k = Math.min(T_B, t - T_L - T_C - T_S);
        if (!st.pts) {
          cam = { th: 0.6 + T_L * 0.12 + T_C * 0.25 + T_S * 0.7, ph: 0.32, d: 15, tx: -8, ty: 3, tz: 4 };
          const bm = boatMan(t, true), f = fishSegs([bm.hands[0], bm.hands[1] + 0.6, bm.hands[2]], t * 0.5, 1, t, 0.55);
          const src = []; for (const [a, b] of [...bm.segs, ...f.segs, ...grid(t, null).filter((_, i) => i % 6 === 0)]) { const A = proj(a), B = proj(b); if (A.z > 1) src.push(A); if (B.z > 1) src.push(B); }
          const L = 100, T = 60, Wd = 280, Hd = 180, tg = [];
          for (let x = L; x <= L + Wd; x += 4) tg.push([x, T], [x, T + Hd], [x, T + 22]);
          for (let y = T; y <= T + Hd; y += 4) tg.push([L, y], [L + Wd, y]);
          st.pts = src.slice(0, 700).map((p, i) => ({ sx: p.x, sy: p.y, vx: rnd(-1, 1) * 160, vy: rnd(-1, 1) * 160, tx: tg[i % tg.length][0], ty: tg[i % tg.length][1], d: Math.random() * 0.3 }));
        }
        g.save(); g.globalCompositeOperation = "lighter"; g.fillStyle = "rgba(130,240,255,.9)";
        for (const p of st.pts) {
          let x, y;
          if (k < 0.6) { const u = easeOut(k / 0.6); x = p.sx + p.vx * u * 0.6; y = p.sy + p.vy * u * 0.6; }
          else { const u = ease(clamp((k - 0.6 - p.d) / 0.9)); const ex = p.sx + p.vx * 0.6, ey = p.sy + p.vy * 0.6; x = lerp(ex, p.tx, u); y = lerp(ey, p.ty, u); }
          g.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
        }
        g.restore();
        if (k > 1.8) {
          const a = clamp((k - 1.8) / 0.6), L = 100, T = 60, Wd = 280, Hd = 180;
          g.save(); g.globalAlpha = a; g.fillStyle = "rgba(8,24,40,.96)"; g.fillRect(L, T, Wd, Hd); g.strokeStyle = "#6eebff"; g.shadowColor = "#6eebff"; g.shadowBlur = 10; g.lineWidth = 1.5; g.strokeRect(L, T, Wd, Hd); g.shadowBlur = 0;
          g.fillStyle = "rgba(110,235,255,.15)"; g.fillRect(L, T, Wd, 22); g.fillStyle = "#bff6ff"; g.font = `bold 12px ${MONO}`; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("SIAKAP", L + 10, T + 11);
          cam = { th: t * 0.8, ph: 0.25, d: 12, tx: 0, ty: 0, tz: 0 };
          const save = proj; const f = fishSegs([0, 0, 0], 0, 1, t, 0.7);
          g.save(); g.beginPath(); g.rect(L, T + 22, Wd, Hd - 22); g.clip(); g.translate(0, -36); glowLines(f.segs, 1, 1.2); g.restore();
          g.fillStyle = "#e8fbff"; g.font = `bold 18px ${MONO}`; g.textAlign = "center"; g.fillText(("SIAKAP " + VER()), W / 2, T + Hd - 34); g.fillStyle = "rgba(150,240,255,.8)"; g.font = `11px ${MONO}`; g.fillText("> READY_", W / 2, T + Hd - 14);
          g.restore();
        }
        hud(t, k < 0.6 ? "> DECOMPILING SCENE…" : "> ASSEMBLING WINDOW", null);
        cap = k < 0.6 ? "The scene breaks into points…" : ("…which reassemble into the new window. Siakap " + VER());
      }
      return cap;
    }
    return { name: "Hologram", W, H, pixel: false, TOTAL, draw,
      desc: ("A real 3D wireframe hologram in a dark room, with glowing cyan lines, scanlines, flicker and a HUD with a sweeping radar. The camera slowly orbits a wavy wireframe sea, a wireframe boat and fisherman, and a 3D siakap. Progress is the siakap being scanned ring by ring by a pink laser. When it's done the model dives into the grid, the water ripples out in 3D, and he hauls it out while the camera swings around. A label snaps on: 'SIAKAP " + VER() + ", STATUS: CAUGHT'. For the ending the whole scene breaks apart into glowing points, which fly back together to form the new window with the 3D fish spinning inside.") };
  })();

  
export const designs = { island, below, comic, led, water, holo };
export function run(d, ctx, t, dt, st, now) {
  g = ctx; clock = now;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  return d.draw(t, dt, st);
}
