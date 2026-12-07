import { Hono } from 'hono';
import { dayNumberAt } from '../../shared/daily';
import { dailyPostsOn, ensureDailyPost } from '../core/post';
import { tidyPlayerPuzzles } from '../core/tidy';

export const cron = new Hono();

/**
 * Make the day's post if it is missing and the switch is on. Every call leaves one line in
 * Reddit's log, whatever happened: on 3 Dec a day's post was missing and the log could not say
 * whether the timer had run at all (E-103).
 */
async function postOfTheDay(who: string): Promise<{ status: string; day?: number; postId?: string }> {
  if (!(await dailyPostsOn())) {
    console.log(`Daily post (${who}): the switch is OFF, nothing made`);
    return { status: 'off' };
  }
  // The timer may fire a few seconds early. Ten minutes ahead is always the new day.
  const day = dayNumberAt(Date.now() + 10 * 60 * 1000);
  const post = await ensureDailyPost(day);
  console.log(`Daily post (${who}): day ${day}, ${post.created ? 'made' : 'was already there'}, ${post.id}`);
  return { status: post.created ? 'posted' : 'already-there', day, postId: post.id };
}

// Called by Reddit's timer once a day at 00:00 UTC (see "scheduler" in devvit.json).
cron.post('/daily-post', async (c) => {
  // The post first: nothing else may stand between the timer and the day's post.
  let answer: { status: string; day?: number; postId?: string };
  try {
    answer = await postOfTheDay('midnight');
  } catch (error) {
    console.error(`Daily post failed: ${error}`);
    answer = { status: 'error' };
  }
  // The tidy-up runs every night, also while daily posts are switched off.
  try {
    const tidy = await tidyPlayerPuzzles();
    if (tidy.removed > 0) console.log(`Tidy-up removed ${tidy.removed} player puzzle(s) of deleted accounts`);
    if (tidy.outOfTime) console.log(`Tidy-up stopped at its limit of time after ${tidy.looked} puzzle(s); the rest waits for tomorrow`);
  } catch (error) {
    console.error(`Tidy-up failed: ${error}`);
  }
  return c.json(answer, answer.status === 'error' ? 500 : 200);
});

// Two more timers the same night (00:20 and 03:00 UTC): if the day's post is missing, for
// whatever reason, they make it. If it is there, they do nothing.
cron.post('/daily-post-again', async (c) => {
  try {
    return c.json(await postOfTheDay('second look'), 200);
  } catch (error) {
    console.error(`Daily post failed at the second look: ${error}`);
    return c.json({ status: 'error' }, 500);
  }
});
