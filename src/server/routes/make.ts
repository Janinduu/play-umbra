import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import { ALLOW_TEST_DAY, type MakeResponse, type UnmakeResponse } from '../../shared/api';
import {
  PROBLEM_TEXT,
  checkDraft,
  customTitle,
  draftKey,
  readCustomPost,
  type CustomPost,
  type Draft,
} from '../../shared/custom';
import { dayNumberAt } from '../../shared/daily';
import {
  CUSTOM_COUNT_KEY,
  CUSTOM_POSTS_KEY,
  CUSTOM_SEEN_KEY,
  KEEP_SECONDS,
  customBestKey,
  madeTodayKey,
  makerPostsKey,
} from '../core/keys';
import { POST_STYLES } from '../core/post';
import { deletePuzzlePost, rememberPost } from '../core/tidy';

// "Make your own": a player draws two shadows, and the drawing becomes a post
// with their Reddit name on it. The player only ever sends squares, never words.

export const make = new Hono();

/** How hard the quick carver tries when it looks for the goal of a new puzzle. */
const CARVE_ROUNDS = 6000;

const postUrl = (postId: string): string =>
  `https://reddit.com/r/${context.subredditName}/comments/${postId}`;

make.post('/make', async (c) => {
  const userId = context.userId;
  if (!userId) {
    return c.json<MakeResponse>({ ok: false, message: 'Log in to Reddit to post a puzzle.' }, 401);
  }
  const body: unknown = await c.req.json().catch(() => null);

  // The referee checks the drawing from scratch and finds the goal itself.
  // Nothing the page says about the puzzle is trusted.
  const checked = checkDraft(body, CARVE_ROUNDS);
  if (!checked.ok) {
    return c.json<MakeResponse>({ ok: false, message: PROBLEM_TEXT[checked.reason] }, 400);
  }
  const draft = body as Draft;

  const already = await redis.hGet(CUSTOM_SEEN_KEY, draftKey(draft));
  if (already) {
    return c.json<MakeResponse>(
      { ok: false, message: 'This exact puzzle already exists. Change a square or two.' },
      409
    );
  }

  // One puzzle per player per day. "nx" means: only write if nothing is there yet.
  // We read it back to learn whether the write was ours.
  const limitKey = madeTodayKey(userId, dayNumberAt(Date.now()));
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  if (!ALLOW_TEST_DAY) {
    await redis.set(limitKey, stamp, {
      nx: true,
      expiration: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    });
    if ((await redis.get(limitKey)) !== stamp) {
      return c.json<MakeResponse>(
        { ok: false, message: 'One puzzle a day. Come back tomorrow for the next one.' },
        429
      );
    }
  }

  try {
    const name = (await reddit.getCurrentUsername()) ?? 'a player';
    const id = await redis.incrBy(CUSTOM_COUNT_KEY, 1);
    const postData: CustomPost = {
      kind: 'custom',
      id,
      size: draft.size,
      front: draft.front,
      side: draft.side,
      by: name,
      start: checked.start,
      goal: checked.goal,
    };
    // The answer stays on the server. The post itself only carries the puzzle.
    await redis.set(customBestKey(id), JSON.stringify(checked.cells));
    const post = await reddit.submitCustomPost({ title: customTitle(id, name), postData, styles: POST_STYLES });
    await redis.hSet(CUSTOM_SEEN_KEY, { [draftKey(draft)]: post.id });
    // What this post is, so everything about it can be cleaned up if it is ever deleted.
    await rememberPost(post.id, { kind: 'custom', id, drawing: draftKey(draft), by: name });
    await redis.zAdd(CUSTOM_POSTS_KEY, { member: post.id, score: Date.now() });
    await redis.zAdd(makerPostsKey(userId), { member: post.id, score: Date.now() });
    await redis.expire(makerPostsKey(userId), KEEP_SECONDS);
    return c.json<MakeResponse>({ ok: true, url: postUrl(post.id) });
  } catch (error) {
    console.error(`Making a player puzzle failed: ${error}`);
    // Give the player their one-a-day back: nothing was posted.
    if (!ALLOW_TEST_DAY) await redis.del(limitKey);
    return c.json<MakeResponse>({ ok: false, message: 'The puzzle could not be posted. Try again.' }, 500);
  }
});

// "Delete my puzzle". The post was made by the game's account, so Reddit itself
// gives the maker no way to delete it. This does: only for the maker, only on
// their own player-made post.
make.post('/unmake', async (c) => {
  const userId = context.userId;
  const postId = context.postId;
  const custom = readCustomPost(context.postData);
  if (!userId || !postId || !custom) {
    return c.json<UnmakeResponse>({ ok: false, message: 'This is not a puzzle you can delete.' }, 403);
  }
  if ((await redis.zScore(makerPostsKey(userId), postId)) === undefined) {
    return c.json<UnmakeResponse>({ ok: false, message: 'Only the maker can delete this puzzle.' }, 403);
  }
  try {
    // A puzzle posted before we kept notes on posts has none: write it now, so the clean-up finds everything.
    await rememberPost(postId, { kind: 'custom', id: custom.id, drawing: draftKey(custom) });
    await deletePuzzlePost(postId);
    await redis.zRem(makerPostsKey(userId), [postId]);
    return c.json<UnmakeResponse>({ ok: true });
  } catch (error) {
    console.error(`Deleting a player puzzle failed: ${error}`);
    return c.json<UnmakeResponse>({ ok: false, message: 'The puzzle could not be deleted. Try again.' }, 500);
  }
});
