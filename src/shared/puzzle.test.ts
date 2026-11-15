import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_PUZZLE,
  cellIndex,
  checkRemove,
  countCubes,
  fullBlock,
  isOnePiece,
  looseAfterRemove,
  anyRemovable,
  shadowsWhole,
} from './puzzle.ts';

test('the starting block has 28 cubes and is a valid sculpture', () => {
  const s = fullBlock(TEST_PUZZLE);
  assert.equal(countCubes(s), 28);
  assert.equal(shadowsWhole(TEST_PUZZLE, s), true);
  assert.equal(isOnePiece(4, s), true);
});

test('a cube with a twin behind it can be chipped', () => {
  const s = fullBlock(TEST_PUZZLE);
  // Top layer is full 4x4, so any single top cube has cover in both directions.
  assert.equal(checkRemove(TEST_PUZZLE, s, cellIndex(4, 0, 0, 3)), 'ok');
});

test('chipping the last cube in a line breaks a shadow', () => {
  const s = fullBlock(TEST_PUZZLE);
  // Leg at x=0, z=0 has cubes at y=1 and y=2. Remove one, then the other.
  s[cellIndex(4, 0, 1, 0)] = false;
  assert.equal(checkRemove(TEST_PUZZLE, s, cellIndex(4, 0, 2, 0)), 'breaks-shadow');
});

test('an empty cell cannot be chipped', () => {
  const s = fullBlock(TEST_PUZZLE);
  assert.equal(checkRemove(TEST_PUZZLE, s, cellIndex(4, 1, 1, 0)), 'empty');
});

test('a floating group is not one piece', () => {
  const s = new Array<boolean>(64).fill(false);
  s[cellIndex(4, 0, 0, 0)] = true;
  s[cellIndex(4, 3, 3, 3)] = true;
  assert.equal(isOnePiece(4, s), false);
});

test('a cube that holds two parts together cannot be chipped', () => {
  const s = new Array<boolean>(64).fill(false);
  // A column of three; the middle one holds the top one up.
  s[cellIndex(4, 0, 0, 0)] = true;
  s[cellIndex(4, 0, 0, 1)] = true;
  s[cellIndex(4, 0, 0, 2)] = true;
  const p = { size: 4, front: [], side: [] };
  // Shadows do not match here, so test the one-piece rule directly.
  const after = s.slice();
  after[cellIndex(4, 0, 0, 1)] = false;
  assert.equal(isOnePiece(p.size, after), false);
});

test('chipping the middle of a column leaves the top cube loose', () => {
  const s = new Array<boolean>(64).fill(false);
  s[cellIndex(4, 0, 0, 0)] = true;
  s[cellIndex(4, 1, 0, 0)] = true;
  s[cellIndex(4, 0, 0, 1)] = true;
  s[cellIndex(4, 0, 0, 2)] = true;
  assert.deepEqual(looseAfterRemove(4, s, cellIndex(4, 0, 0, 1)), [cellIndex(4, 0, 0, 2)]);
});

test('the starting block has cubes that can be chipped', () => {
  assert.equal(anyRemovable(TEST_PUZZLE, fullBlock(TEST_PUZZLE)), true);
});

test('greedy chipping always ends in a valid sculpture with fewer cubes', () => {
  const s = fullBlock(TEST_PUZZLE);
  for (let i = 0; i < s.length; i++) if (checkRemove(TEST_PUZZLE, s, i) === 'ok') s[i] = false;
  assert.equal(shadowsWhole(TEST_PUZZLE, s), true);
  assert.equal(isOnePiece(4, s), true);
  assert.equal(anyRemovable(TEST_PUZZLE, s), false);
  assert.ok(countCubes(s) < 28);
});
