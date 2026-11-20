// A small flat model of a puzzle: the block in its corner, both shadows on the
// walls. Drawn with plain shapes by our own code. Used on the "make a puzzle"
// screen. (The feed card has its own picture: see splash.ts.)
//
// Same room as the game: the block stands one block-width from each wall, so the
// shadows are never hidden behind it. Seen from the same side as the game starts.

import { cellIndex, type Puzzle, type Sculpture } from '../shared/puzzle';
import { FLOOR, NIGHT_FLOOR, type Room } from '../shared/rooms';

const SVG = 'http://www.w3.org/2000/svg';
const ACROSS = Math.cos(Math.PI / 6);

/** The colours of the model: the walls and shadows of the room it stands in, and plain white stone. */
const coloursOf = (room: Room, night: boolean) => ({
  floor: night ? NIGHT_FLOOR : FLOOR,
  wallLeft: room.wallLeft,
  wallRight: room.wallRight,
  shade: room.deep,
  /** Where the block stands, the floor is a little darker. */
  foot: night ? 'rgba(20, 14, 9, 0.3)' : 'rgba(60, 55, 48, 0.1)',
  top: '#ffffff',
  right: '#e9e4dc',
  left: '#d8d1c7',
  edge: 'rgba(124, 114, 102, 0.6)',
});

type Point = [number, number, number];

/**
 * Draw the room, the two shadows the puzzle asks for, and the cubes of a sculpture.
 * `look` is the room it stands in. `turn` spins the room around its middle, in radians;
 * 0 is the view the game starts with. `night` lays the night gallery's wooden floor.
 */
export function drawRoom(
  room: SVGSVGElement,
  puzzle: Puzzle,
  sculpture: Sculpture,
  look: Room,
  turn = 0,
  night = false
): void {
  const COLORS = coloursOf(look, night);
  const size = puzzle.size;
  const gap = size;
  const span = size * 2 + 0.5;
  const wallHeight = size + 0.6;
  const pad = 0.15;
  const mid = span / 2;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);

  /** Where a point of the room lands on the flat picture. x and y run along the floor, z is up. */
  const flat = (p: Point): string => {
    const dx = p[0] - mid;
    const dy = p[1] - mid;
    const x = dx * cos - dy * sin;
    const y = dx * sin + dy * cos;
    return ((x - y) * ACROSS).toFixed(3) + ',' + ((x + y) * 0.5 - p[2]).toFixed(3);
  };
  const shape = (fill: string, points: Point[], edge?: string): void => {
    const el = document.createElementNS(SVG, 'polygon');
    el.setAttribute('points', points.map(flat).join(' '));
    el.setAttribute('fill', fill);
    el.setAttribute('stroke-linejoin', 'round');
    if (edge) {
      el.setAttribute('stroke', edge);
      el.setAttribute('stroke-width', edge === COLORS.edge ? '0.035' : '0.03');
    }
    room.appendChild(el);
  };

  // Which way the viewer looks from, along the floor. It decides which walls and
  // which sides of the cubes can be seen.
  const fromX = cos + sin;
  const fromY = cos - sin;

  room.replaceChildren();
  // The same frame for every turn, so the room does not jump while it spins.
  room.setAttribute(
    'viewBox',
    [-span * ACROSS - pad, -mid - wallHeight - pad, span * ACROSS * 2 + pad * 2, span + wallHeight + pad * 2].join(' ')
  );

  shape(COLORS.floor, [
    [0, 0, 0],
    [span, 0, 0],
    [span, span, 0],
    [0, span, 0],
  ]);
  // A wall is only drawn while we look at its front. Seen from behind it is left
  // out, as in the game, so it never hides the block.
  const leftWall = fromX > 0.02;
  const rightWall = fromY > 0.02;
  if (leftWall) {
    shape(COLORS.wallLeft, [
      [0, 0, 0],
      [0, span, 0],
      [0, span, wallHeight],
      [0, 0, wallHeight],
    ]);
  }
  if (rightWall) {
    shape(COLORS.wallRight, [
      [0, 0, 0],
      [span, 0, 0],
      [span, 0, wallHeight],
      [0, 0, wallHeight],
    ]);
  }
  // The outline of a shadow square has the square's own colour, so no hairlines show between squares.
  for (let z = 0; z < size; z++)
    for (let i = 0; i < size; i++) {
      const a = gap + i;
      if (leftWall && puzzle.side[z]?.[i]) {
        shape(
          COLORS.shade,
          [
            [0, a, z],
            [0, a + 1, z],
            [0, a + 1, z + 1],
            [0, a, z + 1],
          ],
          COLORS.shade
        );
      }
      if (rightWall && puzzle.front[z]?.[i]) {
        shape(
          COLORS.shade,
          [
            [a, 0, z],
            [a + 1, 0, z],
            [a + 1, 0, z + 1],
            [a, 0, z + 1],
          ],
          COLORS.shade
        );
      }
    }
  shape(COLORS.foot, [
    [gap, gap, 0],
    [gap + size, gap, 0],
    [gap + size, gap + size, 0],
    [gap, gap + size, 0],
  ]);

  // The cubes, far ones first, so near ones cover them.
  const cells: { x: number; y: number; z: number; near: number }[] = [];
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        if (sculpture[cellIndex(size, x, y, z)]) cells.push({ x, y, z, near: x * fromX + y * fromY + z });
  cells.sort((a, b) => a.near - b.near);
  for (const c of cells) {
    const x = gap + c.x;
    const y = gap + c.y;
    const z = c.z;
    // Of each pair of opposite sides, only the one turned toward the viewer is drawn.
    const sideY = fromY > 0 ? y + 1 : y;
    shape(
      COLORS.left,
      [
        [x, sideY, z],
        [x + 1, sideY, z],
        [x + 1, sideY, z + 1],
        [x, sideY, z + 1],
      ],
      COLORS.edge
    );
    const sideX = fromX > 0 ? x + 1 : x;
    shape(
      COLORS.right,
      [
        [sideX, y, z],
        [sideX, y + 1, z],
        [sideX, y + 1, z + 1],
        [sideX, y, z + 1],
      ],
      COLORS.edge
    );
    shape(
      COLORS.top,
      [
        [x, y, z + 1],
        [x + 1, y, z + 1],
        [x + 1, y + 1, z + 1],
        [x, y + 1, z + 1],
      ],
      COLORS.edge
    );
  }
}
