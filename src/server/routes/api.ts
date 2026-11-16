import { Hono } from 'hono';
import { context, redis } from '@devvit/web/server';
import { ANSWERS } from '../answers';
import {
  ALLOW_TEST_DAY,
  type BestResponse,
  type DayStats,
  type DoneRequest,
  type DoneResponse,
  type PlayerResult,
  type TodayResponse,
} from '../../shared/api';
import { dayCount, dayNumberAt, puzzleForDay } from '../../shared/daily';
import { beatShare, judge, medalFor } from '../../shared/result';

export const api = new Hono();

/** Anything that belongs to a player is forgotten 30 days after it was last touched. */
const KEEP_SECONDS = 30 * 24 * 60 * 60;
const keepUntil = (): Date => new Date(Date.now() + KEEP_SECONDS * 1000);

const resultKey = (day: number, userId: string): string => `result:${day}:${userId}`;
/** cube count -> how many players ended there. Holds no names. */
const spreadKey = (day: number): string => `spread:${day}`;
/** The goal after a player beat ours. */
const goalKey = (day: number): string => `goal:${day}`;
/** The cubes of the sculpture that beat ours. Holds no names. */
const recordKey = (day: number): string => `record:${day}`;

/** The server decides which day it is. The page may only choose while testing. */
function whichDay(asked: unknown): number {
  const today = dayNumberAt(Date.now());
  if (!ALLOW_TEST_DAY) return today;
  const n = Number(asked);
  if (asked === undefined || asked === null || asked === '' || !Number.isInteger(n) || n < 0) {
    return today;
  }
  return n % dayCount();
}

async function goalNow(day: number): Promise<number> {
  const built = puzzleForDay(day).info.goal;
  const stored = Number(await redis.get(goalKey(day)));
  return Number.isInteger(stored) && stored > 0 && stored < built ? stored : built;
}

async function statsFor(day: number, cubes: number): Promise<DayStats> {
  const spread = await redis.hGetAll(spreadKey(day));
  let players = 0;
  for (const n of Object.values(spread)) players += Number(n) || 0;
  return { players, beat: beatShare(spread, cubes) };
}

function readResult(raw: string | undefined): PlayerResult | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PlayerResult;
  } catch {
    return null;
  }
}

api.get('/today', async (c) => {
  const day = whichDay(c.req.query('day'));
  const userId = context.userId;
  const goal = await goalNow(day);
  let result: PlayerResult | null = null;
  if (userId) {
    const key = resultKey(day, userId);
    result = readResult(await redis.get(key));
    // Looking at your result counts as "still in use": push the 30 days forward.
    if (result) await redis.expire(key, KEEP_SECONDS);
  }
  const stats = result ? await statsFor(day, result.cubes) : null;
  return c.json<TodayResponse>({ day, loggedIn: !!userId, goal, result, stats });
});

api.post('/done', async (c) => {
  let body: DoneRequest;
  try {
    body = await c.req.json<DoneRequest>();
  } catch {
    return c.json<DoneResponse>({ ok: false, message: 'That did not arrive properly. Try again.' }, 400);
  }
  const day = whichDay(body?.day);
  const { puzzle } = puzzleForDay(day);

  // The referee: check the sculpture from scratch with the game's own rules.
  const judged = judge(puzzle, body?.kept);
  if (!judged.ok) {
    return c.json<DoneResponse>(
      { ok: false, message: 'That sculpture does not follow the rules.' },
      400
    );
  }
  const kept = (body.kept as number[]).slice().sort((a, b) => a - b);
  const goal = await goalNow(day);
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
    });
  }

  // One result per player per day. "nx" means: only write if nothing is there yet,
  // so tapping Done twice, or on two phones, can never save two results.
  // After writing we read it back: if what is stored is not ours, an earlier Done won.
  const key = resultKey(day, userId);
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  await redis.set(key, JSON.stringify({ ...fresh, stamp }), { nx: true, expiration: keepUntil() });
  const stored = readResult(await redis.get(key)) as (PlayerResult & { stamp?: string }) | null;
  if (stored && stored.stamp !== stamp) {
    return c.json<DoneResponse>({
      ok: true,
      saved: true,
      result: stored,
      stats: await statsFor(day, stored.cubes),
    });
  }
  await redis.hIncrBy(spreadKey(day), String(fresh.cubes), 1);
  // A new record: the goal drops for everyone, and this sculpture becomes the day's
  // best answer. Only the cubes are kept there, never who made it.
  if (fresh.beatGoal && fresh.cubes < (await goalNow(day))) {
    await redis.set(goalKey(day), String(fresh.cubes));
    await redis.set(recordKey(day), JSON.stringify(kept));
  }
  return c.json<DoneResponse>({
    ok: true,
    saved: true,
    result: fresh,
    stats: await statsFor(day, fresh.cubes),
  });
});

// One best sculpture for the day. Only for a player whose result is already saved,
// so it can never be used to play that day.
api.get('/best', async (c) => {
  const day = whichDay(c.req.query('day'));
  const userId = context.userId;
  if (!userId || !(await redis.get(resultKey(day, userId)))) {
    return c.json<BestResponse>({ ok: false }, 403);
  }
  const { puzzle, info } = puzzleForDay(day);
  let kept = ANSWERS[day % ANSWERS.length] ?? [];
  // If a player beat our goal, their sculpture is the best answer now.
  const raw = await redis.get(recordKey(day));
  if (raw) {
    try {
      const record: unknown = JSON.parse(raw);
      const judged = judge(puzzle, record);
      if (judged.ok && judged.cubes < info.goal) kept = record as number[];
    } catch {
      // Unreadable record: fall back to our own answer.
    }
  }
  if (kept.length === 0) return c.json<BestResponse>({ ok: false }, 404);
  return c.json<BestResponse>({ ok: true, kept });
});

// TEST ONLY: wipe my own result for a day so it can be played again.
api.post('/test-reset', async (c) => {
  if (!ALLOW_TEST_DAY) return c.json({ ok: false }, 404);
  const userId = context.userId;
  const body = await c.req.json<{ day?: number }>().catch(() => ({ day: undefined }));
  const day = whichDay(body.day);
  if (userId) {
    const key = resultKey(day, userId);
    const old = readResult(await redis.get(key));
    if (old) {
      await redis.del(key);
      await redis.hIncrBy(spreadKey(day), String(old.cubes), -1);
    }
  }
  return c.json({ ok: true });
});
