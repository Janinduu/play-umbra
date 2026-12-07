import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEST_PUZZLE, cellIndex, fullBlock } from './puzzle.ts';
import { beatShare, judge, medalFor } from './result.ts';

const keptOf = (s: boolean[]): number[] => s.flatMap((on, i) => (on ? [i] : []));

test('medals: one exact step each: gold at the goal, silver one above, bronze two above', () => {
  assert.equal(medalFor(13, 13), 'gold');
  assert.equal(medalFor(12, 13), 'gold');
  assert.equal(medalFor(14, 13), 'silver');
  assert.equal(medalFor(15, 13), 'bronze');
  assert.equal(medalFor(16, 13), 'none');
  assert.equal(medalFor(17, 13), 'none');
});

test('the untouched block is accepted', () => {
  const r = judge(TEST_PUZZLE, keptOf(fullBlock(TEST_PUZZLE)));
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.cubes, 28);
});

test('a sculpture with a broken shadow is refused', () => {
  const s = fullBlock(TEST_PUZZLE);
  // Remove the whole top row of one side: the front shadow loses a square.
  for (let y = 0; y < 4; y++) s[cellIndex(4, 0, y, 3)] = false;
  const r = judge(TEST_PUZZLE, keptOf(s));
  assert.deepEqual(r, { ok: false, reason: 'shadow-broken' });
});

test('cheating is refused: cubes outside the block, repeats, nonsense', () => {
  const full = keptOf(fullBlock(TEST_PUZZLE));
  // (1, 0, 0) is under the arch: not part of the block.
  assert.deepEqual(judge(TEST_PUZZLE, [...full, cellIndex(4, 1, 0, 0)]), {
    ok: false,
    reason: 'not-in-block',
  });
  assert.deepEqual(judge(TEST_PUZZLE, [...full, full[0]]), { ok: false, reason: 'bad-data' });
  assert.deepEqual(judge(TEST_PUZZLE, [1.5]), { ok: false, reason: 'bad-data' });
  assert.deepEqual(judge(TEST_PUZZLE, [-1]), { ok: false, reason: 'bad-data' });
  assert.deepEqual(judge(TEST_PUZZLE, []), { ok: false, reason: 'bad-data' });
  assert.deepEqual(judge(TEST_PUZZLE, 'all of them'), { ok: false, reason: 'bad-data' });
});

test('two separate pieces are refused', () => {
  // Keep only the two legs of the arch plus nothing joining them is impossible
  // without breaking a shadow, so build the case by hand on a simple puzzle.
  const p = {
    size: 3,
    front: [
      [true, false, true],
      [false, false, false],
      [false, false, false],
    ],
    side: [
      [true, false, false],
      [false, false, false],
      [false, false, false],
    ],
  };
  const r = judge(p, [cellIndex(3, 0, 0, 0), cellIndex(3, 2, 0, 0)]);
  assert.deepEqual(r, { ok: false, reason: 'not-one-piece' });
});

test('share of other players beaten', () => {
  assert.equal(beatShare({ '15': 1 }, 15), null);
  assert.equal(beatShare({ '15': 1, '18': 3 }, 15), 100);
  assert.equal(beatShare({ '15': 2, '18': 1, '14': 1 }, 15), 33);
  assert.equal(beatShare({ '15': 1, '14': 4 }, 15), 0);
});
