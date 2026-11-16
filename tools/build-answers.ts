// Finds one best sculpture for every daily puzzle and writes it to
// src/server/answers.ts. That file stays on the server, so the page never
// carries the answers: a player only gets one after they tapped Done.
// Run: node --import ./tools/resolve-ts.mjs tools/build-answers.ts
import { writeFileSync } from 'node:fs';
import { DAILY_PUZZLES } from '../src/shared/dailyPuzzles.ts';
import { parseShadow, type Puzzle } from '../src/shared/puzzle.ts';
import { judge } from '../src/shared/result.ts';
import { solve } from './solver.ts';

const TRIES: { rounds: number; nodeLimit: number }[] = [
  { rounds: 6000, nodeLimit: 1 },
  { rounds: 20000, nodeLimit: 1 },
  { rounds: 6000, nodeLimit: 3_000_000 },
  { rounds: 6000, nodeLimit: 30_000_000 },
  { rounds: 6000, nodeLimit: 150_000_000 },
];

const answers: number[][] = [];
const missing: number[] = [];

for (let day = 0; day < DAILY_PUZZLES.length; day++) {
  const info = DAILY_PUZZLES[day]!;
  const puzzle: Puzzle = { size: info.size, front: parseShadow(info.front), side: parseShadow(info.side) };
  let found: number[] | null = null;
  for (const t of TRIES) {
    const r = solve(puzzle, t);
    if (r.cells.length < info.goal) {
      throw new Error(`day ${day}: found ${r.cells.length}, below the goal ${info.goal}. Fix the goal first.`);
    }
    if (r.cells.length !== info.goal) continue;
    const checked = judge(puzzle, r.cells);
    if (!checked.ok) throw new Error(`day ${day}: the answer breaks the rules (${checked.reason})`);
    found = r.cells.slice().sort((a, b) => a - b);
    break;
  }
  if (!found) missing.push(day);
  answers.push(found ?? []);
  console.log('day', day, info.frontName, '+', info.sideName, found ? 'ok ' + found.length : 'NOT FOUND');
}

const text =
  '// MADE BY tools/build-answers.ts. Do not edit by hand; run the tool again instead.\n' +
  '// One best sculpture per day, as the list of cubes that stay.\n' +
  '// Server only. Never import this from the page.\n\n' +
  'export const ANSWERS: number[][] = [\n' +
  answers.map((a) => '  [' + a.join(',') + '],').join('\n') +
  '\n];\n';
writeFileSync(new URL('../src/server/answers.ts', import.meta.url), text);
console.log(missing.length === 0 ? 'all found' : 'missing days: ' + missing.join(', '));
