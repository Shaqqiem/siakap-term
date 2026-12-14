// Fishing (Beta): the rules, kept free of the canvas so they can be unit-tested.

export type FishKind = "siakap" | "golden" | "tilapia" | "keli" | "kembung" | "boot" | "giant" | "chest";

/** How a hooked fish moves in the reel bar. */
export type Moves = "smooth" | "dart" | "sinker" | "floater" | "mixed";

export interface FishSpec {
  name: string;
  /** Weight range in kg. */
  kg: [number, number];
  /** Points per kg (a boot is worth nothing). */
  perKg: number;
  /** How hard it is to keep in the reel bar, 0..1. */
  difficulty: number;
  moves: Moves;
  /** Where it swims: 0 = just under the surface, 1 = the bottom. */
  depth: [number, number];
  /** Swimming speed, screen widths per second. */
  speed: number;
  /** Relative chance of biting. */
  weight: number;
}

export const FISH_SPECS: Record<FishKind, FishSpec> = {
  siakap: { name: "Siakap", kg: [1.5, 8], perKg: 30, difficulty: 0.55, moves: "mixed", depth: [0.35, 0.85], speed: 0.06, weight: 30 },
  golden: { name: "Golden siakap", kg: [5, 12], perKg: 150, difficulty: 0.7, moves: "dart", depth: [0.6, 0.95], speed: 0.08, weight: 2 },
  tilapia: { name: "Tilapia", kg: [0.3, 1.5], perKg: 20, difficulty: 0.25, moves: "smooth", depth: [0.05, 0.45], speed: 0.05, weight: 30 },
  keli: { name: "Keli", kg: [0.5, 3], perKg: 25, difficulty: 0.4, moves: "sinker", depth: [0.75, 1], speed: 0.03, weight: 18 },
  kembung: { name: "Kembung", kg: [0.2, 0.6], perKg: 40, difficulty: 0.45, moves: "dart", depth: [0.1, 0.55], speed: 0.12, weight: 18 },
  boot: { name: "Old boot", kg: [0.4, 0.9], perKg: 0, difficulty: 0.05, moves: "sinker", depth: [0.85, 1], speed: 0, weight: 4 },
  giant: { name: "Siakap gergasi", kg: [18, 40], perKg: 40, difficulty: 0.92, moves: "mixed", depth: [0.75, 0.95], speed: 0.035, weight: 0.8 },
  chest: { name: "Treasure chest", kg: [3, 6], perKg: 100, difficulty: 0.15, moves: "sinker", depth: [0.97, 1], speed: 0, weight: 1 },
};

export type Rng = () => number;

/** Pick a kind by its chance of appearing. */
export function pickKind(rng: Rng): FishKind {
  const kinds = Object.keys(FISH_SPECS) as FishKind[];
  const total = kinds.reduce((s, k) => s + FISH_SPECS[k].weight, 0);
  let r = rng() * total;
  for (const k of kinds) {
    r -= FISH_SPECS[k].weight;
    if (r < 0) return k;
  }
  return "siakap";
}

/** A fish's weight in kg, one decimal. */
export function rollWeight(kind: FishKind, rng: Rng): number {
  const [a, b] = FISH_SPECS[kind].kg;
  // Mostly small ones, now and then a big one; never outside the range.
  const t = 0.85 * rng() * rng() + 0.15 * rng();
  return Math.round((a + (b - a) * t) * 10) / 10;
}

export function points(kind: FishKind, kg: number): number {
  return Math.round(FISH_SPECS[kind].perKg * kg);
}

// ------------------------------------------------------------------ tackle

export type RodId = "bamboo" | "fibre" | "carbon" | "legend";
export type LureId = "worm" | "shrimp" | "spinner" | "glow";
export interface Rod { id: RodId; name: string; price: number; /** Height of the catch zone, 0..1. */ zone: number; /** How fast the catch bar fills. */ pull: number }
export interface Lure { id: LureId; name: string; price: number; about: string; /** Bite chance multipliers by kind. */ likes: Partial<Record<FishKind, number>>; /** Waits are multiplied by this. */ wait: number }
export const RODS: Rod[] = [
  { id: "bamboo", name: "Bamboo rod", price: 0, zone: 0.26, pull: 1 },
  { id: "fibre", name: "Fibreglass rod", price: 120, zone: 0.3, pull: 1.12 },
  { id: "carbon", name: "Carbon rod", price: 300, zone: 0.34, pull: 1.25 },
  { id: "legend", name: "Joran Legenda", price: 800, zone: 0.4, pull: 1.4 },
];
export const LURES: Lure[] = [
  { id: "worm", name: "Worm", price: 0, about: "Anything might bite", likes: {}, wait: 1 },
  { id: "shrimp", name: "Live shrimp", price: 60, about: "Siakap love it", likes: { siakap: 2, golden: 2, giant: 1.5 }, wait: 1 },
  { id: "spinner", name: "Spinner", price: 90, about: "Quick bites, kembung", likes: { kembung: 3, tilapia: 0.6 }, wait: 0.6 },
  { id: "glow", name: "Glow lure", price: 200, about: "Big and rare things", likes: { giant: 3, golden: 1.5, chest: 2, boot: 0.5 }, wait: 1.1 },
];

