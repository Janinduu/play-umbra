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
