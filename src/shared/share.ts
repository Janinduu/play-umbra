// The words of a shared result. The game writes them; the player never types anything.

import type { Medal } from './result';

const HEAD: Record<Medal, string> = {
  gold: 'Gold',
  silver: 'Silver',
  bronze: 'Bronze',
  none: 'Done',
};

/**
 * One line, like "**Gold** · 13 cubes (goal 13) · 4-day streak".
 * It says how the player did and nothing about how: no picture of the
 * sculpture, so it cannot spoil the puzzle for anyone reading the comments.
 */
export function shareText(
  r: { cubes: number; goal: number; medal: Medal; beatGoal: boolean },
  streak: number
): string {
  const parts = ['**' + (r.beatGoal ? 'A new Perfect cut!' : HEAD[r.medal]) + '**', r.cubes + ' cubes (goal ' + r.goal + ')'];
  if (streak >= 2) parts.push(streak + '-day streak');
  return parts.join(' · ');
}

/** The pinned comment that shared results are placed under, so they do not fill the top of the comments. */
export const RESULTS_COMMENT = '**Results.** Results shared from inside the game appear below.';
