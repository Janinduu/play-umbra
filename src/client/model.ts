// A small flat model of a puzzle: the block in its corner, both shadows on the
// walls. Drawn with plain shapes by our own code. Used on the feed card and on
// the "make a puzzle" screen.
//
// Same room as the game: the block stands one block-width from each wall, so the
// shadows are never hidden behind it. Seen from the same side as the game starts.

import { cellIndex, type Puzzle, type Sculpture } from '../shared/puzzle';

const SVG = 'http://www.w3.org/2000/svg';
const ACROSS = Math.cos(Math.PI / 6);

const COLORS = {
  floor: '#a9825c',
  wallLeft: '#e3d6bd',
  wallRight: '#cfc2a8',
  shade: '#444b63',
  /** Where the block stands, the floor is a little darker. */
  foot: 'rgba(93, 70, 48, 0.45)',
  top: '#f6efe0',
  right: '#d9ccb4',
  left: '#bfb198',
  edge: 'rgba(96, 78, 58, 0.6)',
};

type Point = [number, number, number];

/** Where a point of the room lands on the flat picture. x and y run along the floor, z is up. */
function flat(p: Point): string {
  const x = (p[0] - p[1]) * ACROSS;
  const y = (p[0] + p[1]) * 0.5 - p[2];
  return x.toFixed(3) + ',' + y.toFixed(3);
}

function shape(parent: Element, fill: string, points: Point[], edge?: string): void {
  const el = document.createElementNS(SVG, 'polygon');
  el.setAttribute('points', points.map(flat).join(' '));
  el.setAttribute('fill', fill);
  el.setAttribute('stroke-linejoin', 'round');
  if (edge) {
    el.setAttribute('stroke', edge);
    el.setAttribute('stroke-width', edge === COLORS.edge ? '0.035' : '0.03');
  }
  parent.appendChild(el);
}

/** Draw the room, the two shadows the puzzle asks for, and the cubes of a sculpture. */
export function drawRoom(room: SVGSVGElement, puzzle: Puzzle, sculpture: Sculpture): void {
  const size = puzzle.size;
  const gap = size;
  const span = size * 2 + 0.5;
  const wallHeight = size + 0.6;
  const pad = 0.15;
  room.replaceChildren();
  room.setAttribute(
    'viewBox',
    [-span * ACROSS - pad, -wallHeight - pad, span * ACROSS * 2 + pad * 2, wallHeight + span + pad * 2].join(' ')
  );

  shape(room, COLORS.floor, [
    [0, 0, 0],
    [span, 0, 0],
    [span, span, 0],
    [0, span, 0],
  ]);
  shape(room, COLORS.wallLeft, [
    [0, 0, 0],
    [0, span, 0],
    [0, span, wallHeight],
    [0, 0, wallHeight],
  ]);
  shape(room, COLORS.wallRight, [
    [0, 0, 0],
    [span, 0, 0],
    [span, 0, wallHeight],
    [0, 0, wallHeight],
  ]);
  // The outline of a shadow square has the square's own colour, so no hairlines show between squares.
  for (let z = 0; z < size; z++)
    for (let i = 0; i < size; i++) {
      const a = gap + i;
      if (puzzle.side[z]?.[i]) {
        shape(
          room,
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
      if (puzzle.front[z]?.[i]) {
        shape(
          room,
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
  shape(room, COLORS.foot, [
    [gap, gap, 0],
    [gap + size, gap, 0],
    [gap + size, gap + size, 0],
    [gap, gap + size, 0],
  ]);

  // The cubes, far ones first, so near ones cover them.
  const cells: { x: number; y: number; z: number }[] = [];
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) if (sculpture[cellIndex(size, x, y, z)]) cells.push({ x, y, z });
  cells.sort((a, b) => a.x + a.y + a.z - (b.x + b.y + b.z));
  for (const c of cells) {
    const x = gap + c.x;
    const y = gap + c.y;
    const z = c.z;
    shape(
      room,
      COLORS.left,
      [
        [x, y + 1, z],
        [x + 1, y + 1, z],
        [x + 1, y + 1, z + 1],
        [x, y + 1, z + 1],
      ],
      COLORS.edge
    );
    shape(
      room,
      COLORS.right,
      [
        [x + 1, y, z],
        [x + 1, y + 1, z],
        [x + 1, y + 1, z + 1],
        [x + 1, y, z + 1],
      ],
      COLORS.edge
    );
    shape(
      room,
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
