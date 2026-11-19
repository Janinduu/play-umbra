// How hard a puzzle is, in numbers. Used by the puzzle maker (tools/build-puzzles.ts)
// and by the measuring tool (tools/measure-puzzles.ts).
//
// A puzzle cannot be lost, so "hard" here means: how far from the best answer
// does a player end who chips without a plan? We find that out by playing the
// puzzle carelessly many times: chip any cube that can go, until nothing can.

import { countCubes, fullBlock, isOnePiece, parseShadow, shadowsWhole, type Puzzle } from '../src/shared/puzzle.ts';
import { quickBest, randomEnds } from './solver.ts';

export type Level = 'too easy' | 'medium' | 'hard' | 'very hard';

export type Difficulty = {
  puzzle: Puzzle;
  /** Cubes in the untouched block. */
  start: number;
  /** The best answer a quick search finds. (The maker replaces it with the proven one.) */
  best: number;
  /** Careless play ends this many cubes above the best, on average. */
  above: number;
  /** The share of careless plays that reach the best answer (0 to 1). */
  reach: number;
  /** The share of careless plays that win any trophy: the best, or up to 3 cubes above it. */
  trophy: number;
  /** One number for all of it. Higher is harder. */
  score: number;
  level: Level;
};

/** How many careless plays we watch for each puzzle. */
const PLAYS = 200;

/** Measure a puzzle given as two drawings (top row first). Null if the two shadows do not make a puzzle. */
export function difficultyOf(frontRows: string[], sideRows: string[]): Difficulty | null {
  const size = frontRows.length;
  const puzzle: Puzzle = { size, front: parseShadow(frontRows), side: parseShadow(sideRows) };
  const block = fullBlock(puzzle);
  // The untouched block must already cast both shadows and be in one piece.
  if (!shadowsWhole(puzzle, block) || !isOnePiece(size, block)) return null;
  const start = countCubes(block);
  const best = quickBest(puzzle, 500);
  const ends = randomEnds(puzzle, PLAYS, 17);
  const above = ends.reduce((x, y) => x + y, 0) / ends.length - best;
  const reach = ends.filter((e) => e <= best).length / ends.length;
  const trophy = ends.filter((e) => e <= best + 3).length / ends.length;
  const score = above;
  return { puzzle, start, best, above, reach, trophy, score, level: 'medium' };
}
