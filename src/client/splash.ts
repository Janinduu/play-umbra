import { requestExpandedMode } from '@devvit/web/client';
import type { TodayResponse } from '../shared/api';
import { ordinal } from '../shared/board';
import { dateLabel, dayNumberAt } from '../shared/daily';
import { puzzleMark } from '../shared/progress';
import { countCubes, fullBlock, type Puzzle } from '../shared/puzzle';
import type { Medal } from '../shared/result';
import { readPrefs } from '../shared/prefs';
import { FLOOR, NIGHT_FLOOR, nightRoom, nightWash, ribbonOf, roomFor, wash } from '../shared/rooms';
import dayRest from './card/day-after.webp';
import dayBefore from './card/day-before.webp';
import dayChip from './card/day-chip.webp';
import nightRest from './card/night-after.webp';
import nightBefore from './card/night-before.webp';
import nightChip from './card/night-chip.webp';
import { CARD_FPS, CARD_H, CARD_ROOM, CARD_STRIP, CARD_W } from './cardPicture';
import { pagePlay } from './day';
import { medalSvg } from './medal';
import { loadProgress } from './progress';
import marbleUrl from './textures/marble.jpg';

// The small card in the feed. It only reacts to taps; all dragging lives in the game.
//
// Its picture is the game in small: a little puzzle of five stones in a corner, with the
// two shadows it really casts. Before the player has begun, one stone breaks off, comes softly
// back, and breaks off again, every few seconds ("L1" of design board v14).
// The day's own puzzle shows as two small signs beside its names, and in the room's colour.
// (Chosen by the user on design boards v5 to v9, EXPERIMENTS.md E-056 to E-062.)

const play = pagePlay();
const { puzzle } = play;
const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

// The page came with a first look inside it: the room in the studio's plain colours, the five
// stones, the name and a resting button (E-074). Has anyone seen that yet? On a first opening or
// a weak connection this code arrives a second or more after the page; otherwise before the
// first picture is painted.
//
// The first look holds back for a moment before it shows (FIRST_LOOK_WAIT in splash.css). On a
// normal opening this code runs within that moment, a few hundredths of a second after the page
// was painted, and nobody ever sees the plain room. (On the phone, 28 Nov, the page was painted
// 0.012 s after it began and this code ran just after: without the wait the plain colours showed
// for a blink on a normal opening, E-075.)
const FIRST_LOOK_WAIT_MS = 150;
let seenAlready = false;
try {
  const painted = performance.getEntriesByType('paint')[0];
  seenAlready = painted !== undefined && performance.now() - painted.startTime > FIRST_LOOK_WAIT_MS;
} catch {
  // An old phone that cannot tell: take it as not seen.
}
if (seenAlready) {
  // Then the day's colours come in softly instead of jumping.
  document.documentElement.classList.add('settle');
  void document.documentElement.offsetWidth;
}
document.documentElement.classList.remove('starting');

// The card wears the colours of the puzzle's room: the weekday's own, or the studio.
// By night (the player's choice in the game's settings, or else a dark Reddit) it is the night gallery.
let chosen: string | undefined;
/** True when this phone remembers that the player has chipped a cube before. */
let playedBefore = false;
try {
  const remembered = readPrefs(window.localStorage.getItem('umbra-prefs'));
  chosen = remembered.gallery;
  playedBefore = remembered.met === true;
} catch {
  // No storage: follow the phone.
}
const night = chosen === 'night' || (chosen !== 'day' && window.matchMedia('(prefers-color-scheme: dark)').matches);
const dayLook = roomFor(play.day);
const look = night ? nightRoom(dayLook) : dayLook;
document.documentElement.dataset.gallery = night ? 'night' : 'day';
const page = document.documentElement.style;
page.setProperty('--room', look.wallLeft);
page.setProperty('--room-2', look.wallRight);
page.setProperty('--room-deep', look.deep);
page.setProperty('--accent', look.accent);
page.setProperty('--ribbon', ribbonOf(dayLook, night));
page.setProperty('--floor', night ? NIGHT_FLOOR : FLOOR);
page.setProperty('--tint', night ? nightWash(dayLook) : wash(dayLook));

/** A post from an earlier day says so. */
const pastPuzzle = play.day !== null && play.day < dayNumberAt(Date.now());

