// The quick carver: plays a puzzle many times in clever ways and keeps its best
// sculpture. Fast enough to run inside the game's server when a player makes
// their own puzzle. (The long, complete search stays in tools/solver.ts and
// only ever runs on our own computer.)

import type { Puzzle } from './puzzle';

export type Board = {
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

export function prepare(p: Puzzle): Board {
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
export function makeRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list: number[], random: () => number): void {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const t = list[i] as number;
    list[i] = list[j] as number;
    list[j] = t;
  }
}

export function carve(b: Board, random: () => number, rounds: number): { best: number; cells: number[] } {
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

/** The seed the carver starts from for a puzzle, so the same puzzle always gives the same answer. */
export function carveSeed(p: Puzzle, b: Board): number {
  return p.size * 7919 + b.cells.length;
}

/** A fast look for a good answer: the fewest cubes found, and one sculpture with that many. */
export function quickCarve(p: Puzzle, rounds: number): { best: number; cells: number[] } {
  const b = prepare(p);
  const found = carve(b, makeRandom(carveSeed(p, b)), rounds);
  return { best: found.best, cells: found.cells.slice().sort((x, y) => x - y) };
}
