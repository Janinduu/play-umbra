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

/** A phone only lets a page make sound after a tap. So this is called from taps. */
function wake(): void {
  if (!on) return;
  try {
    if (!player) {
      const Make = maker();
      if (!Make) return;
      player = new Make();
      out = player.createGain();
      out.gain.value = LOUD;
      out.connect(player.destination);
    }
    fetchAll(player);
    if (player.state === 'suspended' && !document.hidden) void player.resume().catch(() => undefined);
  } catch {
    // No sound on this phone. The game is complete without it.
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
window.addEventListener('pointerdown', wake, { passive: true });

/** Switch sound on or off. Turning it on from a tap makes it ready at once. */
export function setSound(next: boolean): void {
  if (next === on) return;
  on = next;
  if (!on) {
    follow();
    return;
  }
  // Turned on by a tap: ready at once. Remembered from last time: the first tap on the page wakes it.
  const tapped = (navigator as { userActivation?: { isActive: boolean } }).userActivation?.isActive;
  if (tapped !== false) wake();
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

/** Play one recording, if sound is on and ready. Never throws. */
export function playSound(name: SoundName, how: PlayHow = {}): void {
  if (!on || !player || !out || player.state !== 'running') return;
  const sound = sounds.get(name);
  if (!sound) return;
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
