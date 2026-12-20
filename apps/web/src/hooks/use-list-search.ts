"use client";

import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { debounce, useQueryState } from "nuqs";
import { useDeferredValue } from "react";

import { searchParam } from "@/modules/payments/search-params";

const SEARCH_WAIT_MS = 300;

/**
 * Search box state for a list, kept in `?q=`.
 *
 * - `text` updates on every keystroke, so the box never lags.
 * - The URL is written once typing pauses (nuqs `limitUrlUpdates`), so history isn't
 *   filled with one entry per letter.
 * - `term` is what queries and filters should use: debounced, then deferred so React
 *   renders the new results as a transition and keeps typing responsive.
 */
export function useListSearch() {
  const [text, setText] = useQueryState(
    "q",
    searchParam.withOptions({ limitUrlUpdates: debounce(SEARCH_WAIT_MS) }),
  );
  const [debounced] = useDebouncedValue(text, { wait: SEARCH_WAIT_MS });
  const term = useDeferredValue(debounced);

  return { text, setText, term, searching: text !== term };
}
