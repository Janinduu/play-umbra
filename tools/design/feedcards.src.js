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

// The stones as in the game (look "F", E-070): they all but touch, with edges a little soft. Keep these
// numbers the same as STONE, EDGE and the backing at "The marble block" in src/client/game.ts.
const S = 0.996;
const EDGE = 0.045;
const proto = new RoundedBoxGeometry(S, S, S, 3, EDGE);
/** The thin backing between two stones, so the room cannot shine through the hair of space. */
const BACKING_WIDE = 0.9, BACKING_THICK = 0.014;
const backingBox = new THREE.BoxGeometry(1, 1, 1);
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
function stone(material, shape = proto) {
  const g = shape.clone();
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

/** One cube of a block shown as a single piece of marble: no rounding, no joins, the veins run on from cube to cube. */
function slab(material, cx, cy, cz) {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const wx = p.getX(i) + cx, wy = p.getY(i) + cy, wz = p.getZ(i) + cz;
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, wz * 0.21 + 0.13, wy * 0.21 + 0.4);
    else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, wx * 0.21 + 0.55, wz * 0.21 + 0.2);
    else uv.setXY(i, wx * 0.21 + 0.3, wy * 0.21 + 0.7);
  }
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A small broken piece of marble: angular, every one a little different. */
const shardProto = new THREE.DodecahedronGeometry(0.5, 0);
function shard(material, size) {
  const m = new THREE.Mesh(shardProto, material);
  m.scale.set(size * (0.75 + rnd() * 0.6), size * (0.55 + rnd() * 0.5), size * (0.75 + rnd() * 0.6));
  m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const roughCut = (material) => {
  const m = material.clone();
  m.flatShading = true;
  return m;
};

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
  // "bleed": walls and floor run on far past the picture, so the room fills every corner of a square icon.
  const far = opts.bleed ? span * 8 : span;
  const tall = opts.bleed ? H * 8 : H;
  const sky = new THREE.HemisphereLight(0xffffff, night ? 0x6b5a48 : 0xcfc4ba, night ? 1.0 : 1.3);
  const lamp = new THREE.DirectionalLight(night ? 0xffe2b8 : 0xfff3e2, night ? 3.0 : 2.6);
  const middle = new THREE.Vector3(gap + size / 2, size / 2, gap + size / 2);
  const lampOff = new THREE.Vector3(3.4, 11, 5.4).multiplyScalar(size / 4 + 0.4);
  lamp.position.copy(middle).add(lampOff);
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
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(far, far), paint(opts.floor ?? (night ? NIGHT_FLOOR : FLOOR)));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(far / 2, 0, far / 2);
  scene.add(floor);
  const paints = [floor];
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(far, far), new THREE.ShadowMaterial({ color: night ? 0x1d140d : 0x4b5246, opacity: night ? 0.45 : 0.3 }));
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.set(far / 2, 0.003, far / 2);
  catcher.receiveShadow = true;
  scene.add(catcher);
  const marks = [];
  if (walls) {
    const back = new THREE.Mesh(new THREE.PlaneGeometry(far, tall), paint(look.wallRight));
    back.position.set(far / 2, tall / 2, 0);
    back.receiveShadow = true;
    const side = new THREE.Mesh(new THREE.PlaneGeometry(far, tall), paint(look.wallLeft));
    side.rotation.y = Math.PI / 2;
    side.position.set(0, tall / 2, far / 2);
    side.receiveShadow = true;
    scene.add(back, side);
    paints.push(back, side);
    // The two shadows, painted on: a deeper tone of the wall.
    const deep = paint(look.deep);
    const cell = new THREE.PlaneGeometry(1, 1);
    for (let z = 0; z < size; z++)
      for (let i = 0; i < size; i++) {
        if (puzzle.front[z][i]) {
          const m = new THREE.Mesh(cell, deep);
          m.position.set(gap + i + 0.5, z + 0.5, 0.004);
          m.receiveShadow = true;
          marks.push({ mesh: m, z });
          scene.add(m);
        }
        if (puzzle.side[z][i]) {
          const m = new THREE.Mesh(cell, deep);
          m.rotation.y = Math.PI / 2;
          m.position.set(0.004, z + 0.5, gap + i + 0.5);
          m.receiveShadow = true;
          marks.push({ mesh: m, z });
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
    const m = opts.solid ? slab(material, gap + x + 0.5, z + 0.5, gap + y + 0.5) : stone(material);
    m.position.set(gap + x + 0.5, z + 0.5, gap + y + 0.5);
    home.set(c, m.position.clone());
    stones.set(c, m);
    scene.add(m);
  });

  // A backing between every two neighbours. It is only there while both stones stand in their places (see pose).
  const backs = [];
  if (!opts.solid) {
    const backing = new THREE.MeshBasicMaterial({ color: night ? 0x9a9285 : 0xaaa499 });
    cells.forEach((on, c) => {
      if (!on) return;
      const x = c % size, y = Math.floor(c / size) % size, z = Math.floor(c / (size * size));
      for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
        if (x + dx >= size || y + dy >= size || z + dz >= size) continue;
        const other = x + dx + (y + dy) * size + (z + dz) * size * size;
        if (!cells[other]) continue;
        const m = new THREE.Mesh(backingBox, backing);
        m.scale.set(dx ? BACKING_THICK : BACKING_WIDE, dz ? BACKING_THICK : BACKING_WIDE, dy ? BACKING_THICK : BACKING_WIDE);
        m.position.set(gap + x + 0.5 + dx / 2, z + 0.5 + dz / 2, gap + y + 0.5 + dy / 2);
        backs.push({ mesh: m, cells: [c, other] });
        scene.add(m);
      }
    });
  }

  const camera = new THREE.PerspectiveCamera(opts.fov ?? 26, 1, 0.5, 200);
  const aim = opts.aim ?? new THREE.Vector3(span * 0.42, H * 0.42, span * 0.42);
  const dir = opts.dir ?? new THREE.Vector3(1, 0.86, 1);
  camera.position.copy(aim).add(dir.clone().normalize().multiplyScalar(opts.distance ?? span * 3.45));
  camera.lookAt(aim);
  for (const m of marks) paints.push(m.mesh);
  return { scene, camera, stones, home, material, size, gap, lamp, lampOff, middle, marks, puzzle, cells, paints, span, H, backs };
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

