// The feed card and icon ideas on design board v5, as real 3D scenes: real marble,
// one lamp, soft shadows, the day's real puzzle. Bundled into one plain script with
//   npx rolldown tools/design/feedcards.src.js -f iife -o ../design/feedcards.js
// (run in play-umbra/). The board must first load design/tex/marble021_512.js.
//
// One hidden 3D drawer paints every picture on the page in turn, so the page
// never runs out of 3D pictures however many cards it shows.
//
// On the board:
//   <canvas data-card="still | chip | build | lesson" data-state="..."> a feed card picture
//   <img data-icon="corner | stone | small | corner-night">              an icon idea
//   window.umbraCards.replay(canvas)                                      plays an idea again

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { puzzleForDay } from '../../src/shared/daily.ts';
import { checkRemove, fullBlock, parseShadow } from '../../src/shared/puzzle.ts';
import { quickCarve } from '../../src/shared/carver.ts';
import { NIGHT_FLOOR, FLOOR, nightRoom, roomFor, STUDIO } from '../../src/shared/rooms.ts';

const S = 0.962;
const proto = new RoundedBoxGeometry(S, S, S, 3, 0.065);
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (p) => p * p * (3 - 2 * p);
const TOUCH = new THREE.Color(0xf2c46b);
const REFUSE = new THREE.Color(0xd9705a);

let marble = null;
function marbleTexture(onReady) {
  if (marble) return marble;
  const img = new Image();
  marble = new THREE.Texture(img);
  marble.colorSpace = THREE.SRGBColorSpace;
  marble.wrapS = marble.wrapT = THREE.RepeatWrapping;
  img.onload = () => {
    marble.needsUpdate = true;
    onReady();
  };
  img.src = window.UMBRA_MARBLE;
  return marble;
}

// ----- The one 3D drawer -----
const drawer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
drawer.shadowMap.enabled = true;
drawer.shadowMap.type = THREE.VSMShadowMap;
drawer.outputColorSpace = THREE.SRGBColorSpace;
const ratio = Math.min(window.devicePixelRatio || 1, 2);

