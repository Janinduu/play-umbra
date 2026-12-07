import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import marbleUrl from './textures/marble.jpg';
import {
  anyRemovable,
  castShadows,
  checkRemove,
  looseAfterRemove,
  cellIndex,
  countCubes,
  fullBlock,
  type Puzzle,
  type Sculpture,
} from '../shared/puzzle';
import { FIRST_DAY_UTC, dayNumberAt } from '../shared/daily';
import { ask, coverFailed, coverProgress, liftCover } from './ask';
import { pagePlay } from './day';
import { loadProgress, saveProgress } from './progress';
import { context, navigateTo } from '@devvit/web/client';
import { setUpMaker } from './make';
import { journeyForDone, trackChip, trackReady } from './track';
import type {
  BestResponse,
  BoardResponse,
  BoardRow,
  ShareResponse,
  UnmakeResponse,
  DoneRequest,
  DoneResponse,
  PlayerResult,
  PrefsResponse,
  TodayResponse,
} from '../shared/api';
import type { Medal } from '../shared/result';
import { medalSvg } from './medal';
import { playSound, setSound, vary } from './sound';
import { drawSculpture } from './thumb';
import { ordinal } from '../shared/board';
import { mergePrefs, readPrefs, type Prefs } from '../shared/prefs';
import { FLOOR, NIGHT_FLOOR, NIGHT_PAGE, PAGE, ROOMS, coverOf, nightRoom, nightWash, ribbonOf, roomFor, wash } from '../shared/rooms';
import { shareText } from '../shared/share';

// Logic space has z up; three.js has y up. Logic (x, y, z) -> three (x, z, y).

coverProgress(55);

/** The puzzle of this post: the daily one, or one made by a player. */
const play = pagePlay();

// What the player chose in the settings. The phone remembers them between visits
// (and the server too, because the phone forgets with every new version of the game).
const PREFS_STORE = 'umbra-prefs';
let prefs: Prefs = {};
try {
  prefs = readPrefs(window.localStorage.getItem(PREFS_STORE));
} catch {
  // No storage: the settings come from the server a moment later.
}

/** The room it stands in: the weekday's own, or the studio for a puzzle made by a player. */
const dayRoom = roomFor(play.day);
const hex = (colour: string): number => parseInt(colour.slice(1), 16);
const darkReddit = window.matchMedia('(prefers-color-scheme: dark)');
/** The night gallery is on when the player chose it, or chose nothing and their Reddit is dark. */
const nightNow = (): boolean => prefs.gallery === 'night' || (prefs.gallery !== 'day' && darkReddit.matches);
let night = nightNow();

/** The colours of the 3D picture, by day or by night. Filled in by takeGallery(). */
const COLORS = {
  background: 0,
  wallLeft: 0,
  wallRight: 0,
  /** The shadows painted on the walls: a deeper tone of the wall. */
  wallShadow: 0,
  /** A square of shadow that a move would lose, shown for a moment. */
  wallLeak: 0xe2603f,
  floor: 0,
  marble: 0xffffff,
  /** What lies behind the hair of space between two cubes. */
  joint: 0,
  /** The sculpture's own soft shadow on the floor. */
  cast: 0,
  castOpacity: 0,
  /** How strong the light from all around is. */
  sky: 0,
};

/** Take the colours of the day gallery or of the night gallery: for the page, and for the 3D picture. */
function takeGallery(): void {
  night = nightNow();
  const room = night ? nightRoom(dayRoom) : dayRoom;
  Object.assign(COLORS, {
    background: hex(night ? NIGHT_PAGE : PAGE),
    wallLeft: hex(room.wallLeft),
    wallRight: hex(room.wallRight),
    wallShadow: hex(room.deep),
    floor: hex(night ? NIGHT_FLOOR : FLOOR),
    joint: night ? 0x9a9285 : 0xaaa499,
    cast: night ? 0x1d140d : 0x4b5246,
    castOpacity: night ? 0.45 : 0.26,
    sky: night ? 1.2 : 1.3,
  });
  // The page wears the room's colours too: buttons, links, the player's own row.
  const page = document.documentElement;
  page.dataset.gallery = night ? 'night' : 'day';
  page.style.setProperty('--room', room.wallLeft);
  page.style.setProperty('--room-2', room.wallRight);
  page.style.setProperty('--room-deep', room.deep);
  page.style.setProperty('--accent', room.accent);
  page.style.setProperty('--ribbon', ribbonOf(dayRoom, night));
  page.style.setProperty('--tint', night ? nightWash(dayRoom) : wash(dayRoom));
  // The loading screen: a wash of the day's room (its style is in game.html).
  page.style.setProperty('--cover', coverOf(dayRoom, night));
}
takeGallery();
/** The day number we tell the server. On a player-made post the server ignores it. */
const dayNumber = play.day ?? -1;
const puzzle: Puzzle = play.puzzle;
/** Fewest cubes found ahead of time by our search (tools/solver.ts). */
let bestKnown = play.goal;
const size = puzzle.size;
const sculpture: Sculpture = fullBlock(puzzle);
/** Cubes in the untouched block. */
const startCubes = countCubes(sculpture);
/** Cells chipped so far, newest last, for Undo. */
const history: number[] = [];
// Pick up where the player left off: the cubes they had chipped on this puzzle
// before the page went away (another app, a lost picture, a fresh start).
for (const cell of loadProgress(puzzle)) {
  sculpture[cell] = false;
  history.push(cell);
}
/** True when this visit began with work from before. */
const resumed = history.length > 0;
/** True once the player has tapped Done for this day. Nothing can be chipped after that. */
let finished = false;
/** After Done: the player's own cube count. The big number keeps showing it. */
let myCubes: number | null = null;
/** Good chips in a row, for the little cheers. */
let run = 0;
/** How far the block stands from each wall, so its shadows are not hidden behind it. */
const gap = size;

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const countLabel = document.getElementById('count') as HTMLElement;
const countWord = document.querySelector('.counter-label') as HTMLElement;
const undoButton = document.getElementById('undo') as HTMLButtonElement;
const doneButton = document.getElementById('done') as HTMLButtonElement;
const hint = document.getElementById('hint') as HTMLElement;
const bestLabel = document.getElementById('best') as HTMLElement;
bestLabel.textContent = String(bestKnown);
/** True on a post from an earlier day. It can still be played, but it is not today's puzzle. */
const pastPuzzle = play.day !== null && play.day < dayNumberAt(Date.now());
/** The puzzle's name in one line, for the board. */
const TITLE = play.name + ' \u00b7 ' + play.sub;
(document.getElementById('title-name') as HTMLElement).textContent = play.name;
(document.getElementById('title-sub') as HTMLElement).textContent = play.sub + (pastPuzzle ? ' \u00b7 earlier day' : '');
// Only today's daily post is "today's block". (The page itself says "today's" until this code is here.)
if (play.day === null || pastPuzzle) (document.getElementById('cover-line') as HTMLElement).textContent = 'Setting out the block\u2026';

const phoneAsksForLess = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** True when motion should be calm: the player's own choice, or else what the phone asks for. */
let reduceMotion = prefs.motion ? prefs.motion === 'less' : phoneAsksForLess;

const HINT_START = 'Tap a cube to chip it away. Drag to look around.';
/** The line that is shown when no short message is on screen. */
let steadyLine = resumed ? '' : HINT_START;
if (resumed) hint.textContent = '';
let hintTimer = 0;
const MESSAGE_MS = 2400;
const FADE_MS = 350;

/**
 * How a line arrives, so the eye goes to it: 'good' hops a little, 'great' hops
 * more and turns gold, 'no' shakes its head. 'plain' just appears.
 */
type Tone = 'plain' | 'good' | 'great' | 'no';
const TONES: Tone[] = ['good', 'great', 'no'];

/** Show a line under the picture. Short messages fade away by themselves. */
function say(text: string, stay: boolean, tone: Tone = 'plain'): void {
  window.clearTimeout(hintTimer);
  hint.textContent = text;
  hint.classList.remove('faded', ...TONES);
  if (tone !== 'plain' && text) {
    // Reading the width makes the browser start the little motion again from the top.
    void hint.offsetWidth;
    hint.classList.add(tone);
  }
  if (stay) {
    steadyLine = text;
    return;
  }
  hintTimer = window.setTimeout(() => {
    hint.classList.add('faded');
    hintTimer = window.setTimeout(() => {
      hint.textContent = steadyLine;
      hint.classList.remove('faded', ...TONES);
    }, FADE_MS);
  }, MESSAGE_MS);
}
/** A refused move being shown: which cubes shake, and until when. */
type Refusal = {
  /** Cubes that shake in place. */
  cells: Set<number>;
  /** Cubes that would break away, with the direction they drift in. */
  split: Map<number, [number, number, number]>;
  refused: number;
  start: number;
  preview: Sculpture | null;
};
let refusal: Refusal | null = null;
const REFUSAL_MS = 900;

function makeRenderer(): THREE.WebGLRenderer {
  try {
    return new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch (error) {
    coverFailed('This device could not draw the sculpture.');
    throw error;
  }
}
const renderer = makeRenderer();
// If the phone takes the picture away (it happens when apps are switched), wait
// for it to come back and draw again. If it does not come back by itself, start
// the page again: the sculpture is kept on the phone, so nothing is lost.
let pictureCheck = 0;
function watchLostPicture(): void {
  window.clearTimeout(pictureCheck);
  pictureCheck = window.setTimeout(() => {
    if (document.hidden || !renderer.getContext().isContextLost()) return;
    startAgainOnce();
  }, 2500);
}
/** Start the page again, but never twice in a row: a phone that keeps losing the picture must not loop. */
function startAgainOnce(): void {
  try {
    const last = Number(window.sessionStorage.getItem('umbra-restart') ?? 0);
    if (Date.now() - last < 30_000) return;
    window.sessionStorage.setItem('umbra-restart', String(Date.now()));
  } catch {
    // No way to remember that we tried: better a still picture than a page that restarts forever.
    return;
  }
  window.location.reload();
}
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  watchLostPicture();
});
canvas.addEventListener('webglcontextrestored', () => {
  window.clearTimeout(pictureCheck);
  rebuildBlock();
  paintShadows();
  resize();
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.background);

const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

const sky = new THREE.HemisphereLight(0xffffff, 0xcfc4ba, COLORS.sky);
scene.add(sky);
// One lamp from the front left and a little above, aimed at the middle of the block:
// the top of a cube is lightest, its left side a little darker, its right side darker still.
const lamp = new THREE.DirectionalLight(0xfff3e2, 2.7);
const blockMiddle = new THREE.Vector3(gap + size / 2, size / 2, gap + size / 2);
lamp.position.copy(blockMiddle).add(new THREE.Vector3(3.4, 11, 5.4).multiplyScalar(size / 4));
lamp.target.position.copy(blockMiddle);
lamp.castShadow = true;
lamp.shadow.mapSize.set(1024, 1024);
{
  // The lamp's shadow only has to cover the block and the floor around it.
  const reach = size * 1.9;
  Object.assign(lamp.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: size * 8 });
}
lamp.shadow.radius = 4;
lamp.shadow.bias = -0.0008;
lamp.shadow.normalBias = 0.02;
scene.add(lamp, lamp.target);

// ----- Room: floor and two walls -----

function addPanel(w: number, h: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color })
  );
  scene.add(mesh);
  return mesh;
}

const margin = 0.5;
const span = size * 2 + margin;

const floor = addPanel(span, span, COLORS.floor);
floor.rotation.x = -Math.PI / 2;
floor.position.set(span / 2, 0, span / 2);

