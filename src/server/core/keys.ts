// Where everything is kept in storage. One list, so that cleaning up after a
// deleted post or player can be sure it has found everything.

/** Anything that belongs to a player is forgotten 30 days after it was last touched. */
export const KEEP_SECONDS = 30 * 24 * 60 * 60;
export const keepUntil = (): Date => new Date(Date.now() + KEEP_SECONDS * 1000);

/**
 * What a puzzle's stored things are filed under: the day number for a daily
 * puzzle, or "c" and its number for a puzzle made by a player.
 */
export type Key = number | string;
export const customKey = (id: number): Key => 'c' + id;
/**
 * The puzzles from day 7 on were built anew on 20 Nov 2026 (the weekday levels). Their stored
 * things are filed under a new name, so nothing a test left behind under an old puzzle of the
 * same day can ever show up. The first seven days keep their plain number.
 */
export const REBUILT_FROM_DAY = 7;
export const dayKey = (day: number): Key => (day < REBUILT_FROM_DAY ? day : 'n' + day);

// ----- Per puzzle -----

/** One player's result. Holds their Reddit name. Forgotten after 30 days. */
export const resultKey = (key: Key, userId: string): string => `result:${key}:${userId}`;
/** cube count -> how many players ended there. Holds no names. */
export const spreadKey = (key: Key): string => `spread:${key}`;
/** The goal after a player beat ours. */
export const goalKey = (key: Key): string => `goal:${key}`;
/** The cubes of the sculpture that beat ours. Holds no names. */
export const recordKey = (key: Key): string => `record:${key}`;
/** Who finished, in order: fewest cubes first, earlier first among equals. Forgotten after 30 days. */
export const galleryKey = (key: Key): string => `gallery:${key}`;

// ----- Per player (all forgotten 30 days after the player was last here) -----

/** A player's days in a row. */
export const streakKey = (userId: string): string => `streak:${userId}`;
/** How many trophies of each kind a player has won on daily puzzles. */
export const trophyKey = (userId: string): string => `trophies:${userId}`;
/** What a player chose in the settings (calm motion, nudges, day or night). No names. */
export const prefsKey = (userId: string): string => `prefs:${userId}`;
/** The posts a player made, so they can delete their own puzzles. */
export const makerPostsKey = (userId: string): string => `makes:${userId}`;
/** The comment in which a player shared their result on a puzzle. Stops a second share. */
export const sharedKey = (key: Key, userId: string): string => `shared:${key}:${userId}`;
/** For a shared comment: whose it is and for which puzzle, so deleting the comment clears the line above. Forgotten after 30 days. */
export const sharedCommentKey = (commentId: string): string => `sharedc:${commentId}`;
/** One puzzle per player per day. Forgotten after two days. */
export const madeTodayKey = (userId: string, day: number): string => `made:${userId}:${day}`;

// ----- Per post (no player ids; a player-made puzzle keeps its maker's name, as its title does) -----

/** Which post belongs to a day. Also the guard against making two posts for one day. */
export const dayPostKey = (day: number): string => `post:${day}`;
/** The pinned "Results" comment of a post, which shared results are placed under. */
export const stickyKey = (postId: string): string => `sticky:${postId}`;
/**
 * What a post is: a day's post or a player-made puzzle. Lets us clean up when the post is deleted.
 * `by` is the maker's Reddit name, for the "More puzzles" list. It goes when the post goes:
 * deleted by the maker, by a moderator, or by the nightly tidy-up after the account is deleted.
 */
export const postInfoKey = (postId: string): string => `postinfo:${postId}`;
export type PostInfo =
  | { kind: 'daily'; day: number }
  | { kind: 'custom'; id: number; drawing: string; by?: string };

// (The switch for the daily posts and its "asked to switch off" note, which lasts one minute,
// are named in core/post.ts. They hold no names and no player ids.)

// ----- Player-made puzzles as a whole (no names, no player ids) -----

/** Counts player-made puzzles, to give each one its number. */
export const CUSTOM_COUNT_KEY = 'custom:count';
/** Every drawing that already became a puzzle, and the post it became. */
export const CUSTOM_SEEN_KEY = 'custom:seen';
/** Every player-made post, oldest first, for the nightly tidy-up. */
export const CUSTOM_POSTS_KEY = 'custom:posts';
/** How far the nightly tidy-up has come through that list. */
export const CUSTOM_TIDY_KEY = 'custom:tidy-at';
/** The best sculpture our own search found for a player-made puzzle. */
export const customBestKey = (id: number): string => `custom:${id}:best`;
