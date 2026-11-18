// What the page and the server say to each other.

import type { Medal } from './result';

/** TEST ONLY. While true, the page may ask for any day. Must be false before we submit. */
export const ALLOW_TEST_DAY = true;

export type PlayerResult = {
  /** Cubes left when the player tapped Done. */
  cubes: number;
  medal: Medal;
  /** The goal on that day at the moment they finished. */
  goal: number;
  /** True when they ended below the goal our search had found. */
  beatGoal: boolean;
  /** The cubes they kept. */
  kept: number[];
};

export type DayStats = {
  /** How many players have finished this day. */
  players: number;
  /** Share of the other players who ended with more cubes, 0 to 100. Null when alone. */
  beat: number | null;
};

export type TodayResponse = {
  /** The day number, or -1 on a puzzle made by a player. */
  day: number;
  /** False when the visitor is not logged in: they can play, but nothing is saved. */
  loggedIn: boolean;
  /** The goal right now (it drops if a player beats ours). */
  goal: number;
  /** Set when this player already finished this day. */
  result: PlayerResult | null;
  stats: DayStats | null;
  /** How many players have finished this day so far. */
  players: number;
  /** True on a player-made puzzle when this player is the one who made it. */
  mine: boolean;
  /** True when this player already shared their result on this puzzle as a comment. */
  shared: boolean;
  /** Days in a row this player has finished, counting today or yesterday as the end. 0 for none. */
  streak: number;
};

/** One best sculpture for a day. Only given to a player who has already finished that day. */
export type BestResponse = { ok: true; kept: number[] } | { ok: false };

/** One other player's finished sculpture, for the gallery. */
export type GalleryEntry = {
  /** Their Reddit name. */
  name: string;
  cubes: number;
  medal: Medal;
  kept: number[];
};

/** Today's sculptures by other players, fewest cubes first. Only for players who have finished. */
export type GalleryResponse = { ok: true; entries: GalleryEntry[] } | { ok: false };

/** The answer to "post my puzzle": the address of the new post, or why it was refused. */
export type MakeResponse = { ok: true; url: string } | { ok: false; message: string };

/** The answer to "delete my puzzle". */
export type UnmakeResponse = { ok: true } | { ok: false; message: string };

/** The answer to "share my result". */
export type ShareResponse = { ok: true } | { ok: false; message: string };

/** Play tracking: what the page reports. The end of a game is reported by the server itself. */
export type TrackRequest =
  | { event: 'ready' }
  | { event: 'start' }
  | { event: 'progress'; journey: string; progress: number };
/** `status` is Reddit's own word for what it did with the event. `journey` comes back from 'start'. */
export type TrackResponse = { ok: boolean; status?: string; journey?: string };

/** `journey` is the play-tracking number of this game, if one was started. */
export type DoneRequest = { day: number; kept: number[]; journey?: string };

export type DoneResponse =
  | { ok: true; saved: boolean; result: PlayerResult; stats: DayStats; streak: number }
  | { ok: false; message: string };