const shadowCatcher = new THREE.Mesh(
  new THREE.PlaneGeometry(span, span),
  new THREE.ShadowMaterial({ color: COLORS.cast, opacity: COLORS.castOpacity })
);
shadowCatcher.rotation.x = -Math.PI / 2;
shadowCatcher.position.set(span / 2, 0.003, span / 2);
shadowCatcher.receiveShadow = true;
scene.add(shadowCatcher);

// Wall at logic y = 0 (three z = 0), carries the front shadow.
const wallHeight = size + 0.6;
const frontWall = addPanel(span, wallHeight, COLORS.wallRight);
frontWall.position.set(span / 2, wallHeight / 2, 0);

// Wall at logic x = 0 (three x = 0), carries the side shadow.
const sideWall = addPanel(span, wallHeight, COLORS.wallLeft);
sideWall.rotation.y = Math.PI / 2;
sideWall.position.set(0, wallHeight / 2, span / 2);

// ----- Shadow cells on the walls -----

type ShadowCell = { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial };

function makeShadowCells(onSideWall: boolean): ShadowCell[][] {
  const rows: ShadowCell[][] = [];
  for (let z = 0; z < size; z++) {
    const row: ShadowCell[] = [];
    for (let i = 0; i < size; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: COLORS.wallShadow, transparent: true });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      if (onSideWall) mesh.rotation.y = Math.PI / 2;
      scene.add(mesh);
      row.push({ mesh, mat });
    }
    rows.push(row);
  }
  return rows;
}

const frontCells = makeShadowCells(false);
const sideCells = makeShadowCells(true);

function placeShadowCells(): void {
  for (let z = 0; z < size; z++)
    for (let i = 0; i < size; i++) {
      frontCells[z]?.[i]?.mesh.position.set(gap + i + 0.5, z + 0.5, 0.01);
      sideCells[z]?.[i]?.mesh.position.set(0.01, z + 0.5, gap + i + 0.5);
    }
}

function paintShadows(preview?: Sculpture): void {
  const cast = castShadows(size, preview ?? sculpture);
  for (let z = 0; z < size; z++)
    for (let i = 0; i < size; i++) {
      paintCell(frontCells[z]?.[i], !!puzzle.front[z]?.[i], !!cast.front[z]?.[i]);
      paintCell(sideCells[z]?.[i], !!puzzle.side[z]?.[i], !!cast.side[z]?.[i]);
    }
}

function paintCell(cell: ShadowCell | undefined, wanted: boolean, dark: boolean): void {
  if (!cell) return;
  // Dark where the block really blocks the light. A wanted cell that has lost
  // its shadow shows as a patch of light: that is the "leak".
  cell.mesh.visible = wanted || dark;
  cell.mat.color.setHex(dark ? COLORS.wallShadow : COLORS.wallLeak);
  cell.mat.opacity = dark ? 1 : 0.9;
}

// ----- The marble block -----
//
// Every cube is its own stone with its own piece of the marble. The stones all
// but touch (the user's choice, look "F" of E-069): what you see between two of
// them is the small groove where their softly rounded edges meet, with real
// light and shade in it. Inside corners are a little darker, so steps and holes
// are easy to read. All cubes are drawn in one go.

/** How big a stone is in a place of size 1. Not quite 1: two faces lying exactly on each other can flicker. */
const STONE = 0.996;
/** How round a stone's edges are. */
const EDGE = 0.045;
const stoneGeometry = new RoundedBoxGeometry(STONE, STONE, STONE, 2, EDGE);
/** The backing between two stones: it ends just under the groove and is a little thicker than the space. */
const BACKING_WIDE = 0.9;
const BACKING_THICK = 0.014;
/** The small pieces that fly off when a cube is chipped. */
const crumbGeometry = new THREE.BoxGeometry(1, 1, 1);

const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
/** The same stone without any extras, in case a phone cannot draw the fine one. */
const plainStoneMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });

// The marble: a photo of real stone (see ASSETS.md). Until it has arrived the cubes are plain white.
new THREE.TextureLoader().load(marbleUrl, (photo) => {
  photo.colorSpace = THREE.SRGBColorSpace;
  photo.wrapS = photo.wrapT = THREE.RepeatWrapping;
  photo.anisotropy = 4;
  stoneMaterial.map = photo;
  stoneMaterial.needsUpdate = true;
  draw();
});

// Two extras are worked into the stone's own drawing program:
//  - each cube, and each of its six sides, shows its own piece of the marble photo;
//  - each side is shaded by how much light reaches its four corners.
// The corner light of a cube is 24 small numbers (0 to 3), packed into three.
stoneMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
attribute vec3 aPatch;
attribute vec3 aCorners;
varying float vCornerLight;
float cornerLevel( int v ) { return v == 0 ? 0.6 : ( v == 1 ? 0.77 : ( v == 2 ? 0.9 : 1.0 ) ); }`
    )
    .replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
{
  vec3 an = abs( normal );
  int side;
  vec2 across;
  if ( an.x >= an.y && an.x >= an.z ) { side = normal.x > 0.0 ? 0 : 1; across = normal.x > 0.0 ? position.yz : position.zy; }
  else if ( an.y >= an.z ) { side = normal.y > 0.0 ? 2 : 3; across = normal.y > 0.0 ? position.zx : position.xz; }
  else { side = normal.z > 0.0 ? 4 : 5; across = normal.z > 0.0 ? position.xy : position.yx; }
  vec2 t = clamp( across / ${STONE.toFixed(3)} + 0.5, 0.0, 1.0 );
  int pair = side / 2;
  float cornerValue = pair == 0 ? aCorners.x : ( pair == 1 ? aCorners.y : aCorners.z );
  int cornerBits = int( cornerValue + 0.5 );
  int shift = ( side - pair * 2 ) * 8;
  float l0 = cornerLevel( ( cornerBits >> shift ) & 3 );
  float l1 = cornerLevel( ( cornerBits >> ( shift + 2 ) ) & 3 );
  float l2 = cornerLevel( ( cornerBits >> ( shift + 4 ) ) & 3 );
  float l3 = cornerLevel( ( cornerBits >> ( shift + 6 ) ) & 3 );
  vCornerLight = l0 * ( 1.0 - t.x ) * ( 1.0 - t.y ) + l1 * t.x * ( 1.0 - t.y ) + l2 * t.x * t.y + l3 * ( 1.0 - t.x ) * t.y;
#ifdef USE_MAP
  vec2 piece = uv * 0.3;
  if ( aPatch.z > 0.5 ) piece = piece.yx;
  vMapUv = piece + aPatch.xy + float( side ) * vec2( 0.137, 0.071 );
#endif
}`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vCornerLight;')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vCornerLight;');
};

const cubes = new THREE.InstancedMesh(stoneGeometry, stoneMaterial, size ** 3);
cubes.castShadow = true;
cubes.receiveShadow = true;
const patchOfCube = new THREE.InstancedBufferAttribute(new Float32Array(size ** 3 * 3), 3);
const cornersOfCube = new THREE.InstancedBufferAttribute(new Float32Array(size ** 3 * 3), 3);
stoneGeometry.setAttribute('aPatch', patchOfCube);
stoneGeometry.setAttribute('aCorners', cornersOfCube);
scene.add(cubes);

// If a phone cannot build the fine stone, fall back to the plain one instead of showing nothing.
renderer.debug.onShaderError = (gl, program, vertexPart, fragmentPart) => {
  if (cubes.material === plainStoneMaterial) return;
  // Say why, in a few words, so it can be found in a log.
  const why = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertexPart), gl.getShaderInfoLog(fragmentPart)]
    .filter(Boolean)
    .join(' | ')
    .slice(0, 400);
  console.error('The fine stone could not be drawn on this device. Using the plain one. ' + why);
  window.setTimeout(() => {
    cubes.material = plainStoneMaterial;
    draw();
  }, 0);
};

/** A thin backing between neighbouring cubes, so the room cannot shine through the hair of space. All drawn in one go. */
const jointMaterial = new THREE.MeshBasicMaterial({ color: COLORS.joint });
const joints = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), jointMaterial, size ** 3 * 3);
scene.add(joints);

/** instance slot -> cell index, so a tap can be traced back to a cube. */
const slotToCell: number[] = [];
/** The cube currently under the finger, or -1. It looks like every other cube: a stone does not change colour before it is chipped. */
let touchedCell = -1;
/** A cube that glows for a moment, as a nudge: one that can safely be chipped. -1 for none. */
let nudgeCell = -1;
let nudgeStart = 0;
const NUDGE_MS = 4200;
const REFUSE_COLOR = new THREE.Color(0xd9705a);
const SPLIT_COLOR = new THREE.Color(0x9db3c8);
const NUDGE_COLOR = new THREE.Color(0xf8bd35);