/**
 * Cuts a shape with a flat cut and keeps the part on the plane's front side. The cut face is closed with a
 * shallow dent ("dent" > 0 goes into the kept part), so a broken face looks broken, not sawn.
 */
function cutShape(geo, plane, dent) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, R = g.attributes.raw;
  const pos = [], nor = [], uvs = [], raws = [], rim = [];
  const at = (i) => ({ p: new THREE.Vector3().fromBufferAttribute(P, i), n: new THREE.Vector3().fromBufferAttribute(N, i), u: new THREE.Vector2().fromBufferAttribute(U, i), r: R ? R.getX(i) : 0 });
  const put = (q) => { pos.push(q.p.x, q.p.y, q.p.z); nor.push(q.n.x, q.n.y, q.n.z); uvs.push(q.u.x, q.u.y); raws.push(q.r); };
  for (let i = 0; i < P.count; i += 3) {
    const tri = [at(i), at(i + 1), at(i + 2)];
    const out = [];
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k + 1) % 3];
      const da = plane.distanceToPoint(a.p), db = plane.distanceToPoint(b.p);
      if (da >= 0) out.push(a);
      if (da >= 0 !== db >= 0) {
        const f = da / (da - db);
        const m = { p: a.p.clone().lerp(b.p, f), n: a.n.clone().lerp(b.n, f).normalize(), u: a.u.clone().lerp(b.u, f), r: a.r };
        out.push(m);
        rim.push(m.p);
      }
    }
    for (let k = 1; k + 1 < out.length; k++) { put(out[0]); put(out[k]); put(out[k + 1]); }
  }
  if (rim.length >= 3) {
    const c = rim.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / rim.length);
    const e1 = rim[0].clone().sub(c).normalize();
    const e2 = plane.normal.clone().cross(e1).normalize();
    const angle = (p) => Math.atan2(p.clone().sub(c).dot(e2), p.clone().sub(c).dot(e1));
    rim.sort((a, b) => angle(a) - angle(b));
    const mid = c.clone().addScaledVector(plane.normal, dent);
    const outward = plane.normal.clone().negate();
    for (let k = 0; k < rim.length; k++) {
      let a = rim[k], b = rim[(k + 1) % rim.length];
      if (a.distanceToSquared(b) < 1e-10) continue;
      let n = a.clone().sub(mid).cross(b.clone().sub(mid));
      if (n.dot(outward) < 0) { [a, b] = [b, a]; n.negate(); }
      n.normalize();
      for (const p of [mid, a, b]) put({ p, n, r: 1, u: new THREE.Vector2(p.clone().sub(c).dot(e1) * 0.3 + 0.37, p.clone().sub(c).dot(e2) * 0.3 + 0.61) });
    }
  }
  const made = new THREE.BufferGeometry();
  made.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  made.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  made.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  made.setAttribute('raw', new THREE.Float32BufferAttribute(raws, 1));
  return made;
}

