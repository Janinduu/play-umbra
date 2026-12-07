import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { dayNumberAt } from '../../shared/daily';
import { ensureDailyPost, tapDailySwitch } from '../core/post';

export const menu = new Hono();

// "Umbra: make today's post". Makes it if it is missing, then opens it.
menu.post('/post-create', async (c) => {
  try {
    const post = await ensureDailyPost(dayNumberAt(Date.now()));
    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>({ showToast: "Could not make today's post. Try again in a minute." }, 400);
  }
});

// "Umbra: daily posts on / off". The timer runs every day, but only posts while this is on.
menu.post('/daily-toggle', async (c) => {
  try {
    const now = await tapDailySwitch();
    return c.json<UiResponse>(
      {
        showToast:
          now === 'now-on'
            ? 'Daily posts are ON. A new Umbra post appears every day at 00:00 UTC.'
            : now === 'still-on'
              ? 'Daily posts are ON. Nothing was changed. To switch them off, tap this again within one minute.'
              : 'Daily posts are OFF. No post is made until you switch them on.',
      },
      200
    );
  } catch (error) {
    console.error(`Error switching daily posts: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not change the switch. Try again.' }, 400);
  }
});
