import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordinal, sharedPlaces } from './board.ts';

test('equal cubes share a place, and the next place counts everyone ahead', () => {
  // The user's example (7 Dec): goal 13, fifteen players, four perfect cuts.
  assert.deepEqual(
    sharedPlaces([13, 13, 13, 13, 14, 14, 14, 15, 15, 15, 16, 17, 17, 18, 19]),
    [1, 1, 1, 1, 5, 5, 5, 8, 8, 8, 11, 12, 12, 14, 15]
  );
  // Nobody tied: the places are simply 1, 2, 3 (as on #22 in the video: 13, 14 and 16 cubes).
  assert.deepEqual(sharedPlaces([13, 14, 16]), [1, 2, 3]);
  // Everyone tied: everyone is 1st.
  assert.deepEqual(sharedPlaces([9, 9, 9]), [1, 1, 1]);
  assert.deepEqual(sharedPlaces([11]), [1]);
  assert.deepEqual(sharedPlaces([]), []);
});

test('places are written the English way', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 10, 11, 12, 13, 14, 21, 22, 23, 101, 111, 112, 113, 121].map(ordinal),
    ['1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '14th', '21st', '22nd', '23rd', '101st', '111th', '112th', '113th', '121st']
  );
});