/** A stone with its own piece of the marble. */
function stone(material) {
  const g = proto.clone();
  const uv = g.attributes.uv, n = g.attributes.normal;
  const ou = rnd(), ov = rnd();
  for (let i = 0; i < uv.count; i++) {
    let side = 0, best = -2;
    AXES.forEach((a, k) => {
      const d = n.getX(i) * a[0] + n.getY(i) * a[1] + n.getZ(i) * a[2];
      if (d > best) { best = d; side = k; }
    });
    uv.setXY(i, uv.getX(i) * 0.3 + ou + side * 0.137, uv.getY(i) * 0.3 + ov + side * 0.071);
  }
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * A room in a corner: two painted walls with the puzzle's two shadows on them,
 * a floor, a lamp, and the sculpture. Logic (x, y, z) with z up becomes (x, z, y) here.
 */
function room(opts) {
  const { puzzle, cells, look, night = false, gap = 1.1, walls = true } = opts;
  const size = puzzle.size;
  const scene = new THREE.Scene();
  const span = size + gap + 0.9;
  const H = size + 0.6;
  const sky = new THREE.HemisphereLight(0xffffff, night ? 0x6b5a48 : 0xcfc4ba, night ? 1.0 : 1.3);
  const lamp = new THREE.DirectionalLight(night ? 0xffe2b8 : 0xfff3e2, night ? 3.0 : 2.6);
  const middle = new THREE.Vector3(gap + size / 2, size / 2, gap + size / 2);
  lamp.position.copy(middle).add(new THREE.Vector3(3.4, 11, 5.4).multiplyScalar(size / 4 + 0.4));
  lamp.target.position.copy(middle);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  Object.assign(lamp.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 0.5, far: 60 });
  lamp.shadow.radius = 5;
  lamp.shadow.blurSamples = 16;
  lamp.shadow.bias = -0.0006;
  scene.add(sky, lamp, lamp.target);

  // Walls and floor show their paint exactly, as in the game; a see-through layer on the floor catches the stones' shadows.
  const paint = (color) => new THREE.MeshBasicMaterial({ color });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(span, span), paint(night ? NIGHT_FLOOR : FLOOR));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(span / 2, 0, span / 2);
  scene.add(floor);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(span, span), new THREE.ShadowMaterial({ color: night ? 0x1d140d : 0x4b5246, opacity: night ? 0.45 : 0.3 }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.set(span / 2, 0.003, span / 2);
  catcher.receiveShadow = true;
  scene.add(catcher);
  if (walls) {
    const back = new THREE.Mesh(new THREE.PlaneGeometry(span, H), paint(look.wallRight));
    back.position.set(span / 2, H / 2, 0);
    back.receiveShadow = true;
    const side = new THREE.Mesh(new THREE.PlaneGeometry(span, H), paint(look.wallLeft));
    side.rotation.y = Math.PI / 2;
    side.position.set(0, H / 2, span / 2);
    side.receiveShadow = true;
    scene.add(back, side);
    // The two shadows, painted on: a deeper tone of the wall.
    const deep = paint(look.deep);
    const cell = new THREE.PlaneGeometry(1, 1);
    for (let z = 0; z < size; z++)
      for (let i = 0; i < size; i++) {
        if (puzzle.front[z][i]) {
          const m = new THREE.Mesh(cell, deep);
          m.position.set(gap + i + 0.5, z + 0.5, 0.004);
          m.receiveShadow = true;
          scene.add(m);
        }
        if (puzzle.side[z][i]) {
          const m = new THREE.Mesh(cell, deep);
          m.rotation.y = Math.PI / 2;
          m.position.set(0.004, z + 0.5, gap + i + 0.5);
          m.receiveShadow = true;
          scene.add(m);
        }
      }
  }

  const material = new THREE.MeshStandardMaterial({ map: marbleTexture(redrawAll), roughness: 0.5 });
  const stones = new Map();
  const home = new Map();
  cells.forEach((on, c) => {
    if (!on) return;
    const x = c % size, y = Math.floor(c / size) % size, z = Math.floor(c / (size * size));
    const m = stone(material);
    m.position.set(gap + x + 0.5, z + 0.5, gap + y + 0.5);
    home.set(c, m.position.clone());
    stones.set(c, m);
    scene.add(m);
  });

  const camera = new THREE.PerspectiveCamera(opts.fov ?? 26, 1, 0.5, 200);
  const aim = opts.aim ?? new THREE.Vector3(span * 0.42, H * 0.42, span * 0.42);
  const dir = opts.dir ?? new THREE.Vector3(1, 0.86, 1);
  camera.position.copy(aim).add(dir.clone().normalize().multiplyScalar(opts.distance ?? span * 3.45));
  camera.lookAt(aim);
  return { scene, camera, stones, home, material, size, gap, lamp, puzzle, cells };
}

/** Which cube a viewer sees best: the one nearest the camera that the rule allows (or refuses). */
function nearest(r, wanted) {
  let best = -1, far = Infinity;
  for (const [c, m] of r.stones) {
    if (checkRemove(r.puzzle, r.cells, c) !== wanted) continue;
    const d = m.position.distanceToSquared(r.camera.position);
    if (d < far) { far = d; best = c; }
  }
  return best;
}

/** Chips a few allowed cubes off, for "half carved". */
function partly(puzzle, count) {
  const cells = fullBlock(puzzle);
  const order = [...cells.keys()].sort((a, b) => b - a);
  let n = 0;
  for (const c of order) {
    if (n >= count) break;
    if (cells[c] && checkRemove(puzzle, cells, c) === 'ok') { cells[c] = false; n++; }
  }
  return cells;
}

function finishedCells(puzzle) {
  const best = quickCarve(puzzle, 400);
  const cells = new Array(puzzle.size ** 3).fill(false);
  for (const c of best.cells) cells[c] = true;
  return cells;
}