/** A number between 0 and 1 that is always the same for the same cube. */
function chance(index: number, salt: number): number {
  const n = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

function tintFor(index: number): THREE.Color {
  // Small fixed variation per cube so the block does not look like plastic.
  return new THREE.Color(COLORS.marble).multiplyScalar(0.965 + chance(index, 0) * 0.035);
}

// The six sides of a cube, in the picture's own directions (its "up" is the game's z):
// which way a side faces, and the two directions that span it.
const SIDES: { n: [number, number, number]; u: [number, number, number]; v: [number, number, number] }[] = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0] },
];
const CORNERS: [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

/** Is there stone at this place? The floor counts as stone; outside the block there is none. */
function stoneAt(X: number, Y: number, Z: number): boolean {
  if (Y < 0) return true;
  if (X < 0 || Z < 0 || X >= size || Y >= size || Z >= size) return false;
  return sculpture[cellIndex(size, X, Z, Y)] === true;
}

/**
 * How much light reaches the corners of a cube's six sides: 3 is open, 0 is a
 * deep inside corner. Packed two sides to a number, as the stone's drawing
 * program expects.
 */
function cornerLight(X: number, Y: number, Z: number): [number, number, number] {
  const packed: [number, number, number] = [0, 0, 0];
  SIDES.forEach((s, k) => {
    const ox = X + s.n[0];
    const oy = Y + s.n[1];
    const oz = Z + s.n[2];
    // A side that touches a neighbour is never seen.
    if (stoneAt(ox, oy, oz)) return;
    CORNERS.forEach(([a, b], c) => {
      const one = stoneAt(ox + a * s.u[0], oy + a * s.u[1], oz + a * s.u[2]);
      const two = stoneAt(ox + b * s.v[0], oy + b * s.v[1], oz + b * s.v[2]);
      const far = stoneAt(ox + a * s.u[0] + b * s.v[0], oy + a * s.u[1] + b * s.v[1], oz + a * s.u[2] + b * s.v[2]);
      const open = one && two ? 0 : 3 - (Number(one) + Number(two) + Number(far));
      const pair = k >> 1;
      packed[pair] = (packed[pair] ?? 0) + open * 4 ** ((k % 2) * 4 + c);
    });
  });
  return packed;
}

function rebuildBlock(): void {
  const m = new THREE.Matrix4();
  slotToCell.length = 0;
  let slot = 0;
  let joint = 0;
  const now = performance.now();
  /** A cube that is shaking or drifting right now has no joints for that moment. */
  const moving = (i: number): boolean => !!refusal && (refusal.cells.has(i) || refusal.split.has(i));
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = cellIndex(size, x, y, z);
        if (!sculpture[i]) continue;
        let dx = 0;
        let dy = 0;
        let dz = 0;
        let color = tintFor(i);
        if (i === nudgeCell) {
          // A slow, soft glow: look here.
          const glow = 0.5 + 0.5 * Math.sin((now - nudgeStart) / 190);
          color = tintFor(i).lerp(NUDGE_COLOR, 0.25 + 0.5 * glow);
        }
        if (refusal) {
          const age = Math.min(1, (now - refusal.start) / REFUSAL_MS);
          const drift = refusal.split.get(i);
          if (drift) {
            // The part that would break away drifts out and comes back.
            const ease = age * age * (3 - 2 * age);
            const out = reduceMotion ? 0 : Math.sin(ease * Math.PI) * 0.45;
            dx = drift[0] * out;
            dy = drift[1] * out;
            dz = drift[2] * out;
            color = SPLIT_COLOR;
          } else if (refusal.cells.has(i) && !reduceMotion) {
            // Two slow swings that die away. (The old fast buzz looked like a glitch.)
            const shake = Math.sin(age * Math.PI * 4) * 0.07 * (1 - age) * (1 - age);
            dx = shake;
            dy = -shake;
          }
          if (refusal.refused === i) color = REFUSE_COLOR;
        }
        m.makeTranslation(gap + x + 0.5 + dx, z + 0.5 + dz, gap + y + 0.5 + dy);
        cubes.setMatrixAt(slot, m);
        cubes.setColorAt(slot, color);
        // Its own piece of the marble, always the same for the same cube.
        patchOfCube.setXYZ(slot, chance(i, 1), chance(i, 2), chance(i, 3) < 0.5 ? 1 : 0);
        const light = cornerLight(x, z, y);
        cornersOfCube.setXYZ(slot, light[0], light[1], light[2]);
        slotToCell.push(i);
        slot++;
        // A joint to the neighbour on each of three sides (the other three belong to those neighbours).
        if (moving(i)) continue;
        const near: [number, number, number, number, number, number][] = [
          [x + 1, y, z, BACKING_THICK, BACKING_WIDE, BACKING_WIDE],
          [x, y + 1, z, BACKING_WIDE, BACKING_WIDE, BACKING_THICK],
          [x, y, z + 1, BACKING_WIDE, BACKING_THICK, BACKING_WIDE],
        ];
        for (const [nx, ny, nz, wx, wy, wz] of near) {
          if (nx >= size || ny >= size || nz >= size) continue;
          const other = cellIndex(size, nx, ny, nz);
          if (!sculpture[other] || moving(other)) continue;
          m.makeScale(wx, wy, wz);
          m.setPosition(gap + (x + nx) / 2 + 0.5, (z + nz) / 2 + 0.5, gap + (y + ny) / 2 + 0.5);
          joints.setMatrixAt(joint, m);
          joint++;
        }
      }
  cubes.count = slot;
  cubes.instanceMatrix.needsUpdate = true;
  if (cubes.instanceColor) cubes.instanceColor.needsUpdate = true;
  patchOfCube.needsUpdate = true;
  cornersOfCube.needsUpdate = true;
  cubes.computeBoundingSphere();
  joints.count = joint;
  joints.instanceMatrix.needsUpdate = true;
  const standing = myCubes ?? countCubes(sculpture);
  countLabel.textContent = String(standing);
  countWord.textContent = standing === 1 ? 'cube left' : 'cubes left';
  undoButton.disabled = history.length === 0;
  doneButton.disabled = history.length === 0;
}

/** The gallery changed (the setting, or Reddit went dark or light): repaint the room. */
function repaintRoom(): void {
  takeGallery();
  (scene.background as THREE.Color).setHex(COLORS.background);
  (floor.material as THREE.MeshBasicMaterial).color.setHex(COLORS.floor);
  (frontWall.material as THREE.MeshBasicMaterial).color.setHex(COLORS.wallRight);
  (sideWall.material as THREE.MeshBasicMaterial).color.setHex(COLORS.wallLeft);
  shadowCatcher.material.color.setHex(COLORS.cast);
  shadowCatcher.material.opacity = COLORS.castOpacity;
  jointMaterial.color.setHex(COLORS.joint);
  sky.intensity = COLORS.sky;
  paintShadows();
  draw();
}
darkReddit.addEventListener('change', () => {
  if (nightNow() !== night) repaintRoom();
});

// ----- Camera: turns around the block, and fits block plus shadows on screen -----

const BASE_YAW = Math.PI / 4;
const PITCH_MIN = THREE.MathUtils.degToRad(12);
const PITCH_MAX = THREE.MathUtils.degToRad(72);
let yaw = BASE_YAW;
let pitch = THREE.MathUtils.degToRad(30);
/** What the camera looks at: between the block and its shadows. */
const lookTarget = new THREE.Vector3();

/** For one tilt: how far back the camera stands and how high it looks, so the room fills the picture. */
type Fit = { distance: number; lookY: number };
/** One entry per tilt, from the lowest to the highest the player can reach. */
let fitTable: Fit[] = [];
const FIT_STEPS = 12;
/** The room fills this share of the picture; the rest is a thin empty edge. */
const FIT_FILL = 0.95;

function fitAt(tilt: number): Fit {
  const first = fitTable[0];
  if (!first) return { distance: 20, lookY: size * 0.5 };
  const at = ((tilt - PITCH_MIN) / (PITCH_MAX - PITCH_MIN)) * FIT_STEPS;
  const low = Math.max(0, Math.min(FIT_STEPS - 1, Math.floor(at)));
  const a = fitTable[low] ?? first;
  const b = fitTable[low + 1] ?? a;
  const mix = Math.max(0, Math.min(1, at - low));
  return {
    distance: a.distance + (b.distance - a.distance) * mix,
    lookY: a.lookY + (b.lookY - a.lookY) * mix,
  };
}

function aimCamera(atYaw: number, atPitch: number, far: number, lookY: number): void {
  const flat = Math.cos(atPitch) * far;
  lookTarget.y = lookY;
  camera.position.set(
    lookTarget.x + Math.sin(atYaw) * flat,
    lookY + Math.sin(atPitch) * far,
    lookTarget.z + Math.cos(atYaw) * flat
  );
  camera.lookAt(lookTarget);
  camera.updateMatrixWorld();
}

/** Points that must stay on screen: the corners of the floor, the walls and the block. */
const roomPoints: THREE.Vector3[] = [];
for (const a of [0, span]) for (const b of [0, span]) roomPoints.push(new THREE.Vector3(a, 0, b));
roomPoints.push(
  new THREE.Vector3(0, wallHeight, 0),
  new THREE.Vector3(span, wallHeight, 0),
  new THREE.Vector3(0, wallHeight, span)
);
for (const a of [gap, gap + size])
  for (const b of [gap, gap + size]) roomPoints.push(new THREE.Vector3(a, size, b));

/** How far the room reaches in the picture: sideways, up and down. 1 is the edge of the picture. */
type Reach = { wide: number; top: number; bottom: number };
const seenPoint = new THREE.Vector3();

function addReach(r: Reach): void {
  for (const p of roomPoints) {
    seenPoint.copy(p).project(camera);
    r.wide = Math.max(r.wide, Math.abs(seenPoint.x));
    r.top = Math.max(r.top, seenPoint.y);
    r.bottom = Math.min(r.bottom, seenPoint.y);
  }
}

/** One step closer to a snug fit: sit the room in the middle, then move in or out until it fills. */
function snug(r: Reach, tilt: number, fit: Fit): void {
  const halfView = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  fit.lookY += (((r.top + r.bottom) / 2) * fit.distance * halfView) / Math.cos(tilt);
  fit.distance *= Math.max(r.wide, (r.top - r.bottom) / 2) / FIT_FILL;
}

function placeCamera(): void {
  const fit = fitAt(pitch);
  if (finished) {
    // After Done nothing is tapped any more, so the camera is free to fit this exact
    // view: it drifts gently in and out as the room turns, and the room always fills
    // the picture. During play the size stays steady, so cubes are easy to hit.
    for (let pass = 0; pass < 4; pass++) {
      aimCamera(yaw, pitch, fit.distance, fit.lookY);
      const r: Reach = { wide: 0, top: -Infinity, bottom: Infinity };
      addReach(r);
      snug(r, pitch, fit);
    }
  }
  aimCamera(yaw, pitch, fit.distance, fit.lookY);
}

/**
 * Works out, for every tilt, the closest the camera can stand so the room still
 * fits when turned all the way round. During play, turning sideways never changes
 * the size; tilting up or down moves the camera gently in or out, so the room
 * fills the picture and never slides under the words.
 */
function fitCamera(): void {
  lookTarget.set(gap * 0.5 + size / 2, size * 0.5, gap * 0.5 + size / 2);
  const table: Fit[] = [];
  for (let step = 0; step <= FIT_STEPS; step++) {
    const tilt = PITCH_MIN + ((PITCH_MAX - PITCH_MIN) * step) / FIT_STEPS;
    const fit: Fit = { distance: 60, lookY: size * 0.5 };
    for (let pass = 0; pass < 7; pass++) {
      const r: Reach = { wide: 0, top: -Infinity, bottom: Infinity };
      for (let turn = 0; turn < 24; turn++) {
        aimCamera((turn / 24) * Math.PI * 2, tilt, fit.distance, fit.lookY);
        addReach(r);
      }
      snug(r, tilt, fit);
    }
    table.push(fit);
  }
  fitTable = table;
  placeCamera();
}

function resize(): void {
  // The picture lives in the band between the top row and the words at the bottom.
  const w = Math.max(1, canvas.clientWidth);
  const h = Math.max(1, canvas.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  fitCamera();
  draw();
}

function draw(): void {
  renderer.render(scene, camera);
}

// ----- Touch: tap chips a cube, drag turns the view -----

const raycaster = new THREE.Raycaster();
const DRAG_PIXELS = 9;

type Press = {
  id: number;
  /** Where the finger went down, to tell a tap from a drag. */
  x: number;
  y: number;
  /** Where the finger was on the last move. */
  lastX: number;
  lastY: number;
  dragging: boolean;
};
let press: Press | null = null;
/** When the finger last touched the picture. The slow turn waits a moment after that. */
let lastTouch = 0;

function cellAt(clientX: number, clientY: number): number {
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObject(cubes, false)[0];
  if (!hit || hit.instanceId === undefined) return -1;
  return slotToCell[hit.instanceId] ?? -1;
}

function setTouched(cell: number): void {
  touchedCell = cell;
}

canvas.addEventListener('pointerdown', (e) => {
  if (press) {
    // A second finger while the first is still down: not ours.
    if (!e.isPrimary) return;
    // Otherwise the first finger never told us that it lifted (the phone took the
    // touch away, for example to switch apps). Forget it, or no tap would work again.
    press = null;
    touchedCell = -1;
  }
  lastTouch = performance.now();
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // Some browsers refuse this now and then. The tap still works without it.
  }
  press = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    lastX: e.clientX,
    lastY: e.clientY,
    dragging: false,
  };
  setTouched(finished ? -1 : cellAt(e.clientX, e.clientY));
});

canvas.addEventListener('pointermove', (e) => {
  if (!press || e.pointerId !== press.id) return;
  const dx = e.clientX - press.x;
  const dy = e.clientY - press.y;
  if (!press.dragging && Math.hypot(dx, dy) > DRAG_PIXELS) {
    press.dragging = true;
    setTouched(-1);
  }
  const stepX = e.clientX - press.lastX;
  const stepY = e.clientY - press.lastY;
  press.lastX = e.clientX;
  press.lastY = e.clientY;
  if (!press.dragging) return;
  // Each small finger move turns the view a little, so it never feels stuck:
  // all the way round sideways, and it turns back at once at the top and bottom.
  yaw -= stepX * 0.009;
  pitch = THREE.MathUtils.clamp(pitch + stepY * 0.007, PITCH_MIN, PITCH_MAX);
  placeCamera();
  draw();
});

