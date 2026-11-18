import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordinal } from './board.ts';

test('places are written the English way', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 10, 11, 12, 13, 14, 21, 22, 23, 101, 111, 112, 113, 121].map(ordinal),
    ['1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '14th', '21st', '22nd', '23rd', '101st', '111th', '112th', '113th', '121st']
  );
});
