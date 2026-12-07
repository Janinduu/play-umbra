// Design board v10: ideas for the leaderboard. Real sculptures in real light, small and turning.
// Bundled into one plain script for the board with
//   npx rolldown tools/design/boardideas.src.js -f iife -o ../design/boardideas.js
// (run in play-umbra/). The board must first load design/tex/marble021_512.js (the marble photo).
//
// It makes eight different, rule-abiding sculptures of one real daily puzzle (the one of Mon 30 Nov),
// as eight pretend players would leave them, and offers the board page:
//   window.umbraBoard.players            who they are: place, name, cubes, medal
//   window.umbraBoard.thumb(canvas, i)   a small still picture, exactly as the game's rows draw it
//   window.umbraBoard.turn(canvas, get)  a turning sculpture; get() says whose (may change any time)
//   window.umbraBoard.title              the puzzle's name

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { puzzleForDay, shadowNames } from '../../src/shared/daily.ts';
import { checkRemove, fullBlock } from '../../src/shared/puzzle.ts';
import { FLOOR, roomFor } from '../../src/shared/rooms.ts';

// The stones as in the game (look "F"): keep in step with "The marble block" in src/client/game.ts.
const S = 0.996;
const EDGE = 0.045;
const proto = new RoundedBoxGeometry(S, S, S, 3, EDGE);
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const DAY = 14; // Mon 30 Nov 2026, "Umbra #15"
const { puzzle, info } = puzzleForDay(DAY);
const size = puzzle.size;

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Chip at random, by the real rules, down to about `target` cubes: one way a player might end. */
function carveTo(target) {
  const s = fullBlock(puzzle);
  let cubes = s.filter(Boolean).length;
  while (cubes > target) {
    const can = [];
    s.forEach((on, i) => { if (on && checkRemove(puzzle, s, i) === 'ok') can.push(i); });
    if (can.length === 0) break;
    s[can[Math.floor(rnd() * can.length)]] = false;
    cubes--;
  }
  return s.flatMap((on, i) => (on ? [i] : []));
}

const NAMES = ['stone_owl', 'marble_fox', 'quiet_carver', 'lamp_lit', 'You', 'chip_and_dust', 'tall_shadow', 'greywacke'];
const made = NAMES.map((name, k) => {
  // A few tries each, keeping the one nearest to what this player is meant to reach.
  const want = info.goal + [0, 1, 1, 2, 3, 4, 5, 7][k];
  let best = null;
  for (let t = 0; t < 14; t++) {
    const kept = carveTo(want);
    if (!best || Math.abs(kept.length - want) < Math.abs(best.length - want)) best = kept;
    if (best.length === want) break;
  }
  return { name, kept: best, cubes: best.length };
}).sort((a, b) => a.cubes - b.cubes);
const medalFor = (cubes) => (cubes <= info.goal ? 'gold' : cubes === info.goal + 1 ? 'silver' : cubes === info.goal + 2 ? 'bronze' : 'none');
const players = made.map((p, i) => ({ ...p, place: i + 1, medal: medalFor(p.cubes), me: p.name === 'You' }));

// ----- The marble -----
let marble = null;
const waiting = [];
function marbleTexture() {
  if (marble) return marble;
  const img = new Image();
  marble = new THREE.Texture(img);
  marble.colorSpace = THREE.SRGBColorSpace;
  marble.wrapS = marble.wrapT = THREE.RepeatWrapping;
  img.onload = () => {
    marble.needsUpdate = true;
    for (const again of waiting) again();
  };
  img.src = window.UMBRA_MARBLE;
  return marble;
}
const material = new THREE.MeshStandardMaterial({ map: marbleTexture(), roughness: 0.5 });

