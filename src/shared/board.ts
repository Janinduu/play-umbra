// Small helpers for the leaderboard shown after the finish.

/** 1 -> "1st", 2 -> "2nd", 11 -> "11th", 23 -> "23rd". */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return n + 'th';
  return n + (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
}

/**
 * The rows to show before "see all" is tapped: the player's own row with one
 * neighbour on each side. At the top or the bottom of the list the window
 * slides, so it is still three rows. A short list is shown whole.
 */
export function rowsAround<T extends { me: boolean }>(rows: T[]): T[] {
  if (rows.length <= 4) return rows;
  const me = Math.max(0, rows.findIndex((r) => r.me));
  const first = Math.min(Math.max(0, me - 1), rows.length - 3);
  return rows.slice(first, first + 3);
}
