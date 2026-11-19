import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRASS, ON_BRASS, PAGE, ROOMS, STUDIO, contrast, mixHex, nightRoom, nightWash, roomFor, wash } from './rooms.ts';

test('each weekday has its room, and player puzzles stand in the studio', () => {
  assert.equal(ROOMS.length, 7);
  // Day 0 was a Monday.
  assert.equal(roomFor(0).name, 'sage');
  assert.equal(roomFor(2).name, 'dusty blue');
  assert.equal(roomFor(6).name, 'teal');
  assert.equal(roomFor(7).name, 'sage');
  assert.equal(roomFor(23).name, roomFor(2).name);
  assert.equal(roomFor(null), STUDIO);
});

test('in every room the shadows are clear on both walls and buttons are readable', () => {
  for (const room of [...ROOMS, STUDIO]) {
    // The shadows are what the puzzle is about: they must stand out from the wall.
    assert.ok(contrast(room.deep, room.wallLeft) >= 3, room.name + ': shadow on the left wall');
    assert.ok(contrast(room.deep, room.wallRight) >= 3, room.name + ': shadow on the right wall');
    // White words on a main button, and the button colour used for words on the page.
    assert.ok(contrast(room.accent, '#ffffff') >= 4.5, room.name + ': white on the button');
    assert.ok(contrast(room.accent, PAGE) >= 4.5, room.name + ': button colour as words on the page');
    // Dark words on the light wash of the player's own row.
    assert.ok(contrast('#25282a', wash(room)) >= 7, room.name + ': words on my row');
  }
});

test('by night the shadows and the words stay just as clear', () => {
  for (const day of [...ROOMS, STUDIO]) {
    const room = nightRoom(day);
    assert.ok(contrast(room.deep, room.wallLeft) >= 3, day.name + ': shadow on the left wall by night');
    assert.ok(contrast(room.deep, room.wallRight) >= 3, day.name + ': shadow on the right wall by night');
    assert.equal(room.accent, BRASS);
    // Light words on the dark wash of the player's own row.
    assert.ok(contrast('#f3eee4', nightWash(day)) >= 7, day.name + ': words on my row by night');
  }
  assert.ok(contrast(ON_BRASS, BRASS) >= 7, 'dark words on the brass button');
});

test('colours mix as expected', () => {
  assert.equal(mixHex('#000000', '#ffffff', 0), '#000000');
  assert.equal(mixHex('#000000', '#ffffff', 1), '#ffffff');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
  assert.ok(Math.abs(contrast('#000000', '#ffffff') - 21) < 0.01);
  assert.equal(contrast('#777777', '#777777'), 1);
});
