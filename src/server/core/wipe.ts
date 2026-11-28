// Clearing what the weeks of testing left behind, before the game opens to players.
//
// While we built the game, results were made that no real play produced: pretend players, answers
// sent on purpose to try the referee, plays on days that had not come yet. None of that may be on
// a board or count as a puzzle's goal when the first real player arrives. A moderator clears it
// with one tap in the community menu ("Umbra: clear test results"). It only works while the daily
// posts are switched OFF: once the game is live, the same tap does nothing.
//
// What goes: every result on every puzzle, every board, every "a player beat our goal" record,
// and every player's streak and medal counts.
// What stays: the posts themselves (daily posts and puzzles made by players), the switch of the
// daily timer, and what players chose in the settings.

import { redis } from '@devvit/web/server';
import { dayCount } from '../../shared/daily';
import { dailyPostsOn } from './post';
import {
  CUSTOM_COUNT_KEY,
  customKey,
  dayKey,
  galleryKey,
  goalKey,
  recordKey,
  resultKey,
  sharedKey,
  spreadKey,
  streakKey,
  trophyKey,
  type Key,
} from './keys';

/** When the clearing was last done (a date as text). Only a note for us. */
const DONE_KEY = 'wipe:done';

export type Cleared = {
  /** True when the game is live (daily posts are on). Then nothing was touched. */
  live: boolean;
  results: number;
  players: number;
};

/** Everything stored for one puzzle. Returns who had finished it. */
async function clearPuzzle(key: Key): Promise<string[]> {
  const finishers = (await redis.zRange(galleryKey(key), 0, -1, { by: 'rank' })).map((f) => f.member);
  for (const who of finishers) await redis.del(resultKey(key, who), sharedKey(key, who));
  await redis.del(galleryKey(key), spreadKey(key), goalKey(key), recordKey(key));
  return finishers;
}

export async function clearTestResults(): Promise<Cleared> {
  if (await dailyPostsOn()) return { live: true, results: 0, players: 0 };

  // Every daily puzzle under both of its names (see dayKey), and every puzzle made by a player.
  const keys: Key[] = [];
  for (let day = 0; day < dayCount(); day++) {
    keys.push(day);
    if (dayKey(day) !== day) keys.push(dayKey(day));
  }
  const made = Math.max(0, Number(await redis.get(CUSTOM_COUNT_KEY)) || 0);
  for (let id = 1; id <= made; id++) keys.push(customKey(id));

  const players = new Set<string>();
  let results = 0;
  // A few at a time: quick enough to finish well inside one request, gentle on the storage.
  for (let at = 0; at < keys.length; at += 12) {
    const found = await Promise.all(keys.slice(at, at + 12).map(clearPuzzle));
    for (const finishers of found) {
      results += finishers.length;
      for (const who of finishers) players.add(who);
    }
  }
  for (const who of players) await redis.del(streakKey(who), trophyKey(who));

  await redis.set(DONE_KEY, new Date().toISOString());
  return { live: false, results, players: players.size };
}
