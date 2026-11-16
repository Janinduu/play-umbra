// Builds the list of daily puzzles ahead of time and writes it into the game.
// Run: node tools/build-puzzles.ts
//
// For every day: pick two shapes from our library, make sure the puzzle is a
// real puzzle (not dull), find its goal with the proper search, never repeat a pair.

import { writeFileSync } from 'node:fs';
import {
  countCubes,
  fullBlock,
  isOnePiece,
  parseShadow,
  shadowsWhole,
  type Puzzle,
} from '../src/shared/puzzle.ts';
import { SHAPES, type Shape } from './shapes.ts';
import { makeRandom, quickBest, randomEnds, solve } from './solver.ts';

const DAYS = 120;
/** Day 0 is Monday 16 Nov 2026. Block size for Monday..Sunday. */
const SIZE_BY_WEEKDAY = [3, 4, 4, 4, 5, 5, 5];

type Candidate = {
  a: Shape;
  b: Shape;
  puzzle: Puzzle;
  start: number;
  quick: number;
  /** How many cubes worse careless play ends, on average, than the best we found. */
  spread: number;
};

function mirror(s: Shape): Shape {
  return { name: s.name, rows: s.rows.map((r) => r.split('').reverse().join('')) };
}

function evaluate(a: Shape, b: Shape): Candidate | null {
  const size = a.rows.length;
  const puzzle: Puzzle = { size, front: parseShadow(a.rows), side: parseShadow(b.rows) };
  const block = fullBlock(puzzle);
  // The untouched block must already cast both shadows and be in one piece.
  if (!shadowsWhole(puzzle, block) || !isOnePiece(size, block)) return null;
  const start = countCubes(block);
  const quick = quickBest(puzzle, 500);
  const ends = randomEnds(puzzle, 60, 17);
  const average = ends.reduce((x, y) => x + y, 0) / ends.length;
  return { a, b, puzzle, start, quick, spread: average - quick };
}

const random = makeRandom(20261116);
const bySize = new Map<number, Candidate[]>();
for (const size of [3, 4, 5]) {
  const shapes = SHAPES.filter((s) => s.rows.length === size);
  const list: Candidate[] = [];
  for (const a of shapes)
    for (const b of shapes) {
      if (a.name === b.name) continue;
      // Flip lopsided shapes now and then, for variety.
      const c = evaluate(random() < 0.5 ? a : mirror(a), random() < 0.5 ? b : mirror(b));
      if (!c) continue;
      // Not dull: a good amount to carve, and careless play must fall short of the best.
      // The small Monday block is a warm-up, so it only needs a few cubes to carve.
      if (c.start - c.quick < (size === 3 ? 4 : size + 1)) continue;
      if (size > 3 && c.spread < 1) continue;
      list.push(c);
    }
  bySize.set(size, list);
  console.log(size + ' wide:', shapes.length, 'shapes,', list.length, 'good pairs');
}

const usedPairs = new Set<string>();
const recent: string[] = [];
const out: string[] = [];
let unproven = 0;
for (let day = 0; day < DAYS; day++) {
  const size = SIZE_BY_WEEKDAY[day % 7] as number;
  const pool = (bySize.get(size) as Candidate[]).filter((c) => {
    const key = [c.a.name, c.b.name].sort().join('+') + size;
    return !usedPairs.has(key);
  });
  // Prefer pairs whose shapes we have not shown in the last few days.
  const fresh = pool.filter((c) => !recent.includes(c.a.name) && !recent.includes(c.b.name));
  const from = fresh.length > 0 ? fresh : pool;
  if (from.length === 0) throw new Error('ran out of puzzles for size ' + size + ' on day ' + day);
  const pick = from[Math.floor(random() * from.length)] as Candidate;
  usedPairs.add([pick.a.name, pick.b.name].sort().join('+') + size);
  recent.push(pick.a.name, pick.b.name);
  while (recent.length > 8) recent.shift();

  const solved = solve(pick.puzzle, { rounds: 6000, nodeLimit: size === 5 ? 12_000_000 : 30_000_000 });
  if (!solved.proven) unproven++;
  out.push(
    `  { size: ${size}, front: ${JSON.stringify(pick.a.rows)}, side: ${JSON.stringify(pick.b.rows)}, ` +
      `frontName: ${JSON.stringify(pick.a.name)}, sideName: ${JSON.stringify(pick.b.name)}, ` +
      `start: ${pick.start}, goal: ${solved.best}, proven: ${solved.proven} },`
  );
  console.log(
    'day',
    day,
    size,
    pick.a.name,
    '+',
    pick.b.name,
    'start',
    pick.start,
    'goal',
    solved.best,
    solved.proven ? 'proven' : 'best found',
    'careless +' + pick.spread.toFixed(1)
  );
}

const file = `// MADE BY tools/build-puzzles.ts. Do not edit by hand; run the tool again instead.
// One puzzle per day. Day 0 is Monday 16 Nov 2026 (UTC).

export type DailyPuzzle = {
  size: number;
  /** Top row first, '#' is dark. */
  front: string[];
  side: string[];
  frontName: string;
  sideName: string;
  /** Cubes in the untouched block. */
  start: number;
  /** Fewest cubes our search found. */
  goal: number;
  /** True when the search proved nothing smaller exists. */
  proven: boolean;
};

export const DAILY_PUZZLES: DailyPuzzle[] = [
${out.join('\n')}
];
`;
writeFileSync(new URL('../src/shared/dailyPuzzles.ts', import.meta.url), file);
console.log('wrote', DAYS, 'puzzles;', unproven, 'with goal not proven');
