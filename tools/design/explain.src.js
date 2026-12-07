// "Umbra in three slides": a short explainer the user can send to someone who has never seen the
// game. Real stones in real light, the real rules, playing by itself. Bundled into one plain
// script and put inside a single page by tools/design/make-explainer.cjs (how to run it is
// written at its top). The page must first set window.UMBRA_MARBLE (the marble photo).
//
// On the page:
//   <canvas data-scene="carve">           a block is chipped down to the fewest cubes, again and again
//   <canvas data-scene="shadow">          a cube a shadow needs refuses; the square it guards lights up
//   <canvas data-scene="piece">           a cube that holds a part refuses; the part drifts off and comes back
//   <canvas data-scene="show" data-who="0|1|2">  three different finished sculptures of the same block
//   window.umbraExplain.info              numbers and names for the page's words
//   window.umbraExplain.onCount(fn)       called with the number of cubes standing in the "carve" scene

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { puzzleForDay, shadowNames } from '../../src/shared/daily.ts';
import { castShadows, checkRemove, fullBlock, looseAfterRemove } from '../../src/shared/puzzle.ts';
import { quickCarve } from '../../src/shared/carver.ts';
import { FLOOR, roomFor } from '../../src/shared/rooms.ts';

// The stones as in the game (look "F"): keep in step with "The marble block" in src/client/game.ts.
const S = 0.996;
const EDGE = 0.045;
const proto = new RoundedBoxGeometry(S, S, S, 3, EDGE);
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// A puzzle of an earlier day (Tue 17 Nov, "Umbra #2"), so the slides give away nothing of today's.
const DAY = 1;
const { puzzle, info } = puzzleForDay(DAY);
const size = puzzle.size;
const look = roomFor(DAY);

let seed = 23;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const cells = (s) => s.flatMap((on, i) => (on ? [i] : []));

// ----- The games the slides play -----

/** The best sculpture our own search finds, and an order of chips that leads to it by the rules. */
const best = new Set(quickCarve(puzzle, 400).cells);
function orderTo(keep) {
  const s = fullBlock(puzzle);
  const order = [];
  for (;;) {
    const can = cells(s).filter((c) => !keep.has(c) && checkRemove(puzzle, s, c) === 'ok');
    if (can.length === 0) break;
    // Chip from the top down and from the outside in, as a person would.
    can.sort((a, b) => Math.floor(b / (size * size)) - Math.floor(a / (size * size)) || a - b);
    const c = can[Math.floor(rnd() * Math.min(3, can.length))];
    s[c] = false;
    order.push(c);
  }
  return { order, end: cells(s) };
}
const game = orderTo(best);

/** One way a player might end: chip at random, by the rules, until nothing more can go. */
function randomEnd() {
  const s = fullBlock(puzzle);
  for (;;) {
    const can = cells(s).filter((c) => checkRemove(puzzle, s, c) === 'ok');
    if (can.length === 0) break;
    s[can[Math.floor(rnd() * can.length)]] = false;
  }
  return cells(s);
}
const others = [];
for (let t = 0; t < 60 && others.length < 2; t++) {
  const end = randomEnd();
  const same = (a, b) => a.length === b.length && a.every((c, i) => c === b[i]);
  if (end.length > game.end.length && !others.some((o) => same(o, end))) others.push(end);
}
others.sort((a, b) => a.length - b.length);
const medalFor = (n) => (n <= info.goal ? 'gold' : n === info.goal + 1 ? 'silver' : n === info.goal + 2 ? 'bronze' : 'none');
const shows = [game.end, ...others].map((kept, i) => ({ kept, cubes: kept.length, medal: medalFor(kept.length), name: ['You', 'u/stone_owl', 'u/marble_fox'][i] }));

