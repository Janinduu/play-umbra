import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import { ANSWERS } from '../answers';
import {
  KEEP_SECONDS,
  customBestKey,
  customKey,
  galleryKey,
  goalKey,
  keepUntil,
  makerPostsKey,
  recordKey,
  resultKey,
  sharedCommentKey,
  sharedKey,
  spreadKey,
  stickyKey,
  streakKey,
  trophyKey,
  type Key,
} from '../core/keys';
import {
  ALLOW_TEST_DAY,
  type BestResponse,
  type DayStats,
  type DoneRequest,
  type DoneResponse,
  type GalleryEntry,
  type GalleryResponse,
  type PlayerResult,
  type ShareResponse,
  type TodayResponse,
} from '../../shared/api';
import { draftPuzzle, readCustomPost, type CustomPost } from '../../shared/custom';
import { dayCount, dayNumberAt, puzzleForDay } from '../../shared/daily';
import { flairText, readTrophies } from '../../shared/flair';
import { checkRemove, fullBlock, type Puzzle } from '../../shared/puzzle';
import { beatShare, judge, medalFor } from '../../shared/result';
import { RESULTS_COMMENT, shareText } from '../../shared/share';
import { parseStreak, streakAfter, streakOn } from '../../shared/streak';
import { trackEnd } from './track';

export const api = new Hono();

/** Fewest cubes first; among equal scores, whoever finished earlier comes first. */
const galleryScore = (cubes: number): number => cubes + Date.now() / 1e13;
/** How many sculptures the gallery shows. */
const GALLERY_MAX = 24;

/** What is stored for a player's day: the result, plus their Reddit name for the gallery. */
type Stored = PlayerResult & { name?: string; stamp?: string };

/** The day written on the post this request comes from, if it has one. Never a day in the future. */
function postDay(): number | null {
  const d = (context.postData as { day?: unknown } | undefined)?.day;
  if (typeof d !== 'number' || !Number.isInteger(d) || d < 0) return null;
  return Math.min(d, dayNumberAt(Date.now()));
}

/**
 * The server decides which day it is: the day written on the post, or today
 * for a post without one. The page may only choose while testing.
 */
function whichDay(asked: unknown): number {
  const real = postDay() ?? dayNumberAt(Date.now());
  if (!ALLOW_TEST_DAY) return real;
  const n = Number(asked);
  if (asked === undefined || asked === null || asked === '' || !Number.isInteger(n) || n < 0) {
    return real;
  }
  return n % dayCount();
}

/** The puzzle a request is about, and where its stored things are filed. */
type Play = {
  key: Key;
  puzzle: Puzzle;
  /** The goal our own search found, before any player beat it. */
  builtGoal: number;
  /** The day number, or null for a puzzle made by a player. */
  day: number | null;
  custom: CustomPost | null;
};

/** A post made by a player carries its own puzzle. Every other post shows a daily puzzle. */
function whichPlay(asked: unknown): Play {
  const custom = readCustomPost(context.postData);
  if (custom) {
    return { key: customKey(custom.id), puzzle: draftPuzzle(custom), builtGoal: custom.goal, day: null, custom };
  }
  const day = whichDay(asked);
  const { puzzle, info } = puzzleForDay(day);
  return { key: day, puzzle, builtGoal: info.goal, day, custom: null };
}

async function goalNow(play: Play): Promise<number> {
  const stored = Number(await redis.get(goalKey(play.key)));
  return Number.isInteger(stored) && stored > 0 && stored < play.builtGoal ? stored : play.builtGoal;
}

async function playersOn(day: Key): Promise<number> {
  const spread = await redis.hGetAll(spreadKey(day));
  let players = 0;
  for (const n of Object.values(spread)) players += Number(n) || 0;
  return players;
}

async function statsFor(day: Key, cubes: number): Promise<DayStats> {
  const spread = await redis.hGetAll(spreadKey(day));
  let players = 0;
  for (const n of Object.values(spread)) players += Number(n) || 0;
  return { players, beat: beatShare(spread, cubes) };
}

