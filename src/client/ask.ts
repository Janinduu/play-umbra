import { noteSpeed } from './speedNote';
// Talking to our server, and the cover that hides the page while it starts.

/**
 * Ask the server something and get its answer. It gives up after a while
 * instead of waiting forever, so a bad connection never leaves a button stuck.
 * Pass `body` to send something; leave it out to only ask.
 */
export async function ask<T>(url: string, body?: unknown, waitMs = 12_000): Promise<T> {
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), waitMs);
  try {
    const reply = await fetch(
      url,
      body === undefined
        ? { signal: stop.signal }
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: stop.signal,
          }
    );
    return (await reply.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Show a short message on a button, then put its usual words back. */
export function flash(button: HTMLButtonElement, text: string, after: () => void): void {
  button.textContent = text;
  button.disabled = true;
  window.setTimeout(() => {
    button.disabled = false;
    after();
  }, 2200);
}

/**
 * Move the loading bar on. It has been creeping by itself; from the first call
 * the game says how far it really is (0 to 100).
 */
export function coverProgress(percent: number, overMs = 500): void {
  const fill = document.getElementById('cover-fill');
  if (!fill) return;
  if (fill.style.animation !== 'none') {
    // Take over from where the creeping has come to, without a jump.
    fill.style.width = window.getComputedStyle(fill).width;
    fill.style.animation = 'none';
    void fill.offsetWidth;
  }
  fill.style.transition = 'width ' + Math.round(overMs) + 'ms ' + (overMs > 600 ? 'linear' : 'ease-out');
  fill.style.width = Math.max(0, Math.min(100, percent)) + '%';
}

/** The three stones of the loading screen have all landed and come to rest this long after they start. */
const STONES_REST_MS = 2400;

/**
 * How long until the falling stones have come to rest, in milliseconds. 0 when
 * they already have, or when they do not move at all (a phone that asks for
 * less motion).
 */
function untilStonesRest(): number {
  try {
    const stone = document.querySelector('.fall-stone');
    if (!stone || typeof stone.getAnimations !== 'function') {
      // An old phone that cannot tell: go by the time since the page began.
      return stone ? Math.max(0, STONES_REST_MS + 150 - performance.now()) : 0;
    }
    const fall = stone.getAnimations()[0];
    const at = Number(fall?.currentTime);
    if (!fall || !Number.isFinite(at)) return 0;
    return Math.max(0, STONES_REST_MS - at);
  } catch {
    return 0;
  }
}

/**
 * The game is ready. On a fast phone that is long before the stones have
 * fallen, and the loading screen was gone before anyone could see it. So let
 * the stones land first while the bar runs to its end, then fade the cover away
 * gently. On a slow connection, where the stones have landed long ago, nothing
 * is added. `then` runs at the moment the game can be seen.
 */
export function liftCover(then?: () => void): void {
  const cover = document.getElementById('cover');
  const wait = cover && !cover.classList.contains('gone') ? untilStonesRest() : 0;
  // TEST ONLY (goes with speedNote.ts): how long the game took to be ready on this phone, and how
  // long it then still waited for the falling stones to land.
  noteSpeed('game', { ready: Math.round(performance.now()), stones: Math.round(wait) });
  coverProgress(100, Math.max(350, wait));
  window.setTimeout(() => {
    cover?.classList.add('gone');
    then?.();
  }, wait);
}

/** The game cannot start at all: say why on the cover, with a way to try again. */
export function coverFailed(why: string): void {
  const cover = document.getElementById('cover');
  if (!cover || cover.classList.contains('gone')) return;
  cover.classList.add('failed');
  const line = document.getElementById('cover-why');
  if (line) line.textContent = why;
}
