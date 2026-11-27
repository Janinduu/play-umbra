// The game's sounds: six short recordings of real things (a pebble, gravel, a thud on
// concrete, a stone slab, a tapped glass, a firecracker). Where each comes from is in ASSETS.md.
//
// Sound is OFF until the player turns it on (the speaker button, or the settings).
// Nothing is fetched before that. It is silent whenever the page is not being looked at.

import chipUrl from './sounds/chip.mp3';
import crumbsUrl from './sounds/crumbs.mp3';
import finishUrl from './sounds/finish.mp3';
import goldUrl from './sounds/gold.mp3';
import refuseUrl from './sounds/refuse.mp3';
import undoUrl from './sounds/undo.mp3';

export type SoundName = 'chip' | 'crumbs' | 'refuse' | 'undo' | 'finish' | 'gold';

const FILES: Record<SoundName, string> = {
  chip: chipUrl,
  crumbs: crumbsUrl,
  refuse: refuseUrl,
  undo: undoUrl,
  finish: finishUrl,
  gold: goldUrl,
};

/** How loud everything is together. Quiet on purpose: these sounds sit under the game, not on top of it. */
const LOUD = 0.6;

let on = false;
let player: AudioContext | null = null;
let out: GainNode | null = null;
let fetched = false;
const sounds = new Map<SoundName, AudioBuffer>();

type Maker = typeof AudioContext;
function maker(): Maker | undefined {
  const w = window as unknown as { AudioContext?: Maker; webkitAudioContext?: Maker };
  return w.AudioContext ?? w.webkitAudioContext;
}

/** Get the recordings, once. A recording that does not arrive is simply never heard. */
function fetchAll(ctx: AudioContext): void {
  if (fetched) return;
  fetched = true;
  for (const name of Object.keys(FILES) as SoundName[]) {
    fetch(FILES[name])
      .then((reply) => reply.arrayBuffer())
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((sound) => sounds.set(name, sound))
      .catch(() => undefined);
  }
}

/**
 * Make the player and get the recordings, if sound is on. This needs no tap, so a
 * player who turned sound on another day has everything ready when the game opens.
 * The player itself stays asleep until a tap wakes it.
 */
function prepare(): AudioContext | null {
  if (!on) return null;
  try {
    if (!player) {
      const Make = maker();
      if (!Make) return null;
      player = new Make();
      out = player.createGain();
      out.gain.value = LOUD;
      out.connect(player.destination);
    }
    fetchAll(player);
    return player;
  } catch {
    // No sound on this phone. The game is complete without it.
    return null;
  }
}

/**
 * A phone only lets a page make sound after a tap, and it counts a tap from the
 * moment the finger LIFTS (or a click, or a key), not from the finger going down.
 * Waking on "finger down" alone left the game silent for everyone whose sound was
 * already on when they opened it (E-072). So this is called from all of them.
 */
function wake(): void {
  const ctx = prepare();
  if (!ctx || document.hidden) return;
  try {
    // Asleep before the first tap; an iPhone also puts it to sleep after a call or another app's sound.
    if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => undefined);
  } catch {
    // It stays silent.
  }
}

/** Silent while the page is not looked at; back when it is. */
function follow(): void {
  if (!player) return;
  if (document.hidden || !on) void player.suspend().catch(() => undefined);
  else void player.resume().catch(() => undefined);
}
document.addEventListener('visibilitychange', follow);
window.addEventListener('pagehide', follow);
// "capture": heard here first, before the game's own handling of the same tap asks for a sound.
for (const kind of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
  window.addEventListener(kind, wake, { capture: true, passive: true });
}

/** Switch sound on or off. Turning it on from a tap makes it ready at once. */
export function setSound(next: boolean): void {
  if (next === on) return;
  on = next;
  if (!on) {
    follow();
    return;
  }
  // Turned on by a tap: awake at once. Remembered from last time: made ready now, and the first tap wakes it.
  wake();
}

export type PlayHow = {
  /** 1 is the recording's own loudness. */
  gain?: number;
  /** 1 is the recording's own speed; a little more or less makes it higher or lower. */
  rate?: number;
  /** Start this many seconds from now. */
  wait?: number;
  /** Fade out and stop after this many seconds. */
  cut?: number;
};

/** How often, and how long apart, a sound that is not ready yet is tried again before it is let go. */
const TRIES = 6;
const TRY_MS = 80;

/** Play one recording, if sound is on. Never throws. */
export function playSound(name: SoundName, how: PlayHow = {}, tries = 0): void {
  if (!on || !player || !out || document.hidden) return;
  const sound = sounds.get(name);
  if (player.state !== 'running' || !sound) {
    // The very first tap: the player is still waking, or the recording is still arriving.
    // Wait a blink for it, so the first chip is heard too. After half a second it would be too late to fit.
    if (tries < TRIES) window.setTimeout(() => playSound(name, how, tries + 1), TRY_MS);
    return;
  }
  try {
    const source = player.createBufferSource();
    source.buffer = sound;
    source.playbackRate.value = how.rate ?? 1;
    const level = player.createGain();
    const start = player.currentTime + (how.wait ?? 0);
    level.gain.setValueAtTime(how.gain ?? 1, start);
    if (how.cut !== undefined) {
      level.gain.setValueAtTime(how.gain ?? 1, start + how.cut * 0.5);
      level.gain.linearRampToValueAtTime(0, start + how.cut);
    }
    source.connect(level);
    level.connect(out);
    source.start(start);
    // (A recording can only be told when to stop once it has been told when to start.)
    if (how.cut !== undefined) source.stop(start + how.cut + 0.02);
  } catch {
    // A sound that cannot play is skipped.
  }
}

/** A little higher or lower each time, so the same recording never sounds stamped out. */
export const vary = (spread = 0.07): number => 1 + (Math.random() * 2 - 1) * spread;
