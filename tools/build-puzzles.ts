// Builds the list of daily puzzles ahead of time and writes it into the game.
// Run: node tools/build-puzzles.ts     (afterwards: node --import ./tools/resolve-ts.mjs tools/build-answers.ts)
//
// For every day: pick two shapes from our library whose puzzle has the level that weekday
// asks for, find its goal with the proper search, never repeat a pair.
//
// The week gets harder from Monday to Sunday (measured, EXPERIMENTS.md E-055 and E-062):
//   Mon, Tue   4 wide, medium      careless play ends 1 to 2 cubes above the best
//   Wed        4 wide, hard        2 or more above
//   Thu, Fri   5 wide, hard        2 to 3.5 above
//   Sat, Sun   5 wide, very hard   3.5 to 6 above, and a block of at most 70 cubes
// "Careless play" is chipping any cube that can go until nothing can (tools/difficulty.ts).
// 3-wide blocks are not used any more: careless play reaches their best answer most of the time.
//
// The first seven days were already played while testing. They stay exactly as they were.

import { writeFileSync } from 'node:fs';
import { DAILY_PUZZLES as OLD } from '../src/shared/dailyPuzzles.ts';
import { difficultyOf, levelOf, type Difficulty, type Level } from './difficulty.ts';
import { SHAPES, type Shape } from './shapes.ts';
import { makeRandom, solve } from './solver.ts';

const DAYS = 120;
const KEEP_DAYS = 7;

type Ask = { size: number; levels: Level[]; maxStart?: number; maxAbove?: number };
/** Day 0 is Monday 16 Nov 2026. What Monday..Sunday ask for. */
const WEEK: Ask[] = [
  { size: 4, levels: ['medium'] },
  { size: 4, levels: ['medium'] },
  { size: 4, levels: ['hard', 'very hard'] },
  { size: 5, levels: ['hard'] },
  { size: 5, levels: ['hard'] },
  { size: 5, levels: ['very hard'], maxStart: 70, maxAbove: 6 },
  { size: 5, levels: ['very hard'], maxStart: 70, maxAbove: 6 },
];

type Candidate = { a: Shape; b: Shape; d: Difficulty };

function mirror(s: Shape): Shape {
  return { name: s.name, rows: s.rows.map((r) => r.split('').reverse().join('')) };
}
const pairKey = (a: string, b: string, size: number): string => [a, b].sort().join('+') + size;
/** What the game calls a level. "Too easy" only happens in the first week, which is kept as it was. */
const word = (level: Level): string => (level === 'too easy' ? 'easy' : level);

const random = makeRandom(20261123);
const bySize = new Map<number, Candidate[]>();
for (const size of [4, 5]) {
  const shapes = SHAPES.filter((s) => s.rows.length === size);
  const list: Candidate[] = [];
  for (const a of shapes)
    for (const b of shapes) {
      if (a.name === b.name) continue;
      // Flip lopsided shapes now and then, for variety.
      const x = random() < 0.5 ? a : mirror(a);
      const y = random() < 0.5 ? b : mirror(b);
      const d = difficultyOf(x.rows, y.rows);
      if (!d) continue;
      // Not dull: a good amount to carve.
      if (d.start - d.best < size + 1) continue;
      list.push({ a: x, b: y, d });
    }
  bySize.set(size, list);
  const count = (level: Level): number => list.filter((c) => c.d.level === level).length;
  console.log(size + ' wide:', shapes.length, 'shapes,', list.length, 'pairs:', count('medium'), 'medium,', count('hard'), 'hard,', count('very hard'), 'very hard');
}

const usedPairs = new Set<string>();
const recent: string[] = [];
const out: string[] = [];
const line = (p: { size: number; front: string[]; side: string[]; frontName: string; sideName: string; start: number; goal: number; proven: boolean }, level: string): string =>
  `  { size: ${p.size}, front: ${JSON.stringify(p.front)}, side: ${JSON.stringify(p.side)}, ` +
  `frontName: ${JSON.stringify(p.frontName)}, sideName: ${JSON.stringify(p.sideName)}, ` +
  `start: ${p.start}, goal: ${p.goal}, proven: ${p.proven}, level: ${JSON.stringify(level)} },`;

// The first week, kept.
for (let day = 0; day < KEEP_DAYS; day++) {
  const p = OLD[day];
  if (!p) throw new Error('the old list has no day ' + day);
  const d = difficultyOf(p.front, p.side);
  if (!d) throw new Error('day ' + day + ' is not a puzzle');
  const level = word(levelOf(d.above + d.best - p.goal));
  usedPairs.add(pairKey(p.frontName, p.sideName, p.size));
  recent.push(p.frontName, p.sideName);
  out.push(line(p, level));
  console.log('day', day, 'kept:', p.size, p.frontName, '+', p.sideName, 'goal', p.goal, level);
}
while (recent.length > 8) recent.shift();

let unproven = 0;
for (let day = KEEP_DAYS; day < DAYS; day++) {
  const ask = WEEK[day % 7] as Ask;
  const fits = (c: Candidate): boolean =>
    ask.levels.includes(c.d.level) &&
    (ask.maxStart === undefined || c.d.start <= ask.maxStart) &&
    (ask.maxAbove === undefined || c.d.above <= ask.maxAbove) &&
    !usedPairs.has(pairKey(c.a.name, c.b.name, ask.size));
  for (;;) {
    const pool = (bySize.get(ask.size) as Candidate[]).filter(fits);
    // Prefer pairs whose shapes we have not shown in the last few days.
    const fresh = pool.filter((c) => !recent.includes(c.a.name) && !recent.includes(c.b.name));
    const from = fresh.length > 0 ? fresh : pool;
    if (from.length === 0) throw new Error('ran out of ' + ask.levels.join(' / ') + ' puzzles of size ' + ask.size + ' on day ' + day);
    const pick = from[Math.floor(random() * from.length)] as Candidate;
    const solved = solve(pick.d.puzzle, { rounds: 6000, nodeLimit: ask.size === 5 ? 12_000_000 : 30_000_000 });
    // The proper search may find a better answer than the quick one. Then careless play is
    // further from the best than we thought, and the puzzle may belong to a harder day.
    if (solved.best < pick.d.best) {
      pick.d.above += pick.d.best - solved.best;
      pick.d.best = solved.best;
      pick.d.level = levelOf(pick.d.above);
      if (!fits(pick)) continue;
    }
    usedPairs.add(pairKey(pick.a.name, pick.b.name, ask.size));
    recent.push(pick.a.name, pick.b.name);
    while (recent.length > 8) recent.shift();
    if (!solved.proven) unproven++;
    out.push(
      line(
        { size: ask.size, front: pick.a.rows, side: pick.b.rows, frontName: pick.a.name, sideName: pick.b.name, start: pick.d.start, goal: solved.best, proven: solved.proven },
        word(pick.d.level)
      )
    );
    console.log('day', day, ask.size, pick.a.name, '+', pick.b.name, 'start', pick.d.start, 'goal', solved.best, solved.proven ? 'proven' : 'best found', pick.d.level, 'careless +' + pick.d.above.toFixed(1));
    break;
  }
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
  /** How hard it is, measured by playing it carelessly many times (tools/difficulty.ts). */
  level: 'easy' | 'medium' | 'hard' | 'very hard';
};

export const DAILY_PUZZLES: DailyPuzzle[] = [
${out.join('\n')}
];
`;
writeFileSync(new URL('../src/shared/dailyPuzzles.ts', import.meta.url), file);
console.log('wrote', DAYS, 'puzzles;', unproven, 'with goal not proven');