function endPress(e: PointerEvent, chip: boolean): void {
  if (!press || e.pointerId !== press.id) return;
  const wasDrag = press.dragging;
  press = null;
  lastTouch = performance.now();
  const cell = touchedCell;
  touchedCell = -1;
  // A chip only counts when the finger lifts on the same cube it pressed.
  if (chip && !finished && !wasDrag && cell >= 0 && cellAt(e.clientX, e.clientY) === cell) {
    tryChip(cell);
  }
  rebuildBlock();
  draw();
}

function tryChip(cell: number): void {
  lastMove = performance.now();
  hideNudge();
  nudgeCell = -1;
  const result = checkRemove(puzzle, sculpture, cell);
  if (result === 'ok') {
    sculpture[cell] = false;
    history.push(cell);
    saveProgress(puzzle, history);
    paintShadows();
    popCube(cell);
    // A pebble's knock, and a little gravel falling after it.
    playSound('chip', { rate: vary() });
    playSound('crumbs', { gain: 0.3, rate: vary(0.1), wait: 0.04, cut: 0.9 });
    bumpCounter();
    cheer();
    trackChip((startCubes - countCubes(sculpture)) / Math.max(1, startCubes - play.goal));
    return;
  }
  if (result === 'breaks-shadow') {
    // Show for a moment the light that would leak through, then put it back.
    const preview = sculpture.slice();
    preview[cell] = false;
    showRefusal({
      cells: new Set([cell]),
      split: new Map(),
      refused: cell,
      start: performance.now(),
      preview,
    });
    run = 0;
    playSound('refuse', { gain: 0.7 });
    say('A shadow needs this cube.', false, 'no');
  } else if (result === 'falls-apart') {
    const loose = looseAfterRemove(size, sculpture, cell);
    showRefusal({
      cells: new Set(),
      split: driftFor(cell, loose),
      refused: cell,
      start: performance.now(),
      preview: null,
    });
    run = 0;
    playSound('refuse', { gain: 0.7 });
    say('It would fall apart.', false, 'no');
  }
}

/** Direction for the breaking-away part: straight away from the tapped cube, along the floor. */
function driftFor(cell: number, loose: number[]): Map<number, [number, number, number]> {
  const at = (i: number): [number, number, number] => [
    i % size,
    Math.floor(i / size) % size,
    Math.floor(i / (size * size)),
  ];
  const from = at(cell);
  let cx = 0;
  let cy = 0;
  for (const i of loose) {
    const c = at(i);
    cx += c[0] - from[0];
    cy += c[1] - from[1];
  }
  const len = Math.hypot(cx, cy);
  const dir: [number, number, number] = len > 0.001 ? [cx / len, cy / len, 0] : [0, 0, 1];
  const out = new Map<number, [number, number, number]>();
  for (const i of loose) out.set(i, dir);
  return out;
}

function showRefusal(r: Refusal): void {
  refusal = r;
  if (r.preview) paintShadows(r.preview);
  kick();
}

const CHEERS = ['Clean cut.', 'Nicely done.', 'Smooth.', 'Sharp.', 'Lovely.', 'That one too.', 'Lighter already.', 'Keep going.'];
let lastCheer = -1;

/** A short cheer after every good chip. It fades by itself. */
function cheer(): void {
  run++;
  if (!prefs.met) savePrefs({ met: true });
  const left = countCubes(sculpture);
  steadyLine = '';
  if (!anyRemovable(puzzle, sculpture)) {
    if (left < bestKnown) say('Below the goal! Tap Done.', true, 'great');
    else if (left === bestKnown) say('A Perfect cut. Tap Done.', true, 'great');
    else say('Nothing more can go. Tap Done, or Undo to try another way.', true, 'good');
    return;
  }
  if (left === bestKnown) say('A Perfect cut!', false, 'great');
  else if (left < bestKnown) say('Below the goal!', false, 'great');
  else if (left <= bestKnown + 2) say('Almost there.', false, 'great');
  else if (run === 5) say('On a roll.', false, 'great');
  else if (run === 10) say('Unstoppable.', false, 'great');
  else {
    let pick = Math.floor(Math.random() * CHEERS.length);
    if (pick === lastCheer) pick = (pick + 1) % CHEERS.length;
    lastCheer = pick;
    say(CHEERS[pick] ?? '', false, 'good');
  }
}

function bumpCounter(): void {
  countLabel.classList.remove('bump');
  // Reading the width makes the browser start the little jump again from the top.
  void countLabel.offsetWidth;
  countLabel.classList.add('bump');
}

// ----- Little motions: a chipped cube pops off with a few crumbs -----

type Flying = {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  speed: THREE.Vector3;
  spin: THREE.Vector3;
  start: number;
  life: number;
  scale: number;
  /** True for the chipped cube itself (not a crumb): its shape and stone are its own and are thrown away after the flight. */
  whole: boolean;
};
const flying: Flying[] = [];
const crumbMaterial = new THREE.MeshStandardMaterial({ color: COLORS.marble, roughness: 0.6 });

/**
 * The chipped cube as it leaves: the very stone that stood in the block, with the same
 * piece of the marble on every side. It does not change colour (the user, 22 Nov: a
 * real stone just chips off).
 */
const leavingShape = new RoundedBoxGeometry(STONE, STONE, STONE, 2, EDGE);
function leavingStone(cell: number): THREE.Mesh {
  const shape = leavingShape.clone();
  const uv = shape.getAttribute('uv');
  const normal = shape.getAttribute('normal');
  const patchX = chance(cell, 1);
  const patchY = chance(cell, 2);
  const turned = chance(cell, 3) < 0.5;
  for (let i = 0; i < uv.count; i++) {
    // The same choice of side and of marble as in the stone's own drawing program above.
    const nx = normal.getX(i);
    const ny = normal.getY(i);
    const nz = normal.getZ(i);
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);
    const side = ax >= ay && ax >= az ? (nx > 0 ? 0 : 1) : ay >= az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5;
    const u = uv.getX(i) * 0.3;
    const v = uv.getY(i) * 0.3;
    uv.setXY(i, (turned ? v : u) + patchX + side * 0.137, (turned ? u : v) + patchY + side * 0.071);
  }
  return new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: tintFor(cell), roughness: 0.5, map: stoneMaterial.map }));
}

function popCube(cell: number): void {
  if (reduceMotion) return;
  const x = cell % size;
  const y = Math.floor(cell / size) % size;
  const z = Math.floor(cell / (size * size));
  const centre = new THREE.Vector3(gap + x + 0.5, z + 0.5, gap + y + 0.5);
  // Push away from the middle of the block, toward the player.
  const away = centre
    .clone()
    .sub(new THREE.Vector3(gap + size / 2, size / 2, gap + size / 2))
    .setY(0);
  if (away.lengthSq() < 0.01) away.set(1, 0, 1);
  away.normalize();
  const now = performance.now();
  const add = (scale: number, speed: THREE.Vector3, life: number, whole = false): void => {
    // Every chip shows the same thing, however quick the tap was: the cube breaks off as the stone it is.
    const mesh = whole ? leavingStone(cell) : new THREE.Mesh(crumbGeometry, crumbMaterial);
    mesh.position.copy(centre);
    mesh.scale.setScalar(scale);
    scene.add(mesh);
    flying.push({
      mesh,
      from: centre.clone(),
      speed,
      spin: new THREE.Vector3(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4),
      start: now,
      life,
      scale,
      whole,
    });
  };
  add(1, away.clone().multiplyScalar(2.2).setY(2.4), 440, true);
  for (let i = 0; i < 6; i++) {
    const dir = away
      .clone()
      .add(new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5))
      .multiplyScalar(2 + Math.random() * 2.5)
      .setY(2 + Math.random() * 3);
    add(0.1 + Math.random() * 0.1, dir, 420 + Math.random() * 200);
  }
  kick();
}

function moveFlying(now: number): boolean {
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i] as Flying;
    if (now < f.start) continue;
    const t = (now - f.start) / 1000;
    const age = (now - f.start) / f.life;
    if (age >= 1) {
      scene.remove(f.mesh);
      if (f.whole) {
        f.mesh.geometry.dispose();
        (f.mesh.material as THREE.Material).dispose();
      }
      flying.splice(i, 1);
      continue;
    }
    f.mesh.position.set(
      f.from.x + f.speed.x * t,
      Math.max(0.05, f.from.y + f.speed.y * t - 9 * t * t),
      f.from.z + f.speed.z * t
    );
    f.mesh.rotation.set(f.spin.x * t, f.spin.y * t, f.spin.z * t);
    f.mesh.scale.setScalar(f.scale * (1 - age * age));
  }
  return flying.length > 0;
}

/** One shared loop for everything that moves. It stops by itself when nothing is moving. */
let running = false;
let lastFrame = 0;
function kick(): void {
  if (running) return;
  running = true;
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}

/** After Done the sculpture turns slowly by itself, like a piece on a stand: once round in 50 seconds. */
const TURN_SPEED = (Math.PI * 2) / 50;
/** It stops while a finger is on it, and starts again this long after the finger lifts. */
const TURN_REST_MS = 2500;
/** On the board: how far the room sways to each side, and the state of that sway. */
const SWAY = 0.38;
let swaying = false;
let swayFrom = 0;
let swayStart = 0;
/** False while the stand is scrolled out of sight: then nothing is drawn. */
let standSeen = true;

function frame(): void {
  const now = performance.now();
  const seconds = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  let busy = false;
  // On the board the room sways gently, a quarter turn in all, so both walls and their shadows
  // stay in view. It rests while a finger is on it, and goes on from where the finger left it.
  if (finished && !reduceMotion && swaying && standSeen) {
    busy = true;
    if (!press && now - lastTouch > TURN_REST_MS) {
      if (swayStart === 0) {
        swayFrom = yaw;
        swayStart = now;
      }
      yaw = swayFrom + Math.sin((now - swayStart) / 2600) * SWAY;
      placeCamera();
    } else {
      swayStart = 0;
    }
  }
  // At the finish moment the sculpture turns slowly, right round.
  if (finished && !reduceMotion && turning) {
    busy = true;
    if (!press && now - lastTouch > TURN_REST_MS) {
      yaw += TURN_SPEED * seconds;
      placeCamera();
    }
  }
  if (refusal) {
    if (now - refusal.start >= REFUSAL_MS) {
      refusal = null;
      paintShadows();
    } else {
      busy = true;
    }
    rebuildBlock();
  }
  if (nudgeCell >= 0) {
    if (now - nudgeStart >= NUDGE_MS || !sculpture[nudgeCell]) nudgeCell = -1;
    else busy = true;
    rebuildBlock();
  }
  if (moveFlying(now)) busy = true;
  draw();
  if (busy) requestAnimationFrame(frame);
  else running = false;
}

canvas.addEventListener('pointerup', (e) => endPress(e, true));
canvas.addEventListener('pointercancel', (e) => endPress(e, false));
canvas.addEventListener('lostpointercapture', (e) => endPress(e, false));

// ----- Going away and coming back (the player answers a message in another app) -----
//
// A phone can take a finger away without telling the page, and it can throw the
// picture away while the game is out of sight. Neither may leave the game stuck.

/** Forget a finger that is still "down" when the game goes out of sight. */
function dropPress(): void {
  if (!press && touchedCell < 0) return;
  press = null;
  touchedCell = -1;
  rebuildBlock();
  draw();
}

/** The game is in front again. */
function comeBack(): void {
  // The time away is not "waiting": no nudge the moment the player returns.
  lastTouch = performance.now();
  lastMove = lastTouch;
  if (renderer.getContext().isContextLost()) {
    watchLostPicture();
    return;
  }
  // The phone may have dropped the last picture while we were away: draw it again.
  resize();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) dropPress();
  else comeBack();
});
window.addEventListener('pagehide', dropPress);
window.addEventListener('blur', dropPress);
window.addEventListener('pageshow', (e) => {
  if (e.persisted) comeBack();
});