// ----- The ideas -----
const DAY = 2; // Wednesday: dusty blue, "Cup & Goblet"
const daily = (day) => puzzleForDay(day).puzzle;

/** Every picture on the page: what to draw, how, and for how long it moves. */
const pictures = [];

function lookFor(state, night) {
  const day = state === 'player' ? null : state === 'older' ? DAY - 1 : DAY;
  const base = day === null ? STUDIO : roomFor(day);
  return { day, look: night ? nightRoom(base) : base };
}

function cardScene(idea, state, night) {
  const { day, look } = lookFor(state, night);
  const puzzle = day === null ? daily(9) : daily(day);
  let cells = fullBlock(puzzle);
  if (state === 'progress') cells = partly(puzzle, 6);
  if (state === 'done' || state === 'done-night') cells = finishedCells(puzzle);
  const r = room({ puzzle, cells, look, night });
  r.idea = idea;
  if (idea === 'chip') {
    r.target = nearest(r, 'ok');
    const m = r.stones.get(r.target);
    m.material = r.material.clone();
    r.crumbs = [0, 1, 2, 3, 4, 5].map(() => {
      const c = stone(r.material);
      c.castShadow = false;
      c.visible = false;
      r.scene.add(c);
      return c;
    });
    r.length = 3.2;
  }
  if (idea === 'build') {
    r.order = [...r.stones.keys()].sort((a, b) => a - b);
    r.length = 0.5 + r.order.length * 0.055 + 1.2;
  }
  return r;
}

/** The little lesson: a tiny 2-wide block. One cube can go, another is needed by a shadow. */
function lessonScene(night) {
  const puzzle = { size: 2, front: parseShadow(['#.', '##']), side: parseShadow(['##', '##']) };
  const look = night ? nightRoom(roomFor(DAY)) : roomFor(DAY);
  const r = room({ puzzle, cells: fullBlock(puzzle), look, night, gap: 0.8, fov: 24 });
  r.idea = 'lesson';
  r.good = nearest(r, 'ok');
  r.bad = nearest(r, 'breaks-shadow');
  for (const c of [r.good, r.bad]) r.stones.get(c).material = r.material.clone();
  r.length = 4.6;
  return r;
}