/** A stone with its own piece of the marble. */
function stone() {
  const g = proto.clone();
  const uv = g.attributes.uv, n = g.attributes.normal;
  const ou = rnd(), ov = rnd();
  for (let i = 0; i < uv.count; i++) {
    let side = 0, best = -2;
    AXES.forEach((a, k) => { const d = n.getX(i) * a[0] + n.getY(i) * a[1] + n.getZ(i) * a[2]; if (d > best) { best = d; side = k; } });
    uv.setXY(i, uv.getX(i) * 0.3 + ou + side * 0.137, uv.getY(i) * 0.3 + ov + side * 0.071);
  }
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** One player's sculpture, standing with the middle of its block over the middle of the floor. */
function sculpture(kept) {
  const group = new THREE.Group();
  for (const c of kept) {
    const x = c % size, y = Math.floor(c / size) % size, z = Math.floor(c / (size * size));
    const m = stone();
    m.position.set(x + 0.5 - size / 2, z + 0.5, y + 0.5 - size / 2);
    group.add(m);
  }
  return group;
}
const groups = players.map((p) => sculpture(p.kept));

// ----- One hidden 3D drawer paints every picture -----
const drawer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
drawer.setPixelRatio(1);
drawer.setClearColor(0x000000, 0);
drawer.shadowMap.enabled = true;
drawer.shadowMap.type = THREE.PCFSoftShadowMap;

// Small still pictures: lit and framed exactly as src/client/thumb.ts does it.
const thumbScene = new THREE.Scene();
thumbScene.add(new THREE.HemisphereLight(0xffffff, 0x8f867a, 0.55));
const thumbLamp = new THREE.DirectionalLight(0xfff3e2, 2.9);
thumbLamp.position.set(3.4, 11, 5.4);
thumbScene.add(thumbLamp);
const reach = size * 0.78;
const thumbCamera = new THREE.OrthographicCamera(-reach, reach, reach, -reach, 0.1, 100);
thumbCamera.position.set(0, size / 2, 0).add(new THREE.Vector3(1, 0.72, 1).normalize().multiplyScalar(30));
thumbCamera.lookAt(0, size / 2, 0);

function thumb(canvas, i) {
  const paint = () => {
    const px = 132;
    drawer.setSize(px, px, false);
    const g = groups[i];
    g.rotation.y = 0;
    thumbScene.add(g);
    drawer.shadowMap.enabled = false;
    drawer.render(thumbScene, thumbCamera);
    drawer.shadowMap.enabled = true;
    thumbScene.remove(g);
    canvas.width = px;
    canvas.height = px;
    canvas.getContext('2d').drawImage(drawer.domElement, 0, 0);
  };
  paint();
  waiting.push(paint);
}

// Turning sculptures: the game's own light, a soft shadow on the stand, once round in 14 seconds
// (faster than the game's 50, so the turning shows on a board).
const turnScene = new THREE.Scene();
turnScene.add(new THREE.HemisphereLight(0xffffff, 0xcfc4ba, 1.15));
const lamp = new THREE.DirectionalLight(0xfff3e2, 2.7);
lamp.position.set(3.4, 11, 5.4).multiplyScalar(size / 4);
lamp.castShadow = true;
lamp.shadow.mapSize.set(1024, 1024);
Object.assign(lamp.shadow.camera, { left: -size * 1.6, right: size * 1.6, top: size * 1.6, bottom: -size * 1.6, near: 0.5, far: 60 });
lamp.shadow.radius = 5;
lamp.shadow.bias = -0.0006;
turnScene.add(lamp);
const floor = new THREE.Mesh(new THREE.CircleGeometry(size * 1.5, 48), new THREE.ShadowMaterial({ color: 0x4b5246, opacity: 0.28 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = 0.002;
floor.receiveShadow = true;
turnScene.add(floor);
const turnCamera = new THREE.PerspectiveCamera(24, 1, 0.5, 200);

// The room: the corner the block stands in, with the puzzle's two shadows painted on its walls, as in
// the game. With it, anyone can see that a sculpture really does cast both shadows (the user, 28 Nov).
// Walls and floor are flat paint in the day's colours and can only be seen from inside the room.
const GAP = 1.1;
const look = roomFor(DAY);
const room = new THREE.Group();
{
  const paint = (color) => new THREE.MeshBasicMaterial({ color });
  const from = -(size / 2 + GAP), to = size / 2 + 0.9, span = to - from, mid = (from + to) / 2, high = size + 0.6;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(span, span), paint(FLOOR));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(mid, 0, mid);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(span, high), paint(look.wallRight));
  back.position.set(mid, high / 2, from);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(span, high), paint(look.wallLeft));
  side.rotation.y = Math.PI / 2;
  side.position.set(from, high / 2, mid);
  room.add(ground, back, side);
  const deep = paint(look.deep);
  const cell = new THREE.PlaneGeometry(1, 1);
  for (let z = 0; z < size; z++)
    for (let i = 0; i < size; i++) {
      if (puzzle.front[z][i]) {
        const m = new THREE.Mesh(cell, deep);
        m.position.set(i + 0.5 - size / 2, z + 0.5, from + 0.004);
        room.add(m);
      }
      if (puzzle.side[z][i]) {
        const m = new THREE.Mesh(cell, deep);
        m.rotation.y = Math.PI / 2;
        m.position.set(from + 0.004, z + 0.5, i + 0.5 - size / 2);
        room.add(m);
      }
    }
}
const roomFloorShadow = new THREE.Mesh(new THREE.PlaneGeometry(size + GAP + 0.9, size + GAP + 0.9), new THREE.ShadowMaterial({ color: 0x4b5246, opacity: 0.28 }));
roomFloorShadow.rotation.x = -Math.PI / 2;
roomFloorShadow.position.set((0.9 - GAP) / 2, 0.003, (0.9 - GAP) / 2);
roomFloorShadow.receiveShadow = true;
room.add(roomFloorShadow);
/** Room and sculpture sway together, so both walls stay in view. */
const pivot = new THREE.Group();
turnScene.add(pivot);

const turning = [];
/** `how.room`: show the sculpture in its room with the two wall shadows, swaying gently instead of turning right round. */
function turn(canvas, get, how = {}) {
  turning.push({ canvas, get, room: !!how.room });
}

function frame(now) {
  for (const t of turning) {
    const r = t.canvas.getBoundingClientRect();
    if (r.width < 2 || r.bottom < 0 || r.top > window.innerHeight) continue;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(r.width * ratio), h = Math.round(r.height * ratio);
    const i = t.get();
    if (i < 0 || i >= groups.length) continue;
    const g = groups[i];
    drawer.setSize(w, h, false);
    turnCamera.aspect = w / h;
    if (t.room) {
      // Seen as in the game: into the corner, both walls in view. A slow sway, a quarter turn in all.
      const span = size + GAP + 0.9;
      turnCamera.position.set(-0.1, size * 0.5, -0.1).add(new THREE.Vector3(1, 0.8, 1).normalize().multiplyScalar(span * 3.3));
      turnCamera.lookAt(-0.1, size * 0.42, -0.1);
      turnCamera.updateProjectionMatrix();
      floor.visible = false;
      g.rotation.y = 0;
      pivot.add(room, g);
      pivot.rotation.y = Math.sin(now / 2600) * 0.38;
      drawer.render(turnScene, turnCamera);
      pivot.remove(room, g);
      floor.visible = true;
    } else {
      turnCamera.position.set(0, size * 0.46, 0).add(new THREE.Vector3(1, 0.62, 1).normalize().multiplyScalar(size * 4.6));
      turnCamera.lookAt(0, size * 0.44, 0);
      turnCamera.updateProjectionMatrix();
      g.rotation.y = (now / 14000) * Math.PI * 2;
      turnScene.add(g);
      drawer.render(turnScene, turnCamera);
      turnScene.remove(g);
    }
    if (t.canvas.width !== w || t.canvas.height !== h) { t.canvas.width = w; t.canvas.height = h; }
    const pen = t.canvas.getContext('2d');
    pen.clearRect(0, 0, w, h);
    pen.drawImage(drawer.domElement, 0, 0);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.umbraBoard = {
  players: players.map(({ place, name, cubes, medal, me }) => ({ place, name, cubes, medal, me })),
  goal: info.goal,
  title: 'Umbra #' + (DAY + 1) + ' · ' + shadowNames(DAY),
  accent: look.accent,
  thumb,
  turn,
};