undoButton.addEventListener('click', () => {
  const cell = history.pop();
  if (cell === undefined) return;
  lastMove = performance.now();
  hideNudge();
  sculpture[cell] = true;
  playSound('undo', { gain: 0.6, rate: vary(0.05) });
  saveProgress(puzzle, history);
  refusal = null;
  run = 0;
  say(history.length === 0 ? HINT_START : '', true);
  paintShadows();
  rebuildBlock();
  draw();
});



// ----- Done: send the sculpture to the referee and show the result -----

const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const confirmSheet = byId('confirm');
const confirmNote = byId('confirm-note');
const confirmYes = byId('confirm-yes') as HTMLButtonElement;
const resultSheet = byId('result');
/** What tapping Finish means, in one line. */
function confirmLine(): string {
  const cubes = countCubes(sculpture);
  const many = cubes + (cubes === 1 ? ' cube' : ' cubes');
  if (!loggedIn) return 'You finish with ' + many + '. Log in to Reddit to save it.';
  // "today" only on today's daily post (see TODAY_WORD).
  return 'You finish' + TODAY_WORD + ' with ' + many + '. This cannot be changed.';
}
/** False for a visitor without a Reddit login. They can play, but nothing is saved. */
let loggedIn = true;

function keptCells(): number[] {
  const out: number[] = [];
  sculpture.forEach((on, i) => {
    if (on) out.push(i);
  });
  return out;
}

/** Make the picture end exactly where a bottom sheet begins, so the sheet never covers it. */
function makeRoom(sheet: HTMLElement | null): void {
  if (sheet) document.body.style.setProperty('--bottom', sheet.offsetHeight + 'px');
  else document.body.style.removeProperty('--bottom');
  resize();
}

doneButton.addEventListener('click', () => {
  hideNudge();
  confirmNote.textContent = confirmLine();
  confirmSheet.hidden = false;
  makeRoom(confirmSheet);
});
byId('confirm-no').addEventListener('click', () => {
  confirmSheet.hidden = true;
  makeRoom(null);
});
confirmYes.addEventListener('click', () => void sendDone(keptCells()));

async function sendDone(kept: number[]): Promise<void> {
  confirmYes.disabled = true;
  confirmYes.textContent = 'Checking\u2026';
  try {
    const request: DoneRequest = { day: dayNumber, kept, journey: await journeyForDone() };
    const data = await ask<DoneResponse>('/api/done', request);
    if (!data.ok) {
      confirmNote.textContent = data.message || 'Something went wrong. Try again.';
      return;
    }
    showResult(data.result, data.saved, true, data.streak);
  } catch {
    // Nothing is lost: the sculpture is still on screen and Finish can be tapped again.
    confirmNote.textContent = 'Lost the signal. Your sculpture is safe. Tap Finish again.';
  } finally {
    confirmYes.disabled = false;
    confirmYes.textContent = 'Finish';
  }
}

const MEDAL_TITLE: Record<Medal, string> = {
  gold: 'A Perfect cut.',
  silver: 'So close.',
  bronze: 'Nicely carved.',
  none: 'Done.',
};

// ----- After the finish: three things, one after the other -----
//
// 1. The finish moment: the sculpture turning, the trophy, "Continue" and "Share".
// 2. The board: my result, the leaderboard of players, the Perfect cut on its own,
//    my week, and more puzzles. Coming back to a finished post lands here.
// 3. The pop-up: a tap on a row shows that player's sculpture over the dimmed board.
//
// All of it only after Done, so it can never help with the puzzle.

let myResult: PlayerResult | null = null;
/** False for a visitor who is not logged in: nothing was saved, so there is no board to join. */
let resultSaved = false;
/** True once this player has shared their result on this puzzle. One share per puzzle. */
let alreadyShared = false;
/** Days in a row I have finished, today included. 0 when nothing is saved. */
let myStreak = 0;
/** True while a sculpture is on show and should turn slowly. */
let turning = false;

const veil = byId('veil');
const boardScreen = byId('board');
const momentShare = byId('moment-share') as HTMLButtonElement;
const shareButton = byId('result-share') as HTMLButtonElement;
const makeButton = byId('result-make') as HTMLButtonElement;
setUpMaker(makeButton);
/** A player-made puzzle, or a post from an earlier day, is not "today". */
const TODAY_WORD = play.day !== null && !pastPuzzle ? ' today' : '';

function showCells(cells: number[]): void {
  sculpture.fill(false);
  for (const c of cells) sculpture[c] = true;
  paintShadows();
  rebuildBlock();
  draw();
}

/** A small medal for a row or a headline. It stands still. */
function setCup(spot: HTMLElement, medal: Medal): void {
  spot.className = 'trophy still ' + medal;
  spot.innerHTML = medalSvg(medal);
}

/** The one big medal of the finish: it shines from time to time. */
function setBigMedal(medal: Medal): HTMLElement {
  const spot = byId('medal');
  spot.className = 'trophy ' + medal;
  spot.innerHTML = medalSvg(medal, true);
  return spot;
}

function resultTitle(r: PlayerResult): string {
  return r.beatGoal ? 'A new Perfect cut!' : MEDAL_TITLE[r.medal];
}

/** The two share buttons follow what is true right now. */
function renderShare(): void {
  momentShare.hidden = !resultSaved || alreadyShared;
  shareButton.hidden = !resultSaved;
  if (!shareButton.classList.contains('sure')) shareButton.textContent = alreadyShared ? 'Shared' : 'Share';
}

function showResult(result: PlayerResult, saved: boolean, fresh: boolean, streak: number): void {
  finished = true;
  history.length = 0;
  // The puzzle is finished: there is no unfinished work to keep any more.
  saveProgress(puzzle, []);
  myResult = result;
  myCubes = result.cubes;
  resultSaved = saved;
  myStreak = saved ? Number(streak) || 0 : 0;
  confirmSheet.hidden = true;
  window.clearTimeout(hintTimer);
  showCountdown();

  const open = (): void => {
    document.body.classList.add('finished');
    showCells(result.kept);
    // Right after Done comes the finish moment. Coming back later is calm: straight to the board.
    if (fresh) openMoment(result);
    else openBoard();
  };
  if (!fresh || reduceMotion) {
    open();
    return;
  }
  // A short dip to dark, so playing clearly ends before the result appears.
  veil.classList.add('on');
  window.setTimeout(() => {
    open();
    veil.classList.remove('on');
  }, 620);
}

// ----- 1. The finish moment: "Continue" (the main button) and "Share" (the quiet one) -----

function openMoment(result: PlayerResult): void {
  document.body.classList.add('moment');
  setBigMedal(result.medal);
  byId('result-title').textContent = resultTitle(result);
  byId('result-line').textContent = result.cubes + ' cubes \u00b7 goal ' + result.goal;
  renderShare();
  resultSheet.hidden = false;
  // The picture ends exactly where the card begins, whatever the card's height is.
  makeRoom(resultSheet);
  // A tapped glass for every finish. Paper for every medal, most of it for gold, once, at the moment of finishing.
  playSound('finish', { gain: 0.7 });
  celebrate(result.medal);
  turning = true;
  lastTouch = performance.now();
  kick();
}

/** Leave the finish moment for the board. */
function leaveMoment(): void {
  if (!document.body.classList.contains('moment')) return;
  openBoard();
}
byId('moment-go').addEventListener('click', leaveMoment);
momentShare.addEventListener('click', openShare);

// ----- 2. The board -----

type Board = Extract<BoardResponse, { ok: true }>;
let board: Board | null = null;
let boardLoading = false;
/** True when the server answered, but could not give us the board. */
let boardRefused = false;
/** The strip of small pictures under the stand, one per player. */
const film = byId('board-rows');
const standBox = byId('stand');
const nextButton = byId('board-next') as HTMLButtonElement;
const perfectButton = byId('board-perfect') as HTMLButtonElement;

function openBoard(): void {
  const mine = myResult;
  if (!mine) return;
  document.body.classList.remove('moment');
  // Not 'board': that is the name of the board's own box, and its style rules must
  // never land on the whole page (they once kept the loading cover on top of everything).
  document.body.classList.add('on-board');
  resultSheet.hidden = true;
  turning = false;
  makeRoom(null);
  // The game's picture moves onto the stand of the board and stays there.
  standBox.append(canvas);
  byId('board-name').textContent = TITLE;
  // The shining trophy of the finish moment moves up here.
  byId('board-me').prepend(setBigMedal(mine.medal));
  byId('board-title').textContent = resultTitle(mine);
  setBoardLine('');
  renderShare();
  // "Delete my puzzle" (only its maker sees it) lives at the foot of the board from here on.
  byId('board-foot').append(unmakeButton);
  boardScreen.hidden = false;
  boardScreen.scrollTop = 0;
  // Until the board has arrived, my own sculpture stands there.
  if (standAt < 0 && !standsPerfect) standMine();
  resize();
  yaw = BASE_YAW;
  swayStart = 0;
  swaying = true;
  lastTouch = 0;
  kick();
  renderBoard();
  void loadBoard();
}

async function loadBoard(): Promise<void> {
  if (!resultSaved || boardLoading) return;
  boardLoading = true;
  // While the board is on its way my own sculpture stands on the stand; no line says "loading".
  if (!board) byId('board-place').hidden = true;
  try {
    const data = await ask<BoardResponse>('/api/board?day=' + dayNumber);
    boardRefused = !data.ok;
    if (data.ok) board = data;
  } catch {
    // No connection: the line below says so, and a tap tries again.
    boardRefused = false;
  }
  boardLoading = false;
  renderBoard();
}

/** The rows' small pictures are drawn a few at a time, so a long board never makes the page stutter. */
let picturesToDraw: { pic: HTMLCanvasElement; kept: readonly number[] }[] = [];
let drawingPictures = false;
function drawPictures(): void {
  if (drawingPictures) return;
  drawingPictures = true;
  const step = (): void => {
    for (let n = 0; n < 6 && picturesToDraw.length > 0; n++) {
      const next = picturesToDraw.shift();
      // A row that was replaced in the meantime needs no picture any more.
      if (!next || !next.pic.isConnected) continue;
      // A phone that cannot draw them: the rows stay as they were, without pictures.
      if (!drawSculpture(next.pic, size, next.kept, leavingShape, stoneMaterial.map)) next.pic.hidden = true;
    }
    if (picturesToDraw.length > 0) window.requestAnimationFrame(step);
    else drawingPictures = false;
  };
  window.requestAnimationFrame(step);
}

/** A name as it is shown: "u/name". A player whose name Reddit did not tell us is simply "a player". */
const shownName = (name: string): string => (name === 'a player' ? name : 'u/' + name);

function filmButton(row: BoardRow, index: number): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = row.me ? 'shot me' : 'shot';
  button.dataset.at = String(index);
  button.setAttribute('aria-label', (row.me ? 'You' : shownName(row.name)) + ', ' + ordinal(row.place) + ', ' + row.cubes + ' cubes');
  // A small picture of this player's sculpture.
  const pic = document.createElement('canvas');
  pic.className = 'shot-pic';
  button.appendChild(pic);
  picturesToDraw.push({ pic, kept: row.kept });
  const place = document.createElement('span');
  place.className = 'shot-place';
  place.textContent = String(row.place);
  button.appendChild(place);
  // My own picture says so in a word. The frame belongs to whoever stands on the stand.
  if (row.me) {
    const you = document.createElement('span');
    you.className = 'shot-you';
    you.textContent = 'You';
    button.appendChild(you);
  }
  button.addEventListener('click', () => {
    standRow(index);
    // If it was half out of the strip, bring it in.
    const left = button.offsetLeft - film.offsetLeft;
    if (left < film.scrollLeft) film.scrollTo({ left: Math.max(0, left - 10), behavior: 'smooth' });
    else if (left + button.offsetWidth > film.scrollLeft + film.clientWidth) {
      film.scrollTo({ left: left + button.offsetWidth - film.clientWidth + 10, behavior: 'smooth' });
    }
  });
  return button;
}