/** A moment of the game where a tap is refused for the wanted reason, with what the rules say about it. */
function findRefusal(why) {
  const s = fullBlock(puzzle);
  let found = null;
  const tryState = () => {
    for (const c of cells(s)) {
      if (checkRemove(puzzle, s, c) !== why) continue;
      if (why === 'breaks-shadow') {
        const before = castShadows(size, s);
        const t = s.slice();
        t[c] = false;
        const after = castShadows(size, t);
        const lost = [];
        for (let z = 0; z < size; z++)
          for (let i = 0; i < size; i++) {
            if (puzzle.front[z][i] && before.front[z][i] && !after.front[z][i]) lost.push({ wall: 'front', z, i });
            if (puzzle.side[z][i] && before.side[z][i] && !after.side[z][i]) lost.push({ wall: 'side', z, i });
          }
        // Best to show: a cube high up, guarding one square.
        const worth = Math.floor(c / (size * size)) * 2 - lost.length;
        if (lost.length > 0 && (!found || worth > found.worth)) found = { cell: c, lost, state: cells(s), worth };
      } else {
        const loose = looseAfterRemove(size, s, c);
        // Best to show: a small part, clearly apart from the rest.
        const worth = -Math.abs(loose.length - 2);
        if (loose.length > 0 && loose.length <= 4 && (!found || worth > found.worth)) found = { cell: c, loose, state: cells(s), worth };
      }
    }
  };
  // Look at the whole block first, then after each chip of the game.
  tryState();
  for (const c of game.order) {
    if (found && why === 'breaks-shadow' && game.order.indexOf(c) > 3) break;
    s[c] = false;
    tryState();
  }
  return found;
}
const shadowCase = findRefusal('breaks-shadow');
const pieceCase = findRefusal('falls-apart');

// ----- The marble -----
let marble = null;
function marbleTexture() {
  if (marble) return marble;
  const img = new Image();
  marble = new THREE.Texture(img);
  marble.colorSpace = THREE.SRGBColorSpace;
  marble.wrapS = marble.wrapT = THREE.RepeatWrapping;
  img.onload = () => {
    marble.needsUpdate = true;
  };
  img.src = window.UMBRA_MARBLE;
  return marble;
}
const material = new THREE.MeshStandardMaterial({ map: marbleTexture(), roughness: 0.5 });
/** The part that would come loose wears a cool tone while it drifts, as in the game. */
const looseMaterial = new THREE.MeshStandardMaterial({ map: marbleTexture(), roughness: 0.5, color: 0x9db3c8 });

/** A stone with its own piece of the marble. */
function stone(cell) {
  const g = proto.clone();
  const uv = g.attributes.uv, n = g.attributes.normal;
  const ou = rnd(), ov = rnd();
  for (let i = 0; i < uv.count; i++) {
    let side = 0, top = -2;
    AXES.forEach((a, k) => { const d = n.getX(i) * a[0] + n.getY(i) * a[1] + n.getZ(i) * a[2]; if (d > top) { top = d; side = k; } });
    uv.setXY(i, uv.getX(i) * 0.3 + ou + side * 0.137, uv.getY(i) * 0.3 + ov + side * 0.071);
  }
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  m.position.copy(place(cell));
  m.userData.home = m.position.clone();
  return m;
}
/** Where a cube stands: the block's middle is over the middle of the floor. */
function place(cell) {
  const x = cell % size, y = Math.floor(cell / size) % size, z = Math.floor(cell / (size * size));
  return new THREE.Vector3(x + 0.5 - size / 2, z + 0.5, y + 0.5 - size / 2);
}

// ----- The room: the corner the block stands in, with the two shadows painted on its walls -----
const GAP = 1.1;
const FROM = -(size / 2 + GAP);
function room() {
  const g = new THREE.Group();
  const paint = (color) => new THREE.MeshBasicMaterial({ color });
  const to = size / 2 + 0.9, span = to - FROM, mid = (FROM + to) / 2, high = size + 0.6;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(span, span), paint(FLOOR));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(mid, 0, mid);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(span, high), paint(look.wallRight));
  back.position.set(mid, high / 2, FROM);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(span, high), paint(look.wallLeft));
  side.rotation.y = Math.PI / 2;
  side.position.set(FROM, high / 2, mid);
  g.add(ground, back, side);
  const deep = paint(look.deep);
  for (let z = 0; z < size; z++)
    for (let i = 0; i < size; i++) {
      if (puzzle.front[z][i]) g.add(wallCell('front', z, i, deep, 0.004));
      if (puzzle.side[z][i]) g.add(wallCell('side', z, i, deep, 0.004));
    }
  const lampShadow = new THREE.Mesh(new THREE.PlaneGeometry(span, span), new THREE.ShadowMaterial({ color: 0x4b5246, opacity: 0.28 }));
  lampShadow.rotation.x = -Math.PI / 2;
  lampShadow.position.set(mid, 0.003, mid);
  lampShadow.receiveShadow = true;
  g.add(lampShadow);
  return g;
}
const cellShape = new THREE.PlaneGeometry(1, 1);
/** One square of a wall: of the front shadow (on the right wall) or of the side shadow (on the left wall). */
function wallCell(wall, z, i, mat, lift) {
  const m = new THREE.Mesh(cellShape, mat);
  if (wall === 'front') m.position.set(i + 0.5 - size / 2, z + 0.5, FROM + lift);
  else {
    m.rotation.y = Math.PI / 2;
    m.position.set(FROM + lift, z + 0.5, i + 0.5 - size / 2);
  }
  return m;
}

