// Fishing (Beta): a small pixel-art fishing game in its own tab.
//
// Hold to cast (longer = further), move the hook with the mouse or ↑ ↓,
// strike when a fish bites ("!"), then hold to reel in: ease off when the
// line gets tight or it snaps. Runs only while its tab is in front.
// The sky follows this PC's clock, and now and then it rains.
import { kapi } from "./companion";
import { FISH_SPECS, fightStep, isFullMoon, moonPhase, pickKind, points, record, rollWeight, streakBonus, type Book, type BookKey, type Fight, type FishKind } from "./fishlogic";
import { FISH, GOLD, paintFish } from "./screensaver";
import { isRoyal } from "./kapistate";
import { decorativeMotionAllowed } from "./motion";
import { play } from "./sound";
import { h, modal } from "./ui";

type State = "ready" | "charging" | "flying" | "waiting" | "bite" | "reeling" | "result";

interface Swimmer {
  kind: FishKind;
  kg: number;
  x: number;
  y: number;
  dir: 1 | -1;
  speed: number;
  wag: number;
  /** Seconds until it may be interested in the hook again. */
  calm: number;
  mode: "swim" | "approach" | "nibble" | "flee";
  timer: number;
  /** The 1-in-10,000 crowned siakap. */
  crown: boolean;
  /** Only around midnight. */
  ghost: boolean;
}

const PALETTES: Record<FishKind, Record<string, string> | null> = {
  siakap: null,
  golden: GOLD,
  tilapia: { B: "#55705a", S: "#9db59c", L: "#d7e3cf", F: "#6b8a6b", T: "#7a9878", E: "#e05a47", P: "#1b1b1b" },
  keli: { B: "#2f2b29", S: "#4b4440", L: "#8b7f75", F: "#3a3431", T: "#3a3431", E: "#d9c36a", P: "#111111" },
  kembung: { B: "#2c5b8f", S: "#7fb0d8", L: "#e8f1f8", F: "#3d6fa3", T: "#3d6fa3", E: "#f1c40f", P: "#111111" },
  giant: { B: "#2e3a46", S: "#6f7f8f", L: "#c9d3dc", F: "#3a4856", T: "#3a4856", E: "#e5484d", P: "#111111" },
  boot: null,
  chest: null,
};
const GHOST = { B: "#cfe6f0", S: "#e9f6fb", L: "#ffffff", F: "#bcdbe8", T: "#bcdbe8", E: "#6fd3ff", P: "#0b2a3a" };
const SCALE: Record<FishKind, number> = { siakap: 1, golden: 1.15, tilapia: 0.7, keli: 0.85, kembung: 0.6, boot: 1, giant: 2.3, chest: 1 };
const BOOT = ["..BBBB....", "..BBBB....", "..BBBB....", "..BBBBBBB.", ".BBBBBBBBB", "SSSSSSSSSS"];
const BOOT_C = { B: "#4a3a2a", S: "#2a2a2a" };
const CHEST = ["..CCCCCC..", ".CGGGGGGC.", "CCCCYYCCCC", "CGGGYYGGGC", "CGGGGGGGGC", "CCCCCCCCCC"];
const CHEST_C = { C: "#5a3a1e", G: "#8a5a2e", Y: "#f5c542" };
const DUYUNG = ["...HH.....", "..HSSH....", "..HSSH....", "...SS.....", "..SSSS....", "...TTTT...", "....TTTT..", ".....TTT.T", "......TTT."];
const DUYUNG_C = { H: "#0a1020", S: "#0a1020", T: "#0a1020" };

/** Draw a sprite from rows of letters; "." is empty. */
function sprite(g: CanvasRenderingContext2D, rows: string[], colours: Record<string, string>, x: number, y: number, s: number) {
  rows.forEach((row, ry) => [...row].forEach((c, rx) => c !== "." && ((g.fillStyle = colours[c]), g.fillRect(x + rx * s, y + ry * s, s, s))));
}

// Sky colours through the day: [hour, sky top, sky horizon, sea top, sea floor].
const SKY: [number, string, string, string, string][] = [
  [0, "#070b18", "#18223c", "#103446", "#030d14"],
  [5, "#141a34", "#3a3458", "#163a4c", "#05141c"],
  [6.5, "#3a4f80", "#f0a070", "#2a6680", "#08202c"],
  [8, "#3f7fc0", "#a8d4f0", "#2a7a96", "#0a2a38"],
  [16.5, "#3f7fc0", "#a8d4f0", "#2a7a96", "#0a2a38"],
  [18.5, "#3a3a70", "#f08050", "#2a5a76", "#08202c"],
  [20, "#0e1430", "#243358", "#163e52", "#05141c"],
  [24, "#070b18", "#18223c", "#103446", "#030d14"],
];
function mix(a: string, b: string, t: number): string {
  const p = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, "0")).join("");
}
function skyAt(hour: number): string[] {
  const i = SKY.findIndex((k) => k[0] > hour) - 1;
  const [a, b] = [SKY[Math.max(0, i)], SKY[Math.max(1, i + 1)]];
  const t = (hour - a[0]) / (b[0] - a[0]);
  return [1, 2, 3, 4].map((k) => mix(a[k] as string, b[k] as string, t));
}
/** 1 at night, 0 by day, in between at dawn and dusk. */
const nightness = (hr: number) => (hr >= 20 || hr < 5 ? 1 : hr >= 8 && hr < 16.5 ? 0 : hr < 8 ? (8 - hr) / 3 : (hr - 16.5) / 3.5);

const BEST_KEY = "siakap.fishing.best";
const BOOK_KEY = "siakap.fishing.book";
type Best = { score: number; kg: number; name: string; streak?: number };
function load<T>(key: string, ok: (v: any) => boolean, empty: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    if (v && ok(v)) return v;
  } catch {
    /* storage unavailable */
  }
  return empty;
}
function save(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage unavailable */
  }
}

