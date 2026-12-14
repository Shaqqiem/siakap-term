// Fishing (Beta): a fishing game in its own tab.
//
// Hold to cast from the boat (longer = further), move the lure up and down
// with the mouse or ↑ ↓, click to twitch it. When the float goes under,
// strike. Then the reel bar: hold to lift the green zone, let go to drop it,
// and keep the fish inside until the catch bar is full.
// Free fishing or a two-minute tournament; coins from catches buy rods and
// lures (the same coins as Kapi's shop). Each day one kind of fish is worth a
// bonus; medals pay Kapi coins. P pauses. Runs only while its tab is in front.
import { addCoins, coins, kapi, spendCoins } from "./companion";
import { haunt } from "./eggs";
import { drawFish, shade } from "./fishart";
import { award, showMedals, type Medal } from "./gamekit";
const shadeOf = (c: string) => shade(c, -0.5);
import {
  biteWait, comboBonus, FISH_SPECS, inZone, isFullMoon, LURES, moonPhase, pickBite, pickKind, points, record, reelStart, reelStep, RODS, rollWeight,
  streakBonus, topScores, type Book, type BookKey, type FishKind, type LureId, type Reel, type RodId,
} from "./fishlogic";
import { coinsFor, isRoyal } from "./kapistate";
import { decorativeMotionAllowed } from "./motion";
import { play, tone } from "./sound";
import { h, modal } from "./ui";

const MEDALS: Medal[] = [
  { id: "first", name: "Tight lines", about: "Land your first fish", coins: 5 },
  { id: "golden", name: "Midas touch", about: "Land a golden siakap", coins: 20 },
  { id: "giant", name: "Monster of the deep", about: "Land Siakap Gergasi", coins: 25 },
  { id: "chest", name: "X marks the spot", about: "Reel in a treasure chest", coins: 15 },
  { id: "perfect", name: "Sharpshooter", about: "Make a perfect cast", coins: 5 },
  { id: "streak", name: "Hot hand", about: "A streak of 8 catches in free fishing", coins: 15 },
  { id: "tour500", name: "Contender", about: "Score 500 in a tournament", coins: 10 },
  { id: "tour1500", name: "Champion", about: "Score 1,500 in a tournament", coins: 25 },
  { id: "daily", name: "Regular", about: "Land today's catch", coins: 10 },
  { id: "book", name: "Naturalist", about: "Catch siakap, tilapia, keli and kembung", coins: 15 },
];
const DAILY_KEY = "siakap.fishing.daily";
const DAILY_KINDS: FishKind[] = ["siakap", "tilapia", "keli", "kembung"];
const today = () => new Date().toLocaleDateString("en-CA");
/** The same fish all day, a different one most days. */
const dailyKind = () => DAILY_KINDS[Math.floor(Date.now() / 864e5) % DAILY_KINDS.length];

type State = "ready" | "charging" | "flying" | "waiting" | "bite" | "reeling" | "result" | "over";
type Mode = "free" | "tour";
const TOUR_SECS = 120;

// ------------------------------------------------------------------ look of the fish

const BASE_LEN: Record<FishKind, number> = { siakap: 80, golden: 90, giant: 210, tilapia: 52, keli: 72, kembung: 46, boot: 42, chest: 50 };

// ------------------------------------------------------------------ sky