/** The mark of a finger: a pale ring that always faces the eye and shows through the stone. */
function tapRing() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false }));
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.335, 40), new THREE.MeshBasicMaterial({ color: 0x25282a, transparent: true, opacity: 0.55, depthTest: false }));
  ring.renderOrder = 10;
  rim.renderOrder = 10;
  g.add(ring, rim);
  g.visible = false;
  return g;
}

// ----- One drawer paints every picture on the page -----
const drawer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
drawer.setPixelRatio(1);
drawer.setClearColor(0x000000, 0);
drawer.shadowMap.enabled = true;
drawer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc4ba, 1.15));
const lamp = new THREE.DirectionalLight(0xfff3e2, 2.7);
lamp.position.set(3.4, 11, 5.4).multiplyScalar(size / 4);
lamp.castShadow = true;
lamp.shadow.mapSize.set(1024, 1024);
Object.assign(lamp.shadow.camera, { left: -size * 1.6, right: size * 1.6, top: size * 1.6, bottom: -size * 1.6, near: 0.5, far: 60 });
lamp.shadow.radius = 5;
lamp.shadow.bias = -0.0006;
scene.add(lamp);
const camera = new THREE.PerspectiveCamera(24, 1, 0.5, 200);
const ease = (p) => p * p * (3 - 2 * p);
const clamp = (v) => Math.min(1, Math.max(0, v));

/** What every scene has: a turning stand with the room, the stones of one state, and a finger ring. */
function stage(state, sway) {
  const pivot = new THREE.Group();
  const stones = new Map();
  for (const c of state) {
    const m = stone(c);
    stones.set(c, m);
    pivot.add(m);
  }
  const ring = tapRing();
  pivot.add(room(), ring);
  return { pivot, stones, ring, sway };
}
/** Put the finger ring on a cube, on its side towards the eye. */
function ringOn(st, cell, strength) {
  st.ring.visible = strength > 0.02;
  if (!st.ring.visible) return;
  st.ring.position.copy(place(cell));
  st.ring.scale.setScalar(0.7 + 0.5 * strength);
  st.ring.children.forEach((m) => (m.material.opacity = (m === st.ring.children[0] ? 0.95 : 0.55) * strength));
}

const counters = [];
const scenes = {
  /** The whole game in a few seconds: chip after chip, down to the fewest cubes. */
  carve() {
    const st = stage(cells(fullBlock(puzzle)), 0.3);
    const START = 1500, STEP = 620, HOLD = 3600;
    const total = START + game.order.length * STEP + HOLD;
    let shown = -1;
    return {
      st,
      update(now) {
        const t = now % total;
        let standing = st.stones.size;
        game.order.forEach((c, k) => {
          const at = START + k * STEP;
          const m = st.stones.get(c);
          const p = clamp((t - at) / 260);
          // The stone hops and is gone.
          m.visible = p < 1;
          m.scale.setScalar(1 - ease(p) * 0.85);
          m.position.copy(m.userData.home).add(new THREE.Vector3(0, ease(p) * 0.35, 0));
          if (p >= 1) standing--;
        });
        const k = Math.floor((t - START + 240) / STEP);
        const into = (t - START + 240) % STEP;
        if (t > START - 240 && k >= 0 && k < game.order.length) ringOn(st, game.order[k], into < 240 ? into / 240 : clamp(1 - (into - 240) / 160));
        else st.ring.visible = false;
        if (standing !== shown) {
          shown = standing;
          for (const fn of counters) fn(standing, standing === game.end.length);
        }
      },
    };
  },
  /** Rule one: a cube that a shadow needs stays. The square it guards lights up. */
  shadow() {
    const st = stage(shadowCase.state, 0.16);
    const warm = new THREE.MeshBasicMaterial({ color: 0xf2c46b, transparent: true, opacity: 0 });
    for (const l of shadowCase.lost) st.pivot.add(wallCell(l.wall, l.z, l.i, warm, 0.008));
    const m = st.stones.get(shadowCase.cell);
    return {
      st,
      update(now) {
        const t = now % 3600;
        ringOn(st, shadowCase.cell, t < 700 ? clamp(t / 240) * clamp((700 - t) / 200) : 0);
        // The cube shakes its head, and the square of shadow it guards glows.
        const shake = t > 380 && t < 900 ? Math.sin((t - 380) / 26) * 0.07 * (1 - (t - 380) / 520) : 0;
        m.position.copy(m.userData.home).add(new THREE.Vector3(shake, 0, -shake));
        warm.opacity = t > 380 && t < 2600 ? clamp((t - 380) / 200) * clamp((2600 - t) / 500) * (0.75 + 0.25 * Math.sin(t / 130)) : 0;
      },
    };
  },
  /** Rule two: a cube that holds a part stays. The part drifts off to show it, and comes back. */
  piece() {
    const st = stage(pieceCase.state, 0.16);
    const m = st.stones.get(pieceCase.cell);
    const loose = pieceCase.loose.map((c) => st.stones.get(c));
    const from = place(pieceCase.cell);
    const mid = pieceCase.loose.reduce((v, c) => v.add(place(c)), new THREE.Vector3()).multiplyScalar(1 / pieceCase.loose.length);
    const away = mid.sub(from).normalize().multiplyScalar(0.62);
    return {
      st,
      update(now) {
        const t = now % 3800;
        ringOn(st, pieceCase.cell, t < 700 ? clamp(t / 240) * clamp((700 - t) / 200) : 0);
        // The tapped cube starts to leave, then thinks better of it.
        const lift = t > 380 && t < 2500 ? ease(clamp((t - 380) / 260)) * ease(clamp((2500 - t) / 420)) : 0;
        m.position.copy(m.userData.home).add(new THREE.Vector3(0, lift * 0.16, 0));
        m.scale.setScalar(1 - lift * 0.1);
        const drift = t > 520 && t < 2700 ? ease(clamp((t - 520) / 420)) * ease(clamp((2700 - t) / 520)) : 0;
        for (const l of loose) {
          l.position.copy(l.userData.home).addScaledVector(away, drift);
          l.material = drift > 0.04 ? looseMaterial : material;
        }
      },
    };
  },
  /** A finished sculpture, gently swaying. */
  show(canvas) {
    const who = shows[Number(canvas.dataset.who) || 0] || shows[0];
    return { st: stage(who.kept, 0.38), update() {} };
  },
};

