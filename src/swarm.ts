// Cyber Swarm (Beta): a survive-the-swarm game in its own tab.
//
// Steer the ship with WASD or the arrows (or hold the mouse), weapons
// fire on their own, Space to dash. Each level up offers three modules; a boss
// comes every so often (four kinds, each enrages at half health). Data
// shards found in a run buy permanent upgrades; medals pay Kapi coins.
// Esc or P pauses.
// Runs only while its tab is in front, and keys only while it has focus.
import { award, isPauseKey, Juice, showMedals, type Medal } from "./gamekit";
import { play, tone } from "./sound";
import { h, modal } from "./ui";

/** Three ships to fly, each with its own starting weapon. */
const SHIPS = [
  { id: "viper", name: "Viper", color: "#3fd6ee", hp: 100, speed: 245, start: "pulse", about: "Quick, with a rapid plasma pulse" },
  { id: "volt", name: "Volt striker", color: "#e879f9", hp: 90, speed: 262, start: "lightning", about: "Fastest, starts with arc lightning" },
  { id: "aegis", name: "Aegis bastion", color: "#ffc93c", hp: 145, speed: 210, start: "blades", about: "Heavy hull, starts with orbiting blades" },
] as const;
const SHIP_KEY = "siakap.swarm.ship";
const RARITY: Record<string, string> = { pulse: "Common", patch: "Common", regen: "Common", blades: "Uncommon", overclock: "Uncommon", helper: "Uncommon", mines: "Uncommon", cryo: "Uncommon", lightning: "Rare", missiles: "Rare", laser: "Rare", nova: "Epic", singularity: "Epic" };

const MODULES = [
  { id: "pulse", name: "Plasma pulse", about: "One more shot, and faster" },
  { id: "blades", name: "Orbiting firewall", about: "One more blade circling you" },
  { id: "lightning", name: "Arc lightning", about: "Zaps the nearest enemies" },
  { id: "missiles", name: "Homing missiles", about: "Seeker pods that hit hard" },
  { id: "nova", name: "EMP shockwave", about: "A blast ring that pushes the swarm back" },
  { id: "overclock", name: "Overclock", about: "18% faster, 15% more damage" },
  { id: "patch", name: "Kernel patch", about: "Heal 45 and +15 max HP" },
  { id: "laser", name: "Laser lance", about: "A piercing beam at the nearest enemy" },
  { id: "mines", name: "Proximity mines", about: "Drops mines that blow up the swarm" },
  { id: "helper", name: "Wing drones", about: "A little drone flies with you and shoots" },
  { id: "regen", name: "Self-repair", about: "Heal 1.5 HP a second per level" },
  { id: "cryo", name: "Cryo field", about: "Enemies near you slow down and take chill damage" },
  { id: "singularity", name: "Singularity", about: "Opens a black hole that pulls the swarm in and crushes it" },
] as const;
type ModId = (typeof MODULES)[number]["id"];
const META = [
  { id: "might", name: "Core overdrive", max: 5, cost: 25, about: "+12% weapon damage a rank" },
  { id: "vitality", name: "Titanium hull", max: 5, cost: 25, about: "+20 starting HP a rank" },
  { id: "magnet", name: "Data magnet", max: 4, cost: 20, about: "+35% pickup reach a rank" },
  { id: "haste", name: "Quantum thrusters", max: 4, cost: 30, about: "-15% dash cooldown a rank" },
  { id: "armor", name: "Plated scales", max: 5, cost: 30, about: "-2 damage from every hit a rank" },
  { id: "luck", name: "Shard luck", max: 4, cost: 25, about: "+8% shard drops a rank" },
  { id: "kit", name: "Starter kit", max: 3, cost: 40, about: "Start each run with one more module a rank" },
  { id: "revive", name: "Second life", max: 1, cost: 120, about: "Come back once a run at half HP" },
] as const;
type MetaId = (typeof META)[number]["id"];
type Meta = Record<MetaId | "shards", number>;
const META_KEY = "siakap.swarm.meta";
const BEST_KEY = "siakap.swarm.best";
const MEDALS: Medal[] = [
  { id: "boss", name: "Patch Tuesday", about: "Destroy any boss", coins: 10 },
  { id: "queen", name: "Regime change", about: "Destroy the Swarm Queen", coins: 15 },
  { id: "warden", name: "Firewall breached", about: "Destroy the Firewall Warden", coins: 15 },
  { id: "overmind", name: "Mind over matter", about: "Destroy the Overmind", coins: 30 },
  { id: "t5", name: "Uptime", about: "Survive five minutes", coins: 15 },
  { id: "t10", name: "Five nines", about: "Survive ten minutes", coins: 30 },
  { id: "lv20", name: "Fully patched", about: "Reach level 20 in one run", coins: 20 },
  { id: "k500", name: "Garbage collector", about: "Destroy 500 enemies in one run", coins: 20 },
  { id: "streak", name: "Overflow", about: "A 100 kill streak", coins: 20 },
  { id: "elite", name: "Root access", about: "Destroy a gold elite", coins: 10 },
];

type EType = "drone" | "charger" | "sniper" | "tank" | "splitter" | "bomber" | "phantom";
interface Enemy { type: EType; x: number; y: number; r: number; hp: number; max: number; spd: number; dmg: number; color: string; xp: number; flash: number; shootCd: number; elite?: boolean }
interface Bullet { x: number; y: number; vx: number; vy: number; dmg: number; life: number; homing: boolean; color: string }
type BossKind = "titan" | "queen" | "warden" | "overmind";
interface Boss { kind: BossKind; name: string; x: number; y: number; r: number; hp: number; max: number; spd: number; flash: number; shootCd: number; cdB: number; charge: number; vx: number; vy: number; enraged: boolean }
const BOSSES: Record<BossKind, { name: string; color: string; hp: number }> = {
  titan: { name: "Kernel Titan", color: "#c0123c", hp: 1 },
  queen: { name: "Swarm Queen", color: "#8a3cff", hp: 0.9 },
  warden: { name: "Firewall Warden", color: "#ff7a1a", hp: 1.1 },
  overmind: { name: "The Overmind", color: "#14d8a0", hp: 1.35 },
};

function loadMeta(): Meta {
  const m = { shards: 0 } as Meta;
  for (const x of META) m[x.id] = 0;
  try {
    const s = JSON.parse(localStorage.getItem(META_KEY) || "null");
    if (s && typeof s === "object") for (const k of Object.keys(m) as (keyof Meta)[]) if (Number.isFinite(s[k]) && s[k] >= 0) m[k] = Math.floor(s[k]);
  } catch {
    /* storage unavailable */
  }
  return m;
}

