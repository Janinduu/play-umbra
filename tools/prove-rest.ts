// Gives the complete search much more time on the puzzles whose goal is not
// proven yet, and updates the puzzle list when it succeeds (or finds better).
// Run: node --import ./tools/resolve-ts.mjs tools/prove-rest.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { DAILY_PUZZLES } from '../src/shared/dailyPuzzles.ts';
import { parseShadow } from '../src/shared/puzzle.ts';
import { solve } from './solver.ts';

const LIMIT = Number(process.env.UMBRA_NODES ?? 150_000_000);
const path = new URL('../src/shared/dailyPuzzles.ts', import.meta.url);

for (let day = 0; day < DAILY_PUZZLES.length; day++) {
  const p = DAILY_PUZZLES[day]!;
  if (p.proven) continue;
  const t0 = Date.now();
  const r = solve(
    { size: p.size, front: parseShadow(p.front), side: parseShadow(p.side) },
    { rounds: 6000, nodeLimit: LIMIT }
  );
  const best = Math.min(r.best, p.goal);
  console.log(
    'day',
    day,
    p.frontName,
    '+',
    p.sideName,
    'goal',
    p.goal,
    '->',
    best,
    r.proven ? 'PROVEN' : 'still not proven',
    Math.round((Date.now() - t0) / 1000) + 's'
  );
  if (!r.proven && best === p.goal) continue;
  // Rewrite just this puzzle's line, and save straight away so nothing is lost.
  const lines = readFileSync(path, 'utf8').split('\n');
  const key = `front: ${JSON.stringify(p.front)}, side: ${JSON.stringify(p.side)},`;
  const at = lines.findIndex((l) => l.includes(key));
  if (at < 0) throw new Error('line not found for day ' + day);
  lines[at] = (lines[at] as string)
    .replace(/goal: \d+/, 'goal: ' + best)
    .replace(/proven: (true|false)/, 'proven: ' + r.proven);
  writeFileSync(path, lines.join('\n'));
}
console.log('done');
