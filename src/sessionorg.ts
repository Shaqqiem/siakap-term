import { matchesSearch } from "./searchmatch.ts";
import type { Session } from "./api";

export function sessionMatches(s: Session, query: string): boolean {
  return matchesSearch(query, s.name, s.host, s.user, s.folder, s.environment ?? "", ...(s.tags ?? []));
}
export function sessionColor(color?: string): string {
  return ["red", "amber", "green", "blue", "purple"].includes(color ?? "") ? `session-color-${color}` : "";
}
