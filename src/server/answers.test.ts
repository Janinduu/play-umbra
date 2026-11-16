import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAILY_PUZZLES } from '../shared/dailyPuzzles';
import { puzzleForDay } from '../shared/daily';
import { judge } from '../shared/result';
import { ANSWERS } from './answers';

test('there is one best answer for every day', () => {
  assert.equal(ANSWERS.length, DAILY_PUZZLES.length);
});

test('every best answer follows the rules and reaches the goal exactly', () => {
  for (let day = 0; day < ANSWERS.length; day++) {
    const { puzzle, info } = puzzleForDay(day);
    const judged = judge(puzzle, ANSWERS[day]);
    assert.ok(judged.ok, 'day ' + day + ' breaks the rules');
    if (judged.ok) assert.equal(judged.cubes, info.goal, 'day ' + day + ' misses the goal');
  }
});
