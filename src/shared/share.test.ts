import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESULTS_COMMENT, shareText } from './share.ts';

test('a shared result says how the player did, in one line', () => {
  assert.equal(
    shareText({ cubes: 13, goal: 13, medal: 'gold', beatGoal: false }, 4),
    '**Gold** · 13 cubes (goal 13) · 4-day streak'
  );
  assert.equal(shareText({ cubes: 16, goal: 15, medal: 'silver', beatGoal: false }, 1), '**Silver** · 16 cubes (goal 15)');
  assert.equal(shareText({ cubes: 22, goal: 15, medal: 'none', beatGoal: false }, 0), '**Done** · 22 cubes (goal 15)');
  assert.equal(shareText({ cubes: 12, goal: 13, medal: 'gold', beatGoal: true }, 2), '**A new Perfect cut!** · 12 cubes (goal 13) · 2-day streak');
});

test('the pinned comment shows how to hide a spoiler without hiding its own words', () => {
  // What Reddit receives must hold a real backslash in front of ">!", or the example would turn into a hidden spoiler.
  const backslash = String.fromCharCode(92);
  assert.ok(RESULTS_COMMENT.includes('(spoilers ' + backslash + '>!like this!<)'));
  assert.equal(RESULTS_COMMENT.split(backslash).length, 2);
});
