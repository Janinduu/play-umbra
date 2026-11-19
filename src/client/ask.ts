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
export function coverProgress(percent: number): void {
  const fill = document.getElementById('cover-fill');
  if (!fill) return;
  if (fill.style.animation !== 'none') {
    // Take over from where the creeping has come to, without a jump.
    fill.style.width = window.getComputedStyle(fill).width;
    fill.style.animation = 'none';
    void fill.offsetWidth;
  }
  fill.style.width = Math.max(0, Math.min(100, percent)) + '%';
}

/** The game is ready: take the cover away. */
export function liftCover(): void {
  document.getElementById('cover')?.classList.add('gone');
}

/** The game cannot start at all: say why on the cover, with a way to try again. */
export function coverFailed(why: string): void {
  const cover = document.getElementById('cover');
  if (!cover || cover.classList.contains('gone')) return;
  cover.classList.add('failed');
  const line = document.getElementById('cover-why');
  if (line) line.textContent = why;
}
