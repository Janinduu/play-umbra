import { requestExpandedMode } from '@devvit/web/client';
import type { TodayResponse } from '../shared/api';
import { dateLabel, puzzleForDay, shadowNames } from '../shared/daily';
import type { Medal } from '../shared/result';
import { pageDay } from './day';

// The small card in the feed. It only reacts to taps; all dragging lives in the game.

const day = pageDay();
const { puzzle } = puzzleForDay(day);
const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

/** Paint one shadow as dark squares on a small piece of wall. Row 0 of a shadow is the floor. */
function paintWall(wall: HTMLElement, shadow: boolean[][]): void {
  const size = shadow.length;
  wall.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
  wall.style.gridTemplateRows = `repeat(${size}, 1fr)`;
  for (let z = size - 1; z >= 0; z--)
    for (let i = 0; i < size; i++) {
      const cell = document.createElement('i');
      if (shadow[z]?.[i]) cell.className = 'dark';
      wall.appendChild(cell);
    }
}

paintWall(byId('wall-front'), puzzle.front);
paintWall(byId('wall-side'), puzzle.side);
byId('day').textContent = 'Daily puzzle #' + (day + 1) + ' · ' + dateLabel(day);
byId('shadows').textContent = shadowNames(day);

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
