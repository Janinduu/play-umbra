// Test helper: plays a puzzle at random many times and reports where it ends.
// Run: node tools/best.ts
import {
  TEST_PUZZLE,
  TEST_PUZZLE_5,
  checkRemove,
  countCubes,
  fullBlock,
  type Puzzle,
} from '../src/shared/puzzle.ts';

function play(p: Puzzle): number {
  const s = fullBlock(p);
  for (;;) {
    const can: number[] = [];
    for (let i = 0; i < s.length; i++) if (s[i] && checkRemove(p, s, i) === 'ok') can.push(i);
    if (can.length === 0) return countCubes(s);
    s[can[Math.floor(Math.random() * can.length)] as number] = false;
  }
}

for (const [name, p, tries] of [
  ['4x4x4', TEST_PUZZLE, 3000],
  ['5x5x5', TEST_PUZZLE_5, 1500],
] as const) {
  const ends = new Map<number, number>();
  for (let t = 0; t < tries; t++) {
    const n = play(p);
    ends.set(n, (ends.get(n) ?? 0) + 1);
  }
  const sorted = [...ends.entries()].sort((a, b) => a[0] - b[0]);
  console.log(name, 'start', countCubes(fullBlock(p)), 'ends', JSON.stringify(sorted));
}
