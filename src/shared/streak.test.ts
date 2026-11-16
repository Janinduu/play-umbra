import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStreak, streakAfter, streakOn } from './streak.ts';

test('a streak grows by one for each day in a row', () => {
  let s = streakAfter(null, 4);
  assert.deepEqual(s, { last: 4, count: 1, best: 1 });
  s = streakAfter(s, 5);
  s = streakAfter(s, 6);
  assert.deepEqual(s, { last: 6, count: 3, best: 3 });
});

test('finishing the same day twice does not count twice', () => {
  const s = streakAfter(streakAfter(null, 4), 4);
  assert.equal(s.count, 1);
});

test('a missed day starts the streak again, but the best run is remembered', () => {
  let s = streakAfter(streakAfter(streakAfter(null, 1), 2), 3);
  s = streakAfter(s, 5);
  assert.deepEqual(s, { last: 5, count: 1, best: 3 });
});

test('the streak shown is alive today and tomorrow, then gone', () => {
  const s = streakAfter(streakAfter(null, 1), 2);
  assert.equal(streakOn(s, 2), 2);
  assert.equal(streakOn(s, 3), 2);
  assert.equal(streakOn(s, 4), 0);
  assert.equal(streakOn(null, 4), 0);
});

test('a damaged stored streak counts as none', () => {
  assert.equal(parseStreak('nonsense'), null);
  assert.equal(parseStreak('{"last":3}'), null);
  assert.equal(parseStreak(undefined), null);
  assert.deepEqual(parseStreak('{"last":3,"count":2,"best":5}'), { last: 3, count: 2, best: 5 });
});
