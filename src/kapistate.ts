// Kapi the companion: what it remembers between runs. Pure, so it can be tested.
// Kept in this PC's local storage like the fishing scores: a name, a fish count
// and a few unlocks. Never anything about terminals, servers or commands.

export interface KapiSave {
  name: string;
  fish: number;
  gold: boolean;
  coral: boolean;
  router: boolean;
  since: number; // day number (days since 1970, local) Kapi first appeared
  // Care, 0..100 each: full, happy, rested, clean.
  hunger: number;
  fun: number;
  energy: number;
  clean: number;
  /** When the needs were last brought up to date (ms). */
  at: number;
  /** Lights off: Kapi sleeps and gets its energy back. */
  asleep: boolean;
  coins: number;
  /** Caught fish waiting to be eaten, by kind. */
  pantry: Record<string, number>;
  /** Things bought in the shop. */
  owned: ShopItem[];
  /** Last day the daily coins were given. */
  paid: number;
}

export type ShopItem = "castle" | "lamp" | "duck" | "disco" | "chest" | "songkok";
export const SHOP: { id: ShopItem; name: string; price: number }[] = [
  { id: "duck", name: "Rubber duck", price: 20 },
  { id: "castle", name: "Sand castle", price: 40 },
  { id: "lamp", name: "Lava lamp", price: 60 },
  { id: "songkok", name: "Songkok", price: 80 },
  { id: "chest", name: "Treasure chest", price: 120 },
  { id: "disco", name: "Disco ball", price: 200 },
];
export type Need = "hunger" | "fun" | "energy" | "clean";
export const NEEDS: Need[] = ["hunger", "fun", "energy", "clean"];

export const STAGES = [
  { px: 1, next: 3 },
  { px: 1.35, next: 8 },
  { px: 1.7, next: Infinity },
] as const;

/** One siakap in ten thousand wears a crown. */
export const ROYAL_ODDS = 1 / 10_000;
export const isRoyal = (r = Math.random()) => r < ROYAL_ODDS;

export const dayNumber = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);

export function fresh(today = dayNumber()): KapiSave {
  return { name: "Kapi", fish: 0, gold: false, coral: false, router: false, since: today, hunger: 80, fun: 80, energy: 90, clean: 90, at: Date.now(), asleep: false, coins: 20, pantry: {}, owned: [], paid: today };
}

/** Only well-formed values survive; anything else falls back to a fresh Kapi. */
export function parseSave(raw: string | null, today = dayNumber()): KapiSave {
  const f = fresh(today);
  let v: unknown;
  try {
    v = JSON.parse(raw ?? "null");
  } catch {
    return f;
  }
  if (!v || typeof v !== "object") return f;
  const o = v as Record<string, unknown>;
  const int = (x: unknown, max: number) => (Number.isInteger(x) && (x as number) >= 0 && (x as number) <= max ? (x as number) : null);
  return {
    name: cleanName(typeof o.name === "string" ? o.name : "") || f.name,
    fish: int(o.fish, 1_000_000) ?? 0,
    gold: o.gold === true,
    coral: o.coral === true,
    router: o.router === true,
    since: Math.min(int(o.since, 1_000_000) ?? today, today),
    hunger: int(o.hunger, 100) ?? f.hunger,
    fun: int(o.fun, 100) ?? f.fun,
    energy: int(o.energy, 100) ?? f.energy,
    clean: int(o.clean, 100) ?? f.clean,
    at: typeof o.at === "number" && Number.isFinite(o.at) ? Math.min(o.at, Date.now()) : f.at,
    asleep: o.asleep === true,
    coins: int(o.coins, 10_000_000) ?? f.coins,
    pantry: Object.fromEntries(
      Object.entries(o.pantry && typeof o.pantry === "object" ? (o.pantry as Record<string, unknown>) : {})
        .filter(([k, n]) => /^[a-z]{1,12}$/.test(k) && int(n, 10_000) !== null && (n as number) > 0)
        .map(([k, n]) => [k, n as number]),
    ),
    owned: Array.isArray(o.owned) ? SHOP.map((i) => i.id).filter((id) => (o.owned as unknown[]).includes(id)) : [],
    paid: int(o.paid, 1_000_000) ?? today,
  };
}

/** Names are shown as plain text; this just keeps them short and printable. */
export function cleanName(s: string): string {
  return s.replace(/[\p{C}]/gu, "").trim().slice(0, 16);
}

export function stageOf(fish: number): number {
  return fish >= STAGES[1].next ? 2 : fish >= STAGES[0].next ? 1 : 0;
}

/** Fish still needed for the next stage, and progress (0..1) toward it. */
export function growth(fish: number): { left: number; progress: number } {
  const st = stageOf(fish);
  if (st === 2) return { left: 0, progress: 1 };
  const prev = st ? STAGES[st - 1].next : 0;
  const next = STAGES[st].next;
  return { left: next - fish, progress: (fish - prev) / (next - prev) };
}

