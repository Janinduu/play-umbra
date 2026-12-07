// Which puzzle belongs to which day.

import { DAILY_PUZZLES, type DailyPuzzle } from './dailyPuzzles';
import { parseShadow, type Puzzle } from './puzzle';

/** Day 0: Monday 16 Nov 2026, midnight UTC. */
export const FIRST_DAY_UTC = Date.UTC(2026, 10, 16);
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function dayCount(): number {
  return DAILY_PUZZLES.length;
}

/** The day number for a moment in time. Never below 0. */
export function dayNumberAt(timeMs: number): number {
  return Math.max(0, Math.floor((timeMs - FIRST_DAY_UTC) / DAY_MS));
}

export function weekdayName(day: number): string {
  return WEEKDAYS[day % 7] ?? '';
}

export type Daily = { day: number; puzzle: Puzzle; info: DailyPuzzle };

/** The puzzle for a day. If we ever run past the end of the list, it starts over. */
export function puzzleForDay(day: number): Daily {
  const info = DAILY_PUZZLES[day % DAILY_PUZZLES.length] as DailyPuzzle;
  return {
    day,
    info,
    puzzle: { size: info.size, front: parseShadow(info.front), side: parseShadow(info.side) },
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The calendar date of a day number, like "Tue 17 Nov". Always in UTC, the game's clock. */
export function dateLabel(day: number): string {
  const d = new Date(FIRST_DAY_UTC + day * DAY_MS);
  return weekdayName(day) + ' ' + d.getUTCDate() + ' ' + (MONTHS[d.getUTCMonth()] ?? '');
}

/**
 * The two shadow names of a day, like "Tree & House", in the order the player sees the walls:
 * the left wall's shadow first (that is the "side" one), then the right wall's (the "front" one).
 * Until 5 Dec it was the other way round, and the feed card on a phone showed the two small
 * signs in the opposite order to the walls (a player, E-106). Posts made before keep their titles.
 */
export function shadowNames(day: number): string {
  const { info } = puzzleForDay(day);
  return info.sideName + ' & ' + info.frontName;
}

/**
 * The title of a day's post, like "Umbra #2 · Tree & House".
 * No date: the game runs on one world clock, so a date would look wrong to
 * players for whom it is already tomorrow, or still yesterday.
 */
export function postTitle(day: number): string {
  return 'Umbra #' + (day + 1) + ' · ' + shadowNames(day);
}
