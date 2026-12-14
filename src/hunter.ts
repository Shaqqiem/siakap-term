// Siakap Hunter (Beta): a harpoon diving game in its own tab.
//
// Swim with WASD or the arrows, aim with the mouse, click or hold to fire,
// Space to dash. Oxygen drains slowly; fish drop coins and O₂ bubbles. Clear
// a wave's quota and a boss comes. Coins found in a dive buy upgrades for
// that dive; at the end a share of the score goes to Kapi's coins. Kapi's
// coins also buy the net gun and the mini torpedo for good (1/2/3 or Q to
// switch). Every third boss is the Kraken. Esc or P pauses.
// Runs only while its tab is in front, and keys only while it has focus.
import { addCoins, coins as kapiCoinsNow, spendCoins } from "./companion";
import { drawFish, shade, type Look } from "./fishart";
import { award, isPauseKey, Juice, showMedals, type Medal } from "./gamekit";
import { play, tone } from "./sound";
import { h, modal } from "./ui";

interface Kind { id: string; name: string; r: number; hp: number; speed: number; dmg: number; pts: number; coins: number; look: Look; aggro: boolean; shoots?: boolean; angry?: boolean; jelly?: boolean; lure?: boolean }
const KINDS: Kind[] = [
  { id: "snapper", name: "Reef snapper", r: 16, hp: 25, speed: 95, dmg: 8, pts: 30, coins: 6, aggro: false, look: { top: "#1f78c9", mid: "#5bb8f5", belly: "#e8f6ff", fin: "#3f9be0", eye: "#ffd23f", tall: 0.48, stripes: "spots" } },
  { id: "parrot", name: "Parrotfish", r: 19, hp: 40, speed: 80, dmg: 10, pts: 45, coins: 9, aggro: false, look: { top: "#0f8f6a", mid: "#2fd29a", belly: "#d9fff0", fin: "#ff7ab8", eye: "#ffffff", tall: 0.5, stripes: "bars" } },
  { id: "jelly", name: "Box jelly", r: 16, hp: 30, speed: 45, dmg: 14, pts: 50, coins: 8, aggro: false, jelly: true, look: { top: "#b06ad9", mid: "#e2a6ff", belly: "#f6e4ff", fin: "#c78ae8", eye: "#ffffff", tall: 0.8 } },
  { id: "barracuda", name: "Barracuda", r: 22, hp: 55, speed: 165, dmg: 16, pts: 80, coins: 15, aggro: true, angry: true, look: { top: "#56677a", mid: "#a9b8c8", belly: "#eef3f7", fin: "#7d8ea0", eye: "#ff4d6a", tall: 0.24, stripes: "bars" } },
  { id: "puffer", name: "Spike puffer", r: 24, hp: 75, speed: 65, dmg: 18, pts: 95, coins: 18, aggro: true, shoots: true, look: { top: "#d98b0b", mid: "#ffc04a", belly: "#fff3c4", fin: "#f0a52a", eye: "#2b1a00", tall: 0.8, spikes: true, stripes: "spots" } },
  { id: "angler", name: "Anglerfish", r: 22, hp: 80, speed: 115, dmg: 18, pts: 130, coins: 24, aggro: true, angry: true, lure: true, look: { top: "#2b2f3a", mid: "#4a5060", belly: "#7a7f8c", fin: "#353a46", eye: "#c8ff6a", tall: 0.62, spikes: true } },
  { id: "eel", name: "Volt moray", r: 23, hp: 90, speed: 140, dmg: 20, pts: 120, coins: 22, aggro: true, angry: true, look: { top: "#a88a00", mid: "#e8c81a", belly: "#fff6b0", fin: "#c9a800", eye: "#1a1a1a", tall: 0.2 } },
  { id: "shark", name: "Abyss shark", r: 34, hp: 170, speed: 150, dmg: 26, pts: 220, coins: 40, aggro: true, angry: true, look: { top: "#3b4a5c", mid: "#6e8296", belly: "#dfe6ec", fin: "#4d5f72", eye: "#ff3b3b", tall: 0.32, spiny: false } },
];
const UPGRADES = [
  { id: "dmg", name: "Tungsten tip", max: 5, base: 30, about: "+18 harpoon damage a level; level 3 pierces" },
  { id: "multi", name: "Split harpoon", max: 3, base: 75, about: "One more bolt per shot" },
  { id: "speed", name: "Turbo fins", max: 4, base: 35, about: "Swim 18% faster, dash sooner" },
  { id: "tank", name: "Deep O₂ tank", max: 5, base: 40, about: "+30 oxygen and a full refill" },
  { id: "shock", name: "Tesla coil", max: 3, base: 65, about: "Hits arc to nearby fish" },
  { id: "magnet", name: "Pearl magnet", max: 3, base: 45, about: "Pulls coins and bubbles from further away" },
] as const;
type UpId = (typeof UPGRADES)[number]["id"];
const WEAPONS = [
  { id: "harpoon", name: "Harpoon", cost: 0, about: "Fast, straight bolts" },
  { id: "net", name: "Net gun", cost: 40, about: "A wide net that slows every fish it lands on" },
  { id: "torpedo", name: "Mini torpedo", cost: 80, about: "Slow to reload; the blast hits everything nearby" },
] as const;
type WeaponId = (typeof WEAPONS)[number]["id"];
const GEAR_KEY = "siakap.hunter.gear";
const MEDALS: Medal[] = [
  { id: "first", name: "First catch", about: "Harpoon your first fish", coins: 5 },
  { id: "king", name: "Regicide", about: "Defeat King Siakap", coins: 15 },
  { id: "gergasi", name: "Giant slayer", about: "Defeat Siakap Gergasi", coins: 20 },
  { id: "kraken", name: "Release the diver", about: "Defeat the Kraken", coins: 30 },
  { id: "dive5", name: "Into the abyss", about: "Reach dive 5", coins: 20 },
  { id: "combo", name: "Feeding frenzy", about: "Reach a ×8 combo", coins: 15 },
  { id: "score", name: "Legend of the reef", about: "Score 10,000 in one dive", coins: 25 },
  { id: "chest", name: "Sunken treasure", about: "Shoot open a sunken chest", coins: 10 },
  { id: "blast", name: "Depth charge", about: "Take out 3 fish with one torpedo", coins: 15 },
  { id: "gear", name: "Fully armed", about: "Own every weapon", coins: 15 },
  { id: "clutch", name: "Last gasp", about: "Beat a boss with under 20 O₂ left", coins: 20 },
];
const BEST_KEY = "siakap.hunter.best";
const ZONES = ["Shallows", "Coral trench", "The abyss"];

