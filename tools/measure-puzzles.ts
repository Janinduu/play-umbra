// Measures how hard every possible daily puzzle is, so the week can be built on numbers.
// Run: node tools/measure-puzzles.ts
//
// For each pair of shapes it plays the puzzle carelessly many times (chip any
// cube that can go until nothing can) and compares where that ends with the
// best answer. It prints how those numbers are spread over all pairs of a size.

import { difficultyOf, type Difficulty } from './difficulty.ts';
import { SHAPES } from './shapes.ts';

const at = (sorted: number[], share: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;

for (const size of [3, 4, 5]) {
  const shapes = SHAPES.filter((s) => s.rows.length === size);
  const all: Difficulty[] = [];
  const t0 = Date.now();
  for (const a of shapes)
    for (const b of shapes) {
      if (a.name === b.name) continue;
      const d = difficultyOf(a.rows, b.rows);
      if (d) all.push(d);
    }
  console.log('\n' + size + ' wide: ' + shapes.length + ' shapes, ' + all.length + ' pairs that work  (' + (Date.now() - t0) + ' ms)');
  const show = (name: string, pick: (d: Difficulty) => number, digits: number): void => {
    const v = all.map(pick).sort((x, y) => x - y);
    console.log(
      '  ' + name.padEnd(34),
      [0.1, 0.25, 0.5, 0.75, 0.9].map((s) => at(v, s).toFixed(digits).padStart(6)).join(' '),
      '   least ' + (v[0] ?? 0).toFixed(digits) + ', most ' + (v[v.length - 1] ?? 0).toFixed(digits)
    );
  };
  console.log('  ' + ''.padEnd(34), '   10%    25%    50%    75%    90%   of the pairs are below this');
  show('cubes at the start', (d) => d.start, 0);
  show('best answer', (d) => d.best, 0);
  show('cubes to chip for the best', (d) => d.start - d.best, 0);
  show('careless play ends above the best', (d) => d.above, 2);
  show('careless plays that reach the best', (d) => d.reach, 2);
  show('careless plays that win any trophy', (d) => d.trophy, 2);
  show('score (see tools/difficulty.ts)', (d) => d.score, 2);
  const levels = { medium: 0, hard: 0, 'very hard': 0, 'too easy': 0 } as Record<string, number>;
  for (const d of all) levels[d.level]++;
  console.log('  levels:', JSON.stringify(levels));
}
