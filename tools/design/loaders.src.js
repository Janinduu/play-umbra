// The loading ideas on the design board, as real moving 3D scenes: real marble,
// one lamp, soft shadows. Bundled into one plain script for the board with
//   npx rolldown tools/design/loaders.src.js -f iife -m -o ../design/loaders.js
// (run in play-umbra/). The board must first load design/tex/marble021_512.js,
// which carries the marble photo.
//
// On the board:  <canvas data-loader="fall | build | turn | lamp | roll">
// and            window.umbraLoaders.night(true | false) to switch the page they stand on.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** A stone as in the game (look "F", E-070): it all but fills its place, with edges a little soft. */
const S = 0.996;
const proto = new RoundedBoxGeometry(S, S, S, 3, 0.045);
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
let seed = 5;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = (v) => Math.min(1, Math.max(0, v));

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

/** A soft round patch that fades to nothing at its edge: a pool of light, or the dark under a stone. */
function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.62)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.2)');
  grad.addColorStop(0.85, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** Height above the floor of something dropped from `h0`, `t` seconds later, with a few small bounces. */
function fall(t, h0, bounce, times) {
  const g = 34;
  let v = Math.sqrt(2 * g * h0);
  const t0 = v / g;
  if (t < t0) return { y: h0 - 0.5 * g * t * t, since: -1, t0 };
  let rest = t - t0;
  const since = rest;
  for (let i = 0; i < times; i++) {
    v *= bounce;
    const d = (2 * v) / g;
    if (rest < d) return { y: v * rest - 0.5 * g * rest * rest, since, t0 };
    rest -= d;
  }
  return { y: 0, since, t0 };
}

function makeStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const w = canvas.clientWidth || 300;
  const h = canvas.clientHeight || 210;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  const sky = new THREE.HemisphereLight(0xffffff, 0xcfc4ba, 1.25);
  const lamp = new THREE.DirectionalLight(0xfff3e2, 2.8);
  lamp.position.set(3.4, 11, 5.4);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  Object.assign(lamp.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
  lamp.shadow.radius = 6;
  lamp.shadow.blurSamples = 16;
  lamp.shadow.bias = -0.0006;
  scene.add(sky, lamp, lamp.target);

  const dot = softDot();
  const flatOn = (mesh, y) => {
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    scene.add(mesh);
    return mesh;
  };
  // By night the stones stand in a pool of lamp light, so their shadows have something to fall on.
  const pool = flatOn(new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.MeshBasicMaterial({ map: dot, color: 0x5b6b79, transparent: true, depthWrite: false })), 0.001);
  // The floor itself is not drawn: it only catches the shadows, so the stones stand on the page.
  const catcher = flatOn(new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ color: 0x4b5246, opacity: 0.36 })), 0.002);
  catcher.receiveShadow = true;

  const material = new THREE.MeshStandardMaterial({ map: marbleTexture(), roughness: 0.5 });
  const stone = () => {
    const g = proto.clone();
    const uv = g.attributes.uv, n = g.attributes.normal;
    const ou = rnd(), ov = rnd();
    // Each stone, and each of its sides, shows its own piece of the marble.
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
    scene.add(m);
    return m;
  };
  // The soft dark right under a stone. It tightens and deepens as the stone comes down.
  const under = () => {
    const m = flatOn(new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshBasicMaterial({ map: dot, color: 0x3a3f36, transparent: true, depthWrite: false, opacity: 0 })), 0.003);
    m.height = (x, z, h, strength = 1) => {
      m.position.x = x;
      m.position.z = z;
      m.material.opacity = stage.dark * strength * (1 - clamp(h / 3.2));
      m.scale.setScalar(1 + clamp(h / 3.2) * 0.9);
    };
    return m;
  };

  const camera = new THREE.PerspectiveCamera(24, w / h, 1, 100);
  const aim = new THREE.Vector3(0, 0.82, 0);
  camera.position.copy(aim).add(new THREE.Vector3(1, 0.8, 1).normalize().multiplyScalar(10.8));
  camera.lookAt(aim);

  const stage = { canvas, renderer, scene, camera, lamp, sky, pool, catcher, stone, under, dark: 0.42, seen: true, update: () => {} };
  return stage;
}

