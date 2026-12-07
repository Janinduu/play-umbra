// A limit of time for one piece of work.

/** What `within` answers with when the time ran out before the work was done. */
export const TOO_LATE = Symbol('too late');

/**
 * Wait for `work`, but no longer than `ms` milliseconds. Answers with the work's own answer,
 * or with TOO_LATE. The work itself is not stopped (nothing can stop a call that is already
 * on its way); we only stop waiting for it. If the work fails in time, the failure is passed on.
 */
export function within<T>(ms: number, work: Promise<T>): Promise<T | typeof TOO_LATE> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(TOO_LATE), Math.max(0, ms));
    work.then(
      (answer) => {
        clearTimeout(timer);
        resolve(answer);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    );
    // A failure that arrives after we stopped waiting must not count as an unhandled one.
    work.catch(() => undefined);
  });
}
