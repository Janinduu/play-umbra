import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quickCarve } from './carver.ts';
import { checkDraft, customTitle, draftKey, readCustomPost } from './custom.ts';
import { DAILY_PUZZLES } from './dailyPuzzles.ts';
import { parseShadow } from './puzzle.ts';
import { judge } from './result.ts';

const house = { size: 4, front: ['.##.', '####', '####', '#..#'], side: ['.##.', '####', '.##.', '.##.'] };

test('a good drawing becomes a puzzle with a goal the referee accepts', () => {
  const c = checkDraft(house, 2000);
  assert.ok(c.ok);
  if (!c.ok) return;
  assert.equal(c.start, 32);
  assert.equal(c.goal, 15);
  const judged = judge(c.puzzle, c.cells);
  assert.ok(judged.ok);
  if (judged.ok) assert.equal(judged.cubes, c.goal);
});

test('drawings that cannot be a puzzle are refused, each with its own reason', () => {
  const reason = (d: unknown): string => {
    const c = checkDraft(d, 300);
    return c.ok ? 'ok' : c.reason;
  };
  assert.equal(reason('nonsense'), 'bad-data');
  assert.equal(reason({ size: 6, front: [], side: [] }), 'bad-data');
  assert.equal(reason({ size: 3, front: ['...', '...', '...'], side: ['...', '...', '...'] }), 'empty');
  assert.equal(reason({ size: 3, front: ['###', '###', '...'], side: ['###', '###', '...'] }), 'no-floor');
  assert.equal(reason({ size: 3, front: ['###', '###', '###'], side: ['...', '###', '###'] }), 'rows-differ');
  // Two towers that never touch: left column and right column, seen from both sides.
  assert.equal(reason({ size: 3, front: ['#.#', '#.#', '#.#'], side: ['#.#', '#.#', '#.#'] }), 'not-one-piece');
  // One cube on the floor: nothing to chip.
  assert.equal(reason({ size: 3, front: ['...', '...', '#..'], side: ['...', '...', '#..'] }), 'too-easy');
  assert.equal(
    reason({
      size: 5,
      front: ['#.###', '#.#..', '#####', '..#.#', '###.#'],
      side: ['#####', '#####', '#####', '#####', '#####'],
    }),
    'not-allowed'
  );
});

test('the quick carver reaches the proven goal of every daily puzzle', () => {
  for (const info of DAILY_PUZZLES) {
    if (!info.proven) continue;
    const p = { size: info.size, front: parseShadow(info.front), side: parseShadow(info.side) };
    assert.equal(quickCarve(p, 6000).best, info.goal, info.frontName + ' & ' + info.sideName);
  }
});

test('what a player-made post remembers is read back carefully', () => {
  const post = { kind: 'custom', id: 7, ...house, by: 'someone', start: 32, goal: 15 };
  assert.deepEqual(readCustomPost(post), post);
  assert.equal(readCustomPost({ day: 3 }), null);
  assert.equal(readCustomPost({ ...post, goal: 0 }), null);
  assert.equal(readCustomPost({ ...post, front: ['####'] }), null);
  assert.equal(customTitle(7, 'someone'), 'Umbra · Player puzzle #7 by u/someone');
  assert.equal(draftKey(house), '4|.##./####/####/#..#|.##./####/.##./.##.');
});