/** Moves the pieces of an idea to where they are `t` seconds after it starts. */
function pose(r, t, card) {
  if (r.idea === 'chip') {
    const m = r.stones.get(r.target);
    const home = r.home.get(r.target);
    const warm = clamp((t - 0.6) / 0.25);
    const fly = clamp((t - 1.0) / 0.55);
    m.material.color.copy(new THREE.Color(0xffffff)).lerp(TOUCH, warm * (1 - fly * 0.7));
    m.visible = fly < 1;
    const away = new THREE.Vector3(1, 0, 1).normalize();
    m.position.copy(home).addScaledVector(away, fly * 1.6).setY(home.y + fly * 1.4 - fly * fly * 1.9);
    m.rotation.set(fly * 2.2, fly * 1.4, 0);
    m.scale.setScalar(Math.max(0.001, 1 - fly * fly));
    r.crumbs.forEach((c, i) => {
      const p = clamp((t - 1.0) / 0.6);
      c.visible = p > 0 && p < 1;
      const a = i * 1.05 + 0.4;
      c.position.set(home.x + Math.cos(a) * p * 1.2, Math.max(0.05, home.y + p * 0.9 - p * p * 2.2), home.z + Math.sin(a) * p * 1.2);
      c.scale.setScalar(0.12 * (1 - p));
      c.rotation.set(p * 6, p * 4, 0);
    });
    card.caption(t < 0.5 ? '' : t < 2.4 ? 'Tap. Chip. Keep both shadows.' : '');
  }
  if (r.idea === 'build') {
    r.order.forEach((c, k) => {
      const m = r.stones.get(c);
      const home = r.home.get(c);
      const start = 0.4 + k * 0.055;
      const p = clamp((t - start) / 0.38);
      m.visible = t >= start;
      const drop = 1 - p;
      const bounce = p < 1 ? 0 : 0;
      m.position.set(home.x, home.y + drop * drop * 4 + bounce, home.z);
    });
    card.caption(t > r.length - 1 ? '' : '');
  }
  if (r.idea === 'lesson') {
    const good = r.stones.get(r.good), bad = r.stones.get(r.bad);
    const gHome = r.home.get(r.good), bHome = r.home.get(r.bad);
    // The finger: comes in, taps the good cube, then the one a shadow needs.
    const toGood = clamp((t - 0.3) / 0.6), toBad = clamp((t - 2.2) / 0.6);
    const at = gHome.clone().lerp(bHome, ease(toBad));
    card.finger(at, r.camera, t > 0.25 && t < 3.9, (t > 0.95 && t < 1.15) || (t > 2.85 && t < 3.05), toGood);
    const warm = clamp((t - 0.95) / 0.2), fly = clamp((t - 1.2) / 0.5);
    good.material.color.set(0xffffff).lerp(TOUCH, warm * (1 - fly));
    good.visible = fly < 1;
    good.position.copy(gHome).add(new THREE.Vector3(fly * 1.2, fly * 0.9 - fly * fly * 1.4, fly * 1.2));
    good.scale.setScalar(Math.max(0.001, 1 - fly * fly));
    const no = clamp((t - 2.85) / 0.9);
    bad.material.color.set(0xffffff).lerp(REFUSE, no > 0 && no < 1 ? Math.sin(no * Math.PI) : 0);
    const shake = no > 0 && no < 1 ? Math.sin(no * Math.PI * 4) * 0.08 * (1 - no) : 0;
    bad.position.copy(bHome).add(new THREE.Vector3(shake, 0, -shake));
    card.caption(t < 0.9 ? 'Tap a cube to chip it.' : t < 2.7 ? 'It comes off.' : t < 4.0 ? 'Not this one: a shadow needs it.' : 'Fewest cubes wins.');
  }
}

// ----- Painting the pictures -----
function paint(p, t) {
  const w = p.canvas.clientWidth, h = p.canvas.clientHeight;
  if (!w || !h) return;
  if (p.canvas.width !== Math.round(w * ratio)) {
    p.canvas.width = Math.round(w * ratio);
    p.canvas.height = Math.round(h * ratio);
  }
  drawer.setPixelRatio(ratio);
  drawer.setSize(w, h, false);
  p.r.camera.aspect = w / h;
  p.r.camera.updateProjectionMatrix();
  pose(p.r, t, p.card);
  drawer.render(p.r.scene, p.r.camera);
  const g = p.canvas.getContext('2d');
  g.clearRect(0, 0, p.canvas.width, p.canvas.height);
  g.drawImage(drawer.domElement, 0, 0, p.canvas.width, p.canvas.height);
}

function redrawAll() {
  for (const p of pictures) p.dirty = true;
  for (const img of document.querySelectorAll('img[data-icon]')) drawIcon(img);
}

function cardHelpers(canvas) {
  const box = canvas.parentElement;
  const cap = box.querySelector('.cap');
  const dot = box.querySelector('.finger');
  return {
    caption(text) {
      if (cap && cap.textContent !== text) cap.textContent = text;
    },
    finger(at, camera, show, pressed) {
      if (!dot) return;
      const v = at.clone().project(camera);
      dot.style.opacity = show ? 1 : 0;
      dot.style.left = ((v.x + 1) / 2) * canvas.clientWidth + 'px';
      dot.style.top = ((1 - v.y) / 2) * canvas.clientHeight + 'px';
      dot.style.transform = 'translate(-30%, -20%) scale(' + (pressed ? 0.82 : 1) + ')';
    },
  };
}

