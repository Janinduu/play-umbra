import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, galleryKey, resultKey } from './keys';

test('the first week is filed under its plain day number, as it always was', () => {
  assert.equal(dayKey(0), 0);
  assert.equal(dayKey(6), 6);
  assert.equal(resultKey(dayKey(3), 't2_anna'), 'result:3:t2_anna');
});

test('the rebuilt days are filed under a new name, so nothing old can show up there', () => {
  assert.equal(dayKey(7), 'n7');
  assert.equal(resultKey(dayKey(9), 't2_anna'), 'result:n9:t2_anna');
  assert.equal(galleryKey(dayKey(30)), 'gallery:n30');
  // Never the same as a player-made puzzle's name ("c" and a number).
  assert.notEqual(dayKey(7), 'c7');
});