/** A cut shape as a thing in the room: its polished faces in marble, its broken faces in fresh, matt stone. */
const freshBreak = new THREE.MeshStandardMaterial({ color: 0xfbf8f1, roughness: 1 });
function cutMesh(geo, material) {
  const R = geo.attributes.raw;
  const order = [[], []];
  for (let i = 0; i < R.count; i += 3) order[R.getX(i) > 0.5 && R.getX(i + 1) > 0.5 && R.getX(i + 2) > 0.5 ? 1 : 0].push(i, i + 1, i + 2);
  geo.setIndex([...order[0], ...order[1]]);
  geo.addGroup(0, order[0].length, 0);
  geo.addGroup(order[0].length, order[1].length, 1);
  const m = new THREE.Mesh(geo, [material, freshBreak]);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Ways a stone can break. Each cut: the direction from the middle of the cube, how far out the cut lies
 * (0.83 is the very corner, 0 the middle), and how fast the piece leaves.
 */
const BREAKS = {
  // One corner has come off, and a small chip from another.
  corner: [{ d: [1, 1, 0.85], h: 0.5, v: 1.7 }, { d: [-1, 0.9, 1], h: 0.68, v: 2.1 }],
  // The stone has cracked right through into three lumps.
  apart: [{ d: [0.35, 0.22, 1], h: 0.07, v: 1.0 }, { d: [1, 0.4, -0.3], h: 0.09, v: 1.0 }],
  // Cracked in two, and a corner gone.
  both: [{ d: [0.35, 0.22, 1], h: 0.05, v: 1.0 }, { d: [1, 1, -0.8], h: 0.54, v: 1.7 }, { d: [-1, 0.9, 1], h: 0.68, v: 2.1 }],
};

/** A stone with pieces broken off it. Returns the group and its pieces, each with the way it leaves. */
function brokenStone(material, kind) {
  const group = new THREE.Group();
  let body = stone(material).geometry;
  const pieces = [];
  (BREAKS[kind] ?? BREAKS.corner).forEach((cut) => {
    const d = new THREE.Vector3(...cut.d).normalize();
    const off = cutShape(body, new THREE.Plane(d.clone(), -cut.h), -0.03);
    body = cutShape(body, new THREE.Plane(d.clone().negate(), cut.h), 0.03);
    off.computeBoundingBox();
    const home = off.boundingBox.getCenter(new THREE.Vector3());
    off.translate(-home.x, -home.y, -home.z);
    const m = cutMesh(off, material);
    m.position.copy(home);
    group.add(m);
    pieces.push({ mesh: m, home, dir: d, speed: cut.v, spin: new THREE.Vector3(rnd() * 2.4 - 1.2, rnd() * 2.4 - 1.2, rnd() * 2.4 - 1.2) });
  });
  group.add(cutMesh(body, material));
  return { group, pieces };
}

/**
 * The game's own chip, copied from popCube and moveFlying in src/client/game.ts: the cube is pushed
 * away from the middle of the block at 2.2 a second and up at 2.4, falls at 9, tumbles, shrinks to
 * nothing in 0.44 seconds, and leaves warm and cools; six crumbs of a tenth to a fifth of a cube go the same way.
 * Returns a function that puts every piece where it is "t" seconds after the tap.
 */
const WHITE = new THREE.Color(0xffffff);
const crumbBox = new THREE.BoxGeometry(1, 1, 1);
function gameChip(r, from, seedN, bold = 1, more = {}) {
  const away = from.clone().sub(new THREE.Vector3(r.gap + r.size / 2, r.size / 2, r.gap + r.size / 2)).setY(0);
  if (away.lengthSq() < 0.01) away.set(1, 0, 1);
  away.normalize();
  seed = seedN;
  const parts = [];
  const add = (mesh, scale, speed, life, warm) => {
    mesh.castShadow = true;
    mesh.position.copy(from);
    r.scene.add(mesh);
    parts.push({ mesh, scale, speed, life, warm, spin: new THREE.Vector3(rnd() * 8 - 4, rnd() * 8 - 4, rnd() * 8 - 4) });
  };
  const breaking = more.broken ? brokenStone(r.material, more.broken) : null;
  add(breaking ? breaking.group : stone(r.material.clone()), 1, away.clone().multiplyScalar(2.2).setY(2.4), 0.44, !breaking && more.warm !== false);
  const rough = more.shards ? roughCut(r.material) : null;
  for (let i = 0; i < 6; i++) {
    const dir = away.clone().add(new THREE.Vector3(rnd() - 0.5, 0, rnd() - 0.5)).multiplyScalar(2 + rnd() * 2.5).setY(2 + rnd() * 3);
    const crumb = rough ? shard(rough, 1) : new THREE.Mesh(crumbBox, r.material);
    add(crumb, (0.1 + rnd() * 0.1) * bold, dir, 0.42 + rnd() * 0.2, false);
    if (rough) parts[parts.length - 1].squash = crumb.scale.clone();
  }
  const place = (t) => {
    for (const f of parts) {
      const age = t / f.life;
      const on = t >= 0 && age < 1;
      f.mesh.visible = on;
      if (f.mesh.isGroup) f.mesh.traverse((o) => { o.castShadow = o.isMesh; });
      if (!on) continue;
      if (f.warm) f.mesh.material.color.copy(TOUCH).lerp(WHITE, Math.max(0, (age - 0.3) / 0.7));
      f.mesh.position.set(from.x + f.speed.x * t, Math.max(0.05, from.y + f.speed.y * t - 9 * t * t), from.z + f.speed.z * t);
      f.mesh.rotation.set(f.spin.x * t, f.spin.y * t, f.spin.z * t);
      f.mesh.scale.setScalar(f.scale * (1 - age * age));
      if (f.squash) f.mesh.scale.multiply(f.squash);
    }
    // The broken pieces drift off the stone, each its own way.
    if (breaking) for (const p of breaking.pieces) {
      const s = Math.max(0, t);
      p.mesh.position.copy(p.home).addScaledVector(p.dir, p.speed * s);
      p.mesh.rotation.set(p.spin.x * s, p.spin.y * s, p.spin.z * s);
    }
  };
  place.away = away;
  return place;
}

/** Shadows that a set of cubes really casts on the two walls. */
function castBy(size, cells) {
  const blank = () => Array.from({ length: size }, () => new Array(size).fill(false));
  const front = blank(), side = blank();
  cells.forEach((on, c) => {
    if (!on) return;
    const x = c % size, y = Math.floor(c / size) % size, z = Math.floor(c / (size * size));
    front[z][x] = true;
    side[z][y] = true;
  });
  return { size, front, side };
}

/** A shadow drawn smaller, on a 3 by 3 grid: a square is dark when at least half of it was. */
function shrink(shadow, n = 3) {
  const s = shadow.length, out = [];
  for (let z = 0; z < n; z++) {
    const row = [];
    for (let i = 0; i < n; i++) {
      let on = 0;
      for (let a = 0; a < 12; a++)
        for (let b = 0; b < 12; b++)
          if (shadow[Math.floor(((z + (a + 0.5) / 12) / n) * s)][Math.floor(((i + (b + 0.5) / 12) / n) * s)]) on++;
      row.push(on >= 72);
    }
    out.push(row);
  }
  return out;
}

/** The day's puzzle as a small model: its two shadows drawn 3 wide, the block they allow, and the shadows that block really casts. */
function modelOf(puzzle) {
  const rough = { size: 3, front: shrink(puzzle.front), side: shrink(puzzle.side) };
  const cells = fullBlock(rough);
  return { puzzle: castBy(3, cells), cells };
}

/** The smallest real puzzle with something to carve: five cubes, both shadows an L, one cube that may go. */
const TINY = { size: 2, front: parseShadow(['#.', '##']), side: parseShadow(['#.', '##']) };

/** First sketches of a small real puzzle for each weekday, Monday first. Each is the whole block its two shadows allow. */
const WEEK = [
  TINY,
  { size: 2, front: parseShadow(['#.', '##']), side: parseShadow(['##', '##']) },
  { size: 3, front: parseShadow(['...', '###', '#.#']), side: parseShadow(['...', '#..', '#..']) },
  { size: 3, front: parseShadow(['#..', '#..', '###']), side: parseShadow(['#..', '#..', '##.']) },
  { size: 3, front: parseShadow(['#..', '##.', '###']), side: parseShadow(['#..', '#..', '#..']) },
  { size: 3, front: parseShadow(['###', '.#.', '.#.']), side: parseShadow(['#..', '#..', '#..']) },
  { size: 3, front: parseShadow(['#.#', '#.#', '###']), side: parseShadow(['#..', '#..', '##.']) },
];

/** A small sculpture of three stones, used where the day's own block would be too much to take in. */
const EMBLEM = { size: 2, front: parseShadow(['#.', '##']), side: parseShadow(['#.', '#.']) };

function cardScene(idea, state, night, data = {}) {
  let { day, look } = lookFor(state, night);
  if (data.day !== undefined) {
    day = Number(data.day);
    look = night ? nightRoom(roomFor(day)) : roomFor(day);
  }
  const style = data.style || 'real';
  let puzzle = style === 'emblem' ? EMBLEM : day === null ? daily(9) : daily(day);
  let own = null;
  let how = {};
  // Board v8: pictures where the shadows on the walls are exactly the shadows of what stands there.
  if (style === 'true1') { puzzle = { size: 1, front: [[true]], side: [[true]] }; how = { gap: 0.9, fov: 24 }; }
  if (style === 'tiny') {
    puzzle = TINY;
    how = { gap: 0.8, fov: 24 };
    // "whole": every corner of the room inside the picture. "fill": the room runs on past the picture's edges.
    if (data.fit === 'whole') how = { gap: 0.8, fov: 24, aim: new THREE.Vector3(1.85, 0.62, 1.85), distance: 13.6 };
    if (data.fit === 'fill') how = { gap: 0.8, fov: 24, bleed: true, aim: new THREE.Vector3(1.75, 0.95, 1.75), distance: 11.4 };
  }
  if (style === 'week') { puzzle = WEEK[day % 7]; how = { gap: puzzle.size === 2 ? 0.8 : 0.9, fov: 24 }; }
  if (style === 'model') { const m = modelOf(puzzle); puzzle = m.puzzle; own = m.cells; how = { gap: 0.9, fov: 25 }; }
  if (style === 'yesterday') { puzzle = daily(day - 1); own = finishedCells(puzzle); }
  if (style === 'solid') how = { solid: true };
  let cells = own ?? fullBlock(puzzle);
  if (state === 'progress') cells = partly(puzzle, 6);
  if (state === 'done' || state === 'done-night') cells = finishedCells(puzzle);
  // The whole block before any cut: a tidy cube.
  if (style === 'raw') cells = cells.map(() => true);
  // Only the two shadows, and one stone standing for the marble.
  if (style === 'one') cells = cells.map(() => false);
  const r = room(style === 'emblem' ? { puzzle, cells, look, night, gap: 0.8, fov: 24 } : { puzzle, cells, look, night, ...how });
  r.idea = idea;
  if (style === 'yesterday') r.capText = "Yesterday's best: " + cells.filter(Boolean).length + ' cubes';
  if (style === 'tiny' && (idea === 'chip-plain' || idea === 'chip-break')) {
    // No warm colour: the front cube simply chips off, whole or breaking.
    const c = 1 + 1 * 2;
    r.tapped = r.stones.get(c);
    r.plain = true;
    r.idea = 'gamechip';
    r.chip = gameChip(r, r.home.get(c).clone(), 23, 1.9, { warm: false, shards: true, broken: idea === 'chip-break' ? (data.broken || 'corner') : '' });
    r.length = 2.2;
  }
  if (style === 'tiny' && idea === 'gamechip') {
    // The front cube is tapped and chips off exactly as in the game; both shadows stay whole.
    const c = 1 + 1 * 2;
    r.tapped = r.stones.get(c);
    r.tapped.material = r.material.clone();
    r.chip = gameChip(r, r.home.get(c).clone(), 23);
    r.length = 2.2;
  }
  if (style === 'one') {
    const m = stone(r.material);
    const k = puzzle.size * 0.44;
    m.scale.setScalar(k);
    m.position.set(r.gap + puzzle.size / 2, (k * S) / 2, r.gap + puzzle.size / 2);
    m.rotation.y = 0.28;
    r.scene.add(m);
    r.single = m;
    r.singleY = m.position.y;
    r.singleSize = k * S;
    if (idea === 'land') r.length = 1.5;
    if (idea === 'turn') r.length = 3.0;
    if (idea === 'light') r.length = 3.4;
    if (idea === 'hop') r.length = 1.9;
    if (idea === 'touch') {
      m.material = r.material.clone();
      const rough = roughCut(r.material);
      r.bits = [0, 1, 2, 3, 4, 5, 6].map((i) => {
        const c = shard(rough, 0.16 + (i % 3) * 0.07);
        c.visible = false;
        r.scene.add(c);
        return c;
      });
      r.length = 2.6;
    }
    if (idea === 'paint') {
      for (const k2 of r.marks) {
        k2.mesh.material = k2.mesh.material.clone();
        k2.mesh.material.transparent = true;
      }
      r.length = 2.6;
    }
  }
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
    r.order = [...r.stones.keys()].sort((x, y) => x - y);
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
  if (r.idea === 'gamechip' && r.chip) {
    // Finger down: the cube lights warm. Finger up: it chips off.
    if (!r.plain) r.tapped.material.color.copy(t >= 0.5 && t < 0.85 ? TOUCH : WHITE);
    r.tapped.visible = t < 0.85;
    r.chip(t - 0.85);
  }
  if (r.idea === 'land' && r.single) {
    // It drops, gives one small bounce, and rests.
    const p = t - 0.3;
    let up = 0;
    if (p < 0) up = 5;
    else if (p < 0.42) up = 5 * (1 - (p / 0.42) * (p / 0.42));
    else if (p < 0.72) { const q = (p - 0.42) / 0.3; up = 0.5 * 4 * q * (1 - q); }
    r.single.visible = p >= 0;
    r.single.position.y = r.singleY + up;
  }
  if (r.idea === 'turn' && r.single) {
    // A quarter turn, as on a slow turntable. A cube looks the same again when it ends.
    const p = ease(clamp((t - 0.4) / 2.3));
    r.single.rotation.y = 0.28 - (1 - p) * (Math.PI / 2);
  }
  if (r.idea === 'light' && r.single) {
    // The lamp comes round and rises: the stone's own shadow swings across the floor and shortens.
    const p = ease(clamp((t - 0.3) / 2.8));
    const off = r.lampOff.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (1 - p) * 0.87);
    off.y *= 0.4 + 0.6 * p;
    r.lamp.position.copy(r.middle).add(off);
  }
  if (r.idea === 'hop' && r.single) {
    // One hop and a smaller one, then rest.
    const p = t - 0.5;
    let up = 0;
    if (p > 0 && p < 0.5) { const q = p / 0.5; up = 1.0 * 4 * q * (1 - q); }
    else if (p >= 0.5 && p < 0.8) { const q = (p - 0.5) / 0.3; up = 0.3 * 4 * q * (1 - q); }
    r.single.position.y = r.singleY + up;
  }
  if (r.idea === 'touch' && r.single) {
    // It warms as if tapped, a few small pieces fall from its corner, and it cools again.
    const warm = clamp((t - 0.5) / 0.2) * (1 - clamp((t - 1.1) / 0.7));
    r.single.material.color.set(0xffffff).lerp(TOUCH, warm);
    const h = r.singleSize / 2;
    const corner = r.single.position.clone().add(new THREE.Vector3(h * 0.75, h, h * 0.95));
    r.bits.forEach((c, i) => {
      const p = clamp((t - 0.72 - i * 0.03) / 0.75);
      c.visible = p > 0 && p < 1;
      const a = 0.2 + i * 0.26;
      const out = p * (0.7 + (i % 3) * 0.35);
      c.position.set(corner.x + Math.cos(a) * out, Math.max(0.06, corner.y + p * 0.9 - p * p * (corner.y + 0.9)), corner.z + Math.sin(a) * out);
      c.rotation.x = p * 5 + i;
      c.rotation.z = p * 3 + i * 2;
    });
  }
  if (r.idea === 'paint' && r.single) {
    // The two shadows are painted up the walls, row by row.
    for (const k of r.marks) k.mesh.material.opacity = clamp((t - 0.35 - k.z * 0.24) / 0.4);
  }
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
  // A backing goes the moment one of its two stones leaves its place, falls in, or is gone.
  for (const b of r.backs ?? []) {
    b.mesh.visible = b.cells.every((c) => {
      const s = r.stones.get(c);
      return s && s.visible && s.position.distanceToSquared(r.home.get(c)) < 1e-8;
    });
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

// ----- Icons: drawn once, square. Every one is a small sculpture, so it still reads when tiny. -----
const cellAt = (size, x, y, z) => x + y * size + z * size * size;
const ICONS = {
  // Three stones in an L, and a fourth just chipped off above them.
  'l-chip': { front: ['#.', '##'], side: ['#.', '#.'], extra: 'chip' },
  // A small block of eight with one stone breaking away.
  bite: { front: ['##', '##'], side: ['##', '##'], extra: 'bite' },
  // The letter U in marble, and its shadow.
  'letter-u': { front: ['#.#', '#.#', '###'], side: ['#..', '#..', '#..'] },
  // Three steps seen nearly from the front: the stones and the shadow they must keep.
  steps: { front: ['.#', '##'], side: ['#.', '#.'], dir: [0.3, 0.5, 1] },
  // A small block with one stone lit warm: the moment of the tap.
  glow: { front: ['##', '##'], side: ['##', '##'], extra: 'glow' },
};

function iconScene(kind, day, night) {
  const spec = ICONS[kind] ?? ICONS['l-chip'];
  const puzzle = { size: spec.front.length, front: parseShadow(spec.front), side: parseShadow(spec.side) };
  const look = night ? nightRoom(roomFor(day)) : roomFor(day);
  const size = puzzle.size;
  const gap = size === 3 ? 0.9 : 0.7;
  // Close in on the stones: at icon size the sculpture must fill the picture.
  const r = room({ puzzle, cells: fullBlock(puzzle), look, night, gap, fov: 24, dir: spec.dir ? new THREE.Vector3(...spec.dir) : undefined,
    aim: new THREE.Vector3(gap + size * 0.42, size * 0.5, gap + size * 0.42), distance: (size + gap + 0.9) * 2.55 });
  if (spec.extra === 'chip') {
    const m = stone(r.material);
    m.position.set(r.gap + 1.5 + 0.7, 1.5 + 0.8, r.gap + 0.5 + 0.7);
    m.rotation.set(0.4, 0.55, -0.25);
    m.scale.setScalar(0.9);
    r.scene.add(m);
  }
  const corner = r.stones.get(cellAt(size, 1, 1, 1));
  if (spec.extra === 'bite' && corner) {
    corner.position.add(new THREE.Vector3(0.55, 0.6, 0.55));
    corner.rotation.set(0.4, 0.5, -0.25);
    corner.scale.setScalar(0.9);
  }
  if (spec.extra === 'glow' && corner) {
    corner.material = r.material.clone();
    corner.material.color.copy(TOUCH);
  }
  return r;
}

/**
 * Board v7: small sculptures for the icon. "stones" are the cubes that stay (x, y, z with z up),
 * "gone" is where the leaving stone stood, "fly" how far it has gone (right, up, towards us).
 */
const SCULPTURES = {
  ell: { size: 2, stones: [[0, 0, 0], [1, 0, 0], [0, 0, 1]], gone: [1, 0, 1], fly: [1.25, 0.85, -0.1] },
  pair: { size: 2, stones: [[0, 0, 0], [0, 0, 1]], gone: [1, 0, 1], fly: [1.15, 0.6, -0.05] },
  corner: { size: 2, stones: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], gone: [1, 0, 1], fly: [1.25, 0.85, -0.1] },
  gate: { size: 3, stones: [[0, 0, 0], [2, 0, 0], [0, 0, 1], [1, 0, 1], [2, 0, 1]], gone: [1, 0, 0], fly: [1.5, 0.25, 1.6] },
  block: { size: 2, stones: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1]], gone: [1, 1, 1], fly: [1.45, 1.0, -0.3] },
};
/** Colours for an icon that is the same every day. All deeper than any weekday's room, or with no colour at all. */
const TONES = {
  ink: { wallLeft: '#40566f', wallRight: '#35495f', deep: '#1a2636' },
  terracotta: { wallLeft: '#c8795b', wallRight: '#ba6b4e', deep: '#783a26' },
  plum: { wallLeft: '#72506f', wallRight: '#644461', deep: '#371f38' },
  forest: { wallLeft: '#4b6c5c', wallRight: '#3f5e4f', deep: '#1d3228' },
  slate: { wallLeft: '#5b6166', wallRight: '#4e5459', deep: '#24282b' },
  plaster: { wallLeft: '#f0ece4', wallRight: '#e3ded4', deep: '#8f897e', floor: '#d9d3c8' },
};
const halfProto = new RoundedBoxGeometry(S, S, S * 0.47, 3, 0.055);