interface Enemy { t: Kind; x: number; y: number; vx: number; hp: number; max: number; dir: 1 | -1; phase: number; shootCd: number; flash: number; slow: number }
interface Boss { name: string; kind: "siakap" | "giant" | "kraken"; x: number; y: number; r: number; hp: number; max: number; phase: number; cd: number; flash: number; dir: 1 | -1; enraged: boolean; volley: number }
interface Bolt { x: number; y: number; vx: number; vy: number; ang: number; dmg: number; life: number; pierce: number; kind: WeaponId }
interface Shot { x: number; y: number; vx: number; vy: number; dmg: number; life: number }
interface Pickup { x: number; y: number; type: "coin" | "o2"; val: number }
interface Particle { x: number; y: number; vx: number; vy: number; r: number; life: number; color: string }
interface Float { x: number; y: number; text: string; color: string; life: number }

function loadGear(): Record<WeaponId, boolean> {
  try {
    const v = JSON.parse(localStorage.getItem(GEAR_KEY) || "{}");
    return { harpoon: true, net: v.net === true, torpedo: v.torpedo === true };
  } catch {
    return { harpoon: true, net: false, torpedo: false };
  }
}

function loadBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function buildHunter(): HTMLElement {
  const canvas = h("canvas", { class: "fish-canvas", role: "img", "aria-label": "Siakap Hunter game", tabindex: 0 }) as HTMLCanvasElement;
  const g = canvas.getContext("2d")!;
  const waveEl = h("span", { class: "badge" });
  const o2Fill = h("div", { class: "hunt-o2-fill" });
  const o2Val = h("span", { class: "mono" });
  const scoreEl = h("span", { class: "mono" });
  const coinsEl = h("span", { class: "mono" });
  const comboEl = h("span", { class: "hunt-combo mono" });
  const weaponEl = h("span", { class: "mono" });
  const rnd = Math.random;

  let W = 800, H = 500;
  let best = loadBest();
  let started = false, paused = false, over = false;
  let score = 0, coins = 0, combo = 1, comboTimer = 0, wave = 1, waveKills = 0, waveTarget = 10;
  let levels: Record<UpId, number> = { dmg: 0, multi: 0, speed: 0, tank: 0, shock: 0, magnet: 0 };
  let p = { x: 400, y: 250, vx: 0, vy: 0, r: 16, hp: 100, maxHp: 100, angle: 0, dashCd: 0, dashTimer: 0, invuln: 0, fireCd: 0, kick: 0 };
  const mouse = { x: 400, y: 250, down: false };
  const keys: Record<string, boolean> = {};
  let bolts: Bolt[] = [], shots: Shot[] = [], enemies: Enemy[] = [], pickups: Pickup[] = [], parts: Particle[] = [], texts: Float[] = [];
  let boss: Boss | null = null;
  let zaps: { x1: number; y1: number; x2: number; y2: number; life: number }[] = [];
  let time = 0;
  const juice = new Juice();
  const gear = loadGear();
  let weapon: WeaponId = "harpoon";
  let chest: { x: number; y: number; hp: number; t: number } | null = null, chestCd = 25;
  let ink = 0;
  let snow: { x: number; y: number; s: number }[] = [];
  const medal = (id: string) => award("hunter", MEDALS, id);
  let bubbles: { x: number; y: number; r: number; s: number }[] = [];
  let banner: { text: string; life: number; col: string } | null = null;

  const held = (...codes: string[]) => codes.some((c) => keys[c]);
  const burst = (x: number, y: number, color: string, n = 10, spd = 110) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, s = (0.3 + rnd() * 0.7) * spd;
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 2 + rnd() * 3, life: 0.45 + rnd() * 0.3, color });
    }
  };
  const float = (x: number, y: number, text: string, color = "#ffe066") => texts.push({ x, y, text, color, life: 1 });
  const jolt = (n: number) => juice.kick(n);

  function hud() {
    const pct = Math.max(0, Math.round((p.hp / p.maxHp) * 100));
    o2Fill.style.width = pct + "%";
    o2Fill.classList.toggle("low", pct < 30);
    o2Val.textContent = String(Math.ceil(p.hp));
    scoreEl.textContent = `Score ${score} · Best ${best}`;
    coinsEl.textContent = `${coins} coins`;
    waveEl.textContent = `Dive ${wave} · ${ZONES[Math.min(2, wave - 1)]}`;
    comboEl.textContent = combo > 1 ? `Combo ×${combo}` : "";
    weaponEl.textContent = WEAPONS.find((w) => w.id === weapon)!.name;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = Math.max(320, Math.round(r.width));
    H = Math.max(260, Math.round(r.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!bubbles.length) bubbles = Array.from({ length: 35 }, () => ({ x: rnd() * W, y: rnd() * H, r: 1.5 + rnd() * 3.5, s: 18 + rnd() * 35 }));
    if (!snow.length) snow = Array.from({ length: 60 }, () => ({ x: rnd() * W, y: rnd() * H, s: 6 + rnd() * 14 }));
  }

  function reset() {
    over = false;
    paused = false;
    score = coins = waveKills = comboTimer = 0;
    combo = wave = 1;
    waveTarget = 10;
    levels = { dmg: 0, multi: 0, speed: 0, tank: 0, shock: 0, magnet: 0 };
    p = { x: W * 0.5, y: H * 0.5, vx: 0, vy: 0, r: 16, hp: 100, maxHp: 100, angle: 0, dashCd: 0, dashTimer: 0, invuln: 0, fireCd: 0, kick: 0 };
    bolts = [];
    shots = [];
    enemies = [];
    pickups = [];
    parts = [];
    texts = [];
    boss = null;
    chest = null;
    chestCd = 25;
    ink = 0;
    for (let i = 0; i < 6; i++) spawn();
    hud();
  }

  function spawn() {
    const t = KINDS[Math.floor(rnd() * Math.min(KINDS.length, 2 + Math.floor(wave * 0.9)))];
    const side = Math.floor(rnd() * 4);
    const x = side === 0 ? -30 : side === 1 ? W + 30 : rnd() * W;
    const y = side === 2 ? -30 : side === 3 ? H + 30 : rnd() * H;
    const hp = Math.round(t.hp * (1 + (wave - 1) * 0.22));
    enemies.push({ t, x, y, vx: 0, hp, max: hp, dir: 1, phase: rnd() * Math.PI * 2, shootCd: 1.5 + rnd() * 2, flash: 0, slow: 0 });
  }

  function spawnBoss() {
    play("open");
    jolt(8);
    const kind = (["siakap", "giant", "kraken"] as const)[(wave - 1) % 3];
    const hp = Math.round((380 + wave * 240) * (kind === "kraken" ? 1.3 : 1));
    boss = { name: kind === "siakap" ? "King Siakap" : kind === "giant" ? "Siakap Gergasi" : "The Kraken", kind, x: W * 0.85, y: H * 0.5, r: kind === "kraken" ? 54 : 48, hp, max: hp, phase: 0, cd: 2.2, flash: 0, dir: -1, enraged: false, volley: 0 };
    tone(110, 55, 0.8, "sawtooth", 0.1);
    banner = { text: "BOSS APPROACHING", life: 0, col: "#ff7b8a" };
  }

  function fire() {
    if (p.fireCd > 0) return;
    const w = weapon;
    const count = w === "harpoon" ? 1 + levels.multi : 1 + Math.floor(levels.multi / 2);
    const dmg = w === "harpoon" ? 26 + levels.dmg * 18 : w === "net" ? 12 + levels.dmg * 6 : 70 + levels.dmg * 28;
    const spd = w === "harpoon" ? 680 : w === "net" ? 430 : 300;
    for (let i = 0; i < count; i++) {
      const ang = p.angle + (i - (count - 1) / 2) * (w === "harpoon" ? 0.14 : 0.3);
      bolts.push({ x: p.x + Math.cos(ang) * 22, y: p.y + Math.sin(ang) * 22, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, ang, dmg, life: w === "net" ? 0.75 : w === "torpedo" ? 1.8 : 0.9, pierce: w === "harpoon" && levels.dmg >= 3 ? 2 : 1, kind: w });
    }
    p.fireCd = w === "harpoon" ? 0.22 : w === "net" ? 0.55 : 0.95;
    p.kick = 1;
    if (w === "harpoon") tone(680, 420, 0.06, "square", 0.05);
    else if (w === "net") tone(300, 520, 0.12, "triangle", 0.08);
    else tone(160, 90, 0.3, "sawtooth", 0.08);
    jolt(w === "torpedo" ? 5 : 2.5);
  }

  function setWeapon(id: WeaponId) {
    if (!gear[id] || weapon === id) return;
    weapon = id;
    tone(520, 780, 0.07, "triangle", 0.08);
    float(p.x, p.y - 30, WEAPONS.find((w) => w.id === id)!.name, "#bfe8f6");
    hud();
  }

  /** Net and torpedo hit an area instead of one fish. */
  function area(b: Bolt) {
    const R = b.kind === "net" ? 75 : 95 + levels.dmg * 6;
    let downed = 0;
    for (const e of enemies)
      if (Math.hypot(e.x - b.x, e.y - b.y) < R + e.t.r) {
        e.hp -= b.dmg;
        e.flash = 0.1;
        if (b.kind === "net") e.slow = 2.2;
        if (e.hp <= 0) downed++;
      }
    if (boss && Math.hypot(boss.x - b.x, boss.y - b.y) < R + boss.r) hitBoss(b.dmg, b.x, b.y);
    if (chest && Math.hypot(chest.x - b.x, chest.y - b.y) < R + 16) openChest();
    if (b.kind === "torpedo") {
      burst(b.x, b.y, "#ffb347", 30, 240);
      burst(b.x, b.y, "#ffffff", 10, 120);
      tone(120, 40, 0.45, "sawtooth", 0.14);
      jolt(12);
      juice.freeze(0.05);
      juice.blink(0.15, "#ffb347");
      if (downed >= 3) medal("blast");
    } else {
      burst(b.x, b.y, "#d9f2ff", 18, 110);
      tone(500, 250, 0.12, "triangle", 0.06);
    }
  }

  function hitBoss(dmg: number, x: number, y: number) {
    const b = boss!;
    b.hp -= dmg;
    b.flash = 0.1;
    burst(x, y, "#ffe066", 6, 90);
    float(x, y - 12, String(dmg));
    tone(240, 160, 0.05, "square", 0.05);
    if (!b.enraged && b.hp < b.max / 2 && b.hp > 0) {
      b.enraged = true;
      banner = { text: `${b.name.toUpperCase()} ENRAGED`, life: 0, col: "#ff6b7a" };
      juice.blink(0.25, "#e5484d");
      jolt(10);
      tone(90, 60, 0.6, "sawtooth", 0.12);
    }
    if (b.hp <= 0) bossDown();
  }

  function bossDown() {
    const b = boss!;
    play("chime");
    jolt(16);
    juice.freeze(0.18);
    juice.blink(0.4, "#ffe066");
    [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.18, "triangle", 0.1, i * 0.07));
    burst(b.x, b.y, "#ffd24a", 50, 260);
    burst(b.x, b.y, "#ffffff", 20, 160);
    const pts = 500 * wave;
    score += pts;
    coins += 65 + wave * 25;
    banner = { text: `${b.name.toUpperCase()} DOWN`, life: 0, col: "#ffe066" };
    float(b.x, b.y, `+${pts}`, "#ffe066");
    for (let k = 0; k < 6; k++) pickups.push({ x: b.x + (rnd() - 0.5) * 60, y: b.y + (rnd() - 0.5) * 60, type: k % 2 ? "o2" : "coin", val: 15 });
    medal(b.kind === "siakap" ? "king" : b.kind === "giant" ? "gergasi" : "kraken");
    if (p.hp < 20) medal("clutch");
    boss = null;
    ink = 0;
    wave++;
    if (wave >= 5) medal("dive5");
    waveKills = 0;
    waveTarget = 10 + wave * 3;
  }

  function openChest() {
    const c = chest!;
    chest = null;
    tone(660, 1320, 0.3, "triangle", 0.1);
    burst(c.x, c.y, "#ffd24a", 26, 160);
    float(c.x, c.y - 24, "Treasure!", "#ffe066");
    for (let k = 0; k < 7; k++) pickups.push({ x: c.x + (rnd() - 0.5) * 50, y: c.y - 10 - rnd() * 40, type: k < 5 ? "coin" : "o2", val: k < 5 ? 10 + wave * 2 : 20 });
    medal("chest");
  }

  function dash() {
    if (p.dashCd > 0 || paused || over || !started) return;
    play("toggle");
    p.dashTimer = 0.18;
    p.invuln = 0.26;
    p.dashCd = Math.max(0.55, 1.15 - levels.speed * 0.14);
    const dx = +held("KeyD", "ArrowRight") - +held("KeyA", "ArrowLeft"), dy = +held("KeyS", "ArrowDown") - +held("KeyW", "ArrowUp");
    const ang = dx || dy ? Math.atan2(dy, dx) : p.angle;
    p.vx = Math.cos(ang) * 640;
    p.vy = Math.sin(ang) * 640;
    burst(p.x, p.y, "#7ee8fa", 10, 120);
  }

  function hurt(dmg: number) {
    if (p.invuln > 0 || over) return;
    p.hp = Math.max(0, p.hp - dmg);
    p.invuln = 0.65;
    jolt(10);
    juice.blink(0.2, "#e5484d");
    combo = 1;
    tone(220, 90, 0.25, "sawtooth", 0.1);
    burst(p.x, p.y, "#ff7b8a", 14, 140);
    float(p.x, p.y - 24, `-${dmg} O₂`, "#ff7b8a");
    if (p.hp <= 0) end();
  }

  function end() {
    over = true;
    mouse.down = false;
    const newBest = score > best;
    if (newBest) {
      best = score;
      try {
        localStorage.setItem(BEST_KEY, String(best));
      } catch {
        /* storage unavailable */
      }
    }
    // A share of the dive goes to Kapi's coins (the dive's own coins stay in the dive).
    const kapiCoins = Math.floor(score / 100);
    if (score >= 10000) medal("score");
    addCoins(kapiCoins);
    hud();
    const sc = score, wv = wave;
    void modal<void>(
      newBest ? "New best dive" : "Out of oxygen",
      (close) => {
        const again = h("button", { class: "primary", onclick: () => close() }, "Dive again");
        return {
          body: h(
            "div",
            { class: "hunt-over" },
            h("div", {}, h("div", { class: "muted small" }, "Score"), h("strong", { class: "mono" }, String(sc))),
            h("div", {}, h("div", { class: "muted small" }, "Best"), h("strong", { class: "mono" }, String(best))),
            h("div", {}, h("div", { class: "muted small" }, "Dive"), h("strong", { class: "mono" }, String(wv))),
            kapiCoins ? h("p", { class: "muted small" }, `${kapiCoins} coins for Kapi's shop.`) : "",
          ),
          actions: [again],
          focus: again,
        };
      },
      { dismissValue: undefined },
    ).then(() => {
      reset();
      canvas.focus();
    });
  }

  function kill(i: number) {
    const e = enemies[i];
    tone(880, 1320, 0.08, "triangle", 0.08);
    juice.freeze(0.025);
    jolt(3);
    burst(e.x, e.y, e.t.look.mid, 14, 140);
    medal("first");
    const pts = Math.round(e.t.pts * combo);
    score += pts;
    float(e.x, e.y - 20, `+${pts}`, "#ffffff");
    combo = Math.min(8, combo + 1);
    if (combo >= 8) medal("combo");
    comboTimer = 4.5;
    waveKills++;
    pickups.push({ x: e.x, y: e.y, type: "coin", val: e.t.coins });
    if (rnd() < 0.35) pickups.push({ x: e.x + 10, y: e.y - 8, type: "o2", val: 14 });
    enemies.splice(i, 1);
    if (!boss && waveKills >= waveTarget) spawnBoss();
  }

  function update(dt: number) {
    if (!started || paused || over) return;
    time += dt;
    p.fireCd -= dt;
    p.dashCd -= dt;
    p.invuln -= dt;
    p.kick = Math.max(0, p.kick - dt * 8);
    p.hp = Math.max(0, p.hp - (0.9 + wave * 0.25) * dt);
    if (p.hp <= 0) return end();
    if (combo > 1 && (comboTimer -= dt) <= 0) combo = 1;
    if (banner && (banner.life += dt) > 2.2) banner = null;

    const speed = 235 * (1 + levels.speed * 0.18);
    if (p.dashTimer > 0) p.dashTimer -= dt;
    else {
      const ix = +held("KeyD", "ArrowRight") - +held("KeyA", "ArrowLeft"), iy = +held("KeyS", "ArrowDown") - +held("KeyW", "ArrowUp");
      const len = Math.hypot(ix, iy) || 1;
      p.vx += ((ix / len) * speed - p.vx) * Math.min(1, dt * 12);
      p.vy += ((iy / len) * speed - p.vy) * Math.min(1, dt * 12);
    }
    p.x = Math.max(24, Math.min(W - 24, p.x + p.vx * dt));
    p.y = Math.max(24, Math.min(H - 24, p.y + p.vy * dt));
    p.angle = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    if (mouse.down) fire();

    if (!boss && enemies.length < Math.min(14, 5 + wave * 2) && rnd() < dt * 1.8) spawn();
    if (!chest && (chestCd -= dt) <= 0) ((chest = { x: 60 + rnd() * (W - 120), y: H - 34, hp: 1, t: 0 }), (chestCd = 35 + rnd() * 20));
    if (chest && (chest.t += dt) > 18) chest = null; // it sinks into the sand
    if (ink > 0) ink -= dt;
    for (const f of snow) if ((f.y += f.s * dt) > H + 5) ((f.y = -5), (f.x = rnd() * W));

    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let gone = b.life <= 0 || b.x < -40 || b.x > W + 40 || b.y < -40 || b.y > H + 40;
      if (b.kind === "torpedo") ((b.vx *= 1 + dt * 1.5), (b.vy *= 1 + dt * 1.5), rnd() < 0.6 && parts.push({ x: b.x, y: b.y, vx: -b.vx * 0.1, vy: -b.vy * 0.1 - 20, r: 2 + rnd() * 2, life: 0.4, color: "rgba(220,240,255,.6)" }));
      if (b.kind !== "harpoon") {
        const touched = (boss && Math.hypot(b.x - boss.x, b.y - boss.y) < boss.r + 8) || (chest && Math.hypot(b.x - chest.x, b.y - chest.y) < 22) || enemies.some((e) => Math.hypot(b.x - e.x, b.y - e.y) < e.t.r + 8);
        if (touched || (b.life <= 0 && b.kind === "net")) ((gone = true), area(b));
        if (gone) {
          bolts.splice(i, 1);
          continue;
        }
      }
      if (!gone && chest && Math.hypot(b.x - chest.x, b.y - chest.y) < 22) ((gone = true), openChest());
      if (!gone && boss && Math.hypot(b.x - boss.x, b.y - boss.y) < boss.r + 8) {
        gone = true;
        hitBoss(b.dmg, b.x, b.y);
      }
      if (!gone)
        for (const e of enemies) {
          if (Math.hypot(b.x - e.x, b.y - e.y) >= e.t.r + 7) continue;
          e.hp -= b.dmg;
          e.flash = 0.1;
          burst(b.x, b.y, e.t.look.belly, 6, 90);
          float(e.x, e.y - 16, String(b.dmg));
          tone(320, 200, 0.04, "square", 0.04);
          if (levels.shock)
            for (const o of enemies)
              if (o !== e && Math.hypot(o.x - e.x, o.y - e.y) < 110 + levels.shock * 25) {
                o.hp -= Math.round(b.dmg * 0.45);
                o.flash = 0.1;
                zaps.push({ x1: e.x, y1: e.y, x2: o.x, y2: o.y, life: 0.15 });
              }
          if (--b.pierce <= 0) gone = true;
          break;
        }
      if (gone) bolts.splice(i, 1);
    }
    for (let j = enemies.length - 1; j >= 0; j--) if (enemies[j].hp <= 0) kill(j);

    for (const e of enemies) {
      e.phase += dt * 5;
      e.flash -= dt;
      e.slow -= dt;
      const dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy) || 1;
      let vy: number;
      if (e.t.aggro && dist < 340) ((e.vx = (dx / dist) * e.t.speed), (vy = (dy / dist) * e.t.speed));
      else if (e.t.jelly) ((e.vx = Math.cos(e.phase * 0.2) * e.t.speed * 0.5), (vy = (Math.sin(e.phase * 0.6) > 0 ? -1.6 : 0.6) * e.t.speed));
      else ((e.vx = Math.cos(e.phase * 0.35) * e.t.speed * 0.7), (vy = Math.sin(e.phase * 0.5) * e.t.speed * 0.45));
      const sl = e.slow > 0 ? 0.3 : 1;
      e.x += e.vx * dt * sl;
      e.y += vy * dt * sl;
      if (Math.abs(e.vx) > 5) e.dir = e.vx >= 0 ? 1 : -1;
      if (e.x < -60) e.x = W + 50;
      if (e.x > W + 60) e.x = -50;
      e.y = Math.max(20, Math.min(H - 20, e.y));
      if (e.t.shoots && dist < 300 && (e.shootCd -= dt) <= 0) {
        e.shootCd = 2.4;
        for (let a = 0; a < 6; a++) {
          const ang = (Math.PI / 3) * a + e.phase;
          shots.push({ x: e.x, y: e.y, vx: Math.cos(ang) * 190, vy: Math.sin(ang) * 190, dmg: 12, life: 2.2 });
        }
      }
      if (dist < e.t.r + p.r - 4) hurt(e.t.dmg);
    }

    if (boss) {
      const b = boss;
      b.phase += dt * 2.2;
      b.flash -= dt;
      const dx = p.x - b.x, dy = p.y - b.y, dist = Math.hypot(dx, dy) || 1;
      const rage = b.enraged ? 1.4 : 1;
      b.x += (dx / dist) * 75 * rage * dt;
      b.y += (dy / dist) * 75 * rage * dt + Math.sin(b.phase) * 30 * dt;
      b.dir = dx >= 0 ? 1 : -1;
      if ((b.cd -= dt) <= 0) {
        b.cd = 1.65 / rage;
        b.volley++;
        const base = Math.atan2(dy, dx);
        if (b.kind === "kraken") {
          // Rings of ink shots; every third volley squirts a cloud of ink.
          const n = b.enraged ? 14 : 10;
          for (let k = 0; k < n; k++) {
            const a = (Math.PI * 2 * k) / n + b.phase;
            shots.push({ x: b.x, y: b.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, dmg: 14, life: 3 });
          }
          if (b.volley % 3 === 0) {
            ink = 3.5;
            tone(80, 50, 0.5, "sawtooth", 0.08);
          }
        } else {
          const spread = b.enraged ? 3 : 2;
          for (let k = -spread; k <= spread; k++) shots.push({ x: b.x, y: b.y, vx: Math.cos(base + k * 0.22) * 240, vy: Math.sin(base + k * 0.22) * 240, dmg: 16, life: 2.8 });
          if (b.enraged && b.volley % 2 === 0) for (let k = 0; k < 8; k++) shots.push({ x: b.x, y: b.y, vx: Math.cos((Math.PI / 4) * k) * 170, vy: Math.sin((Math.PI / 4) * k) * 170, dmg: 12, life: 3 });
        }
        tone(200, 120, 0.12, "square", 0.05);
      }
      if (dist < b.r + p.r - 6) hurt(24);
    }

    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (Math.hypot(s.x - p.x, s.y - p.y) < p.r + 5) (hurt(s.dmg), shots.splice(i, 1));
      else if (s.life <= 0) shots.splice(i, 1);
    }

    const reach = 75 + levels.magnet * 65;
    for (let i = pickups.length - 1; i >= 0; i--) {
      const k = pickups[i];
      const dx = p.x - k.x, dy = p.y - k.y, dist = Math.hypot(dx, dy);
      if (dist < reach) ((k.x += (dx / Math.max(1, dist)) * 320 * dt), (k.y += (dy / Math.max(1, dist)) * 320 * dt));
      if (dist < p.r + 12) {
        if (k.type === "coin") ((coins += k.val), float(p.x, p.y - 20, `+${k.val} coins`, "#ffe066"), tone(1320, 1760, 0.06, "sine", 0.07));
        else ((p.hp = Math.min(p.maxHp, p.hp + k.val)), float(p.x, p.y - 20, `+${k.val} O₂`, "#7ee8fa"), tone(400, 900, 0.12, "sine", 0.07));
        pickups.splice(i, 1);
      }
    }
    parts = parts.filter((q) => ((q.life -= dt), (q.x += q.vx * dt), (q.y += q.vy * dt), q.life > 0));
    texts = texts.filter((t) => ((t.life -= dt), (t.y -= 36 * dt), t.life > 0));
    zaps = zaps.filter((z) => (z.life -= dt) > 0);
    for (const b of bubbles) if ((b.y -= b.s * dt) < -10) ((b.y = H + 10), (b.x = rnd() * W));
    hud();
  }
  // ---- drawing
  function scene() {
    const deep = Math.min(1, (wave - 1) * 0.3);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, shade("#1f8fb8", -deep * 0.7));
    bg.addColorStop(0.55, shade("#0d4a6e", -deep * 0.6));
    bg.addColorStop(1, shade("#06223a", -deep * 0.5));
    g.fillStyle = bg;
    g.fillRect(-20, -20, W + 40, H + 40);
    // Light from the surface.
    g.save();
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 5; i++) {
      const rx = W * (0.1 + i * 0.21) + Math.sin(time * 0.4 + i) * 24;
      const rg = g.createLinearGradient(0, 0, 0, H);
      rg.addColorStop(0, `rgba(160,230,255,${0.12 * (1 - deep * 0.7)})`);
      rg.addColorStop(1, "rgba(160,230,255,0)");
      g.fillStyle = rg;
      g.beginPath();
      g.moveTo(rx - 20, 0);
      g.lineTo(rx + 30, 0);
      g.lineTo(rx + 110, H);
      g.lineTo(rx - 50, H);
      g.fill();
    }
    g.restore();
    // Far rocks, then the seabed with coral and weed.
    g.fillStyle = shade("#0b3550", -deep * 0.6);
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 20) g.lineTo(x, H - 70 - 30 * Math.sin(x * 0.008 + 1) - 20 * Math.sin(x * 0.021));
    g.lineTo(W, H);
    g.fill();
    const sand = g.createLinearGradient(0, H - 40, 0, H);
    sand.addColorStop(0, shade("#c9a86b", -deep * 0.6));
    sand.addColorStop(1, shade("#6b5434", -deep * 0.6));
    g.fillStyle = sand;
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 10) g.lineTo(x, H - 24 - 8 * Math.sin(x * 0.012));
    g.lineTo(W, H);
    g.fill();
    g.lineCap = "round";
    for (let i = 0; i < 10; i++) {
      const bx = (((i * 97 + 13) % 100) / 100) * W, ht = 40 + ((i * 37) % 50);
      for (const [lw, c] of [[8, "#173d22"], [5, i % 2 ? "#3f9a4f" : "#5cbf5f"]] as const) {
        g.strokeStyle = shade(c, -deep * 0.5);
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(bx, H - 22);
        g.quadraticCurveTo(bx + Math.sin(time + i) * 12, H - 22 - ht / 2, bx + Math.sin(time * 1.2 + i) * 18, H - 22 - ht);
        g.stroke();
      }
    }
    g.fillStyle = "rgba(200,235,255,.25)";
    for (const b of bubbles) {
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = `rgba(230,240,255,${0.15 + deep * 0.25})`;
    for (const f of snow) g.fillRect(f.x + Math.sin(time + f.y * 0.05) * 4, f.y, 1.5, 1.5);
  }

  /** The deep gets dark: only the diver's headlamp (and anglers' lures) light it. */
  function darkness() {
    const deep = Math.min(1, Math.max(0, (wave - 2) * 0.35)) + (ink > 0 ? Math.min(1, ink) * 0.5 : 0);
    if (deep <= 0) return;
    const lamp = g.createRadialGradient(p.x, p.y, 50, p.x, p.y, ink > 0 ? 200 : 320);
    lamp.addColorStop(0, "rgba(2,6,16,0)");
    lamp.addColorStop(1, `rgba(2,6,16,${Math.min(0.85, deep * 0.7)})`);
    g.fillStyle = lamp;
    g.fillRect(-20, -20, W + 40, H + 40);
    g.save();
    g.globalCompositeOperation = "lighter";
    for (const e of enemies)
      if (e.t.lure) {
        const lx = e.x + e.dir * e.t.r * 1.2, ly = e.y - e.t.r * 1.1;
        const gl = g.createRadialGradient(lx, ly, 1, lx, ly, 40);
        gl.addColorStop(0, "rgba(200,255,120,.55)");
        gl.addColorStop(1, "rgba(200,255,120,0)");
        g.fillStyle = gl;
        g.fillRect(lx - 40, ly - 40, 80, 80);
      }
    g.restore();
  }

  function jelly(e: Enemy) {
    const pulse = 1 + Math.sin(e.phase * 1.2) * 0.12;
    g.save();
    g.translate(e.x, e.y);
    g.globalAlpha = 0.85;
    g.strokeStyle = e.flash > 0 ? "#ffffff" : e.t.look.fin;
    g.lineWidth = 2;
    for (let k = -2; k <= 2; k++) {
      g.beginPath();
      g.moveTo(k * 5, 2);
      g.quadraticCurveTo(k * 5 + Math.sin(e.phase + k) * 6, 14, k * 5 + Math.sin(e.phase * 1.3 + k) * 4, 26);
      g.stroke();
    }
    const body = g.createRadialGradient(-4, -6, 2, 0, 0, e.t.r * pulse);
    body.addColorStop(0, e.flash > 0 ? "#ffffff" : e.t.look.belly);
    body.addColorStop(1, e.t.look.top);
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(0, 0, e.t.r * pulse, e.t.r * 0.8 / pulse, 0, Math.PI, 0);
    g.closePath();
    g.fill();
    g.restore();
    g.globalAlpha = 1;
  }

  function kraken(b: Boss) {
    g.save();
    g.translate(b.x, b.y);
    const col = b.flash > 0 ? "#ffffff" : b.enraged ? "#c2366a" : "#7a2f8f";
    g.lineCap = "round";
    for (let k = 0; k < 8; k++) {
      const a = (Math.PI / 7) * k + Math.PI * 0.07;
      g.strokeStyle = col;
      g.lineWidth = 11 - k % 2 * 3;
      g.beginPath();
      g.moveTo(Math.cos(a) * 20, 20);
      g.bezierCurveTo(Math.cos(a) * 50, 60 + Math.sin(b.phase * 2 + k) * 14, Math.cos(a) * 70 + Math.sin(b.phase * 1.6 + k) * 18, 90, Math.cos(a) * 80 + Math.sin(b.phase * 2.2 + k) * 24, 110);
      g.stroke();
    }
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(0, -10, 48, 56, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.15)";
    for (const [sx, sy, r] of [[-18, -34, 7], [14, -42, 5], [22, -14, 6]]) (g.beginPath(), g.arc(sx, sy, r, 0, Math.PI * 2), g.fill());
    for (const sx of [-17, 17]) {
      g.fillStyle = "#ffe066";
      g.beginPath();
      g.arc(sx, 6, 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#111111";
      g.fillRect(sx - 1.5 + Math.sign(p.x - b.x) * 3, 0, 3, 12);
    }
    g.restore();
  }

  function diver() {
    g.save();
    g.translate(p.x, p.y);
    if (p.invuln > 0 && Math.floor(time * 20) % 2 === 0) g.globalAlpha = 0.45;
    const facing = Math.cos(p.angle) >= 0 ? 1 : -1;
    g.rotate(p.angle);
    if (facing < 0) g.scale(1, -1);
    g.lineJoin = "round";
    g.strokeStyle = "#0b2236";
    g.lineWidth = 2;
    const kick = Math.sin(time * 14) * 0.4;
    // Flippers.
    for (const s of [-1, 1]) {
      g.save();
      g.translate(-18, s * 5);
      g.rotate(s * kick);
      g.fillStyle = "#ffcc33";
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-16, s * 6 - 5);
      g.lineTo(-16, s * 6 + 5);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
    // Tank and suit.
    g.fillStyle = "#ffd24a";
    g.beginPath();
    g.roundRect(-14, -14, 20, 7, 3);
    g.fill();
    g.stroke();
    g.fillStyle = "#1a8fd6";
    g.beginPath();
    g.roundRect(-20, -9, 32, 18, 9);
    g.fill();
    g.stroke();
    // Head and mask.
    g.fillStyle = "#e9b98f";
    g.beginPath();
    g.arc(14, 0, 8, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = "#8ff0ff";
    g.beginPath();
    g.roundRect(15, -5, 7, 7, 3);
    g.fill();
    g.stroke();
    // Harpoon gun, kicking back on a shot.
    g.fillStyle = "#e6edf3";
    g.beginPath();
    g.roundRect(6 - p.kick * 4, 6, 24, 5, 2);
    g.fill();
    g.stroke();
    g.restore();
    g.globalAlpha = 1;
  }

  function draw() {
    juice.begin(g);
    scene();
    if (chest) drawFish(g, chest.x, chest.y + Math.min(0, (chest.t - 17) * -20) * -1, 40, 1, { kind: "chest", wag: 0, flash: Math.sin(time * 6) > 0.85 });
    for (const k of pickups) {
      g.save();
      g.translate(k.x, k.y + Math.sin(time * 5 + k.x) * 3);
      g.lineWidth = 2;
      if (k.type === "coin") {
        g.fillStyle = "#ffd24a";
        g.strokeStyle = "#8a5a00";
        g.beginPath();
        g.arc(0, 0, 7, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = "#fff6c4";
        g.fillRect(-2, -4, 2, 5);
      } else {
        g.strokeStyle = "#bff4ff";
        g.fillStyle = "rgba(120,220,255,.35)";
        g.beginPath();
        g.arc(0, 0, 8, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = "#ffffff";
        g.beginPath();
        g.arc(-3, -3, 2, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    for (const e of enemies) {
      if (e.t.jelly) jelly(e);
      else drawFish(g, e.x, e.y, e.t.r * (e.t.look.tall < 0.3 ? 3.4 : 2.5), e.dir, { kind: e.t.id, look: e.t.look, wag: Math.sin(e.phase), flash: e.flash > 0, angry: e.t.angry });
      if (e.t.lure) {
        g.strokeStyle = "#4a5060";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(e.x + e.dir * e.t.r * 0.6, e.y - e.t.r * 0.5);
        g.quadraticCurveTo(e.x + e.dir * e.t.r * 0.9, e.y - e.t.r * 1.5, e.x + e.dir * e.t.r * 1.2, e.y - e.t.r * 1.1);
        g.stroke();
        g.fillStyle = "#e8ff9a";
        g.beginPath();
        g.arc(e.x + e.dir * e.t.r * 1.2, e.y - e.t.r * 1.1, 3, 0, Math.PI * 2);
        g.fill();
      }
      if (e.slow > 0) {
        g.strokeStyle = "rgba(220,240,255,.6)";
        g.lineWidth = 1;
        for (let k = -1; k <= 1; k++) (g.beginPath(), g.moveTo(e.x - e.t.r, e.y + k * 7), g.lineTo(e.x + e.t.r, e.y + k * 7), g.stroke(), g.beginPath(), g.moveTo(e.x + k * 9, e.y - e.t.r * 0.7), g.lineTo(e.x + k * 9, e.y + e.t.r * 0.7), g.stroke());
      }
      if (e.hp < e.max) {
        g.fillStyle = "rgba(8,16,28,.8)";
        g.fillRect(e.x - 16, e.y - e.t.r - 14, 32, 4);
        g.fillStyle = "#ff7b8a";
        g.fillRect(e.x - 16, e.y - e.t.r - 14, 32 * Math.max(0, e.hp / e.max), 4);
      }
    }
    if (boss?.kind === "kraken") kraken(boss);
    else if (boss) {
      if (boss.enraged) {
        g.fillStyle = "rgba(229,72,77,.18)";
        g.beginPath();
        g.arc(boss.x, boss.y, boss.r * 1.6 + Math.sin(time * 10) * 4, 0, Math.PI * 2);
        g.fill();
      }
      drawFish(g, boss.x, boss.y, boss.r * 3, boss.dir, { kind: boss.kind, wag: Math.sin(boss.phase * 2), crown: boss.kind === "siakap", flash: boss.flash > 0, angry: true });
    }
    g.strokeStyle = "rgba(190,240,255,.9)";
    g.lineWidth = 2;
    for (const z of zaps) {
      g.beginPath();
      g.moveTo(z.x1, z.y1);
      g.lineTo((z.x1 + z.x2) / 2 + (rnd() - 0.5) * 20, (z.y1 + z.y2) / 2 + (rnd() - 0.5) * 20);
      g.lineTo(z.x2, z.y2);
      g.stroke();
    }
    for (const s of shots) {
      g.fillStyle = "#ff7b8a";
      g.strokeStyle = "#5a0d1a";
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(s.x, s.y, 5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    for (const b of bolts) {
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.ang);
      if (b.kind === "net") {
        const r = 8 + (0.75 - b.life) * 26;
        g.strokeStyle = "rgba(230,245,255,.85)";
        g.lineWidth = 1;
        for (let k = -2; k <= 2; k++) (g.beginPath(), g.moveTo(-r, k * r * 0.4), g.lineTo(r, k * r * 0.4), g.stroke(), g.beginPath(), g.moveTo(k * r * 0.4, -r), g.lineTo(k * r * 0.4, r), g.stroke());
        g.restore();
        continue;
      }
      if (b.kind === "torpedo") {
        g.fillStyle = "#c9d3dc";
        g.beginPath();
        g.roundRect(-14, -5, 26, 10, 5);
        g.fill();
        g.fillStyle = "#e5484d";
        g.beginPath();
        g.arc(12, 0, 5, -Math.PI / 2, Math.PI / 2);
        g.fill();
        g.fillStyle = "#5a6672";
        g.fillRect(-16, -7, 4, 14);
        g.restore();
        continue;
      }
      g.strokeStyle = "rgba(126,232,250,.35)";
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(-26, 0);
      g.lineTo(8, 0);
      g.stroke();
      g.strokeStyle = "#e6edf3";
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(-14, 0);
      g.lineTo(10, 0);
      g.stroke();
      g.fillStyle = "#ffd24a";
      g.beginPath();
      g.moveTo(15, 0);
      g.lineTo(6, -4.5);
      g.lineTo(6, 4.5);
      g.fill();
      g.restore();
    }
    diver();
    darkness();
    for (const q of parts) {
      g.globalAlpha = Math.max(0, q.life * 1.5);
      g.fillStyle = q.color;
      g.beginPath();
      g.arc(q.x, q.y, q.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.textAlign = "center";
    g.font = "800 14px system-ui, sans-serif";
    g.lineWidth = 3;
    g.strokeStyle = "rgba(0,0,0,.5)";
    for (const t of texts) {
      g.globalAlpha = Math.min(1, t.life);
      g.strokeText(t.text, t.x, t.y);
      g.fillStyle = t.color;
      g.fillText(t.text, t.x, t.y);
    }
    g.globalAlpha = 1;
    if (boss) {
      const bw = Math.min(380, W * 0.6), bx = (W - bw) / 2;
      g.fillStyle = "rgba(8,16,28,.78)";
      g.beginPath();
      g.roundRect(bx - 12, 10, bw + 24, 40, 12);
      g.fill();
      g.font = "700 13px system-ui, sans-serif";
      g.textAlign = "left";
      g.fillStyle = "#ffb3bd";
      g.fillText(boss.name, bx, 27);
      g.textAlign = "right";
      g.fillText(`${Math.max(0, Math.ceil(boss.hp))} / ${boss.max}`, bx + bw, 27);
      g.fillStyle = "#1a2433";
      g.beginPath();
      g.roundRect(bx, 34, bw, 8, 4);
      g.fill();
      const fill = g.createLinearGradient(bx, 0, bx + bw, 0);
      fill.addColorStop(0, "#e5484d");
      fill.addColorStop(1, "#ffb02e");
      g.fillStyle = fill;
      g.beginPath();
      g.roundRect(bx, 34, bw * Math.max(0, boss.hp / boss.max), 8, 4);
      g.fill();
      g.textAlign = "center";
    }
    if (banner) {
      const a = Math.min(1, banner.life * 6, (2.2 - banner.life) * 2);
      g.globalAlpha = Math.max(0, a);
      g.font = "900 40px system-ui, sans-serif";
      g.lineWidth = 6;
      g.strokeText(banner.text, W / 2, H * 0.32);
      g.fillStyle = banner.col;
      g.fillText(banner.text, W / 2, H * 0.32);
      g.globalAlpha = 1;
    }
    if (!started || paused) {
      g.fillStyle = "rgba(4,12,24,.55)";
      g.fillRect(-20, -20, W + 40, H + 40);
      g.fillStyle = "#ffffff";
      g.font = "900 44px system-ui, sans-serif";
      g.lineWidth = 6;
      const title = paused ? "Paused" : "Siakap Hunter";
      g.strokeText(title, W / 2, H / 2 - 10);
      g.fillText(title, W / 2, H / 2 - 10);
      g.font = "600 16px system-ui, sans-serif";
      g.fillStyle = "#bfe8f6";
      g.fillText(paused ? "Press Esc or P, or close the window, to carry on" : "Click to dive", W / 2, H / 2 + 24);
    }
    if (started && !over && p.hp / p.maxHp < 0.3) {
      const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
      v.addColorStop(0, "rgba(229,72,77,0)");
      v.addColorStop(1, `rgba(229,72,77,${0.25 + Math.sin(time * 8) * 0.12})`);
      g.fillStyle = v;
      g.fillRect(-20, -20, W + 40, H + 40);
    }
    g.textAlign = "start";
    juice.end(g, W, H);
  }

  // ---- input (keys only while the game has focus)
  const at = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  };
  canvas.addEventListener("pointermove", at);
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    canvas.focus();
    at(e);
    if (!started) {
      started = true;
      reset();
      return;
    }
    if (paused || over) return;
    canvas.setPointerCapture(e.pointerId);
    mouse.down = true;
    fire();
  });
  const up = () => (mouse.down = false);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("keydown", (e) => {
    if (isPauseKey(e) && started && !over && !e.repeat) {
      e.preventDefault();
      paused = !paused;
      mouse.down = false;
      return;
    }
    if (/^(Arrow|Key[WASDQ]$|Space$|ShiftLeft$|Digit[123]$)/.test(e.code)) e.preventDefault();
    keys[e.code] = true;
    if ((e.code === "Space" || e.code === "ShiftLeft") && !e.repeat) dash();
    if (/^Digit[123]$/.test(e.code)) setWeapon(WEAPONS[Number(e.code[5]) - 1].id);
    if (e.code === "KeyQ" && !e.repeat) {
      const owned = WEAPONS.filter((w) => gear[w.id]);
      setWeapon(owned[(owned.findIndex((w) => w.id === weapon) + 1) % owned.length].id);
    }
  });
  canvas.addEventListener("keyup", (e) => (keys[e.code] = false));
  canvas.addEventListener("blur", () => {
    for (const k in keys) keys[k] = false;
    mouse.down = false;
  });

  function upgrades() {
    paused = true;
    mouse.down = false;
    void modal<void>(
      "Diver gear",
      (close) => {
        const body = h("div", { class: "tackle" });
        const render = () =>
          body.replaceChildren(
            h("h4", {}, "Armoury (bought with Kapi's coins, yours for good)"),
            ...WEAPONS.filter((w) => w.cost).map((w) =>
              h(
                "div",
                { class: `tackle-row${gear[w.id] ? " used" : ""}` },
                h("div", {}, h("div", { class: "fish-book-name" }, w.name), h("div", { class: "muted small" }, w.about)),
                gear[w.id]
                  ? h("button", { type: "button", disabled: weapon === w.id, onclick: () => (setWeapon(w.id), render()) }, weapon === w.id ? "Equipped" : "Equip")
                  : h("button", {
                      type: "button",
                      disabled: kapiCoinsNow() < w.cost,
                      onclick: () => {
                        if (gear[w.id] || !spendCoins(w.cost)) return;
                        gear[w.id] = true;
                        try {
                          localStorage.setItem(GEAR_KEY, JSON.stringify(gear));
                        } catch {
                          /* kept for this session only */
                        }
                        play("chime");
                        setWeapon(w.id);
                        if (WEAPONS.every((x) => gear[x.id])) medal("gear");
                        render();
                      },
                    }, `Buy · ${w.cost} Kapi coins`),
              ),
            ),
            h("p", { class: "muted small" }, `Kapi has ${kapiCoinsNow()} coins.`),
            h("h4", {}, "Dive upgrades"),
            h("p", { class: "muted small" }, `${coins} coins from this dive. Upgrades last until the dive ends.`),
            ...UPGRADES.map((u) => {
              const lvl = levels[u.id], maxed = lvl >= u.max, cost = u.base * (lvl + 1);
              return h(
                "div",
                { class: "tackle-row" },
                h("div", {}, h("div", { class: "fish-book-name" }, `${u.name} · ${lvl}/${u.max}`), h("div", { class: "muted small" }, u.about)),
                maxed
                  ? h("span", { class: "muted small" }, "Maxed")
                  : h("button", {
                      type: "button",
                      disabled: coins < cost || !started || over,
                      onclick: () => {
                        if (coins < cost || levels[u.id] >= u.max) return;
                        coins -= cost;
                        levels[u.id]++;
                        if (u.id === "tank") ((p.maxHp += 30), (p.hp = p.maxHp));
                        play("chime");
                        hud();
                        render();
                      },
                    }, `Buy · ${cost}`),
              );
            }),
          );
        render();
        const ok = h("button", { class: "primary", onclick: () => close() }, "Back to the dive");
        return { body, actions: [ok], focus: ok };
      },
      { dismissValue: undefined },
    ).then(() => {
      paused = false;
      canvas.focus();
    });
  }

  // ---- loop: only while the tab is in front
  let last = 0;
  const frame = (now: number) => {
    if (!canvas.isConnected) return;
    requestAnimationFrame(frame);
    if (canvas.offsetParent === null || document.hidden) {
      last = 0;
      mouse.down = false;
      return;
    }
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    update(juice.step(dt));
    draw();
    canvas.dataset.state = !started ? "ready" : over ? "over" : paused ? "paused" : "diving";
  };
  requestAnimationFrame(frame);
  hud();

  return h(
    "div",
    { class: "fish-page" },
    h(
      "div",
      { class: "fish-head" },
      h("h1", {}, "Siakap Hunter ", h("span", { class: "badge beta" }, "Beta"), waveEl),
      h(
        "div",
        { class: "fish-head-right" },
        h("span", { class: "hunt-o2" }, h("span", { class: "small" }, "O₂"), h("div", { class: "hunt-o2-bar" }, o2Fill), o2Val),
        scoreEl,
        coinsEl,
        comboEl,
        weaponEl,
        h("button", { type: "button", onclick: () => {
          const was = paused;
          paused = true;
          mouse.down = false;
          void showMedals("hunter", MEDALS).then(() => ((paused = was), canvas.focus()));
        } }, "Medals"),
        h("button", { type: "button", class: "primary", onclick: upgrades }, "Upgrades"),
      ),
    ),
    h("p", { class: "muted small fish-help" }, "WASD or arrows to swim · aim with the mouse, click or hold to fire · Space to dash · 1/2/3 or Q to switch weapon · Esc or P to pause · grab bubbles before your oxygen runs out."),
    canvas,
  );
}