export type Unlock = "coral" | "router" | "rock";

/** Feed Kapi; returns what changed so the UI can say so. */
export function feed(s: KapiSave, golden: boolean): { grew: boolean; unlocked: Unlock[] } {
  const before = stageOf(s.fish);
  s.fish += golden ? 2 : 1;
  const unlocked: Unlock[] = [];
  if (golden && !s.gold) {
    s.gold = true;
    unlocked.push("rock");
  }
  if (!s.coral && s.fish >= 2) {
    s.coral = true;
    unlocked.push("coral");
  }
  return { grew: stageOf(s.fish) > before, unlocked };
}

/** Clean runs only count for this run of the app; the router unlock is kept. */
export function cleanRun(s: KapiSave, runs: number): Unlock[] {
  if (s.router || runs < 5) return [];
  s.router = true;
  return ["router"];
}

export type Festival = "raya" | "cny" | "deepavali";
// First days (Malaysia). shortcut: lunar dates listed only up to 2030 and may be a day off; add years before then.
const FESTIVALS: [Festival, number, number, string[]][] = [
  ["raya", -3, 30, ["2026-03-20", "2027-03-10", "2028-02-27", "2029-02-14", "2030-02-04"]],
  ["cny", -3, 15, ["2026-02-17", "2027-02-06", "2028-01-26", "2029-02-13", "2030-02-03"]],
  ["deepavali", -3, 7, ["2026-11-08", "2027-10-28", "2028-10-17", "2029-11-05", "2030-10-26"]],
];
/** Festivals whose weeks include this day (from a few days before). */
export function festivals(d = new Date()): Festival[] {
  const today = dayNumber(d);
  return FESTIVALS.filter(([, before, after, days]) =>
    days.some((s) => {
      const off = today - Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8)) / 86_400_000;
      return off >= before && off <= after;
    }),
  ).map(([f]) => f);
}

// Points lost per hour (energy comes back while asleep). Hours away from the app
// count at half speed and never take a need below 15: coming back is not a punishment.
const DECAY: Record<Need, number> = { hunger: 5, fun: 4, energy: 3, clean: 2.5 };
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** Bring the needs up to `now`. `away` = the app wasn't open in between. */
export function tick(s: KapiSave, now: number, away = false) {
  const hrs = Math.max(0, (now - s.at) / 3_600_000) * (away ? 0.5 : 1);
  if (hrs < 1 / 120) return; // less than 30 s: keep the remainder
  for (const n of NEEDS) {
    const d = n === "energy" && s.asleep ? -12 : DECAY[n];
    const v = s[n] - d * hrs;
    s[n] = clamp(away && d > 0 ? Math.max(Math.min(s[n], 15), v) : v);
  }
  if (s.asleep && s.energy >= 100) s.asleep = false;
  s.at = now;
}

/** The lowest need, if it is low enough to show. */
export function neediest(s: KapiSave): Need | null {
  const n = NEEDS.reduce((a, b) => (s[b] < s[a] ? b : a));
  return s[n] < 30 ? n : null;
}

/** Eat one fish from the pantry (the best one first). Returns its kind, or null if empty. */
const TASTE = ["golden", "giant", "siakap", "kembung", "keli", "tilapia"];
export function eat(s: KapiSave): string | null {
  const kind = TASTE.find((k) => s.pantry[k]);
  if (!kind) return null;
  if (!--s.pantry[kind]) delete s.pantry[kind];
  s.hunger = clamp(s.hunger + (kind === "golden" || kind === "giant" ? 45 : 25));
  s.clean = clamp(s.clean - 4);
  return kind;
}

export function care(s: KapiSave, what: "play" | "clean" | "lights") {
  if (what === "play") ((s.fun = clamp(s.fun + 20)), (s.energy = clamp(s.energy - 6)), (s.hunger = clamp(s.hunger - 3)));
  else if (what === "clean") s.clean = 100;
  else s.asleep = !s.asleep;
}

export function buy(s: KapiSave, id: ShopItem): boolean {
  const item = SHOP.find((i) => i.id === id);
  if (!item || s.owned.includes(id) || s.coins < item.price) return false;
  s.coins -= item.price;
  s.owned.push(id);
  return true;
}

/** Ten coins the first time Kapi is seen each day. */
export function dailyCoins(s: KapiSave, today = dayNumber()): number {
  if (s.paid >= today) return 0;
  s.paid = today;
  s.coins += 10;
  return 10;
}

/** Coins for a catch: one per ten points, at least one for anything worth points. */
export const coinsFor = (pts: number) => (pts > 0 ? Math.max(1, Math.round(pts / 10)) : 0);
