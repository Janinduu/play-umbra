// Small helpers for the leaderboard shown after the finish.

/**
 * The places of the board from its first player on, given their cubes in order (fewest first).
 * Equal cubes share a place, counted as in sport (the user, 7 Dec, E-130): four perfect cuts are
 * all 1st, and the next player is 5th, because four stand ahead. Who finished first among equals
 * only decides the order of the small pictures, never the place: the block comes at the same
 * moment everywhere, and an earlier Done mostly means another time zone, not a better cut.
 */
export function sharedPlaces(cubesInOrder: readonly number[]): number[] {
  const places: number[] = [];
  cubesInOrder.forEach((cubes, i) => {
    const before = places[i - 1];
    places.push(before !== undefined && cubes === cubesInOrder[i - 1] ? before : i + 1);
  });
  return places;
}

/** 1 -> "1st", 2 -> "2nd", 11 -> "11th", 23 -> "23rd". */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return n + 'th';
  return n + (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
}