function readResult(raw: string | null | undefined): Stored | null {
  if (!raw) return null;
  try {
    const r = JSON.parse(raw) as Stored;
    if (!Array.isArray(r.kept) || !Number.isInteger(r.cubes) || !Number.isInteger(r.goal)) return null;
    // The trophy always follows today's trophy rules, whatever was written at the time.
    r.medal = medalFor(r.cubes, r.goal);
    return r;
  } catch {
    return null;
  }
}

/** What the page gets: the result without the extra things we keep beside it. */
function publicResult(r: Stored): PlayerResult {
  return { cubes: r.cubes, medal: r.medal, goal: r.goal, beatGoal: r.beatGoal, kept: r.kept };
}

api.get('/today', async (c) => {
  const play = whichPlay(c.req.query('day'));
  const day = play.key;
  const userId = context.userId;
  const goal = await goalNow(play);
  let result: PlayerResult | null = null;
  if (userId) {
    const key = resultKey(day, userId);
    const stored = readResult(await redis.get(key));
    // Looking at your result counts as "still in use": push the 30 days forward.
    if (stored) {
      result = publicResult(stored);
      await redis.expire(key, KEEP_SECONDS);
    }
  }
  let streak = 0;
  if (userId) {
    const kept = parseStreak(await redis.get(streakKey(userId)));
    // On a player-made puzzle there is no day: show the streak as it stands today.
    streak = streakOn(kept, play.day ?? dayNumberAt(Date.now()));
    if (kept) await redis.expire(streakKey(userId), KEEP_SECONDS);
  }
  const stats = result ? await statsFor(day, result.cubes) : null;
  const players = stats ? stats.players : await playersOn(day);
  // The maker of a player-made puzzle may delete it. Coming here also keeps their
  // list of puzzles alive for another 30 days.
  let mine = false;
  if (userId && play.custom && context.postId) {
    mine = (await redis.zScore(makerPostsKey(userId), context.postId)) !== undefined;
    if (mine) await redis.expire(makerPostsKey(userId), KEEP_SECONDS);
  }
  return c.json<TodayResponse>({
    day: play.day ?? -1,
    loggedIn: !!userId,
    goal,
    result,
    stats,
    players,
    streak,
    mine,
    shared: !!userId && !!(await redis.get(sharedKey(day, userId))),
  });
});