function sculptScene(kind, data) {
  const spec = SCULPTURES[kind];
  const size = spec.size;
  seed = 11 + kind.length * 97;
  const night = data.night === '1';
  const tone = TONES[data.tone];
  const look = tone ?? (night ? nightRoom(roomFor(Number(data.room || 0))) : roomFor(Number(data.room || 0)));
  const blank = () => Array.from({ length: size }, () => new Array(size).fill(false));
  const puzzle = { size, front: blank(), side: blank() };
  const cells = new Array(size ** 3).fill(false);
  for (const [x, y, z] of spec.stones) {
    puzzle.front[z][x] = true;
    puzzle.side[z][y] = true;
    cells[cellAt(size, x, y, z)] = true;
  }
  const gap = size === 3 ? 0.85 : 0.7;
  const place = ([x, y, z]) => new THREE.Vector3(gap + x + 0.5, z + 0.5, gap + y + 0.5);
  const from = place(spec.gone);
  const to = from.clone().add(new THREE.Vector3(...spec.fly));
  // Frame the stones and the leaving one together.
  const box = new THREE.Box3();
  for (const s of spec.stones) box.expandByPoint(place(s));
  box.expandByPoint(to);
  box.expandByScalar(0.55);
  const aim = box.getCenter(new THREE.Vector3());
  const reach = box.getSize(new THREE.Vector3()).length() / 2;
  const r = room({ puzzle, cells, look, night, gap, fov: 24, bleed: true, floor: tone?.floor, aim, distance: (reach / Math.sin((12 * Math.PI) / 180)) * (spec.fit ?? 0.94) });
  const how = data.break || 'none';
  if (how === 'split') {
    // The leaving stone has broken in two.
    const pieces = new THREE.Group();
    const a = stone(r.material, halfProto), b = stone(r.material, halfProto);
    a.position.set(0, 0.03, 0.31);
    a.rotation.set(0.14, 0.1, 0);
    b.position.set(0, -0.03, -0.31);
    b.rotation.set(-0.16, -0.12, 0.05);
    pieces.add(a, b);
    pieces.position.copy(to);
    pieces.rotation.set(0.4, 0.55, -0.25);
    pieces.scale.setScalar(0.9);
    r.scene.add(pieces);
  } else {
    const m = stone(r.material);
    m.position.copy(to);
    m.rotation.set(0.4, 0.55, -0.25);
    m.scale.setScalar(how === 'crumbs' ? 0.84 : 0.9);
    r.scene.add(m);
  }
  if (how !== 'none') {
    // Broken pieces in the air between the sculpture and the stone, and two that have come to rest.
    const rough = roughCut(r.material);
    const sizes = [0.44, 0.24, 0.36, 0.18, 0.3, 0.16];
    const gapWay = to.clone().sub(from);
    const across = new THREE.Vector3(0, 1, 0).cross(gapWay).normalize();
    sizes.forEach((sz, i) => {
      const c = shard(rough, sz);
      const f = 0.12 + (i / (sizes.length - 1)) * 0.5;
      c.position.copy(from).lerp(to, f).addScaledVector(across, 0.15 + (i % 2) * 0.3 - 0.1).add(new THREE.Vector3(0.2, ((i * 37) % 10) / 10 * 0.7 - 0.45, 0.2));
      r.scene.add(c);
    });
    for (const [dx, dz, sz] of [[-0.18, 0.2, 0.2], [0.24, -0.05, 0.14]]) {
      const c = shard(rough, sz);
      c.position.set(from.x + dx, spec.gone[2] + sz * 0.3, from.z + dz);
      r.scene.add(c);
    }
  }
  r.scene.background = new THREE.Color(look.wallRight);
  return r;
}

