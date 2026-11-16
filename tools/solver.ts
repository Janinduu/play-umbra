// The "proper search": finds the fewest cubes a puzzle can be carved down to.
// Runs on our own computer ahead of time, never inside the game.
//
// Two parts:
//   1. A quick carver that plays the puzzle thousands of times in clever ways
//      and keeps its best sculpture.
//   2. A complete search that tries to prove nothing smaller exists. On big
//      blocks it may run out of time; then the answer is "best found, not proven".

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

type Board = {
  cellCount: number;
  allowed: Uint8Array;
  cells: number[];
  near: number[][];
  /** Each cell belongs to two "lines": one square of the front shadow, one of the side. */
  lineA: Int32Array;
  lineB: Int32Array;
  lines: number[][];
  /** Lines grouped by height, front lines then side lines. */
  layers: { front: number[]; side: number[] }[];
};

function prepare(p: Puzzle): Board {
  const n = p.size;
  const cellCount = n * n * n;
  const allowed = new Uint8Array(cellCount);
  const lineA = new Int32Array(cellCount).fill(-1);
  const lineB = new Int32Array(cellCount).fill(-1);
  const lines: number[][] = [];
  const layers: { front: number[]; side: number[] }[] = [];
  for (let z = 0; z < n; z++) {
    const frontId = new Array<number>(n).fill(-1);
    const sideId = new Array<number>(n).fill(-1);
    const layer = { front: [] as number[], side: [] as number[] };
    for (let i = 0; i < n; i++) {
      if (p.front[z]?.[i]) {
        frontId[i] = lines.length;
        layer.front.push(lines.length);
        lines.push([]);
      }
    }
    for (let i = 0; i < n; i++) {
      if (p.side[z]?.[i]) {
        sideId[i] = lines.length;
        layer.side.push(lines.length);
        lines.push([]);
      }
    }
    layers.push(layer);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const a = frontId[x] as number;
        const b = sideId[y] as number;
        if (a < 0 || b < 0) continue;
        const c = x + y * n + z * n * n;
        allowed[c] = 1;
        lineA[c] = a;
        lineB[c] = b;
        (lines[a] as number[]).push(c);
        (lines[b] as number[]).push(c);
      }
  }
  const near: number[][] = [];
  const cells: number[] = [];
  for (let c = 0; c < cellCount; c++) {
    const list: number[] = [];
    if (allowed[c]) {
      cells.push(c);
      const x = c % n;
      const y = Math.floor(c / n) % n;
      const z = Math.floor(c / (n * n));
      if (x > 0 && allowed[c - 1]) list.push(c - 1);
      if (x < n - 1 && allowed[c + 1]) list.push(c + 1);
      if (y > 0 && allowed[c - n]) list.push(c - n);
      if (y < n - 1 && allowed[c + n]) list.push(c + n);
      if (z > 0 && allowed[c - n * n]) list.push(c - n * n);
      if (z < n - 1 && allowed[c + n * n]) list.push(c + n * n);
    }
    near.push(list);
  }
  return { cellCount, allowed, cells, near, lineA, lineB, lines, layers };
}

/** A small repeatable random number maker, so the same puzzle always gives the same answer. */
function makeRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list: number[], random: () => number): void {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const t = list[i] as number;
    list[i] = list[j] as number;
    list[j] = t;
  }
}

// ----- Part 1: the quick carver -----

function carve(b: Board, random: () => number, rounds: number): { best: number; cells: number[] } {
  const has = new Uint8Array(b.cellCount);
  const lineCount = new Int32Array(b.lines.length);
  let total = 0;
  const put = (c: number): void => {
    has[c] = 1;
    total++;
    lineCount[b.lineA[c] as number]!++;
    lineCount[b.lineB[c] as number]!++;
  };
  const take = (c: number): void => {
    has[c] = 0;
    total--;
    lineCount[b.lineA[c] as number]!--;
    lineCount[b.lineB[c] as number]!--;
  };
  const seen = new Int32Array(b.cellCount);
  let stamp = 0;
  const stack: number[] = [];
  /** Would the sculpture still be valid without this cube? */
  const canTake = (c: number): boolean => {
    if ((lineCount[b.lineA[c] as number] as number) < 2) return false;
    if ((lineCount[b.lineB[c] as number] as number) < 2) return false;
    let start = -1;
    for (const m of b.near[c] as number[])
      if (has[m]) {
        start = m;
        break;
      }
    if (start < 0) return false;
    stamp++;
    seen[c] = stamp;
    seen[start] = stamp;
    stack.length = 0;
    stack.push(start);
    let reached = 1;
    while (stack.length > 0) {
      const i = stack.pop() as number;
      for (const m of b.near[i] as number[])
        if (has[m] && seen[m] !== stamp) {
          seen[m] = stamp;
          reached++;
          stack.push(m);
        }
    }
    return reached === total - 1;
  };
  const order = b.cells.slice();
  const carveDown = (): void => {
    shuffle(order, random);
    let changed = true;
    while (changed) {
      changed = false;
      for (const c of order)
        if (has[c] && canTake(c)) {
          take(c);
          changed = true;
        }
    }
  };

  for (const c of b.cells) put(c);
  carveDown();
  let bestCount = total;
  let bestCells = b.cells.filter((c) => has[c]);
  let current = bestCells.slice();
  for (let round = 0; round < rounds; round++) {
    // Start from the sculpture we are exploring, glue a few cubes back on, carve again.
    for (const c of b.cells) if (has[c]) take(c);
    for (const c of current) put(c);
    const addBack = 1 + Math.floor(random() * 5);
    for (let k = 0; k < addBack; k++) {
      const edge: number[] = [];
      for (const c of b.cells) {
        if (has[c]) continue;
        for (const m of b.near[c] as number[])
          if (has[m]) {
            edge.push(c);
            break;
          }
      }
      if (edge.length === 0) break;
      put(edge[Math.floor(random() * edge.length)] as number);
    }
    carveDown();
    if (total <= current.length) current = b.cells.filter((c) => has[c]);
    if (total < bestCount) {
      bestCount = total;
      bestCells = current.slice();
    }
    // Now and then start again from the full block, so we do not get stuck in one corner.
    if (round % 400 === 399) {
      for (const c of b.cells) if (!has[c]) put(c);
      carveDown();
      current = b.cells.filter((c) => has[c]);
      if (total < bestCount) {
        bestCount = total;
        bestCells = current.slice();
      }
    }
  }
  return { best: bestCount, cells: bestCells };
}

