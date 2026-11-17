import { reddit, redis } from '@devvit/web/server';
import { forgetPostIn } from './forget';
import { CUSTOM_POSTS_KEY, CUSTOM_TIDY_KEY, postInfoKey, type PostInfo } from './keys';

// Cleaning up. Three ways a post can go away, and one way a player can:
//   1. a player deletes the puzzle they made (a button in the game),
//   2. a moderator or Reddit deletes a post (Reddit tells us),
//   3. the nightly tidy-up finds a player-made puzzle whose maker's account is gone,
//   4. a player stops coming: everything filed under them is forgotten after 30 days.

export async function rememberPost(postId: string, info: PostInfo): Promise<void> {
  await redis.set(postInfoKey(postId), JSON.stringify(info));
}

/** Forget everything stored for a post that no longer exists. See forget.ts for what that means. */
export function forgetPost(postId: string): Promise<'daily' | 'custom' | 'unknown'> {
  return forgetPostIn(redis, postId);
}

/** Delete a player-made post on Reddit, then forget everything stored for it. */
export async function deletePuzzlePost(postId: string): Promise<void> {
  const post = await reddit.getPostById(postId as `t3_${string}`);
  await post.delete();
  await forgetPost(postId);
}

/** How many player-made puzzles the tidy-up looks at per night. Keeps the job short. */
const TIDY_BATCH = 20;

/**
 * The nightly tidy-up. Reddit does not tell a game when an account is deleted,
 * so each night we look at the next few player-made puzzles and ask Reddit
 * whether the maker named in the title still exists. If not, the puzzle goes,
 * because it carries their name. The name is read from the post itself: we keep
 * no list of who made what beyond 30 days.
 */
export async function tidyPlayerPuzzles(): Promise<{ looked: number; removed: number }> {
  const at = Math.max(0, Number(await redis.get(CUSTOM_TIDY_KEY)) || 0);
  const rows = await redis.zRange(CUSTOM_POSTS_KEY, at, at + TIDY_BATCH - 1, { by: 'rank' });
  let removed = 0;
  for (const row of rows) {
    try {
      const post = await reddit.getPostById(row.member as `t3_${string}`);
      const name = /by u\/([A-Za-z0-9_-]+)\s*$/.exec(post.title)?.[1];
      if (!name) continue;
      // Reddit answers "nobody" for an account that was deleted.
      if ((await reddit.getUserByUsername(name)) === undefined) {
        await deletePuzzlePost(row.member);
        removed++;
      }
    } catch (error) {
      // One post that cannot be read must not stop the rest. It is looked at again next round.
      console.error(`Tidy-up could not check ${row.member}: ${error}`);
    }
  }
  // Next night continue after these. Removed posts have left the list, so step back by that many.
  const next = rows.length < TIDY_BATCH ? 0 : at + TIDY_BATCH - removed;
  await redis.set(CUSTOM_TIDY_KEY, String(next));
  return { looked: rows.length, removed };
}