export function buildSwarm(): HTMLElement {
  const canvas = h("canvas", { class: "fish-canvas", role: "img", "aria-label": "Cyber Swarm game", tabindex: 0 }) as HTMLCanvasElement;
  const g = canvas.getContext("2d")!;
  const waveEl = h("span", { class: "badge" });
  const hpFill = h("div", { class: "hunt-o2-fill" });
  const hpVal = h("span", { class: "mono" });
  const lvEl = h("span", { class: "mono" });
  const statsEl = h("span", { class: "mono" });
  const rnd = Math.random;
  const meta = loadMeta();
  const juice = new Juice();
  const medal = (id: string) => award("swarm", MEDALS, id);
  const best = (() => {
    try {
      const v = JSON.parse(localStorage.getItem(BEST_KEY) || "{}");
      return { time: Math.max(0, Math.floor(Number(v.time) || 0)), wave: Math.max(0, Math.floor(Number(v.wave) || 0)) };
    } catch {
      return { time: 0, wave: 0 };
    }
  })();
  const nebulae = Array.from({ length: 4 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: 180 + Math.random() * 220, c: ["#3a1a6e", "#0f4a6e", "#5a1040", "#0f5a4a"][i], s: 4 + Math.random() * 6 }));
  let shipId = (() => {
    try {
      return localStorage.getItem(SHIP_KEY) ?? "viper";
    } catch {
      return "viper";
    }
  })();
  const ship = () => SHIPS.find((x) => x.id === shipId) ?? SHIPS[0];
  const saveMeta = () => {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(meta));
    } catch {
      /* storage unavailable */
    }
  };

  let W = 800, H = 500;
  let started = false, paused = false, over = false;
  const keys: Record<string, boolean> = {};
  const mouse = { x: 400, y: 250, down: false };
  const fresh = () => {
    const maxHp = ship().hp + meta.vitality * 20;
    return {
      time: 0, wave: 1, kills: 0, runShards: 0, lv: 1, xp: 0, nextXp: 35,
      p: { x: W / 2, y: H / 2, r: 13, hp: maxHp, maxHp, speed: ship().speed as number, dashCd: 0, dashTimer: 0, invuln: 0, vx: 0, vy: 0, angle: -Math.PI / 2 },
      streak: 0, streakTimer: 0,
      stars: Array.from({ length: 70 }, () => ({ x: rnd() * W, y: rnd() * H, r: 0.6 + rnd() * 1.6, s: 10 + rnd() * 25, a: 0.2 + rnd() * 0.6 })),
      wep: { pulseLv: 0, pulseCd: 0, bladesLv: 0, lightLv: 0, lightCd: 0, missileLv: 0, missileCd: 0, novaLv: 0, novaCd: 0, laserLv: 0, laserCd: 0, mineLv: 0, mineCd: 0, helperLv: 0, helperCd: 0, regenLv: 0, cryoLv: 0, singLv: 0, singCd: 3, dmgMult: 1 + meta.might * 0.12 },
      holes: [] as { x: number; y: number; life: number; r: number }[],
      mines: [] as { x: number; y: number; arm: number; life: number }[],
      beams: [] as { x1: number; y1: number; x2: number; y2: number; w: number; life: number }[],
      revived: false, bosses: 0,
      bullets: [] as Bullet[], enemies: [] as Enemy[], eBullets: [] as { x: number; y: number; vx: number; vy: number; dmg: number; life: number }[],
      gems: [] as { x: number; y: number; val: number; shard: boolean }[],
      arcs: [] as { x1: number; y1: number; x2: number; y2: number; life: number }[],
      novas: [] as { x: number; y: number; r: number; maxR: number; life: number }[],
      parts: [] as { x: number; y: number; vx: number; vy: number; r: number; life: number; color: string }[],
      texts: [] as { x: number; y: number; text: string; color: string; life: number }[],
      trails: [] as { x: number; y: number; life: number }[],
      boss: null as Boss | null, nextBossAt: 45, spawnCd: 0.4,
    };
  };
  let st = fresh();

  const held = (...codes: string[]) => codes.some((c) => keys[c]);
  const burst = (x: number, y: number, color: string, n = 10, spd = 120) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, s = (0.3 + rnd() * 0.7) * spd;
      st.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 2 + rnd() * 2.5, life: 0.4, color });
    }
  };
  const float = (x: number, y: number, text: string, color = "#ffffff") => st.texts.push({ x, y, text, color, life: 0.85 });
  const jolt = (n: number) => juice.kick(n);
  const hit = (e: Enemy, dmg: number) => {
    e.hp -= dmg;
    e.flash = 0.09;
    float(e.x, e.y - e.r - 6, String(Math.round(dmg)));
  };

  function hud() {
    hpFill.style.width = Math.max(0, (st.p.hp / st.p.maxHp) * 100) + "%";
    hpFill.classList.toggle("low", st.p.hp / st.p.maxHp < 0.3);
    hpVal.textContent = String(Math.ceil(st.p.hp));
    lvEl.textContent = `Lv ${st.lv} · ${Math.floor((st.xp / st.nextXp) * 100)}%`;
    statsEl.textContent = `Kills ${st.kills} · ${meta.shards + st.runShards} shards`;
    const t = Math.floor(st.time);
    waveEl.textContent = `${ship().name} · Wave ${st.wave} · ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = Math.max(320, Math.round(r.width));
    H = Math.max(240, Math.round(r.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function reset() {
    st = fresh();
    apply(ship().start);
    for (let i = 0; i < meta.kit; i++) apply(MODULES[Math.floor(rnd() * 5)].id);
    over = paused = false;
    hud();
  }

  function spawn() {
    const side = Math.floor(rnd() * 4);
    const x = side === 0 ? -24 : side === 1 ? W + 24 : rnd() * W;
    const y = side === 2 ? -24 : side === 3 ? H + 24 : rnd() * H;
    const roll = rnd(), w = st.wave;
    let type: EType = "drone";
    if (w >= 2 && roll < 0.24) type = "charger";
    if (w >= 3 && roll >= 0.24 && roll < 0.4) type = "sniper";
    if (w >= 3 && roll >= 0.4 && roll < 0.52) type = "splitter";
    if (w >= 4 && roll >= 0.52 && roll < 0.62) type = "bomber";
    if (w >= 5 && roll >= 0.62 && roll < 0.7) type = "phantom";
    if (w >= 2 && roll >= 0.85) type = "tank";
    const c = {
      drone: { r: 11, hp: 22 + w * 7, spd: 95 + w * 6, dmg: 12, color: "#ff5a6e", xp: 10 },
      charger: { r: 13, hp: 32 + w * 9, spd: 165 + w * 8, dmg: 16, color: "#ff9a3c", xp: 15 },
      sniper: { r: 12, hp: 26 + w * 8, spd: 75, dmg: 14, color: "#b36bff", xp: 18 },
      tank: { r: 20, hp: 95 + w * 24, spd: 58, dmg: 22, color: "#e0284e", xp: 35 },
      splitter: { r: 15, hp: 40 + w * 10, spd: 85, dmg: 14, color: "#3ee0a0", xp: 20 },
      bomber: { r: 12, hp: 30 + w * 8, spd: 145, dmg: 0, color: "#ffc93c", xp: 20 },
      phantom: { r: 12, hp: 34 + w * 9, spd: 110, dmg: 16, color: "#9ad8ff", xp: 22 },
    }[type];
    const elite = w >= 3 && rnd() < 0.04;
    const hp = c.hp * (elite ? 4 : 1);
    st.enemies.push({ type, x, y, ...c, r: c.r * (elite ? 1.4 : 1), hp, max: hp, xp: c.xp * (elite ? 5 : 1), flash: 0, shootCd: type === "phantom" ? 3 : 1.8, elite });
  }
  /** A small drone: split from a splitter or called by a boss. */
  function minion(x: number, y: number) {
    const hp = 14 + st.wave * 4;
    st.enemies.push({ type: "drone", x, y, r: 8, hp, max: hp, spd: 120 + st.wave * 6, dmg: 8, color: "#ff8aa0", xp: 4, flash: 0, shootCd: 9 });
  }

  function spawnBoss() {
    const kind = (["titan", "queen", "warden", "overmind"] as const)[st.bosses++ % 4];
    const b = BOSSES[kind];
    const hp = Math.round((650 + st.wave * 420) * b.hp);
    st.boss = { kind, name: `${b.name} Mk.${st.wave}`, x: W * 0.5, y: -50, r: kind === "queen" ? 42 : kind === "overmind" ? 46 : 38, hp, max: hp, spd: kind === "warden" ? 55 : kind === "overmind" ? 40 : 68, flash: 0, shootCd: 1.5, cdB: 2.5, charge: 0, vx: 0, vy: 0, enraged: false };
    tone(110, 55, 0.9, "sawtooth", 0.1);
    jolt(8);
    float(W / 2, H * 0.25, `${b.name.toUpperCase()} DETECTED`, "#ff7b8a");
  }
  function apply(id: ModId) {
    const w = st.wep, p = st.p;
    if (id === "pulse") w.pulseLv++;
    else if (id === "blades") w.bladesLv++;
    else if (id === "lightning") w.lightLv++;
    else if (id === "missiles") w.missileLv++;
    else if (id === "nova") w.novaLv++;
    else if (id === "laser") w.laserLv++;
    else if (id === "mines") w.mineLv++;
    else if (id === "helper") w.helperLv++;
    else if (id === "regen") w.regenLv++;
    else if (id === "cryo") w.cryoLv++;
    else if (id === "singularity") w.singLv++;
    else if (id === "overclock") ((p.speed *= 1.18), (w.dmgMult += 0.15));
    else ((p.maxHp += 15), (p.hp = Math.min(p.maxHp, p.hp + 45)));
  }

  function dash() {
    const p = st.p;
    if (!started || paused || over || p.dashCd > 0) return;
    tone(280, 760, 0.12, "sine", 0.1);
    p.dashTimer = 0.16;
    p.invuln = 0.25;
    p.dashCd = Math.max(0.5, 1.35 * (1 - meta.haste * 0.15));
    const ix = +held("KeyD", "ArrowRight") - +held("KeyA", "ArrowLeft"), iy = +held("KeyS", "ArrowDown") - +held("KeyW", "ArrowUp");
    const ang = ix || iy ? Math.atan2(iy, ix) : Math.atan2(mouse.y - p.y, mouse.x - p.x);
    p.vx = Math.cos(ang) * 680;
    p.vy = Math.sin(ang) * 680;
    burst(p.x, p.y, "#3fd6ee", 12, 130);
  }

  function hurt(dmg: number) {
    const p = st.p;
    if (p.invuln > 0 || over) return;
    p.hp = Math.max(0, p.hp - Math.max(1, dmg - meta.armor * 2));
    p.invuln = 0.45;
    jolt(10);
    juice.blink(0.2, "#e5484d");
    tone(220, 80, 0.25, "sawtooth", 0.1);
    burst(p.x, p.y, "#ff7b8a", 14, 150);
    if (p.hp <= 0 && meta.revive && !st.revived) {
      st.revived = true;
      p.hp = p.maxHp / 2;
      p.invuln = 2;
      st.novas.push({ x: p.x, y: p.y, r: 10, maxR: 220, life: 0.4 });
      for (const e of st.enemies) if (Math.hypot(e.x - p.x, e.y - p.y) < 220) e.hp = 0;
      float(p.x, p.y - 30, "SECOND LIFE", "#7ee787");
      play("chime");
    } else if (p.hp <= 0) end();
  }

  function end() {
    over = true;
    mouse.down = false;
    meta.shards += st.runShards;
    saveMeta();
    const newBest = st.time > best.time;
    if (newBest) best.time = Math.floor(st.time);
    best.wave = Math.max(best.wave, st.wave);
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify(best));
    } catch {
      /* storage unavailable */
    }
    hud();
    const r = { kills: st.kills, wave: st.wave, shards: st.runShards };
    void modal<"again" | "shop">(
      "System terminated",
      (close) => {
        const again = h("button", { class: "primary", onclick: () => close("again") }, "Reboot run");
        return {
          body: h(
            "div",
            { class: "hunt-over" },
            h("div", {}, h("div", { class: "muted small" }, "Kills"), h("strong", { class: "mono" }, String(r.kills))),
            h("div", {}, h("div", { class: "muted small" }, "Wave"), h("strong", { class: "mono" }, String(r.wave))),
            h("div", {}, h("div", { class: "muted small" }, "Shards"), h("strong", { class: "mono" }, `+${r.shards}`)),
            h("p", { class: "muted small" }, newBest ? "New longest run!" : `Longest run ${Math.floor(best.time / 60)}:${String(best.time % 60).padStart(2, "0")} · furthest wave ${best.wave}`),
          ),
          actions: [h("button", { onclick: () => close("shop") }, "Core shop"), again],
          focus: again,
        };
      },
      { dismissValue: "again" },
    ).then(async (v) => {
      if (v === "shop") await shop();
      reset();
      canvas.focus();
    });
  }

  function draft() {
    paused = true;
    mouse.down = false;
    [523, 784, 1046].forEach((f, i) => tone(f, f, 0.14, "triangle", 0.09, i * 0.06));
    if (st.lv >= 20) medal("lv20");
    const picks = [...MODULES].sort(() => rnd() - 0.5).slice(0, 3);
    void modal<ModId>(
      `Level ${st.lv}: choose a module`,
      (close) => {
        const buttons = picks.map((m) => h("button", { type: "button", class: "swarm-pick", onclick: () => close(m.id) }, h("strong", {}, m.name, h("span", { class: `badge swarm-${RARITY[m.id].toLowerCase()}` }, RARITY[m.id])), h("span", { class: "muted small" }, m.about)));
        return { body: h("div", { class: "swarm-picks" }, ...buttons), actions: [], focus: buttons[0] };
      },
      { dismissValue: picks[0].id },
    ).then((id) => {
      apply(id);
      paused = false;
      hud();
      canvas.focus();
    });
  }

  /** Choose a frame; a new one starts a fresh run. */
  function ships(): Promise<void> {
    const was = paused;
    paused = true;
    mouse.down = false;
    return modal<string | undefined>(
      "Choose your ship",
      (close) => {
        const buttons = SHIPS.map((x) =>
          h(
            "button",
            { type: "button", class: `swarm-pick${x.id === shipId ? " picked" : ""}`, onclick: () => close(x.id) },
            h("strong", {}, x.name, x.id === shipId ? h("span", { class: "badge" }, "Flying") : ""),
            h("span", { class: "muted small" }, `${x.about} · HP ${x.hp} · speed ${x.speed}`),
          ),
        );
        return { body: h("div", { class: "swarm-picks" }, h("p", { class: "muted small" }, "A different ship starts a new run."), ...buttons), actions: [], focus: buttons[0] };
      },
      { dismissValue: undefined },
    ).then((id) => {
      paused = was;
      if (id && id !== shipId) {
        shipId = id;
        try {
          localStorage.setItem(SHIP_KEY, id);
        } catch {
          /* storage unavailable */
        }
        reset();
      }
      canvas.focus();
    });
  }

  function shop(): Promise<void> {
    const was = paused;
    paused = true;
    mouse.down = false;
    return modal<void>(
      "Core shop",
      (close) => {
        const body = h("div", { class: "tackle" });
        const render = () =>
          body.replaceChildren(
            h("p", { class: "muted small" }, `${meta.shards} data shards. Shards from a run are added when it ends; upgrades last for every run.`),
            ...META.map((m) => {
              const lvl = meta[m.id], maxed = lvl >= m.max, cost = m.cost * (lvl + 1);
              return h(
                "div",
                { class: "tackle-row" },
                h("div", {}, h("div", { class: "fish-book-name" }, `${m.name} · ${lvl}/${m.max}`), h("div", { class: "muted small" }, m.about)),
                maxed
                  ? h("span", { class: "muted small" }, "Maxed")
                  : h("button", {
                      type: "button",
                      disabled: meta.shards < cost,
                      onclick: () => {
                        if (meta.shards < cost || meta[m.id] >= m.max) return;
                        meta.shards -= cost;
                        meta[m.id]++;
                        saveMeta();
                        play("chime");
                        hud();
                        render();
                      },
                    }, `Buy · ${cost}`),
              );
            }),
          );
        render();
        const ok = h("button", { class: "primary", onclick: () => close() }, "Done");
        return { body, actions: [ok], focus: ok };
      },
      { dismissValue: undefined },
    ).then(() => {
      paused = was;
      canvas.focus();
    });
  }

  /** Where the wing drones are now. */
  function helpers() {
    const n = st.wep.helperLv;
    return Array.from({ length: n }, (_, i) => {
      const a = st.time * 1.6 + (Math.PI * 2 * i) / n;
      return { x: st.p.x + Math.cos(a) * 42, y: st.p.y + Math.sin(a) * 30 };
    });
  }

  function update(dt: number) {
    if (!started || paused || over) return;
    st.time += dt;
    if (st.streak && (st.streakTimer -= dt) <= 0) st.streak = 0;
    st.wave = 1 + Math.floor(st.time / 25);
    if (st.time >= 300) medal("t5");
    if (st.time >= 600) medal("t10");
    const p = st.p, w = st.wep;
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.invuln -= dt;

    if (p.dashTimer > 0) ((p.dashTimer -= dt), st.trails.push({ x: p.x, y: p.y, life: 0.2 }));
    else {
      let ix = +held("KeyD", "ArrowRight") - +held("KeyA", "ArrowLeft"), iy = +held("KeyS", "ArrowDown") - +held("KeyW", "ArrowUp");
      if (!ix && !iy && mouse.down && Math.hypot(mouse.x - p.x, mouse.y - p.y) > 10) ((ix = mouse.x - p.x), (iy = mouse.y - p.y));
      const len = Math.hypot(ix, iy) || 1;
      p.vx = (ix / len) * p.speed;
      p.vy = (iy / len) * p.speed;
    }
    if (Math.hypot(p.vx, p.vy) > 1) p.angle = Math.atan2(p.vy, p.vx);
    p.x = Math.max(18, Math.min(W - 18, p.x + p.vx * dt));
    p.y = Math.max(18, Math.min(H - 18, p.y + p.vy * dt));

    if ((st.spawnCd -= dt) <= 0 && st.enemies.length < 48) ((st.spawnCd = Math.max(0.16, 0.72 - st.wave * 0.06)), spawn());
    if (!st.boss && st.time >= st.nextBossAt) ((st.nextBossAt += 50), spawnBoss());

    // Plasma pulse at the nearest enemy.
    if ((w.pulseCd -= dt) <= 0 && (st.enemies.length || st.boss)) {
      w.pulseCd = Math.max(0.11, 0.3 - w.pulseLv * 0.03);
      let target: { x: number; y: number } | null = st.boss;
      let near = target ? Math.hypot(target.x - p.x, target.y - p.y) : 1e9;
      for (const e of st.enemies) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < near) ((near = d), (target = e));
      }
      if (target) {
        const base = Math.atan2(target.y - p.y, target.x - p.x);
        for (let i = 0; i < w.pulseLv; i++) {
          const a = base + (i - (w.pulseLv - 1) / 2) * 0.14;
          st.bullets.push({ x: p.x, y: p.y, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, dmg: 22 * w.dmgMult, life: 1.3, homing: false, color: "#3fd6ee" });
        }
      }
    }
    if (w.lightLv && (w.lightCd -= dt) <= 0 && (st.enemies.length || st.boss)) {
      w.lightCd = Math.max(0.6, 1.4 - w.lightLv * 0.15);
      const sorted = [...st.enemies].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
      let prev = { x: p.x, y: p.y };
      for (const e of sorted.slice(0, 2 + w.lightLv))
        if (Math.hypot(e.x - p.x, e.y - p.y) < 320) {
          st.arcs.push({ x1: prev.x, y1: prev.y, x2: e.x, y2: e.y, life: 0.16 });
          hit(e, 30 * w.dmgMult);
          prev = e;
        }
      if (st.boss && Math.hypot(st.boss.x - p.x, st.boss.y - p.y) < 340) {
        st.arcs.push({ x1: p.x, y1: p.y, x2: st.boss.x, y2: st.boss.y, life: 0.16 });
        st.boss.hp -= 30 * w.dmgMult;
        st.boss.flash = 0.08;
      }
    }
    if (w.missileLv && (w.missileCd -= dt) <= 0 && (st.enemies.length || st.boss)) {
      w.missileCd = Math.max(0.7, 1.8 - w.missileLv * 0.2);
      for (let i = 0; i < w.missileLv; i++) {
        const a = rnd() * Math.PI * 2;
        st.bullets.push({ x: p.x, y: p.y, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, dmg: 42 * w.dmgMult, life: 2.4, homing: true, color: "#ffc93c" });
      }
    }
    if (w.novaLv && (w.novaCd -= dt) <= 0) {
      w.novaCd = Math.max(1.8, 3.6 - w.novaLv * 0.35);
      const rad = 115 + w.novaLv * 25;
      st.novas.push({ x: p.x, y: p.y, r: 10, maxR: rad, life: 0.28 });
      for (const e of st.enemies) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < rad) {
          hit(e, 28 * w.dmgMult);
          e.x += ((e.x - p.x) / Math.max(1, d)) * 42;
          e.y += ((e.y - p.y) / Math.max(1, d)) * 42;
        }
      }
    }
    if (w.bladesLv) {
      const n = w.bladesLv + 1;
      for (let i = 0; i < n; i++) {
        const ang = st.time * 4.8 + ((Math.PI * 2) / n) * i;
        const bx = p.x + Math.cos(ang) * 64, by = p.y + Math.sin(ang) * 64;
        for (const e of st.enemies) if (Math.hypot(bx - e.x, by - e.y) < e.r + 10) ((e.hp -= 55 * w.dmgMult * dt), (e.flash = 0.05));
        if (st.boss && Math.hypot(bx - st.boss.x, by - st.boss.y) < st.boss.r + 10) st.boss.hp -= 55 * w.dmgMult * dt;
      }
    }

    if (w.regenLv) p.hp = Math.min(p.maxHp, p.hp + w.regenLv * 1.5 * dt);
    // Singularity: a black hole on the thickest part of the swarm.
    if (w.singLv && (w.singCd -= dt) <= 0 && st.enemies.length) {
      w.singCd = Math.max(4, 8 - w.singLv);
      const e = st.enemies[Math.floor(rnd() * st.enemies.length)];
      st.holes.push({ x: e.x, y: e.y, life: 2.2 + w.singLv * 0.3, r: 90 + w.singLv * 20 });
      tone(90, 40, 0.8, "sine", 0.12);
    }
    for (const hl of st.holes) {
      hl.life -= dt;
      for (const e of st.enemies) {
        const dx = hl.x - e.x, dy = hl.y - e.y, d = Math.hypot(dx, dy) || 1;
        if (d < hl.r) ((e.x += (dx / d) * 160 * dt), (e.y += (dy / d) * 160 * dt), (e.hp -= 40 * w.dmgMult * dt), (e.flash = 0.03));
      }
      if (st.boss && Math.hypot(hl.x - st.boss.x, hl.y - st.boss.y) < hl.r) st.boss.hp -= 40 * w.dmgMult * dt;
    }
    st.holes = st.holes.filter((hl) => hl.life > 0);
    const nearest = () => {
      let best: { x: number; y: number } | null = st.boss, near = best ? Math.hypot(best.x - p.x, best.y - p.y) : 1e9;
      for (const e of st.enemies) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < near) ((near = d), (best = e));
      }
      return best;
    };
    // Laser lance: one beam through everything in a line.
    if (w.laserLv && (w.laserCd -= dt) <= 0) {
      const t = nearest();
      if (t) {
        w.laserCd = Math.max(0.9, 2.2 - w.laserLv * 0.25);
        const a = Math.atan2(t.y - p.y, t.x - p.x), x2 = p.x + Math.cos(a) * 700, y2 = p.y + Math.sin(a) * 700, bw = 6 + w.laserLv * 2;
        st.beams.push({ x1: p.x, y1: p.y, x2, y2, w: bw, life: 0.18 });
        const dmg = 40 * w.dmgMult * (1 + 0.25 * (w.laserLv - 1));
        const onBeam = (x: number, y: number, r: number) => {
          const u = Math.max(0, (x - p.x) * Math.cos(a) + (y - p.y) * Math.sin(a));
          return Math.hypot(p.x + Math.cos(a) * u - x, p.y + Math.sin(a) * u - y) < r + bw / 2;
        };
        for (const e of st.enemies) if (onBeam(e.x, e.y, e.r)) hit(e, dmg);
        if (st.boss && onBeam(st.boss.x, st.boss.y, st.boss.r)) ((st.boss.hp -= dmg), (st.boss.flash = 0.08));
        play("click");
      }
    }
    // Mines: dropped where you swim, armed after half a second.
    if (w.mineLv && (w.mineCd -= dt) <= 0) ((w.mineCd = Math.max(0.8, 2.4 - w.mineLv * 0.3)), st.mines.push({ x: p.x, y: p.y, arm: 0.5, life: 10 }));
    for (let i = st.mines.length - 1; i >= 0; i--) {
      const m = st.mines[i];
      m.arm -= dt;
      const near = m.arm <= 0 && (st.enemies.some((e) => Math.hypot(e.x - m.x, e.y - m.y) < e.r + 14) || (st.boss && Math.hypot(st.boss.x - m.x, st.boss.y - m.y) < st.boss.r + 14));
      if (!near && (m.life -= dt) > 0) continue;
      st.mines.splice(i, 1);
      if (!near) continue;
      const rad = 70 + w.mineLv * 10, dmg = 60 * w.dmgMult;
      st.novas.push({ x: m.x, y: m.y, r: 6, maxR: rad, life: 0.25 });
      burst(m.x, m.y, "#ffc93c", 12, 160);
      for (const e of st.enemies) if (Math.hypot(e.x - m.x, e.y - m.y) < rad) hit(e, dmg);
      if (st.boss && Math.hypot(st.boss.x - m.x, st.boss.y - m.y) < rad + st.boss.r) st.boss.hp -= dmg;
      jolt(3);
    }
    // Wing drones: they circle you and shoot at the nearest enemy.
    if (w.helperLv && (w.helperCd -= dt) <= 0) {
      const t = nearest();
      if (t) {
        w.helperCd = Math.max(0.3, 0.8 - w.helperLv * 0.06);
        for (const hp of helpers()) {
          const a = Math.atan2(t.y - hp.y, t.x - hp.x);
          st.bullets.push({ x: hp.x, y: hp.y, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, dmg: 14 * w.dmgMult, life: 1.2, homing: false, color: "#9fe870" });
        }
      }
    }

    for (let i = st.bullets.length - 1; i >= 0; i--) {
      const b = st.bullets[i];
      const tgt = st.boss ?? st.enemies[0];
      if (b.homing && tgt) {
        const a = Math.atan2(tgt.y - b.y, tgt.x - b.x);
        b.vx += (Math.cos(a) * 420 - b.vx) * Math.min(1, dt * 6);
        b.vy += (Math.sin(a) * 420 - b.vy) * Math.min(1, dt * 6);
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let gone = (b.life -= dt) <= 0;
      if (!gone && st.boss && Math.hypot(b.x - st.boss.x, b.y - st.boss.y) < st.boss.r + 6) {
        st.boss.hp -= b.dmg;
        st.boss.flash = 0.08;
        if (rnd() < 0.3) tone(260, 180, 0.04, "square", 0.03);
        gone = true;
        burst(b.x, b.y, b.color, 5, 80);
      }
      if (!gone)
        for (const e of st.enemies)
          if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + 6) {
            hit(e, b.dmg);
            burst(b.x, b.y, b.color, 5, 80);
            gone = true;
            break;
          }
      if (gone) st.bullets.splice(i, 1);
    }

    for (let i = st.enemies.length - 1; i >= 0; i--) {
      const e = st.enemies[i];
      if (e.hp <= 0) {
        st.kills++;
        st.streakTimer = 2.6;
        tone(420 + Math.min(st.streak, 40) * 18, 260 + Math.min(st.streak, 40) * 12, 0.05, "square", 0.035);
        if (++st.streak % 15 === 0) (float(W / 2, 70, `${st.streak} KILL STREAK`, "#ff9ad5"), tone(660, 1320, 0.2, "triangle", 0.08));
        if (st.streak >= 100) medal("streak");
        if (st.kills >= 500) medal("k500");
        burst(e.x, e.y, e.color, e.elite ? 30 : 10, e.elite ? 200 : 120);
        if (e.elite || e.type === "tank") (st.novas.push({ x: e.x, y: e.y, r: 4, maxR: e.elite ? 90 : 50, life: 0.25 }), jolt(e.elite ? 8 : 4));
        if (e.elite) (medal("elite"), juice.freeze(0.06), tone(880, 1760, 0.25, "triangle", 0.1));
        st.gems.push({ x: e.x, y: e.y, val: e.xp, shard: rnd() < 0.22 + meta.luck * 0.08 });
        if (e.elite) for (let k = 0; k < 4; k++) st.gems.push({ x: e.x + (rnd() - 0.5) * 30, y: e.y + (rnd() - 0.5) * 30, val: 5, shard: true });
        if (st.gems.length > 150) st.gems.shift(); // shortcut: oldest uncollected gem is lost; fine unless players farm idle
        st.enemies.splice(i, 1);
        if (e.type === "splitter") (minion(e.x - 10, e.y), minion(e.x + 10, e.y));
        continue;
      }
      e.flash -= dt;
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      const chill = w.cryoLv && d < 110 + w.cryoLv * 20 ? Math.max(0.35, 0.6 - w.cryoLv * 0.05) : 1;
      if (chill < 1) ((e.hp -= 6 * w.cryoLv * w.dmgMult * dt), rnd() < dt * 3 && st.parts.push({ x: e.x, y: e.y, vx: 0, vy: -20, r: 1.5, life: 0.4, color: "#bfe8ff" }));
      if (e.type === "phantom" && (e.shootCd -= dt) <= 0) {
        // Blinks out and back in somewhere near you.
        e.shootCd = 3.2;
        burst(e.x, e.y, e.color, 8, 90);
        const a = rnd() * Math.PI * 2;
        e.x = p.x + Math.cos(a) * 150;
        e.y = p.y + Math.sin(a) * 150;
        burst(e.x, e.y, e.color, 8, 90);
      }
      if (e.type === "sniper" && d < 240) {
        if ((e.shootCd -= dt) <= 0) ((e.shootCd = 2.2), st.eBullets.push({ x: e.x, y: e.y, vx: (dx / d) * 230, vy: (dy / d) * 230, dmg: 14, life: 2.5 }));
      } else ((e.x += (dx / d) * e.spd * chill * dt), (e.y += (dy / d) * e.spd * chill * dt));
      if (e.type === "bomber" && d < 42) {
        // Blows up next to you: dash away when it blinks.
        st.novas.push({ x: e.x, y: e.y, r: 6, maxR: 70, life: 0.25 });
        burst(e.x, e.y, "#ffc93c", 16, 180);
        if (d < 70) hurt(25);
        st.enemies.splice(i, 1);
        continue;
      }
      if (d < e.r + p.r - 2) hurt(e.dmg);
    }

    const bs = st.boss;
    if (bs) {
      bs.flash -= dt;
      const dx = p.x - bs.x, dy = p.y - bs.y, d = Math.hypot(dx, dy) || 1;
      const shoot = (a: number, v = 210, dmg = 16) => st.eBullets.push({ x: bs.x, y: bs.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, dmg, life: 3 });
      if (bs.charge > 0) {
        bs.charge -= dt;
        bs.x += bs.vx * dt;
        bs.y += bs.vy * dt;
        burst(bs.x, bs.y, "#ff7a1a", 2, 60);
      } else {
        bs.x += (dx / d) * bs.spd * dt;
        bs.y += (dy / d) * bs.spd * dt;
      }
      const rage = bs.enraged ? 1.5 : 1;
      bs.shootCd -= dt * rage;
      bs.cdB -= dt * rage;
      if (!bs.enraged && bs.hp < bs.max / 2) {
        bs.enraged = true;
        float(bs.x, bs.y - bs.r - 16, "ENRAGED", "#ff6b7a");
        juice.blink(0.25, "#e5484d");
        jolt(10);
        tone(90, 60, 0.6, "sawtooth", 0.12);
      }
      if (bs.kind === "overmind") {
        // Three spinning arms of shots, and it blinks to a new spot now and then.
        if (bs.shootCd <= 0) {
          bs.shootCd = 0.16;
          for (let k = 0; k < (bs.enraged ? 4 : 3); k++) shoot(st.time * 1.4 + (Math.PI * 2 * k) / (bs.enraged ? 4 : 3), 170, 12);
        }
        if (bs.cdB <= 0) {
          bs.cdB = 5;
          burst(bs.x, bs.y, "#14d8a0", 20, 160);
          bs.x = 80 + rnd() * (W - 160);
          bs.y = 80 + rnd() * (H - 160);
          burst(bs.x, bs.y, "#14d8a0", 20, 160);
          tone(1200, 300, 0.2, "sine", 0.08);
        }
      } else if (bs.kind === "titan") {
        // A ring of shots, and now and then a few minions.
        if (bs.shootCd <= 0) {
          bs.shootCd = 1.6;
          for (let k = 0; k < 8; k++) shoot((Math.PI / 4) * k + st.time);
        }
        if (bs.cdB <= 0) ((bs.cdB = 6), minion(bs.x - 30, bs.y), minion(bs.x + 30, bs.y));
      } else if (bs.kind === "queen") {
        // A spiral of shots and a brood of minions.
        if (bs.shootCd <= 0) ((bs.shootCd = 0.14), shoot(st.time * 3.2, 180, 12), shoot(st.time * 3.2 + Math.PI, 180, 12));
        if (bs.cdB <= 0) {
          bs.cdB = 3;
          for (let k = 0; k < 4; k++) minion(bs.x + Math.cos(k * 1.57) * 50, bs.y + Math.sin(k * 1.57) * 50);
        }
      } else {
        // Warden: an aimed fan, then a charge at you.
        if (bs.shootCd <= 0) {
          bs.shootCd = 1.8;
          for (let k = -2; k <= 2; k++) shoot(Math.atan2(dy, dx) + k * 0.2, 250);
        }
        if (bs.cdB <= 0) {
          bs.cdB = 3.2;
          bs.charge = 0.6;
          bs.vx = (dx / d) * 430;
          bs.vy = (dy / d) * 430;
          float(bs.x, bs.y - bs.r - 10, "!", "#ff7a1a");
        }
      }
      bs.x = Math.max(-60, Math.min(W + 60, bs.x));
      bs.y = Math.max(-60, Math.min(H + 60, bs.y));
      if (d < bs.r + p.r) hurt(24);
      if (bs.hp <= 0) {
        play("chime");
        jolt(16);
        juice.freeze(0.18);
        juice.blink(0.4, "#ffe066");
        [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.18, "triangle", 0.1, i * 0.07));
        burst(bs.x, bs.y, "#ffe066", 50, 260);
        burst(bs.x, bs.y, BOSSES[bs.kind].color, 30, 180);
        st.novas.push({ x: bs.x, y: bs.y, r: 10, maxR: 260, life: 0.4 });
        st.runShards += 15 + st.wave * 5;
        st.kills++;
        float(bs.x, bs.y, `${BOSSES[bs.kind].name.toUpperCase()} DOWN`, "#ffe066");
        medal("boss");
        if (bs.kind !== "titan") medal(bs.kind);
        st.eBullets = [];
        st.boss = null;
      }
    }

    for (let i = st.eBullets.length - 1; i >= 0; i--) {
      const b = st.eBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (Math.hypot(b.x - p.x, b.y - p.y) < p.r + 5) (hurt(b.dmg), st.eBullets.splice(i, 1));
      else if ((b.life -= dt) <= 0) st.eBullets.splice(i, 1);
    }

    const reach = 105 * (1 + meta.magnet * 0.35);
    for (let i = st.gems.length - 1; i >= 0; i--) {
      const gm = st.gems[i];
      const dx = p.x - gm.x, dy = p.y - gm.y, d = Math.hypot(dx, dy);
      if (d < reach) ((gm.x += (dx / Math.max(1, d)) * 380 * dt), (gm.y += (dy / Math.max(1, d)) * 380 * dt));
      if (d < p.r + 8) {
        if (gm.shard) ((st.runShards += 2), tone(1320, 1760, 0.05, "sine", 0.05));
        st.xp += gm.val;
        st.gems.splice(i, 1);
        if (st.xp >= st.nextXp && !over) {
          st.xp -= st.nextXp;
          st.lv++;
          st.nextXp = Math.round(st.nextXp * 1.32);
          draft();
          break;
        }
      }
    }

    st.arcs = st.arcs.filter((a) => (a.life -= dt) > 0);
    st.beams = st.beams.filter((b) => (b.life -= dt) > 0);
    st.novas = st.novas.filter((n) => ((n.life -= dt), (n.r += (n.maxR - n.r) * dt * 12), n.life > 0));
    st.trails = st.trails.filter((t) => (t.life -= dt) > 0);
    st.parts = st.parts.filter((q) => ((q.life -= dt), (q.x += q.vx * dt), (q.y += q.vy * dt), q.life > 0));
    st.texts = st.texts.filter((t) => ((t.life -= dt), (t.y -= 34 * dt), t.life > 0));
    hud();
  }

  /** A dart-shaped ship pointing along `a`, with a flickering thruster. */
  function jet(x: number, y: number, a: number, k: number, color: string, flame = true) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(k, k);
    if (flame) {
      g.fillStyle = "#ffc93c";
      g.beginPath();
      g.moveTo(-10, -4);
      g.lineTo(-20 - rnd() * 6, 0);
      g.lineTo(-10, 4);
      g.fill();
    }
    g.fillStyle = color;
    g.strokeStyle = "#ffffff";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(18, 0);
    g.lineTo(-12, -13);
    g.lineTo(-7, 0);
    g.lineTo(-12, 13);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }

  function draw() {
    const p = st.p;
    juice.begin(g);
    const bg = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, Math.max(W, H) * 0.75);
    bg.addColorStop(0, "#0a1630");
    bg.addColorStop(1, "#03050d");
    g.fillStyle = bg;
    g.fillRect(-20, -20, W + 40, H + 40);
    g.save();
    g.globalCompositeOperation = "lighter";
    for (const n of nebulae) {
      const nx = n.x * W, ny = ((n.y * H + st.time * n.s) % (H + n.r * 2)) - n.r;
      const ng = g.createRadialGradient(nx, ny, 10, nx, ny, n.r);
      ng.addColorStop(0, n.c + "55");
      ng.addColorStop(1, n.c + "00");
      g.fillStyle = ng;
      g.fillRect(nx - n.r, ny - n.r, n.r * 2, n.r * 2);
    }
    g.restore();
    for (const s of st.stars) {
      g.fillStyle = `rgba(190,230,255,${s.a})`;
      const r = Math.max(1, Math.round(s.r));
      g.fillRect(Math.round(s.x), Math.round(s.y), r, r);
    }
    g.strokeStyle = "rgba(63,214,238,.07)";
    g.lineWidth = 1;
    g.beginPath();
    const off = (st.time * 24) % 48;
    for (let x = 0; x < W; x += 48) (g.moveTo(x + 0.5, 0), g.lineTo(x + 0.5, H));
    for (let y = off; y < H; y += 48) (g.moveTo(0, Math.round(y) + 0.5), g.lineTo(W, Math.round(y) + 0.5));
    g.stroke();
    g.lineWidth = 4;
    for (const n of st.novas) {
      g.strokeStyle = `rgba(80,200,250,${Math.min(1, n.life * 3)})`;
      g.beginPath();
      g.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      g.stroke();
    }
    if (st.wep.cryoLv) {
      g.fillStyle = "rgba(150,220,255,.06)";
      g.strokeStyle = "rgba(150,220,255,.25)";
      g.lineWidth = 1;
      g.beginPath();
      g.arc(p.x, p.y, 110 + st.wep.cryoLv * 20, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    for (const hl of st.holes) {
      const hg = g.createRadialGradient(hl.x, hl.y, 4, hl.x, hl.y, hl.r);
      hg.addColorStop(0, "rgba(0,0,0,.95)");
      hg.addColorStop(0.25, "rgba(120,60,220,.6)");
      hg.addColorStop(1, "rgba(120,60,220,0)");
      g.fillStyle = hg;
      g.beginPath();
      g.arc(hl.x, hl.y, hl.r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(200,160,255,.5)";
      g.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.arc(hl.x, hl.y, hl.r * (0.3 + k * 0.2), st.time * 4 + k, st.time * 4 + k + 1.6);
        g.stroke();
      }
    }
    for (const gm of st.gems) {
      const s = gm.shard ? 5 : 4;
      g.fillStyle = gm.shard ? "#ffc93c" : "#3ee0a0";
      g.fillRect(Math.round(gm.x - s), Math.round(gm.y - s), s * 2, s * 2);
    }
    // Enemies: blocks, darts, diamonds and orbs.
    for (const e of st.enemies) {
      const s = Math.round(e.r);
      g.fillStyle = e.flash > 0 ? "#ffffff" : e.color;
      if (e.type === "bomber" && Math.hypot(p.x - e.x, p.y - e.y) < 120 && Math.floor(st.time * 12) % 2) g.fillStyle = "#ff3b3b";
      if (e.elite) {
        g.save();
        g.strokeStyle = "#ffd84a";
        g.lineWidth = 2;
        g.globalAlpha = 0.6 + Math.sin(st.time * 8) * 0.3;
        g.beginPath();
        g.arc(e.x, e.y, s * 1.6, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      if (e.type === "phantom") g.globalAlpha = 0.55 + Math.sin(st.time * 6 + e.x) * 0.3;
      if (e.type === "drone" || e.type === "tank") g.fillRect(Math.round(e.x - s), Math.round(e.y - s), s * 2, s * 2);
      else if (e.type === "charger") {
        const a = Math.atan2(p.y - e.y, p.x - e.x);
        g.save();
        g.translate(e.x, e.y);
        g.rotate(a);
        g.beginPath();
        g.moveTo(s * 1.3, 0);
        g.lineTo(-s, -s * 0.9);
        g.lineTo(-s * 0.5, 0);
        g.lineTo(-s, s * 0.9);
        g.fill();
        g.restore();
        continue;
      }
      else if (e.type === "splitter") {
        g.beginPath();
        g.moveTo(e.x, e.y - s * 1.2);
        g.lineTo(e.x + s * 1.2, e.y);
        g.lineTo(e.x, e.y + s * 1.2);
        g.lineTo(e.x - s * 1.2, e.y);
        g.fill();
      } else {
        g.beginPath();
        g.arc(e.x, e.y, s, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#050a16";
      g.fillRect(Math.round(e.x - s * 0.5), Math.round(e.y - s * 0.3), Math.max(2, s * 0.3), Math.max(2, s * 0.3));
      g.fillRect(Math.round(e.x + s * 0.2), Math.round(e.y - s * 0.3), Math.max(2, s * 0.3), Math.max(2, s * 0.3));
      g.globalAlpha = 1;
    }
    if (st.boss) {
      const b = st.boss;
      g.save();
      g.globalCompositeOperation = "lighter";
      const aura = g.createRadialGradient(b.x, b.y, b.r * 0.5, b.x, b.y, b.r * 2.2);
      aura.addColorStop(0, (b.enraged ? "#e5484d" : BOSSES[b.kind].color) + "66");
      aura.addColorStop(1, "#00000000");
      g.fillStyle = aura;
      g.fillRect(b.x - b.r * 2.2, b.y - b.r * 2.2, b.r * 4.4, b.r * 4.4);
      g.restore();
      g.fillStyle = b.flash > 0 ? "#ffffff" : BOSSES[b.kind].color;
      g.strokeStyle = b.enraged ? "#ff6b7a" : "#ffd0d6";
      g.lineWidth = 3;
      g.beginPath();
      if (b.kind === "titan") g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      else if (b.kind === "warden") g.rect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      else if (b.kind === "overmind") for (let k = 0; k < 16; k++) g.lineTo(b.x + Math.cos(k * 0.3927 - st.time) * b.r * (k % 2 ? 0.72 : 1), b.y + Math.sin(k * 0.3927 - st.time) * b.r * (k % 2 ? 0.72 : 1));
      else for (let k = 0; k < 6; k++) g.lineTo(b.x + Math.cos(k * 1.047 + st.time) * b.r, b.y + Math.sin(k * 1.047 + st.time) * b.r);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = "#ffe066";
      g.fillRect(Math.round(b.x - 16), Math.round(b.y - 10), 10, 10);
      g.fillRect(Math.round(b.x + 6), Math.round(b.y - 10), 10, 10);
    }
    g.strokeStyle = "#ffe066";
    g.lineWidth = 2.5;
    for (const a of st.arcs) {
      g.beginPath();
      g.moveTo(a.x1, a.y1);
      g.lineTo((a.x1 + a.x2) / 2 + (rnd() - 0.5) * 16, (a.y1 + a.y2) / 2 + (rnd() - 0.5) * 16);
      g.lineTo(a.x2, a.y2);
      g.stroke();
    }
    for (const m of st.mines) {
      g.fillStyle = m.arm > 0 ? "#7d8590" : Math.floor(st.time * 4) % 2 ? "#ffc93c" : "#ff7a1a";
      g.fillRect(Math.round(m.x - 5), Math.round(m.y - 5), 10, 10);
    }
    for (const b of st.beams) {
      g.globalAlpha = Math.min(1, b.life * 6);
      g.strokeStyle = "#9ff3ff";
      g.lineWidth = b.w;
      g.beginPath();
      g.moveTo(b.x1, b.y1);
      g.lineTo(b.x2, b.y2);
      g.stroke();
      g.strokeStyle = "#ffffff";
      g.lineWidth = Math.max(2, b.w / 3);
      g.stroke();
    }
    g.globalAlpha = 1;
    for (const hp of helpers()) jet(hp.x, hp.y, p.angle, 0.5, "#9fe870");
    // Neon: a soft glow under every shot.
    g.save();
    g.globalCompositeOperation = "lighter";
    for (const b of st.bullets) {
      g.fillStyle = b.color + "40";
      g.fillRect(Math.round(b.x - 7), Math.round(b.y - 7), 14, 14);
    }
    for (const b of st.eBullets) {
      g.fillStyle = "#e879f940";
      g.fillRect(Math.round(b.x - 9), Math.round(b.y - 9), 18, 18);
    }
    g.restore();
    for (const b of st.bullets) {
      g.fillStyle = b.color;
      g.fillRect(Math.round(b.x - 3), Math.round(b.y - 3), 6, 6);
    }
    g.fillStyle = "#e879f9";
    for (const b of st.eBullets) g.fillRect(Math.round(b.x - 4), Math.round(b.y - 4), 8, 8);
    if (st.wep.bladesLv) {
      const n = st.wep.bladesLv + 1;
      g.fillStyle = "#e879f9";
      for (let i = 0; i < n; i++) {
        const ang = st.time * 4.8 + ((Math.PI * 2) / n) * i;
        g.fillRect(Math.round(p.x + Math.cos(ang) * 64 - 6), Math.round(p.y + Math.sin(ang) * 64 - 6), 12, 12);
      }
    }
    for (const t of st.trails) {
      g.globalAlpha = Math.min(1, t.life * 2.5) * 0.5;
      jet(t.x, t.y, p.angle, 1, ship().color, false);
    }
    g.globalAlpha = 1;
    const blink = p.invuln > 0 && Math.floor(st.time * 22) % 2 === 0;
    jet(p.x, p.y, p.angle, 1, blink ? "#ffffff" : ship().color);
    for (const q of st.parts) {
      g.globalAlpha = Math.max(0, q.life * 2);
      g.fillStyle = q.color;
      g.fillRect(Math.round(q.x - q.r), Math.round(q.y - q.r), Math.round(q.r * 2), Math.round(q.r * 2));
    }
    g.globalAlpha = 1;
    g.textAlign = "center";
    g.font = "800 12px system-ui, sans-serif";
    for (const t of st.texts) {
      g.globalAlpha = Math.min(1, t.life);
      g.fillStyle = t.color;
      g.fillText(t.text, t.x, t.y);
    }
    g.globalAlpha = 1;
    if (st.boss) {
      const b = st.boss, bw = Math.min(380, W * 0.6), bx = (W - bw) / 2;
      g.fillStyle = "rgba(8,16,28,.8)";
      g.fillRect(bx - 12, 10, bw + 24, 40);
      g.font = "700 13px system-ui, sans-serif";
      g.textAlign = "left";
      g.fillStyle = "#ffb3bd";
      g.fillText(b.name, bx, 27);
      g.textAlign = "right";
      g.fillText(String(Math.max(0, Math.ceil(b.hp))), bx + bw, 27);
      g.fillStyle = "#1a2433";
      g.fillRect(bx, 34, bw, 8);
      g.fillStyle = "#e5484d";
      g.fillRect(bx, 34, bw * Math.max(0, b.hp / b.max), 8);
    }
    g.textAlign = "left";
    g.font = "600 13px system-ui, sans-serif";
    g.fillStyle = p.dashCd <= 0 ? "#3fd6ee" : "#7d8590";
    g.fillText(p.dashCd <= 0 ? "Dash ready (Space)" : `Dash ${p.dashCd.toFixed(1)}s`, 14, H - 14);
    const w = st.wep;
    const load = ([["Pulse", w.pulseLv], ["Blades", w.bladesLv], ["Lightning", w.lightLv], ["Missiles", w.missileLv], ["EMP", w.novaLv], ["Laser", w.laserLv], ["Mines", w.mineLv], ["Helpers", w.helperLv], ["Repair", w.regenLv], ["Cryo", w.cryoLv], ["Singularity", w.singLv]] as const)
      .filter(([, lv]) => lv)
      .map(([n, lv]) => `${n} ${lv}`)
      .join(" · ");
    g.textAlign = "right";
    g.fillStyle = "#9fb3c8";
    g.fillText(load, W - 14, H - 14);
    g.textAlign = "left";
    if (!started) {
      g.fillStyle = "rgba(4,8,18,.6)";
      g.fillRect(-20, -20, W + 40, H + 40);
      g.textAlign = "center";
      g.fillStyle = "#ffffff";
      g.font = "900 44px system-ui, sans-serif";
      g.fillText("Cyber Swarm", W / 2, H / 2 - 10);
      g.font = "600 16px system-ui, sans-serif";
      g.fillStyle = "#9fe8f6";
      g.fillText("Click to start", W / 2, H / 2 + 24);
      if (best.time) {
        g.font = "500 13px system-ui, sans-serif";
        g.fillStyle = "#9fb3c8";
        g.fillText(`Longest run ${Math.floor(best.time / 60)}:${String(best.time % 60).padStart(2, "0")} · furthest wave ${best.wave}`, W / 2, H / 2 + 52);
      }
    } else if (paused && !document.querySelector(".modal-backdrop")) {
      g.fillStyle = "rgba(4,8,18,.6)";
      g.fillRect(-20, -20, W + 40, H + 40);
      g.textAlign = "center";
      g.fillStyle = "#ffffff";
      g.font = "900 40px system-ui, sans-serif";
      g.fillText("Paused", W / 2, H / 2 - 10);
      g.font = "600 16px system-ui, sans-serif";
      g.fillStyle = "#9fe8f6";
      g.fillText("Press Esc or P to carry on", W / 2, H / 2 + 24);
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
    if (!started) return void ((started = true), reset());
    canvas.setPointerCapture(e.pointerId);
    mouse.down = true;
  });
  const up = () => (mouse.down = false);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("keydown", (e) => {
    if (isPauseKey(e) && started && !over && !e.repeat && !document.querySelector(".modal-backdrop")) {
      e.preventDefault();
      paused = !paused;
      mouse.down = false;
      return;
    }
    if (/^(Arrow|Key[WASD]$|Space$|ShiftLeft$)/.test(e.code)) e.preventDefault();
    keys[e.code] = true;
    if ((e.code === "Space" || e.code === "ShiftLeft") && !e.repeat) dash();
  });
  canvas.addEventListener("keyup", (e) => (keys[e.code] = false));
  canvas.addEventListener("blur", () => {
    for (const k in keys) keys[k] = false;
    mouse.down = false;
  });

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
    if (!over) for (const s of st.stars) if ((s.y += s.s * dt) > H) ((s.y = -4), (s.x = rnd() * W));
    update(juice.step(dt));
    draw();
    canvas.dataset.state = !started ? "ready" : over ? "over" : paused ? "paused" : "playing";
    canvas.dataset.boss = st.boss ? `${st.boss.kind} ${Math.ceil(st.boss.hp)}` : "";
    canvas.dataset.time = String(Math.floor(st.time));
  };
  requestAnimationFrame(frame);
  hud();

  return h(
    "div",
    { class: "fish-page" },
    h(
      "div",
      { class: "fish-head" },
      h("h1", {}, "Cyber Swarm ", h("span", { class: "badge beta" }, "Beta"), waveEl),
      h(
        "div",
        { class: "fish-head-right" },
        h("span", { class: "hunt-o2" }, h("span", { class: "small" }, "HP"), h("div", { class: "hunt-o2-bar" }, hpFill), hpVal),
        lvEl,
        statsEl,
        h("button", { type: "button", onclick: () => void ships() }, "Ships"),
        h("button", { type: "button", onclick: () => {
          const was = paused;
          paused = true;
          mouse.down = false;
          void showMedals("swarm", MEDALS).then(() => ((paused = was), canvas.focus()));
        } }, "Medals"),
        h("button", { type: "button", class: "primary", onclick: () => void shop() }, "Core shop"),
      ),
    ),
    h("p", { class: "muted small fish-help" }, "WASD or arrows to move (or hold the mouse) · weapons fire on their own · Space to dash · Esc or P to pause · pick a module at each level up · gold-ringed elites drop extra shards."),
    canvas,
  );
}
