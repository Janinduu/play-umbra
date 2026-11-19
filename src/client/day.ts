// Which puzzle a page shows. Used by the feed card and by the game, so they always agree.

import { context } from '@devvit/web/client';
import { ALLOW_TEST_DAY } from '../shared/api';
import { draftPuzzle, readCustomPost, type CustomPost } from '../shared/custom';
import { dayCount, dayNumberAt, puzzleForDay, shadowNames } from '../shared/daily';
import type { Puzzle } from '../shared/puzzle';

/** What this post remembers: a day number for a daily post, a whole puzzle for a player-made one. */
function postData(): unknown {
  try {
    return context.postData;
  } catch {
    // Not inside a Reddit post (for example a preview on a computer).
    return undefined;
  }
}

/** The post's own day, or today for a post without one. */
function pageDay(): number {
  if (ALLOW_TEST_DAY) {
    // Test only: the "Day N" button stores a day here, to flip through the days.
    try {
      const v = window.localStorage.getItem('umbra-test-day');
      if (v !== null && /^\d+$/.test(v)) return Number(v) % dayCount();
    } catch {
      // Storage can be switched off; then we just use the post's day.
    }
  }
  const d = (postData() as { day?: unknown } | undefined)?.day;
  if (typeof d === 'number' && Number.isInteger(d) && d >= 0) return d;
  return dayNumberAt(Date.now());
}

export type PagePlay = {
  /** The day number of a daily puzzle. Null for a puzzle made by a player. */
  day: number | null;
  puzzle: Puzzle;
  /** The goal our own search found. The server may know a lower one. */
  goal: number;
  /** One short line that names this puzzle. */
  title: string;
  /** The same in two parts, for the top of the play screen: "Umbra #3" and "House & Tree". */
  name: string;
  sub: string;
  custom: CustomPost | null;
};

/** The puzzle of this post: a player-made one if the post carries one, else the daily puzzle. */
export function pagePlay(): PagePlay {
  const custom = readCustomPost(postData());
  if (custom) {
    return {
      day: null,
      puzzle: draftPuzzle(custom),
      goal: custom.goal,
      title: 'Puzzle by u/' + custom.by,
      name: 'Player puzzle #' + custom.id,
      sub: 'by u/' + custom.by,
      custom,
    };
  }
  const day = pageDay();
  const daily = puzzleForDay(day);
  return {
    day,
    puzzle: daily.puzzle,
    goal: daily.info.goal,
    title: '#' + (day + 1) + ' · ' + shadowNames(day),
    name: 'Umbra #' + (day + 1),
    sub: shadowNames(day),
    custom: null,
  };
}