api.post('/done', async (c) => {
  let body: DoneRequest;
  try {
    body = await c.req.json<DoneRequest>();
  } catch {
    return c.json<DoneResponse>({ ok: false, message: 'That did not arrive properly. Try again.' }, 400);
  }
  const play = whichPlay(body?.day);
  const day = play.key;
  const { puzzle } = play;
  const today = dayNumberAt(Date.now());

  // The referee: check the sculpture from scratch with the game's own rules.
  const judged = judge(puzzle, body?.kept);
  if (!judged.ok) {
    return c.json<DoneResponse>(
      { ok: false, message: 'That sculpture does not follow the rules.' },
      400
    );
  }
  const kept = (body.kept as number[]).slice().sort((a, b) => a - b);
  const goal = await goalNow(play);
  // Play tracking: this game is over. "Win" means a trophy; the score is how many cubes were chipped.
  const chipped = fullBlock(puzzle).filter(Boolean).length - judged.cubes;
  await trackEnd(body.journey, medalFor(judged.cubes, goal) !== 'none', chipped);
  const fresh: PlayerResult = {
    cubes: judged.cubes,
    medal: medalFor(judged.cubes, goal),
    goal,
    beatGoal: judged.cubes < goal,
    kept,
  };

  const userId = context.userId;
  if (!userId) {
    // Not logged in: show the result, save nothing.
    return c.json<DoneResponse>({
      ok: true,
      saved: false,
      result: fresh,
      stats: { players: 0, beat: null },
      streak: 0,
    });
  }

  // One result per player per day. "nx" means: only write if nothing is there yet,
  // so tapping Done twice, or on two phones, can never save two results.
  // After writing we read it back: if what is stored is not ours, an earlier Done won.
  const key = resultKey(day, userId);
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  // The Reddit name goes beside the result, so the gallery can say who made it.
  let name: string | undefined;
  try {
    name = await reddit.getCurrentUsername();
  } catch {
    name = undefined;
  }
  const mine: Stored = { ...fresh, stamp, ...(name ? { name } : {}) };
  await redis.set(key, JSON.stringify(mine), { nx: true, expiration: keepUntil() });
  const stored = readResult(await redis.get(key));
  if (stored && stored.stamp !== stamp) {
    return c.json<DoneResponse>({
      ok: true,
      saved: true,
      result: publicResult(stored),
      stats: await statsFor(day, stored.cubes),
      streak: streakOn(parseStreak(await redis.get(streakKey(userId))), play.day ?? today),
    });
  }
  await redis.hIncrBy(spreadKey(day), String(fresh.cubes), 1);
  // Into the day's gallery. The list is forgotten 30 days after the last player joined it.
  await redis.zAdd(galleryKey(day), { member: userId, score: galleryScore(fresh.cubes) });
  await redis.expire(galleryKey(day), KEEP_SECONDS);
  // One more day in a row (or the first day of a new run). Only the daily puzzle of
  // the real day counts: a player-made puzzle, or an old post finished later, cannot
  // mend a broken streak.
  let streak = parseStreak(await redis.get(streakKey(userId)));
  if (play.day !== null && (ALLOW_TEST_DAY || play.day === today)) {
    streak = streakAfter(streak, play.day);
    await redis.set(streakKey(userId), JSON.stringify(streak), { expiration: keepUntil() });
  }
  // The badge next to the player's name in this community: streak and trophies.
  // Only daily puzzles count toward it. If Reddit refuses, the result still stands.
  if (play.day !== null && name) {
    try {
      if (fresh.medal !== 'none') await redis.hIncrBy(trophyKey(userId), fresh.medal, 1);
      await redis.expire(trophyKey(userId), KEEP_SECONDS);
      const trophies = readTrophies(await redis.hGetAll(trophyKey(userId)));
      await reddit.setUserFlair({
        subredditName: context.subredditName,
        username: name,
        text: flairText(streakOn(streak, play.day), trophies),
        backgroundColor: '#1D2A33',
        textColor: 'light',
      });
    } catch (error) {
      console.error(`Setting the badge failed: ${error}`);
    }
  }
  // A new record: the goal drops for everyone, and this sculpture becomes the day's
  // best answer. Only the cubes are kept there, never who made it.
  if (fresh.beatGoal && fresh.cubes < (await goalNow(play))) {
    await redis.set(goalKey(day), String(fresh.cubes));
    await redis.set(recordKey(day), JSON.stringify(kept));
  }
  return c.json<DoneResponse>({
    ok: true,
    saved: true,
    result: fresh,
    stats: await statsFor(day, fresh.cubes),
    streak: streakOn(streak, play.day ?? today),
  });
});

