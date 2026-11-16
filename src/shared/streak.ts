// Day streaks: how many days in a row a player has finished the daily puzzle.

export type Streak = {
  /** The last day number the player finished. */
  last: number;
  /** Days in a row, ending on `last`. */
  count: number;
  /** The longest run this player ever had. */
  best: number;
};

/** The streak after finishing `day`. Finishing the same day twice changes nothing. */
export function streakAfter(prev: Streak | null, day: number): Streak {
  if (!prev) return { last: day, count: 1, best: 1 };
  if (day <= prev.last) return prev;
  const count = day === prev.last + 1 ? prev.count + 1 : 1;
  return { last: day, count, best: Math.max(prev.best, count) };
}

/**
 * The streak to show on `day`. It is still alive if the player finished today
 * or yesterday; after a missed day it is back to 0.
 */
export function streakOn(prev: Streak | null, day: number): number {
  if (!prev) return 0;
  return prev.last >= day - 1 ? prev.count : 0;
}

/** Reads a stored streak. Anything that does not look right counts as no streak. */
export function parseStreak(raw: string | null | undefined): Streak | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<Streak>;
    const ok = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;
    if (!ok(s.last) || !ok(s.count) || !ok(s.best) || s.count < 1) return null;
    return { last: s.last, count: s.count, best: Math.max(s.best, s.count) };
  } catch {
    return null;
  }
}
