// Keeps a player's unfinished sculpture on the phone, so they find it again
// after switching apps or after the page had to start again. Used by the game
// and by the feed card, so both always agree.
//
// It is stored in the phone's own small store under 'umbra-progress' (no names,
// only cell numbers). The phone wipes it with every new version of the game, and
// the game itself forgets work that was not touched for three days.

import type { Puzzle } from '../shared/puzzle';
import { puzzleMark, readProgress, replay, withProgress } from '../shared/progress';

const STORE = 'umbra-progress';

/** The cells this player had chipped on this puzzle, oldest first. Only steps the rules allow. */
export function loadProgress(puzzle: Puzzle): number[] {
  try {
    const book = readProgress(window.localStorage.getItem(STORE), Date.now());
    const mine = book[puzzleMark(puzzle)];
    return mine ? replay(puzzle, mine.removed).history : [];
  } catch {
    // No storage on this phone: the player simply starts with the whole block.
    return [];
  }
}

/** Remember the cells chipped so far. An empty list forgets this puzzle. */
export function saveProgress(puzzle: Puzzle, removed: number[]): void {
  try {
    const now = Date.now();
    const book = withProgress(readProgress(window.localStorage.getItem(STORE), now), puzzleMark(puzzle), removed, now);
    window.localStorage.setItem(STORE, JSON.stringify(book));
  } catch {
    // No storage, or it is full: playing goes on, only the safety net is missing.
  }
}
