// What the page and the server say to each other.

import type { Prefs } from './prefs';
import type { Medal } from './result';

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
  /** What this player chose in the settings. Empty for a visitor. */
  prefs?: Prefs;
  /** This player's place on the board, 1 for the best; equal cubes share a place. Null until they have finished. */
  place?: number | null;
  /** The fewest cubes any player has left so far. Only for a player who has not finished; null when nobody has. */
  fewest?: number | null;
};

/** The answer to "keep this setting". */
export type PrefsResponse = { ok: true; prefs: Prefs } | { ok: false };

/** One best sculpture for a day. Only given to a player who has already finished that day. */
export type BestResponse = { ok: true; kept: number[] } | { ok: false };

/** One line of the leaderboard: a player who finished this puzzle, with their sculpture. */
export type BoardRow = {
  /** The place shown, 1 for the top. Equal cubes share a place (E-130). */
  place: number;
  /**
   * Where the row stands in the whole list, 1 for the first: fewest cubes first, among equals
   * whoever finished earlier. Unlike the place it never repeats, so a jump in it means that
   * rows were left out between (the top fifty, then the players around me).
   */
  at: number;
  /** Their Reddit name. */
  name: string;
  cubes: number;
  medal: Medal;
  kept: number[];
  /** True for the player who is asking. */
  me: boolean;
};

/** Another puzzle to go to: today's daily puzzle, or one made by a player. */
export type MorePuzzle = {
  label: string;
  /** A second, smaller line: the maker, or the puzzle's number. May be empty. */
  sub: string;
  url: string;
  /** True when this player already finished it. */
  played: boolean;
};

/**
 * Everything on the screen after the finish. Only for a player whose result is
 * saved, so it can never help with the puzzle.
 */
export type BoardResponse =
  | {
      ok: true;
      /** How many players have finished this puzzle. */
      players: number;
      /** This player's place; equal cubes share a place. */
      place: number;
      /** The top of the list, and the rows around this player if they are further down. */
      rows: BoardRow[];
      /**
       * Monday to Sunday of this week: the medal this player won on that day's puzzle
       * ('none' for a finish without a medal), or null where they did not finish.
       */
      week: (Medal | null)[];
      /** Which of those seven is today: 0 is Monday. */
      weekday: number;
      streak: number;
      bestStreak: number;
      /** Gold trophies won on daily puzzles. */
      gold: number;
      /** Cubes in the Perfect cut: the fewest anyone, or our own search, has reached. */
      perfect: number;
      more: MorePuzzle[];
      /** On an older daily post: where the newest later daily post is, if one exists. */
      newerUrl: string | null;
    }
  | { ok: false };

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
