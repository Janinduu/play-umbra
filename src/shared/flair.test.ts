import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flairText, readTrophies } from './flair.ts';

test('the badge shows the streak and the best kind of trophy', () => {
  assert.equal(flairText(0, { gold: 0, silver: 0, bronze: 0 }), 'Carver');
  assert.equal(flairText(1, { gold: 0, silver: 0, bronze: 0 }), 'Carver');
  assert.equal(flairText(4, { gold: 0, silver: 0, bronze: 0 }), '4-day streak');
  assert.equal(flairText(4, { gold: 2, silver: 5, bronze: 1 }), '4-day streak · 2 gold');
  assert.equal(flairText(1, { gold: 0, silver: 3, bronze: 1 }), '3 silver');
  assert.equal(flairText(0, { gold: 0, silver: 0, bronze: 1 }), '1 bronze');
});

test('stored trophy counts are read carefully', () => {
  assert.deepEqual(readTrophies({ gold: '2', silver: '0', bronze: 'x' }), { gold: 2, silver: 0, bronze: 0 });
  assert.deepEqual(readTrophies(undefined), { gold: 0, silver: 0, bronze: 0 });
  assert.deepEqual(readTrophies({ gold: '-3' }), { gold: 0, silver: 0, bronze: 0 });
});
