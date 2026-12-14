// Kopitiam Chaos (Beta): a night-market cooking game in its own tab.
//
// Walk with WASD or the arrows (or click a station to walk there), E or Space
// to use the station you stand next to, Shift to dash. Grab a siakap from the
// icebox, slice it, grill it (don't let it burn), brew teh tarik, steam nasi
// lemak, and serve each counter what it ordered before it walks out. Ringgit
// earned buys kitchen upgrades that last; a share goes to Kapi's coins.
// Runs only while its tab is in front, and keys only while it has focus.
import { addCoins } from "./companion";
import { drawFish, type Look } from "./fishart";
import { play } from "./sound";
import { h, modal } from "./ui";

type Item = "raw" | "fillet" | "grilled" | "teh" | "nasi" | "burnt";
const NAMES: Record<Item, string> = { raw: "Raw siakap", fillet: "Sliced siakap", grilled: "Grilled siakap", teh: "Teh tarik", nasi: "Nasi lemak", burnt: "Burnt mess" };
const MENU: { item: Item; price: number }[] = [{ item: "grilled", price: 28 }, { item: "teh", price: 14 }, { item: "nasi", price: 20 }];
const MODES = [
  { id: "standard", name: "Standard shift", dur: 90, mult: 1, about: "90 seconds of dinner service" },
  { id: "rush", name: "Lunch rush", dur: 60, mult: 1.5, about: "60 seconds, faster crowd, 1.5× pay" },
  { id: "endless", name: "Endless market", dur: Infinity, mult: 1, about: "Serve until three customers walk out" },
] as const;
type ModeId = (typeof MODES)[number]["id"];
const UPGRADES = [
  { id: "speed", name: "Chef's sandals", max: 4, cost: 40, about: "Walk 18% faster" },
  { id: "cook", name: "Turbo wok", max: 4, cost: 50, about: "Grill and brew 25% faster" },
  { id: "nonstick", name: "Non-stick grill", max: 3, cost: 55, about: "Food takes 45% longer to burn" },
  { id: "bell", name: "Service bell", max: 3, cost: 45, about: "Customers wait 20% longer" },
] as const;
type UpId = (typeof UPGRADES)[number]["id"];
const SAVE_KEY = "siakap.kopitiam.save";
const GRILLED: Look = { top: "#5a3214", mid: "#8f5a2a", belly: "#d29a5a", fin: "#6b3d18", eye: "#f4e4c8", tall: 0.45 };
const SHIRTS = ["#e5484d", "#3e8ee8", "#2fbf71", "#a463f2", "#e8559c"];

interface Station { id: string; type: "serve" | "source" | "chop" | "grill" | "brew" | "trash"; x: number; y: number; w: number; h: number; label: string; out?: Item; item?: Item | null; status?: "idle" | "cooking" | "ready" | "burnt"; prog: number; dur: number; burn: number; order?: { item: Item; price: number; pat: number; max: number; shirt: string } | null }

function load(): { cash: number; upg: Record<UpId, number> } {
  const upg: Record<UpId, number> = { speed: 0, cook: 0, nonstick: 0, bell: 0 };
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    for (const u of UPGRADES) upg[u.id] = Math.min(u.max, Math.max(0, Math.floor(Number(s.upg?.[u.id]) || 0)));
    return { cash: Math.max(0, Math.floor(Number(s.cash) || 0)), upg };
  } catch {
    return { cash: 0, upg };
  }
}

