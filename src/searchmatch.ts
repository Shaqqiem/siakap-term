/** Match every query word, regardless of order or case. */
export function matchesSearch(query: string, ...fields: string[]): boolean {
  const text = fields.join(" ").toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every((word) => text.includes(word));
}