/** A stone leaves by shrinking away softly. */
const leave = (p) => 1 - p * p;

// ----- 1. Stones fall: three stones drop, bounce, settle; then they go, and it starts again -----
function stonesFall(stage) {
  const LOOP = 4.4, OUT = 3.5;
  const list = [
    { x: -0.66, z: 0.18, base: 0, yaw: -0.16, start: 0 },
    { x: 0.52, z: -0.42, base: 0, yaw: 0.22, start: 0.42 },
    { x: -0.5, z: 0.08, base: S, yaw: 0.4, start: 0.9 },
  ].map((s) => ({ ...s, mesh: stage.stone(), under: s.base === 0 ? stage.under() : null, crumbs: [0, 1, 2, 3, 4].map(() => stage.stone()) }));
  for (const s of list) for (const c of s.crumbs) c.castShadow = false;
  stage.update = (time) => {
    const t = time % LOOP;
    for (const s of list) {
      const tt = t - s.start;
      const f = fall(Math.max(0, tt), 5.5, 0.3, 2);
      // They leave together, sinking into the spot where they stood.
      const out = t > OUT ? leave(clamp((t - OUT) / 0.5)) : 1;
      s.mesh.visible = tt >= 0 && out > 0.01;
      s.mesh.position.set(s.x * (0.4 + 0.6 * out), (s.base + S / 2) * out + f.y, s.z * (0.4 + 0.6 * out));
      s.mesh.scale.setScalar(Math.max(0.001, out));
      // It turns a little as it comes down, and rocks for a moment after it lands.
      const rock = f.since >= 0 ? 0.075 * Math.exp(-7 * f.since) * Math.sin(24 * f.since) : 0;
      s.mesh.rotation.set(rock, s.yaw + 0.7 * Math.pow(clamp(1 - tt / f.t0), 2), rock * 0.6);
      if (s.under) s.under.height(s.x, s.z, tt >= 0 ? f.y : 9, out);
      // A few crumbs jump away where it lands.
      s.crumbs.forEach((c, i) => {
        const p = f.since >= 0 ? f.since / 0.5 : 2;
        c.visible = p >= 0 && p < 1 && s.mesh.visible;
        if (!c.visible) return;
        const a = i * 1.26 + s.yaw * 5;
        const reach = 0.62 + 0.75 * (1 - (1 - p) * (1 - p));
        c.position.set(s.x + Math.cos(a) * reach, s.base + 0.05 + 0.5 * p * (1 - p), s.z + Math.sin(a) * reach);
        c.rotation.set(p * 5, p * 3, 0);
        c.scale.setScalar(0.085 * (1 - p));
      });
    }
  };
}

// ----- 2. Setting out the block: the stones come down in order and build a small block -----
function settingOut(stage) {
  const LOOP = 4.6, OUT = 3.6;
  const list = [];
  for (let layer = 0; layer < 2; layer++) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    list.push({ x: i - 0.5, z: j - 0.5, base: layer * S, start: list.length * 0.21, mesh: stage.stone() });
  }
  const under = stage.under();
  under.geometry.scale(1.7, 1.7, 1);
  stage.update = (time) => {
    const t = time % LOOP;
    list.forEach((s, k) => {
      const tt = t - s.start;
      const f = fall(Math.max(0, tt), 4.6, 0.2, 1);
      const out = t > OUT ? leave(clamp((t - OUT - 0.045 * (7 - k)) / 0.4)) : 1;
      s.mesh.visible = tt >= 0 && out > 0.01;
      s.mesh.position.set(s.x, s.base + S / 2 + f.y, s.z);
      s.mesh.scale.setScalar(Math.max(0.001, out));
    });
    under.height(0, 0, 0, clamp(t / 0.6) * (t > OUT ? leave(clamp((t - OUT) / 0.6)) : 1));
  };
}

/** A small sculpture of three stones, used by the two quiet ideas. */
function littleSculpture(stage) {
  const group = new THREE.Group();
  for (const [x, y, z] of [[-0.5, 0, 0], [0.5, 0, 0], [-0.5, 1, 0]]) {
    const m = stage.stone();
    m.position.set(x, y * S + S / 2, z);
    group.add(m);
  }
  stage.scene.add(group);
  return group;
}