const SHADOW = { B: "#232c38", S: "#232c38", L: "#2b3542", F: "#232c38", T: "#232c38", E: "#2b3542", P: "#2b3542", C: "#232c38", G: "#2b3542", Y: "#2b3542" };
/** A small picture of a kind for the book; a dark shape until it has been caught. */
function bookArt(key: BookKey, caught: boolean): HTMLCanvasElement {
  const s = 3;
  const cv = h("canvas", { class: "fish-book-art", "aria-hidden": "true" }) as HTMLCanvasElement;
  cv.width = FISH[0].length * s + 4;
  cv.height = (FISH.length + 3) * s;
  const g = cv.getContext("2d")!;
  if (key === "boot") sprite(g, BOOT, caught ? BOOT_C : SHADOW, 14, 6, s);
  else if (key === "chest") sprite(g, CHEST, caught ? CHEST_C : SHADOW, 14, 6, s);
  else {
    const pal = !caught ? SHADOW : key === "ghost" ? GHOST : key === "royal" ? undefined : (PALETTES[key] ?? undefined);
    paintFish(g, 2, 3 * s, s, 1, null, 0, pal, key === "royal");
  }
  return cv;
}

const NAMES: Partial<Record<BookKey, string>> = { royal: "Royal siakap", ghost: "Ikan hantu" };
function openBook(book: Book, best: Best) {
  const kinds = Object.keys(FISH_SPECS) as FishKind[];
  // The secret pages only show once found.
  const keys: BookKey[] = [...kinds, ...(["royal", "ghost"] as const).filter((k) => book[k])];
  const found = kinds.filter((k) => book[k]).length;
  void modal<void>(
    "Fish book",
    (close) => {
      const ok = h("button", { class: "primary", onclick: () => close() }, "Close");
      const rows = keys.map((k) => {
        const p = book[k];
        return h(
          "div",
          { class: `fish-book-row${p ? "" : " unknown"}` },
          bookArt(k, !!p),
          h("div", {}, h("div", { class: "fish-book-name" }, p ? (NAMES[k] ?? FISH_SPECS[k as FishKind].name) : "???"), h("div", { class: "muted small" }, p ? `Caught ${p.n} · biggest ${p.bestKg} kg · first on ${p.first}` : "Not caught yet")),
        );
      });
      return {
        body: h("div", { class: "fish-book" }, h("p", { class: "muted small" }, `${found} of ${kinds.length} found${best.streak ? ` · longest streak ${best.streak}` : ""}`), ...rows),
        actions: [ok],
        focus: ok,
      };
    },
    { dismissValue: undefined },
  );
}

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; s: number; grav: number }