if (play.custom) {
  byId('day').textContent = 'Player puzzle #' + play.custom.id;
  byId('shadows').textContent = 'by u/' + play.custom.by;
} else {
  // A post from an earlier day says so, in the same words as the game's own top line.
  // The puzzle's number and its date (the game's own calendar, the same for everyone). An earlier
  // day's line is longer, so it drops the two words in front to stay on one line.
  const numbered = (pastPuzzle ? '#' : 'Daily puzzle #') + ((play.day ?? 0) + 1);
  byId('day').textContent = numbered + ' \u00b7 ' + dateLabel(play.day ?? 0) + (pastPuzzle ? ' \u00b7 earlier day' : '');
  // The title is "#2 · Tree & House": keep only the names for the line under the wordmark.
  byId('shadows').textContent = play.title.replace(/^#\d+ · /, '');
}

// ----- The picture -----

const SVG = 'http://www.w3.org/2000/svg';
type Corner = readonly [number, number];
const path = (shapes: readonly (readonly Corner[])[]): string =>
  shapes.map((s) => 'M' + s.map((p) => p[0] + ' ' + p[1]).join('L') + 'Z').join('');

/** The room: the floor, the two walls and the shadows painted on them, in this day's colours. */
function drawRoom(): void {
  const room = byId('room');
  // The page brings the room's shapes with it (vite.config.ts). This is only for a page without them.
  if (room.querySelector('path')) return;
  room.setAttribute('viewBox', '0 0 ' + CARD_W + ' ' + CARD_H);
  const parts: [string, readonly (readonly Corner[])[]][] = [
    ['floor', [CARD_ROOM.floor]],
    ['wall-left', [CARD_ROOM.side]],
    ['wall-right', [CARD_ROOM.back]],
    ['mark', CARD_ROOM.sideMarks],
    ['mark', CARD_ROOM.frontMarks],
  ];
  for (const [name, shapes] of parts) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('class', name);
    p.setAttribute('d', path(shapes));
    room.append(p);
  }
}

