export const SEARCH_HISTORY_KEY = "concordia-search-history";
export const SEARCH_HISTORY_EVENT = "concordia-search-history-updated";
export const MAX_SEARCH_HISTORY = 6;

export type SearchHistoryEntry = {
  term: string;
  subtitle?: string;
  href?: string;
  kind?: "query" | "person";
};

function normalizeEntry(rawItem: unknown): SearchHistoryEntry | null {
  if (typeof rawItem === "string") {
    const term = rawItem.trim();
    return term ? { term, kind: "query" } : null;
  }
  if (rawItem && typeof rawItem === "object") {
    const candidate = rawItem as Record<string, unknown>;
    const term = typeof candidate.term === "string" ? candidate.term.trim() : "";
    if (!term) return null;
    const subtitle = typeof candidate.subtitle === "string" ? candidate.subtitle.trim() : undefined;
    const href = typeof candidate.href === "string" && candidate.href.startsWith("/") ? candidate.href : undefined;
    const kind = candidate.kind === "person" ? "person" : "query";
    return { term, subtitle, href, kind };
  }
  return null;
}

/** Read saved search history entries from localStorage safely (supports legacy string arrays). */
export function readSearchHistory(): SearchHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeEntry)
      .filter((entry): entry is SearchHistoryEntry => entry !== null);
  } catch {
    return [];
  }
}

/** Save a search query or visited person at the front of history and notify listeners. */
export function saveSearchHistoryEntry(input: string | SearchHistoryEntry): SearchHistoryEntry[] {
  const entry = typeof input === "string"
    ? { term: input.trim(), kind: "query" as const }
    : { ...input, term: input.term.trim() };

  if (!entry.term || typeof window === "undefined") return [];

  const current = readSearchHistory();
  const updated = [
    entry,
    ...current.filter((item) => item.term.toLowerCase() !== entry.term.toLowerCase()),
  ].slice(0, MAX_SEARCH_HISTORY);

  try {
    window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event(SEARCH_HISTORY_EVENT));
  } catch {
    // Ignore storage errors (private mode / quota exceeded)
  }
  return updated;
}

/** Save a plain search query string to history. */
export function saveSearchHistoryTerm(term: string): SearchHistoryEntry[] {
  return saveSearchHistoryEntry(term);
}

/** Remove one entry from saved search history and notify listeners. */
export function removeSearchHistoryTerm(term: string): SearchHistoryEntry[] {
  if (typeof window === "undefined") return [];
  const updated = readSearchHistory().filter((item) => item.term !== term);
  try {
    window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event(SEARCH_HISTORY_EVENT));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

/** Clear all saved search history and notify listeners. */
export function clearSearchHistory(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SEARCH_HISTORY_KEY);
    window.dispatchEvent(new Event(SEARCH_HISTORY_EVENT));
  } catch {
    // Ignore storage errors
  }
}
