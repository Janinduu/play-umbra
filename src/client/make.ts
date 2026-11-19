// "Make your own": the player paints two shadows on two small walls. The page
// checks the drawing as they go and shows the block it would make. "Post my
// puzzle" sends the squares to the server, which checks everything again and
// makes the post. The player never types anything.

import { navigateTo } from '@devvit/web/client';
import type { MakeResponse } from '../shared/api';
import { DRAFT_SIZES, PROBLEM_TEXT, checkDraft, draftPuzzle, type Draft } from '../shared/custom';
import { fullBlock } from '../shared/puzzle';
import { ask } from './ask';
import { STUDIO, nightRoom } from '../shared/rooms';
import { drawRoom } from './model';

/** How hard the quick carver tries while the player is still drawing. The server tries harder. */
const LIVE_ROUNDS = 1500;

const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

export function setUpMaker(openButton: HTMLButtonElement): void {
  const screen = byId('maker');
  const room = document.getElementById('maker-room') as unknown as SVGSVGElement;
  const status = byId('maker-status');
  const postButton = byId('maker-post') as HTMLButtonElement;
  const sizeRow = byId('maker-sizes');
  // The left wall carries the "side" shadow, the right wall the "front" one, as in the game.
  const grids = { side: byId('grid-side'), front: byId('grid-front') };
  type Wall = keyof typeof grids;
  /** dark[wall][z][i]: z counts up from the floor, i counts away from the corner. */
  type Drawing = Record<Wall, boolean[][]>;

  let size = 4;
  /** One drawing per size, so switching size and back loses nothing. Only Clear wipes one. */
  const drawings = new Map<number, Drawing>();
  let busy = false;
  let ready = false;
  /** How far the model is turned, in radians. */
  let turn = 0;
  /** The line shown last, so the box only shakes when the problem changes. */
  let lastLine = '';

  function blank(): Drawing {
    const wall = (): boolean[][] =>
      Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    return { side: wall(), front: wall() };
  }

  function drawing(): Drawing {
    let d = drawings.get(size);
    if (!d) {
      d = blank();
      drawings.set(size, d);
    }
    return d;
  }

  /** The drawing in the form the server wants: rows of '#' and '.', top row first. */
  function draft(): Draft {
    const rows = (wall: boolean[][]): string[] =>
      Array.from({ length: size }, (_, r) =>
        (wall[size - 1 - r] ?? []).map((on) => (on ? '#' : '.')).join('')
      );
    const d = drawing();
    return { size, front: rows(d.front), side: rows(d.side) };
  }

  function buildGrids(): void {
    for (const wall of ['side', 'front'] as Wall[]) {
      const grid = grids[wall];
      grid.replaceChildren();
      grid.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
      for (let row = 0; row < size; row++)
        for (let col = 0; col < size; col++) {
          const cell = document.createElement('i');
          cell.dataset.z = String(size - 1 - row);
          // On the left wall, squares count away from the corner, which is to the left.
          cell.dataset.i = String(wall === 'side' ? size - 1 - col : col);
          grid.appendChild(cell);
        }
    }
  }

  function drawModel(): void {
    const puzzle = draftPuzzle(draft());
    // The studio, by day or by night, as the page is right now.
    const night = document.documentElement.dataset.gallery === 'night';
    drawRoom(room, puzzle, fullBlock(puzzle), night ? nightRoom(STUDIO) : STUDIO, turn, night);
  }

  /** Make the box jump and shake once, so the eye goes to it. */
  function shake(): void {
    status.classList.remove('shake');
    // Reading the width makes the browser start the movement again from the top.
    void status.offsetWidth;
    status.classList.add('shake');
  }

  function refresh(): void {
    const d = drawing();
    for (const wall of ['side', 'front'] as Wall[])
      for (const cell of Array.from(grids[wall].children) as HTMLElement[]) {
        const on = !!d[wall][Number(cell.dataset.z)]?.[Number(cell.dataset.i)];
        cell.classList.toggle('dark', on);
      }
    for (const b of Array.from(sizeRow.children) as HTMLElement[]) {
      b.classList.toggle('chosen', b.dataset.size === String(size));
    }
    drawModel();
    const check = checkDraft(draft(), LIVE_ROUNDS);
    ready = check.ok;
    postButton.classList.toggle('off', !ready);
    // An empty drawing is not a mistake yet: it gets a plain hint, no warning colours.
    const hint = !check.ok && check.reason === 'empty';
    status.classList.toggle('good', check.ok);
    status.classList.toggle('bad', !check.ok && !hint);
    const line = check.ok
      ? 'Ready! ' + check.start + ' cubes · goal ' + check.goal
      : PROBLEM_TEXT[check.reason];
    status.textContent = line;
    if (!check.ok && !hint && line !== lastLine) shake();
    lastLine = line;
  }

  function choose(newSize: number): void {
    size = newSize;
    buildGrids();
    refresh();
  }

  // Painting: the first square touched decides whether this stroke paints or wipes.
  for (const wall of ['side', 'front'] as Wall[]) {
    const grid = grids[wall];
    let painting: boolean | null = null;
    const paintAt = (x: number, y: number): void => {
      const cell = document.elementFromPoint(x, y);
      if (!(cell instanceof HTMLElement) || cell.parentElement !== grid) return;
      const row = drawing()[wall][Number(cell.dataset.z)];
      const i = Number(cell.dataset.i);
      if (!row || row[i] === undefined) return;
      if (painting === null) painting = !row[i];
      if (row[i] === painting) return;
      row[i] = painting;
      refresh();
    };
    grid.addEventListener('pointerdown', (e) => {
      painting = null;
      paintAt(e.clientX, e.clientY);
      // If the first touch missed every square, the stroke still starts as "paint".
      if (painting === null) painting = true;
    });
    grid.addEventListener('pointermove', (e) => {
      if (painting === null || e.buttons === 0) return;
      paintAt(e.clientX, e.clientY);
    });
    const stop = (): void => {
      painting = null;
    };
    grid.addEventListener('pointerup', stop);
    grid.addEventListener('pointercancel', stop);
    grid.addEventListener('pointerleave', stop);
  }

  // Turning the model: drag sideways on it, as in the game.
  let turnFrom: number | null = null;
  room.addEventListener('pointerdown', (e) => {
    turnFrom = e.clientX;
  });
  room.addEventListener('pointermove', (e) => {
    if (turnFrom === null || e.buttons === 0) return;
    turn -= (e.clientX - turnFrom) * 0.012;
    turnFrom = e.clientX;
    drawModel();
  });
  const stopTurn = (): void => {
    turnFrom = null;
  };
  room.addEventListener('pointerup', stopTurn);
  room.addEventListener('pointercancel', stopTurn);
  room.addEventListener('pointerleave', stopTurn);

  for (const s of DRAFT_SIZES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'quiet';
    b.dataset.size = String(s);
    b.textContent = s + ' × ' + s;
    b.addEventListener('click', () => choose(s));
    sizeRow.appendChild(b);
  }
  // Clear wipes only the size on screen. The other sizes keep their drawings.
  byId('maker-clear').addEventListener('click', () => {
    drawings.set(size, blank());
    refresh();
  });

  openButton.addEventListener('click', () => {
    screen.hidden = false;
    choose(size);
  });
  byId('maker-close').addEventListener('click', () => {
    screen.hidden = true;
  });

  postButton.addEventListener('click', () => {
    if (busy) return;
    if (!ready) {
      // Not ready: point at what is wrong instead of doing nothing.
      status.classList.add('bad');
      shake();
      return;
    }
    void (async () => {
      busy = true;
      postButton.disabled = true;
      postButton.textContent = 'Posting…';
      try {
        const data = await ask<MakeResponse>('/api/make', draft(), 20_000);
        if (data.ok) {
          status.textContent = 'Posted! Opening your puzzle…';
          navigateTo(data.url);
          return;
        }
        status.classList.remove('good');
        status.classList.add('bad');
        status.textContent = data.message || 'The puzzle could not be posted. Try again.';
        shake();
      } catch {
        status.classList.remove('good');
        status.classList.add('bad');
        status.textContent = 'Lost the signal. Your drawing is safe here. Try again.';
        shake();
      } finally {
        busy = false;
        postButton.textContent = 'Post my puzzle';
        postButton.disabled = false;
      }
    })();
  });
}