/**
 * Board v8: the same block of five every time (both shadows an L); "gone" is the cube that chips off.
 * Each is checked with the game's own rule before it is drawn.
 */
const TRUE_ICONS = {
  'true-front': { size: 2, stones: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], gone: [1, 1, 0] },
  'true-right': { size: 2, stones: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1]], gone: [1, 0, 0] },
  'true-left': { size: 2, stones: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 0, 1]], gone: [0, 1, 0] },
  'true-flat': { size: 2, stones: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], gone: [1, 1, 0] },
};

function trueIconScene(kind, data) {
  const spec = TRUE_ICONS[kind];
  const size = spec.size;
  const look = TONES[data.tone] ?? TONES.terracotta;
  const before = new Array(size ** 3).fill(false);
  for (const [x, y, z] of spec.stones) before[cellAt(size, x, y, z)] = true;
  const after = before.slice();
  const goneCell = cellAt(size, ...spec.gone);
  before[goneCell] = true;
  // The walls carry the shadows of what stays. The rule must allow the chip, or the picture would lie.
  const puzzle = castBy(size, after);
  const verdict = checkRemove(puzzle, before, goneCell);
  if (verdict !== 'ok') console.error('icon ' + kind + ': the game would refuse this chip (' + verdict + ')');
  const gap = 0.7;
  const place = ([x, y, z]) => new THREE.Vector3(gap + x + 0.5, z + 0.5, gap + y + 0.5);
  const from = place(spec.gone);
  const moment = Number(data.moment || 0.2);
  const away = from.clone().sub(new THREE.Vector3(gap + size / 2, size / 2, gap + size / 2)).setY(0).normalize();
  const box = new THREE.Box3();
  for (const s of spec.stones) box.expandByPoint(place(s));
  box.expandByPoint(from.clone().addScaledVector(away, 0.75));
  box.expandByScalar(0.55);
  const aim = box.getCenter(new THREE.Vector3());
  const reach = box.getSize(new THREE.Vector3()).length() / 2;
  const r = room({ puzzle, cells: after, look, gap, fov: 24, bleed: true, floor: look.floor, aim, distance: (reach / Math.sin((12 * Math.PI) / 180)) * 0.94 });
  gameChip(r, from, Number(data.seed || 23), Number(data.bold || 1), { warm: data.warm !== '0', broken: data.broken || '', shards: data.shards === '1' })(moment);
  r.scene.background = new THREE.Color(look.wallRight);
  r.verdict = verdict;
  return r;
}

