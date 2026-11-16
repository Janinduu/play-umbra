import { requestExpandedMode } from '@devvit/web/client';
import type { TodayResponse } from '../shared/api';
import { dateLabel, puzzleForDay, shadowNames } from '../shared/daily';
import { cellIndex, checkRemove, fullBlock, type Sculpture } from '../shared/puzzle';
import type { Medal } from '../shared/result';
import { pageDay } from './day';

// The small card in the feed. It only reacts to taps; all dragging lives in the game.
// It shows today's puzzle as a small model, drawn with flat shapes by our own code:
// the block in its corner, both shadows on the walls, and a few cubes being chipped.

const day = pageDay();
const { puzzle } = puzzleForDay(day);
const size = puzzle.size;
const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

byId('day').textContent = 'Daily puzzle #' + (day + 1) + ' · ' + dateLabel(day);
byId('shadows').textContent = shadowNames(day);

// ----- The model -----
// Same room as the game: the block stands one block-width from each wall, so the
// shadows are never hidden behind it. Seen from the same side as the game starts.

const SVG = 'http://www.w3.org/2000/svg';
const room = document.getElementById('room') as unknown as SVGSVGElement;
const gap = size;
const span = size * 2 + 0.5;
const wallHeight = size + 0.6;
const ACROSS = Math.cos(Math.PI / 6);

type Point = [number, number, number];

/** Where a point of the room lands on the flat picture. x and y run along the floor, z is up. */
function flat(p: Point): string {
  const x = (p[0] - p[1]) * ACROSS;
  const y = (p[0] + p[1]) * 0.5 - p[2];
  return x.toFixed(3) + ',' + y.toFixed(3);
}

function shape(parent: Element, kind: string, points: Point[]): void {
  const el = document.createElementNS(SVG, 'polygon');
  el.setAttribute('class', kind);
  el.setAttribute('points', points.map(flat).join(' '));
  parent.appendChild(el);
}

const pad = 0.15;
room.setAttribute(
  'viewBox',
  [-span * ACROSS - pad, -wallHeight - pad, span * ACROSS * 2 + pad * 2, wallHeight + span + pad * 2].join(' ')
);

shape(room, 'floor', [
  [0, 0, 0],
  [span, 0, 0],
  [span, span, 0],
  [0, span, 0],
]);
shape(room, 'wall-left', [
  [0, 0, 0],
  [0, span, 0],
  [0, span, wallHeight],
  [0, 0, wallHeight],
]);
shape(room, 'wall-right', [
  [0, 0, 0],
  [span, 0, 0],
  [span, 0, wallHeight],
  [0, 0, wallHeight],
]);
for (let z = 0; z < size; z++)
  for (let i = 0; i < size; i++) {
    const a = gap + i;
    if (puzzle.side[z]?.[i]) {
      shape(room, 'shade', [
        [0, a, z],
        [0, a + 1, z],
        [0, a + 1, z + 1],
        [0, a, z + 1],
      ]);
    }
    if (puzzle.front[z]?.[i]) {
      shape(room, 'shade', [
        [a, 0, z],
        [a + 1, 0, z],
        [a + 1, 0, z + 1],
        [a, 0, z + 1],
      ]);
    }
  }
shape(room, 'foot', [
  [gap, gap, 0],
  [gap + size, gap, 0],
  [gap + size, gap + size, 0],
  [gap, gap + size, 0],
]);

const block = document.createElementNS(SVG, 'g');
room.appendChild(block);
/** cell index -> its drawn cube, so a cube can be chipped in the little show. */
const drawn = new Map<number, SVGGElement>();

