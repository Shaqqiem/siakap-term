// Game medals: the rules, kept free of the DOM so they can be unit-tested.

export interface Medal { id: string; name: string; about: string; coins: number }
/** game id -> medal id -> date won (YYYY-MM-DD). */
export type MedalBook = Record<string, Record<string, string>>;

/** Reads a saved book, dropping anything that isn't game -> medal -> date text. */
export function parseBook(raw: string | null): MedalBook {
  const out: MedalBook = {};
  try {
    const v = JSON.parse(raw ?? "{}");
    if (!v || typeof v !== "object" || Array.isArray(v)) return out;
    for (const [game, won] of Object.entries(v)) {
      if (!won || typeof won !== "object" || Array.isArray(won)) continue;
      for (const [id, day] of Object.entries(won as Record<string, unknown>)) if (typeof day === "string" && day.length <= 10) (out[game] ??= {})[id] = day;
    }
  } catch {
    /* a broken save starts empty */
  }
  return out;
}

/** Marks a medal won; true only the first time. */
export function win(book: MedalBook, game: string, id: string, day: string): boolean {
  if (book[game]?.[id]) return false;
  (book[game] ??= {})[id] = day;
  return true;
}
