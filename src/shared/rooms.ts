// The gallery's rooms. Each weekday has its own painted room; puzzles made by
// players stand in the studio. A room gives the page its colour for the day:
// the two walls, the shadows painted on them, and the buttons.

export type Room = {
  name: string;
  /** The left wall. A little lighter than the right one, as if the window were on that side. */
  wallLeft: string;
  wallRight: string;
  /** A deeper tone of the wall: the shadows painted on it. Clear to see on both walls. */
  deep: string;
  /** A dark tone of the same colour, for main buttons and links. White text is easy to read on it. */
  accent: string;
};

/** Monday first. */
export const ROOMS: readonly Room[] = [
  { name: 'sage', wallLeft: '#cdd7c5', wallRight: '#bfcab6', deep: '#5f6e57', accent: '#54684d' },
  { name: 'sand', wallLeft: '#e8dcc7', wallRight: '#dccfb6', deep: '#816e4f', accent: '#6f5d3f' },
  { name: 'dusty blue', wallLeft: '#cdd9e4', wallRight: '#bfcdda', deep: '#576f8b', accent: '#47607a' },
  { name: 'rose clay', wallLeft: '#ead3c9', wallRight: '#dfc4b8', deep: '#905f4e', accent: '#8a5544' },
  { name: 'ochre', wallLeft: '#ecdcae', wallRight: '#e0cf9c', deep: '#816e28', accent: '#7a6722' },
  { name: 'lilac grey', wallLeft: '#d9d3e4', wallRight: '#cbc4d9', deep: '#6b6189', accent: '#554c72' },
  { name: 'teal', wallLeft: '#c1d6d4', wallRight: '#b1c9c7', deep: '#3f6f6c', accent: '#2f5c59' },
];

/** Where puzzles made by players stand, and where they are drawn: plain plaster. */
export const STUDIO: Room = { name: 'studio', wallLeft: '#dedad2', wallRight: '#d1ccc3', deep: '#6f6a62', accent: '#4d4a45' };

/** What every room shares. */
export const FLOOR = '#ece7df';
export const PAGE = '#f7f5f0';

/** The night gallery: the page, the floor (wood, under a lamp), and brass for the main button. */
export const NIGHT_PAGE = '#1c242b';
export const NIGHT_FLOOR = '#7d6650';
export const BRASS = '#e2b356';
/** Dark words on brass. */
export const ON_BRASS = '#241b08';

/**
 * The same room after closing time, lit by a lamp: the paint a little warmer
 * and quieter, the shadows deeper, and brass for the buttons whatever the day.
 */
export function nightRoom(room: Room): Room {
  return {
    name: room.name,
    wallLeft: mixHex(room.wallLeft, '#e9e0cf', 0.4),
    wallRight: mixHex(room.wallRight, '#dcd1bd', 0.4),
    deep: mixHex(room.deep, '#2b3542', 0.55),
    accent: BRASS,
  };
}

/** "This is yours" by night: the dark page with a breath of the room's colour. */
export const nightWash = (room: Room): string => mixHex(room.wallLeft, NIGHT_PAGE, 0.8);

/** The room of a daily puzzle (day 0 was a Monday), or the studio for a puzzle made by a player. */
export function roomFor(day: number | null): Room {
  if (day === null || !Number.isInteger(day)) return STUDIO;
  return ROOMS[((day % 7) + 7) % 7] ?? STUDIO;
}

const channels = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

/** A colour part of the way from `a` to `b`: 0 is `a`, 1 is `b`. */
export function mixHex(a: string, b: string, t: number): string {
  const x = channels(a);
  const y = channels(b);
  return '#' + x.map((v, i) => Math.round(v * (1 - t) + (y[i] ?? 0) * t).toString(16).padStart(2, '0')).join('');
}

/** A light wash of the room's colour, for "this is yours": the player's own row. */
/** The medal's ribbon wears the day's colour. By night it is a little lighter, to stand on the dark page. */
export const ribbonOf = (room: Room, night: boolean): string => (night ? mixHex(room.accent, '#ffffff', 0.3) : room.accent);

export const wash = (room: Room): string => mixHex(room.wallLeft, '#ffffff', 0.5);

/**
 * The loading screen of the game: the page with a good breath of the day's wall on it, so the
 * way from the feed card into the game keeps the day's colour all along (E-106).
 */
export const coverOf = (room: Room, night: boolean): string =>
  night ? mixHex(room.wallLeft, NIGHT_PAGE, 0.93) : mixHex(room.wallLeft, PAGE, 0.35);

/**
 * How strongly two colours differ in brightness, by the usual measure for
 * readable screens: 1 is no difference, 21 is black on white. Text wants 4.5
 * or more, shapes 3 or more.
 */
export function contrast(a: string, b: string): number {
  const light = (hex: string): number => {
    const [r, g, bl] = channels(hex).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const x = light(a);
  const y = light(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
