import { reddit, redis } from '@devvit/web/server';
import { postTitle } from '../../shared/daily';
import { dayPostKey as postKey } from './keys';
import { rememberPost } from './tidy';

/** '1' while the daily timer is allowed to make posts. Anything else means off. */
const SWITCH_KEY = 'daily:on';

/**
 * What Reddit shows in a post before the game's page has arrived: the page's own
 * colour, for a light Reddit and for a dark one, so nothing flashes.
 */
export const POST_STYLES = { backgroundColor: '#F7F5F0FF', backgroundColorDark: '#1C242BFF' };

export async function dailyPostsOn(): Promise<boolean> {
  return (await redis.get(SWITCH_KEY)) === '1';
}

export async function setDailyPosts(on: boolean): Promise<void> {
  await redis.set(SWITCH_KEY, on ? '1' : '0');
}

/** Set by a first tap on the switch while it is on. Only a second tap within a minute switches off. */
const OFF_ASKED_KEY = 'daily:off-asked';

/**
 * A tap on "daily posts on / off". Switching ON is one tap. Switching OFF takes two taps within
 * a minute, so a tap made only to look at the switch can never stop the posts (E-103).
 */
export async function tapDailySwitch(): Promise<'now-on' | 'still-on' | 'now-off'> {
  if (!(await dailyPostsOn())) {
    await setDailyPosts(true);
    return 'now-on';
  }
  if (await redis.get(OFF_ASKED_KEY)) {
    await redis.del(OFF_ASKED_KEY);
    await setDailyPosts(false);
    return 'now-off';
  }
  await redis.set(OFF_ASKED_KEY, '1', { expiration: new Date(Date.now() + 60 * 1000) });
  return 'still-on';
}

export type DailyPost = { id: string; created: boolean };

/**
 * Makes the post for a day, unless it already exists. Safe to call twice at the
 * same moment: only one caller gets to make the post, the other is told to wait.
 */
export async function ensureDailyPost(day: number): Promise<DailyPost> {
  const key = postKey(day);
  const existing = await redis.get(key);
  if (existing && !existing.startsWith('making:')) return { id: existing, created: false };

  // Put our name on the day first. "nx" means: only if nobody else has.
  // The claim wears off after two minutes, in case making the post fails halfway.
  const claim = `making:${Date.now()}-${Math.random().toString(36).slice(2)}`;
  await redis.set(key, claim, { nx: true, expiration: new Date(Date.now() + 2 * 60 * 1000) });
  if ((await redis.get(key)) !== claim) {
    throw new Error('Another request is already making the post for day ' + day);
  }
  try {
    const post = await reddit.submitCustomPost({
      title: postTitle(day),
      // The post remembers which day it is, so an old post keeps showing its own puzzle.
      postData: { day },
      styles: POST_STYLES,
    });
    await redis.set(key, post.id);
    await rememberPost(post.id, { kind: 'daily', day });
    return { id: post.id, created: true };
  } catch (error) {
    await redis.del(key);
    throw error;
  }
}
