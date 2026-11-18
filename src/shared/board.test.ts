import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordinal, rowsAround } from './board.ts';

test('places are written the English way', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 10, 11, 12, 13, 14, 21, 22, 23, 101, 111, 112, 113, 121].map(ordinal),
    ['1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '14th', '21st', '22nd', '23rd', '101st', '111th', '112th', '113th', '121st']
  );
});

test('the short board shows my row with one neighbour on each side', () => {
  const rows = (count: number, me: number): { place: number; me: boolean }[] =>
    Array.from({ length: count }, (_, i) => ({ place: i + 1, me: i + 1 === me }));
  const places = (count: number, me: number): number[] => rowsAround(rows(count, me)).map((r) => r.place);

  assert.deepEqual(places(10, 5), [4, 5, 6]);
  // At the top and the bottom the window slides, so it is still three rows.
  assert.deepEqual(places(10, 1), [1, 2, 3]);
  assert.deepEqual(places(10, 10), [8, 9, 10]);
  // A short list is shown whole.
  assert.deepEqual(places(4, 2), [1, 2, 3, 4]);
  assert.deepEqual(places(1, 1), [1]);
  // If my own row is somehow missing, the top is shown.
  assert.deepEqual(places(10, 99), [1, 2, 3]);
});
