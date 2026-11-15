// Umbra rules. Pure functions, used by both the page and the server.
//
// Coordinates: x and y run along the floor, z is up. Each cell is one cube.
// The "front" shadow falls on the wall at y = 0 and is seen as (x, z).
// The "side" shadow falls on the wall at x = 0 and is seen as (y, z).

export type Puzzle = {
  size: number;
  /** front[z][x] is true where the front shadow must be dark. */
  front: boolean[][];
  /** side[z][y] is true where the side shadow must be dark. */
  side: boolean[][];
};

/** One flag per cell; true means the cube is still there. */
export type Sculpture = boolean[];

export function cellIndex(size: number, x: number, y: number, z: number): number {
  return x + y * size + z * size * size;
}

/** Rows are written top row first, '#' for dark, anything else for light. */
export function parseShadow(rows: string[]): boolean[][] {
  const size = rows.length;
  const out: boolean[][] = [];
  for (let z = 0; z < size; z++) {
    const row = rows[size - 1 - z] ?? '';
    const cells: boolean[] = [];
    for (let i = 0; i < size; i++) cells.push(row[i] === '#');
    out.push(cells);
  }
  return out;
}

/** The starting block: every cube that both shadows allow. */
export function fullBlock(p: Puzzle): Sculpture {
  const s: Sculpture = new Array<boolean>(p.size ** 3).fill(false);
  for (let z = 0; z < p.size; z++)
    for (let y = 0; y < p.size; y++)
      for (let x = 0; x < p.size; x++)
        if (p.front[z]?.[x] && p.side[z]?.[y]) s[cellIndex(p.size, x, y, z)] = true;
  return s;
}

export function countCubes(s: Sculpture): number {
  let n = 0;
  for (const c of s) if (c) n++;
  return n;
}

/** The shadows the sculpture really casts, in the same layout as the puzzle. */
export function castShadows(size: number, s: Sculpture): { front: boolean[][]; side: boolean[][] } {
  const front: boolean[][] = [];
  const side: boolean[][] = [];
  for (let z = 0; z < size; z++) {
    front.push(new Array<boolean>(size).fill(false));
    side.push(new Array<boolean>(size).fill(false));
  }
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        if (s[cellIndex(size, x, y, z)]) {
          (front[z] as boolean[])[x] = true;
          (side[z] as boolean[])[y] = true;
        }
  return { front, side };
}

/** True when both real shadows match the puzzle exactly. */
export function shadowsWhole(p: Puzzle, s: Sculpture): boolean {
  const cast = castShadows(p.size, s);
  for (let z = 0; z < p.size; z++)
    for (let i = 0; i < p.size; i++) {
      if (!!cast.front[z]?.[i] !== !!p.front[z]?.[i]) return false;
      if (!!cast.side[z]?.[i] !== !!p.side[z]?.[i]) return false;
    }
  return true;
}

/** True when all cubes touch face to face in one group that reaches the floor. */
export function isOnePiece(size: number, s: Sculpture): boolean {
  const total = countCubes(s);
  if (total === 0) return false;
  const seen = new Array<boolean>(s.length).fill(false);
  const stack: number[] = [];
  for (let y = 0; y < size && stack.length === 0; y++)
    for (let x = 0; x < size; x++) {
      const i = cellIndex(size, x, y, 0);
      if (s[i]) {
        stack.push(i);
        seen[i] = true;
        break;
      }
    }
  let reached = 0;
  while (stack.length > 0) {
    const i = stack.pop() as number;
    reached++;
    const x = i % size;
    const y = Math.floor(i / size) % size;
    const z = Math.floor(i / (size * size));
    const next: [number, number, number][] = [
      [x + 1, y, z],
      [x - 1, y, z],
      [x, y + 1, z],
      [x, y - 1, z],
      [x, y, z + 1],
      [x, y, z - 1],
    ];
    for (const [nx, ny, nz] of next) {
      if (nx < 0 || ny < 0 || nz < 0 || nx >= size || ny >= size || nz >= size) continue;
      const j = cellIndex(size, nx, ny, nz);
      if (s[j] && !seen[j]) {
        seen[j] = true;
        stack.push(j);
      }
    }
  }
  return reached === total;
}

/** Groups of cubes that touch face to face. */
export function groups(size: number, s: Sculpture): number[][] {
  const seen = new Array<boolean>(s.length).fill(false);
  const out: number[][] = [];
  for (let start = 0; start < s.length; start++) {
    if (!s[start] || seen[start]) continue;
    const group: number[] = [];
    const stack = [start];
    seen[start] = true;
    while (stack.length > 0) {
      const i = stack.pop() as number;
      group.push(i);
      const x = i % size;
      const y = Math.floor(i / size) % size;
      const z = Math.floor(i / (size * size));
      const next: [number, number, number][] = [
        [x + 1, y, z],
        [x - 1, y, z],
        [x, y + 1, z],
        [x, y - 1, z],
        [x, y, z + 1],
        [x, y, z - 1],
      ];
      for (const [nx, ny, nz] of next) {
        if (nx < 0 || ny < 0 || nz < 0 || nx >= size || ny >= size || nz >= size) continue;
        const j = cellIndex(size, nx, ny, nz);
        if (s[j] && !seen[j]) {
          seen[j] = true;
          stack.push(j);
        }
      }
    }
    out.push(group);
  }
  return out;
}

/** The cubes that would come loose if this cube were chipped: everything outside the biggest group. */
export function looseAfterRemove(size: number, s: Sculpture, index: number): number[] {
  const after = s.slice();
  after[index] = false;
  const all = groups(size, after).sort((a, b) => b.length - a.length);
  return all.slice(1).flat();
}

/** True when at least one cube can still be chipped. */
export function anyRemovable(p: Puzzle, s: Sculpture): boolean {
  for (let i = 0; i < s.length; i++) if (s[i] && checkRemove(p, s, i) === 'ok') return true;
  return false;
}

export type RemoveCheck = 'ok' | 'empty' | 'breaks-shadow' | 'falls-apart';

/** What would happen if the cube at this cell were chipped off. */
export function checkRemove(p: Puzzle, s: Sculpture, index: number): RemoveCheck {
  if (!s[index]) return 'empty';
  const after = s.slice();
  after[index] = false;
  if (!shadowsWhole(p, after)) return 'breaks-shadow';
  if (!isOnePiece(p.size, after)) return 'falls-apart';
  return 'ok';
}

/** Hand-made 4x4x4 puzzle used for the carving test: an arch and a T. */
export const TEST_PUZZLE: Puzzle = {
  size: 4,
  front: parseShadow(['####', '#..#', '#..#', '#..#']),
  side: parseShadow(['####', '.##.', '.##.', '.##.']),
};

/** Hand-made 5x5x5 puzzle, the biggest size we plan: a lantern and a fir tree. */
export const TEST_PUZZLE_5: Puzzle = {
  size: 5,
  front: parseShadow(['.###.', '#####', '##.##', '#####', '#...#']),
  side: parseShadow(['..#..', '.###.', '#####', '.###.', '#####']),
};
