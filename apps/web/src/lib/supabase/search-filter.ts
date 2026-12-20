/**
 * Builds a PostgREST `or` filter that matches `search` anywhere in any of `columns`
 * (case-insensitive), for `query.or(...)`. Characters that are syntax inside `or=(...)`
 * are dropped. Returns null for an empty search.
 */
export function ilikeAny(columns: readonly string[], search: string): string | null {
  const term = search.replace(/[^\p{L}\p{N}\s+.@-]/gu, " ").trim();
  if (!term) return null;
  return columns.map((column) => `${column}.ilike.%${term}%`).join(",");
}