/** Draw the cubes of a sculpture, far ones first, so near ones cover them. */
function drawBlock(s: Sculpture): void {
  block.replaceChildren();
  drawn.clear();
  const cells: { i: number; x: number; y: number; z: number }[] = [];
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = cellIndex(size, x, y, z);
        if (s[i]) cells.push({ i, x, y, z });
      }
  cells.sort((a, b) => a.x + a.y + a.z - (b.x + b.y + b.z));
  for (const c of cells) {
    const x = gap + c.x;
    const y = gap + c.y;
    const z = c.z;
    const cube = document.createElementNS(SVG, 'g');
    cube.setAttribute('class', 'cube');
    shape(cube, 'left', [
      [x, y + 1, z],
      [x + 1, y + 1, z],
      [x + 1, y + 1, z + 1],
      [x, y + 1, z + 1],
    ]);
    shape(cube, 'right', [
      [x + 1, y, z],
      [x + 1, y + 1, z],
      [x + 1, y + 1, z + 1],
      [x + 1, y, z + 1],
    ]);
    shape(cube, 'top', [
      [x, y, z + 1],
      [x + 1, y, z + 1],
      [x + 1, y + 1, z + 1],
      [x, y + 1, z + 1],
    ]);
    block.appendChild(cube);
    drawn.set(c.i, cube);
  }
}

// ----- A little show: a few cubes are chipped, by the real rules, then the block is whole again -----

/** Cubes to chip in the show: each one allowed by the rules, and close to the viewer so it is seen. */
function showChips(): number[] {
  const s = fullBlock(puzzle);
  const out: number[] = [];
  // A fixed pattern per day, so the card looks the same for everyone.
  let seed = (day + 1) * 7919;
  const next = (): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const near = (i: number): number =>
    (i % size) + (Math.floor(i / size) % size) + Math.floor(i / (size * size));
  for (let n = 0; n < 5; n++) {
    const can: number[] = [];
    s.forEach((on, i) => {
      if (on && checkRemove(puzzle, s, i) === 'ok') can.push(i);
    });
    can.sort((a, b) => near(b) - near(a));
    const pick = can[Math.floor(next() * Math.min(3, can.length))];
    if (pick === undefined) break;
    s[pick] = false;
    out.push(pick);
  }
  return out;
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let showTimer = 0;

function runShow(): void {
  const chips = showChips();
  if (reduceMotion || chips.length === 0) return;
  let at = 0;
  const step = (): void => {
    if (at < chips.length) {
      drawn.get(chips[at] as number)?.classList.add('gone');
      at++;
      showTimer = window.setTimeout(step, at < chips.length ? 850 : 2200);
      return;
    }
    // Whole again, then start over.
    for (const cube of drawn.values()) cube.classList.remove('gone');
    at = 0;
    showTimer = window.setTimeout(step, 1800);
  };
  showTimer = window.setTimeout(step, 1400);
}

drawBlock(fullBlock(puzzle));
runShow();

// ----- The button and the line under it -----

const startButton = byId('start-button') as HTMLButtonElement;
startButton.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

const TROPHY: Record<Medal, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', none: '' };

/** Ask the server how this player and everyone else is doing, and say it in one line. */
async function loadStatus(): Promise<void> {
  try {
    const reply = await fetch('/api/today?day=' + day);
    const data = (await reply.json()) as TodayResponse;
    const status = byId('status');
    if (data.result) {
      // Already finished: the model shows the player's own sculpture, standing still.
      window.clearTimeout(showTimer);
      const mine: Sculpture = new Array<boolean>(size ** 3).fill(false);
      for (const c of data.result.kept) mine[c] = true;
      drawBlock(mine);

      startButton.textContent = 'See my result';
      const parts = [data.result.cubes + ' cubes'];
      const trophy = TROPHY[data.result.medal];
      if (trophy) parts.push(trophy);
      if (data.streak > 1) parts.push(data.streak + ' day streak');
      status.textContent = '';
      const strong = document.createElement('b');
      strong.textContent = 'Done: ';
      status.append(strong, parts.join(' · '));
    } else if (data.players === 1) {
      status.textContent = '1 player has finished. Can you match them?';
    } else if (data.players > 1) {
      status.textContent = data.players + ' players have finished. Your turn.';
    }
  } catch {
    // No connection: the card still works, it just keeps its first line.
  }
}
void loadStatus();

// While the player looks at this card, quietly fetch the game's files, so the
// game opens faster when they tap Play. If this fails, nothing is lost.
function warmUp(): void {
  for (const file of ['/game.html', '/game.js', '/game.css']) {
    fetch(file).catch(() => undefined);
  }
}
if (document.readyState === 'complete') warmUp();
else window.addEventListener('load', warmUp);
