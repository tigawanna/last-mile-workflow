import { parseAsInteger } from "nuqs";

/** Rows per table page. Tables with this many rows or fewer show no pager. */
export const PAGE_SIZE = 50;

/** `?page=` in the URL, 1-based. Page 1 is left out of the URL. */
export const pageParam = parseAsInteger.withDefault(1);

export type Page<T> = {
  rows: T[];
  total: number;
  /** The page actually shown; lower than requested when rows were removed. */
  page: number;
};

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

export function clampPage(page: number, total: number): number {
  return Math.min(Math.max(1, page), pageCount(total));
}

/** Inclusive row range for Supabase's `.range(from, to)`. */
export function pageRange(page: number): { from: number; to: number } {
  const from = (Math.max(1, page) - 1) * PAGE_SIZE;
  return { from, to: from + PAGE_SIZE - 1 };
}

/** Slices an in-memory list, for tables whose filters run in the browser. */
export function paginate<T>(rows: T[], page: number): Page<T> {
  const current = clampPage(page, rows.length);
  const { from } = pageRange(current);
  return { rows: rows.slice(from, from + PAGE_SIZE), total: rows.length, page: current };
}
