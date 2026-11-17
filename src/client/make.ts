// "Make your own": the player paints two shadows on two small walls. The page
// checks the drawing as they go and shows the block it would make. "Post my
// puzzle" sends the squares to the server, which checks everything again and
// makes the post. The player never types anything.

import { navigateTo } from '@devvit/web/client';
import type { MakeResponse } from '../shared/api';
import { DRAFT_SIZES, PROBLEM_TEXT, checkDraft, draftPuzzle, type Draft } from '../shared/custom';
import { fullBlock } from '../shared/puzzle';
import { ask } from './ask';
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

  let size = 4;
  /** dark[wall][z][i]: z counts up from the floor, i counts away from the corner. */
  let dark: Record<Wall, boolean[][]> = { side: [], front: [] };
  let busy = false;

  function blank(): boolean[][] {
    return Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  }

  /** The drawing in the form the server wants: rows of '#' and '.', top row first. */
  function draft(): Draft {
    const rows = (wall: boolean[][]): string[] =>
      Array.from({ length: size }, (_, r) =>
        (wall[size - 1 - r] ?? []).map((on) => (on ? '#' : '.')).join('')
      );
    return { size, front: rows(dark.front), side: rows(dark.side) };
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

  function refresh(): void {
    for (const wall of ['side', 'front'] as Wall[])
      for (const cell of Array.from(grids[wall].children) as HTMLElement[]) {
        const on = !!dark[wall][Number(cell.dataset.z)]?.[Number(cell.dataset.i)];
        cell.classList.toggle('dark', on);
      }
    for (const b of Array.from(sizeRow.children) as HTMLElement[]) {
      b.classList.toggle('chosen', b.dataset.size === String(size));
    }
    const d = draft();
    const puzzle = draftPuzzle(d);
    drawRoom(room, puzzle, fullBlock(puzzle));
    const check = checkDraft(d, LIVE_ROUNDS);
    postButton.disabled = busy || !check.ok;
    status.classList.toggle('good', check.ok);
    status.textContent = check.ok
      ? 'Ready: a block of ' + check.start + ' cubes. Goal: ' + check.goal + ' or fewer.'
      : PROBLEM_TEXT[check.reason];
  }

  function reset(newSize: number): void {
    size = newSize;
    dark = { side: blank(), front: blank() };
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
      const row = dark[wall][Number(cell.dataset.z)];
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

  for (const s of DRAFT_SIZES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'quiet';
    b.dataset.size = String(s);
    b.textContent = s + ' × ' + s;
    b.addEventListener('click', () => reset(s));
    sizeRow.appendChild(b);
  }
  byId('maker-clear').addEventListener('click', () => reset(size));

  openButton.addEventListener('click', () => {
    screen.hidden = false;
    if (dark.side.length === 0) reset(size);
  });
  byId('maker-close').addEventListener('click', () => {
    screen.hidden = true;
  });

  postButton.addEventListener('click', () => {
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
        status.textContent = data.message || 'The puzzle could not be posted. Try again.';
      } catch {
        status.classList.remove('good');
        status.textContent = 'No connection. Your drawing is safe here. Try again.';
      } finally {
        busy = false;
        postButton.textContent = 'Post my puzzle';
        postButton.disabled = false;
      }
    })();
  });
}
