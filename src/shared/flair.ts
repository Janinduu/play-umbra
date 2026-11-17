// The badge next to a player's name in the community: their streak and their best trophies.

export type TrophyCount = { gold: number; silver: number; bronze: number };

/** Reads the stored trophy counts. Anything missing or odd counts as zero. */
export function readTrophies(raw: Record<string, string | number> | null | undefined): TrophyCount {
  const whole = (v: unknown): number => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : 0;
  };
  return { gold: whole(raw?.gold), silver: whole(raw?.silver), bronze: whole(raw?.bronze) };
}

/**
 * The words on the badge, like "4-day streak · 2 gold".
 * Shows the streak from two days up, and the count of the best kind of trophy.
 * A player with neither yet is simply a "Carver".
 */
export function flairText(streak: number, trophies: TrophyCount): string {
  const parts: string[] = [];
  if (streak >= 2) parts.push(streak + '-day streak');
  if (trophies.gold > 0) parts.push(trophies.gold + ' gold');
  else if (trophies.silver > 0) parts.push(trophies.silver + ' silver');
  else if (trophies.bronze > 0) parts.push(trophies.bronze + ' bronze');
  return parts.length > 0 ? parts.join(' · ') : 'Carver';
}
