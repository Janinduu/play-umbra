// Writes what a phone would remember of an unfinished sculpture, so a preview page can open
// on a carved block instead of a whole one. Used to judge looks on a real sculpture.
//
//   node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./tools/resolve-ts.mjs \
//     tools/preview/stage-carved.ts <day> <cubes left, or 0 for the best sculpture> <clock of the preview page>
//
// It prints the text to put under 'umbra-progress' in the page's store. Every step is one the
// game's own rules allow, ending at (or on the way to) the day's best sculpture.

import { puzzleForDay } from '../../src/shared/daily.ts';
import { puzzleMark, withProgress } from '../../src/shared/progress.ts';
import { checkRemove, countCubes, fullBlock } from '../../src/shared/puzzle.ts';
import { ANSWERS } from '../../src/server/answers.ts';

const day = Number(process.argv[2] ?? 6);
const stopAt = Number(process.argv[3] ?? 0);
const now = Number(process.argv[4] ?? Date.now());
const { puzzle } = puzzleForDay(day);
const keep = new Set(ANSWERS[day]);
const block = fullBlock(puzzle);
const removed: number[] = [];
for (;;) {
  if (stopAt > 0 && countCubes(block) <= stopAt) break;
  const next = block.findIndex((on, i) => on && !keep.has(i) && checkRemove(puzzle, block, i) === 'ok');
  if (next < 0) break;
  block[next] = false;
  removed.push(next);
}
console.error('day ' + day + ': ' + countCubes(block) + ' cubes left of ' + block.length + ', best is ' + keep.size);
console.log(JSON.stringify(withProgress({}, puzzleMark(puzzle), removed, now)));
