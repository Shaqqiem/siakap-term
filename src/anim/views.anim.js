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
  function seeded(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(",")})`; };
  function px(x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); }
  function circleFill(cx, cy, r, c) { r = Math.round(r); cx = Math.round(cx); cy = Math.round(cy); for (let dy = -r; dy <= r; dy++) { const w = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy))); px(cx - w, cy + dy, 2 * w + 1, 1, c); } }
  function pline(a, b, c, w = 1) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let i = 0; i <= n; i++) px(a.x + ((b.x - a.x) * i) / n - (w - 1) / 2, a.y + ((b.y - a.y) * i) / n - (w - 1) / 2, w, w, c);
  }

  // A 5x7 pixel font (only what these three need).
  const F5 = {
    0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"], 1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    2: ["01110", "10001", "00001", "00010", "00100", "01000", "11111"], 3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"], 5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    6: ["00110", "01000", "10000", "11110", "10001", "10001", "01110"], 7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"], 9: ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
    ".": ["00", "00", "00", "00", "00", "11", "11"], "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
    S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"], I: ["111", "010", "010", "010", "010", "010", "111"],
    A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"], K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"], " ": ["000", "000", "000", "000", "000", "000", "000"],
  };
  const f5W = (t, s = 1) => { let w = 0; for (const ch of t) w += (F5[ch] || F5[" "])[0].length + 1; return (w - 1) * s; };
  function font5(t, x, y, c, s = 1) {
    for (const ch of t) { const gl = F5[ch] || F5[" "], w = gl[0].length; for (let r = 0; r < 7; r++) for (let k = 0; k < w; k++) if (gl[r][k] === "1") px(x + k * s, y + r * s, s, s, c); x += (w + 1) * s; }
  }

  // =====================================================================
  // 12. KOI POND: straight down from above.
  // =====================================================================
  const pond = (() => {
    const W = 160, H = 120;
    const T_L = 6, T_C = 3.6, T_S = 2.8, T_B = 3.4, TOTAL = T_L + T_C + T_S + T_B + 1.6;
    const CX = 80, CY = 52, RX = 68, RY = 42;
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const edge = (x, y) => { const a = Math.atan2((y - CY) / RY, (x - CX) / RX); const w = 1 + Math.sin(a * 3) * 0.04 + Math.sin(a * 5 + 1) * 0.03; return Math.hypot((x - CX) / RX, (y - CY) / RY) / w; };
    const hsh = (x, y) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
    const bg = document.createElement("canvas"); bg.width = W; bg.height = H;
    {
      const b = bg.getContext("2d");
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const e = edge(x, y), by = BAYER[(y % 4) * 4 + (x % 4)] / 16;
        let c;
        if (e < 0.93) { const d = (1 - e) * 2.4 + by; c = d > 1.9 ? "#1d4b52" : d > 1.1 ? "#265b5d" : "#2f6f6a"; }
        else if (e < 1.08) { c = hsh(Math.floor(x / 4), Math.floor(y / 3)) < 0.5 ? "#8a8f86" : "#73786f"; if (x % 4 === 0 || y % 3 === 0) c = "#5a5f58"; }
        else { const h = hsh(x, y); c = h < 0.15 ? "#3f6a2e" : h > 0.94 ? "#6a9a4a" : "#4f7a3a"; }
        b.fillStyle = c; b.fillRect(x, y, 1, 1);
      }
      b.fillStyle = "#9a6a3e"; b.fillRect(56, 98, 48, 22);
      b.fillStyle = "#7a5030"; for (let y = 98; y < 120; y += 4) b.fillRect(56, y, 48, 1);
      b.fillStyle = "#5a3a22"; b.fillRect(56, 98, 1, 22); b.fillRect(103, 98, 1, 22);
      b.fillStyle = "#c4955e"; for (let y = 100; y < 120; y += 4) { b.fillRect(59, y, 1, 1); b.fillRect(100, y, 1, 1); }
    }
    const caus = Array.from({ length: 34 }, (_, i) => ({ a: i * 0.9, r: 0.15 + ((i * 37) % 70) / 100, ph: i }));
    const pads = Array.from({ length: 8 }, (_, i) => ({ a: (i / 8) * Math.PI * 2 + 0.35, r: 0.72 + (i % 2) * 0.08, size: 5 + (i % 3), notch: i * 1.7 }));
    const buf = document.createElement("canvas"); buf.width = W; buf.height = H;
    const bufg = buf.getContext("2d");

    function steer(sp, s, tx, ty, spd, turn, dt) {
      const h = sp[0], want = Math.atan2(ty - h.y, tx - h.x);
      let d = want - s.dir; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      s.dir += clamp(d, -turn * dt, turn * dt);
      h.x += Math.cos(s.dir) * spd * dt; h.y += Math.sin(s.dir) * spd * dt;
      follow(sp, 2.2);
    }
    function follow(sp, seg) { for (let i = 1; i < sp.length; i++) { const a = sp[i - 1], b = sp[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; b.x = a.x + (dx / d) * seg; b.y = a.y + (dy / d) * seg; } }
    const R = [2.0, 2.6, 3.0, 3.1, 3.0, 2.8, 2.5, 2.1, 1.7, 1.3, 1.0, 0.8];
    function topFish(sp, t, s = 1, sh = 2, shCol = "#1b474a") {
      const n = sp.length;
      const P = sp.map((p, i) => {
        const q = sp[Math.min(i + 1, n - 1)], r0 = sp[Math.max(i - 1, 0)], dx = r0.x - q.x, dy = r0.y - q.y, d = Math.hypot(dx, dy) || 1;
        const fx = dx / d, fy = dy / d, nx = -fy, ny = fx, w = Math.sin(t * 12 - i * 0.8) * 0.7 * (i / n);
        return { x: p.x + nx * w, y: p.y + ny * w, fx, fy, nx, ny };
      });
      for (let i = 0; i < n; i++) circleFill(P[i].x + sh, P[i].y + sh * 1.3, Math.max(1, R[i] * s), shCol);
      const t0 = P[n - 1], fl = Math.sin(t * 12);
      for (const side of [-1, 1]) {
        const tip = { x: t0.x + (-t0.fx * 4 + t0.nx * side * (2.6 + fl)) * s, y: t0.y + (-t0.fy * 4 + t0.ny * side * (2.6 + fl)) * s };
        pline(t0, tip, "#7d8d9c", s > 1.5 ? 2 : 1); pline({ x: t0.x - t0.fx * 2 * s, y: t0.y - t0.fy * 2 * s }, tip, "#8e9dac", 1);
        const p2 = P[2], flap = Math.sin(t * 9) * 0.8;
        const base = { x: p2.x + p2.nx * side * R[2] * s, y: p2.y + p2.ny * side * R[2] * s };
        pline(base, { x: base.x + (p2.nx * side * 2.5 - p2.fx * (1.5 + flap)) * s, y: base.y + (p2.ny * side * 2.5 - p2.fy * (1.5 + flap)) * s }, "#8e9dac", 1);
      }
      for (let i = n - 1; i >= 0; i--) circleFill(P[i].x, P[i].y, Math.max(1, R[i] * s), "#aebccb");
      for (let i = 0; i < n - 1; i++) px(P[i].x, P[i].y, s > 1.5 ? 2 : 1, s > 1.5 ? 2 : 1, i >= 3 && i <= 7 ? "#2e4252" : "#3e5468");
      for (let i = 1; i < 8; i++) { px(P[i].x + P[i].nx * R[i] * s * 0.8, P[i].y + P[i].ny * R[i] * s * 0.8, 1, 1, "#e6ecf1"); px(P[i].x - P[i].nx * R[i] * s * 0.8, P[i].y - P[i].ny * R[i] * s * 0.8, 1, 1, "#e6ecf1"); }
      for (const side of [-1, 1]) px(P[0].x + P[0].nx * side * 1.7 * s + P[0].fx * 0.6 * s, P[0].y + P[0].ny * side * 1.7 * s + P[0].fy * 0.6 * s, 1, 1, "#ffc23a");
    }
    function pad(p, t, bloom) {
      const x = Math.round(p.x), y = Math.round(p.y), r = p.size;
      circleFill(x + 1, y + 1, r, "#1d4a4c");
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        let a = Math.atan2(dy, dx) - p.notch; a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        if (a < 0.55 && dx * dx + dy * dy > 2) continue;
        const rim = dx * dx + dy * dy > (r - 1) * (r - 1);
        px(x + dx, y + dy, 1, 1, rim ? "#3c7d3a" : (dx + dy) % 3 === 0 ? "#5aa652" : "#4f9a4a");
      }
      if (bloom <= 0) return;
      if (bloom < 0.25) { px(x, y, 2, 2, "#e0709a"); return; }
      const rr = 1 + bloom * 2.6;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + t * 0.2; px(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 2, 2, i % 2 ? "#f6a5c0" : "#fbc6d8"); }
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; px(x + Math.cos(a) * rr * 0.5, y + Math.sin(a) * rr * 0.5, 1, 1, "#e0709a"); }
      px(x, y, 1, 1, "#ffd65e");
      if (bloom >= 1) { g.globalAlpha = 0.25 + 0.15 * Math.sin(t * 3 + p.a); circleFill(x, y, rr + 2, "#ffe6ef"); g.globalAlpha = 1; }
    }
    function fisherTop(x, y, hands, hop = 0) {
      for (let dy = -3; dy <= 3; dy++) { const w = Math.round(8 * Math.sqrt(1 - (dy / 3.6) ** 2)); px(x - w, y + dy, 2 * w, 1, dy > 1 ? "#326fa8" : "#3f86c8"); }
      const sh = [{ x: x - 6, y: y - 1 }, { x: x + 6, y: y - 1 }];
      hands.forEach((h, i) => { const s = sh[i]; const n = Math.max(Math.abs(h.x - s.x), Math.abs(h.y - s.y), 1); for (let k = 0; k <= n; k++) { const u = k / n; px(s.x + (h.x - s.x) * u - 1, s.y + (h.y - s.y) * u - 1, 2, 2, u < 0.55 ? "#3f86c8" : "#dca170"); } px(h.x - 1, h.y - 1, 2, 2, "#e8b88a"); });
      circleFill(x + 1, y - 1 - hop + 1, 6, "rgba(0,0,0,.25)");
      circleFill(x, y - 2 - hop, 6, "#e2c27a"); circleFill(x, y - 2 - hop, 3, "#a9863f"); circleFill(x, y - 2 - hop, 2, "#efd59a"); px(x - 3, y - 6 - hop, 2, 1, "#f7e6b8");
    }
    function ripples(st, dt) {
      for (const r of st.rip) { r.r += r.v * dt; r.life -= dt; }
      st.rip = st.rip.filter((r) => r.life > 0);
      for (const r of st.rip) { const a = clamp(r.life / r.max) * 0.8; for (let an = 0; an < Math.PI * 2; an += 1.2 / Math.max(r.r, 2)) { const x = r.x + Math.cos(an) * r.r, y = r.y + Math.sin(an) * r.r * 0.85; if (edge(x, y) < 0.95) px(x, y, 1, 1, `rgba(205,240,232,${a})`); } }
    }
    function parts(st, dt) {
      for (const p of st.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 2 * dt; p.vy *= 1 - 2 * dt; p.life -= dt; }
      st.parts = st.parts.filter((p) => p.life > 0);
      for (const p of st.parts) px(p.x, p.y, p.s || 1, p.s || 1, p.c);
    }
    function scene(t, bloom, st, dt) {
      g.drawImage(bg, 0, 0);
      for (const c of caus) { const x = CX + Math.cos(c.a + t * 0.15) * RX * c.r + Math.sin(t * 0.9 + c.ph) * 3, y = CY + Math.sin(c.a * 1.3 + t * 0.12) * RY * c.r; if (Math.sin(t * 2 + c.ph) > 0) px(x, y, 2, 1, "rgba(120,200,185,.45)"); }
      ripples(st, dt);
      pads.forEach((p, i) => { const a = p.a + t * 0.03; pad({ ...p, x: CX + Math.cos(a) * RX * p.r, y: CY + Math.sin(a) * RY * p.r }, t, clamp(bloom * 8 - i)); });
    }
    function sEllipse(a, b, n, col) {
      for (let th = 0; th < Math.PI * 2; th += 0.6 / Math.max(a, 4)) {
        const c = Math.cos(th), s = Math.sin(th);
        px(CX + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), CY + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n), 1, 1, col);
      }
    }
    function pondWindow(st, t, dt, sweep, content, lift) {
      const sc = 1 + lift * 0.12, a = Math.round(54 * sc), b = Math.round(33 * sc), L = CX - a, T = CY - b, Wd = 2 * a, Hd = 2 * b;
      if (lift > 0) px(L + 2 + lift * 5, T + 3 + lift * 6, Wd, Hd, `rgba(10,30,30,${0.45 * lift})`);
      px(L - 1, T - 1, Wd + 2, 1, "#e9fbf6"); px(L - 1, T + Hd, Wd + 2, 1, "#173b3b"); px(L - 1, T - 1, 1, Hd + 2, "#e9fbf6"); px(L + Wd, T - 1, 1, Hd + 2, "#173b3b");
      const fillH = Math.round(Hd * sweep);
      px(L, T, Wd, fillH, "#dff3ee");
      if (sweep < 1) px(L, T + fillH, Wd, 1, "#ffffff");
      for (let i = 0; i < 4; i++) { const sx = ((t * 40 + i * 50) % (Wd + 40)) - 20; for (let k = 0; k < 10; k++) if (sx + k >= 0 && sx + k < Wd && T + 9 + k < T + fillH) px(L + sx + k, T + 9 + k, 1, 1, "rgba(255,255,255,.5)"); }
      if (content > 0) {
        g.globalAlpha = content;
        px(L, T, Wd, 9, "#2f6f6a");
        font5("SIAKAP", L + 4, T + 1, "#e9fbf6");
        px(L + Wd - 18, T + 3, 3, 3, "#bfe3dc"); px(L + Wd - 12, T + 3, 3, 3, "#bfe3dc"); px(L + Wd - 6, T + 3, 3, 3, "#ff8a7a");
        steer(st.wsp, st.wf, CX + Math.cos(t * 1.6) * 20 * sc, CY + 2 + Math.sin(t * 1.6) * 8 * sc, 24, 4, dt);
        topFish(st.wsp, t, 1, 1, "#b9d9d2");
        const m = (VER());
        font5(m, CX - f5W(m) / 2, T + Hd - 11, "#2f6f6a");
        g.globalAlpha = 1;
      }
    }
    function init(st) {
      st.sp = Array.from({ length: 12 }, (_, i) => ({ x: CX - 30 - i * 2.2, y: CY }));
      st.f = { dir: 0 };
      st.wsp = Array.from({ length: 12 }, (_, i) => ({ x: CX - i * 2.2, y: CY }));
      st.wf = { dir: 0 };
      st.rip = []; st.parts = [];
    }
    const TIP = { x: 80, y: 80 };

    function draw(t, dt, st) {
      if (!st.sp) init(st);
      const prev = g; g = bufg; g.setTransform(1, 0, 0, 1, 0, 0);
      let cap, zoom = 1, zc = { x: 80, y: 96 };
      const bob = { x: 80 + Math.sin(t * 0.8) * 2, y: 58 };
      if (CTL.loading ?? t < T_L) {
        const prog = (CTL.prog ?? clamp(ease(t / T_L)));
        scene(t, prog, st, dt);
        steer(st.sp, st.f, CX + Math.sin(t * 0.7) * 52, CY + Math.sin(t * 1.1 + 1) * 28, 22, 3, dt);
        topFish(st.sp, t);
        if (Math.floor(t / 1.4) !== st.lastRip) { st.lastRip = Math.floor(t / 1.4); st.rip.push({ x: bob.x, y: bob.y, r: 1, v: 9, life: 1.4, max: 1.4 }); }
        pline({ x: 80, y: 100 }, TIP, "#5a3d22", 2); pline(TIP, bob, "rgba(230,240,240,.7)");
        px(bob.x - 1, bob.y - 1, 2, 2, "#e04a3a"); px(bob.x - 1, bob.y - 1, 1, 1, "#ffffff");
        fisherTop(80, 108, [{ x: 78, y: 101 }, { x: 82, y: 101 }]);
        parts(st, dt);
        const pct = `${Math.round(prog * 100)}%`;
        font5(pct, W - 4 - f5W(pct), H - 10, "#2b4a1f"); font5(pct, W - 5 - f5W(pct), H - 11, "#f2f7e8");
        cap = `Installing your new Siakap… ${Math.round(prog * 100)}%  (${Math.floor(prog * 8 + 1e-6)}/8 lotus in bloom)`;
      } else if (t < T_L + T_C) {
        const k = t - T_L;
        scene(t, 1, st, dt);
        if (!st.dunk) { st.dunk = true; st.rip.push({ x: bob.x, y: bob.y, r: 1, v: 22, life: 1, max: 1 }); }
        let hands = [{ x: 78, y: 101 }, { x: 82, y: 101 }], tip = { ...TIP };
        if (k < 2.4) {
          const h = st.sp[0];
          if (!st.hooked) { steer(st.sp, st.f, bob.x, bob.y, 48, 6, dt); if (Math.hypot(h.x - bob.x, h.y - bob.y) < 3 || k > 0.8) { st.hooked = true; for (let i = 0; i < 12; i++) st.parts.push({ x: h.x, y: h.y, vx: rnd(-30, 30), vy: rnd(-30, 30), life: 0.5, c: "#e9fbf6" }); } }
          else {
            const u = clamp((k - 0.8) / 1.6), base = { x: lerp(bob.x, 80, u), y: lerp(bob.y, 86, u) };
            steer(st.sp, st.f, base.x + Math.sin(k * 7) * 16, base.y + Math.cos(k * 5) * 5, 44, 7, dt);
            if (Math.floor(k / 0.22) !== st.lr) { st.lr = Math.floor(k / 0.22); st.rip.push({ x: h.x, y: h.y, r: 1, v: 16, life: 0.7, max: 0.7 }); }
            if (Math.random() < 0.6) st.parts.push({ x: h.x, y: h.y, vx: rnd(-25, 25), vy: rnd(-25, 25), life: 0.35, c: "#e9fbf6" });
            tip = { x: lerp(TIP.x, h.x, 0.3), y: lerp(TIP.y, h.y, 0.3) };
            pline(tip, h, "rgba(240,250,250,.9)");
          }
          if (!st.hooked) pline(TIP, bob, "rgba(230,240,240,.7)");
          topFish(st.sp, t);
          pline({ x: 80, y: 100 }, tip, "#5a3d22", 2);
        } else {
          const j = clamp((k - 2.4) / 1.1);
          if (!st.j0) { st.j0 = { x: st.sp[0].x, y: st.sp[0].y }; st.rip.push({ x: st.j0.x, y: st.j0.y, r: 2, v: 30, life: 1, max: 1 }); for (let i = 0; i < 26; i++) { const a = rnd(0, Math.PI * 2), v = rnd(15, 45); st.parts.push({ x: st.j0.x, y: st.j0.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6, c: "#e9fbf6" }); } }
          const end = { x: 80, y: 99 }, e = ease(j), pos = { x: lerp(st.j0.x, end.x, e), y: lerp(st.j0.y, end.y, e) };
          const hgt = Math.sin(Math.PI * j), s = 1 + hgt * 1.1;
          const sp = Array.from({ length: 12 }, (_, i) => ({ x: pos.x + Math.sin(t * 22 + i) * i * 0.15, y: pos.y - i * 2.2 * s }));
          topFish(sp, t, s, 2 + hgt * 14, j > 0.5 ? "#6b4a2c" : "#1b474a");
          hands = [{ x: lerp(78, 74, j), y: lerp(101, 98, j) }, { x: lerp(82, 86, j), y: lerp(101, 98, j) }];
          pline({ x: 80, y: 100 }, { x: 70, y: 86 }, "#5a3d22", 2);
        }
        parts(st, dt);
        fisherTop(80, 108, hands);
        cap = k < 0.8 ? "Installed! The float just went under…" : k < 2.4 ? "Hooked! It's fighting all over the pond…" : "Jump! Got it!";
      } else if (t < T_L + T_C + T_S) {
        const k = t - T_L - T_C;
        scene(t, 1, st, dt);
        pline({ x: 62, y: 114 }, { x: 102, y: 104 }, "#5a3d22", 2);
        const hop = k < 0.8 ? Math.round(Math.abs(Math.sin(k * Math.PI * 3)) * 2) : 0;
        const sp = Array.from({ length: 12 }, (_, i) => ({ x: 92 - i * 2.2, y: 99 + Math.sin(t * 10 + i * 0.6) * (i / 11) * 1.6 }));
        fisherTop(80, 108, [{ x: 74, y: 100 }, { x: 87, y: 100 }], hop);
        topFish(sp, t, 1, 1, "#6b4a2c");
        px(73, 99, 2, 2, "#e8b88a"); px(86, 99, 2, 2, "#e8b88a");
        if (Math.random() < 0.5) st.parts.push({ x: rnd(50, 110), y: rnd(80, 100), vx: rnd(-6, 6), vy: rnd(-14, -4), life: 1.2, c: Math.random() < 0.5 ? "#f6a5c0" : "#fbc6d8" });
        for (let i = 0; i < 5; i++) { const a = t * 1.5 + i * 1.25, v = Math.sin(t * 5 + i); if (v > 0.3) { const x = 81 + Math.cos(a) * 20, y = 98 + Math.sin(a) * 9; px(x, y, 1, 1, "#fff6c2"); if (v > 0.8) (px(x - 1, y, 3, 1, "#fff6c2"), px(x, y - 1, 1, 3, "#fff6c2")); } }
        parts(st, dt);
        zoom = 1 + 0.8 * ease(clamp(k / 0.8));
        cap = "What a catch!";
      } else {
        const k = Math.min(T_B, t - T_L - T_C - T_S);
        scene(t, 1, st, dt);
        if (k < 0.55) {
          const j = k / 0.55, e = ease(j), pos = { x: 80, y: lerp(99, CY, e) }, hgt = Math.sin(Math.PI * j), s = 1 + hgt * 1.3;
          const sp = Array.from({ length: 12 }, (_, i) => ({ x: pos.x + Math.sin(t * 22 + i) * i * 0.15, y: pos.y + i * 2.2 * s }));
          topFish(sp, t, s, 2 + hgt * 16, j < 0.5 ? "#6b4a2c" : "#1b474a");
          fisherTop(80, 108, [{ x: 76, y: 96 }, { x: 84, y: 96 }]);
          zoom = 1 + 0.8 * (1 - ease(clamp(k / 0.4)));
        } else {
          if (!st.splash) {
            st.splash = true;
            for (let i = 0; i < 50; i++) { const a = rnd(0, Math.PI * 2), v = rnd(20, 70); st.parts.push({ x: CX, y: CY, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.4, 0.9), c: "#e9fbf6" }); }
            st.waves = [0, 0.12, 0.24, 0.36].map((d) => ({ d }));
          }
          fisherTop(80, 108, [{ x: 76, y: 101 }, { x: 84, y: 101 }]);
          const kk = k - 0.55;
          for (const [i, w] of st.waves.entries()) {
            const r = Math.max(0, (kk - w.d) * 70);
            if (r <= 0) continue;
            const stopA = 54 - i * 3, stopB = 33 - i * 3;
            const a = Math.min(r * 1.25, stopA), b = Math.min(r * 0.8, stopB), n = 2 + clamp((r - 18) / 30) * 6;
            const al = kk < 1.3 ? 0.9 : clamp(1 - (kk - 1.3) / 0.4) * 0.9;
            if (i === 0 || al > 0) sEllipse(a, b, n, `rgba(233,251,246,${i === 0 ? 0.95 : al})`);
          }
          if (kk > 1.1) pondWindow(st, t, dt, clamp((kk - 1.1) / 0.5), clamp((kk - 1.5) / 0.4), ease(clamp((kk - 1.9) / 0.8)));
          if (kk > 1.9 && Math.random() < 0.6) { const sc = 1 + 0.12 * ease(clamp((kk - 1.9) / 0.8)), side = Math.random() < 0.5 ? -1 : 1; st.parts.push({ x: CX + side * 54 * sc, y: CY + rnd(-30, 30), vx: side * rnd(4, 12), vy: rnd(2, 8), life: 0.6, c: "#bfe8ef", s: 1 }); }
        }
        parts(st, dt);
        cap = k < 0.55 ? "He throws it back…" : k < 1.7 ? "Splash! The ripples freeze…" : ("…into glass. Opening Siakap " + VER());
      }
      g = prev;
      const zw = W / zoom, zh = H / zoom, sx = clamp(zc.x - zw / 2, 0, W - zw), sy = clamp(zc.y - zh / 2, 0, H - zh);
      g.imageSmoothingEnabled = false;
      g.drawImage(buf, sx, sy, zw, zh, 0, 0, W, H);
      if (zoom > 1.6) { const m = (VER()), s = 2, x = Math.round(W / 2 - f5W(m, s) / 2); font5(m, x + 1, 9, "#173b3b", s); font5(m, x, 8, "#fff3c9", s); }
      return cap;
    }
    return {
      name: "Koi Pond", W, H, pixel: true,
      desc: "Seen straight down from above. The siakap is a new top-down fish with a body that bends as it swims, gliding around a stone pond with lily pads and light rippling on the water. Progress is shown by the lotus flowers blooming one by one. The float dunks and the fish fights all over the pond. It jumps toward the camera (its shadow drops away), and the view zooms in on the catch. He throws it back, and the splash's ripples freeze into a glass window that rises off the water with a fish swimming inside it.",
      TOTAL, draw,
    };
  })();

  // =====================================================================
  // 13. FIRST PERSON: you are the fisherman.
  // =====================================================================
  const pov = (() => {
    const W = 192, H = 108;
    const T_L = 6, T_C = 3.4, T_S = 2.8, T_B = 3.0, TOTAL = T_L + T_C + T_S + T_B + 1.6;
    const HZ = 62;
    const r = seeded(77);
    const ridge = (amp, base, f1, f2) => { const p1 = r() * 6, p2 = r() * 6, p3 = r() * 6; return Array.from({ length: W + 40 }, (_, x) => Math.round(base - amp * (0.55 * Math.sin(x * f1 + p1) + 0.3 * Math.sin(x * f2 + p2) + 0.15 * Math.sin(x * f2 * 2.7 + p3)))); };
    const FAR = ridge(9, 46, 0.03, 0.07), MID = ridge(7, 54, 0.045, 0.11), NEAR = ridge(4, 60, 0.06, 0.18);
    const PINES = Array.from({ length: 30 }, () => Math.floor(r() * (W + 40)));
    const buf = document.createElement("canvas"); buf.width = W; buf.height = H; const bufg = buf.getContext("2d");
    const small = document.createElement("canvas"); const smg = small.getContext("2d");

    function bigFish(cx, cy, len, o = {}) {
      const { wag = 0, eyeOpen = true } = o;
      const L = Math.max(10, Math.round(len)), x0 = Math.round(cx - L / 2), ps = Math.max(1, Math.round(L / 46));
      const prof = (u) => { if (u < 0.86) { const k = Math.pow(Math.sin(Math.PI * Math.min(1, (u + 0.04) / 0.92)), 0.7); let top = L * 0.24 * k; if (u < 0.22) top *= 0.82 + 0.18 * (u / 0.22); return [top, L * 0.17 * k]; } const k = (u - 0.86) / 0.14; return [L * (0.05 + 0.15 * k), L * (0.05 + 0.15 * k)]; };
      const swayAt = (u) => (u > 0.55 ? Math.sin(wag) * L * 0.04 * ((u - 0.55) / 0.45) : 0);
      const SH = { "#6f8296": "#5f7286", "#b6c3d0": "#a2b2c1", "#465a6e": "#3c4f62" };
      // fins behind the body
      for (let i = 0; i < L; i++) {
        const u = i / L, X = x0 + i; if (X < -2 || X > W + 2) continue;
        const [top, bot] = prof(u), sw = swayAt(u);
        if (u > 0.27 && u < 0.56) { const sp = Math.max(2, Math.round(L / 22)); const hgt = L * 0.1 * (1 - Math.abs(u - 0.38) * 2.2); px(X, cy - top + sw - hgt * 0.55, 1, hgt * 0.55, "#8796a6"); if (i % sp === 0) px(X, cy - top + sw - hgt, 1, hgt, "#465a6e"); }
        if (u > 0.58 && u < 0.8) { const hgt = L * 0.075 * Math.sin(Math.PI * (u - 0.58) / 0.22); px(X, cy - top + sw - hgt, 1, hgt + 1, "#7d8d9c"); }
        if (u > 0.6 && u < 0.76) { const hgt = L * 0.07 * Math.sin(Math.PI * (u - 0.6) / 0.16); px(X, cy + bot + sw, 1, hgt, "#7d8d9c"); }
      }
      for (let i = 0; i < L; i++) {
        const u = i / L, X = x0 + i; if (X < 0 || X >= W) continue;
        const [top, bot] = prof(u), sw = swayAt(u);
        const yT = Math.round(cy - top + sw), yB = Math.round(cy + bot + sw);
        let runC = null, runY = 0;
        const flush = (y) => { if (runC) px(X, runY, 1, y - runY, runC); };
        for (let y = Math.max(yT, -1); y <= Math.min(yB, H); y++) {
          const rel = y - sw - cy, v = rel < 0 ? rel / top : rel / bot;
          let c;
          if (u >= 0.86) c = (Math.floor(y / ps) + Math.floor(i / ps)) % 3 === 0 ? "#6d7f91" : "#8796a6";
          else if (v < -0.55) c = "#465a6e"; else if (v < -0.2) c = "#6f8296"; else if (v < 0.35) c = "#b6c3d0"; else c = "#e8edf2";
          if (u < 0.86 && v > -0.75 && v < 0.4 && (Math.floor(i / ps) + 2 * Math.floor(y / ps)) % 4 === 0) c = SH[c] || c;
          if (u > 0.2 && u < 0.84 && Math.abs(v + 0.18) < 0.6 / Math.max(top / ps, 1)) c = "#53687c";
          if (Math.abs(u - 0.2) < 0.5 / L * ps * 1.5 && v > -0.6 && v < 0.6) c = "#53687c";
          if (y === yT || y === yB) c = "#2e3d4c";
          if (c !== runC) { flush(y); runC = c; runY = y; }
        }
        flush(Math.min(yB, H) + 1);
      }
      const eu = 0.1, [et] = prof(eu), ex = x0 + eu * L, ey = cy - et * 0.36 + swayAt(eu), re = Math.max(1, L * 0.036);
      if (eyeOpen) { circleFill(ex, ey, re, "#ffb02e"); circleFill(ex, ey, re * 0.55, "#111111"); if (re >= 3) px(ex - re * 0.35, ey - re * 0.45, Math.max(1, re * 0.25), Math.max(1, re * 0.25), "#ffffff"); }
      else { circleFill(ex, ey, re, "#6f8296"); px(ex - re, ey, re * 2 + 1, Math.max(1, re * 0.3), "#2e3d4c"); }
      for (let k = 0; k < L * 0.08; k++) px(x0 + k, cy + L * 0.03 + k * 0.18, Math.max(1, ps), 1, "#2e3d4c");
      const pu = 0.25, [, pb] = prof(pu); for (let k = 0; k < L * 0.1; k++) px(x0 + pu * L + k, cy + pb * 0.05 + k * 0.25, 1, Math.max(1, L * 0.035 - k * 0.2), "#8a9bb0");
      return { x: ex, y: ey };
    }
    function thick(a, b, w, c) { const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y))); for (let i = 0; i <= n; i++) { const x = a.x + ((b.x - a.x) * i) / n, y = a.y + ((b.y - a.y) * i) / n; px(x - w / 2, y - w / 2, w, w, c); } }
    function fist(x, y, w, h) {
      px(x + 1, y, w - 2, h, "#d9a074"); px(x, y + 1, w, h - 2, "#d9a074");
      for (let i = 1; i < 4; i++) px(x + Math.round((i * w) / 4), y + 1, 1, Math.round(h * 0.45), "#b07a52");
      px(x + 1, y + h - 2, w - 2, 1, "#b07a52"); px(x + 2, y + 1, w - 4, 1, "#ebbc94");
    }
    function world(t, p, cam, opts = {}) {
      g.setTransform(1, 0, 0, 1, cam.x, cam.y);
      const sk = g.createLinearGradient(0, -10, 0, HZ);
      sk.addColorStop(0, mix("#1b1f3f", "#7fb6e0", p)); sk.addColorStop(0.65, mix("#4a3e6e", "#f2c6a8", p)); sk.addColorStop(1, mix("#6a4f7a", "#ffe0b8", p));
      g.fillStyle = sk; g.fillRect(-10, -10, W + 20, HZ + 10);
      if (p < 0.6) for (let i = 0; i < 25; i++) px((i * 53) % W, (i * 17) % 40, 1, 1, `rgba(255,255,255,${0.7 * (1 - p / 0.6)})`);
      const sy = lerp(82, 22, ease(p)), sx = 140;
      for (const [rr, a] of [[17, 0.12], [13, 0.18], [10, 0.3]]) { g.globalAlpha = a * (0.4 + 0.6 * p); circleFill(sx, sy, rr, "#fff1c9"); }
      g.globalAlpha = 1; circleFill(sx, sy, 7, "#fff6dd");
      for (let i = 0; i < 5; i++) { const y = 10 + i * 7, x = ((i * 61 + t * (2 + i)) % (W + 80)) - 60; px(x, y, 40 + i * 6, 1, mix("#4a3e6e", "#ffd6e0", p)); px(x + 8, y + 1, 26, 1, mix("#3a3060", "#f5c0cf", p)); }
      const layer = (arr, col, off) => { for (let x = -10; x < W + 10; x++) { const h = arr[(x + 20 + Math.round(off)) % arr.length]; px(x, h, 1, HZ - h + 1, col); } };
      layer(FAR, mix("#3a3560", "#a9b3d6", p), t * 0.4);
      layer(MID, mix("#2c2a4e", "#7d93b8", p), t * 0.8);
      layer(NEAR, mix("#1c2434", "#3f5a5a", p), t * 1.2);
      for (const x0 of PINES) { const x = ((x0 - Math.round(t * 1.2)) % (W + 40)) - 20, base = NEAR[(x0) % NEAR.length]; for (let k = 0; k < 6; k++) px(x - Math.floor(k / 2), base - 6 + k, 1 + Math.floor(k / 2) * 2, 1, mix("#16202c", "#2f4848", p)); }
      for (let i = 0; i < 3; i++) { const y = 50 + i * 4, x = ((t * (4 + i * 2) + i * 70) % (W + 120)) - 100; g.globalAlpha = 0.18; px(x, y, 90, 3, "#ffffff"); g.globalAlpha = 1; }
      g.setTransform(1, 0, 0, 1, 0, 0);
      for (let y = HZ; y < H; y++) { const src = HZ - 1 - Math.floor((y - HZ) * 1.25); if (src < 0) break; const off = Math.round(Math.sin(y * 0.8 + t * 3) * (y - HZ) * 0.05); g.drawImage(g.canvas, 0, src, W, 1, off, y, W, 1); }
      const wg = g.createLinearGradient(0, HZ, 0, H);
      wg.addColorStop(0, `rgba(${p > 0.5 ? "40,80,110" : "20,24,50"},.35)`); wg.addColorStop(1, `rgba(${p > 0.5 ? "20,50,80" : "8,10,25"},.75)`);
      g.fillStyle = wg; g.fillRect(0, HZ, W, H - HZ);
      g.setTransform(1, 0, 0, 1, cam.x, cam.y);
      for (let i = 0; i < 18; i++) { const y = HZ + 2 + ((i * 7) % 44), x = ((i * 41 + t * (3 + y / 20)) % (W + 10)) - 5; px(x, y, 2 + Math.round((y - HZ) / 12), 1, `rgba(255,240,220,${0.25 + 0.2 * p})`); }
    }
    function rodAndHands(t, cam, tip, crank, lcd) {
      g.setTransform(1, 0, 0, 1, Math.round(cam.x * 1.6), Math.round(cam.y * 1.6));
      const base = { x: 150, y: 112 }, ctrl = { x: lerp(base.x, tip.x, 0.5) + (tip.x - 112) * 0.4, y: lerp(base.y, tip.y, 0.5) + (tip.y - 34) * 0.5 };
      const pts = []; for (let i = 0; i <= 90; i++) { const u = i / 90; pts.push({ x: (1 - u) ** 2 * base.x + 2 * (1 - u) * u * ctrl.x + u * u * tip.x, y: (1 - u) ** 2 * base.y + 2 * (1 - u) * u * ctrl.y + u * u * tip.y, u }); }
      for (const q of pts) { const w = q.u < 0.25 ? 3 : q.u < 0.6 ? 2 : 1; px(q.x - w / 2, q.y - w / 2, w, w, "#2a2a32"); if (q.u < 0.6) px(q.x - w / 2, q.y - w / 2, 1, 1, "#6a6a78"); }
      for (const u of [0.38, 0.56, 0.72, 0.86, 0.96]) { const q = pts[Math.round(u * 90)]; px(q.x - 1, q.y - 1, 3, 1, "#9aa0aa"); px(q.x - 1, q.y + 1, 3, 1, "#9aa0aa"); }
      const R0 = { x: 166, y: 92 };
      circleFill(R0.x, R0.y, 10, "#7d828c"); circleFill(R0.x, R0.y, 8, "#b5bac4"); circleFill(R0.x, R0.y, 4, "#5a5f69");
      for (let a = 0; a < 6; a++) px(R0.x + Math.cos(a + crank * 0.5) * 3, R0.y + Math.sin(a + crank * 0.5) * 3, 1, 1, "#d8dde6");
      const kn = { x: R0.x + Math.cos(crank) * 9, y: R0.y + Math.sin(crank) * 9 };
      thick(R0, kn, 2, "#3a3d44");
      px(150, 74, 26, 11, "#5a5f69"); px(151, 75, 24, 9, "#16241a");
      font5(lcd, 151 + 24 - f5W(lcd) - 1, 76, "#7dff9a");
      thick({ x: kn.x + 2, y: kn.y + 6 }, { x: 196, y: 116 }, 9, "#2f4a3a");
      fist(kn.x - 4, kn.y - 3, 9, 8);
      thick({ x: 138, y: 104 }, { x: 128, y: 116 }, 11, "#2f4a3a");
      fist(139, 96, 12, 10); px(140, 95, 4, 2, "#e3ad80");
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    const tipBase = { x: 112, y: 34 }, BOB = { x: 106, y: 80 };
    function lineTo(tip, to, cam) { g.setTransform(1, 0, 0, 1, cam.x, cam.y); const n = 50; for (let i = 0; i <= n; i++) { const u = i / n; px(lerp(tip.x, to.x, u), lerp(tip.y, to.y, u) + Math.sin(Math.PI * u) * 6, 1, 1, "rgba(240,240,240,.6)"); } g.setTransform(1, 0, 0, 1, 0, 0); }
    function lensDrops(st, dt) {
      for (const d of st.lens || []) {
        d.y += d.v * dt; d.v += 2 * dt;
        g.globalAlpha = 0.22; circleFill(d.x, d.y, d.r, "#ffffff"); g.globalAlpha = 0.35; circleFill(d.x + d.r * 0.3, d.y + d.r * 0.4, d.r * 0.45, "#c8d8e8"); g.globalAlpha = 0.9; px(d.x - d.r * 0.4, d.y - d.r * 0.5, 1, 1, "#ffffff"); g.globalAlpha = 1;
      }
    }
    function flare(sx, sy, a) {
      const cx = 96, cy = 54, dx = cx - sx, dy = cy - sy;
      [[0.5, 3, "#ffe6a8"], [0.9, 6, "#c7e3ff"], [1.3, 2, "#ffc2d8"], [1.7, 10, "#d6ffe8"], [2.1, 4, "#fff1c9"]].forEach(([k, rr, c]) => { g.globalAlpha = a * 0.28; circleFill(sx + dx * k, sy + dy * k, rr, c); });
      g.globalAlpha = 1;
    }
    function windowPOV(t) {
      const L = 36, T = 20 + Math.round(Math.sin(t * 1.6)), Wd = 120, Hd = 70;
      g.globalAlpha = 0.35; px(L + 4, T + 5, Wd, Hd, "#1a2030"); g.globalAlpha = 1;
      px(L, T, Wd, Hd, "#f6f3ee"); px(L, T, Wd, 10, "#2b3a4a");
      font5("SIAKAP", L + 4, T + 2, "#f6f3ee");
      px(L + Wd - 20, T + 4, 4, 3, "#9fb0c0"); px(L + Wd - 13, T + 4, 4, 3, "#9fb0c0"); px(L + Wd - 6, T + 4, 4, 3, "#ff8a7a");
      bigFish(96, T + 34, 50, { wag: t * 6 });
      const m = (VER()); font5(m, 96 - f5W(m) / 2, T + Hd - 12, "#2b3a4a");
    }

    function draw(t, dt, st) {
      let cap;
      const breathe = { x: Math.round(Math.sin(t * 0.9) * 1), y: Math.round(Math.sin(t * 1.3) * 1) };
      st.crank = st.crank || 0;
      if (CTL.loading ?? t < T_L) {
        const p = (CTL.prog ?? clamp(ease(t / T_L)));
        st.crank += dt * 2;
        world(t, p, breathe);
        g.setTransform(1, 0, 0, 1, breathe.x, breathe.y);
        const fs = { x: BOB.x + Math.cos(t * 0.9) * 16, y: BOB.y + 4 + Math.sin(t * 0.9) * 3 };
        g.globalAlpha = 0.3; for (let dy = -2; dy <= 2; dy++) px(fs.x - 8 + Math.abs(dy) * 2, fs.y + dy, 16 - Math.abs(dy) * 4, 1, "#0a1020"); g.globalAlpha = 1;
        const jp = (t % 3.2) / 0.6; if (jp < 1) { const x = 40 + jp * 10, y = HZ + 3 - Math.sin(Math.PI * jp) * 6; px(x, y, 4, 2, "#8a96a8"); if (jp > 0.85) px(x - 1, HZ + 3, 6, 1, "#ffffff"); }
        const by = BOB.y + Math.round(Math.sin(t * 3));
        if (Math.floor(t / 1.6) !== st.rr) { st.rr = Math.floor(t / 1.6); st.rip = (st.rip || []).concat({ r: 1, t0: t }); }
        for (const q of st.rip || []) { const a = t - q.t0; if (a < 1.6) { const rr = a * 8; for (let an = 0; an < Math.PI * 2; an += 0.15) px(BOB.x + Math.cos(an) * rr, BOB.y + 3 + Math.sin(an) * rr * 0.25, 1, 1, `rgba(255,255,255,${0.5 * (1 - a / 1.6)})`); } }
        px(BOB.x - 1, by - 2, 3, 2, "#e04a3a"); px(BOB.x - 1, by, 3, 2, "#f4f4f4");
        g.setTransform(1, 0, 0, 1, 0, 0);
        lineTo(tipBase, { x: BOB.x, y: by - 2 }, breathe);
        rodAndHands(t, breathe, tipBase, st.crank, `${Math.round(p * 100)}%`);
        cap = `Installing your new Siakap… ${Math.round(p * 100)}%  (the sun rises with it)`;
      } else if (t < T_L + T_C) {
        const k = t - T_L;
        const shake = k < 0.3 ? 2 : k < 2.0 ? 1 : k < 3.0 ? 1 : 0;
        const cam = { x: breathe.x + Math.round(rnd(-1, 1) * shake), y: breathe.y + Math.round(rnd(-1, 1) * shake) };
        st.crank += dt * (k < 2 ? 22 : 8);
        world(t, 1, cam);
        let tip = tipBase;
        if (k < 2.0) {
          const e = { x: BOB.x + Math.sin(k * 4) * 22, y: BOB.y + 4 + Math.sin(k * 3) * 2 };
          tip = { x: lerp(tipBase.x, 126, 0.6) + (e.x - BOB.x) * 0.3, y: lerp(tipBase.y, 56, 0.6) };
          g.setTransform(1, 0, 0, 1, cam.x, cam.y);
          for (let i = 0; i < 14; i++) px(e.x + rnd(-8, 8), e.y + rnd(-2, 2), 1, 1, "rgba(255,255,255,.8)");
          if (k < 0.5) { const rr = k * 30; for (let an = 0; an < Math.PI * 2; an += 0.1) px(BOB.x + Math.cos(an) * rr, BOB.y + 3 + Math.sin(an) * rr * 0.25, 1, 1, `rgba(255,255,255,${1 - k * 2})`); }
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.setTransform(1, 0, 0, 1, cam.x, cam.y); for (let i = 0; i <= 40; i++) { const u = i / 40; px(lerp(tip.x, e.x, u), lerp(tip.y, e.y, u), 1, 1, "rgba(250,250,250,.85)"); } g.setTransform(1, 0, 0, 1, 0, 0);
          rodAndHands(t, cam, tip, st.crank, "100%");
          cap = k < 0.3 ? "Installed! The float goes under…" : "It's fighting! Reel, reel, reel!";
        } else {
          const j = clamp((k - 2.0) / 1.25), jj = j < 0.55 ? j : j < 0.8 ? 0.55 + (j - 0.55) * 0.4 : 0.65 + (j - 0.8) * 1.75;
          const len = 12 * Math.pow(32, clamp(jj)), c = { x: lerp(BOB.x, 96, ease(clamp(jj))), y: lerp(BOB.y, 56, ease(clamp(jj))) - Math.sin(Math.PI * clamp(jj)) * 18 };
          rodAndHands(t, cam, { x: 116, y: 26 }, st.crank, "100%");
          bigFish(c.x, c.y, len, { wag: t * 20 });
          for (let i = 0; i < 10; i++) { const a = rnd(0, Math.PI * 2), d = len * rnd(0.3, 0.7); px(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.5, Math.max(1, len / 60), Math.max(1, len / 60), "rgba(255,255,255,.85)"); }
          if (jj >= 0.98 && !st.slap) { st.slap = t; st.lens = Array.from({ length: 9 }, () => ({ x: rnd(10, 180), y: rnd(5, 90), r: rnd(3, 8), v: rnd(1, 4) })); }
          if (st.slap) { const a = 1 - (t - st.slap) / 0.25; if (a > 0) px(0, 0, W, H, `rgba(255,255,255,${a})`); }
          cap = jj < 0.98 ? "It leaps straight at you…" : "SLAP!";
        }
      } else if (t < T_L + T_C + T_S) {
        const k = t - T_L - T_C;
        world(t, 1, breathe);
        const cy = lerp(98, 60, easeOut(clamp(k / 0.8))) + Math.sin(t * 2) * 1.5;
        bigFish(96, cy, 118, { wag: Math.sin(t * 3) * 0.8 + t * 2, eyeOpen: !(k > 1.6 && k < 1.8) });
        thick({ x: 60, y: cy + 22 }, { x: 40, y: 120 }, 12, "#2f4a3a"); fist(60, cy + 12, 13, 11);
        thick({ x: 128, y: cy + 20 }, { x: 156, y: 120 }, 12, "#2f4a3a"); fist(120, cy + 10, 13, 11);
        flare(140, 22, clamp(k / 0.6));
        const m = ("SIAKAP " + VER()); const mx = 96 - f5W(m) / 2;
        if (k > 0.8) { font5(m, mx + 1, 4, "#2b3a4a"); font5(m, mx, 3, "#ffffff"); }
        cap = k > 1.6 && k < 1.9 ? "It winked at you." : "What a catch! Hold it up to the sun.";
      } else {
        const k = Math.min(T_B, t - T_L - T_C - T_S);
        if (k < 0.6) {
          const prev = g; g = bufg; g.setTransform(1, 0, 0, 1, 0, 0);
          world(t, 1, { x: 0, y: 0 });
          const eye = bigFish(96, 60, 118, { wag: t * 2 });
          thick({ x: 60, y: 82 }, { x: 40, y: 120 }, 12, "#2f4a3a"); fist(60, 72, 13, 11);
          thick({ x: 128, y: 80 }, { x: 156, y: 120 }, 12, "#2f4a3a"); fist(120, 70, 13, 11);
          g = prev;
          const z = 1 + 22 * easeIn(clamp(k / 0.6)), zw = W / z, zh = H / z;
          g.imageSmoothingEnabled = false;
          g.drawImage(buf, eye.x - zw / 2, eye.y - zh / 2, zw, zh, 0, 0, W, H);
          cap = "You look into its eye…";
        } else if (k < 0.8) { px(0, 0, W, H, "#000000"); cap = "…"; }
        else {
          const kk = k - 0.8;
          const prev = g; g = bufg; g.setTransform(1, 0, 0, 1, 0, 0);
          world(t, 1, { x: 0, y: 0 }); windowPOV(t);
          g = prev;
          const blur = kk < 0.5 ? 6 : kk < 0.8 ? 3 : kk < 1.0 ? 2 : 1;
          if (blur > 1) { small.width = Math.ceil(W / blur); small.height = Math.ceil(H / blur); smg.imageSmoothingEnabled = true; smg.drawImage(buf, 0, 0, small.width, small.height); g.imageSmoothingEnabled = true; g.drawImage(small, 0, 0, W, H); g.imageSmoothingEnabled = false; }
          else g.drawImage(buf, 0, 0);
          let open = easeOut(clamp(kk / 0.7));
          if (kk > 0.9 && kk < 1.15) open = 1 - Math.sin(Math.PI * (kk - 0.9) / 0.25) * 0.85;
          const eh = open * H * 0.75;
          g.fillStyle = "#000"; g.beginPath(); g.rect(0, 0, W, H); g.ellipse(96, 54, W * 0.75, Math.max(0.5, eh), 0, 0, Math.PI * 2); g.fill("evenodd");
          cap = kk < 1.2 ? "Blink… waking up to" : ("…the new Siakap " + VER());
        }
      }
      lensDrops(st, dt);
      return cap;
    }
    return {
      name: "First Person", W, H, pixel: true,
      desc: "You are the fisherman: your own hands, rod and reel are in view, and a pastel lake at dawn stretches out with mountains, pines, fog and a mirror reflection. Progress is the sun rising over the mountains, and the reel has a small screen showing the percentage. When the float goes under, the reel screams and the view shakes. Then a big, detailed siakap leaps straight at the camera and slaps the lens, leaving water drops. You hold it up to the sun with lens flare, and it winks. The camera dives into its eye, goes black, and you blink awake, blurry then sharp, to the new window floating over the lake.",
      TOTAL, draw,
    };
  })();

  // =====================================================================
  // 14. PAPER CRAFT: smooth, folded paper, no pixels.
  // =====================================================================
  const paper = (() => {
    const W = 480, H = 300;
    const T_L = 6, T_C = 3.6, T_S = 3.0, T_B = 3.6, TOTAL = T_L + T_C + T_S + T_B + 1.6;
    const tex = document.createElement("canvas"); tex.width = W; tex.height = H;
    { const tg = tex.getContext("2d"), r = seeded(5); for (let i = 0; i < 5000; i++) { tg.fillStyle = r() < 0.5 ? "rgba(120,90,60,.05)" : "rgba(255,255,255,.25)"; tg.fillRect(r() * W, r() * H, 1 + r() * 2, 1); } }
    const FP = [
      { p: [[-26, 0], [6, -17], [36, -1]], c: "#9fb1c2" },
      { p: [[-26, 0], [36, -1], [8, 14]], c: "#d6dee6" },
      { p: [[6, -17], [18, -2], [8, 14]], c: "#b8c6d3" },
      { p: [[36, -1], [24, -10], [24, 7]], c: "#8597aa" },
      { p: [[-8, -11], [0, -26], [12, -15]], c: "#7c8ea2" },
      { p: [[-26, 0], [-45, -17], [-37, 0]], c: "#8597aa", tail: 1 },
      { p: [[-26, 0], [-37, 0], [-45, 16]], c: "#6f8296", tail: 1 },
      { p: [[0, 9], [8, 23], [15, 11]], c: "#9fb1c2" },
    ];
    const shadowOn = (b = 8, o = 3) => { g.shadowColor = "rgba(70,50,30,.28)"; g.shadowBlur = b; g.shadowOffsetX = o * 0.6; g.shadowOffsetY = o; };
    const shadowOff = () => { g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0; };
    function poly(pts, col) { g.fillStyle = col; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fill(); }
    function rotP([x, y], a, cx = 0, cy = 0) { const c = Math.cos(a), s = Math.sin(a); return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]; }
    /** The fish's pieces in screen space. */
    function fishPieces(x, y, rot, sc, tailA, flip = 1) {
      return FP.map((f) => ({ c: f.c, p: f.p.map((q) => { let r = f.tail ? rotP(q, tailA, -26, 0) : q; r = [r[0] * sc * flip, r[1] * sc]; r = rotP(r, rot); return [x + r[0], y + r[1]]; }) }));
    }
    function drawFish(x, y, rot, sc, tailA, flip = 1, shadow = true) {
      if (shadow) shadowOn(6, 2);
      for (const f of fishPieces(x, y, rot, sc, tailA, flip)) poly(f.p, f.c);
      shadowOff();
      const e = rotP([27 * sc * flip, -4 * sc], rot);
      g.fillStyle = "#2b2d42"; g.beginPath(); g.arc(x + e[0], y + e[1], 2.6 * sc, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(x + e[0] - 0.8 * sc, y + e[1] - 0.8 * sc, 0.8 * sc, 0, Math.PI * 2); g.fill();
    }
    const waveY = (i, x, t) => [196, 222, 250][i] + Math.sin(x * 0.018 + t * (0.9 + i * 0.3) + i * 2) * (6 + i * 2) + Math.sin(x * 0.041 - t * 1.3 + i) * 3;
    function wave(i, t) {
      shadowOn(10, 4);
      g.fillStyle = ["#a9d3df", "#7fb3c4", "#5e98ad"][i];
      g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, waveY(i, x, t)); g.lineTo(W, H); g.closePath(); g.fill();
      shadowOff();
      g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 1;
      for (let x = 30 + i * 17; x < W; x += 70) { const y = waveY(i, x, t); g.beginPath(); g.moveTo(x, y + 4); g.lineTo(x + 14, y + 26); g.stroke(); }
    }
    function fan(prog, cx, cy, R, t, wave = 0) {
      const N = 14, A = Math.PI * prog, a0 = Math.PI - (Math.PI - A) / 2 * 0 + wave;
      if (prog < 0.02) { g.strokeStyle = "#8d6e63"; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - R, cy); g.stroke(); return; }
      shadowOn(8, 3);
      for (let i = 0; i < N; i++) {
        const s = a0 + (A * i) / N, e = a0 + (A * (i + 1)) / N;
        g.fillStyle = i % 2 ? "#f4a261" : "#e76f51";
        g.beginPath(); g.arc(cx, cy, R, s, e); g.arc(cx, cy, R * 0.34, e, s, true); g.closePath(); g.fill();
        if (i === 0) shadowOff();
      }
      shadowOff();
      for (let i = 0; i < N; i++) { const s = a0 + (A * i) / N, e = a0 + (A * (i + 1)) / N, m = (s + e) / 2; g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.moveTo(cx + Math.cos(s) * R * 0.34, cy + Math.sin(s) * R * 0.34); g.lineTo(cx + Math.cos(s) * R, cy + Math.sin(s) * R); g.lineTo(cx + Math.cos(m) * R, cy + Math.sin(m) * R); g.closePath(); g.fill(); }
      g.strokeStyle = "#8d6e63"; g.lineWidth = 1.5;
      for (let i = 0; i <= N; i++) { const a = a0 + (A * i) / N; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R * 1.02, cy + Math.sin(a) * R * 1.02); g.stroke(); }
      g.fillStyle = "#5d4037"; g.beginPath(); g.arc(cx, cy, 4, 0, Math.PI * 2); g.fill();
    }
    /** Boat and fisherman. Returns world points for the rod tip and his raised hands. */
    function boatMan(t, pose) {
      const bx = 120, by = waveY(0, bx, t) - 4, rot = Math.atan2(waveY(0, bx + 30, t) - waveY(0, bx - 30, t), 60) * 0.8 + (pose.rock || 0);
      const T = (lx, ly) => { const r = rotP([lx, ly], rot); return { x: bx + r[0], y: by + r[1] }; };
      g.save(); g.translate(bx, by); g.rotate(rot);
      // fisherman (behind the front of the boat)
      g.save(); g.translate(-8, -2); g.rotate(pose.lean || 0);
      shadowOn(5, 2);
      poly([[-8, 0], [8, 0], [6, -22], [-6, -22]], "#e76f51");
      g.fillStyle = "#e8b48a"; g.beginPath(); g.arc(0, -28, 6, 0, Math.PI * 2); g.fill();
      poly([[-16, -30], [16, -30], [0, -42]], "#e9c46a");
      shadowOff();
      g.strokeStyle = "#d4a94a"; g.lineWidth = 1; g.beginPath(); g.moveTo(-10, -31.5); g.lineTo(10, -31.5); g.stroke();
      g.fillStyle = "#2b2d42"; g.beginPath(); g.arc(3, -28, 1, 0, Math.PI * 2); g.fill();
      g.lineCap = "round";
      const arms = pose.up ? [[-3, -19, -0.5 * Math.PI - 0.5, 15], [3, -19, -0.5 * Math.PI + 0.5, 15]] : [[2, -18, pose.arm ?? -0.6, 13]];
      const handPts = [];
      for (const [sx, sy, a, l] of arms) { g.strokeStyle = "#e76f51"; g.lineWidth = 4; g.beginPath(); g.moveTo(sx, sy); const hx = sx + Math.cos(a) * l, hy = sy + Math.sin(a) * l; g.lineTo(hx, hy); g.stroke(); g.fillStyle = "#e8b48a"; g.beginPath(); g.arc(hx, hy, 2.4, 0, Math.PI * 2); g.fill(); handPts.push([hx, hy]); }
      let tipL = null;
      if (!pose.up) {
        const [hx, hy] = handPts[0], ra = (pose.rod ?? -0.9), bend = pose.bend || 0, Lr = 78;
        const tx = hx + Math.cos(ra + bend) * Lr, ty = hy + Math.sin(ra + bend) * Lr, cxp = hx + Math.cos(ra) * Lr * 0.6, cyp = hy + Math.sin(ra) * Lr * 0.6;
        g.strokeStyle = "#6d4c41"; g.lineWidth = 2; g.beginPath(); g.moveTo(hx, hy); g.quadraticCurveTo(cxp, cyp, tx, ty); g.stroke();
        tipL = [tx, ty];
      }
      g.restore();
      const toWorld = (p) => { const r = rotP(p, pose.lean || 0); return T(r[0] - 8, r[1] - 2); };
      // the paper boat
      shadowOn(8, 3);
      poly([[-52, -2], [52, -2], [38, 16], [-38, 16]], "#fbf8f2");
      shadowOff();
      poly([[-52, -2], [-38, 16], [-22, -2]], "#ece6da"); poly([[52, -2], [38, 16], [22, -2]], "#ece6da");
      poly([[-18, -2], [0, -20], [18, -2]], "#f4efe6");
      g.strokeStyle = "rgba(120,100,80,.25)"; g.beginPath(); g.moveTo(0, -20); g.lineTo(0, 16); g.stroke();
      g.restore();
      return { tip: tipL ? toWorld(tipL) : null, hands: handPts.map(toWorld), head: toWorld([0, -28]) };
    }
    function star(x, y, r, rot, a) {
      g.globalAlpha = a; shadowOn(5, 2);
      const pts = []; for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, an = rot - Math.PI / 2 + (i * Math.PI) / 5; pts.push([x + Math.cos(an) * rr, y + Math.sin(an) * rr]); }
      poly(pts, "#ffd166"); shadowOff();
      for (let i = 0; i < 10; i += 2) poly([[x, y], pts[i], pts[(i + 1) % 10]], "rgba(255,255,255,.28)");
      g.globalAlpha = 1;
    }
    function bits(st, dt) {
      for (const b of st.bits) { b.vy += 260 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; b.life -= dt; }
      st.bits = st.bits.filter((b) => b.life > 0);
      for (const b of st.bits) { g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.globalAlpha = clamp(b.life * 2); poly([[-b.s, b.s * 0.6], [b.s, b.s * 0.6], [0, -b.s]], b.c); g.restore(); }
      g.globalAlpha = 1;
    }
    const splash = (st, x, y, n) => { for (let i = 0; i < n; i++) st.bits.push({ x, y, vx: rnd(-90, 90), vy: -rnd(80, 220), r: rnd(0, 6), vr: rnd(-8, 8), s: rnd(2, 5), c: ["#a9d3df", "#7fb3c4", "#fbf8f2", "#5e98ad"][i % 4], life: rnd(0.8, 1.3) }); };
    function bgPaper() { g.fillStyle = "#f3ede2"; g.fillRect(0, 0, W, H); g.drawImage(tex, 0, 0); g.fillStyle = "rgba(231,111,81,.08)"; g.beginPath(); g.arc(390, 70, 46, 0, Math.PI * 2); g.fill(); }
    const WIN = { x: 90, y: 62, w: 300, h: 176 };
    const TARGETS = (() => { const out = []; const cw = WIN.w / 4, ch = WIN.h / 2; for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { const x = WIN.x + i * cw, y = WIN.y + j * ch; out.push([[x, y], [x + cw, y], [x, y + ch]], [[x + cw, y], [x + cw, y + ch], [x, y + ch]]); } return out; })();

    function draw(t, dt, st) {
      g.setTransform(2, 0, 0, 2, 0, 0);
      st.bits = st.bits || [];
      let cap;
      g.lineCap = "round";
      bgPaper();
      if (CTL.loading ?? t < T_L) {
        const prog = (CTL.prog ?? clamp(ease(t / T_L)));
        fan(prog, 380, 112, 70, t);
        g.fillStyle = "#5d4037"; g.font = "600 15px system-ui, sans-serif"; g.textAlign = "center"; g.fillText(`${Math.round(prog * 100)}%`, 380, 134);
        g.font = "12px system-ui, sans-serif"; g.fillStyle = "#8d6e63"; g.fillText("installing", 380, 150);
        wave(0, t);
        const bm = boatMan(t, {});
        const fx = 240 + Math.sin(t * 0.8) * 140, dir = Math.cos(t * 0.8) > 0 ? 1 : -1;
        drawFish(fx, 236 + Math.sin(t * 2) * 3, Math.sin(t * 2) * 0.08, 1, Math.sin(t * 8) * 0.3, dir);
        wave(1, t);
        g.strokeStyle = "rgba(60,60,60,.55)"; g.lineWidth = 1; g.beginPath(); g.moveTo(bm.tip.x, bm.tip.y); g.quadraticCurveTo(240, 200, 262, 232); g.stroke();
        g.fillStyle = "#e76f51"; g.beginPath(); g.arc(262, 232, 2.5, 0, Math.PI * 2); g.fill();
        wave(2, t);
        if (Math.random() < 0.05) st.bits.push({ x: fx, y: 230, vx: 0, vy: -40, r: 0, vr: 0, s: 2, c: "#fbf8f2", life: 0.6 });
        bits(st, dt);
        cap = `Installing your new Siakap… ${Math.round(prog * 100)}%  (the fan unfolds)`;
      } else if (t < T_L + T_C) {
        const k = t - T_L;
        const shut = clamp(1 - k / 0.35);
        if (shut > 0) fan(shut, 380, 112, 70, t);
        wave(0, t);
        let pose = {}, fish;
        if (k < 2.2) {
          const cyc = (k % 0.6) / 0.6, pull = k > 0.5 ? Math.sin(Math.min(1, cyc / 0.6) * Math.PI) : 0;
          pose = { lean: -0.28 * pull, rock: -0.06 * pull, rod: -1.0 - 0.2 * pull, bend: 0.5 + 0.4 * pull };
          fish = { x: 262 + Math.sin(k * 5) * 10, y: 228 + Math.sin(k * 9) * 3, rot: Math.sin(k * 12) * 0.25 };
          if (k > 0.5 && Math.random() < 0.25) splash(st, fish.x, 214, 2);
        } else {
          const u = clamp((k - 2.2) / 1.3);
          pose = { up: u > 0.85, lean: -0.15 * (1 - u), rod: -1.4, bend: 0.1 };
          const head = boatMan(t, { up: true, lean: 0 }).head;
          fish = { x: lerp(262, head.x, ease(u)), y: lerp(228, head.y - 26, ease(u)) - Math.sin(Math.PI * u) * 110, rot: -Math.PI * 2 * ease(u) };
          if (!st.leap) { st.leap = true; splash(st, 262, 214, 26); }
        }
        if (k >= 2.2) { bgPaper(); wave(0, t); }
        const bm = boatMan(t, pose);
        if (k < 2.2) { wave(1, t); drawFish(fish.x, fish.y, fish.rot, 1, Math.sin(t * 20) * 0.5, -1); }
        else drawFish(fish.x, fish.y, fish.rot, 1, Math.sin(t * 20) * 0.5, -1);
        if (bm.tip) { g.strokeStyle = "rgba(60,60,60,.65)"; g.lineWidth = 1; g.beginPath(); g.moveTo(bm.tip.x, bm.tip.y); g.lineTo(fish.x - 36, fish.y); g.stroke(); }
        if (k < 2.2) wave(2, t); else { wave(1, t); wave(2, t); }
        bits(st, dt);
        cap = k < 0.5 ? "Installed! The fan snaps shut… a bite!" : k < 2.2 ? "Pull! The paper boat rocks." : "It flips through the air…";
      } else if (t < T_L + T_C + T_S) {
        const k = t - T_L - T_C;
        fan(1, 380, 112, 70, t, Math.sin(t * 3) * 0.08);
        wave(0, t);
        const bm = boatMan(t, { up: true, lean: Math.sin(t * 4) * 0.04 });
        const hop = k < 0.6 ? Math.abs(Math.sin(k * Math.PI * 3)) * 4 : 0;
        const fx = bm.head.x, fy = bm.head.y - 26 - hop;
        drawFish(fx, fy, Math.sin(t * 3) * 0.05, 0.9, Math.sin(t * 10) * 0.35, -1);
        const ang = Math.sin(k * 3.2) * 0.5 * Math.exp(-k * 0.6), pv = { x: fx + 34, y: fy + 2 }, sl = 22;
        const tg = { x: pv.x + Math.sin(ang) * sl, y: pv.y + Math.cos(ang) * sl };
        g.strokeStyle = "#8d6e63"; g.lineWidth = 1; g.beginPath(); g.moveTo(pv.x, pv.y); g.lineTo(tg.x, tg.y); g.stroke();
        g.save(); g.translate(tg.x, tg.y); g.rotate(-ang); shadowOn(5, 2); g.fillStyle = "#fffdf6"; g.beginPath(); g.roundRect(-30, 0, 60, 24, 4); g.fill(); shadowOff();
        g.fillStyle = "#e76f51"; g.font = "700 13px system-ui, sans-serif"; g.textAlign = "center"; g.fillText((VER()), 0, 17); g.fillStyle = "#d8cfc0"; g.beginPath(); g.arc(0, 4, 1.6, 0, Math.PI * 2); g.fill(); g.restore();
        wave(1, t); wave(2, t);
        const stars = [[60, 60, 0.1], [200, 40, 0.35], [300, 150, 0.6], [440, 200, 0.8], [250, 90, 1.0], [40, 150, 1.2]];
        for (const [x, y, d] of stars) { const kk = k - d; if (kk > 0) star(x, y + Math.sin(t * 2 + x) * 3, 12 * easeOutBack(clamp(kk / 0.4)), t * 0.6 + x, clamp(2.8 - kk)); }
        g.fillStyle = "#2b2d42"; g.font = "700 22px system-ui, sans-serif"; g.textAlign = "center"; g.globalAlpha = clamp((k - 0.4) / 0.4); g.fillText(("Siakap " + VER()), 240, 44); g.globalAlpha = 1;
        bits(st, dt);
        cap = "What a catch! (Folded fresh.)";
      } else {
        const k = Math.min(T_B, t - T_L - T_C - T_S);
        if (k < 0.6) { g.globalAlpha = 1 - k / 0.6; wave(0, t); wave(1, t); wave(2, t); g.globalAlpha = 1; }
        if (!st.src) { const head = boatMan(t, { up: true }).head; st.src = { x: head.x, y: head.y - 26 }; bgPaper(); }
        const u = ease(clamp(k / 0.6)), cx = lerp(st.src.x, 240, u), cy = lerp(st.src.y, 150, u), sc = lerp(0.9, 3.0, u);
        const pieces = fishPieces(cx, cy, 0, sc, Math.sin(t * 8) * 0.2 * (1 - u), -1);
        const src = pieces.concat(pieces);
        if (k < 0.6) { shadowOn(10, 4); for (const f of pieces) poly(f.p, f.c); shadowOff(); }
        else {
          const kk = k - 0.6;
          const allIn = kk > 1.35;
          if (!allIn) {
            TARGETS.forEach((tg, i) => {
              const s = src[i], e = ease(clamp((kk - i * 0.045) / 0.7)), rot = (1 - e) * Math.PI * (i % 2 ? 1 : -1);
              const cs = s.p.reduce((a, q) => [a[0] + q[0] / 3, a[1] + q[1] / 3], [0, 0]), ct = tg.reduce((a, q) => [a[0] + q[0] / 3, a[1] + q[1] / 3], [0, 0]);
              const c = [lerp(cs[0], ct[0], e), lerp(cs[1], ct[1], e)];
              const pts = s.p.map((q, j) => { const v = [lerp(q[0] - cs[0], tg[j][0] - ct[0], e), lerp(q[1] - cs[1], tg[j][1] - ct[1], e)]; const r = rotP(v, rot); return [c[0] + r[0], c[1] + r[1]]; });
              shadowOn(6 * (1 - e) + 2, 3 * (1 - e) + 1); poly(pts, mix(s.c, i % 3 ? "#fbf8f2" : "#f5f0e6", e)); shadowOff();
            });
          } else {
            const kc = kk - 1.35;
            shadowOn(14, 5); g.fillStyle = "#fbf8f2"; g.fillRect(WIN.x, WIN.y, WIN.w, WIN.h); shadowOff();
            g.strokeStyle = `rgba(120,100,80,${0.25 * clamp(1 - kc / 1.0)})`; g.lineWidth = 1;
            for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(WIN.x + (WIN.w / 4) * i, WIN.y); g.lineTo(WIN.x + (WIN.w / 4) * i, WIN.y + WIN.h); g.stroke(); }
            g.beginPath(); g.moveTo(WIN.x, WIN.y + WIN.h / 2); g.lineTo(WIN.x + WIN.w, WIN.y + WIN.h / 2); g.stroke();
            const bar = easeOut(clamp(kc / 0.35));
            g.fillStyle = "#2b2d42"; g.fillRect(WIN.x, WIN.y, WIN.w * bar, 24);
            if (kc > 0.3) {
              g.globalAlpha = clamp((kc - 0.3) / 0.3);
              g.fillStyle = "#fbf8f2"; g.font = "600 12px system-ui, sans-serif"; g.textAlign = "left"; g.fillText("Siakap", WIN.x + 12, WIN.y + 16);
              for (const [i, c] of [["#9aa5b1", 0], ["#9aa5b1", 1], ["#e76f51", 2]].map((v, i) => [i, v[0]])) { g.fillStyle = c; g.beginPath(); g.arc(WIN.x + WIN.w - 46 + i * 16, WIN.y + 12, 4, 0, Math.PI * 2); g.fill(); }
              g.globalAlpha = 1;
            }
            if (kc > 0.45) {
              const a = clamp((kc - 0.45) / 0.4);
              g.globalAlpha = a; drawFish(240, 140 + Math.sin(t * 2) * 3, Math.sin(t * 2) * 0.05, 1.4, Math.sin(t * 6) * 0.3, 1);
              g.fillStyle = "#2b2d42"; g.font = "700 20px system-ui, sans-serif"; g.textAlign = "center"; g.fillText(("Siakap " + VER()), 240, 200);
              g.fillStyle = "#8d8d9a"; g.font = "13px system-ui, sans-serif"; g.fillText("Folded and ready.", 240, 220);
              g.globalAlpha = 1;
            }
          }
        }
        bits(st, dt);
        cap = k < 0.6 ? "The siakap leaps up…" : k < 1.95 ? "…and unfolds, piece by piece…" : ("…into the new window. Siakap " + VER());
      }
      return cap;
    }
    return {
      name: "Paper Craft", W, H, pixel: false,
      desc: ("Smooth, not pixel. Everything is folded paper with soft drop shadows: layered paper waves, a paper boat, a fisherman with a conical hat, and an origami siakap made of folded triangles. Progress is a paper fan unfolding pleat by pleat. The fan snaps shut on the bite, and the boat rocks as he pulls. The fish does a full flip through the air with paper splashes. He shows it off with a swinging tag that says " + VER() + " and paper stars popping up. For the ending the origami fish flies up and unfolds piece by piece, every triangle spinning out to tile a flat sheet, which becomes the new window."),
      TOTAL, draw,
    };
  })();

  
export const designs = { pond, pov, paper };
export function run(d, ctx, t, dt, st, now) {
  g = ctx; clock = now;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  return d.draw(t, dt, st);
}
