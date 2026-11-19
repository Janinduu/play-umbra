import { requestExpandedMode } from '@devvit/web/client';
import type { TodayResponse } from '../shared/api';
import { dayNumberAt } from '../shared/daily';
import { countCubes, fullBlock, type Sculpture } from '../shared/puzzle';
import type { Medal } from '../shared/result';
import { readPrefs } from '../shared/prefs';
import { nightRoom, nightWash, roomFor, wash } from '../shared/rooms';
import { pagePlay } from './day';
import { drawRoom } from './model';
import { loadProgress } from './progress';

// The small card in the feed. It only reacts to taps; all dragging lives in the game.
// It shows the post's puzzle as a small model: the block in its corner and both
// shadows on the walls.
// This is a stand-in. The real design of this card belongs to step 6 (TASK.md 6.6b).

const play = pagePlay();
const { puzzle } = play;
const size = puzzle.size;
const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const room = document.getElementById('room') as unknown as SVGSVGElement;
// The card wears the colours of the puzzle's room: the weekday's own, or the studio.
// By night (the player's choice in the game's settings, or else a dark Reddit) it is the night gallery.
let chosen: string | undefined;
try {
  chosen = readPrefs(window.localStorage.getItem('umbra-prefs')).gallery;
} catch {
  // No storage: follow the phone.
}
const night = chosen === 'night' || (chosen !== 'day' && window.matchMedia('(prefers-color-scheme: dark)').matches);
const dayLook = roomFor(play.day);
const look = night ? nightRoom(dayLook) : dayLook;
document.documentElement.dataset.gallery = night ? 'night' : 'day';
const page = document.documentElement.style;
page.setProperty('--room', look.wallLeft);
page.setProperty('--room-2', look.wallRight);
page.setProperty('--room-deep', look.deep);
page.setProperty('--accent', look.accent);
page.setProperty('--tint', night ? nightWash(dayLook) : wash(dayLook));

if (play.custom) {
  byId('day').textContent = 'Player puzzle #' + play.custom.id;
  byId('shadows').textContent = 'by u/' + play.custom.by;
} else {
  byId('day').textContent = 'Daily puzzle #' + ((play.day ?? 0) + 1);
  // The title is "#2 · House & Tree": keep only the names for the line under the wordmark.
  byId('shadows').textContent = play.title.replace(/^#\d+ · /, '');
}

// ----- The button and the line under it -----

const startButton = byId('start-button') as HTMLButtonElement;
startButton.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

const TROPHY: Record<Medal, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', none: '' };
const status = byId('status');
/** The line the card starts with, before anything is known. */
const FIRST_LINE = status.textContent ?? '';
/** A post from an earlier day says so. */
const pastPuzzle = play.day !== null && play.day < dayNumberAt(Date.now());
/** What the server last said about this player and everyone else. Null until it has answered. */
let today: TodayResponse | null = null;

/**
 * Show what is true right now. In this order:
 * 1. finished: the player's own sculpture and "See my result";
 * 2. begun but not finished: the sculpture as they left it and "Continue";
 * 3. not begun: the whole block and "Play".
 */
function render(): void {
  if (today?.result) {
    const mine: Sculpture = new Array<boolean>(size ** 3).fill(false);
    for (const c of today.result.kept) mine[c] = true;
    drawRoom(room, puzzle, mine, look, 0, night);

    startButton.textContent = 'See my result';
    const parts = [today.result.cubes + ' cubes'];
    const trophy = TROPHY[today.result.medal];
    if (trophy) parts.push(trophy);
    if (today.streak > 1) parts.push(today.streak + ' day streak');
    status.textContent = '';
    const strong = document.createElement('b');
    strong.textContent = 'Done: ';
    status.append(strong, parts.join(' · '));
    return;
  }

  const block = fullBlock(puzzle);
  const chipped = loadProgress(puzzle);
  for (const c of chipped) block[c] = false;
  drawRoom(room, puzzle, block, look, 0, night);
  if (chipped.length > 0) {
    startButton.textContent = 'Continue';
    status.textContent = countCubes(block) + ' cubes left. Your sculpture is waiting.';
    return;
  }
  startButton.textContent = 'Play';
  if (today && today.players === 1) status.textContent = '1 player has finished. Can you match them?';
  else if (today && today.players > 1) status.textContent = today.players + ' players have finished. Your turn.';
  else if (pastPuzzle) status.textContent = 'From an earlier day. You can still play it.';
  else status.textContent = FIRST_LINE;
}

let lastAsked = 0;
/** Ask the server how this player and everyone else is doing. */
async function loadStatus(): Promise<void> {
  lastAsked = Date.now();
  try {
    const reply = await fetch('/api/today?day=' + (play.day ?? -1));
    today = (await reply.json()) as TodayResponse;
    render();
  } catch {
    // No connection: the card still works with what it knows.
  }
}
render();
void loadStatus();

// Coming back to the feed from the game: the card may be out of date (a sculpture
// begun, or finished). Show what the phone knows at once, and ask the server again.
function refresh(): void {
  render();
  if (Date.now() - lastAsked > 2500) void loadStatus();
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
window.addEventListener('focus', refresh);
window.addEventListener('pageshow', (e) => {
  if (e.persisted) refresh();
});

// While the player looks at this card, quietly fetch the game's files, so the
// game opens faster when they tap Play. If this fails, nothing is lost.
function warmUp(): void {
  for (const file of ['/game.html', '/game.js', '/game.css']) {
    fetch(file).catch(() => undefined);
  }
}
if (document.readyState === 'complete') warmUp();
else window.addEventListener('load', warmUp);
