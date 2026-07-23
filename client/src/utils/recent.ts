const MAX_REMEMBERED = 10;

/**
 * Most-recently-used ids per list, kept in localStorage.
 *
 * A user files logs for the same machine on the same site day after day, so the
 * last choice is by far the likeliest next one. Remembering it saves scrolling
 * an alphabetical list of every machine the company owns.
 */
export function readRecent(key: string): string[] {
  try {
    const raw = localStorage.getItem(`recent:${key}`);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    // A corrupt or unavailable store just means no ordering hint.
    return [];
  }
}

/** Push `id` to the front, deduped, and cap the list. */
export function pushRecent(key: string, id: string): void {
  try {
    const next = [id, ...readRecent(key).filter((x) => x !== id)].slice(0, MAX_REMEMBERED);
    localStorage.setItem(`recent:${key}`, JSON.stringify(next));
  } catch {
    // Private-mode quota failures are not worth surfacing.
  }
}

/**
 * Sort `items` so recently used ones lead, newest first, with everything else
 * following in its original order. Stable: two equally-unused items keep the
 * order they came in (alphabetical, as the server sends them).
 */
export function byRecency<T>(items: T[], recent: string[], getKey: (item: T) => string): T[] {
  const rank = new Map(recent.map((id, i) => [id, i]));
  return [...items].sort((a, b) => {
    const ra = rank.get(getKey(a)) ?? Infinity;
    const rb = rank.get(getKey(b)) ?? Infinity;
    return ra - rb;
  });
}