// ----- 3. On the turntable: a small sculpture turns slowly under the lamp -----
function turntable(stage) {
  const group = littleSculpture(stage);
  const under = stage.under();
  under.geometry.scale(1.5, 1.5, 1);
  stage.update = (time) => {
    group.rotation.y = time * 0.55;
    under.height(0, 0, 0, 1);
  };
}

// ----- 4. The lamp moves: the sculpture stands still, the light wanders, the shadows swing -----
function lampMoves(stage) {
  const group = littleSculpture(stage);
  group.rotation.y = 0.5;
  const under = stage.under();
  under.geometry.scale(1.5, 1.5, 1);
  stage.update = (time) => {
    const swing = Math.sin(time * 0.75);
    const round = Math.PI / 4 + swing * 1.25; // left and right of where we stand
    const up = 0.5 + 0.55 * (1 - swing * swing); // low at the ends of the swing, high in the middle
    stage.lamp.position.set(Math.sin(round) * Math.cos(up) * 13, Math.sin(up) * 13, Math.cos(round) * Math.cos(up) * 13);
    under.height(0, 0, 0, 0.8);
  };
}

// ----- 5. A stone rolls by: it tips over its edge, four times, like a slow dice -----
function stoneRolls(stage) {
  const LOOP = 4.3, STEP = 0.66, ROLLS = 4;
  const lane = new THREE.Group();
  lane.rotation.y = Math.PI / 4; // so that it rolls straight across the picture
  stage.scene.add(lane);
  const mesh = stage.stone();
  lane.add(mesh);
  const under = stage.under();
  const r = S / Math.SQRT2;
  const x0 = -(ROLLS * S) / 2;
  stage.update = (time) => {
    const t = time % LOOP;
    const k = Math.min(ROLLS - 1, Math.floor(t / STEP));
    const done = t >= ROLLS * STEP;
    // Slow at first, quick at the end: it falls over its edge.
    const p = done ? 1 : Math.pow(clamp(((t - k * STEP) / STEP) * 1.22), 2.4);
    const angle = (p * Math.PI) / 2;
    const pivot = x0 + S / 2 + k * S;
    const cx = pivot + r * Math.cos((3 * Math.PI) / 4 - angle);
    const cy = r * Math.sin((3 * Math.PI) / 4 - angle);
    const inOut = clamp(t / 0.3) * (t > LOOP - 0.5 ? leave(clamp((t - (LOOP - 0.5)) / 0.4)) : 1);
    mesh.position.set(cx, cy, 0);
    mesh.rotation.z = -((k * Math.PI) / 2 + angle);
    mesh.scale.setScalar(Math.max(0.001, inOut));
    const world = mesh.getWorldPosition(new THREE.Vector3());
    under.height(world.x, world.z, (cy - S / 2) * 3, inOut);
  };
}

const IDEAS = { fall: stonesFall, build: settingOut, turn: turntable, lamp: lampMoves, roll: stoneRolls };
const stages = [];

function night(on) {
  for (const s of stages) {
    s.pool.visible = on;
    s.catcher.material.color.set(on ? 0x05080a : 0x4b5246);
    s.catcher.material.opacity = on ? 0.6 : 0.36;
    s.sky.intensity = on ? 1.0 : 1.25;
    s.dark = on ? 0.6 : 0.42;
  }
}

function start() {
  for (const canvas of document.querySelectorAll('canvas[data-loader]')) {
    try {
      const stage = makeStage(canvas);
      (IDEAS[canvas.dataset.loader] ?? stonesFall)(stage);
      stages.push(stage);
    } catch (error) {
      // No 3D on this computer: say so instead of leaving an empty box.
      canvas.insertAdjacentHTML('afterend', '<p class="no3d">This browser could not start the 3D picture.</p>');
      console.error(error);
    }
  }
  night(false);
  // Only the ones on screen are drawn.
  const watch = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const s = stages.find((x) => x.canvas === e.target);
      if (s) s.seen = e.isIntersecting;
    }
  });
  for (const s of stages) watch.observe(s.canvas);
  const begin = performance.now();
  const frame = (now) => {
    const time = (now - begin) / 1000;
    for (const s of stages) {
      if (!s.seen) continue;
      s.update(time);
      s.renderer.render(s.scene, s.camera);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

window.umbraLoaders = { night, stages };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
