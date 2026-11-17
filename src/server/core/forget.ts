// Forgetting everything stored for a post that no longer exists.
// Written against a small "store" description instead of the real storage, so
// that a test can run it on pretend data and check exactly what is gone.

import {
  CUSTOM_POSTS_KEY,
  CUSTOM_SEEN_KEY,
  customBestKey,
  customKey,
  dayPostKey,
  galleryKey,
  goalKey,
  postInfoKey,
  recordKey,
  resultKey,
  spreadKey,
  stickyKey,
  type PostInfo,
} from './keys';

/** The few things the clean-up needs from storage. The real storage offers all of them. */
export type Store = {
  get(key: string): Promise<string | undefined>;
  del(...keys: string[]): Promise<void>;
  zRange(
    key: string,
    start: number,
    stop: number,
    options: { by: 'rank' }
  ): Promise<{ member: string; score: number }[]>;
  zRem(key: string, members: string[]): Promise<number>;
  hDel(key: string, fields: string[]): Promise<number>;
};

export function readPostInfo(raw: string | undefined): PostInfo | null {
  if (!raw) return null;
  try {
    const info = JSON.parse(raw) as PostInfo;
    if (info.kind === 'daily' && Number.isInteger(info.day)) return info;
    if (info.kind === 'custom' && Number.isInteger(info.id) && typeof info.drawing === 'string') return info;
  } catch {
    // Unreadable: treat as unknown.
  }
  return null;
}

/**
 * Forget everything stored for a deleted post. Safe to call twice.
 * - A day's post: only the note of which post it was, so a new one can be made.
 *   The day's results belong to the day, not to the post, and stay.
 * - A player-made puzzle: everything. Every player's result on it, the list of
 *   who finished, the goal, the best answer, and the note that this drawing
 *   exists (so the same drawing may be posted again).
 */
export async function forgetPostIn(store: Store, postId: string): Promise<'daily' | 'custom' | 'unknown'> {
  const info = readPostInfo(await store.get(postInfoKey(postId)));
  if (!info) return 'unknown';
  if (info.kind === 'daily') {
    if ((await store.get(dayPostKey(info.day))) === postId) await store.del(dayPostKey(info.day));
  } else {
    const key = customKey(info.id);
    const finishers = await store.zRange(galleryKey(key), 0, -1, { by: 'rank' });
    for (const f of finishers) await store.del(resultKey(key, f.member));
    await store.del(galleryKey(key), spreadKey(key), goalKey(key), recordKey(key), customBestKey(info.id));
    await store.hDel(CUSTOM_SEEN_KEY, [info.drawing]);
    await store.zRem(CUSTOM_POSTS_KEY, [postId]);
  }
  await store.del(postInfoKey(postId), stickyKey(postId));
  return info.kind;
}