/**
 * The line under the headline: my cubes, the goal, and my place among everyone ("R1" of design
 * board v15: the place is read where the result is read, and the stand takes the freed height).
 */
function setBoardLine(place: string): void {
  const mine = myResult;
  const line = byId('board-line');
  line.textContent = mine ? mine.cubes + ' cubes \u00b7 goal ' + mine.goal : '';
  if (!place) return;
  const mark = document.createElement('b');
  mark.className = 'line-place';
  mark.textContent = place;
  line.append(' \u00b7 ', mark);
}

function renderBoard(): void {
  // The line above the stand now only speaks when something is wrong, or to a visitor.
  const place = byId('board-place');
  place.hidden = true;
  const b = board;
  byId('board-streak').hidden = !b;
  byId('more-head').hidden = !resultSaved;
  byId('board-more').hidden = !resultSaved;
  perfectButton.hidden = !b;
  film.hidden = !b;
  if (!resultSaved) {
    place.hidden = false;
    place.textContent = 'Log in to Reddit to save your result and join the board.';
    return;
  }
  if (!b) {
    // Either still loading, or the board did not arrive.
    if (!boardLoading) {
      place.hidden = false;
      place.textContent = boardRefused ? 'Could not load the board. Tap to try again.' : 'Lost the signal. Tap here to try again.';
    }
    return;
  }
  setBoardLine(b.players <= 1 ? (TODAY_WORD ? 'first today' : 'first to finish') : ordinal(b.place) + ' of ' + b.players);

  // Every row we were given, as a strip of small pictures. The best one stands on the stand first.
  film.replaceChildren();
  picturesToDraw = [];
  let last = 0;
  for (let index = 0; index < b.rows.length; index++) {
    const row = b.rows[index] as BoardRow;
    // A jump in the list (the top fifty, then the players around me) gets a small mark. Not a jump
    // in the places: equal cubes share one (E-130), so 1, 1, 1, 1, 5 has no gap.
    if (last > 0 && row.at > last + 1) {
      const gap = document.createElement('span');
      gap.className = 'shot-gap';
      gap.textContent = '\u00b7\u00b7\u00b7';
      film.appendChild(gap);
    }
    last = row.at;
    film.appendChild(filmButton(row, index));
  }
  drawPictures();
  if (standsPerfect) markFilm();
  else standRow(standAt >= 0 && standAt < b.rows.length ? standAt : 0);

  // On an older post, the line at the top right leads to the newer puzzle.
  const leads = pastPuzzle && !!b.newerUrl;
  nextButton.classList.toggle('go', leads);
  // If no newer post exists at all, the line would promise something that is not there.
  nextButton.hidden = pastPuzzle && !leads;
  if (leads) byId('result-next').textContent = 'is out \u203a';

  byId('perfect-sub').textContent = b.perfect + ' cubes';

  const running = b.streak > 0;
  byId('tile-streak').textContent = String(b.streak);
  byId('tile-streak').hidden = !running;
  // No streak: say how one starts. "new" for a player who had one before, so that the
  // "Longest" beside it does not read as a contradiction (the user, 28 Nov).
  byId('streak-word').textContent = running
    ? '-day streak'
    : b.bestStreak > 0
      ? "Finish today's block to start a new streak."
      : "Finish today's block to start a streak.";
  byId('streak-big').classList.toggle('empty', !running);
  // A milestone is named on the day it is reached: today's puzzle is finished and the streak stands at 7, 30 or 100.
  const reached = b.week[b.weekday] != null ? MILESTONES[b.streak] : undefined;
  byId('streak-note').textContent = reached ?? '';
  byId('streak-note').hidden = !reached;
  byId('tile-best').textContent = String(b.bestStreak);
  byId('tile-gold').textContent = String(b.gold);
  byId('streak-icon').classList.toggle('lit', b.streak > 0);
  renderWeek(b);
  // The community, offered once and never again after it was opened from here.
  const join = byId('board-join');
  join.hidden = !COMMUNITY || prefs.joined === true;
  byId('join-name').textContent = 'r/' + COMMUNITY;

  const more = byId('more-rows');
  more.replaceChildren();
  for (const p of b.more) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'line';
    const part = (cls: string, text: string): void => {
      const span = document.createElement('span');
      span.className = cls;
      span.textContent = text;
      button.appendChild(span);
    };
    part('line-main', p.label);
    part('line-sub', p.sub);
    part('line-go' + (p.played ? ' dim' : ''), p.played ? 'Played \u203a' : 'Play \u203a');
    button.addEventListener('click', () => navigateTo(p.url));
    more.appendChild(button);
  }
}

/** The community this post lives in, for the join line. Empty outside Reddit (a preview without it). */
const COMMUNITY = ((): string => {
  try {
    return context.subredditName || '';
  } catch {
    return '';
  }
})();

// The join line opens the community page; Reddit's own Join button is at its top. It is a separate,
// clear choice: nothing in the game waits for it, and nothing else happens on this tap.
byId('board-join').addEventListener('click', () => {
  savePrefs({ joined: true });
  byId('board-join').hidden = true;
  navigateTo('https://reddit.com/r/' + COMMUNITY);
});

/** A soft fade at the foot of the list while there are more rows below. */
nextButton.addEventListener('click', () => {
  if (nextButton.classList.contains('go') && board?.newerUrl) navigateTo(board.newerUrl);
});

/** The days a streak is worth a word. */
const MILESTONES: Record<number, string> = {
  7: 'A full week!',
  30: 'Thirty days in a row!',
  100: 'A hundred days in a row!',
};

/** A small cube seen from a corner: three flat faces. Drawn by us. */
function cubeFaces(cx: number, cy: number, r: number): string {
  const h = r * 1.08;
  const pts = (list: [number, number][]): string => list.map(([x, y]) => x + ',' + y).join(' ');
  return (
    '<polygon class="top" points="' + pts([[cx, cy - h], [cx + r, cy - h / 2], [cx, cy], [cx - r, cy - h / 2]]) + '"/>' +
    '<polygon class="left" points="' + pts([[cx - r, cy - h / 2], [cx, cy], [cx, cy + h], [cx - r, cy + h / 2]]) + '"/>' +
    '<polygon class="right" points="' + pts([[cx + r, cy - h / 2], [cx, cy], [cx, cy + h], [cx + r, cy + h / 2]]) + '"/>'
  );
}

/**
 * My week, Monday to Sunday: one colour, the same on every day of the week. A finished day is
 * a small marble stone, the same for every medal; an open day a small dot; today a ring.
 *
 * A pale path runs under all seven days ("C1" of design board v15). Where days in a row are
 * finished the path is dark and strong: that is the streak, something done day after day (the
 * user, 29 Nov). From the last finished day a dotted piece leads on to today: keep going.
 */
function renderWeek(b: Board): void {
  const step = 48;
  const x = (i: number): number => 24 + i * step;
  const y = 40;
  let svg = '<line class="path" x1="' + x(0) + '" y1="' + y + '" x2="' + x(6) + '" y2="' + y + '"/>';
  for (let i = 0; i < 6; i++) {
    if (b.week[i] == null) continue;
    if (b.week[i + 1] != null) {
      svg +=
        '<line class="link won" style="animation-delay:' + (420 + i * 110) + 'ms" x1="' +
        x(i) + '" y1="' + y + '" x2="' + x(i + 1) + '" y2="' + y + '"/>';
    } else if (i + 1 === b.weekday) {
      // Yesterday is done, today is still open: the path leads on to today's ring.
      svg += '<line class="link on" x1="' + (x(i) + 14) + '" y1="' + y + '" x2="' + (x(i + 1) - 9) + '" y2="' + y + '"/>';
    }
  }
  ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((letter, i) => {
    const won = b.week[i] != null;
    const now = i === b.weekday;
    // Today is written out, so nobody has to guess which place is today's (the user, 28 Nov).
    svg += '<text' + (now ? ' class="now"' : '') + ' x="' + x(i) + '" y="12" text-anchor="middle">' + (now ? 'Today' : letter) + '</text>';
    if (won) {
      svg += '<g class="cube won" style="animation-delay:' + (300 + i * 110) + 'ms">' + cubeFaces(x(i), y, 10.5) + '</g>';
    } else {
      svg += '<circle class="' + (now ? 'day-ring' : 'day-dot') + '" cx="' + x(i) + '" cy="' + y + '" r="' + (now ? 6 : 3.2) + '"/>';
    }
  });
  byId('board-week').innerHTML = '<svg viewBox="0 0 336 58" aria-hidden="true">' + svg + '</svg>';
}

// The line under my result doubles as "try again" when the board did not arrive.
byId('board-place').addEventListener('click', () => {
  if (!board) void loadBoard();
});

// ----- 3. The stand: one sculpture in its room, and under it everyone's, small -----

/** Which row of the board stands on the stand. -1: none of them (my own before the board arrives, or the Perfect cut). */
let standAt = -1;
/** True while the Perfect cut stands there. */
let standsPerfect = false;
/** The Perfect cut, once it has been fetched. */
let perfectCells: number[] | null = null;

const showBox = byId('show');
const plate = byId('plate');

/** Play a short one-time motion again, also when it has just played. */
function replay(box: HTMLElement, name: string): void {
  box.classList.remove(name);
  void box.offsetWidth;
  box.classList.add(name);
}

function setPlate(place: string, name: string, line: string, medal: Medal): void {
  byId('plate-place').textContent = place;
  byId('plate-name').textContent = name;
  byId('plate-line').textContent = line;
  setCup(byId('plate-cup'), medal);
  // The name plate comes in afresh: a small sign that someone else stands there now.
  replay(plate, 'arrive');
}

/** Frame whoever stands on the stand: one small picture, or the Perfect cut's own row. Never both. */
function markFilm(): void {
  for (const shot of film.querySelectorAll<HTMLElement>('.shot')) {
    shot.classList.toggle('on', !standsPerfect && Number(shot.dataset.at) === standAt);
  }
  perfectButton.classList.toggle('on', standsPerfect);
}

/** Put one player's sculpture on the stand. */
function standRow(index: number): void {
  const row = board?.rows[index];
  if (!row) return;
  standAt = index;
  standsPerfect = false;
  showCells(row.kept);
  setPlate(ordinal(row.place), row.me ? 'You' : shownName(row.name), row.cubes + ' cubes', row.medal);
  markFilm();
}

/** My own sculpture: before the board has arrived, and for a visitor, who has no board. */
function standMine(): void {
  const mine = myResult;
  if (!mine) return;
  standAt = -1;
  standsPerfect = false;
  showCells(mine.kept);
  setPlate('', 'You', mine.cubes + ' cubes', mine.medal);
  markFilm();
}

// Nothing is drawn while the stand is scrolled out of sight.
if ('IntersectionObserver' in window) {
  new IntersectionObserver((entries) => {
    standSeen = entries.some((e) => e.isIntersecting);
    if (standSeen) kick();
  }).observe(standBox);
}

