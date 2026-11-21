// TEST ONLY. It goes together with ALLOW_TEST_DAY and must be removed before we submit.
//
// A page tells our own server how long it took to appear on this phone: when the page file
// arrived, when the first thing was painted, and when each of its files was there. The server
// writes it into its log and stores nothing. No name and nothing about the player is sent.

import { ALLOW_TEST_DAY } from '../shared/api';

let sent = false;

/** Send the times once. `marks` are the page's own moments, in thousandths of a second since it began. */
export function noteSpeed(page: string, marks: Record<string, number>): void {
  if (!ALLOW_TEST_DAY || sent) return;
  sent = true;
  try {
    const at = (n: number): number => Math.round(n);
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const paint: Record<string, number> = {};
    for (const p of performance.getEntriesByType('paint')) paint[p.name] = at(p.startTime);
    const files = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map((r) => ({
      file: r.name.replace(/\?.*$/, '').replace(/^.*\//, ''),
      from: at(r.startTime),
      to: at(r.responseEnd),
      bytes: r.transferSize,
    }));
    const body = {
      page,
      marks,
      paint,
      // connect: the line to Reddit's server stands; wait: its first answer; html: the page file is here.
      nav: nav ? { kind: nav.type, connect: at(nav.connectEnd), wait: at(nav.responseStart), html: at(nav.responseEnd), parsed: at(nav.domContentLoadedEventEnd) } : null,
      files,
      wide: window.innerWidth,
      high: window.innerHeight,
    };
    void fetch('/api/test-speed', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined);
  } catch {
    // Not worth a word: it is only a measurement.
  }
}