// ----- Icons: drawn once, square -----
function iconScene(kind) {
  const night = kind === 'corner-night';
  if (kind === 'stone') {
    const puzzle = { size: 1, front: [[true]], side: [[true]] };
    const look = roomFor(0);
    const r = room({ puzzle, cells: [true], look, walls: false, gap: 0.6, fov: 22, aim: new THREE.Vector3(1.1, 0.4, 1.1), distance: 9 });
    r.lamp.position.set(-2.5, 2.4, -0.8);
    r.lamp.target.position.set(1.1, 0, 1.1);
    r.scene.background = new THREE.Color(look.wallLeft);
    r.scene.children.find((o) => o.isMesh && o.geometry.type === 'PlaneGeometry').material.color.set(look.wallLeft);
    return r;
  }
  const puzzle = kind === 'small' ? { size: 2, front: parseShadow(['#.', '##']), side: parseShadow(['.#', '##']) } : daily(7);
  let cells = fullBlock(puzzle);
  if (kind === 'small') {
    cells = cells.slice();
  }
  const look = night ? nightRoom(roomFor(0)) : roomFor(0);
  const r = room({ puzzle, cells, look, night, gap: kind === 'small' ? 0.6 : 0.8, fov: 24 });
  if (kind !== 'small') {
    // One corner chipped: the top cube nearest the viewer hangs in the air, just broken off.
    const c = nearest(r, 'ok');
    const m = r.stones.get(c);
    m.position.add(new THREE.Vector3(0.55, 0.75, 0.55));
    m.rotation.set(0.35, 0.5, -0.2);
    m.scale.setScalar(0.92);
  }
  return r;
}

function drawIcon(img) {
  const r = iconScene(img.dataset.icon);
  // An icon is a full square: the room's own colour behind everything, no see-through corners.
  if (!r.scene.background) r.scene.background = new THREE.Color(img.dataset.icon === 'corner-night' ? '#1c242b' : '#f7f5f0');
  const sizePx = 512;
  drawer.setPixelRatio(1);
  drawer.setSize(sizePx, sizePx, false);
  r.camera.aspect = 1;
  r.camera.updateProjectionMatrix();
  drawer.render(r.scene, r.camera);
  const url = drawer.domElement.toDataURL('image/png');
  for (const same of document.querySelectorAll('img[data-icon="' + img.dataset.icon + '"]')) same.src = url;
}

function start() {
  for (const canvas of document.querySelectorAll('canvas[data-card]')) {
    const idea = canvas.dataset.card;
    const state = canvas.dataset.state || 'new';
    const night = canvas.dataset.night === '1';
    const r = idea === 'lesson' ? lessonScene(night) : cardScene(idea, state, night);
    pictures.push({ canvas, r, card: cardHelpers(canvas), began: -1, seen: false, dirty: true });
  }
  const watch = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const p = pictures.find((x) => x.canvas === e.target);
      if (!p) continue;
      p.seen = e.isIntersecting;
      // An idea plays once each time it comes into view.
      if (p.seen && p.r.length && p.began < 0) p.began = performance.now();
    }
  }, { threshold: 0.5 });
  for (const p of pictures) watch.observe(p.canvas);
  const done = new Set();
  for (const img of document.querySelectorAll('img[data-icon]')) {
    if (done.has(img.dataset.icon)) continue;
    done.add(img.dataset.icon);
    drawIcon(img);
  }
  const frame = (now) => {
    for (const p of pictures) {
      // Out of sight: drawn once at rest, so a quick scroll never meets an empty card.
      if (!p.seen) {
        if (p.dirty) { paint(p, 99); p.dirty = false; }
        continue;
      }
      const moving = p.r.length && p.began >= 0;
      const t = moving ? (now - p.began) / 1000 : 99;
      if (moving && t > p.r.length + 0.2) p.began = -2; // finished: stays on its last picture
      if (moving || p.dirty) {
        paint(p, moving ? t : 99);
        p.dirty = false;
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

window.umbraCards = {
  replay(canvas) {
    const p = pictures.find((x) => x.canvas === canvas);
    if (p) p.began = performance.now();
  },
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
