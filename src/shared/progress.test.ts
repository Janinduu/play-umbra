import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEST_PUZZLE, TEST_PUZZLE_5, anyRemovable, checkRemove, countCubes, fullBlock } from './puzzle.ts';
import { PROGRESS_KEEP_MS, PROGRESS_MOST, puzzleMark, readProgress, replay, withProgress } from './progress.ts';

/** Chip cubes in the first allowed order, a few times, and return the cells. */
function someChips(count: number): number[] {
  const block = fullBlock(TEST_PUZZLE);
  const out: number[] = [];
  while (out.length < count && anyRemovable(TEST_PUZZLE, block)) {
    const cell = block.findIndex((on, i) => on && checkRemove(TEST_PUZZLE, block, i) === 'ok');
    block[cell] = false;
    out.push(cell);
  }
  return out;
}

test('two different puzzles never share a mark', () => {
  assert.notEqual(puzzleMark(TEST_PUZZLE), puzzleMark(TEST_PUZZLE_5));
  assert.equal(puzzleMark(TEST_PUZZLE), puzzleMark({ ...TEST_PUZZLE }));
  // The same two shadows the other way round are another puzzle.
  assert.notEqual(puzzleMark(TEST_PUZZLE), puzzleMark({ size: 4, front: TEST_PUZZLE.side, side: TEST_PUZZLE.front }));
});

test('stored work comes back as the same sculpture, with Undo still possible', () => {
  const chips = someChips(5);
  assert.equal(chips.length, 5);
  const back = replay(TEST_PUZZLE, chips);
  assert.deepEqual(back.history, chips);
  assert.equal(countCubes(back.sculpture), countCubes(fullBlock(TEST_PUZZLE)) - 5);
  for (const c of chips) assert.equal(back.sculpture[c], false);
});

test('stored work that the rules do not allow stops where it goes wrong', () => {
  const chips = someChips(3);
  // A cube that is not there, a cell outside the block, the same cube twice.
  const empty = fullBlock(TEST_PUZZLE).findIndex((on) => !on);
  assert.deepEqual(replay(TEST_PUZZLE, [...chips, empty, 1]).history, chips);
  assert.deepEqual(replay(TEST_PUZZLE, [...chips, 9999]).history, chips);
  assert.deepEqual(replay(TEST_PUZZLE, [chips[0] as number, chips[0] as number]).history, [chips[0]]);
  // Work from another puzzle does not fit: nothing or only a harmless start is taken.
  const other = replay(TEST_PUZZLE_5, chips);
  assert.ok(other.history.length <= chips.length);
  assert.equal(countCubes(other.sculpture), countCubes(fullBlock(TEST_PUZZLE_5)) - other.history.length);
});

test('the phone keeps only good, recent work, and not too much of it', () => {
  const now = 1_800_000_000_000;
  let book = readProgress('not json', now);
  assert.deepEqual(book, {});
  assert.deepEqual(readProgress(null, now), {});
  assert.deepEqual(readProgress([1, 2], now), {});
  assert.deepEqual(readProgress({ a: { removed: 'x', at: now }, b: { removed: [1, 'two'], at: now }, c: 7 }, now), {});

  book = withProgress(book, 'p1', [4, 5], now);
  assert.deepEqual(readProgress(JSON.stringify(book), now), { p1: { removed: [4, 5], at: now } });
  // Too old: forgotten.
  assert.deepEqual(readProgress(JSON.stringify(book), now + PROGRESS_KEEP_MS + 1), {});
  // Finished or undone to nothing: taken out.
  assert.deepEqual(withProgress(book, 'p1', [], now + 5), {});

  // Only the most recent few are kept.
  for (let i = 0; i < PROGRESS_MOST + 3; i++) book = withProgress(book, 'q' + i, [i], now + 10 + i);
  const kept = Object.keys(book);
  assert.equal(kept.length, PROGRESS_MOST);
  assert.ok(kept.includes('q' + (PROGRESS_MOST + 2)));
  assert.ok(!kept.includes('p1'));
  assert.ok(!kept.includes('q0'));
});