export function buildKopitiam(): HTMLElement {
  const canvas = h("canvas", { class: "fish-canvas", role: "img", "aria-label": "Kopitiam Chaos game", tabindex: 0 }) as HTMLCanvasElement;
  const g = canvas.getContext("2d")!;
  const modeEl = h("span", { class: "badge" });
  const cashEl = h("span", { class: "mono" });
  const servedEl = h("span", { class: "mono" });
  const comboEl = h("span", { class: "hunt-combo mono" });
  const timeEl = h("span", { class: "mono" });
  const handEl = h("span", { class: "mono" });
  const rnd = Math.random;

  const saved = load();
  let cash = saved.cash;
  const upg = saved.upg;
  const save = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ cash, upg }));
    } catch {
      /* storage full or blocked: progress just isn't kept */
    }
  };

  let W = 800, H = 500;
  let modeId: ModeId = "standard";
  let started = false, paused = false, over = false;
  let time = 0, elapsed = 0, anim = 0, shift = 1, served = 0, earned = 0, combo = 1, comboTimer = 0, lives = 3, spawnCd = 1;
  let chef = { x: 400, y: 250, angle: 0, hand: null as Item | null, dashCd: 0, dashTimer: 0, vx: 0, vy: 0 };
  let stations: Station[] = [];
  let parts: { x: number; y: number; vx: number; vy: number; r: number; life: number; color: string }[] = [];
  let texts: { x: number; y: number; text: string; color: string; life: number }[] = [];
  let target: { x: number; y: number } | null = null;
  const keys: Record<string, boolean> = {};
  const mode = () => MODES.find((m) => m.id === modeId)!;

  const burst = (x: number, y: number, color: string, n: number, spd: number) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, s = (0.3 + rnd() * 0.7) * spd;
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 2.5 + rnd() * 2, life: 0.45, color });
    }
  };
  const float = (x: number, y: number, text: string, color: string) => texts.push({ x, y, text, color, life: 1 });

  function layout(): Station[] {
    const cx = W / 2, cy = H / 2;
    const topY = Math.max(98, cy - 145), botY = Math.min(H - 76, cy + 145);
    const leftX = Math.max(88, cx - 235), rightX = Math.min(W - 88, cx + 235);
    const s = (id: string, type: Station["type"], x: number, y: number, w: number, hh: number, label: string, extra: Partial<Station> = {}): Station => ({ id, type, x, y, w, h: hh, label, prog: 0, dur: 0, burn: 0, ...extra });
    return [
      s("serve0", "serve", cx - 134, topY, 96, 54, "Counter 1", { order: null }),
      s("serve1", "serve", cx, topY, 96, 54, "Counter 2", { order: null }),
      s("serve2", "serve", cx + 134, topY, 96, 54, "Counter 3", { order: null }),
      s("icebox", "source", leftX, cy - 48, 78, 64, "Icebox", { out: "raw" }),
      s("chop", "chop", leftX, cy + 48, 78, 64, "Chopping board", { item: null }),
      s("kettle", "brew", rightX, cy - 48, 78, 64, "Teh tarik", { out: "teh", status: "idle", dur: 2.2 }),
      s("steamer", "brew", rightX, cy + 48, 78, 64, "Nasi lemak", { out: "nasi", status: "idle", dur: 2.5 }),
      s("grill0", "grill", cx - 98, botY, 86, 60, "Charcoal 1", { status: "idle", dur: 3.4 }),
      s("grill1", "grill", cx + 6, botY, 86, 60, "Charcoal 2", { status: "idle", dur: 3.4 }),
      s("trash", "trash", cx + 118, botY, 70, 60, "Bin"),
    ];
  }

  function order() {
    const pick = MENU[Math.floor(rnd() * MENU.length)];
    const max = (modeId === "rush" ? 19 : 24) * (1 + upg.bell * 0.2);
    return { ...pick, pat: max, max, shirt: SHIRTS[Math.floor(rnd() * SHIRTS.length)] };
  }

  function reset(next = false) {
    shift = next ? shift + 1 : 1;
    time = mode().dur;
    over = paused = false;
    elapsed = served = earned = comboTimer = 0;
    combo = 1;
    lives = 3;
    spawnCd = 1;
    chef = { x: W / 2, y: H / 2, angle: 0, hand: null, dashCd: 0, dashTimer: 0, vx: 0, vy: 0 };
    stations = layout();
    stations[0].order = order();
    stations[1].order = order();
    parts = [];
    texts = [];
    target = null;
    hud();
  }

  function hud() {
    modeEl.textContent = `${mode().name} · Shift ${shift}${modeId === "endless" ? ` · ${lives} lives` : ""}`;
    cashEl.textContent = `RM ${cash}`;
    servedEl.textContent = `Served ${served}`;
    comboEl.textContent = combo > 1 ? `Combo ×${combo}` : "";
    const t = Math.floor(modeId === "endless" ? elapsed : time);
    timeEl.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
    handEl.textContent = `Hands: ${chef.hand ? NAMES[chef.hand] : "empty"}`;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = Math.max(320, Math.round(r.width));
    H = Math.max(260, Math.round(r.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Keep what's on each station; only the positions move.
    const fresh = layout();
    stations = stations.length ? stations.map((s, i) => ({ ...s, x: fresh[i].x, y: fresh[i].y })) : fresh;
  }

  function nearest(): Station | null {
    let best: Station | null = null, min = 78;
    for (const s of stations) {
      const d = Math.hypot(chef.x - s.x, chef.y - s.y);
      if (d < min) ((min = d), (best = s));
    }
    return best;
  }

  function prompt(s: Station): string | null {
    const hand = chef.hand;
    if (s.type === "source" && !hand) return "Grab";
    if (s.type === "chop") {
      if (!s.item && hand === "raw") return "Place";
      if (s.item === "raw") return "Slice";
      if (s.item === "fillet" && !hand) return "Take";
    }
    if (s.type === "grill") {
      if (s.status === "idle" && hand === "fillet") return "Grill";
      if ((s.status === "ready" || s.status === "burnt") && !hand) return "Take";
    }
    if (s.type === "brew") {
      if (s.status === "idle") return "Brew";
      if (s.status === "ready" && !hand) return "Take";
    }
    if (s.type === "trash" && hand) return "Bin it";
    if (s.type === "serve" && s.order && hand === s.order.item) return "Serve";
    return null;
  }

  function use() {
    if (!started || paused || over) return;
    const s = nearest();
    if (!s) return;
    if (s.type === "source" && !chef.hand) {
      chef.hand = s.out!;
      play("click");
    } else if (s.type === "chop") {
      if (!s.item && chef.hand === "raw") ((s.item = "raw"), (s.prog = 0), (chef.hand = null), play("click"));
      else if (s.item === "raw") {
        s.prog += 0.36;
        play("toggle");
        burst(s.x, s.y, "#f4a3ad", 6, 70);
        if (s.prog >= 1) ((s.item = "fillet"), play("chime"), float(s.x, s.y - 28, "Sliced", "#7be0b0"));
      } else if (s.item === "fillet" && !chef.hand) ((chef.hand = "fillet"), (s.item = null), (s.prog = 0), play("click"));
    } else if (s.type === "grill") {
      if (s.status === "idle" && chef.hand === "fillet") ((s.status = "cooking"), (s.prog = s.burn = 0), (chef.hand = null), play("click"));
      else if ((s.status === "ready" || s.status === "burnt") && !chef.hand) {
        chef.hand = s.status === "ready" ? "grilled" : "burnt";
        s.status = "idle";
        s.prog = s.burn = 0;
        play("click");
      }
    } else if (s.type === "brew") {
      if (s.status === "idle") ((s.status = "cooking"), (s.prog = 0), play("click"));
      else if (s.status === "ready" && !chef.hand) ((chef.hand = s.out!), (s.status = "idle"), (s.prog = 0), play("click"));
    } else if (s.type === "trash" && chef.hand) {
      chef.hand = null;
      play("close");
      float(s.x, s.y - 24, "Binned", "#a3adbb");
    } else if (s.type === "serve" && s.order && chef.hand) {
      if (chef.hand === s.order.item) {
        const pay = Math.round(s.order.price * mode().mult * (1 + (combo - 1) * 0.25));
        cash += pay;
        earned += pay;
        served++;
        combo = Math.min(5, combo + 1);
        comboTimer = 10;
        chef.hand = null;
        s.order = null;
        play("chime");
        burst(s.x, s.y, "#ffe066", 18, 130);
        float(s.x, s.y - 30, `+RM ${pay}`, "#7be0b0");
      } else {
        float(s.x, s.y - 26, "Wrong dish", "#ff8a95");
        play("fail");
      }
    }
    hud();
  }

  function dash() {
    if (!started || paused || over || chef.dashCd > 0) return;
    chef.dashTimer = 0.14;
    chef.dashCd = 0.72;
    chef.vx = Math.cos(chef.angle) * 600;
    chef.vy = Math.sin(chef.angle) * 600;
    burst(chef.x, chef.y, "#ffe066", 10, 95);
  }

  function finish() {
    over = true;
    target = null;
    save();
    const coins = Math.floor(earned / 20);
    addCoins(coins);
    play("splash");
    const stars = served >= 12 ? 3 : served >= 6 ? 2 : 1;
    void modal<"next" | "gear" | undefined>(
      "Shift complete",
      (close) => {
        const body = h(
          "div",
          { class: "hunt-over" },
          h("div", {}, h("div", { class: "muted small" }, "Earned"), h("strong", {}, `RM ${earned}`)),
          h("div", {}, h("div", { class: "muted small" }, "Served"), h("strong", {}, String(served))),
          h("div", {}, h("div", { class: "muted small" }, "Rating"), h("strong", {}, `${stars} / 3`)),
          h("p", { class: "muted small" }, coins ? `Kapi gets ${coins} coins from tonight's takings.` : "The night market crowd has gone home."),
        );
        const next = h("button", { class: "primary", onclick: () => close("next") }, "Next shift");
        return { body, actions: [h("button", { onclick: () => close("gear") }, "Upgrades"), next], focus: next };
      },
      { dismissValue: undefined },
    ).then((v) => {
      if (v === "gear") upgrades(() => reset(true));
      else if (v === "next") reset(true);
      canvas.focus();
    });
  }

  function update(dt: number) {
    anim += dt;
    if (!started || paused || over) return;
    if (modeId === "endless") elapsed += dt;
    else if ((time -= dt) <= 0) {
      time = 0;
      hud();
      finish();
      return;
    }
    if (combo > 1 && (comboTimer -= dt) <= 0) combo = 1;

    if (chef.dashCd > 0) chef.dashCd -= dt;
    const spd = 240 * (1 + upg.speed * 0.18);
    if (chef.dashTimer > 0) chef.dashTimer -= dt;
    else {
      const k = (...c: string[]) => c.some((x) => keys[x]);
      let ix = (k("KeyD", "ArrowRight") ? 1 : 0) - (k("KeyA", "ArrowLeft") ? 1 : 0);
      let iy = (k("KeyS", "ArrowDown") ? 1 : 0) - (k("KeyW", "ArrowUp") ? 1 : 0);
      if (!ix && !iy && target) {
        const dx = target.x - chef.x, dy = target.y - chef.y;
        if (Math.hypot(dx, dy) > 8) ((ix = dx), (iy = dy));
        else ((target = null), use());
      }
      const len = Math.hypot(ix, iy) || 1;
      chef.vx = (ix / len) * spd;
      chef.vy = (iy / len) * spd;
      if (ix || iy) chef.angle = Math.atan2(chef.vy, chef.vx);
    }
    chef.x = Math.max(40, Math.min(W - 40, chef.x + chef.vx * dt));
    chef.y = Math.max(55, Math.min(H - 45, chef.y + chef.vy * dt));

    const cook = 1 + upg.cook * 0.25, burnAt = 4.2 * (1 + upg.nonstick * 0.45);
    for (const s of stations) {
      if (s.status === "cooking") {
        s.prog += dt * cook;
        if (s.type === "grill" && rnd() < dt * 4) burst(s.x, s.y - 6, "rgba(251,146,60,.7)", 1, 30);
        if (s.prog >= s.dur) ((s.status = "ready"), (s.prog = s.dur), play("enter"));
      } else if (s.status === "ready" && s.type === "grill") {
        s.burn += dt;
        if (rnd() < dt * 5) burst(s.x, s.y - 8, "rgba(148,163,184,.5)", 1, 25);
        if (s.burn >= burnAt) ((s.status = "burnt"), play("error"), float(s.x, s.y - 28, "Burnt", "#ff8a95"));
      }
      if (s.order && (s.order.pat -= dt) <= 0) {
        s.order = null;
        combo = 1;
        play("fail");
        float(s.x, s.y - 24, "Walked out", "#ff8a95");
        if (modeId === "endless" && --lives <= 0) {
          hud();
          finish();
          return;
        }
      }
    }
    if ((spawnCd -= dt) <= 0) {
      spawnCd = modeId === "rush" ? 2.4 : Math.max(2.2, 4.3 - shift * 0.3);
      const empty = stations.filter((s) => s.type === "serve" && !s.order);
      if (empty.length) empty[Math.floor(rnd() * empty.length)].order = order();
    }
    parts = parts.filter((q) => ((q.life -= dt), (q.x += q.vx * dt), (q.y += q.vy * dt), q.life > 0));
    texts = texts.filter((t) => ((t.life -= dt), (t.y -= 30 * dt), t.life > 0));
    hud();
  }

  // ---- drawing (all shapes, no emoji)
  const rr = (x: number, y: number, w: number, hh: number, r: number, fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y, w, hh, r);
    g.fill();
  };
  const circle = (x: number, y: number, r: number, fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  function dish(item: Item, x: number, y: number, size = 1) {
    g.save();
    g.translate(x, y);
    g.scale(size, size);
    if (item === "raw") drawFish(g, 0, 0, 34, 1, { kind: "siakap", wag: 0 });
    else if (item === "grilled") {
      circle(0, 2, 15, "#f3ead8");
      drawFish(g, 0, 1, 28, 1, { kind: "siakap", look: GRILLED, wag: 0 });
    } else if (item === "fillet") {
      rr(-12, -6, 24, 12, 6, "#f7b0a0");
      g.strokeStyle = "#ffffff";
      g.lineWidth = 1.5;
      for (const sx of [-5, 1, 7]) (g.beginPath(), g.moveTo(sx, -5), g.lineTo(sx - 3, 5), g.stroke());
    } else if (item === "teh") {
      g.fillStyle = "#c98a4b";
      g.beginPath();
      g.moveTo(-8, -10);
      g.lineTo(8, -10);
      g.lineTo(6, 12);
      g.lineTo(-6, 12);
      g.closePath();
      g.fill();
      rr(-8, -13, 16, 5, 2, "#f4e7cf");
      g.strokeStyle = "rgba(255,255,255,.55)";
      g.lineWidth = 1;
      g.strokeRect(-8, -13, 16, 25);
    } else if (item === "nasi") {
      circle(0, 3, 15, "#3f8f4a"); // banana leaf
      circle(-3, 1, 8, "#ffffff");
      circle(7, 5, 4, "#d7352b"); // sambal
      circle(-2, 10, 3.5, "#fff4c2");
      circle(-2, 10, 1.8, "#f2b01e"); // egg
      g.fillStyle = "#b5772f";
      g.fillRect(4, -6, 7, 3); // ikan bilis
    } else {
      circle(0, 3, 11, "#2a2522");
      circle(-6, -8 - Math.sin(anim * 4) * 2, 5, "rgba(160,160,160,.55)");
      circle(4, -12 - Math.cos(anim * 4) * 2, 6, "rgba(160,160,160,.45)");
    }
    g.restore();
  }

  function stationArt(s: Station) {
    if (s.type === "source") {
      rr(-s.w / 2 + 6, -s.h / 2 + 6, s.w - 12, s.h - 12, 6, "#2a8fc4");
      g.fillStyle = "#cdeefc";
      g.fillRect(-20, -16, 12, 10);
      g.fillRect(8, 6, 12, 10);
      dish("raw", 0, 0);
    } else if (s.type === "chop") {
      rr(-s.w / 2 + 8, -s.h / 2 + 8, s.w - 16, s.h - 16, 6, "#9c5a1c");
      rr(-s.w / 2 + 12, -s.h / 2 + 12, s.w - 24, s.h - 24, 4, "#c98a3a");
      if (!s.item) {
        g.fillStyle = "#cbd5e1";
        g.fillRect(6, -12, 12, 18);
        g.fillStyle = "#3d1a05";
        g.fillRect(10, 6, 4, 8);
      }
    } else if (s.type === "grill") {
      rr(-s.w / 2 + 6, -s.h / 2 + 6, s.w - 12, s.h - 12, 6, "#1f2733");
      g.fillStyle = `rgba(229,72,77,${0.55 + Math.sin(anim * 8) * 0.2})`;
      g.fillRect(-s.w / 2 + 12, -s.h / 2 + 12, s.w - 24, s.h - 24);
      g.strokeStyle = "#3a4656";
      g.lineWidth = 2;
      for (let gx = -24; gx <= 24; gx += 12) (g.beginPath(), g.moveTo(gx, -16), g.lineTo(gx, 16), g.stroke());
    } else if (s.type === "brew") {
      circle(0, 0, 22, s.out === "teh" ? "#7a3a10" : "#0f5a44");
      g.strokeStyle = "#e0a83a";
      g.lineWidth = 2;
      g.stroke();
      if (s.status === "idle") dish(s.out!, 0, 0, 0.8);
    } else if (s.type === "trash") {
      circle(0, 0, 20, "#3a4656");
      circle(0, 0, 14, "#141b24");
    } else {
      rr(-s.w / 2 + 4, -s.h / 2 + 4, s.w - 8, s.h - 8, 6, "#3d1a05");
    }
  }

  const bar = (x: number, y: number, w: number, frac: number, col: string, hh = 6) => {
    g.fillStyle = "#141b24";
    g.fillRect(x, y, w, hh);
    g.fillStyle = col;
    g.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), hh);
  };

  function draw() {
    g.fillStyle = "#180e07";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#22140b";
    for (let x = 0; x < W; x += 44) for (let y = 0; y < H; y += 44) if ((x / 44 + y / 44) % 2 === 0) g.fillRect(x, y, 44, 44);
    const cx = W / 2, cy = H / 2, topY = Math.max(98, cy - 145);
    g.fillStyle = "rgba(180,83,9,.16)";
    g.strokeStyle = "rgba(251,191,36,.22)";
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(cx - 195, cy - 108, 390, 216, 18);
    g.fill();
    g.stroke();
    g.fillStyle = "#3b210e";
    g.fillRect(0, 0, W, topY - 26);
    g.fillStyle = "#92400e";
    g.fillRect(0, topY - 30, W, 6);
    // Hanging lanterns along the awning.
    for (let lx = 60; lx < W; lx += 140) {
      const sway = Math.sin(anim * 1.6 + lx) * 2;
      g.strokeStyle = "#5a3214";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(lx, 0);
      g.lineTo(lx + sway, topY - 104);
      g.stroke();
      rr(lx + sway - 9, topY - 104, 18, 22, 8, "#d7352b");
      g.fillStyle = "#f2b01e";
      g.fillRect(lx + sway - 6, topY - 106, 12, 3);
      g.fillRect(lx + sway - 6, topY - 83, 12, 3);
    }
    for (const [px, py] of [[36, topY + 12], [W - 36, topY + 12], [36, H - 56], [W - 36, H - 56]]) {
      circle(px, py, 14, "#78350f");
      circle(px - 5, py - 4, 8, "#15803d");
      circle(px + 5, py - 3, 8, "#15803d");
      circle(px, py + 4, 8, "#15803d");
    }
    g.save();
    g.globalCompositeOperation = "lighter";
    for (const [lx, ly] of [[cx - 160, cy - 80], [cx + 160, cy - 80], [cx, cy + 80]]) {
      const r = 170 + Math.sin(anim * 2 + lx) * 12;
      const glow = g.createRadialGradient(lx, ly, 10, lx, ly, r);
      glow.addColorStop(0, "rgba(251,146,60,.13)");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      circle(lx, ly, r, glow as unknown as string);
    }
    g.restore();

    const near = started && !over ? nearest() : null;
    g.textAlign = "center";
    for (const s of stations) {
      const isNear = near === s;
      const match = s.type === "serve" && s.order && chef.hand === s.order.item;
      g.save();
      g.translate(s.x, s.y);
      rr(-s.w / 2 + 3, -s.h / 2 + 5, s.w, s.h, 12, "rgba(0,0,0,.45)");
      rr(-s.w / 2, -s.h / 2, s.w, s.h, 12, s.status === "ready" ? "#0f5a44" : s.status === "burnt" ? "#6b1d1d" : "#2d1c10");
      g.strokeStyle = match ? "#34d399" : isNear ? "#fbbf24" : "rgba(251,191,36,.35)";
      g.lineWidth = isNear || match ? 3 : 1.5;
      g.stroke();
      stationArt(s);
      g.fillStyle = isNear ? "#fde047" : "#fde68a";
      g.font = "600 11px system-ui, sans-serif";
      g.fillText(s.label, 0, s.h / 2 + 15);
      if (s.type === "chop" && s.item) {
        dish(s.item, 0, 0);
        if (s.item === "raw") bar(-24, -s.h / 2 - 10, 48, s.prog, "#34d399");
      }
      if ((s.type === "grill" || s.type === "brew") && s.status !== "idle") {
        dish(s.status === "burnt" ? "burnt" : s.type === "grill" ? (s.status === "cooking" ? "fillet" : "grilled") : s.out!, 0, 0);
        if (s.status === "cooking") bar(-26, -s.h / 2 - 10, 52, s.prog / s.dur, "#fbbf24");
        else if (s.status === "ready" && s.type === "grill") bar(-26, -s.h / 2 - 10, 52, s.burn / (4.2 * (1 + upg.nonstick * 0.45)), "#ff6b7a");
      }
      if (s.type === "serve" && s.order) {
        const o = s.order;
        g.fillStyle = o.shirt;
        g.beginPath();
        g.arc(0, -s.h / 2 - 14, 13, Math.PI, 0);
        g.fill();
        circle(0, -s.h / 2 - 22, 10, "#f6c99a");
        g.fillStyle = "#1e293b";
        g.beginPath();
        g.arc(0, -s.h / 2 - 25, 10, Math.PI, 0);
        g.fill();
        rr(-22, -14, 44, 30, 10, "#fdf6e7");
        dish(o.item, 0, 1, 0.85);
        const pct = o.pat / o.max;
        bar(-26, -s.h / 2 - 4, 52, pct, pct > 0.35 ? "#34d399" : "#ff6b7a", 5);
      }
      const say = isNear ? prompt(s) : null;
      if (say) {
        rr(-34, -s.h / 2 - 54, 68, 20, 6, "rgba(15,23,42,.92)");
        g.fillStyle = "#fde047";
        g.font = "700 11px system-ui, sans-serif";
        g.fillText(`E · ${say}`, 0, -s.h / 2 - 40);
      }
      g.restore();
    }

    // Order tickets, top left.
    let tx = 12;
    for (const s of stations) {
      if (!s.order) continue;
      const pct = s.order.pat / s.order.max;
      rr(tx, 10, 112, 34, 8, "rgba(32,19,10,.92)");
      g.strokeStyle = pct < 0.35 ? "rgba(255,107,122,.8)" : "rgba(251,191,36,.3)";
      g.lineWidth = 1;
      g.stroke();
      dish(s.order.item, tx + 18, 27, 0.7);
      g.fillStyle = "#fff7e6";
      g.font = "600 10px system-ui, sans-serif";
      g.textAlign = "left";
      g.fillText(NAMES[s.order.item], tx + 34, 24);
      bar(tx + 34, 30, 68, pct, pct > 0.35 ? "#34d399" : "#ff6b7a", 4);
      g.textAlign = "center";
      tx += 120;
    }

    // Chef: apron, hands, toque.
    g.save();
    g.translate(chef.x, chef.y);
    circle(2, 4, 18, "rgba(0,0,0,.4)");
    g.rotate(chef.angle);
    rr(-14, -18, 28, 36, 12, "#f59e0b");
    circle(14, -10, 5, "#f6c99a");
    circle(14, 10, 5, "#f6c99a");
    circle(0, 0, 11, "#ffffff");
    g.strokeStyle = "#d9dee5";
    g.lineWidth = 1.5;
    g.stroke();
    g.restore();
    if (chef.hand) dish(chef.hand, chef.x, chef.y - 30, 0.9);

    for (const q of parts) {
      g.globalAlpha = Math.max(0, q.life * 2);
      circle(q.x, q.y, q.r, q.color);
    }
    g.globalAlpha = 1;
    g.font = "700 13px system-ui, sans-serif";
    for (const t of texts) {
      g.globalAlpha = Math.min(1, t.life);
      g.fillStyle = t.color;
      g.fillText(t.text, t.x, t.y);
    }
    g.globalAlpha = 1;
    if (!started || paused) {
      g.fillStyle = "rgba(16,8,4,.6)";
      g.fillRect(0, 0, W, H);
      g.fillStyle = "#ffffff";
      g.font = "800 40px system-ui, sans-serif";
      g.fillText(paused ? "Paused" : "Kopitiam Chaos", W / 2, H / 2 - 10);
      g.font = "600 16px system-ui, sans-serif";
      g.fillStyle = "#fde68a";
      g.fillText(paused ? "Close the window to carry on" : "Click to open the stall", W / 2, H / 2 + 24);
    }
    g.textAlign = "start";
  }

  // ---- input (keys only while the game has focus)
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    canvas.focus();
    if (!started) {
      started = true;
      reset();
      return;
    }
    if (paused || over) return;
    const r = canvas.getBoundingClientRect();
    target = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  canvas.addEventListener("keydown", (e) => {
    if (/^(Arrow|Key[WASDE]$|Space$|Shift)/.test(e.code)) e.preventDefault();
    keys[e.code] = true;
    target = null;
    if (e.repeat) return;
    if (e.code === "KeyE" || e.code === "Space") use();
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") dash();
  });
  canvas.addEventListener("keyup", (e) => (keys[e.code] = false));
  canvas.addEventListener("blur", () => {
    for (const k in keys) keys[k] = false;
  });

  function pausedModal<T>(title: string, build: (close: (v?: T) => void) => { body: Node; actions?: Node[]; focus?: HTMLElement }): Promise<T | undefined> {
    const was = paused;
    paused = true;
    return modal<T | undefined>(title, build, { dismissValue: undefined }).then((v) => {
      paused = was;
      canvas.focus();
      return v;
    });
  }

  function upgrades(after?: () => void) {
    void pausedModal<void>("Kitchen upgrades", (close) => {
      const body = h("div", { class: "tackle" });
      const render = () =>
        body.replaceChildren(
          h("p", { class: "muted small" }, `RM ${cash} in the till. Upgrades stay for every shift.`),
          ...UPGRADES.map((u) => {
            const lvl = upg[u.id], maxed = lvl >= u.max, cost = u.cost * (lvl + 1);
            return h(
              "div",
              { class: "tackle-row" },
              h("div", {}, h("div", { class: "fish-book-name" }, `${u.name} · ${lvl}/${u.max}`), h("div", { class: "muted small" }, u.about)),
              maxed
                ? h("span", { class: "muted small" }, "Maxed")
                : h("button", {
                    type: "button",
                    disabled: cash < cost,
                    onclick: () => {
                      if (cash < cost || upg[u.id] >= u.max) return;
                      cash -= cost;
                      upg[u.id]++;
                      save();
                      play("chime");
                      hud();
                      render();
                    },
                  }, `Buy · RM ${cost}`),
            );
          }),
        );
      render();
      const ok = h("button", { class: "primary", onclick: () => close() }, "Done");
      return { body, actions: [ok], focus: ok };
    }).then(() => after?.());
  }

  function modes() {
    void pausedModal<ModeId>("Choose a shift", (close) => {
      const body = h(
        "div",
        { class: "tackle" },
        h("p", { class: "muted small" }, "Picking a shift starts it from the beginning."),
        ...MODES.map((m) =>
          h(
            "div",
            { class: `tackle-row${m.id === modeId ? " used" : ""}` },
            h("div", {}, h("div", { class: "fish-book-name" }, m.name), h("div", { class: "muted small" }, m.about)),
            h("button", { type: "button", onclick: () => close(m.id) }, m.id === modeId ? "Restart" : "Play"),
          ),
        ),
      );
      const cancel = h("button", { onclick: () => close() }, "Cancel");
      return { body, actions: [cancel], focus: cancel };
    }).then((id) => {
      if (!id) return;
      modeId = id;
      started = true;
      reset();
    });
  }

  // ---- loop: only while the tab is in front
  let last = 0;
  const frame = (now: number) => {
    if (!canvas.isConnected) return;
    requestAnimationFrame(frame);
    if (canvas.offsetParent === null || document.hidden) {
      last = 0;
      return;
    }
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    update(dt);
    draw();
    canvas.dataset.state = !started ? "ready" : over ? "over" : paused ? "paused" : "cooking";
  };
  requestAnimationFrame(frame);
  hud();

  return h(
    "div",
    { class: "fish-page" },
    h(
      "div",
      { class: "fish-head" },
      h("h1", {}, "Kopitiam Chaos ", h("span", { class: "badge beta" }, "Beta"), modeEl),
      h(
        "div",
        { class: "fish-head-right" },
        timeEl,
        cashEl,
        servedEl,
        comboEl,
        handEl,
        h("button", { type: "button", onclick: modes }, "Shifts"),
        h("button", { type: "button", class: "primary", onclick: () => upgrades() }, "Upgrades"),
      ),
    ),
    h("p", { class: "muted small fish-help" }, "WASD or arrows to walk, or click a station · E or Space to use it · Shift to dash · siakap: icebox, chop, grill (take it off before it burns) · teh tarik and nasi lemak brew by themselves."),
    canvas,
  );
}
