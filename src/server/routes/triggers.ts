import { Hono } from 'hono';
import type { OnAppInstallRequest, OnPostDeleteRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { dayNumberAt } from '../../shared/daily';
import { ensureDailyPost } from '../core/post';
import { forgetPost } from '../core/tidy';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const post = await ensureDailyPost(dayNumberAt(Date.now()));
    const input = await c.req.json<OnAppInstallRequest>();

    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Post created in subreddit ${context.subredditName} with id ${post.id} (trigger: ${input.type})`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>(
      {
        status: 'error',
        message: 'Failed to create post',
      },
      400
    );
  }
});

// A post was deleted (by a moderator, by Reddit, or by our own "delete my puzzle").
// Forget everything we stored for it.
triggers.post('/on-post-delete', async (c) => {
  try {
    const input = await c.req.json<OnPostDeleteRequest>();
    const kind = input.postId ? await forgetPost(input.postId) : 'unknown';
    return c.json<TriggerResponse>({ status: 'success', message: `Post deleted (${kind}), data cleaned` }, 200);
  } catch (error) {
    console.error(`Cleaning up after a deleted post failed: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Clean-up failed' }, 400);
  }
});