export function buildFishing(accent: () => string): HTMLElement {
  const canvas = h("canvas", { class: "fish-canvas", role: "img", "aria-label": "Fishing game", tabindex: 0 }) as HTMLCanvasElement;
  const status = h("div", { class: "fish-status", "aria-live": "polite" }, "Hold the mouse button (or Space) to cast.");
  const scoreEl = h("span", { class: "fish-score mono" });
  const log = h("div", { class: "fish-log small" });
  const g = canvas.getContext("2d")!;
  const rng = Math.random;

  let best = load<Best>(BEST_KEY, (v) => typeof v.score === "number", { score: 0, kg: 0, name: "" });
  const book = load<Book>(BOOK_KEY, (v) => typeof v === "object", {});
  let score = 0;
  let streak = 0;
  let state: State = "ready";
  let power = 0;
  let powerDir = 1;
  let holding = false;
  let hook = { x: 0, y: 0, tx: 0, ty: 0, depth: 0.5 };
  let fish: Swimmer[] = [];
  let hooked: Swimmer | null = null;
  let fight: Fight | null = null;
  let resultUntil = 0;
  let W = 0, H = 0, px = 3;
  const bubbles: { x: number; y: number; v: number }[] = [];

  // Juice: particles, score pop-ups, a big banner, screen shake and the leap out of the water.
  const parts: Particle[] = [];
  const pops: { x: number; y: number; text: string; life: number; col: string }[] = [];
  let banner: { text: string; sub: string; life: number; col: string } | null = null;
  let shake = 0;
  let leap: { sw: Swimmer; x: number; y: number; vx: number; vy: number; t: number } | null = null;
  let perfect = false;
  // Weather and sky.
  const rain = rng() < 0.25;
  let flash = 0;
  const stars = Array.from({ length: 50 }, () => ({ x: rng(), y: rng(), p: rng() * 6 }));
  // Small secrets.
  let skyClicks = 0;
  let skyBody = { x: 0, y: 0, r: 0 };
  let shower = 0;
  let rainbow = 0;
  const meteors: { x: number; y: number; life: number }[] = [];
  let duyung: { x: number; t: number } | null = null;
  let duyungDone = false;
  let played = 0;
  let boots = 0;

  const surface = () => H * 0.3;
  const bottom = () => H - px * 6;
  const rod = () => ({ x: W * 0.12, y: surface() - px * 22 });
  const depthY = (d: number) => surface() + 12 + d * (bottom() - surface() - 24);
  const hourNow = () => {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  };

  const setStatus = (t: string) => {
    if (status.textContent !== t) status.textContent = t;
  };
  const showScore = () => {
    scoreEl.textContent = `Score ${score}${streak > 1 ? ` · Streak ${streak} (×${streakBonus(streak)})` : ""} · Best ${best.score}${best.kg ? ` · Biggest ${best.name} ${best.kg} kg` : ""}`;
  };
  showScore();

  const splash = (x: number, y: number, n: number, col = "#cfe9ff", up = 220) => {
    for (let i = 0; i < n; i++) parts.push({ x, y, vx: (rng() - 0.5) * 160, vy: -up * (0.4 + rng() * 0.6), life: 0, max: 0.5 + rng() * 0.6, col, s: px * (0.6 + rng() * 0.8), grav: 520 });
  };
  const sparkle = (x: number, y: number, n: number, col: string) => {
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, v = 60 + rng() * 180;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.6 + rng() * 0.7, col, s: px * (0.5 + rng() * 0.7), grav: 60 });
    }
  };
  const shout = (text: string, sub = "", col = "#ffd166") => (banner = { text, sub, life: 0, col });
  const jolt = (n: number) => {
    if (decorativeMotionAllowed()) shake = Math.max(shake, n);
  };

  function spawn(initial = false): Swimmer {
    const kind = pickKind(rng);
    const s = FISH_SPECS[kind];
    const dir: 1 | -1 = rng() < 0.5 ? 1 : -1;
    const d = s.depth[0] + (s.depth[1] - s.depth[0]) * rng();
    const sw: Swimmer = {
      kind,
      kg: rollWeight(kind, rng),
      x: initial ? W * (0.25 + 0.7 * rng()) : dir === 1 ? -80 * SCALE[kind] : W + 80,
      y: depthY(d),
      dir,
      speed: s.speed * W * (0.7 + 0.6 * rng()),
      wag: rng() * 6,
      calm: 1 + rng() * 3,
      mode: "swim",
      timer: 0,
      crown: kind === "siakap" && isRoyal(rng()),
      ghost: new Date().getHours() === 0 && ["siakap", "tilapia", "keli", "kembung"].includes(kind) && rng() < 0.08,
    };
    if (kind === "giant" && !initial) {
      shout("SOMETHING BIG...", "is moving down there", "#ff7b72");
      jolt(5);
    }
    return sw;
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    W = Math.max(320, Math.round(r.width));
    H = Math.max(240, Math.round(r.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    px = Math.max(2, Math.round(H / 170));
    if (!fish.length) fish = Array.from({ length: 9 }, () => spawn(true));
    if (state === "ready") resetHook();
  }
  function resetHook() {
    const r = rod();
    hook = { x: r.x + px * 10, y: r.y, tx: r.x + px * 10, ty: r.y, depth: hook.depth || 0.5 };
  }

  // ---- input
  const press = () => {
    canvas.focus();
    holding = true;
    if (state === "ready") {
      state = "charging";
      power = 0;
      powerDir = 1;
    } else if (state === "bite" && hooked) {
      // Struck in time: the fight starts.
      play("click");
      jolt(3);
      splash(hook.x, surface(), 10);
      const spec = FISH_SPECS[hooked.kind];
      fight = { distance: hook.x - rod().x, maxLine: W * 1.1, tension: 0.15, strength: spec.strength, surge: 0 };
      state = "reeling";
    } else if (state === "waiting") {
      // Too early: anything nibbling swims off.
      for (const f of fish) if (f.mode === "nibble" || f.mode === "approach") ((f.mode = "flee"), (f.calm = 4));
    } else if (state === "result" && performance.now() > resultUntil) {
      state = "ready";
      resetHook();
    }
  };
  const release = () => {
    holding = false;
    if (state === "charging") {
      state = "flying";
      play("click");
      const r = rod();
      perfect = power >= 0.96;
      if (perfect) {
        shout("PERFECT CAST", "points ×1.5 on this one", "#7ee787");
        sparkle(r.x + px * 10, r.y, 18, "#7ee787");
      }
      hook.tx = r.x + px * 14 + power * (W * 0.82 - r.x);
      hook.ty = depthY(hook.depth);
    }
  };
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    // Clicking the sun or the moon a few times...
    if ((state === "ready" || state === "waiting") && Math.hypot(x - skyBody.x, y - skyBody.y) < skyBody.r + 6) {
      if (++skyClicks >= 5) {
        skyClicks = 0;
        play("chime");
        if (nightness(hourNow()) > 0.5) ((shower = 10), setStatus("Make a wish."));
        else ((rainbow = 14), setStatus("Pelangi."));
      }
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    press();
  });
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    canvas.style.cursor = Math.hypot(x - skyBody.x, y - skyBody.y) < skyBody.r + 6 ? "pointer" : "";
    if (state !== "waiting" && state !== "flying") return;
    hook.depth = Math.min(1, Math.max(0, (y - surface() - 12) / (bottom() - surface() - 24)));
  });
  canvas.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) press();
    } else if (e.key === "ArrowUp" || e.key === "w") (e.preventDefault(), (hook.depth = Math.max(0, hook.depth - 0.08)));
    else if (e.key === "ArrowDown" || e.key === "s") (e.preventDefault(), (hook.depth = Math.min(1, hook.depth + 0.08)));
    else if (e.key === "Escape" && state !== "ready") {
      e.preventDefault();
      if (state === "reeling") setStatus(lose("Reeled in empty."));
      ((state = "ready"), (hooked = null), (fight = null), (perfect = false), resetHook());
    }
  });
  canvas.addEventListener("keyup", (e) => {
    if (e.key === " " || e.key === "Enter") (e.preventDefault(), release());
  });

  function finish(text: string, kind: "ok" | "fail") {
    if (kind === "fail") text = lose(text);
    state = "result";
    resultUntil = performance.now() + 700;
    perfect = false;
    play(kind === "ok" ? "chime" : "fail");
    setStatus(`${text} Click or press Space to cast again.`);
    if (hooked) {
      hooked.mode = "flee";
      hooked.calm = 6;
      if (kind === "ok") fish = fish.filter((f) => f !== hooked).concat(spawn());
    }
    hooked = null;
    fight = null;
  }

  /** A lost fish ends the streak. */
  function lose(text: string): string {
    const had = streak;
    streak = 0;
    showScore();
    return had > 1 ? `${text} Streak of ${had} over.` : text;
  }

  function landed(sw: Swimmer) {
    const spec = FISH_SPECS[sw.kind];
    // A boot or a chest keeps the streak going but doesn't add to it.
    if (spec.perKg && sw.kind !== "chest") streak++;
    const pts = Math.round(points(sw.kind, sw.kg) * (sw.crown ? 10 : 1) * (sw.ghost ? 5 : 1) * streakBonus(streak) * (perfect ? 1.5 : 1));
    score += pts;
    const key: BookKey = sw.crown ? "royal" : sw.ghost ? "ghost" : sw.kind;
    const name = NAMES[key] ?? spec.name;
    const page = record(book, key, sw.kg, new Date().toLocaleDateString("en-CA"));
    save(BOOK_KEY, book);
    const line = sw.kind === "boot" ? "An old boot. No points, but well reeled." : `${name}, ${sw.kg} kg: ${pts} points.`;
    log.prepend(h("div", {}, sw.crown ? `♛ ${line}` : sw.kind === "golden" || sw.kind === "giant" ? `★ ${line}` : line));
    while (log.childElementCount > 6) log.lastElementChild?.remove();
    if (sw.kind !== "boot" && sw.kind !== "chest" && sw.kg > best.kg) best = { ...best, kg: sw.kg, name };
    if (score > best.score) best = { ...best, score };
    if (streak > (best.streak ?? 0)) best = { ...best, streak };
    save(BEST_KEY, best);
    showScore();
    kapi({ e: "catch", kind: sw.crown ? "royal" : sw.ghost ? "ghost" : sw.kind, points: pts });
    // The fish leaps out of the water towards the jetty.
    leap = { sw, x: sw.x, y: surface() - px * 4, vx: (rod().x - sw.x) * 0.9, vy: -340 - rng() * 60, t: 0 };
    splash(sw.x + 10 * px, surface(), 22);
    if (pts) pops.push({ x: sw.x + 10 * px, y: surface() - px * 10, text: `+${pts}`, life: 0, col: sw.kind === "golden" || sw.crown ? "#ffd166" : "#ffffff" });
    if (sw.kind === "boot" && ++boots === 2) shout("A MATCHING PAIR", "Fashion.", "#d2a8ff");
    else if (sw.crown) shout("ROYAL SIAKAP", "One in ten thousand", "#ffd166");
    else if (sw.ghost) shout("IKAN HANTU", "...it's see-through", "#9fe4ff");
    else if (sw.kind === "giant") shout("SIAKAP GERGASI!", `${sw.kg} kg monster`, "#ff7b72");
    else if (sw.kind === "chest") shout("TREASURE!", `${pts} points of old gold`, "#ffd166");
    else if (page.isNew) shout("NEW FISH!", `${name} is in your book`, "#7ee787");
    else if (page.isRecord) shout("NEW RECORD!", `${name}, ${sw.kg} kg`, "#7ee787");
    else if (streak > 1) shout(`STREAK ×${streak}`, `+${Math.round((streakBonus(streak) - 1) * 100)}% points`, "#79c0ff");
    if (sw.kind === "golden" || sw.crown || sw.kind === "chest" || sw.kind === "giant") jolt(6);
    const text = sw.crown ? `♛ A royal siakap! ${sw.kg} kg, ${pts} points!` : sw.kind === "golden" ? `★ A golden siakap! ${sw.kg} kg, ${pts} points!` : `Caught: ${line}`;
    finish(text + (page.isNew ? " New in your fish book!" : page.isRecord ? " A new record for your book!" : ""), "ok");
  }

  // ---- update
  function update(dt: number) {
    const t = performance.now() / 1000;
    played += dt;
    const night = nightness(hourNow());
    for (const f of fish) {
      f.wag = Math.sin(t * 8 + f.x * 0.05);
      f.calm = Math.max(0, f.calm - dt);
      if (f === hooked) continue;
      const spec = FISH_SPECS[f.kind];
      if (f.mode === "flee") {
        f.x += f.dir * spec.speed * W * 3 * dt;
        if (f.calm <= 0) f.mode = "swim";
      } else if (f.mode === "approach" || f.mode === "nibble") {
        const dx = hook.x - (f.x + (f.dir === 1 ? 20 * px * SCALE[f.kind] : 0));
        const dy = hook.y - (f.y + 5 * px * SCALE[f.kind]);
        if (f.mode === "approach") {
          // The facing is set once when it turns towards the hook; flipping it
          // here would move its mouth to the other end and it would never arrive.
          f.x += Math.sign(dx) * Math.min(Math.abs(dx), spec.speed * W * 1.6 * dt + 10 * dt);
          f.y += Math.sign(dy) * Math.min(Math.abs(dy), 40 * dt);
          if (Math.abs(dx) < 6 && Math.abs(dy) < 8) ((f.mode = "nibble"), (f.timer = 0.6 + rng() * 1.4));
        } else {
          f.timer -= dt;
          if (f.timer <= 0 && state === "waiting") {
            state = "bite";
            hooked = f;
            f.timer = 0.9; // the strike window
            play("enter");
            jolt(2);
            splash(hook.x, surface(), 4);
          }
        }
      } else {
        f.x += f.dir * spec.speed * W * dt;
        if (f.x < -140 * SCALE[f.kind] || f.x > W + 140) Object.assign(f, spawn());
        // Interested in a hook close by?
        if (state === "waiting" && !hooked && f.calm <= 0 && Math.abs(f.x - hook.x) < W * 0.25 && Math.abs(f.y - hook.y) < H * 0.22) {
          const turn = () => {
            f.mode = "approach";
            f.dir = hook.x >= f.x + 10 * px * SCALE[f.kind] ? 1 : -1;
          };
          const busy = fish.some((o) => o.mode === "approach" || o.mode === "nibble");
          // Fish bite more in the rain.
          const keen = (spec.speed ? 0.55 : 0.15) * (rain ? 1.5 : 1);
          if (!busy && rng() < keen * dt) turn();
        }
      }
    }
    if (rng() < 2 * dt) bubbles.push({ x: rng() * W, y: bottom(), v: 20 + rng() * 30 });
    for (const b of bubbles) b.y -= b.v * dt;
    while (bubbles.length && bubbles[0].y < surface()) bubbles.shift();
    // Effects.
    for (const p of parts) ((p.life += dt), (p.x += p.vx * dt), (p.y += p.vy * dt), (p.vy += p.grav * dt));
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life > parts[i].max) parts.splice(i, 1);
    for (const p of pops) ((p.life += dt), (p.y -= 40 * dt));
    while (pops.length && pops[0].life > 1.4) pops.shift();
    if (banner && (banner.life += dt) > 2.2) banner = null;
    shake = Math.max(0, shake - dt * 18);
    flash = Math.max(0, flash - dt * 2.5);
    if (rain && rng() < 0.004) ((flash = 1), jolt(2));
    if (rain && rng() < 30 * dt) parts.push({ x: rng() * W, y: surface(), vx: 0, vy: -30, life: 0, max: 0.25, col: "rgba(220,240,255,.5)", s: px * 0.8, grav: 200 });
    if (leap) {
      leap.t += dt;
      leap.x += leap.vx * dt;
      leap.y += leap.vy * dt;
      leap.vy += 700 * dt;
      if (leap.t > 0.2 && leap.y > surface() + px * 4) ((leap = null), splash(rod().x + px * 6, surface(), 8));
      else if (leap.t > 1.6) leap = null;
      else if (leap.sw.kind === "golden" || leap.sw.crown) sparkle(leap.x + 10 * px, leap.y + 4 * px, 1, "#ffd166");
    }
    shower = Math.max(0, shower - dt);
    rainbow = Math.max(0, rainbow - dt);
    if (shower && rng() < 6 * dt) meteors.push({ x: W * (0.2 + rng()), y: rng() * surface() * 0.4, life: 0 });
    for (const m of meteors) ((m.life += dt), (m.x -= 420 * dt), (m.y += 180 * dt));
    while (meteors.length && meteors[0].life > 1) meteors.shift();
    // On a full moon, late at night, something leaps far out on the water. Once.
    if (!duyung && !duyungDone && played > 20 && night > 0.8 && isFullMoon() && rng() < 0.03 * dt) ((duyung = { x: W * (0.3 + rng() * 0.3), t: 0 }), (duyungDone = true));
    if (duyung && (duyung.t += dt) > 2.4) {
      duyung = null;
      if (state === "waiting") setStatus("...was that a duyung?");
    }

    const r = rod();
    switch (state) {
      case "ready":
        setStatus(rain ? "Hold to cast. It's raining: the fish are hungry." : "Hold the mouse button (or Space) to cast. Longer = further.");
        break;
      case "charging":
        power += powerDir * dt * 0.9;
        if (power >= 1) ((power = 1), (powerDir = -1));
        if (power <= 0) ((power = 0), (powerDir = 1));
        setStatus(power >= 0.96 ? "Let go now for a perfect cast!" : "Let go to cast.");
        break;
      case "flying": {
        hook.x += (hook.tx - hook.x) * Math.min(1, dt * 3);
        const target = hook.x >= hook.tx - 4 ? depthY(hook.depth) : Math.min(hook.ty, surface());
        hook.y += (target - hook.y) * Math.min(1, dt * 2.5);
        if (Math.abs(hook.x - hook.tx) < 4 && hook.y > surface()) {
          state = "waiting";
          play("splash");
          splash(hook.x, surface(), 14);
        }
        break;
      }
      case "waiting":
        hook.y += (depthY(hook.depth) - hook.y) * Math.min(1, dt * 3);
        if (!status.textContent?.startsWith("...was")) setStatus("Waiting for a bite. Move the hook up or down with the mouse or ↑ ↓.");
        break;
      case "bite":
        if (hooked) {
          hooked.timer -= dt;
          if (hooked.timer <= 0) {
            hooked.mode = "flee";
            hooked.calm = 4;
            hooked = null;
            state = "waiting";
            setStatus(lose("Too slow, it got away. Wait for the next one."));
            break;
          }
        }
        setStatus("! A bite! Click or press Space now!");
        break;
      case "reeling":
        if (fight && hooked) {
          const surging = fight.surge > 0;
          const res = fightStep(fight, holding, dt, rng);
          if (!surging && fight.surge > 0) (jolt(hooked.kind === "giant" ? 6 : 3), splash(hook.x, surface(), 8));
          hook.x = r.x + px * 10 + Math.max(0, fight.distance);
          hook.y += (surface() + 6 - hook.y) * Math.min(1, dt * (holding ? 0.8 : 0.3)) + (fight.surge > 0 ? Math.sin(t * 40) * 1.5 : 0);
          hooked.x = hook.x - (hooked.dir === 1 ? 20 * px * SCALE[hooked.kind] : 0);
          hooked.y = hook.y - 5 * px * SCALE[hooked.kind];
          hooked.dir = -1;
          if (res === "caught") landed(hooked);
          else if (res === "snapped") {
            jolt(7);
            pops.push({ x: hook.x, y: surface() - px * 8, text: "SNAP!", life: 0, col: "#ff7b72" });
            finish("Snap! The line was too tight.", "fail");
          } else if (res === "escaped") finish("It took all your line and got away.", "fail");
          else setStatus(fight.tension > 0.75 ? "Too tight! Let go!" : holding ? "Reeling in... ease off when the line goes red." : "Hold to reel in.");
        }
        break;
      case "result":
        hook.y += (r.y - hook.y) * Math.min(1, dt * 2);
        hook.x += (r.x + px * 10 - hook.x) * Math.min(1, dt * 2);
        break;
    }
  }

  // ---- draw
  function drawSwimmer(f: Swimmer, x: number, y: number) {
    const s = Math.max(1, Math.round(px * SCALE[f.kind]));
    if (f.kind === "boot") return sprite(g, BOOT, BOOT_C, x, y, s);
    if (f.kind === "chest") {
      sprite(g, CHEST, CHEST_C, x, y, s);
      if (Math.sin(performance.now() / 300 + x) > 0.7) ((g.fillStyle = "#fff8c0"), g.fillRect(x + 5 * s, y - s, s, s));
      return;
    }
    if (f.ghost) g.globalAlpha = 0.3 + 0.25 * Math.sin(performance.now() / 250 + x);
    paintFish(g, x, y, s, f.dir, null, f.mode === "nibble" ? Math.sin(performance.now() / 60) : f.wag, f.ghost ? GHOST : (PALETTES[f.kind] ?? undefined), f.crown);
    g.globalAlpha = 1;
    if (f.kind === "golden" && Math.sin(performance.now() / 200 + f.x) > 0.6) {
      g.fillStyle = "#fff8c0";
      g.fillRect(x + FISH[0].length * s * 0.5, y - s * 2, s, s);
    }
  }

  function draw() {
    const acc = accent() || "#4ea1ff";
    const S = surface();
    const hr = hourNow();
    const night = nightness(hr);
    let [skyTop, skyLow, seaTop, seaLow] = skyAt(hr);
    if (rain) [skyTop, skyLow] = [mix(skyTop, "#2a2f38", 0.55), mix(skyLow, "#3a4048", 0.55)];
    const tt = performance.now() / 600;
    g.save();
    if (shake) g.translate((rng() - 0.5) * shake, (rng() - 0.5) * shake);
    // Sky.
    const sky = g.createLinearGradient(0, 0, 0, S);
    sky.addColorStop(0, skyTop);
    sky.addColorStop(1, skyLow);
    g.fillStyle = sky;
    g.fillRect(-10, -10, W + 20, S + 10);
    if (night > 0 && !rain)
      for (const st of stars) {
        g.globalAlpha = night * (0.4 + 0.6 * Math.abs(Math.sin(tt + st.p)));
        g.fillStyle = "#ffffff";
        g.fillRect(st.x * W, st.y * S * 0.8, Math.max(1, px / 2), Math.max(1, px / 2));
      }
    g.globalAlpha = 1;
    // Sun by day, moon (in its real phase) by night; both follow the clock.
    const R = px * 5;
    if (hr >= 6 && hr < 18.5) {
      const p = (hr - 6) / 12.5;
      skyBody = { x: W * (0.1 + 0.8 * p), y: S * (0.85 - 0.65 * Math.sin(Math.PI * p)), r: R };
      g.fillStyle = rain ? "rgba(255,230,160,.25)" : "#ffe08a";
      g.beginPath();
      g.arc(skyBody.x, skyBody.y, R, 0, Math.PI * 2);
      g.fill();
    } else {
      const p = ((hr + 24 - 18.5) % 24) / 11.5;
      skyBody = { x: W * (0.1 + 0.8 * p), y: S * (0.85 - 0.65 * Math.sin(Math.PI * p)), r: R };
      g.fillStyle = rain ? "rgba(243,239,214,.25)" : "#f3efd6";
      g.beginPath();
      g.arc(skyBody.x, skyBody.y, R, 0, Math.PI * 2);
      g.fill();
      // The dark part of the moon slides across with the phase.
      const ph = moonPhase();
      if (Math.abs(ph - 0.5) > 0.035) {
        g.fillStyle = skyTop;
        g.beginPath();
        g.arc(skyBody.x + (ph < 0.5 ? -1 : 1) * R * 2 * Math.abs(0.5 - ph) * 2, skyBody.y, R, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Rainbow.
    if (rainbow) {
      g.save();
      g.globalAlpha = Math.min(1, rainbow / 2, (14 - rainbow) / 2) * 0.45;
      ["#ff5a4f", "#ffb02e", "#ffe066", "#3fb950", "#4ea1ff", "#a371f7"].forEach((c, i) => {
        g.strokeStyle = c;
        g.lineWidth = px * 1.5;
        g.beginPath();
        g.arc(W * 0.6, S, S * 0.95 - i * px * 1.5, Math.PI, 0);
        g.stroke();
      });
      g.restore();
    }
    for (const m of meteors) {
      g.strokeStyle = `rgba(255,255,255,${1 - m.life})`;
      g.lineWidth = Math.max(1, px / 2);
      g.beginPath();
      g.moveTo(m.x, m.y);
      g.lineTo(m.x + 60, m.y - 26);
      g.stroke();
    }
    // Clouds.
    g.fillStyle = rain ? "rgba(60,66,76,.8)" : `rgba(255,255,255,${0.16 - night * 0.08})`;
    for (let i = 0; i < (rain ? 7 : 3); i++) {
      const cx = ((i * 0.37 + tt * 0.004 * (i + 1)) % 1.3) * W - W * 0.15;
      g.fillRect(cx, S * (0.15 + (i % 3) * 0.18), px * (22 + i * 4), px * 3);
      g.fillRect(cx + px * 4, S * (0.15 + (i % 3) * 0.18) - px * 2, px * (12 + i * 2), px * 2);
    }
    // Hills and a kampung house far away; its window is lit at night.
    g.fillStyle = mix(skyLow, "#000000", 0.55);
    for (let x = 0; x < W; x += px * 2) g.fillRect(x, S - px * (3 + 4 * Math.abs(Math.sin(x * 0.006)) + 2 * Math.sin(x * 0.02)), px * 2, px * 10);
    const kx = W * 0.8;
    g.fillRect(kx, S - px * 9, px * 10, px * 5);
    g.fillRect(kx + px, S - px * 4, px, px * 4);
    g.fillRect(kx + px * 8, S - px * 4, px, px * 4);
    for (let i = 0; i < 6; i++) g.fillRect(kx - px + i * px, S - px * (10 + i), px * (12 - i * 2), px);
    if (night > 0.4) ((g.fillStyle = "#ffd166"), g.fillRect(kx + px * 4, S - px * 8, px * 2, px * 2));
    // A boat bobbing on the horizon.
    const by = S - px * 3 + Math.sin(tt) * px * 0.6;
    g.fillStyle = mix(skyLow, "#000000", 0.4);
    g.fillRect(W * 0.52, by, px * 9, px * 2);
    g.fillRect(W * 0.52 + px * 4, by - px * 6, px, px * 6);
    g.fillRect(W * 0.52 + px * 5, by - px * 5, px * 3, px * 4);
    if (duyung) {
      const p = duyung.t / 2.4;
      sprite(g, DUYUNG, DUYUNG_C, duyung.x + p * px * 30, S - px * 4 - Math.sin(Math.PI * p) * px * 14, Math.max(1, px * 0.7));
    }
    // Water.
    const sea = g.createLinearGradient(0, S, 0, H);
    sea.addColorStop(0, seaTop);
    sea.addColorStop(1, seaLow);
    g.fillStyle = sea;
    g.fillRect(-10, S, W + 20, H - S + 10);
    // Light rays by day.
    if (night < 0.6 && !rain) {
      g.fillStyle = `rgba(255,255,255,${0.05 * (1 - night)})`;
      for (let i = 0; i < 4; i++) {
        const x0 = W * (0.2 + i * 0.22) + Math.sin(tt * 0.3 + i) * px * 6;
        g.beginPath();
        g.moveTo(x0, S);
        g.lineTo(x0 + px * 8, S);
        g.lineTo(x0 + px * 30, H);
        g.lineTo(x0 + px * 14, H);
        g.fill();
      }
    }
    // Moon or sun glitter on the surface.
    g.fillStyle = night > 0.5 ? "rgba(243,239,214,.35)" : "rgba(255,240,180,.3)";
    for (let i = 0; i < 6; i++) g.fillRect(skyBody.x - px * 4 + Math.sin(tt * 2 + i) * px * 3, S + px * (2 + i * 2), px * (8 - i), px * 0.6);
    // Surface ripples.
    g.fillStyle = "rgba(255,255,255,0.18)";
    for (let x = 0; x < W; x += px * 8) g.fillRect(x + ((tt * px * 4) % (px * 8)), S + Math.sin(x * 0.03 + tt) * px, px * 3, px);
    // Bottom: sand and weed.
    g.fillStyle = "#3b3324";
    g.fillRect(-10, bottom(), W + 20, H - bottom() + 10);
    g.fillStyle = "#2f6b3a";
    for (let i = 0; i < 14; i++) {
      const bx = (((i * 97) % 100) / 100) * W;
      for (let k = 0; k < 6; k++) g.fillRect(bx + Math.sin(tt + k + i) * px, bottom() - k * px * 2, px, px * 2);
    }
    g.fillStyle = "rgba(255,255,255,0.35)";
    for (const b of bubbles) g.fillRect(b.x, b.y, Math.max(2, px - 1), Math.max(2, px - 1));
    // Jetty and angler.
    const r = rod();
    g.fillStyle = "#5a4330";
    g.fillRect(0, S - px * 4, r.x + px * 6, px * 3);
    for (let x = px * 2; x < r.x + px * 6; x += px * 10) g.fillRect(x, S - px * 2, px * 2, px * 10);
    // A lamp on the jetty at night, with fireflies.
    if (night > 0.3) {
      g.fillStyle = "#3a2f25";
      g.fillRect(px * 3, S - px * 18, px, px * 14);
      g.fillStyle = `rgba(255,209,102,${night})`;
      g.fillRect(px * 2, S - px * 20, px * 3, px * 2);
      g.fillStyle = `rgba(255,209,102,${0.08 * night})`;
      g.beginPath();
      g.arc(px * 3.5, S - px * 19, px * 14, 0, Math.PI * 2);
      g.fill();
      for (let i = 0; i < 6; i++) {
        g.fillStyle = `rgba(200,255,140,${night * Math.max(0, Math.sin(tt * 1.7 + i * 2))})`;
        g.fillRect(px * 4 + ((i * 53) % 40) * px * 0.6 + Math.sin(tt + i) * px * 3, S - px * (8 + ((i * 7) % 14)) + Math.cos(tt * 1.3 + i) * px * 2, px * 0.8, px * 0.8);
      }
    }
    g.fillStyle = acc;
    g.fillRect(r.x - px * 8, S - px * 16, px * 5, px * 8); // body
    g.fillStyle = "#e0b48a";
    g.fillRect(r.x - px * 7, S - px * 20, px * 4, px * 4); // head
    g.fillStyle = "#2a2a2a";
    g.fillRect(r.x - px * 8, S - px * 21, px * 6, px * 2); // hat
    g.fillRect(r.x - px * 8, S - px * 8, px * 2, px * 4);
    g.fillRect(r.x - px * 5, S - px * 8, px * 2, px * 4);
    // Rod: it bends while a fish pulls.
    const bend = state === "reeling" && fight ? Math.min(1, fight.tension) * px * 8 : state === "bite" ? px * 3 : 0;
    g.strokeStyle = "#c9a46a";
    g.lineWidth = Math.max(2, px * 0.7);
    g.beginPath();
    g.moveTo(r.x - px * 4, S - px * 12);
    g.quadraticCurveTo(r.x + px * 6, r.y - px * 2 + bend * 0.3, r.x + px * 10, r.y + bend);
    g.stroke();
    // Fish.
    for (const f of fish) if (!(leap && leap.sw === f)) drawSwimmer(f, f.x, f.y);
    // Line and hook.
    if (state !== "ready" && state !== "charging") {
      g.strokeStyle = fight && fight.tension > 0.75 ? "#ff5a4f" : "rgba(230,230,230,0.8)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(r.x + px * 10, r.y + bend);
      g.quadraticCurveTo((r.x + hook.x) / 2, Math.min(r.y, hook.y) + (state === "reeling" ? 10 : 60), hook.x, hook.y);
      g.stroke();
      g.fillStyle = "#d0d0d0";
      g.fillRect(hook.x - px / 2, hook.y, px, px * 2);
      g.fillStyle = "#e24a3b";
      g.fillRect(hook.x - px, hook.y - px * 2, px * 2, px * 2); // float/bait
    }
    // The catch, flying out of the water.
    if (leap) {
      g.save();
      const s = px * SCALE[leap.sw.kind];
      g.translate(leap.x + 10 * s, leap.y + 5 * s);
      g.rotate(Math.atan2(leap.vy, Math.abs(leap.vx) + 1) * 0.6);
      drawSwimmer({ ...leap.sw, dir: -1, mode: "swim", wag: Math.sin(leap.t * 30) }, -10 * s, -5 * s);
      g.restore();
    }
    // Rain.
    if (rain) {
      g.strokeStyle = "rgba(200,220,255,.35)";
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < 90; i++) {
        const x = (((i * 137.5 + tt * 900) % (W + 100)) + W) % (W + 100) - 50;
        const y = (i * 61 + tt * 1400) % (H + 40) - 20;
        g.moveTo(x, y);
        g.lineTo(x - 4, y + 12);
      }
      g.stroke();
    }
    // Particles and pop-ups.
    for (const p of parts) {
      g.globalAlpha = Math.max(0, 1 - p.life / p.max);
      g.fillStyle = p.col;
      g.fillRect(p.x, p.y, p.s, p.s);
    }
    g.globalAlpha = 1;
    g.textAlign = "center";
    for (const p of pops) {
      g.globalAlpha = Math.max(0, 1 - p.life / 1.4);
      g.font = `bold ${px * 6}px monospace`;
      g.fillStyle = "#000000aa";
      g.fillText(p.text, p.x + 2, p.y + 2);
      g.fillStyle = p.col;
      g.fillText(p.text, p.x, p.y);
    }
    g.globalAlpha = 1;
    // Bite marker.
    if (state === "bite") {
      g.fillStyle = "#ffd166";
      g.font = `bold ${px * 9 + Math.abs(Math.sin(tt * 12)) * px * 3}px monospace`;
      g.fillText("!", hook.x + px * 3, hook.y - px * 4);
    }
    g.textAlign = "start";
    // Cast power bar.
    if (state === "charging") bar(r.x - px * 10, r.y - px * 8, px * 30, px * 3, power, power >= 0.96 ? "#7ee787" : acc, power >= 0.96 ? "PERFECT" : "Cast");
    // Fight bars.
    if (state === "reeling" && fight) {
      const tension = Math.min(1, fight.tension);
      bar(W * 0.5 - W * 0.18, px * 6, W * 0.36, px * 4, tension, tension > 0.75 ? "#ff5a4f" : tension > 0.5 ? "#ffb02e" : "#3fb950", "Line tension");
      bar(W * 0.5 - W * 0.18, px * 16, W * 0.36, px * 3, 1 - Math.max(0, fight.distance) / fight.maxLine, acc, "Distance");
    }
    // Big banner: pops in, holds, fades.
    if (banner) {
      const a = Math.min(1, banner.life * 6, (2.2 - banner.life) * 2);
      const sc = 1 + Math.max(0, 0.25 - banner.life) * 2;
      g.save();
      g.globalAlpha = Math.max(0, a);
      g.translate(W / 2, H * 0.45);
      g.scale(sc, sc);
      g.textAlign = "center";
      g.font = `bold ${px * 11}px monospace`;
      g.fillStyle = "#000000aa";
      g.fillText(banner.text, 3, 3);
      g.fillStyle = banner.col;
      g.fillText(banner.text, 0, 0);
      if (banner.sub) {
        g.font = `${px * 5}px monospace`;
        g.fillStyle = "#ffffffdd";
        g.fillText(banner.sub, 0, px * 9);
      }
      g.restore();
    }
    if (flash) ((g.fillStyle = `rgba(255,255,255,${flash * 0.5})`), g.fillRect(-10, -10, W + 20, H + 20));
    g.restore();
  }
  function bar(x: number, y: number, w: number, hgt: number, v: number, col: string, label: string) {
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.fillRect(x - 2, y - 2, w + 4, hgt + 4);
    g.fillStyle = col;
    g.fillRect(x, y, w * Math.max(0, Math.min(1, v)), hgt);
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.font = `${Math.max(10, px * 3.5)}px sans-serif`;
    g.fillText(label, x, y - 4);
  }

  // ---- loop: only while the tab is in front
  let last = 0;
  let raf = 0;
  const frame = (now: number) => {
    if (!canvas.isConnected) return; // tab closed
    raf = requestAnimationFrame(frame);
    const visible = canvas.offsetParent !== null && !document.hidden;
    if (!visible) {
      last = 0;
      holding = false;
      return;
    }
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    update(dt);
    draw();
    canvas.dataset.state = state;
  };
  raf = requestAnimationFrame(frame);
  void raf;

  return h(
    "div",
    { class: "fish-page" },
    h(
      "div",
      { class: "fish-head" },
      h("h1", {}, "Fishing ", h("span", { class: "badge beta" }, "Beta")),
      h("div", { class: "fish-head-right" }, scoreEl, h("button", { type: "button", onclick: () => openBook(book, best) }, "Fish book")),
    ),
    h("p", { class: "muted small fish-help" }, "Hold to cast (longer = further, let go at full power for a perfect cast) · move the hook with the mouse or ↑ ↓ · when you see ! click or press Space · hold to reel in, let go when the line turns red · Esc reels in."),
    canvas,
    status,
    log,
  );
}