// ----- Part 2: the complete search -----

function prove(
  b: Board,
  startBest: number,
  nodeLimit: number
): { best: number; cells: number[] | null; finished: boolean; nodes: number } {
  // 1 = cube kept, 0 = cube gone for good, -1 = not decided yet.
  const state = new Int8Array(b.cellCount);
  for (const c of b.cells) state[c] = -1;
  const lineIn = new Int32Array(b.lines.length);
  let inCount = 0;
  let firstIn = -1;
  const inList: number[] = [];
  let best = startBest;
  let bestCells: number[] | null = null;
  let nodes = 0;
  let stopped = false;
  const seen = new Int32Array(b.cellCount);
  let stamp = 0;
  const stack: number[] = [];

  const keep = (c: number): void => {
    state[c] = 1;
    inCount++;
    inList.push(c);
    lineIn[b.lineA[c] as number]!++;
    lineIn[b.lineB[c] as number]!++;
  };
  const unkeep = (c: number): void => {
    inCount--;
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
    // How many more cubes are needed at the very least, counting by height.
    let need = 0;
    for (const layer of b.layers) {
      let a = 0;
      let s = 0;
      for (const l of layer.front) if (lineIn[l] === 0) a++;
      for (const l of layer.side) if (lineIn[l] === 0) s++;
      need += a > s ? a : s;
    }
    if (inCount + need >= best) return;

    // Which cubes can still be joined to the first kept cube?
    firstIn = inList.length > 0 ? (inList[0] as number) : -1;
    if (firstIn >= 0) {
      stamp++;
      seen[firstIn] = stamp;
      stack.length = 0;
      stack.push(firstIn);
      while (stack.length > 0) {
        const i = stack.pop() as number;
        for (const m of b.near[i] as number[])
          if (state[m] !== 0 && seen[m] !== stamp) {
            seen[m] = stamp;
            stack.push(m);
          }
      }
      for (const c of inList) if (seen[c] !== stamp) return;
    }
    const usable = (c: number): boolean => state[c] === -1 && (firstIn < 0 || seen[c] === stamp);

    // Pick the shadow square that has the fewest cubes left that could cover it.
    let pick = -1;
    let pickCount = 1e9;
    for (let l = 0; l < b.lines.length; l++) {
      if (lineIn[l] !== 0) continue;
      let k = 0;
      for (const c of b.lines[l] as number[]) if (usable(c)) k++;
      if (k === 0) return;
      if (k < pickCount) {
        pickCount = k;
        pick = l;
      }
    }

    let options: number[];
    if (pick >= 0) {
      options = (b.lines[pick] as number[]).filter(usable);
    } else {
      // Every shadow square is covered. Is it one piece?
      stamp++;
      seen[firstIn] = stamp;
      stack.length = 0;
      stack.push(firstIn);
      let reached = 1;
      const edge: number[] = [];
      while (stack.length > 0) {
        const i = stack.pop() as number;
        for (const m of b.near[i] as number[]) {
          if (seen[m] === stamp) continue;
          if (state[m] === 1) {
            seen[m] = stamp;
            reached++;
            stack.push(m);
          } else if (state[m] === -1) {
            seen[m] = stamp;
            edge.push(m);
          }
        }
      }
      if (reached === inCount) {
        best = inCount;
        bestCells = inList.slice();
        return;
      }
      if (inCount + 1 >= best) return;
      // Not one piece yet: one of the cubes touching the first piece must be kept.
      options = edge;
    }

    // Try each option in turn. Once an option has been fully explored, it is
    // ruled out for the options after it, so no sculpture is looked at twice.
    let tried = 0;
    for (const c of options) {
      keep(c);
      search();
      unkeep(c);
      state[c] = 0;
      tried++;
      if (stopped) break;
    }
    for (let i = 0; i < tried; i++) state[options[i] as number] = -1;
  };

  search();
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