/** Pick what bites, with the lure's likes. */
export function pickBite(rng: Rng, lure: Lure): FishKind {
  const kinds = Object.keys(FISH_SPECS) as FishKind[];
  const w = (k: FishKind) => FISH_SPECS[k].weight * (lure.likes[k] ?? 1);
  let r = rng() * kinds.reduce((s, k) => s + w(k), 0);
  for (const k of kinds) if ((r -= w(k)) < 0) return k;
  return "siakap";
}

/** Seconds until something bites: anywhere from about 1.5 to 20, mostly short. */
export function biteWait(rng: Rng, lure: Lure, rain: boolean, rush: boolean): number {
  const t = 1.5 + 18 * rng() ** 2.2;
  return t * lure.wait * (rain ? 0.7 : 1) * (rush ? 0.55 : 1);
}

// ------------------------------------------------------------------ reeling
// The reel bar: the fish moves up and down on its own; holding lifts the catch
// zone, letting go lets it sink. While the fish is inside the zone the catch
// bar fills; outside it drains. Full = landed, empty = it got away.

export interface Reel {
  /** Fish position in the bar, 0 = bottom, 1 = top. */
  fish: number;
  target: number;
  /** Seconds until the fish picks a new target. */
  next: number;
  /** Bottom of the catch zone. */
  zone: number;
  zv: number;
  size: number;
  pull: number;
  progress: number;
  difficulty: number;
  moves: Moves;
  /** Seconds since the player last held. */
  rest: number;
}

export type ReelResult = "fighting" | "caught" | "escaped";

export function reelStart(kind: FishKind, rod: Rod, harder = 0): Reel {
  const s = FISH_SPECS[kind];
  return { fish: 0.5, target: 0.5, next: 0.5, zone: 0.5 - rod.zone / 2, zv: 0, size: rod.zone, pull: rod.pull, progress: 0.3, difficulty: Math.min(1, s.difficulty + harder), moves: s.moves, rest: 0 };
}

export const inZone = (r: Reel) => r.fish >= r.zone && r.fish <= r.zone + r.size;

export function reelStep(r: Reel, holding: boolean, dt: number, rng: Rng): ReelResult {
  const d = r.difficulty;
  // The fish: picks a new spot now and then (more often, and further, when it's hard).
  r.next -= dt;
  if (r.next <= 0) {
    const jump = 0.15 + d * 0.7;
    const bias = r.moves === "sinker" ? -0.15 : r.moves === "floater" ? 0.15 : 0;
    const dart = r.moves === "dart" || (r.moves === "mixed" && rng() < 0.4);
    r.target = Math.max(0.08, Math.min(1, r.fish + (rng() - 0.5) * 2 * jump + bias));
    r.next = (dart ? 0.25 : 0.6) + rng() * (1.6 - d);
  }
  const speed = (r.moves === "dart" ? 3.2 : r.moves === "smooth" ? 1.1 : 1.8) * (0.6 + d);
  r.fish += (r.target - r.fish) * Math.min(1, speed * dt);
  // The zone: lifted while holding, sinks otherwise, bounces a little off the ends.
  r.zv += (holding ? 1.7 : -1.5) * dt;
  r.zv = Math.max(-0.9, Math.min(0.9, r.zv));
  r.zone += r.zv * dt;
  if (r.zone < 0) ((r.zone = 0), (r.zv = -r.zv * 0.3));
  if (r.zone > 1 - r.size) ((r.zone = 1 - r.size), (r.zv = 0));
  // Not touching the reel for a while is a slack line: nothing comes in.
  r.rest = holding ? 0 : r.rest + dt;
  const slack = r.rest > 3;
  r.progress += (inZone(r) && !slack ? 0.16 * r.pull * (1 - d * 0.35) : -(0.13 + d * 0.1)) * dt;
  if (r.progress >= 1) return "caught";
  if (r.progress <= 0) return "escaped";
  return "fighting";
}

/** Tournament: catches close together build a combo, up to ×3. */
export const comboBonus = (combo: number) => Math.min(3, 1 + 0.25 * Math.max(0, combo - 1));

/** Keep the five best tournament scores, best first. */
export function topScores(list: number[], score: number): number[] {
  return [...list, score].sort((a, b) => b - a).slice(0, 5);
}

/** A repeatable random generator (mulberry32), for tests and fair replays. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The collection book: one page per kind (plus the crowned siakap), kept on this PC. */
export type BookKey = FishKind | "royal" | "ghost";
export interface BookPage {
  n: number;
  bestKg: number;
  /** Day of the first catch, YYYY-MM-DD. */
  first: string;
}
export type Book = Partial<Record<BookKey, BookPage>>;

/** Write a catch into the book. Says whether the kind is new or the weight a record. */
export function record(book: Book, key: BookKey, kg: number, day: string): { isNew: boolean; isRecord: boolean } {
  const p = book[key];
  if (!p) {
    book[key] = { n: 1, bestKg: kg, first: day };
    return { isNew: true, isRecord: false };
  }
  p.n++;
  const isRecord = kg > p.bestKg;
  if (isRecord) p.bestKg = kg;
  return { isNew: false, isRecord };
}

/** Points multiplier for a run of catches in a row: +10% per fish after the first, up to double. */
export function streakBonus(streak: number): number {
  return Math.min(20, 9 + Math.max(1, streak)) / 10;
}

/** Moon phase, 0 = new moon, 0.5 = full moon. */
export function moonPhase(d = new Date()): number {
  const days = (d.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000;
  return (((days / 29.530588853) % 1) + 1) % 1;
}
export const isFullMoon = (d = new Date()) => Math.abs(moonPhase(d) - 0.5) < 0.035;