/** One of the puzzle's two shadows as a small flat sign. */
function drawSign(id: string, shadow: readonly (readonly boolean[])[]): void {
  const n = puzzle.size;
  const sign = byId(id);
  sign.setAttribute('viewBox', '0 0 ' + n + ' ' + n);
  let d = '';
  // Row 0 of a shadow is the bottom row.
  shadow.forEach((row, z) => row.forEach((on, i) => (d += on ? 'M' + i + ' ' + (n - 1 - z) + 'h1v1h-1z' : '')));
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', d);
  sign.append(p);
}
drawRoom();
drawSign('sign-front', puzzle.front);
drawSign('sign-side', puzzle.side);
// On a wide card the same two shadows hang large beside the room, each on the side of its wall:
// in the game the side shadow is painted on the left wall, the front one on the right.
drawSign('hung-side', puzzle.side);
drawSign('hung-front', puzzle.front);
if (!play.custom) {
  // A daily puzzle's shadows have names ("Tree & House": the left wall's first, that is the side one).
  const [sideName, frontName] = play.title.replace(/^#\d+ · /, '').split(' & ');
  byId('hung-front-name').textContent = frontName ?? '';
  byId('hung-side-name').textContent = sideName ?? '';
  document.documentElement.classList.add('named');
}

const stones = byId('stones') as HTMLCanvasElement;
stones.width = CARD_W;
stones.height = CARD_H;
const pen = stones.getContext('2d');
const strip = CARD_STRIP[night ? 'night' : 'day'];
const [boxX, boxY, boxW, boxH] = strip.box;

// The card needs one small picture to be whole: all five stones for a player who has not begun,
// the four at rest for everyone else. Each picture is fetched only when it is first needed, and
// the big strip of the chip's moments only once the card itself is there.
type Picture = { address: string; img: HTMLImageElement | null };
const before: Picture = { address: night ? nightBefore : dayBefore, img: null };
const rest: Picture = { address: night ? nightRest : dayRest, img: null };
/** The moments of the chip. The first one is "before": all five stones. */
const moments: Picture = { address: night ? nightChip : dayChip, img: null };
const ready = (p: Picture): boolean => p.img !== null && p.img.complete && p.img.naturalWidth > 0;
/** Start fetching a picture, once. When it is there, the card is drawn again. */
function fetchPicture(p: Picture): void {
  if (p.img) return;
  const img = new Image();
  img.decoding = 'async';
  img.addEventListener('load', () => {
    render();
    maybeChip();
    warmUpWhenReady();
  });
  img.src = p.address;
  p.img = img;
}

// The five stones that came inside the page, for the gallery the phone asks for. If the player
// chose the other gallery by hand, they are the wrong ones: then they go at once.
const firstLook = document.getElementById('first-look');
function dropFirstLook(): void {
  if (firstLook) firstLook.hidden = true;
}
/** The address of the picture that came inside the page ("data:..."), or nothing. */
function pictureInside(): string {
  if (!firstLook) return '';
  try {
    // It reads: url("data:image/webp;base64,....")
    const written = window.getComputedStyle(firstLook).backgroundImage;
    const from = written.indexOf('data:image/');
    const to = written.lastIndexOf(')');
    if (from < 0 || to < from) return '';
    return written.slice(from, to).replace(/["']$/, '');
  } catch {
    return '';
  }
}
const inside = window.matchMedia('(prefers-color-scheme: dark)').matches === night ? pictureInside() : '';
if (inside) {
  // The card's own drawing uses the very same picture: nothing more to fetch for a new player.
  before.address = inside;
} else {
  dropFirstLook();
}

/** When the stones were first drawn, in thousandths of a second since the page began. 0: not yet. */
let drawnAt = 0;

/**
 * Draw the stones. Moment 0: all five, before the chip. Past the last moment: the four at rest.
 * In between: the picture at rest, and over its middle one moment of the chip.
 */
function drawStones(moment: number): void {
  if (!pen) return;
  const whole = moment <= 0 ? before : rest;
  fetchPicture(whole);
  if (!ready(whole) || !whole.img) return;
  pen.clearRect(0, 0, CARD_W, CARD_H);
  pen.drawImage(whole.img, 0, 0);
  // From here on the card draws its own stones.
  dropFirstLook();
  if (!drawnAt) drawnAt = performance.now();
  if (moment <= 0 || moment >= strip.count || !ready(moments) || !moments.img) return;
  pen.clearRect(boxX, boxY, boxW, boxH);
  pen.drawImage(moments.img, (moment % strip.cols) * boxW, Math.floor(moment / strip.cols) * boxH, boxW, boxH, boxX, boxY, boxW, boxH);
}

/** The fifth stone coming softly back: the four at rest, and over them all five, `much` (0 to 1) of the way in. */
function drawReturn(much: number): void {
  if (!pen || !ready(rest) || !rest.img || !ready(before) || !before.img) return;
  pen.clearRect(0, 0, CARD_W, CARD_H);
  pen.drawImage(rest.img, 0, 0);
  pen.globalAlpha = Math.min(1, Math.max(0, much));
  pen.drawImage(before.img, 0, 0);
  pen.globalAlpha = 1;
}

// ----- The button and the line under it -----

const startButton = byId('start-button') as HTMLButtonElement;
startButton.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

const TIER: Record<Medal, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', none: 'Done' };
const status = byId('status');
/** What the server last said about this player and everyone else. Null until it has answered. */
let today: TodayResponse | null = null;
/** True once the server has answered, or cannot be reached. */
let asked = false;

// A finished puzzle leaves no unfinished work on the phone. So the card keeps its own small
// note of the puzzle it last saw finished, and does not show it as new while the server is asked.
const DONE_NOTE = 'umbra-card-done';
const mark = puzzleMark(puzzle);
function seenDone(): boolean {
  try {
    return window.localStorage.getItem(DONE_NOTE) === mark;
  } catch {
    return false;
  }
}
function noteDone(): void {
  try {
    window.localStorage.setItem(DONE_NOTE, mark);
  } catch {
    // No storage: the card simply asks the server every time.
  }
}

/** How many cubes are still standing of an unfinished sculpture. 0 when nothing was begun. */
function cubesLeft(p: Puzzle): number {
  const chipped = loadProgress(p);
  if (chipped.length === 0) return 0;
  const block = fullBlock(p);
  for (const c of chipped) block[c] = false;
  return countCubes(block);
}

type Situation = 'new' | 'begun' | 'done';
let situation: Situation = 'new';
/** The chip is shown only to a player who has not begun. True from the chip until the stone is back. */
let chipPlayed = false;
let chipRunning = false;

/**
 * Show what is true right now. In this order:
 * 1. finished: "See my result", the medal, cubes and streak;
 * 2. begun but not finished: "Continue";
 * 3. not begun: "Play", and how many have played.
 */
function render(): void {
  const left = cubesLeft(puzzle);
  situation = today?.result || (!today && seenDone()) ? 'done' : left > 0 ? 'begun' : 'new';
  // A player who has begun or finished sees four stones. If nobody has seen the five yet, they go
  // at once; if they were seen, they stay until the four have arrived, so the place is never empty.
  if (situation !== 'new' && !seenAlready) dropFirstLook();
  if (!chipRunning) drawStones(situation === 'new' && !chipPlayed ? 0 : strip.count);

  if (today?.result) {
    noteDone();
    const r = today.result;
    startButton.textContent = 'See my result';
    const parts = [r.cubes + ' cubes'];
    // My place among everyone, once there is someone to compare with (the user, 28 Nov).
    if (today.place && today.players > 1) parts.push(ordinal(today.place) + ' of ' + today.players);
    if (today.streak > 1) parts.push(today.streak + '-day streak');
    status.textContent = '';
    if (r.medal !== 'none') {
      const medal = document.createElement('span');
      medal.className = 'status-medal';
      medal.innerHTML = medalSvg(r.medal, true);
      status.append(medal);
    }
    const strong = document.createElement('b');
    strong.textContent = TIER[r.medal];
    status.append(strong, ' · ' + parts.join(' · '));
    return;
  }
  if (situation === 'done') {
    // Finished, says the phone; the server has not answered yet.
    startButton.textContent = 'See my result';
    status.textContent = '';
    return;
  }
  if (situation === 'begun') {
    startButton.textContent = 'Continue';
    status.textContent = left + (left === 1 ? ' cube' : ' cubes') + ' left. Your sculpture is waiting.';
    return;
  }
  startButton.textContent = 'Play';
  const n = today?.players ?? 0;
  if (!today) status.textContent = '';
  // Someone who has never chipped a cube is first told, in one line, what the game is.
  else if (!playedBefore && today.prefs?.met !== true) status.textContent = 'Chip cubes away. Keep both shadows whole.';
  else if (pastPuzzle) status.textContent = 'Still playable. Does not count for your streak.';
  else if (!today.loggedIn) status.textContent = 'Play now. Log in to keep your streak.';
  else if (play.custom && today.mine) status.textContent = n === 0 ? 'Your puzzle. Nobody has tried it yet.' : 'Your puzzle. ' + n + (n === 1 ? ' has' : ' have') + ' tried it.';
  else if (play.custom) status.textContent = n === 0 ? 'Be the first to try it.' : n + (n === 1 ? ' has' : ' have') + ' tried it. Can you match the maker?';
  else if (n === 0) status.textContent = 'Be the first sculptor today.';
  else {
    // How many have played, and the number to beat (the user, 28 Nov).
    const who = n + (n === 1 ? ' sculptor' : ' sculptors') + ' today. ';
    const f = today.fewest;
    status.textContent = who + (f ? 'Fewest so far: ' + f + (f === 1 ? ' cube.' : ' cubes.') : 'Your turn.');
  }
}

// ----- The chip: one stone breaks off, comes softly back, and breaks off again -----
//
// A card that moves gets looked at, and this movement is the game itself (the user, 28 Nov). It
// is slow on purpose: about seven seconds from one chip to the next. It only runs for a player
// who has not begun, while the card is in sight, and never for "less motion".

/** How long the five stones rest before the first chip, and before each later one. */
const FIRST_REST_MS = 850;
const LOOP_REST_MS = 2600;
/** How long the four stones rest after a chip, and how long the fifth takes to come back. */
const AFTER_REST_MS = 2600;
const RETURN_MS = 860;
let restBefore = FIRST_REST_MS;
/** True while the four stones rest and the fifth is due back (or was due while nobody looked). */
let returnDue = false;
let returnTimer = 0;

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let inView = true;
/** When the card with its five stones was first really seen. */
let seenAt = 0;

function playChip(): void {
  chipPlayed = true;
  chipRunning = true;
  const began = performance.now();
  const step = (now: number): void => {
    const moment = Math.floor(((now - began) / 1000) * CARD_FPS) + 1;
    drawStones(moment);
    if (moment < strip.count) window.requestAnimationFrame(step);
    else {
      chipRunning = false;
      returnDue = true;
      window.clearTimeout(returnTimer);
      returnTimer = window.setTimeout(maybeReturn, AFTER_REST_MS);
    }
  };
  window.requestAnimationFrame(step);
}

/** The fifth stone comes back, if the card is still an invitation and someone can see it. */
function maybeReturn(): void {
  if (!returnDue || chipRunning) return;
  if (situation !== 'new') {
    returnDue = false;
    return;
  }
  // Out of sight: it waits, and goes on when the card is seen again.
  if (document.hidden || !inView) return;
  returnDue = false;
  chipRunning = true;
  const began = performance.now();
  const step = (now: number): void => {
    // The player began or finished meanwhile: the card shows that instead.
    if (situation !== 'new') {
      chipRunning = false;
      render();
      return;
    }
    const much = (now - began) / RETURN_MS;
    drawReturn(much);
    if (much < 1) {
      window.requestAnimationFrame(step);
      return;
    }
    // All five stand again. After a rest the next chip.
    chipRunning = false;
    chipPlayed = false;
    restBefore = LOOP_REST_MS;
    seenAt = performance.now();
    drawStones(0);
    maybeChip();
  };
  window.requestAnimationFrame(step);
}

/** Start the chip when everything is in place: the pictures, the server's answer, and the player's eyes. */
function maybeChip(): void {
  if (chipPlayed || chipRunning || calm) return;
  if (situation !== 'new' || !ready(before)) return;
  // The five stones are there. Now fetch what the chip needs: its moments, and the four stones at rest.
  fetchPicture(rest);
  fetchPicture(moments);
  if (!asked || !ready(rest) || !ready(moments)) return;
  if (document.hidden || !inView) return;
  if (!seenAt) seenAt = performance.now();
  // The card rests for a moment first, so the eye has seen five stones before one goes.
  const wait = restBefore - (performance.now() - seenAt);
  if (wait > 0) window.setTimeout(maybeChip, wait);
  else playChip();
}

if ('IntersectionObserver' in window) {
  new IntersectionObserver(
    (entries) => {
      inView = entries.some((e) => e.isIntersecting);
      maybeChip();
      maybeReturn();
    },
    { threshold: 0.5 }
  ).observe(stones);
}

let lastAsked = 0;
/** Ask the server how this player and everyone else is doing. */
async function loadStatus(): Promise<void> {
  lastAsked = Date.now();
  try {
    const reply = await fetch('/api/today?day=' + (play.day ?? -1));
    today = (await reply.json()) as TodayResponse;
  } catch {
    // No connection: the card still works with what it knows.
  }
  asked = true;
  render();
  maybeChip();
}
// Coming back to the feed from the game: the card may be out of date (a sculpture
// begun, or finished). Show what the phone knows at once, and ask the server again.
function refresh(): void {
  render();
  // The fifth stone may have been due back while nobody looked.
  maybeReturn();
  if (Date.now() - lastAsked > 2500) void loadStatus();
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
window.addEventListener('focus', refresh);
window.addEventListener('pageshow', (e) => {
  if (e.persisted) refresh();
});

// While the player looks at this card, quietly fetch the game's files, so the
// game opens faster when they tap Play. If this fails, nothing is lost.
// It waits until the card's own pictures are in (or three seconds), so the big
// game file never holds the card up on a weak connection.
/**
 * The slab of marble behind the card: the same photograph the game's cubes are made of, so this
 * also has it ready for the game. It is fetched with the other things the card can do without,
 * and comes in softly once it is there.
 */
function fetchSlab(): void {
  const slab = byId('slab');
  const photo = new Image();
  photo.decoding = 'async';
  photo.addEventListener('load', () => {
    slab.style.backgroundImage = 'url("' + marbleUrl + '")';
    window.requestAnimationFrame(() => slab.classList.add('in'));
  });
  photo.src = marbleUrl;
}

let warmed = false;
function warmUp(): void {
  if (warmed) return;
  warmed = true;
  fetchSlab();
  // (The game's style travels inside game.html since E-076: there is no style file to fetch.)
  for (const file of ['/game.html', '/game.js']) {
    fetch(file).catch(() => undefined);
  }
}
function warmUpWhenReady(): void {
  if (!drawnAt) return;
  // A player who will see the chip: its pictures come first.
  const chipComing = situation === 'new' && !chipPlayed && !calm;
  if (chipComing && !(ready(rest) && ready(moments))) return;
  warmUp();
}
window.setTimeout(warmUp, 3000);

render();
void loadStatus();
