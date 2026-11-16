// Which day a page shows. Used by the feed card and by the game, so they always agree.

import { context } from '@devvit/web/client';
import { ALLOW_TEST_DAY } from '../shared/api';
import { dayCount, dayNumberAt } from '../shared/daily';

/** The day written on this post. A post made before days were written on posts has none. */
function postDay(): number | null {
  try {
    const d = context.postData?.day;
    if (typeof d === 'number' && Number.isInteger(d) && d >= 0) return d;
  } catch {
    // Not inside a Reddit post (for example a preview on a computer).
  }
  return null;
}

/** The post's own day, or today for a post without one. */
export function pageDay(): number {
  if (ALLOW_TEST_DAY) {
    // Test only: the "Day N" button stores a day here, to flip through the days.
    try {
      const v = window.localStorage.getItem('umbra-test-day');
      if (v !== null && /^\d+$/.test(v)) return Number(v) % dayCount();
    } catch {
      // Storage can be switched off; then we just use the post's day.
    }
  }
  return postDay() ?? dayNumberAt(Date.now());
}