// "Share my result": the player asked, in a separate and clearly labelled step, to
// put their result into this post's comments. The game writes the words; the
// player types nothing. It goes under one pinned "Results" comment, never at the
// top level, so the comments stay free for talk.
api.post('/share', async (c) => {
  const body = await c.req.json<{ day?: number }>().catch(() => ({ day: undefined }));
  const play = whichPlay(body.day);
  const userId = context.userId;
  const postId = context.postId;
  if (!userId || !postId) {
    return c.json<ShareResponse>({ ok: false, message: 'Log in to Reddit to share.' }, 401);
  }
  const stored = readResult(await redis.get(resultKey(play.key, userId)));
  if (!stored) return c.json<ShareResponse>({ ok: false, message: 'Finish the puzzle first.' }, 400);
  // Once per player per puzzle.
  if (await redis.get(sharedKey(play.key, userId))) return c.json<ShareResponse>({ ok: true });

  try {
    const streak =
      play.day !== null ? streakOn(parseStreak(await redis.get(streakKey(userId))), play.day) : 0;
    const text = shareText(stored, streak);

    // The pinned "Results" comment is made the first time someone shares on a post.
    let parent = await redis.get(stickyKey(postId));
    if (!parent) {
      const results = await reddit.submitComment({ id: postId, text: RESULTS_COMMENT, runAs: 'APP' });
      await results.distinguish(true);
      parent = results.id;
      await redis.set(stickyKey(postId), parent);
    }

    // Under the player's own name where Reddit allows it. Until Reddit has approved
    // the game, it only allows that for the game's owner; for everyone else the
    // game's account posts the line with the player's name in front.
    const name = stored.name ?? (await reddit.getCurrentUsername()) ?? 'a player';
    const named = 'u/' + name + ' \u00b7 ' + text;
    let comment;
    try {
      comment = await reddit.submitComment({ id: parent as `t1_${string}`, text, runAs: 'USER' });
      // Reddit's guide: before approval, "as the player" quietly posts from the
      // game's account for everyone but the owner, without an error. Then the line
      // would carry no name at all, so add it.
      if (comment.authorName !== name) {
        try {
          comment = await comment.edit({ text: named });
        } catch (error) {
          console.error(`Adding the player's name to a shared result failed: ${error}`);
        }
      }
    } catch (error) {
      console.error(`Sharing as the player was refused, using the game's account: ${error}`);
      comment = await reddit.submitComment({ id: parent as `t1_${string}`, text: named, runAs: 'APP' });
    }
    await redis.set(sharedKey(play.key, userId), comment.id, { expiration: keepUntil() });
    await redis.set(sharedCommentKey(comment.id), JSON.stringify({ key: play.key, userId }), {
      expiration: keepUntil(),
    });
    return c.json<ShareResponse>({ ok: true });
  } catch (error) {
    console.error(`Sharing a result failed: ${error}`);
    return c.json<ShareResponse>({ ok: false, message: 'Could not post the comment. Try again.' }, 500);
  }
});

// Take a shared result back. The comment may have been posted by the game's
// account (then Reddit gives the player no way to delete it), so the game must
// offer this itself.
api.post('/unshare', async (c) => {
  const body = await c.req.json<{ day?: number }>().catch(() => ({ day: undefined }));
  const play = whichPlay(body.day);
  const userId = context.userId;
  if (!userId) return c.json<ShareResponse>({ ok: false, message: 'Log in to Reddit first.' }, 401);
  const commentId = await redis.get(sharedKey(play.key, userId));
  if (commentId) {
    try {
      const comment = await reddit.getCommentById(commentId as `t1_${string}`);
      try {
        // Works when the game's account wrote the comment.
        await comment.delete();
      } catch {
        // The player's own comment: the game, as moderator, can only remove it.
        await comment.remove();
      }
    } catch (error) {
      // Already gone, or Reddit refused. Either way the player asked to forget it.
      console.error(`Removing a shared comment failed: ${error}`);
    }
    await redis.del(sharedKey(play.key, userId), sharedCommentKey(commentId));
  }
  return c.json<ShareResponse>({ ok: true });
});

// One best sculpture for the day. Only for a player whose result is already saved,
// so it can never be used to play that day.
api.get('/best', async (c) => {
  const play = whichPlay(c.req.query('day'));
  const day = play.key;
  const userId = context.userId;
  if (!userId || !(await redis.get(resultKey(day, userId)))) {
    return c.json<BestResponse>({ ok: false }, 403);
  }
  const { puzzle } = play;
  let kept: number[] = [];
  if (play.day !== null) {
    kept = ANSWERS[play.day % ANSWERS.length] ?? [];
  } else if (play.custom) {
    // A player-made puzzle: the answer our search found when the puzzle was posted.
    try {
      const found: unknown = JSON.parse((await redis.get(customBestKey(play.custom.id))) ?? '[]');
      if (judge(puzzle, found).ok) kept = found as number[];
    } catch {
      // Unreadable: no best answer to show.
    }
  }
  // If a player beat our goal, their sculpture is the best answer now.
  const raw = await redis.get(recordKey(day));
  if (raw) {
    try {
      const record: unknown = JSON.parse(raw);
      const judged = judge(puzzle, record);
      if (judged.ok && judged.cubes < play.builtGoal) kept = record as number[];
    } catch {
      // Unreadable record: fall back to our own answer.
    }
  }
  if (kept.length === 0) return c.json<BestResponse>({ ok: false }, 404);
  return c.json<BestResponse>({ ok: true, kept });
});

