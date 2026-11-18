// Play tracking (Reddit calls it "Journeys"). Four moments are reported:
//   ready    : the game can be played,
//   start    : the player's first real chip (not just opening the game),
//   progress : a quarter, half, three quarters and all of the way to the goal,
//   end      : sent by the server when the referee accepts the sculpture.
// Nothing here may ever disturb the game: every call is fire-and-forget.

import type { TrackRequest, TrackResponse } from '../shared/api';
import { ask } from './ask';

const STORE = 'umbra-journey';
let journey = '';
try {
  journey = window.sessionStorage.getItem(STORE) ?? '';
} catch {
  // Storage can be switched off; then the journey lives only as long as this page.
}
let starting: Promise<void> | null = null;
/** The furthest quarter already reported: 0, 0.25, 0.5, 0.75 or 1. */
let reported = 0;

async function send(request: TrackRequest): Promise<TrackResponse | null> {
  try {
    return await ask<TrackResponse>('/api/track', request, 8000);
  } catch {
    return null;
  }
}

export function trackReady(): void {
  void send({ event: 'ready' });
}

/** Call on every accepted chip. The first one starts the journey. */
export function trackChip(fraction: number): void {
  if (!starting) {
    reported = 0;
    starting = send({ event: 'start' }).then((r) => {
      journey = r?.journey ?? '';
      try {
        window.sessionStorage.setItem(STORE, journey);
      } catch {
        // No storage: fine.
      }
    });
  }
  // Report each quarter of the way once, even if the player undoes and chips again.
  const quarter = Math.min(1, Math.floor(Math.max(0, fraction) * 4) / 4);
  if (quarter > reported) {
    reported = quarter;
    void starting.then(() => {
      if (journey) void send({ event: 'progress', journey, progress: quarter });
    });
  }
}

/** The journey number to hand to the referee with the finished sculpture. Empty if none was started. */
export async function journeyForDone(): Promise<string> {
  if (starting) await starting;
  const id = journey;
  // This journey ends with Done. A later game (after "play again") starts a new one.
  journey = '';
  starting = null;
  try {
    window.sessionStorage.removeItem(STORE);
  } catch {
    // No storage: fine.
  }
  return id;
}
