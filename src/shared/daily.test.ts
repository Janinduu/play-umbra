import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_PUZZLES } from './dailyPuzzles.ts';
import { dateLabel, dayNumberAt, postTitle, puzzleForDay, FIRST_DAY_UTC } from './daily.ts';
import { anyRemovable, countCubes, fullBlock, isOnePiece, shadowsWhole } from './puzzle.ts';

test('there are at least 120 daily puzzles', () => {
  assert.ok(DAILY_PUZZLES.length >= 120);
});

test('every daily puzzle starts as a valid block that can be carved', () => {
  for (let day = 0; day < DAILY_PUZZLES.length; day++) {
    const { puzzle, info } = puzzleForDay(day);
    const block = fullBlock(puzzle);
    assert.equal(shadowsWhole(puzzle, block), true, 'shadows, day ' + day);
    assert.equal(isOnePiece(puzzle.size, block), true, 'one piece, day ' + day);
    assert.equal(countCubes(block), info.start, 'start count, day ' + day);
    assert.equal(anyRemovable(puzzle, block), true, 'carvable, day ' + day);
    assert.ok(info.goal < info.start, 'goal below start, day ' + day);
  }
});

test('no pair of shadows is used twice', () => {
  const seen = new Set<string>();
  for (const p of DAILY_PUZZLES) {
    const a = p.front.join('/');
    const b = p.side.join('/');
    const key = [a, b].sort().join(' + ');
    assert.equal(seen.has(key), false, 'repeat: ' + p.frontName + ' + ' + p.sideName);
    seen.add(key);
  }
});

test('the day number follows the UTC calendar', () => {
  assert.equal(dayNumberAt(FIRST_DAY_UTC), 0);
  assert.equal(dayNumberAt(FIRST_DAY_UTC + 24 * 3600 * 1000 - 1), 0);
  assert.equal(dayNumberAt(FIRST_DAY_UTC + 24 * 3600 * 1000), 1);
  assert.equal(dayNumberAt(FIRST_DAY_UTC - 5), 0);
});

test('dates and post titles follow the calendar, in UTC', () => {
  assert.equal(dateLabel(0), 'Mon 16 Nov');
  assert.equal(dateLabel(15), 'Tue 1 Dec');
  // The left wall's shadow is named first (day 1: the tree is on the left wall, the house on the right).
  assert.equal(postTitle(1), 'Umbra #2 · Tree & House');
});

test('the first week stays exactly as it was played while testing', () => {
  const names = DAILY_PUZZLES.slice(0, 7).map((p) => p.frontName + ' & ' + p.sideName);
  assert.deepEqual(names, [
    'Boot & Corner',
    'House & Tree',
    'Cup & Goblet',
    'Window & Steps',
    'Umbrella & Hourglass',
    'Trophy & Key',
    'Bottle & Rocket',
  ]);
});

test('from the second week on, the week gets harder from Monday to Sunday', () => {
  // Monday first. What each weekday asks for (tools/build-puzzles.ts).
  const week: [number, string[]][] = [
    [4, ['medium']],
    [4, ['medium']],
    [4, ['hard', 'very hard']],
    [5, ['hard']],
    [5, ['hard']],
    [5, ['very hard']],
    [5, ['very hard']],
  ];
  for (let day = 7; day < DAILY_PUZZLES.length; day++) {
    const p = DAILY_PUZZLES[day];
    const [size, levels] = week[day % 7] as [number, string[]];
    assert.ok(p, 'day ' + day);
    assert.equal(p.size, size, 'size, day ' + day);
    assert.ok(levels.includes(p.level), 'level ' + p.level + ', day ' + day);
    // The weekend's block is big, but never a wall of cubes.
    if (day % 7 >= 5) assert.ok(p.start <= 70, 'block of at most 70 cubes, day ' + day);
  }
});
