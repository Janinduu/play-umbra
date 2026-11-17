import { Hono } from 'hono';
import { dayNumberAt } from '../../shared/daily';
import { dailyPostsOn, ensureDailyPost } from '../core/post';
import { tidyPlayerPuzzles } from '../core/tidy';

export const cron = new Hono();

// Called by Reddit's timer once a day at 00:00 UTC (see "scheduler" in devvit.json).
cron.post('/daily-post', async (c) => {
  // The tidy-up runs every night, also while daily posts are switched off.
  try {
    const tidy = await tidyPlayerPuzzles();
    if (tidy.removed > 0) console.log(`Tidy-up removed ${tidy.removed} player puzzle(s) of deleted accounts`);
  } catch (error) {
    console.error(`Tidy-up failed: ${error}`);
  }
  if (!(await dailyPostsOn())) return c.json({ status: 'off' }, 200);
  try {
    // The timer may fire a few seconds early. Ten minutes ahead is always the new day.
    const day = dayNumberAt(Date.now() + 10 * 60 * 1000);
    const post = await ensureDailyPost(day);
    return c.json({ status: post.created ? 'posted' : 'already-there', day, postId: post.id }, 200);
  } catch (error) {
    console.error(`Daily post failed: ${error}`);
    return c.json({ status: 'error' }, 500);
  }
});
