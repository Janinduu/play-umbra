// Judging a finished sculpture. Used by the server (the referee) and by tests.

import { countCubes, fullBlock, isOnePiece, shadowsWhole, type Puzzle, type Sculpture } from './puzzle';

export type Medal = 'gold' | 'silver' | 'bronze' | 'none';

/**
 * One exact step for each medal: gold at the goal, silver one cube above, bronze two above.
 * (Until 6 Dec 2026 silver was one or two above and bronze three. A teammate: two players with
 * different scores got the same medal, and almost every careless play won one. E-106, E-107.)
 */
export function medalFor(cubes: number, goal: number): Medal {
  if (cubes <= goal) return 'gold';
  if (cubes === goal + 1) return 'silver';
  if (cubes === goal + 2) return 'bronze';
  return 'none';
}

export type Judged =
  | { ok: true; cubes: number; sculpture: Sculpture }
  | { ok: false; reason: 'bad-data' | 'not-in-block' | 'shadow-broken' | 'not-one-piece' };

/** Checks a list of kept cubes sent by a player. Trusts nothing. */
export function judge(p: Puzzle, kept: unknown): Judged {
  const cells = p.size ** 3;
  if (!Array.isArray(kept) || kept.length === 0 || kept.length > cells) {
    return { ok: false, reason: 'bad-data' };
  }
  const block = fullBlock(p);
  const sculpture: Sculpture = new Array<boolean>(cells).fill(false);
  for (const c of kept) {
    if (typeof c !== 'number' || !Number.isInteger(c) || c < 0 || c >= cells) {
      return { ok: false, reason: 'bad-data' };
    }
    if (sculpture[c]) return { ok: false, reason: 'bad-data' };
    if (!block[c]) return { ok: false, reason: 'not-in-block' };
    sculpture[c] = true;
  }
  if (!shadowsWhole(p, sculpture)) return { ok: false, reason: 'shadow-broken' };
  if (!isOnePiece(p.size, sculpture)) return { ok: false, reason: 'not-one-piece' };
  return { ok: true, cubes: countCubes(sculpture), sculpture };
}

/**
 * Out of the other players, what share ended with more cubes than this score.
 * `spread` maps a cube count to how many players ended on it (this player included).
 * Returns null when nobody else has finished yet.
 */
export function beatShare(spread: Record<string, number | string>, cubes: number): number | null {
  let total = 0;
  let worse = 0;
  for (const [k, n] of Object.entries(spread)) {
    const count = Number(n);
    if (!Number.isFinite(count) || count <= 0) continue;
    total += count;
    if (Number(k) > cubes) worse += count;
  }
  const others = total - 1;
  if (others <= 0) return null;
  return Math.round((worse / others) * 100);
}
