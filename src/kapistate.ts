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
}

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
  return { name: "Kapi", fish: 0, gold: false, coral: false, router: false, since: today };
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