// Sky colours through the day: [hour, sky top, sky horizon, sea top, sea floor].
const SKY: [number, string, string, string, string][] = [
  [0, "#070b18", "#18223c", "#0f3345", "#020a10"],
  [5, "#141a34", "#3a3458", "#153a4c", "#04121a"],
  [6.5, "#35508a", "#f4a776", "#2e7f9c", "#0a2e40"],
  [8, "#3b82c9", "#b4dcf5", "#2aa9c6", "#0a4a63"],
  [16.5, "#3b82c9", "#b4dcf5", "#2aa9c6", "#0a4a63"],
  [18.5, "#38387a", "#f08458", "#2a5f7e", "#071c27"],
  [20, "#0e1430", "#243358", "#153e52", "#03111a"],
  [24, "#070b18", "#18223c", "#0f3345", "#020a10"],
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

// ------------------------------------------------------------------ saved things

const BEST_KEY = "siakap.fishing.best";
const BOOK_KEY = "siakap.fishing.book";
const TACKLE_KEY = "siakap.fishing.tackle";
const TOUR_KEY = "siakap.fishing.tour";
type Best = { score: number; kg: number; name: string; streak?: number };
interface Tackle { rods: RodId[]; rod: RodId; lures: LureId[]; lure: LureId }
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
function loadTackle(): Tackle {
  const t = load<Partial<Tackle>>(TACKLE_KEY, (v) => typeof v === "object", {});
  const rods = RODS.map((r) => r.id).filter((id) => id === "bamboo" || t.rods?.includes(id));
  const lures = LURES.map((l) => l.id).filter((id) => id === "worm" || t.lures?.includes(id));
  return { rods, lures, rod: rods.includes(t.rod as RodId) ? (t.rod as RodId) : "bamboo", lure: lures.includes(t.lure as LureId) ? (t.lure as LureId) : "worm" };
}

const NAMES: Partial<Record<BookKey, string>> = { royal: "Royal siakap", ghost: "Ikan hantu" };
function bookArt(key: BookKey, caught: boolean): HTMLCanvasElement {
  const cv = h("canvas", { class: "fish-book-art", "aria-hidden": "true" }) as HTMLCanvasElement;
  cv.width = 120;
  cv.height = 56;
  const g = cv.getContext("2d")!;
  const kind: FishKind = key === "royal" || key === "ghost" ? "siakap" : key;
  if (!caught) g.filter = "brightness(0) opacity(.45)";
  drawFish(g, 60, 30, kind === "giant" ? 100 : kind === "boot" || kind === "chest" ? 44 : 84, 1, { kind, wag: 0, ghost: key === "ghost", crown: key === "royal" });
  return cv;
}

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

function openTackle(t: Tackle, changed: () => void) {
  void modal<void>(
    "Tackle shop",
    (close) => {
      const body = h("div", { class: "tackle" });
      const render = () => {
        const wallet = coins();
        const row = (name: string, about: string, price: number, owned: boolean, used: boolean, buy: () => void, use: () => void) =>
          h(
            "div",
            { class: `tackle-row${used ? " used" : ""}` },
            h("div", {}, h("div", { class: "fish-book-name" }, name), h("div", { class: "muted small" }, about)),
            used
              ? h("span", { class: "muted small" }, "In use")
              : owned
                ? h("button", { type: "button", onclick: use }, "Use")
                : h("button", { type: "button", disabled: wallet < price, onclick: buy }, `Buy · ${price}`),
          );
        body.replaceChildren(
          h("p", { class: "muted small" }, `${wallet} coins. Coins come from catches and are shared with Kapi's shop.`),
          h("h4", {}, "Rods"),
          ...RODS.map((r) =>
            row(r.name, `Catch zone ${Math.round(r.zone * 100)}% · reels ${Math.round(r.pull * 100)}%`, r.price, t.rods.includes(r.id), t.rod === r.id,
              () => spendCoins(r.price) && (t.rods.push(r.id), (t.rod = r.id), play("chime"), changed(), render()),
              () => ((t.rod = r.id), changed(), render())),
          ),
          h("h4", {}, "Lures"),
          ...LURES.map((l) =>
            row(l.name, l.about, l.price, t.lures.includes(l.id), t.lure === l.id,
              () => spendCoins(l.price) && (t.lures.push(l.id), (t.lure = l.id), play("chime"), changed(), render()),
              () => ((t.lure = l.id), changed(), render())),
          ),
        );
      };
      render();
      const ok = h("button", { class: "primary", onclick: () => close() }, "Done");
      return { body, actions: [ok], focus: ok };
    },
    { dismissValue: undefined },
  );
}

// ------------------------------------------------------------------ the game

interface Swimmer { kind: FishKind; kg: number; x: number; y: number; dir: 1 | -1; speed: number; phase: number; crown: boolean; ghost: boolean; mode: "swim" | "approach" | "nibble" | "flee" | "hooked"; calm: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; r: number; grav: number }

export function buildFishing(accent: () => string): HTMLElement {
  const canvas = h("canvas", { class: "fish-canvas", role: "img", "aria-label": "Fishing game", tabindex: 0 }) as HTMLCanvasElement;
  const status = h("div", { class: "fish-status", "aria-live": "polite" }, "");
  const scoreEl = h("span", { class: "fish-score mono" });
  const log = h("div", { class: "fish-log small" });
  const g = canvas.getContext("2d")!;
  const rng = Math.random;

  let best = load<Best>(BEST_KEY, (v) => typeof v.score === "number", { score: 0, kg: 0, name: "" });
  const book = load<Book>(BOOK_KEY, (v) => typeof v === "object", {});
  const tackle = loadTackle();
  let tours = load<number[]>(TOUR_KEY, (v) => Array.isArray(v) && v.every((n) => typeof n === "number"), []);
  const rod = () => RODS.find((r) => r.id === tackle.rod)!;
  const lure = () => LURES.find((l) => l.id === tackle.lure)!;

  let mode: Mode = "free";
  let tourLeft = 0;
  let tourStats = { fish: 0, best: "" };
  let countdown = 0;
  let combo = 0;
  let lastCatch = -1e9;
  let score = 0;
  let streak = 0;
  let state: State = "ready";
  let power = 0;
  let powerDir = 1;
  let holding = false;
  let W = 0, H = 0, k = 1; // k = scale against a 600 px tall canvas
  let fish: Swimmer[] = [];
  let hooked: Swimmer | null = null;
  let reel: Reel | null = null;
  let resultUntil = 0;
  let perfect = false;
  let twitches = 0;
  // The cast: lure position, its depth (0..1) and where the float sits.
  const lureP = { x: 0, y: 0, vx: 0, vy: 0, depth: 0.45, castX: 0 };
  let biteAt = 0;
  let biteEnds = 0;
  let nibbleAt = 0;
  let clock = 0;

  // Juice.
  const parts: Particle[] = [];
  const pops: { x: number; y: number; text: string; life: number; col: string }[] = [];
  const rings: { x: number; y: number; life: number }[] = [];
  let banner: { text: string; sub: string; life: number; col: string } | null = null;
  let shake = 0;
  let leap: { sw: Swimmer; x: number; y: number; vx: number; vy: number; t: number; spin: number } | null = null;
  let reelHint = !best.score;
  let stop = 0, paused = false, tick = 0;
  let dailyDone = load<string>(DAILY_KEY, (v) => typeof v === "string", "") === today();
  const medal = (id: string) => award("fishing", MEDALS, id);
  // Weather and sky.
  const rain = rng() < 0.25;
  let flash = 0;
  const stars = Array.from({ length: 70 }, () => ({ x: rng(), y: rng(), p: rng() * 6, r: rng() }));
  const motes = Array.from({ length: 40 }, () => ({ x: rng(), y: rng(), v: 0.2 + rng() }));
  // Small secrets.
  let skyClicks = 0;
  let skyBody = { x: 0, y: 0, r: 0 };
  let shower = 0;
  let rainbow = 0;
  const meteors: { x: number; y: number; life: number }[] = [];
  let duyung: { x: number; t: number } | null = null;
  let duyungDone = false;
  let boots = 0;

  const surface = () => H * 0.32;
  const floor = () => H - 26 * k;
  const wave = (x: number) => Math.sin(x * 0.012 + clock * 1.4) * 3 * k + Math.sin(x * 0.031 - clock * 2.1) * 1.5 * k;
  const boat = () => ({ x: W * 0.13, y: surface() + wave(W * 0.13) });
  const tip = () => {
    const b = boat();
    const bend = state === "reeling" && reel ? (inZone(reel) ? 10 : 22) * k : state === "bite" ? 14 * k : 0;
    return { x: b.x + 70 * k, y: b.y - 78 * k + bend };
  };
  const depthY = (d: number) => surface() + 24 * k + d * (floor() - surface() - 50 * k);
  const lenOf = (sw: Swimmer) => {
    const [a, b] = FISH_SPECS[sw.kind].kg;
    return BASE_LEN[sw.kind] * k * (0.8 + 0.4 * ((sw.kg - a) / Math.max(0.1, b - a)));
  };
  const hourNow = () => {
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60;
  };
  const setStatus = (t: string) => {
    if (status.textContent !== t) status.textContent = t;
  };
  const showScore = () => {
    const extra = mode === "tour" ? (combo > 1 ? ` · Combo ×${comboBonus(combo)}` : "") : streak > 1 ? ` · Streak ${streak} (×${streakBonus(streak)})` : "";
    scoreEl.textContent = `${mode === "tour" ? "Tournament" : "Score"} ${score}${extra} · Best ${best.score} · ${coins()} coins`;
  };

  const splash = (x: number, y: number, n: number, up = 260) => {
    for (let i = 0; i < n; i++) parts.push({ x, y, vx: (rng() - 0.5) * 220 * k, vy: -up * k * (0.4 + rng() * 0.6), life: 0, max: 0.5 + rng() * 0.6, col: "rgba(220,240,255,.9)", r: (1.5 + rng() * 2.5) * k, grav: 700 * k });
    rings.push({ x, y, life: 0 });
  };
  const sparkle = (x: number, y: number, n: number, col: string) => {
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, v = (60 + rng() * 200) * k;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.6 + rng() * 0.7, col, r: (1 + rng() * 2) * k, grav: 80 * k });
    }
  };
  const shout = (text: string, sub = "", col = "#ffd166") => (banner = { text, sub, life: 0, col });
  const jolt = (n: number) => {
    if (decorativeMotionAllowed()) shake = Math.max(shake, n);
  };

  function swimmer(kind: FishKind, x?: number, depth?: number): Swimmer {
    const s = FISH_SPECS[kind];
    const dir: 1 | -1 = rng() < 0.5 ? 1 : -1;
    const d = depth ?? s.depth[0] + (s.depth[1] - s.depth[0]) * rng();
    return {
      kind, kg: rollWeight(kind, rng), x: x ?? (dir === 1 ? -150 * k : W + 150 * k), y: depthY(d), dir,
      speed: Math.max(0.02, s.speed) * W * (0.7 + 0.6 * rng()), phase: rng() * 9, calm: 2 + rng() * 3, mode: "swim",
      crown: kind === "siakap" && isRoyal(rng()),
      ghost: new Date().getHours() === 0 && ["siakap", "tilapia", "keli", "kembung"].includes(kind) && rng() < 0.08,
    };
  }
  // Boots and chests don't swim about; the rest do.
  const ambient = () => {
    let kind = pickKind(rng);
    while (kind === "boot" || kind === "chest" || kind === "giant") kind = pickKind(rng);
    return kind;
  };

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    W = Math.max(360, Math.round(r.width));
    H = Math.max(280, Math.round(r.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    k = H / 600;
    if (!fish.length) fish = Array.from({ length: 9 }, () => swimmer(ambient(), W * (0.25 + 0.7 * rng())));
  }

  // ---- the flow
  function newWait() {
    biteAt = clock + biteWait(rng, lure(), rain, mode === "tour");
    nibbleAt = 0;
    twitches = 0;
  }
  function choose() {
    // What bites: the lure decides the odds; a swimmer of that kind nearby comes over, or one swims in.
    const kind = pickBite(rng, lure());
    let sw = fish.find((f) => f.kind === kind && f.mode === "swim" && Math.abs(f.x - lureP.x) < W * 0.5) ?? null;
    if (!sw) {
      sw = swimmer(kind, kind === "boot" || kind === "chest" ? lureP.x : lureP.x + (rng() < 0.5 ? -1 : 1) * W * 0.45, lureP.depth);
      if (kind !== "boot" && kind !== "chest") fish.push(sw);
      if (kind === "giant") (shout("SOMETHING BIG...", "is coming for the lure", "#ff7b72"), jolt(6));
    }
    sw.mode = "approach";
    hooked = sw;
  }
  function startTour() {
    mode = "tour";
    tourLeft = TOUR_SECS;
    tourStats = { fish: 0, best: "" };
    score = 0;
    combo = 0;
    countdown = 3.2;
    abandon();
    showScore();
    shout("3", "Two minutes. Go for the big ones.", "#79c0ff");
    play("open");
  }
  function startFree() {
    mode = "free";
    score = 0;
    abandon();
    showScore();
  }
  function abandon() {
    if (hooked && hooked.mode !== "swim") hooked.mode = "flee";
    hooked = null;
    reel = null;
    state = "ready";
    perfect = false;
  }
  function tourOver() {
    abandon();
    state = "over";
    const was = tours[0] ?? 0;
    tours = topScores(tours, score);
    save(TOUR_KEY, tours);
    play("chime");
    shout(score > was ? "NEW BEST!" : "TIME!", `${score} points`, score > was ? "#7ee787" : "#ffd166");
    const sc = score, st = { ...tourStats };
    window.setTimeout(() => {
      void modal<"again" | "free">(
        "Tournament over",
        (close) => {
          const again = h("button", { class: "primary", onclick: () => close("again") }, "Play again");
          return {
            body: h(
              "div",
              { class: "fish-book" },
              h("p", {}, h("strong", {}, `${sc} points`), ` · ${st.fish} catch${st.fish === 1 ? "" : "es"}${st.best ? ` · best: ${st.best}` : ""}`),
              h("p", { class: "muted small" }, "Your best tournaments"),
              ...tours.map((n, i) => h("div", { class: `tackle-row${n === sc ? " used" : ""}` }, h("span", {}, `${i + 1}.`), h("span", { class: "mono" }, `${n}`))),
            ),
            actions: [h("button", { onclick: () => close("free") }, "Free fishing"), again],
            focus: again,
          };
        },
        { dismissValue: "free" },
      ).then((v) => (v === "again" ? startTour() : startFree()));
    }, 1200);
  }

  // ---- input
  const press = () => {
    canvas.focus();
    holding = true;
    if (countdown > 0 || state === "over") return;
    if (state === "ready") {
      state = "charging";
      power = 0;
      powerDir = 1;
    } else if (state === "waiting") {
      if (nibbleAt && clock >= nibbleAt) {
        // Struck while it was only nibbling: it's gone.
        if (hooked) ((hooked.mode = "flee"), (hooked.calm = 4));
        hooked = null;
        newWait();
        setStatus("Too early: it was only nibbling. Wait for the float to go under.");
        rings.push({ x: lureP.x, y: surface(), life: 0 });
      } else if (twitches < 3) {
        // A twitch: makes something come sooner.
        twitches++;
        biteAt = clock + (biteAt - clock) * 0.75;
        lureP.y -= 8 * k;
        rings.push({ x: lureP.x, y: surface(), life: 0 });
      }
    } else if (state === "bite" && hooked) {
      play("click");
      tone(200, 900, 0.15, "sawtooth", 0.06);
      jolt(6);
      stop = 0.08;
      splash(lureP.x, surface(), 12);
      reel = reelStart(hooked.kind, rod(), hooked.ghost ? 0.15 : 0);
      hooked.mode = "hooked";
      state = "reeling";
    } else if (state === "result" && performance.now() > resultUntil) state = "ready";
  };
  const release = () => {
    holding = false;
    if (state === "charging") {
      state = "flying";
      play("click");
      perfect = power >= 0.96;
      tone(900, 300, 0.25, "sine", 0.06);
      if (perfect) (shout("PERFECT CAST", "points ×1.5 on this one", "#7ee787"), sparkle(tip().x, tip().y, 24, "#7ee787"), medal("perfect"));
      const t = tip();
      lureP.castX = W * 0.28 + power * W * 0.55;
      lureP.x = t.x;
      lureP.y = t.y;
      const T = 0.9;
      lureP.vx = (lureP.castX - t.x) / T;
      lureP.vy = (surface() - t.y) / T - 0.5 * 900 * k * T;
    }
  };
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    // Clicking the sun or the moon a few times...
    if ((state === "ready" || state === "waiting") && Math.hypot(x - skyBody.x, y - skyBody.y) < skyBody.r + 8) {
      if (++skyClicks >= 5) {
        skyClicks = 0;
        play("chime");
        if (nightness(hourNow()) > 0.5) ((shower = 10), setStatus("Make a wish."));
        else ((rainbow = 14), setStatus("Pelangi."));
      }
      return;
    }
    if (paused) return void (paused = false);
    canvas.setPointerCapture(e.pointerId);
    press();
  });
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    canvas.style.cursor = Math.hypot(x - skyBody.x, y - skyBody.y) < skyBody.r + 8 ? "pointer" : "";
    if (state === "waiting" || state === "flying") lureP.depth = Math.min(1, Math.max(0, (y - surface() - 24 * k) / (floor() - surface() - 50 * k)));
  });
  canvas.addEventListener("keydown", (e) => {
    if (e.code === "KeyP" && !e.repeat) {
      e.preventDefault();
      paused = !paused;
      holding = false;
      return;
    }
    if (paused) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) press();
    } else if (e.key === "ArrowUp" || e.key === "w") (e.preventDefault(), (lureP.depth = Math.max(0, lureP.depth - 0.08)));
    else if (e.key === "ArrowDown" || e.key === "s") (e.preventDefault(), (lureP.depth = Math.min(1, lureP.depth + 0.08)));
    else if (e.key === "Escape" && state !== "ready" && state !== "over") {
      e.preventDefault();
      if (state === "reeling") setStatus(lose("Line cut."));
      abandon();
    }
  });
  canvas.addEventListener("keyup", (e) => {
    if (e.key === " " || e.key === "Enter") (e.preventDefault(), release());
  });

  function finish(text: string, ok: boolean) {
    if (!ok) text = lose(text);
    state = "result";
    resultUntil = performance.now() + 600;
    perfect = false;
    reel = null;
    play(ok ? "chime" : "fail");
    setStatus(`${text} Click or press Space to cast again.`);
    if (hooked && !ok) ((hooked.mode = "flee"), (hooked.calm = 5));
    hooked = null;
  }
  /** A lost fish ends the streak (and the tournament combo). */
  function lose(text: string): string {
    const had = mode === "tour" ? combo : streak;
    streak = 0;
    combo = 0;
    showScore();
    return had > 1 ? `${text} ${mode === "tour" ? "Combo" : "Streak"} of ${had} over.` : text;
  }

  function landed(sw: Swimmer) {
    const spec = FISH_SPECS[sw.kind];
    const worth = spec.perKg && sw.kind !== "chest";
    if (worth) streak++;
    if (mode === "tour") combo = clock - lastCatch < 25 ? combo + 1 : 1;
    lastCatch = clock;
    const mult = (sw.crown ? 10 : 1) * (sw.ghost ? 5 : 1) * (mode === "tour" ? comboBonus(combo) : streakBonus(streak)) * (perfect ? 1.5 : 1);
    const pts = Math.round(points(sw.kind, sw.kg) * mult);
    score += pts;
    const gained = coinsFor(pts);
    addCoins(gained);
    const key: BookKey = sw.crown ? "royal" : sw.ghost ? "ghost" : sw.kind;
    const name = NAMES[key] ?? spec.name;
    const page = record(book, key, sw.kg, new Date().toLocaleDateString("en-CA"));
    save(BOOK_KEY, book);
    if (mode === "tour") ((tourStats.fish += 1), sw.kind !== "boot" && (!tourStats.best || pts > 0) && (tourStats.best = `${name} ${sw.kg} kg`));
    const line = sw.kind === "boot" ? "An old boot. No points, but well reeled." : `${name}, ${sw.kg} kg: ${pts} points${gained ? `, ${gained} coins` : ""}.`;
    log.prepend(h("div", {}, sw.crown ? `♛ ${line}` : sw.kind === "golden" || sw.kind === "giant" ? `★ ${line}` : line));
    while (log.childElementCount > 6) log.lastElementChild?.remove();
    if (worth && sw.kg > best.kg) best = { ...best, kg: sw.kg, name };
    if (mode === "free" && score > best.score) best = { ...best, score };
    if (streak > (best.streak ?? 0)) best = { ...best, streak };
    save(BEST_KEY, best);
    showScore();
    medal("first");
    if (sw.kind === "golden" || sw.kind === "giant" || sw.kind === "chest") medal(sw.kind);
    if (mode === "free" && streak >= 8) medal("streak");
    if (mode === "tour" && score >= 500) medal("tour500");
    if (mode === "tour" && score >= 1500) medal("tour1500");
    if (DAILY_KINDS.every((x) => book[x])) medal("book");
    if (!dailyDone && sw.kind === dailyKind() && !sw.ghost) {
      dailyDone = true;
      save(DAILY_KEY, today());
      addCoins(20);
      medal("daily");
      window.setTimeout(() => shout("TODAY'S CATCH!", "+20 coins for Kapi", "#7ee787"), 1300);
    }
    [523, 659, 784].forEach((f, i) => tone(f, f, 0.15, "triangle", 0.08, i * 0.06));
    if (sw.kind === "golden" || sw.crown || sw.kind === "giant") ((stop = 0.14), tone(1046, 1568, 0.4, "triangle", 0.1, 0.2));
    kapi({ e: "catch", kind: key === "royal" ? "royal" : key === "ghost" ? "ghost" : sw.kind, points: pts });
    // Out of the water it comes, towards the boat.
    const b = boat();
    leap = { sw, x: lureP.x, y: surface() - 4 * k, vx: (b.x + 20 * k - lureP.x) / 1.1, vy: -480 * k, t: 0, spin: 0 };
    fish = fish.filter((f) => f !== sw);
    if (fish.length < 9) fish.push(swimmer(ambient()));
    splash(lureP.x, surface(), 26, 340);
    if (pts) pops.push({ x: lureP.x, y: surface() - 40 * k, text: `+${pts}`, life: 0, col: sw.kind === "golden" || sw.crown ? "#ffd166" : "#ffffff" });
    if (sw.kind === "boot" && ++boots === 2) shout("A MATCHING PAIR", "Fashion.", "#d2a8ff");
    else if (sw.crown) shout("ROYAL SIAKAP", "One in ten thousand", "#ffd166");
    else if (sw.ghost) (shout("IKAN HANTU", "...it's see-through", "#9fe4ff"), haunt());
    else if (sw.kind === "giant") shout("SIAKAP GERGASI!", `${sw.kg} kg monster`, "#ff7b72");
    else if (sw.kind === "chest") shout("TREASURE!", `${gained} coins`, "#ffd166");
    else if (page.isNew) shout("NEW FISH!", `${name} is in your book`, "#7ee787");
    else if (page.isRecord) shout("NEW RECORD!", `${name}, ${sw.kg} kg`, "#7ee787");
    else if (mode === "tour" && combo > 1) shout(`COMBO ×${comboBonus(combo)}`, `${combo} in a row`, "#79c0ff");
    else if (mode === "free" && streak > 1) shout(`STREAK ×${streak}`, `+${Math.round((streakBonus(streak) - 1) * 100)}% points`, "#79c0ff");
    if (sw.kind === "golden" || sw.crown || sw.kind === "chest" || sw.kind === "giant") (jolt(8), sparkle(lureP.x, surface() - 30 * k, 40, "#ffd166"));
    finish(`Caught: ${line}${page.isNew ? " New in your fish book!" : page.isRecord ? " A record for your book!" : ""}`, true);
  }

  // ---- update
  function update(dt: number) {
    clock += dt;
    const night = nightness(hourNow());
    if (countdown > 0) {
      const before = Math.ceil(countdown);
      countdown -= dt;
      if (countdown > 0 && Math.ceil(countdown) !== before) (shout(String(Math.ceil(countdown)), "", "#79c0ff"), play("click"));
      if (countdown <= 0) (shout("GO!", "", "#7ee787"), play("enter"));
    } else if (mode === "tour" && state !== "over") {
      tourLeft -= dt;
      if (tourLeft <= 0) tourOver();
    }
    // Swimmers.
    for (const f of fish) {
      f.calm = Math.max(0, f.calm - dt);
      if (f.mode === "hooked") continue;
      const spec = FISH_SPECS[f.kind];
      if (f.mode === "flee") {
        f.x += f.dir * f.speed * 3 * dt;
        if (f.calm <= 0) f.mode = "swim";
      } else if (f.mode === "approach" || f.mode === "nibble") {
        const len = lenOf(f);
        const mx = f.x + f.dir * len / 2;
        const dx = lureP.x - mx, dy = lureP.y - f.y;
        if (Math.abs(dx) > 4) f.dir = dx > 0 ? 1 : -1;
        if (f.mode === "approach") {
          const sp = Math.max(f.speed * 1.5, Math.hypot(dx, dy) / Math.max(0.6, biteAt - clock - 1));
          const d = Math.hypot(dx, dy) || 1;
          f.x += (dx / d) * Math.min(d, sp * dt);
          f.y += (dy / d) * Math.min(d, sp * dt);
          if (d < 6 * k) ((f.mode = "nibble"), (nibbleAt = clock), (biteAt = Math.max(biteAt, clock + 0.8 + rng() * 1.2)));
        } else f.x += Math.sin(clock * 20) * 0.6;
      } else {
        f.x += f.dir * f.speed * dt * (spec.speed ? 1 : 0);
        f.y += Math.sin(clock * 0.8 + f.phase) * 4 * k * dt;
        if (f.x < -260 * k || f.x > W + 260 * k) Object.assign(f, swimmer(ambient()));
      }
    }
    // Particles and the rest of the juice.
    for (const p of parts) ((p.life += dt), (p.x += p.vx * dt), (p.y += p.vy * dt), (p.vy += p.grav * dt));
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life > parts[i].max) parts.splice(i, 1);
    for (const p of pops) ((p.life += dt), (p.y -= 50 * k * dt));
    while (pops.length && pops[0].life > 1.4) pops.shift();
    for (const r of rings) r.life += dt;
    while (rings.length && rings[0].life > 1.2) rings.shift();
    if (banner && (banner.life += dt) > 2) banner = null;
    shake = Math.max(0, shake - dt * 20);
    flash = Math.max(0, flash - dt * 2.5);
    if (rain && rng() < 0.004) ((flash = 1), jolt(2));
    if (rain && rng() < 40 * dt) rings.push({ x: rng() * W, y: surface() + wave(0), life: 0.6 });
    for (const m of motes) ((m.y -= m.v * 0.01 * dt), m.y < 0 && (m.y = 1));
    if (leap) {
      leap.t += dt;
      leap.x += leap.vx * dt;
      leap.y += leap.vy * dt;
      leap.vy += 900 * k * dt;
      leap.spin += dt * 8;
      if (leap.t > 1.1) ((leap = null), splash(boat().x + 20 * k, surface(), 6, 120));
      else if (leap.sw.kind === "golden" || leap.sw.crown) sparkle(leap.x, leap.y, 1, "#ffd166");
    }
    shower = Math.max(0, shower - dt);
    rainbow = Math.max(0, rainbow - dt);
    if (shower && rng() < 6 * dt) meteors.push({ x: W * (0.2 + rng()), y: rng() * surface() * 0.4, life: 0 });
    for (const m of meteors) ((m.life += dt), (m.x -= 460 * k * dt), (m.y += 200 * k * dt));
    while (meteors.length && meteors[0].life > 1) meteors.shift();
    // On a full moon, late at night, something leaps far out on the water. Once.
    if (!duyung && !duyungDone && clock > 20 && night > 0.8 && isFullMoon() && rng() < 0.03 * dt) ((duyung = { x: W * (0.45 + rng() * 0.3), t: 0 }), (duyungDone = true));
    if (duyung && (duyung.t += dt) > 2.4) ((duyung = null), state === "waiting" && setStatus("...was that a duyung?"));

    switch (state) {
      case "ready":
        setStatus(mode === "tour" && countdown > 0 ? "Get ready..." : rain ? "Hold to cast. Rain: the fish are hungry." : "Hold the mouse button (or Space) to cast. Let go at full power for a perfect cast.");
        break;
      case "charging":
        power += powerDir * dt * 0.85;
        if (power >= 1) ((power = 1), (powerDir = -1));
        if (power <= 0) ((power = 0), (powerDir = 1));
        setStatus(power >= 0.96 ? "Now!" : "Let go to cast.");
        break;
      case "flying":
        lureP.x += lureP.vx * dt;
        lureP.y += lureP.vy * dt;
        lureP.vy += 900 * k * dt;
        if (lureP.y >= surface()) {
          state = "waiting";
          lureP.x = lureP.castX;
          play("splash");
          splash(lureP.x, surface(), 16);
          newWait();
        }
        break;
      case "waiting": {
        lureP.y += (depthY(lureP.depth) - lureP.y) * Math.min(1, dt * 2.5);
        if (!hooked && clock > biteAt - 2.5) choose();
        if (hooked && hooked.mode === "nibble" && clock >= biteAt) {
          state = "bite";
          biteEnds = clock + 0.85;
          play("enter");
          jolt(3);
          splash(lureP.x, surface(), 8, 160);
        }
        if (!status.textContent?.startsWith("...was") && !status.textContent?.startsWith("Too early"))
          setStatus(nibbleAt ? "Something's nibbling... wait for the float to go under." : "Waiting. Move the lure with the mouse or ↑ ↓; click to twitch it.");
        break;
      }
      case "bite":
        if (clock > biteEnds) {
          if (hooked) ((hooked.mode = "flee"), (hooked.calm = 4));
          hooked = null;
          state = "waiting";
          newWait();
          setStatus(lose("Too slow, it got away."));
        } else setStatus("Strike! Click or press Space!");
        break;
      case "reeling":
        if (reel && hooked) {
          const res = reelStep(reel, holding, dt, rng);
          // The fish in the water follows the fight: closer as the bar fills, up and down with the bar.
          const b = boat();
          lureP.x = lureP.castX + (b.x + 90 * k - lureP.castX) * reel.progress;
          lureP.y = depthY(1 - reel.fish);
          hooked.x = lureP.x + (lureP.castX > b.x ? 1 : -1) * lenOf(hooked) * 0.45;
          hooked.y = lureP.y;
          hooked.dir = -1;
          if (!inZone(reel) && rng() < 6 * dt) splash(lureP.x, surface(), 2, 120);
          // Reel clicks while you wind, a creak while the fish pulls.
          if ((tick -= dt) <= 0) {
            if (holding) ((tick = 0.07), tone(1100 + reel.progress * 700, 900 + reel.progress * 600, 0.02, "square", 0.025));
            else if (!inZone(reel)) ((tick = 0.3), tone(150, 120, 0.12, "sawtooth", 0.03));
            else tick = 0.1;
          }
          if (res === "caught") landed(hooked);
          else if (res === "escaped") (jolt(6), finish("It shook the hook and got away.", false));
          else setStatus(inZone(reel) ? "Got it, keep it in the green..." : holding ? "Lifting..." : "Hold to lift the green zone, let go to drop it.");
          if (res !== "fighting") reelHint = false;
        }
        break;
      case "result":
        break;
    }
  }

  // ---- draw
  function draw() {
    const acc = accent() || "#4ea1ff";
    const S = surface();
    const hr = hourNow();
    const night = nightness(hr);
    let [skyTop, skyLow, seaTop, seaLow] = skyAt(hr);
    if (rain) [skyTop, skyLow] = [mix(skyTop, "#2a2f38", 0.55), mix(skyLow, "#3a4048", 0.55)];
    g.save();
    if (shake) g.translate((rng() - 0.5) * shake, (rng() - 0.5) * shake);
    // Sky.
    const sky = g.createLinearGradient(0, 0, 0, S);
    sky.addColorStop(0, skyTop);
    sky.addColorStop(1, skyLow);
    g.fillStyle = sky;
    g.fillRect(-20, -20, W + 40, S + 20);
    if (night > 0 && !rain)
      for (const st of stars) {
        g.globalAlpha = night * (0.3 + 0.7 * Math.abs(Math.sin(clock * (0.5 + st.r) + st.p)));
        g.fillStyle = "#fff";
        g.beginPath();
        g.arc(st.x * W, st.y * S * 0.85, (0.6 + st.r) * k, 0, Math.PI * 2);
        g.fill();
      }
    g.globalAlpha = 1;
    // Sun or moon, following the clock; the moon in its real phase.
    const R = 22 * k;
    const day = hr >= 6 && hr < 18.5;
    const p = day ? (hr - 6) / 12.5 : ((hr + 24 - 18.5) % 24) / 11.5;
    skyBody = { x: W * (0.15 + 0.75 * p), y: S * (0.9 - 0.7 * Math.sin(Math.PI * p)), r: R };
    const glow = g.createRadialGradient(skyBody.x, skyBody.y, R * 0.5, skyBody.x, skyBody.y, R * 4);
    glow.addColorStop(0, day ? "rgba(255,230,150,.45)" : "rgba(240,240,220,.25)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = glow;
    g.fillRect(skyBody.x - R * 4, skyBody.y - R * 4, R * 8, R * 8);
    g.fillStyle = rain ? "rgba(255,240,200,.3)" : day ? "#ffe9a3" : "#f3efd6";
    g.beginPath();
    g.arc(skyBody.x, skyBody.y, R, 0, Math.PI * 2);
    g.fill();
    if (!day) {
      const ph = moonPhase();
      if (Math.abs(ph - 0.5) > 0.035) {
        g.fillStyle = skyTop;
        g.beginPath();
        g.arc(skyBody.x + (ph < 0.5 ? -1 : 1) * R * 4 * Math.abs(0.5 - ph), skyBody.y, R, 0, Math.PI * 2);
        g.fill();
      }
    }
    if (rainbow) {
      g.save();
      g.globalAlpha = Math.min(1, rainbow / 2, (14 - rainbow) / 2) * 0.4;
      ["#ff5a4f", "#ffb02e", "#ffe066", "#3fb950", "#4ea1ff", "#a371f7"].forEach((c, i) => {
        g.strokeStyle = c;
        g.lineWidth = 6 * k;
        g.beginPath();
        g.arc(W * 0.62, S, S * 0.95 - i * 6 * k, Math.PI, 0);
        g.stroke();
      });
      g.restore();
    }
    for (const m of meteors) {
      const gr = g.createLinearGradient(m.x, m.y, m.x + 80 * k, m.y - 35 * k);
      gr.addColorStop(0, `rgba(255,255,255,${1 - m.life})`);
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.strokeStyle = gr;
      g.lineWidth = 2 * k;
      g.beginPath();
      g.moveTo(m.x, m.y);
      g.lineTo(m.x + 80 * k, m.y - 35 * k);
      g.stroke();
    }
    // Soft clouds drifting.
    for (let i = 0; i < (rain ? 7 : 4); i++) {
      const cx = ((i * 0.31 + clock * 0.006 * (1 + i * 0.3)) % 1.4) * W - W * 0.2;
      const cy = S * (0.14 + (i % 3) * 0.17);
      g.fillStyle = rain ? "rgba(70,76,86,.85)" : `rgba(255,255,255,${0.5 - night * 0.38})`;
      g.beginPath();
      for (const [ox, oy, r] of [[0, 0, 18], [22, -8, 22], [46, 0, 17], [24, 6, 20]]) g.ellipse(cx + ox * k, cy + oy * k, r * k * 1.3, r * k * 0.7, 0, 0, Math.PI * 2);
      g.fill();
    }
    // Gulls by day, fireflies over the hills at night.
    if (night < 0.5 && !rain) {
      g.strokeStyle = "rgba(40,50,60,.7)";
      g.lineWidth = 1.6 * k;
      for (let i = 0; i < 3; i++) {
        const gx = ((i * 0.37 + clock * 0.02 * (1 + i * 0.2)) % 1.3) * W - W * 0.15, gy = S * (0.22 + i * 0.09) + Math.sin(clock * 0.7 + i) * 6 * k;
        const flap = Math.sin(clock * 6 + i * 2) * 4 * k;
        g.beginPath();
        g.moveTo(gx - 8 * k, gy - flap);
        g.quadraticCurveTo(gx - 4 * k, gy - 4 * k, gx, gy);
        g.quadraticCurveTo(gx + 4 * k, gy - 4 * k, gx + 8 * k, gy - flap);
        g.stroke();
      }
    } else if (night > 0.6) {
      for (let i = 0; i < 14; i++) {
        const fx = W * (0.55 + ((i * 0.071) % 0.4)) + Math.sin(clock * 0.6 + i * 3) * 14 * k, fy = S - 10 * k - ((i * 13) % 30) * k + Math.cos(clock * 0.8 + i) * 6 * k;
        g.globalAlpha = 0.3 + 0.7 * Math.max(0, Math.sin(clock * 2 + i * 1.7));
        g.fillStyle = "#d8ff7a";
        g.beginPath();
        g.arc(fx, fy, 1.6 * k, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    // Hills: two layers, and a kampung house whose window lights up at night.
    for (const [layer, dark, amp] of [[0, 0.35, 34], [1, 0.6, 20]] as const) {
      g.fillStyle = mix(skyLow, "#000000", dark);
      g.beginPath();
      g.moveTo(-10, S);
      for (let x = -10; x <= W + 10; x += 8) g.lineTo(x, S - (amp * k) * (0.5 + 0.5 * Math.sin(x * (0.004 + layer * 0.003) + layer * 2)) - 6 * k);
      g.lineTo(W + 10, S);
      g.fill();
    }
    const kx = W * 0.82, ky = S - 18 * k;
    g.fillStyle = mix(skyLow, "#000000", 0.6);
    g.fillRect(kx, ky - 16 * k, 34 * k, 16 * k);
    g.beginPath();
    g.moveTo(kx - 6 * k, ky - 15 * k);
    g.lineTo(kx + 17 * k, ky - 34 * k);
    g.lineTo(kx + 40 * k, ky - 15 * k);
    g.fill();
    g.fillRect(kx + 3 * k, ky, 3 * k, 16 * k);
    g.fillRect(kx + 28 * k, ky, 3 * k, 16 * k);
    if (night > 0.4) {
      g.fillStyle = "#ffd166";
      g.fillRect(kx + 13 * k, ky - 11 * k, 7 * k, 6 * k);
    }
    if (duyung) {
      const q = duyung.t / 2.4;
      g.save();
      g.translate(duyung.x + q * 120 * k, S - 4 * k - Math.sin(Math.PI * q) * 40 * k);
      g.rotate(-0.8 + q * 1.6);
      g.fillStyle = "#0a1020";
      g.beginPath();
      g.ellipse(0, 0, 14 * k, 5 * k, 0, 0, Math.PI * 2);
      g.arc(12 * k, -3 * k, 4 * k, 0, Math.PI * 2);
      g.moveTo(-12 * k, 0);
      g.lineTo(-24 * k, -7 * k);
      g.lineTo(-22 * k, 6 * k);
      g.fill();
      g.restore();
    }
    // Water.
    const sea = g.createLinearGradient(0, S, 0, H);
    sea.addColorStop(0, seaTop);
    sea.addColorStop(1, seaLow);
    g.fillStyle = sea;
    g.beginPath();
    g.moveTo(-20, H + 20);
    for (let x = -20; x <= W + 20; x += 6) g.lineTo(x, S + wave(x));
    g.lineTo(W + 20, H + 20);
    g.fill();
    // Foam along the top of the water.
    g.strokeStyle = "rgba(255,255,255,.55)";
    g.lineWidth = 2.5 * k;
    g.beginPath();
    for (let x = -20; x <= W + 20; x += 6) g.lineTo(x, S + wave(x));
    g.stroke();
    // Light from above: rays by day, a moon path at night.
    g.save();
    g.globalCompositeOperation = "lighter";
    if (night < 0.7 && !rain) {
      for (let i = 0; i < 5; i++) {
        const x0 = W * (0.12 + i * 0.2) + Math.sin(clock * 0.3 + i) * 20 * k;
        const ray = g.createLinearGradient(0, S, 0, H);
        ray.addColorStop(0, `rgba(255,255,255,${0.07 * (1 - night)})`);
        ray.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = ray;
        g.beginPath();
        g.moveTo(x0, S);
        g.lineTo(x0 + 28 * k, S);
        g.lineTo(x0 + 110 * k, H);
        g.lineTo(x0 + 50 * k, H);
        g.fill();
      }
    }
    g.fillStyle = day ? "rgba(255,240,190,.25)" : "rgba(240,240,220,.18)";
    for (let i = 0; i < 7; i++) g.fillRect(skyBody.x - 30 * k + Math.sin(clock * 2 + i) * 14 * k, S + (6 + i * 7) * k, (60 - i * 7) * k, 1.6 * k);
    g.restore();
    // Caustics shimmering near the top of the water.
    g.strokeStyle = "rgba(255,255,255,.05)";
    g.lineWidth = 2 * k;
    for (let j = 0; j < 4; j++) {
      g.beginPath();
      for (let x = 0; x <= W; x += 12) g.lineTo(x, S + (20 + j * 26) * k + Math.sin(x * 0.03 + clock * (1 + j * 0.3) + j) * 6 * k);
      g.stroke();
    }
    // Plankton drifting up.
    g.fillStyle = "rgba(220,240,255,.25)";
    for (const m of motes) g.fillRect(m.x * W + Math.sin(clock + m.v * 9) * 6 * k, S + m.y * (H - S), 1.5 * k, 1.5 * k);
    // The seabed: dunes, rocks and swaying weed.
    const sand = g.createLinearGradient(0, floor() - 20 * k, 0, H);
    sand.addColorStop(0, "#c9a86b");
    sand.addColorStop(1, "#6b5434");
    g.fillStyle = sand;
    g.beginPath();
    g.moveTo(-10, H + 10);
    for (let x = -10; x <= W + 10; x += 10) g.lineTo(x, floor() - 8 * k * Math.sin(x * 0.01) - 6 * k);
    g.lineTo(W + 10, H + 10);
    g.fill();
    g.fillStyle = "#3a4048";
    for (const [rx, rw] of [[0.35, 40], [0.72, 56], [0.9, 30]]) {
      g.beginPath();
      g.ellipse(rx * W, floor() - 4 * k, rw * k, rw * 0.45 * k, 0, Math.PI, 0);
      g.fill();
    }
    g.lineCap = "round";
    for (const [cx, col] of [[0.22, "#ff7a8a"], [0.47, "#ffb347"], [0.63, "#c77dff"], [0.86, "#ff7a8a"]] as const) {
      const x0 = cx * W, y0 = floor() - 2 * k;
      for (const [lw, c] of [[9, shadeOf(col)], [6, col]] as const) {
        g.strokeStyle = c;
        g.lineWidth = lw * k;
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x0, y0 - 30 * k);
        g.moveTo(x0, y0 - 14 * k);
        g.quadraticCurveTo(x0 - 14 * k, y0 - 16 * k, x0 - 16 * k, y0 - 34 * k);
        g.moveTo(x0, y0 - 20 * k);
        g.quadraticCurveTo(x0 + 14 * k, y0 - 22 * k, x0 + 14 * k, y0 - 42 * k);
        g.stroke();
      }
    }
    for (let i = 0; i < 16; i++) {
      const bx = (((i * 97) % 100) / 100) * W, ht = (40 + ((i * 37) % 50)) * k;
      const weed = () => {
        g.beginPath();
        g.moveTo(bx, floor());
        g.quadraticCurveTo(bx + Math.sin(clock + i) * 12 * k, floor() - ht / 2, bx + Math.sin(clock * 1.2 + i) * 18 * k, floor() - ht);
        g.stroke();
      };
      g.strokeStyle = "#173d22";
      g.lineWidth = 8 * k;
      weed();
      g.strokeStyle = i % 3 ? "#3f9a4f" : "#5cbf5f";
      g.lineWidth = 5 * k;
      weed();
    }
    // Fish.
    for (const f of fish) {
      if (leap && leap.sw === f) continue;
      const wag = Math.sin(clock * (f.mode === "hooked" ? 22 : f.mode === "nibble" ? 16 : 6) + f.phase);
      if (f.ghost) g.globalAlpha = 0.35 + 0.25 * Math.sin(clock * 4 + f.phase);
      drawFish(g, f.x, f.y, lenOf(f), f.dir, { kind: f.kind, wag, ghost: f.ghost, crown: f.crown, glint: Math.sin(clock * 3 + f.phase) });
      g.globalAlpha = 1;
    }
    if (hooked && !fish.includes(hooked) && state === "reeling") drawFish(g, hooked.x, hooked.y, lenOf(hooked), -1, { kind: hooked.kind, wag: 0, glint: 1 });
    // Bubbles from the fish now and then.
    g.strokeStyle = "rgba(220,240,255,.5)";
    g.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const bx = ((i * 0.13 + 0.05) % 1) * W + Math.sin(clock * 2 + i) * 4;
      const by = floor() - ((clock * 40 * k + i * 70 * k) % (floor() - S));
      g.beginPath();
      g.arc(bx, by, (1.5 + (i % 3)) * k, 0, Math.PI * 2);
      g.stroke();
    }
    // The boat and the angler.
    const b = boat();
    const tilt = Math.sin(clock * 1.4) * 0.04;
    g.save();
    g.translate(b.x, b.y);
    g.rotate(tilt);
    g.fillStyle = "#7a4b2a";
    g.beginPath();
    g.moveTo(-70 * k, -14 * k);
    g.quadraticCurveTo(-60 * k, 14 * k, -20 * k, 14 * k);
    g.lineTo(30 * k, 14 * k);
    g.quadraticCurveTo(70 * k, 12 * k, 80 * k, -16 * k);
    g.lineTo(-70 * k, -14 * k);
    g.fill();
    g.fillStyle = "#a8683a";
    g.fillRect(-68 * k, -16 * k, 146 * k, 5 * k);
    g.fillStyle = "#e5484d";
    g.fillRect(-50 * k, -6 * k, 110 * k, 3 * k);
    // Angler: body, head, caping hat; arms towards the rod.
    g.fillStyle = acc;
    g.beginPath();
    g.roundRect(10 * k, -58 * k, 22 * k, 44 * k, 8 * k);
    g.fill();
    g.fillStyle = "#e0b48a";
    g.beginPath();
    g.arc(21 * k, -68 * k, 10 * k, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#d9c08a";
    g.beginPath();
    g.moveTo(3 * k, -71 * k);
    g.lineTo(21 * k, -88 * k);
    g.lineTo(39 * k, -71 * k);
    g.fill();
    g.restore();
    // Rod, bending while something pulls.
    const t = tip();
    g.strokeStyle = "#c9a46a";
    g.lineWidth = 3 * k;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(b.x + 26 * k, b.y - 40 * k);
    g.quadraticCurveTo(b.x + 55 * k, b.y - 78 * k, t.x, t.y);
    g.stroke();
    // Line, float and lure.
    if (state !== "ready" && state !== "charging" && state !== "over" && !(state === "result" && !leap)) {
      const floatY = state === "bite" ? S + 10 * k : nibbleAt && state === "waiting" ? S + wave(lureP.x) + Math.max(0, Math.sin(clock * 18)) * 4 * k : S + wave(lureP.x) - 2 * k;
      const fx = state === "flying" ? lureP.x : lureP.x;
      const tense = state === "reeling" && reel && !inZone(reel);
      g.strokeStyle = tense ? "rgba(255,120,110,.95)" : "rgba(235,235,235,.85)";
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(t.x, t.y);
      if (state === "flying") g.lineTo(lureP.x, lureP.y);
      else {
        g.quadraticCurveTo((t.x + fx) / 2, Math.max(t.y, floatY) - (state === "reeling" ? 0 : 20 * k), fx, floatY);
        g.lineTo(lureP.x, lureP.y);
      }
      g.stroke();
      if (state !== "flying" && state !== "reeling") {
        g.fillStyle = "#fff";
        g.beginPath();
        g.arc(fx, floatY, 5 * k, 0, Math.PI);
        g.fill();
        g.fillStyle = "#e5484d";
        g.beginPath();
        g.arc(fx, floatY, 5 * k, Math.PI, 0);
        g.fill();
      }
      if (state !== "reeling") {
        g.fillStyle = lure().id === "glow" ? `rgba(160,255,200,${0.6 + 0.4 * Math.sin(clock * 5)})` : lure().id === "spinner" ? "#d0d7de" : lure().id === "shrimp" ? "#ff9e7a" : "#d97a6a";
        g.beginPath();
        g.ellipse(lureP.x, lureP.y, 4 * k, 2.5 * k, Math.sin(clock * 3) * 0.4, 0, Math.PI * 2);
        g.fill();
      }
    }
    // The catch, flying out of the water and spinning.
    if (leap) {
      g.save();
      g.translate(leap.x, leap.y);
      g.rotate(Math.atan2(leap.vy, leap.vx) * 0.5 + Math.sin(leap.spin) * 0.3);
      drawFish(g, 0, 0, lenOf(leap.sw), -1, { kind: leap.sw.kind, wag: Math.sin(leap.t * 30), ghost: leap.sw.ghost, crown: leap.sw.crown, glint: 1 });
      g.restore();
    }
    // Rings on the water.
    g.lineWidth = 1.5 * k;
    for (const r of rings) {
      g.strokeStyle = `rgba(230,245,255,${Math.max(0, 0.6 - r.life * 0.5)})`;
      g.beginPath();
      g.ellipse(r.x, r.y, (6 + r.life * 40) * k, (2 + r.life * 8) * k, 0, 0, Math.PI * 2);
      g.stroke();
    }
    // Rain.
    if (rain) {
      g.strokeStyle = "rgba(200,220,255,.35)";
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < 110; i++) {
        const x = ((((i * 137.5 + clock * 500) % (W + 100)) + W) % (W + 100)) - 50;
        const y = ((i * 61 + clock * 900) % (H + 40)) - 20;
        g.moveTo(x, y);
        g.lineTo(x - 4, y + 14);
      }
      g.stroke();
    }
    // Particles and pop-ups.
    for (const q of parts) {
      g.globalAlpha = Math.max(0, 1 - q.life / q.max);
      g.fillStyle = q.col;
      g.beginPath();
      g.arc(q.x, q.y, q.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.textAlign = "center";
    for (const q of pops) {
      g.globalAlpha = Math.max(0, 1 - q.life / 1.4);
      g.font = `800 ${26 * k}px system-ui, sans-serif`;
      g.fillStyle = "rgba(0,0,0,.5)";
      g.fillText(q.text, q.x + 2, q.y + 2);
      g.fillStyle = q.col;
      g.fillText(q.text, q.x, q.y);
    }
    g.globalAlpha = 1;
    if (state === "bite") {
      const s = 1 + Math.abs(Math.sin(clock * 14)) * 0.3;
      g.font = `900 ${44 * k * s}px system-ui, sans-serif`;
      g.fillStyle = "#ffd166";
      g.fillText("!", lureP.x, S - 30 * k);
    }
    g.textAlign = "start";
    if (state === "charging") powerArc(t.x, t.y, acc);
    if (state === "reeling" && reel && hooked) reelBar(reel, hooked);
    hud();
    // Big banner: pops in, holds, fades.
    if (banner) {
      const a = Math.min(1, banner.life * 6, (2 - banner.life) * 2);
      const sc = 1 + Math.max(0, 0.2 - banner.life) * 2.5;
      g.save();
      g.globalAlpha = Math.max(0, a);
      g.translate(W / 2, H * 0.42);
      g.scale(sc, sc);
      g.textAlign = "center";
      g.font = `900 ${52 * k}px system-ui, sans-serif`;
      g.lineWidth = 6 * k;
      g.strokeStyle = "rgba(0,0,0,.45)";
      g.strokeText(banner.text, 0, 0);
      g.fillStyle = banner.col;
      g.fillText(banner.text, 0, 0);
      if (banner.sub) {
        g.font = `600 ${20 * k}px system-ui, sans-serif`;
        g.fillStyle = "rgba(255,255,255,.9)";
        g.fillText(banner.sub, 0, 34 * k);
      }
      g.restore();
    }
    if (flash) ((g.fillStyle = `rgba(255,255,255,${flash * 0.5})`), g.fillRect(-20, -20, W + 40, H + 40));
    g.restore();
  }

  /** The cast power: an arc filling around the rod tip. */
  function powerArc(x: number, y: number, acc: string) {
    const R = 30 * k;
    g.lineWidth = 7 * k;
    g.lineCap = "round";
    g.strokeStyle = "rgba(0,0,0,.4)";
    g.beginPath();
    g.arc(x, y, R, Math.PI * 0.8, Math.PI * 2.2);
    g.stroke();
    g.strokeStyle = power >= 0.96 ? "#7ee787" : acc;
    g.beginPath();
    g.arc(x, y, R, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * power));
    g.stroke();
  }

  /** The reel bar on the right: the zone, the fish, and the catch bar beside it. */
  function reelBar(r: Reel, sw: Swimmer) {
    const bw = 46 * k, bh = H * 0.62, bx = W - bw - 70 * k, by = H * 0.19;
    const inside = inZone(r);
    g.save();
    if (!inside) g.translate((rng() - 0.5) * 2 * k, 0);
    g.fillStyle = "rgba(8,16,24,.75)";
    g.beginPath();
    g.roundRect(bx - 10 * k, by - 10 * k, bw + 48 * k, bh + 20 * k, 14 * k);
    g.fill();
    const col = g.createLinearGradient(0, by, 0, by + bh);
    col.addColorStop(0, "#1e6e8c");
    col.addColorStop(1, "#06202c");
    g.fillStyle = col;
    g.beginPath();
    g.roundRect(bx, by, bw, bh, 10 * k);
    g.fill();
    const zy = by + bh * (1 - r.zone - r.size);
    g.fillStyle = inside ? "rgba(126,231,135,.55)" : "rgba(126,231,135,.3)";
    g.strokeStyle = inside ? "#7ee787" : "rgba(126,231,135,.6)";
    g.lineWidth = 2 * k;
    g.beginPath();
    g.roundRect(bx + 3 * k, zy, bw - 6 * k, bh * r.size, 8 * k);
    g.fill();
    g.stroke();
    drawFish(g, bx + bw / 2, by + bh * (1 - r.fish), bw * 0.85, 1, { kind: sw.kind, wag: Math.sin(clock * 20), ghost: sw.ghost, crown: sw.crown });
    // Catch bar.
    const px0 = bx + bw + 12 * k, pw = 14 * k;
    g.fillStyle = "rgba(255,255,255,.12)";
    g.beginPath();
    g.roundRect(px0, by, pw, bh, 7 * k);
    g.fill();
    const fill = g.createLinearGradient(0, by + bh, 0, by);
    fill.addColorStop(0, "#e5484d");
    fill.addColorStop(0.4, "#ffb02e");
    fill.addColorStop(1, "#7ee787");
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(px0, by + bh * (1 - r.progress), pw, bh * r.progress, 7 * k);
    g.fill();
    g.restore();
    if (reelHint) {
      g.font = `600 ${15 * k}px system-ui, sans-serif`;
      g.fillStyle = "rgba(255,255,255,.9)";
      g.textAlign = "right";
      g.fillText("Hold to lift the green zone", bx - 18 * k, by + bh / 2);
      g.fillText("Keep the fish inside it", bx - 18 * k, by + bh / 2 + 20 * k);
      g.textAlign = "start";
    }
  }

  /** Top bar inside the game: timer and combo in a tournament, the tackle in use. */
  function hud() {
    g.font = `600 ${14 * k}px system-ui, sans-serif`;
    g.fillStyle = "rgba(0,0,0,.35)";
    const text = `${rod().name} · ${lure().name}`;
    const tw = g.measureText(text).width;
    g.beginPath();
    g.roundRect(W - tw - 28 * k, 12 * k, tw + 16 * k, 24 * k, 12 * k);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.85)";
    g.fillText(text, W - tw - 20 * k, 29 * k);
    const daily = dailyDone ? "Today's catch: done" : `Today's catch: ${FISH_SPECS[dailyKind()].name} · +20 coins`;
    const dw = g.measureText(daily).width;
    g.fillStyle = "rgba(0,0,0,.35)";
    g.beginPath();
    g.roundRect(W - dw - 28 * k, 42 * k, dw + 16 * k, 24 * k, 12 * k);
    g.fill();
    g.fillStyle = dailyDone ? "#7ee787" : "#ffd166";
    g.fillText(daily, W - dw - 20 * k, 59 * k);
    if (mode === "tour" && state !== "over") {
      const left = Math.max(0, Math.ceil(countdown > 0 ? TOUR_SECS : tourLeft));
      const txt = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      g.textAlign = "center";
      g.font = `800 ${34 * k}px system-ui, sans-serif`;
      g.fillStyle = left <= 10 && Math.sin(clock * 10) > 0 ? "#ff7b72" : "#ffffff";
      g.fillText(txt, W / 2, 46 * k);
      g.font = `700 ${16 * k}px system-ui, sans-serif`;
      g.fillStyle = "#ffd166";
      g.fillText(`${score} pts${combo > 1 ? `  ·  combo ×${comboBonus(combo)}` : ""}`, W / 2, 70 * k);
      g.textAlign = "start";
    }
  }

  // ---- loop: only while the tab is in front
  let last = 0;
  const frame = (now: number) => {
    if (!canvas.isConnected) return; // tab closed
    requestAnimationFrame(frame);
    const visible = canvas.offsetParent !== null && !document.hidden;
    if (!visible) {
      last = 0;
      holding = false;
      return;
    }
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();
    let dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (stop > 0) ((stop -= dt), (dt = 0)); // hit-stop: a beat of stillness on a strike
    if (!paused) update(dt);
    draw();
    if (paused) {
      g.fillStyle = "rgba(0,0,0,.5)";
      g.fillRect(0, 0, W, H);
      g.textAlign = "center";
      g.fillStyle = "#ffffff";
      g.font = `800 ${40 * k}px system-ui, sans-serif`;
      g.fillText("Paused", W / 2, H / 2);
      g.font = `600 ${16 * k}px system-ui, sans-serif`;
      g.fillText("Press P or click to carry on", W / 2, H / 2 + 30 * k);
      g.textAlign = "start";
    }
    canvas.dataset.state = paused ? "paused" : state;
  };
  requestAnimationFrame(frame);
  showScore();

  const freeBtn = h("button", { type: "button", onclick: () => startFree() }, "Free fishing");
  const tourBtn = h("button", { type: "button", class: "primary", onclick: () => startTour() }, "Tournament · 2 min");
  return h(
    "div",
    { class: "fish-page" },
    h(
      "div",
      { class: "fish-head" },
      h("h1", {}, "Fishing ", h("span", { class: "badge beta" }, "Beta")),
      h(
        "div",
        { class: "fish-head-right" },
        scoreEl,
        freeBtn,
        tourBtn,
        h("button", { type: "button", onclick: () => openTackle(tackle, () => (save(TACKLE_KEY, tackle), showScore())) }, "Tackle"),
        h("button", { type: "button", onclick: () => openBook(book, best) }, "Fish book"),
        h("button", { type: "button", onclick: () => ((paused = true), void showMedals("fishing", MEDALS).then(() => ((paused = false), canvas.focus()))) }, "Medals"),
      ),
    ),
    h("p", { class: "muted small fish-help" }, "Hold to cast · move the lure with the mouse or ↑ ↓, click to twitch it · when the float goes under, click · then hold to lift the green zone and keep the fish in it · Esc cuts the line · P pauses."),
    canvas,
    status,
    log,
  );
}