perfectButton.addEventListener('click', () => {
  void (async () => {
    const go = byId('perfect-go');
    if (!perfectCells) {
      perfectButton.disabled = true;
      go.textContent = '\u2026';
      try {
        const best = await ask<BestResponse>('/api/best?day=' + dayNumber);
        if (best.ok) perfectCells = best.kept;
      } catch {
        // No connection: said below.
      }
      perfectButton.disabled = false;
      go.textContent = 'See \u203a';
      if (!perfectCells) {
        go.textContent = 'No signal';
        window.setTimeout(() => (go.textContent = 'See \u203a'), 2200);
        return;
      }
    }
    // The Perfect cut goes on the stand, and the board rolls up so that it is in view.
    standAt = -1;
    standsPerfect = true;
    showCells(perfectCells);
    setPlate('', 'Perfect cut', perfectCells.length + ' cubes \u00b7 the fewest known', 'gold');
    markFilm();
    // A dark ring beats twice around the big picture and its name plate, once the board has rolled
    // up to it: without a sign, a player cannot tell that the stand now shows the Perfect cut. Not
    // around the small pictures: those are the players (the user, 28 Nov, "A2" of board v13).
    const far = boardScreen.scrollTop > 30;
    boardScreen.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    window.setTimeout(() => replay(showBox, 'hail'), far && !reduceMotion ? 380 : 0);
  })();
});

// ----- Share: one separate, clearly labelled step. Nothing is posted without it. -----

const shareSheet = byId('share');
const shareYes = byId('share-yes') as HTMLButtonElement;
const SHARE_NOTE = "Goes in this post's comments, with your name.";
let shareTimer = 0;

/** Take a shared result back: the comment is removed and the button is "Share" again. */
async function unshare(): Promise<void> {
  shareButton.disabled = true;
  shareButton.classList.remove('sure');
  shareButton.textContent = 'Removing\u2026';
  try {
    const data = await ask<ShareResponse>('/api/unshare', { day: dayNumber });
    if (data.ok) alreadyShared = false;
  } catch {
    // No connection: it stays shared, and the player can try again.
  }
  shareButton.disabled = false;
  renderShare();
}

shareButton.addEventListener('click', () => {
  if (!myResult) return;
  if (alreadyShared) {
    // The first tap only asks. The second tap, within five seconds, removes the comment.
    if (shareButton.classList.contains('sure')) {
      window.clearTimeout(shareTimer);
      void unshare();
      return;
    }
    shareButton.classList.add('sure');
    shareButton.textContent = 'Remove?';
    shareTimer = window.setTimeout(() => {
      shareButton.classList.remove('sure');
      renderShare();
    }, 5000);
    return;
  }
  openShare();
});

/** The share question: the exact words first. Nothing is posted until "Share" is tapped there. */
function openShare(): void {
  if (!myResult) return;
  // The stars only mean "bold" on Reddit, so they are left out here.
  byId('share-text').textContent = shareText(myResult, play.day === null ? 0 : myStreak).replace(/\*\*/g, '');
  byId('share-note').textContent = SHARE_NOTE;
  // At least as tall as the finish card underneath, so the card does not peek out above it.
  shareSheet.style.minHeight = resultSheet.offsetHeight + 'px';
  shareSheet.hidden = false;
}
byId('share-no').addEventListener('click', () => {
  shareSheet.hidden = true;
});
shareYes.addEventListener('click', () => {
  void (async () => {
    shareYes.disabled = true;
    shareYes.textContent = 'Sharing\u2026';
    try {
      const data = await ask<ShareResponse>('/api/share', { day: dayNumber });
      if (data.ok) {
        alreadyShared = true;
        shareSheet.hidden = true;
        renderShare();
        // Shared from the finish moment: that was the choice, so move on.
        leaveMoment();
      } else {
        byId('share-note').textContent = data.message || 'Could not share. Try again.';
      }
    } catch {
      byId('share-note').textContent = 'Lost the signal. Nothing was shared. Try again.';
    } finally {
      shareYes.disabled = false;
      shareYes.textContent = 'Share';
    }
  })();
});

