// Work in progress: the cubes a player has chipped so far on a puzzle they have
// not finished yet. It is kept on the phone only. Switching to another app, a
// picture the phone threw away, or a page that had to start again must never
// cost the player their sculpture.

import { checkRemove, fullBlock, type Puzzle, type Sculpture } from './puzzle';

/** One unfinished puzzle: the cells chipped, oldest first, and when it was last touched. */
export type Progress = { removed: number[]; at: number };
/** All unfinished puzzles on this phone, filed under each puzzle's mark. */
export type ProgressBook = Record<string, Progress>;

/** Work that was not touched for this long is forgotten. */
export const PROGRESS_KEEP_MS = 3 * 24 * 60 * 60 * 1000;
/** At most this many unfinished puzzles are remembered. The one touched longest ago goes first. */
export const PROGRESS_MOST = 6;

const rows = (grid: boolean[][]): string => grid.map((row) => row.map((on) => (on ? '#' : '.')).join('')).join('/');

/**
 * A puzzle's mark: its size and both shadows, written out. Two different puzzles
 * never share a mark, so work on one can never be laid over another (also not
 * when a day's puzzle is replaced by a new one).
 */
export function puzzleMark(puzzle: Puzzle): string {
  return puzzle.size + ':' + rows(puzzle.front) + ':' + rows(puzzle.side);
}

/** Reads what the phone stored. Anything broken or too old is dropped. */
export function readProgress(raw: unknown, now: number): ProgressBook {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return {};
  const book: ProgressBook = {};
  for (const [mark, entry] of Object.entries(data as Record<string, unknown>)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const e = entry as { removed?: unknown; at?: unknown };
    if (!Array.isArray(e.removed) || typeof e.at !== 'number' || !Number.isFinite(e.at)) continue;
    if (now - e.at > PROGRESS_KEEP_MS) continue;
    const removed = e.removed.filter((c): c is number => typeof c === 'number' && Number.isInteger(c) && c >= 0);
    if (removed.length === 0 || removed.length !== e.removed.length) continue;
    book[mark] = { removed, at: e.at };
  }
  return book;
}

/**
 * The book with this puzzle's work written in. An empty list takes the puzzle
 * out (nothing chipped, or the puzzle is finished).
 */
export function withProgress(book: ProgressBook, mark: string, removed: number[], now: number): ProgressBook {
  const next: ProgressBook = { ...book };
  delete next[mark];
  if (removed.length > 0) next[mark] = { removed: removed.slice(), at: now };
  const marks = Object.keys(next).sort((a, b) => (next[b]?.at ?? 0) - (next[a]?.at ?? 0));
  for (const old of marks.slice(PROGRESS_MOST)) delete next[old];
  return next;
}

/**
 * Chips the stored cells off a fresh block again, in the same order. Every step
 * is checked by the game's own rules, so stored work can never produce a
 * sculpture the player could not have made. It stops at the first step that is
 * not allowed.
 */
export function replay(puzzle: Puzzle, removed: number[]): { sculpture: Sculpture; history: number[] } {
  const sculpture = fullBlock(puzzle);
  const history: number[] = [];
  for (const cell of removed) {
    if (cell >= sculpture.length || checkRemove(puzzle, sculpture, cell) !== 'ok') break;
    sculpture[cell] = false;
    history.push(cell);
  }
  return { sculpture, history };
}
