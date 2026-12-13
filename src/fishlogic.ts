// Fishing (Beta): the rules, kept free of the canvas so they can be unit-tested.

export type FishKind = "siakap" | "golden" | "tilapia" | "keli" | "kembung" | "boot" | "giant" | "chest";

export interface FishSpec {
  name: string;
  /** Weight range in kg. */
  kg: [number, number];
  /** Points per kg (a boot is worth nothing). */
  perKg: number;
  /** How hard it pulls while being reeled in, 0..1. */
  strength: number;
  /** Where it swims: 0 = just under the surface, 1 = the bottom. */
  depth: [number, number];
  /** Swimming speed, screen widths per second. */
  speed: number;
  /** Relative chance of appearing. */
  weight: number;
}

export const FISH_SPECS: Record<FishKind, FishSpec> = {
  siakap: { name: "Siakap", kg: [1.5, 8], perKg: 30, strength: 0.7, depth: [0.35, 0.85], speed: 0.06, weight: 30 },
  golden: { name: "Golden siakap", kg: [5, 12], perKg: 150, strength: 0.95, depth: [0.6, 0.95], speed: 0.08, weight: 2 },
  tilapia: { name: "Tilapia", kg: [0.3, 1.5], perKg: 20, strength: 0.35, depth: [0.05, 0.45], speed: 0.05, weight: 30 },
  keli: { name: "Keli", kg: [0.5, 3], perKg: 25, strength: 0.5, depth: [0.75, 1], speed: 0.03, weight: 18 },
  kembung: { name: "Kembung", kg: [0.2, 0.6], perKg: 40, strength: 0.4, depth: [0.1, 0.55], speed: 0.12, weight: 18 },
  boot: { name: "Old boot", kg: [0.4, 0.9], perKg: 0, strength: 0.15, depth: [0.85, 1], speed: 0, weight: 4 },
  giant: { name: "Siakap gergasi", kg: [18, 40], perKg: 40, strength: 0.85, depth: [0.75, 0.95], speed: 0.035, weight: 0.8 },
  chest: { name: "Treasure chest", kg: [3, 6], perKg: 100, strength: 0.25, depth: [0.97, 1], speed: 0, weight: 1 },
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

/** While reeling: how far the fish still is (0 = landed), and how tight the line is (1 = snaps). */
export interface Fight {
  distance: number;
  maxLine: number;
  tension: number;
  strength: number;
  /** A burst of pulling: seconds left. */
  surge: number;
}

export type FightResult = "fighting" | "caught" | "snapped" | "escaped";

/**
 * One step of the fight. Holding = reeling in: the fish comes closer but the
 * line gets tighter, more so when it pulls (and during a surge). Letting go
 * eases the line but lets the fish take some back.
 */
export function fightStep(f: Fight, holding: boolean, dt: number, rng: Rng): FightResult {
  if (f.surge > 0) f.surge = Math.max(0, f.surge - dt);
  else if (rng() < f.strength * 0.9 * dt) f.surge = 0.4 + rng() * 0.8;
  const pull = f.strength * (f.surge > 0 ? 1 : 0.35 + 0.3 * rng());
  if (holding) {
    f.distance -= (150 - 70 * pull) * dt;
    f.tension += (0.12 + 0.75 * pull) * dt;
  } else {
    f.distance += 55 * pull * dt;
    f.tension -= 0.55 * dt;
  }
  f.tension = Math.max(0, f.tension);
  if (f.tension >= 1) return "snapped";
  if (f.distance <= 0) return "caught";
  if (f.distance >= f.maxLine) return "escaped";
  return "fighting";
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
