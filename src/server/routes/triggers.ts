import { Hono } from 'hono';
import type {
  OnAppInstallRequest,
  OnCommentDeleteRequest,
  OnPostDeleteRequest,
  TriggerResponse,
} from '@devvit/web/shared';
import { context, redis } from '@devvit/web/server';
import { dayNumberAt } from '../../shared/daily';
import { ensureDailyPost } from '../core/post';
import { sharedCommentKey, sharedKey, stickyKey, type Key } from '../core/keys';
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

// A comment was deleted. If it was a shared result, forget that the player shared,
// so nothing about that comment is left. If it was a post's pinned "Results"
// comment, forget that too, so a new one is made at the next share.
triggers.post('/on-comment-delete', async (c) => {
  try {
    const input = await c.req.json<OnCommentDeleteRequest>();
    const { commentId, postId } = input;
    if (commentId) {
      const raw = await redis.get(sharedCommentKey(commentId));
      if (raw) {
        const share = JSON.parse(raw) as { key?: Key; userId?: string };
        if (share.key !== undefined && share.userId) await redis.del(sharedKey(share.key, share.userId));
        await redis.del(sharedCommentKey(commentId));
      }
      if (postId && (await redis.get(stickyKey(postId))) === commentId) await redis.del(stickyKey(postId));
    }
    return c.json<TriggerResponse>({ status: 'success', message: 'Comment deleted, data cleaned' }, 200);
  } catch (error) {
    console.error(`Cleaning up after a deleted comment failed: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Clean-up failed' }, 400);
  }
});
