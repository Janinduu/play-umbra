import { requestExpandedMode } from '@devvit/web/client';
import type { TodayResponse } from '../shared/api';
import { dayNumberAt } from '../shared/daily';
import { fullBlock, type Sculpture } from '../shared/puzzle';
import type { Medal } from '../shared/result';
import { readPrefs } from '../shared/prefs';
import { nightRoom, nightWash, roomFor, wash } from '../shared/rooms';
import { pagePlay } from './day';
import { drawRoom } from './model';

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
drawRoom(room, puzzle, fullBlock(puzzle), look, 0, night);

// ----- The button and the line under it -----

const startButton = byId('start-button') as HTMLButtonElement;
startButton.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

const TROPHY: Record<Medal, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', none: '' };

/** Ask the server how this player and everyone else is doing, and say it in one line. */
async function loadStatus(): Promise<void> {
  try {
    const reply = await fetch('/api/today?day=' + (play.day ?? -1));
    const data = (await reply.json()) as TodayResponse;
    const status = byId('status');
    if (data.result) {
      // Already finished: the model shows the player's own sculpture.
      const mine: Sculpture = new Array<boolean>(size ** 3).fill(false);
      for (const c of data.result.kept) mine[c] = true;
      drawRoom(room, puzzle, mine, look, 0, night);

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
// A post from an earlier day says so, until we know more from the server.
if (play.day !== null && play.day < dayNumberAt(Date.now())) {
  byId('status').textContent = 'From an earlier day. You can still play it.';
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
