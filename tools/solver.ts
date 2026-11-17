// The "proper search": finds the fewest cubes a puzzle can be carved down to.
// Runs on our own computer ahead of time, never inside the game.
//
// Two parts:
//   1. A quick carver that plays the puzzle thousands of times in clever ways
//      and keeps its best sculpture.
//   2. A complete search that tries to prove nothing smaller exists. On big
//      blocks it may run out of time; then the answer is "best found, not proven".

import { carve, makeRandom, prepare, type Board } from '../src/shared/carver.ts';
import type { Puzzle } from '../src/shared/puzzle.ts';

export type Solved = {
  /** Fewest cubes found. */
  best: number;
  /** The cells of one sculpture with that many cubes. */
  cells: number[];
  /** No sculpture can have fewer cubes than this (simple counting argument). */
  floor: number;
  /** True when the complete search finished: nothing smaller exists. */
  proven: boolean;
  /** How many positions the complete search looked at. */
  nodes: number;
};

// ----- Part 1 is the quick carver in src/shared/carver.ts -----

// ----- Part 2: the complete search -----
//
// It grows a sculpture one touching cube at a time, so it is always in one
// piece. At each step it counts how many more cubes are needed at the very
// least. If that already cannot beat the best answer we have, it gives up on
// that path. When every path has been given up on, the best answer is proven.

function prove(
  b: Board,
  startBest: number,
  nodeLimit: number
): { best: number; cells: number[] | null; finished: boolean; nodes: number } {
  // 1 = cube kept, 0 = cube ruled out, -1 = not decided yet.
  const state = new Int8Array(b.cellCount);
  for (const c of b.cells) state[c] = -1;
  const lineIn = new Int32Array(b.lines.length);
  const inList: number[] = [];
  let best = startBest;
  let bestCells: number[] | null = null;
  let nodes = 0;
  let stopped = false;
  const seen = new Int32Array(b.cellCount);
  let stamp = 0;
  const stack: number[] = [];

  // For two shadow squares at the same height: the one cube that covers both.
  const lineTotal = b.lines.length;
  const cellAt = new Int32Array(lineTotal * lineTotal).fill(-1);
  for (const c of b.cells) cellAt[(b.lineA[c] as number) * lineTotal + (b.lineB[c] as number)] = c;

  const matchOf = new Int32Array(lineTotal);
  const visited = new Int32Array(lineTotal);
  let visitStamp = 0;
  let openSide: number[] = [];
  const usable = (c: number): boolean => c >= 0 && state[c] === -1 && seen[c] === stamp;
  const tryMatch = (frontLine: number): boolean => {
    for (const sideLine of openSide) {
      if (visited[sideLine] === visitStamp) continue;
      if (!usable(cellAt[frontLine * lineTotal + sideLine] as number)) continue;
      visited[sideLine] = visitStamp;
      const other = matchOf[sideLine] as number;
      if (other < 0 || tryMatch(other)) {
        matchOf[sideLine] = frontLine;
        return true;
      }
    }
    return false;
  };

  /** Fewest extra cubes still needed, or -1 when this path can no longer work. */
  const stillNeeded = (): number => {
    let need = 0;
    for (const layer of b.layers) {
      const openFront: number[] = [];
      openSide = [];
      for (const l of layer.front) if (lineIn[l] === 0) openFront.push(l);
      for (const l of layer.side) if (lineIn[l] === 0) openSide.push(l);
      if (openFront.length === 0 && openSide.length === 0) continue;
      for (const l of openFront) {
        let ok = false;
        for (const c of b.lines[l] as number[])
          if (usable(c)) {
            ok = true;
            break;
          }
        if (!ok) return -1;
      }
      for (const l of openSide) {
        let ok = false;
        for (const c of b.lines[l] as number[])
          if (usable(c)) {
            ok = true;
            break;
          }
        if (!ok) return -1;
      }
      // One cube can cover a front square and a side square at once. Count the
      // most such pairs still possible; every other open square needs its own cube.
      for (const l of openSide) matchOf[l] = -1;
      let pairs = 0;
      for (const l of openFront) {
        visitStamp++;
        if (tryMatch(l)) pairs++;
      }
      need += openFront.length + openSide.length - pairs;
    }
    return need;
  };

  const keep = (c: number): void => {
    state[c] = 1;
    inList.push(c);
    lineIn[b.lineA[c] as number]!++;
    lineIn[b.lineB[c] as number]!++;
  };
  const unkeep = (c: number): void => {
    inList.pop();
    lineIn[b.lineA[c] as number]!--;
    lineIn[b.lineB[c] as number]!--;
  };

  const search = (): void => {
    if (stopped) return;
    if (++nodes > nodeLimit) {
      stopped = true;
      return;
    }
    // Everything that can still be joined on: reach out through undecided cubes.
    stamp++;
    const root = inList[0] as number;
    seen[root] = stamp;
    stack.length = 0;
    stack.push(root);
    const edge: number[] = [];
    while (stack.length > 0) {
      const i = stack.pop() as number;
      const kept = state[i] === 1;
      for (const m of b.near[i] as number[]) {
        if (state[m] === 0 || seen[m] === stamp) continue;
        seen[m] = stamp;
        stack.push(m);
        if (kept && state[m] === -1) edge.push(m);
      }
    }
    // A cube first reached from an undecided cube may still touch a kept one.
    for (const c of inList)
      for (const m of b.near[c] as number[])
        if (state[m] === -1 && !edge.includes(m)) edge.push(m);

    const need = stillNeeded();
    if (need < 0) return;
    if (inList.length + need >= best) return;
    if (need === 0) {
      best = inList.length;
      bestCells = inList.slice();
      return;
    }
    // Most useful cubes first: ones that cover two open shadow squares, then one.
    const worth = (c: number): number =>
      (lineIn[b.lineA[c] as number] === 0 ? 1 : 0) + (lineIn[b.lineB[c] as number] === 0 ? 1 : 0);
    edge.sort((x, y) => worth(y) - worth(x));

    // Try each touching cube in turn. Once one has been fully explored it is
    // ruled out for the ones after it, so no sculpture is looked at twice.
    let tried = 0;
    for (const c of edge) {
      keep(c);
      search();
      unkeep(c);
      state[c] = 0;
      tried++;
      if (stopped) break;
    }
    for (let i = 0; i < tried; i++) state[edge[i] as number] = -1;
  };

  // Some cube of the smallest shadow square must be kept: try each as the first cube.
  let first = b.lines[0] as number[];
  for (const l of b.lines) if (l.length < first.length) first = l;
  let tried = 0;
  for (const c of first) {
    keep(c);
    search();
    unkeep(c);
    state[c] = 0;
    tried++;
    if (stopped) break;
  }
  for (let i = 0; i < tried; i++) state[first[i] as number] = -1;
  return { best, cells: bestCells, finished: !stopped, nodes };
}