const iconKey = (img) => [img.dataset.icon, img.dataset.room || 0, img.dataset.night || 0, img.dataset.break || '', img.dataset.tone || '', img.dataset.moment || '', img.dataset.bold || '', img.dataset.seed || '', img.dataset.warm || '', img.dataset.broken || '', img.dataset.shards || ''].join('|');

function drawIcon(img) {
  const night = img.dataset.night === '1';
  const mine = SCULPTURES[img.dataset.icon];
  const r = TRUE_ICONS[img.dataset.icon] ? trueIconScene(img.dataset.icon, img.dataset) : mine ? sculptScene(img.dataset.icon, img.dataset) : iconScene(img.dataset.icon, Number(img.dataset.room || 0), night);
  // An icon is a full square: no see-through corners.
  if (!mine && !TRUE_ICONS[img.dataset.icon]) r.scene.background = new THREE.Color(night ? '#1c242b' : '#f7f5f0');
  const sizePx = 512;
  drawer.setPixelRatio(1);
  drawer.setSize(sizePx, sizePx, false);
  r.camera.aspect = 1;
  r.camera.updateProjectionMatrix();
  drawer.render(r.scene, r.camera);
  const url = drawer.domElement.toDataURL('image/png');
  for (const same of document.querySelectorAll('img[data-icon]')) if (iconKey(same) === iconKey(img)) same.src = url;
}