// The gallery: today's sculptures by other players, fewest cubes first.
// Only for a player whose result is already saved, so it can never help with the puzzle.
api.get('/gallery', async (c) => {
  const day = whichPlay(c.req.query('day')).key;
  const userId = context.userId;
  if (!userId || !(await redis.get(resultKey(day, userId)))) {
    return c.json<GalleryResponse>({ ok: false }, 403);
  }
  // One more than we show, because the asker is left out of their own gallery.
  const rows = await redis.zRange(galleryKey(day), 0, GALLERY_MAX, { by: 'rank' });
  const others = rows.filter((r) => r.member !== userId).slice(0, GALLERY_MAX);
  const raws = await Promise.all(others.map((r) => redis.get(resultKey(day, r.member))));
  const entries: GalleryEntry[] = [];
  for (const raw of raws) {
    const r = readResult(raw);
    // A result can be gone (30 days passed, or the player was removed): skip it.
    if (!r) continue;
    entries.push({ name: r.name ?? 'a player', cubes: r.cubes, medal: r.medal, kept: r.kept });
  }
  return c.json<GalleryResponse>({ ok: true, entries });
});

// TEST ONLY: wipe my own result for a day so it can be played again.
api.post('/test-reset', async (c) => {
  if (!ALLOW_TEST_DAY) return c.json({ ok: false }, 404);
  const userId = context.userId;
  const body = await c.req.json<{ day?: number }>().catch(() => ({ day: undefined }));
  const day = whichPlay(body.day).key;
  if (userId) {
    const key = resultKey(day, userId);
    const old = readResult(await redis.get(key));
    if (old) {
      await redis.del(key);
      await redis.hIncrBy(spreadKey(day), String(old.cubes), -1);
      await redis.zRem(galleryKey(day), [userId]);
    }
  }
  return c.json({ ok: true });
});

// TEST ONLY: add five pretend players to a day, so the gallery can be tried alone.
// Each one chips at random, by the real rules, and stops somewhere near the goal.
api.post('/test-fill', async (c) => {
  if (!ALLOW_TEST_DAY) return c.json({ ok: false }, 404);
  const body = await c.req.json<{ day?: number }>().catch(() => ({ day: undefined }));
  const play = whichPlay(body.day);
  const day = play.key;
  const { puzzle } = play;
  const goal = await goalNow(play);
  for (let n = 0; n < 5; n++) {
    const s = fullBlock(puzzle);
    let cubes = s.filter(Boolean).length;
    const stopAt = goal + Math.floor(Math.random() * 6);
    while (cubes > stopAt) {
      const can: number[] = [];
      s.forEach((on, i) => {
        if (on && checkRemove(puzzle, s, i) === 'ok') can.push(i);
      });
      const pick = can[Math.floor(Math.random() * can.length)];
      if (pick === undefined) break;
      s[pick] = false;
      cubes--;
    }
    const kept = s.flatMap((on, i) => (on ? [i] : []));
    const id = `pretend-${Date.now()}-${n}`;
    const pretend: Stored = {
      cubes,
      medal: medalFor(cubes, goal),
      goal,
      beatGoal: false,
      kept,
      name: 'pretend_player_' + (100 + Math.floor(Math.random() * 900)),
    };
    await redis.set(resultKey(day, id), JSON.stringify(pretend), { expiration: keepUntil() });
    await redis.hIncrBy(spreadKey(day), String(cubes), 1);
    await redis.zAdd(galleryKey(day), { member: id, score: galleryScore(cubes) });
  }
  await redis.expire(galleryKey(day), KEEP_SECONDS);
  return c.json({ ok: true });
});