export function solve(p: Puzzle, opts: { rounds?: number; nodeLimit?: number } = {}): Solved {
  const b = prepare(p);
  let floor = 0;
  for (const layer of b.layers) floor += Math.max(layer.front.length, layer.side.length);
  const quick = carve(b, makeRandom(p.size * 7919 + b.cells.length), opts.rounds ?? 4000);
  if (quick.best === floor) {
    return { best: quick.best, cells: quick.cells, floor, proven: true, nodes: 0 };
  }
  const full = prove(b, quick.best, opts.nodeLimit ?? 20_000_000);
  return {
    best: full.best,
    cells: full.cells ?? quick.cells,
    floor,
    proven: full.finished,
    nodes: full.nodes,
  };
}

/** Where careless play ends: carve at random, many times, and list the cubes left each time. */
export function randomEnds(p: Puzzle, plays: number, seed: number): number[] {
  const b = prepare(p);
  const out: number[] = [];
  for (let i = 0; i < plays; i++) out.push(carve(b, makeRandom(seed + i * 101), 0).best);
  return out;
}

/** A fast look for a good answer, without the long proof. */
export function quickBest(p: Puzzle, rounds: number): number {
  const b = prepare(p);
  return carve(b, makeRandom(p.size * 7919 + b.cells.length), rounds).best;
}

export { makeRandom };