function showCountdown(): void {
  const dayMs = 24 * 60 * 60 * 1000;
  const left = dayMs - ((Date.now() - FIRST_DAY_UTC) % dayMs);
  const hours = Math.floor(left / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  if (play.day !== null && play.day < dayNumberAt(Date.now())) {
    // This is an older post: the next puzzle is not coming, it is already there.
    // It is only shown once the board knows that a newer post really exists.
    byId('next-label').textContent = 'A newer puzzle';
    byId('result-next').textContent = 'is out';
    byId('board-next').hidden = true;
    return;
  }
  // On a puzzle made by a player, the one that is coming is the next daily puzzle.
  if (play.day === null) byId('next-label').textContent = 'Next daily puzzle in';
  byId('result-next').textContent = (hours > 0 ? hours + ' h ' : '') + minutes + ' min';
  window.setTimeout(showCountdown, 30_000);
}

// ----- Celebration: for a Perfect cut, paper bursts like small firecrackers -----

/** One colour from each room of the week, and gold: the deep tones by day, the light walls by night. */
const paperColors = (): string[] => [...ROOMS.map((r) => (night ? r.wallLeft : r.deep)), named('--gold'), named('--gold')];

/**
 * A short buzz in the hand, where the phone lets a page do that. Android phones
 * do. iPhones give pages no way to buzz; flipping a small unseen switch makes a
 * soft tick on newer ones, and does nothing at all on the others.
 */
function buzz(ms: number): void {
  try {
    if (typeof navigator.vibrate === 'function' && navigator.vibrate(ms)) return;
  } catch {
    // Not allowed here: try the other way.
  }
  try {
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.display = 'none';
    const tick = document.createElement('input');
    tick.type = 'checkbox';
    tick.setAttribute('switch', '');
    label.appendChild(tick);
    document.head.appendChild(label);
    label.click();
    label.remove();
  } catch {
    // No buzz on this phone. The paper still flies.
  }
}

type Paper = {
  /** Where its pop goes off, and when (milliseconds after the start). */
  x0: number;
  y0: number;
  at: number;
  /** The speed it leaves with, in screen points per second. */
  vx: number;
  vy: number;
  w: number;
  h: number;
  turn: number;
  turnSpeed: number;
  /** Paper flips over as it flies, so it flashes thin and wide. */
  flip: number;
  flipSpeed: number;
  color: string;
  /** How long it is seen, in seconds. */
  life: number;
};

/** The air slows the paper down quickly; then it sinks. */
const PAPER_DRAG = 2.4;
const PAPER_FALL = 190;

/** A colour by its name in theme.css, as the page wears it right now (day or night). */
const named = (name: string): string => window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const metalPaper = (metal: 'silver' | 'bronze'): string[] => {
  const tone = (part: string): string => named('--medal-' + metal + part);
  return night
    ? [tone(''), tone('-light'), tone('-deep'), tone(''), named('--room')]
    : [tone('-deep'), tone(''), tone('-ink'), tone('-deep'), named('--room-deep')];
};

type Pop = { x: number; y: number; at: number; count: number; push: number };
type Party = {
  pops: Pop[];
  colors: () => string[];
  /** The ring of light that opens where a pop goes off. */
  ring: () => string;
  /** Only gold has a firecracker. The smaller medals' paper flies without a bang. */
  bang: boolean;
};

/**
 * Every medal has its moment, and more means better (a player, 6 Dec, E-108: a silver one cube
 * from perfect felt like nothing at all). Bronze: one small burst in bronze tones. Silver: two
 * small bursts in silver tones, and the glass is tapped a second time, a little higher. Gold:
 * four bursts in the colours of all the week's rooms, the last one the biggest, each with a
 * firecracker. A finish without a medal stays quiet. Gold must stay clearly the biggest.
 */
const PARTY: Record<Exclude<Medal, 'none'>, Party> = {
  gold: {
    // Left, right, then higher up, and the biggest one last: around the sculpture, above the card.
    pops: [
      { x: 0.24, y: 0.3, at: 250, count: 34, push: 1 },
      { x: 0.78, y: 0.22, at: 560, count: 34, push: 1 },
      { x: 0.36, y: 0.14, at: 900, count: 36, push: 1.05 },
      { x: 0.6, y: 0.2, at: 1300, count: 52, push: 1.3 },
    ],
    colors: paperColors,
    ring: () => named('--gold'),
    bang: true,
  },
  silver: {
    pops: [
      { x: 0.27, y: 0.27, at: 280, count: 20, push: 0.8 },
      { x: 0.74, y: 0.21, at: 640, count: 22, push: 0.85 },
    ],
    // The medal's own tones, and now and then a piece in the colour of the day's room.
    // The darker tones by day and the lighter ones by night, so the paper shows on either page.
    colors: () => metalPaper('silver'),
    ring: () => named('--medal-silver-deep'),
    bang: false,
  },
  bronze: {
    pops: [{ x: 0.5, y: 0.22, at: 300, count: 22, push: 0.8 }],
    colors: () => metalPaper('bronze'),
    ring: () => named('--medal-bronze-deep'),
    bang: false,
  },
};

function celebrate(medal: Medal): void {
  if (medal === 'none') return;
  const party = PARTY[medal];
  // Silver: the glass of every finish is tapped once more, a little higher ("ting-ting").
  if (medal === 'silver') playSound('finish', { gain: 0.5, rate: 1.26, wait: 0.3 });
  if (reduceMotion) {
    // No paper for people who asked for less motion: a buzz in the hand, and gold's one bang.
    buzz(medal === 'gold' ? 30 : 18);
    if (party.bang) playSound('gold', { gain: 0.5, wait: 0.25 });
    return;
  }
  const paper = byId('confetti') as HTMLCanvasElement;
  const g = paper.getContext('2d');
  if (!g) return;
  const ratio = Math.min(window.devicePixelRatio, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  paper.width = Math.round(w * ratio);
  paper.height = Math.round(h * ratio);
  paper.hidden = false;

  const colors = party.colors();
  const ring = party.ring();
  const pops = party.pops.map((p) => ({
    ...p,
    x: (p.x + (Math.random() - 0.5) * 0.08) * w,
    y: (p.y + (Math.random() - 0.5) * 0.06) * h,
    heard: false,
  }));

  const pieces: Paper[] = [];
  pops.forEach((pop, n) => {
    for (let i = 0; i < pop.count; i++) {
      const angle = Math.random() * Math.PI * 2;
      // Most pieces fly far and a few stay near, so a burst looks full and not like a ring.
      const speed = (120 + Math.random() * 330) * pop.push * (Math.random() < 0.25 ? 0.5 : 1);
      pieces.push({
        x0: pop.x,
        y0: pop.y,
        at: pop.at,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        w: 5 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        turn: Math.random() * Math.PI * 2,
        turnSpeed: (Math.random() - 0.5) * 9,
        flip: Math.random() * Math.PI * 2,
        flipSpeed: 5 + Math.random() * 7,
        color: colors[(i + n) % colors.length] || ring,
        life: 1.5 + Math.random() * 0.9,
      });
    }
  });

  const began = performance.now();
  const step = (now: number): void => {
    const ms = now - began;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    let busy = false;
    for (const pop of pops) {
      const t = ms - pop.at;
      if (t < 0) {
        busy = true;
        continue;
      }
      if (!pop.heard) {
        pop.heard = true;
        buzz(pop.push > 1.2 ? 40 : pop.push < 1 ? 18 : 22);
        if (party.bang) playSound('gold', { gain: pop.push > 1.2 ? 0.6 : 0.4, rate: vary(0.12) });
      }
      // The pop itself: a ring of light that opens and is gone in a blink.
      if (t < 260) {
        busy = true;
        const k = t / 260;
        g.globalAlpha = (1 - k) * 0.7;
        g.strokeStyle = ring;
        g.lineWidth = 3 * (1 - k) + 0.5;
        g.beginPath();
        g.arc(pop.x, pop.y, 6 + 46 * pop.push * Math.sqrt(k), 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
      }
    }
    for (const p of pieces) {
      const t = (ms - p.at) / 1000;
      if (t < 0 || t > p.life) continue;
      busy = true;
      const reach = (1 - Math.exp(-PAPER_DRAG * t)) / PAPER_DRAG;
      const age = t / p.life;
      g.save();
      g.globalAlpha = age < 0.6 ? 1 : Math.max(0, 1 - (age - 0.6) / 0.4);
      g.translate(p.x0 + p.vx * reach, p.y0 + p.vy * reach + PAPER_FALL * t * t * 0.5);
      g.rotate(p.turn + t * p.turnSpeed);
      g.scale(1, Math.cos(p.flip + t * p.flipSpeed));
      g.fillStyle = p.color;
      g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      g.restore();
    }
    if (busy) requestAnimationFrame(step);
    else paper.hidden = true;
  };
  requestAnimationFrame(step);
}

// ----- "Delete my puzzle": only for the maker of a player-made puzzle -----

const unmakeButton = byId('unmake') as HTMLButtonElement;
let unmakeTimer = 0;
unmakeButton.addEventListener('click', () => {
  // The first tap only asks. The second tap, within five seconds, deletes.
  if (!unmakeButton.classList.contains('sure')) {
    unmakeButton.classList.add('sure');
    unmakeButton.textContent = 'Delete for everyone?';
    unmakeTimer = window.setTimeout(() => {
      unmakeButton.classList.remove('sure');
      unmakeButton.textContent = 'Delete my puzzle';
    }, 5000);
    return;
  }
  window.clearTimeout(unmakeTimer);
  unmakeButton.disabled = true;
  unmakeButton.textContent = 'Deleting\u2026';
  void (async () => {
    try {
      const data = await ask<UnmakeResponse>('/api/unmake', {});
      if (data.ok) {
        // The post is gone. Cover the page, so nothing more can be done here.
        document.body.replaceChildren();
        const gone = document.createElement('p');
        gone.className = 'gone-note';
        gone.textContent = 'Your puzzle is deleted. You can close this.';
        document.body.appendChild(gone);
        return;
      }
      unmakeButton.textContent = data.message || 'Could not delete. Try again.';
    } catch {
      unmakeButton.textContent = 'Lost the signal. Try again.';
    }
    unmakeButton.classList.remove('sure');
    unmakeButton.disabled = false;
    // The reason stays for a moment, then the button says again what it does.
    unmakeTimer = window.setTimeout(() => {
      unmakeButton.textContent = 'Delete my puzzle';
    }, 4000);
  })();
});

// ----- How to play and the settings: two sheets over a dimmed screen -----

const dim = byId('dim');
const howSheet = byId('how');
const settingsSheet = byId('settings');

function closeSheets(): void {
  dim.hidden = true;
  howSheet.hidden = true;
  settingsSheet.hidden = true;
}
function openSheet(sheet: HTMLElement): void {
  closeSheets();
  hideNudge();
  dim.hidden = false;
  sheet.hidden = false;
}
byId('how-open').addEventListener('click', () => openSheet(howSheet));
byId('how-close').addEventListener('click', closeSheets);
byId('settings-open').addEventListener('click', () => openSheet(settingsSheet));
byId('settings-open-board').addEventListener('click', () => openSheet(settingsSheet));
byId('settings-close').addEventListener('click', closeSheets);
dim.addEventListener('click', closeSheets);

/** Show the settings as they are now, and make the page follow them. */
function applyPrefs(): void {
  reduceMotion = prefs.motion ? prefs.motion === 'less' : phoneAsksForLess;
  document.body.classList.toggle('calm', reduceMotion);
  byId('set-motion').setAttribute('aria-checked', String(reduceMotion));
  byId('set-nudges').setAttribute('aria-checked', String(prefs.nudges !== false));
  byId('set-sound').setAttribute('aria-checked', String(prefs.sound === true));
  byId('sound-toggle').setAttribute('aria-pressed', String(prefs.sound === true));
  byId('sound-toggle').setAttribute('aria-label', prefs.sound === true ? 'Sound is on' : 'Sound is off');
  setSound(prefs.sound === true);
  for (const button of byId('set-gallery').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.gallery === (prefs.gallery ?? 'auto')));
  }
  if (nightNow() !== night) repaintRoom();
}

/** Settings that arrived from the server: they win over what this phone remembered. */
function takePrefs(fromServer: Prefs): void {
  prefs = mergePrefs(prefs, fromServer);
  try {
    window.localStorage.setItem(PREFS_STORE, JSON.stringify(prefs));
  } catch {
    // No storage: fine.
  }
  applyPrefs();
}

/** The player changed a setting: follow it at once, and keep it. */
function savePrefs(change: Prefs): void {
  takePrefs(change);
  void ask<PrefsResponse>('/api/prefs', change, 8000).catch(() => undefined);
}

byId('set-motion').addEventListener('click', () => savePrefs({ motion: reduceMotion ? 'full' : 'less' }));
byId('set-gallery').addEventListener('click', (e) => {
  const choice = (e.target as HTMLElement).closest('button')?.dataset.gallery;
  if (choice === 'auto' || choice === 'day' || choice === 'night') savePrefs({ gallery: choice });
});
// Sound: the speaker beside the gear, and the same switch in the settings.
for (const id of ['sound-toggle', 'set-sound']) {
  byId(id).addEventListener('click', () => {
    const next = prefs.sound !== true;
    // No knock when it goes on: a chip heard while no cube was chipped reads as a mistake
    // (a player, 5 Dec, E-106). The button's own drawing says "on"; the next chip is heard.
    savePrefs({ sound: next });
  });
}
byId('set-nudges').addEventListener('click', () => {
  const on = prefs.nudges !== false;
  savePrefs({ nudges: !on });
  if (on) hideNudge();
});
applyPrefs();

// ----- A gentle nudge when the player waits -----
//
// A small bar offers a nudge in two moments: at the start, when the block is
// there and nothing at all has been touched for a few seconds, and later, when
// nothing has been chipped for a while. Tapping it makes one cube glow that can
// safely be chipped. It shows a possible move, never the answer, so the
// leaderboard stays fair. Someone who has never chipped a cube gets that glow
// at the start without being asked, so the first tap teaches the game.

const nudgeBar = byId('nudge');
/** When the player last chipped, undid, or was refused. */
let lastMove = performance.now();
let nudgesOffered = 0;
let nudgeRefused = false;
let startHelpGiven = false;
let nudgeTimer = 0;
/** False while the loading screen still covers the game: nobody can be "waiting" yet. */
let playable = false;
const NUDGE_WAIT_MS = 22000;
const NUDGE_STAY_MS = 10000;
const START_HELP_MS = 6000;
const NUDGE_MOST = 3;

function hideNudge(): void {
  window.clearTimeout(nudgeTimer);
  nudgeBar.hidden = true;
}

/** The cube that can be chipped and is nearest to the eye, or -1 if nothing can go. */
function cubeToNudge(): number {
  let best = -1;
  let nearest = Infinity;
  const at = new THREE.Vector3();
  sculpture.forEach((on, i) => {
    if (!on || checkRemove(puzzle, sculpture, i) !== 'ok') return;
    at.set(gap + (i % size) + 0.5, Math.floor(i / (size * size)) + 0.5, gap + (Math.floor(i / size) % size) + 0.5);
    const far = at.distanceToSquared(camera.position);
    if (far < nearest) {
      nearest = far;
      best = i;
    }
  });
  return best;
}

function glowOne(): boolean {
  const cell = cubeToNudge();
  if (cell < 0) return false;
  nudgeCell = cell;
  nudgeStart = performance.now();
  kick();
  return true;
}

byId('nudge-yes').addEventListener('click', () => {
  hideNudge();
  lastMove = performance.now();
  if (glowOne()) say('This one can go.', false, 'good');
  else say('Nothing more can go. Tap Done, or Undo to try another way.', true);
});
byId('nudge-no').addEventListener('click', () => {
  // Not wanted in this game: do not offer again.
  nudgeRefused = true;
  hideNudge();
});

/** Put the bar on screen, worded for the start of a puzzle or for being stuck later. */
function offerNudge(atStart: boolean): void {
  byId('nudge-ask').textContent = atStart ? 'Not sure where to start?' : 'Stuck?';
  byId('nudge-do').textContent = atStart ? 'Show me a cube' : 'Get a nudge';
  nudgesOffered++;
  nudgeBar.hidden = false;
  nudgeTimer = window.setTimeout(hideNudge, NUDGE_STAY_MS);
  // Wait the full time again before the next offer.
  lastMove = performance.now();
}

window.setInterval(() => {
  if (!playable || finished || prefs.nudges === false || press || document.hidden) return;
  if (!confirmSheet.hidden || !dim.hidden) return;
  const now = performance.now();
  const still = Math.min(now - lastMove, now - lastTouch);
  // The start of a puzzle: the block is there and nothing at all has been touched for a few seconds.
  if (!startHelpGiven && history.length === 0 && still > START_HELP_MS) {
    startHelpGiven = true;
    // Someone who has never chipped a cube: one cube glows by itself. Everyone else is asked first.
    if (!prefs.met) glowOne();
    else if (!nudgeRefused && anyRemovable(puzzle, sculpture)) offerNudge(true);
    return;
  }
  if (!nudgeBar.hidden || nudgeRefused || nudgesOffered >= NUDGE_MOST || nudgeCell >= 0) return;
  if (now - lastMove > NUDGE_WAIT_MS && now - lastTouch > 4000 && anyRemovable(puzzle, sculpture)) offerNudge(false);
}, 1000);

/**
 * Ask the server about this day: the goal right now, and whether I already
 * finished. With a bad connection it tries a few more times in the background.
 */
async function loadToday(attempt = 0): Promise<void> {
  try {
    const data = await ask<TodayResponse>('/api/today?day=' + dayNumber, undefined, 8000);
    if (typeof data.goal !== 'number') throw new Error('no answer');
    loggedIn = data.loggedIn !== false;
    if (data.prefs) takePrefs(data.prefs);
    unmakeButton.hidden = !data.mine;
    alreadyShared = data.shared === true;
    if (data.goal < bestKnown) {
      bestKnown = data.goal;
      bestLabel.textContent = String(bestKnown);
    }
    if (data.result && !finished) {
      showResult(data.result, true, false, data.streak);
    }
  } catch {
    // No connection: the puzzle can still be played, and Finish will say if saving
    // fails. Meanwhile keep asking quietly, in case this player already finished.
    if (attempt < 3 && !finished) {
      window.setTimeout(() => void loadToday(attempt + 1), 3000 * (attempt + 1));
    }
  }
}

placeShadowCells();
rebuildBlock();
paintShadows();
window.addEventListener('resize', resize);
resize();
coverProgress(80);
// The first picture is drawn. Keep the cover a moment longer, until the server has
// said whether this player already finished, so the first thing they see is the
// right one. Never longer than two and a half seconds.
void Promise.race([loadToday(), new Promise((r) => window.setTimeout(r, 2500))]).then(() => {
  // The cover waits for the falling stones to land, then fades. Only then can the game be seen.
  liftCover(() => {
    playable = true;
    // "Waiting" starts now, not while the loading screen was up.
    lastMove = performance.now();
    lastTouch = lastMove;
    if (resumed && !finished) say('Welcome back. Your sculpture is as you left it.', false, 'good');
    // The game can be played now. (Not the same as a player starting: that is the first chip.)
    trackReady();
  });
});