const views = [];
for (const canvas of document.querySelectorAll('canvas[data-scene]')) {
  const make = scenes[canvas.dataset.scene];
  if (make) views.push({ canvas, ...make(canvas), seen: true });
}
if ('IntersectionObserver' in window) {
  const watch = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const v = views.find((x) => x.canvas === e.target);
      if (v) v.seen = e.isIntersecting;
    }
  });
  for (const v of views) watch.observe(v.canvas);
}

function frame(now) {
  for (const v of views) {
    if (!v.seen) continue;
    const r = v.canvas.getBoundingClientRect();
    if (r.width < 2) continue;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(r.width * ratio), h = Math.round(r.height * ratio);
    v.update(now);
    drawer.setSize(w, h, false);
    camera.aspect = w / h;
    // Seen as in the game: into the corner, both walls in view.
    const span = size + GAP + 0.9;
    camera.position.set(-0.1, size * 0.5, -0.1).add(new THREE.Vector3(1, 0.8, 1).normalize().multiplyScalar(span * (w / h < 1 ? 3.9 : 3.3)));
    camera.lookAt(-0.1, size * 0.42, -0.1);
    camera.updateProjectionMatrix();
    v.st.pivot.rotation.y = Math.sin(now / 2600) * v.st.sway;
    scene.add(v.st.pivot);
    scene.updateMatrixWorld(true);
    if (v.st.ring.visible) {
      // The ring floats just in front of its cube and faces the eye.
      const eye = v.st.pivot.worldToLocal(camera.position.clone());
      const at = v.st.ring.position;
      at.add(eye.sub(at).normalize().multiplyScalar(0.9));
      v.st.ring.quaternion.copy(v.st.pivot.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(camera.quaternion));
    }
    drawer.render(scene, camera);
    scene.remove(v.st.pivot);
    if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h; }
    const pen = v.canvas.getContext('2d');
    pen.clearRect(0, 0, w, h);
    pen.drawImage(drawer.domElement, 0, 0);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.umbraExplain = {
  info: {
    start: fullBlock(puzzle).filter(Boolean).length,
    goal: game.end.length,
    names: shadowNames(DAY),
    accent: look.accent,
    wash: look.wallLeft,
    shows: shows.map(({ name, cubes, medal }) => ({ name, cubes, medal })),
    shadowLost: shadowCase ? shadowCase.lost.length : 0,
    looseCubes: pieceCase ? pieceCase.loose.length : 0,
  },
  onCount(fn) {
    counters.push(fn);
  },
};
