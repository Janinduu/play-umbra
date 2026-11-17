// Puzzles made by players: what a player may draw, and how a drawing is checked.
// Used by the page (to help while drawing) and by the server (the referee).

import { quickCarve } from './carver';
import { countCubes, fullBlock, isOnePiece, parseShadow, type Puzzle } from './puzzle';

/** What a player draws: two shadows as rows of '#' (dark) and '.' (light), top row first. */
export type Draft = { size: number; front: string[]; side: string[] };

export const DRAFT_SIZES = [3, 4, 5];

export type DraftProblem =
  | 'bad-data'
  | 'empty'
  | 'no-floor'
  | 'rows-differ'
  | 'not-one-piece'
  | 'not-allowed'
  | 'too-easy';

/** One short line per problem, shown under the drawing. */
export const PROBLEM_TEXT: Record<DraftProblem, string> = {
  'bad-data': 'That drawing did not arrive properly.',
  empty: 'Tap squares to paint both shadows.',
  'no-floor': 'Both shadows must touch the floor.',
  'rows-differ': 'Both shadows need squares at the same heights.',
  'not-one-piece': 'This block would not hold together. Join the parts.',
  'not-allowed': 'That shape is not allowed.',
  'too-easy': 'Too little to chip. Make the shadows bigger.',
};

export type DraftCheck =
  | {
      ok: true;
      puzzle: Puzzle;
      /** Cubes in the untouched block. */
      start: number;
      /** Fewest cubes the quick carver found. */
      goal: number;
      /** One sculpture with that many cubes. */
      cells: number[];
    }
  | { ok: false; reason: DraftProblem };

/** A puzzle must leave at least this many cubes to chip, or it is no puzzle. */
const MIN_CHIPS = 3;

/**
 * One well-known hate symbol fits on a five-by-five wall. It is refused, both ways round.
 * (Every player-made puzzle is also a normal Reddit post, so it can be reported and removed.)
 */
const REFUSED = [
  ['#.###', '#.#..', '#####', '..#.#', '###.#'],
  ['###.#', '..#.#', '#####', '#.#..', '#.###'],
].map((rows) => rows.join('/'));

function rowsOk(rows: unknown, size: number): rows is string[] {
  if (!Array.isArray(rows) || rows.length !== size) return false;
  return rows.every((r) => typeof r === 'string' && r.length === size && /^[#.]+$/.test(r));
}

/** True when the value looks like a drawing at all. Says nothing about whether it makes a good puzzle. */
export function isDraft(d: unknown): d is Draft {
  if (typeof d !== 'object' || d === null) return false;
  const { size, front, side } = d as Partial<Draft>;
  if (typeof size !== 'number' || !DRAFT_SIZES.includes(size)) return false;
  return rowsOk(front, size) && rowsOk(side, size);
}

export function draftPuzzle(d: Draft): Puzzle {
  return { size: d.size, front: parseShadow(d.front), side: parseShadow(d.side) };
}

/** Two drawings with the same squares give the same text. Used to refuse a puzzle that already exists. */
export function draftKey(d: Draft): string {
  return d.size + '|' + d.front.join('/') + '|' + d.side.join('/');
}

/**
 * Checks a drawing and, if it makes a puzzle, finds its goal.
 * `rounds` is how hard the quick carver tries: more rounds, better goal, a little slower.
 */
export function checkDraft(d: unknown, rounds: number): DraftCheck {
  if (!isDraft(d)) return { ok: false, reason: 'bad-data' };
  const dark = (rows: string[]): boolean[] => rows.map((r) => r.includes('#'));
  const frontRows = dark(d.front);
  const sideRows = dark(d.side);
  if (!frontRows.includes(true) || !sideRows.includes(true)) return { ok: false, reason: 'empty' };
  // The last row of a drawing is the floor.
  if (!frontRows[d.size - 1] || !sideRows[d.size - 1]) return { ok: false, reason: 'no-floor' };
  // A dark square needs a cube at its height, and a cube darkens both walls.
  if (frontRows.some((on, i) => on !== sideRows[i])) return { ok: false, reason: 'rows-differ' };
  const puzzle = draftPuzzle(d);
  const block = fullBlock(puzzle);
  if (!isOnePiece(d.size, block)) return { ok: false, reason: 'not-one-piece' };
  if (REFUSED.includes(d.front.join('/')) || REFUSED.includes(d.side.join('/'))) {
    return { ok: false, reason: 'not-allowed' };
  }
  const start = countCubes(block);
  const found = quickCarve(puzzle, rounds);
  if (start - found.best < MIN_CHIPS) return { ok: false, reason: 'too-easy' };
  return { ok: true, puzzle, start, goal: found.best, cells: found.cells };
}

/** What a player-made post remembers about its puzzle. Never the answer: the page can read this. */
export type CustomPost = {
  kind: 'custom';
  /** The puzzle's number among player-made puzzles. */
  id: number;
  size: number;
  front: string[];
  side: string[];
  /** The maker's Reddit name. */
  by: string;
  start: number;
  goal: number;
};

/** Reads what a post remembers. Null for a daily post, or for anything that does not look right. */
export function readCustomPost(data: unknown): CustomPost | null {
  if (typeof data !== 'object' || data === null) return null;
  const p = data as Partial<CustomPost>;
  if (p.kind !== 'custom' || !isDraft(data)) return null;
  const drawing: Draft = data;
  const whole = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0;
  if (!whole(p.id) || !whole(p.start) || !whole(p.goal) || typeof p.by !== 'string') return null;
  return {
    kind: 'custom',
    id: p.id,
    size: drawing.size,
    front: drawing.front,
    side: drawing.side,
    by: p.by,
    start: p.start,
    goal: p.goal,
  };
}

/** The title of a player-made post, like "Umbra · Player puzzle #7 by u/name". */
export function customTitle(id: number, by: string): string {
  return 'Umbra · Player puzzle #' + id + ' by u/' + by;
}
