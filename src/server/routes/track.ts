import { Hono } from 'hono';
import { telemetry } from '@devvit/analytics/server/reddit';
import { ALLOW_TEST_DAY, type TrackRequest, type TrackResponse } from '../../shared/api';

// Play tracking (Reddit calls it "Journeys"): tells Reddit when a game is ready,
// when a player really starts, how far they get, and when they finish.
// It carries no names and nothing a player typed. If Reddit refuses an event
// (it does for games that are not approved yet), the game does not care.

export const track = new Hono();

/** A journey number as Reddit hands it out. Anything else is ignored. */
export function cleanJourney(id: unknown): string {
  return typeof id === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(id) ? id : '';
}

/** While testing, write down what Reddit answered, so we can read it in the game's log. */
export function noteReceipt(event: string, status: string): void {
  if (ALLOW_TEST_DAY) console.log(`Journey ${event}: ${status}`);
}

track.post('/track', async (c) => {
  const body = await c.req.json<TrackRequest>().catch(() => null);
  try {
    if (body?.event === 'ready') {
      const r = await telemetry.appReady();
      noteReceipt('ready', r.receipt.status);
      return c.json<TrackResponse>({ ok: true, status: r.receipt.status });
    }
    if (body?.event === 'start') {
      const r = await telemetry.startJourney();
      noteReceipt('start', r.receipt.status);
      return c.json<TrackResponse>({ ok: true, status: r.receipt.status, journey: r.journeyId });
    }
    if (body?.event === 'progress') {
      const journeyId = cleanJourney(body.journey);
      const progress = Number(body.progress);
      if (!journeyId || !(progress >= 0 && progress <= 1)) return c.json<TrackResponse>({ ok: false }, 400);
      const r = await telemetry.journeyProgress({ journeyId, progress, action: 'chipping' });
      noteReceipt('progress ' + progress, r.receipt.status);
      return c.json<TrackResponse>({ ok: true, status: r.receipt.status });
    }
    return c.json<TrackResponse>({ ok: false }, 400);
  } catch (error) {
    console.error(`Play tracking failed: ${error}`);
    return c.json<TrackResponse>({ ok: false }, 200);
  }
});

/** The end of a journey, called by the referee when a sculpture has been accepted. */
export async function trackEnd(journey: unknown, win: boolean, score: number): Promise<void> {
  const journeyId = cleanJourney(journey);
  if (!journeyId) return;
  try {
    const r = await telemetry.endJourney({ journeyId, complete: true, game: { win, score } });
    noteReceipt('end', r.receipt.status);
  } catch (error) {
    console.error(`Play tracking (end) failed: ${error}`);
  }
}