/** A day's shadow as a small flat sign, to stand beside its name. */
function drawMark(c) {
  const p = daily(Number(c.dataset.day));
  const shadow = p[c.dataset.mark];
  const n = p.size, px = c.width / n;
  const g = c.getContext('2d');
  g.fillStyle = c.dataset.color || '#47607a';
  for (let z = 0; z < n; z++) for (let i = 0; i < n; i++) if (shadow[z][i]) g.fillRect(Math.floor(i * px), Math.floor((n - 1 - z) * px), Math.ceil(px), Math.ceil(px));
}

function start() {
  for (const c of document.querySelectorAll('canvas[data-mark]')) drawMark(c);
  for (const canvas of document.querySelectorAll('canvas[data-card]')) {
    const idea = canvas.dataset.card;
    const state = canvas.dataset.state || 'new';
    const night = canvas.dataset.night === '1';
    const r = idea === 'lesson' ? lessonScene(night) : cardScene(idea, state, night, canvas.dataset);
    const card = cardHelpers(canvas);
    if (r.capText) card.caption(r.capText);
    pictures.push({ canvas, r, card, began: -1, seen: false, dirty: true });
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
    if (done.has(iconKey(img))) continue;
    done.add(iconKey(img));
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
      const t = typeof window.umbraCards.hold === 'number' && p.r.length ? window.umbraCards.hold : moving ? (now - p.began) / 1000 : 99;
      if (moving && t > p.r.length + 0.2) p.began = -2; // finished: stays on its last picture
      if (moving || p.dirty || typeof window.umbraCards.hold === 'number') {
        paint(p, t);
        p.dirty = false;
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Waits until the marble photo is in. */
const marbleReady = () => new Promise((done) => {
  marbleTexture(() => {});
  const look = () => {
    if (marble.image.complete && marble.image.naturalWidth) { marble.needsUpdate = true; done(); } else setTimeout(look, 30);
  };
  look();
});

/**
 * The game's feed card, made into files. The room itself (walls, floor, painted shadows) is flat paint, so
 * the game draws it itself in each day's colours; this returns where its corners lie in the picture. The
 * stones and the shadow they throw on the floor come out as see-through pictures: one at rest after the
 * chip (four stones), and a strip of the moments while the fifth stone breaks off (the first is "before").
 */
async function exportCard({ night = false, w = 640, h = 600, fps = 30, quality = 0.9 } = {}) {
  await marbleReady();
  const r = cardScene('chip-break', 'new', night, { style: 'tiny', fit: 'whole', broken: 'both', day: 2 });
  r.camera.aspect = w / h;
  r.camera.updateProjectionMatrix();
  r.camera.updateMatrixWorld();
  const at = (x, y, z) => {
    const v = new THREE.Vector3(x, y, z).project(r.camera);
    return [Math.round(((v.x + 1) / 2) * w * 10) / 10, Math.round(((1 - v.y) / 2) * h * 10) / 10];
  };
  const { span, H, gap, size, puzzle } = r;
  const shapes = {
    floor: [at(0, 0, 0), at(span, 0, 0), at(span, 0, span), at(0, 0, span)],
    back: [at(0, 0, 0), at(span, 0, 0), at(span, H, 0), at(0, H, 0)],
    side: [at(0, 0, 0), at(0, 0, span), at(0, H, span), at(0, H, 0)],
    frontMarks: [],
    sideMarks: [],
  };
  for (let z = 0; z < size; z++)
    for (let i = 0; i < size; i++) {
      if (puzzle.front[z][i]) shapes.frontMarks.push([at(gap + i, z, 0), at(gap + i + 1, z, 0), at(gap + i + 1, z + 1, 0), at(gap + i, z + 1, 0)]);
      if (puzzle.side[z][i]) shapes.sideMarks.push([at(0, z, gap + i), at(0, z, gap + i + 1), at(0, z + 1, gap + i + 1), at(0, z + 1, gap + i)]);
    }
  for (const m of r.paints) m.visible = false;
  drawer.setPixelRatio(1);
  drawer.setSize(w, h, false);
  drawer.setClearColor(0x000000, 0);
  const none = { caption() {}, finger() {} };
  const shoot = (t) => {
    pose(r, t, none);
    drawer.render(r.scene, r.camera);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d', { willReadFrequently: true }).drawImage(drawer.domElement, 0, 0);
    return c;
  };
  shoot(0); // the first picture warms the shadows up
  const after = shoot(99);
  const count = Math.ceil(0.63 * fps) + 1;
  const frames = [shoot(0)];
  for (let k = 1; k < count; k++) frames.push(shoot(0.85 + k / fps));
  // The part of the picture that ever differs from the picture at rest.
  const rest = after.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const f of frames) {
    const d = f.getContext('2d').getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (Math.abs(d[i] - rest[i]) + Math.abs(d[i + 1] - rest[i + 1]) + Math.abs(d[i + 2] - rest[i + 2]) + Math.abs(d[i + 3] - rest[i + 3]) > 6) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
  }
  x0 = Math.max(0, x0 - 3); y0 = Math.max(0, y0 - 3); x1 = Math.min(w - 1, x1 + 3); y1 = Math.min(h - 1, y1 + 3);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const cols = Math.ceil(Math.sqrt((count * bh) / bw));
  const rows = Math.ceil(count / cols);
  const sheet = document.createElement('canvas');
  sheet.width = cols * bw;
  sheet.height = rows * bh;
  const g = sheet.getContext('2d');
  frames.forEach((f, k) => g.drawImage(f, x0, y0, bw, bh, (k % cols) * bw, Math.floor(k / cols) * bh, bw, bh));
  return {
    w, h, fps, count, cols, box: [x0, y0, bw, bh], shapes,
    before: frames[0].toDataURL('image/webp', quality),
    after: after.toDataURL('image/webp', quality),
    sheet: sheet.toDataURL('image/webp', quality),
  };
}

/** The icon as a file: a square PNG of the given size. */
async function exportIcon(data, sizePx = 1024) {
  await marbleReady();
  const r = trueIconScene(data.icon, data);
  drawer.setPixelRatio(1);
  drawer.setSize(sizePx, sizePx, false);
  r.camera.aspect = 1;
  r.camera.updateProjectionMatrix();
  drawer.render(r.scene, r.camera);
  drawer.render(r.scene, r.camera);
  // Reddit takes an icon of at most 500 KB. Rounding each colour to steps of 4 (no eye sees it) makes the file small enough.
  const c = document.createElement('canvas');
  c.width = c.height = sizePx;
  const g = c.getContext('2d');
  g.drawImage(drawer.domElement, 0, 0);
  const px = g.getImageData(0, 0, sizePx, sizePx);
  for (let i = 0; i < px.data.length; i += 4) {
    for (let k = 0; k < 3; k++) px.data[i + k] = Math.min(255, Math.round(px.data[i + k] / 4) * 4);
    px.data[i + 3] = 255;
  }
  g.putImageData(px, 0, 0);
  return { verdict: r.verdict, png: c.toDataURL('image/png') };
}

window.umbraCards = {
  exportCard,
  exportIcon,
  replay(canvas) {
    const p = pictures.find((x) => x.canvas === canvas);
    if (p) p.began = performance.now();
  },
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
