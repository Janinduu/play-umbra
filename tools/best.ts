// Test helper: runs the proper search on the two hand-made test puzzles and
// checks the answer with the game's own rules.
// Run: node tools/best.ts
import {
  TEST_PUZZLE,
  TEST_PUZZLE_5,
  countCubes,
  fullBlock,
  isOnePiece,
  shadowsWhole,
} from '../src/shared/puzzle.ts';
import { solve } from './solver.ts';

for (const [name, p] of [
  ['4x4x4', TEST_PUZZLE],
  ['5x5x5', TEST_PUZZLE_5],
] as const) {
  const t0 = Date.now();
  const r = solve(p);
  const s = new Array<boolean>(p.size ** 3).fill(false);
  for (const c of r.cells) s[c] = true;
  const valid = shadowsWhole(p, s) && isOnePiece(p.size, s) && countCubes(s) === r.best;
  console.log(
    name,
    'start',
    countCubes(fullBlock(p)),
    'best',
    r.best,
    'cannot be below',
    r.floor,
    r.proven ? 'PROVEN' : 'not proven',
    'positions',
    r.nodes,
    'valid',
    valid,
    Date.now() - t0 + 'ms'
  );
}
