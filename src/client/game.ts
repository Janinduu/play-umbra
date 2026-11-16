import * as THREE from 'three';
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
import { dayCount, dayNumberAt, puzzleForDay, weekdayName } from '../shared/daily';

// Logic space has z up; three.js has y up. Logic (x, y, z) -> three (x, z, y).

const COLORS = {
  background: 0x1d2a33,
  wall: 0xe3d6bd,
  wallShadow: 0x39405a,
  wallLeak: 0xffc93c,
  floor: 0xa9825c,
  marble: 0xf6f1e7,
};

/** Test only: lets us flip through the days. "today" means follow the real calendar. */
function savedDay(): number {
  try {
    const v = window.localStorage.getItem('umbra-test-day');
    if (v !== null && /^\d+$/.test(v)) return Number(v) % dayCount();
  } catch {
    // Storage can be switched off; then we just use today.
  }
  return dayNumberAt(Date.now());
}
const daily = puzzleForDay(savedDay());
const puzzle: Puzzle = daily.puzzle;
/** Fewest cubes found ahead of time by our search (tools/solver.ts). */
const bestKnown = daily.info.goal;
const size = puzzle.size;
const sculpture: Sculpture = fullBlock(puzzle);
/** Cells chipped so far, newest last, for Undo. */
const history: number[] = [];
/** How far the block stands from each wall, so its shadows are not hidden behind it. */
const gap = size;

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const countLabel = document.getElementById('count') as HTMLElement;
const undoButton = document.getElementById('undo') as HTMLButtonElement;
const hint = document.getElementById('hint') as HTMLElement;
const bestLabel = document.getElementById('best') as HTMLElement;
const sizeButton = document.getElementById('size') as HTMLButtonElement;
bestLabel.textContent = String(bestKnown);
sizeButton.textContent = 'Day ' + (daily.day + 1) + ' \u00b7 ' + weekdayName(daily.day) + ' \u203a';
sizeButton.addEventListener('click', () => {
  try {
    window.localStorage.setItem('umbra-test-day', String((daily.day + 1) % dayCount()));
  } catch {
    return;
  }
  window.location.reload();
});
document.getElementById('title')!.textContent = daily.info.frontName + ' & ' + daily.info.sideName;

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const HINT_START = 'Tap a cube to remove it. Drag to turn.';
/** The line that is shown when no short message is on screen. */
let steadyLine = HINT_START;
let hintTimer = 0;
const MESSAGE_MS = 2400;
const FADE_MS = 350;

/** Show a line under the picture. Short messages fade away by themselves. */
function say(text: string, stay: boolean): void {
  window.clearTimeout(hintTimer);
  hint.textContent = text;
  hint.classList.remove('faded');
  if (stay) {
    steadyLine = text;
    return;
  }
  hintTimer = window.setTimeout(() => {
    hint.classList.add('faded');
    hintTimer = window.setTimeout(() => {
      hint.textContent = steadyLine;
      hint.classList.remove('faded');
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

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.background);

const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

scene.add(new THREE.HemisphereLight(0xfff6e6, 0x6a5a48, 1.25));
const lamp = new THREE.DirectionalLight(0xfff0d8, 2.0);
lamp.position.set(size * 1.2, size * 2.2, size * 0.7);
scene.add(lamp);

// ----- Room: floor and two walls -----

function addPanel(w: number, h: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ color, roughness: 0.95 })
  );
  scene.add(mesh);
  return mesh;
}

const margin = 0.5;
const span = size * 2 + margin;

const floor = addPanel(span, span, COLORS.floor);
floor.rotation.x = -Math.PI / 2;
floor.position.set(span / 2, 0, span / 2);

// Wall at logic y = 0 (three z = 0), carries the front shadow.
const wallHeight = size + 1;
const frontWall = addPanel(span, wallHeight, COLORS.wall);
frontWall.position.set(span / 2, wallHeight / 2, 0);

// Wall at logic x = 0 (three x = 0), carries the side shadow.
const sideWall = addPanel(span, wallHeight, COLORS.wall);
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
  cell.mat.opacity = dark ? 0.92 : 0.85;
}

// ----- The marble block -----

/** A plain face with a thin darker line round the edge, drawn by our own code. */
function makeFaceTexture(): THREE.CanvasTexture {
  const px = 128;
  const c = document.createElement('canvas');
  c.width = px;
  c.height = px;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, px, px);
  g.strokeStyle = 'rgba(96, 78, 58, 0.55)';
  g.lineWidth = 5;
  g.strokeRect(0, 0, px, px);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Full-size cubes, so there are no gaps to see through.
const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);
const cubeMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.55,
  map: makeFaceTexture(),
});
const cubes = new THREE.InstancedMesh(cubeGeometry, cubeMaterial, size ** 3);
scene.add(cubes);

/** instance slot -> cell index, so a tap can be traced back to a cube. */
const slotToCell: number[] = [];
/** The cube currently under the finger, or -1. It is shown in a warm tint. */
let touchedCell = -1;
const TOUCH_COLOR = new THREE.Color(0xf2c46b);
const REFUSE_COLOR = new THREE.Color(0xd9705a);
const SPLIT_COLOR = new THREE.Color(0x9db3c8);

function tintFor(index: number): THREE.Color {
  // Small fixed variation per cube so the block does not look like plastic.
  const n = Math.sin(index * 12.9898) * 43758.5453;
  const f = 0.94 + (n - Math.floor(n)) * 0.06;
  return new THREE.Color(COLORS.marble).multiplyScalar(f);
}

function rebuildBlock(): void {
  const m = new THREE.Matrix4();
  slotToCell.length = 0;
  let slot = 0;
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = cellIndex(size, x, y, z);
        if (!sculpture[i]) continue;
        let dx = 0;
        let dy = 0;
        let dz = 0;
        let color = i === touchedCell ? TOUCH_COLOR : tintFor(i);
        if (refusal) {
          const age = Math.min(1, (performance.now() - refusal.start) / REFUSAL_MS);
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
        slotToCell.push(i);
        slot++;
      }
  cubes.count = slot;
  cubes.instanceMatrix.needsUpdate = true;
  if (cubes.instanceColor) cubes.instanceColor.needsUpdate = true;
  cubes.computeBoundingSphere();
  countLabel.textContent = String(countCubes(sculpture));
  undoButton.disabled = history.length === 0;
}

// ----- Camera: turns around the block, and fits block plus shadows on screen -----

const BASE_YAW = Math.PI / 4;
const PITCH_MIN = THREE.MathUtils.degToRad(12);
const PITCH_MAX = THREE.MathUtils.degToRad(72);
let yaw = BASE_YAW;
let pitch = THREE.MathUtils.degToRad(30);
let distance = 20;


/** What the camera looks at: between the block and its shadows. */
const lookTarget = new THREE.Vector3();

function placeCamera(): void {
  const flat = Math.cos(pitch) * distance;
  camera.position.set(
    lookTarget.x + Math.sin(yaw) * flat,
    lookTarget.y + Math.sin(pitch) * distance,
    lookTarget.z + Math.cos(yaw) * flat
  );
  camera.lookAt(lookTarget);
  camera.updateMatrixWorld();
}

/** Points that must stay on screen: the corners of the floor, the walls and the block. */
function keyPoints(): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (const a of [0, span]) for (const b of [0, span]) pts.push(new THREE.Vector3(a, 0, b));
  pts.push(
    new THREE.Vector3(0, wallHeight, 0),
    new THREE.Vector3(span, wallHeight, 0),
    new THREE.Vector3(0, wallHeight, span)
  );
  for (const a of [gap, gap + size])
    for (const b of [gap, gap + size]) pts.push(new THREE.Vector3(a, size, b));
  return pts;
}

function fitCamera(): void {
  lookTarget.set(gap * 0.5 + size / 2, size * 0.5, gap * 0.5 + size / 2);
  // Try every direction the player can turn to, and keep the distance that
  // fits the room in all of them. Then nothing ever slides under the words.
  const keepPitch = pitch;
  const pts = keyPoints();
  let need = 0;
  for (const tryPitch of [PITCH_MIN, THREE.MathUtils.degToRad(35), PITCH_MAX]) {
    for (let turn = 0; turn < 12; turn++) {
      yaw = (turn / 12) * Math.PI * 2;
      pitch = tryPitch;
      distance = 60;
      for (let pass = 0; pass < 4; pass++) {
        placeCamera();
        camera.updateProjectionMatrix();
        let most = 0;
        for (const p of pts) {
          const n = p.clone().project(camera);
          most = Math.max(most, Math.abs(n.x) / 0.97, Math.abs(n.y) / 0.97);
        }
        distance *= most;
      }
      need = Math.max(need, distance);
    }
  }
  distance = need;
  pitch = keepPitch;
  yaw = BASE_YAW;
  placeCamera();
}

function resize(): void {
  // The picture lives in the band between the top row and the words at the bottom.
  const w = Math.max(1, canvas.clientWidth);
  const h = Math.max(1, canvas.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const keepYaw = yaw;
  fitCamera();
  yaw = keepYaw;
  placeCamera();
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
  if (cell === touchedCell) return;
  touchedCell = cell;
  rebuildBlock();
  draw();
}

canvas.addEventListener('pointerdown', (e) => {
  if (press) return;
  canvas.setPointerCapture(e.pointerId);
  press = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    lastX: e.clientX,
    lastY: e.clientY,
    dragging: false,
  };
  setTouched(cellAt(e.clientX, e.clientY));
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
  const cell = touchedCell;
  touchedCell = -1;
  // A chip only counts when the finger lifts on the same cube it pressed.
  if (chip && !wasDrag && cell >= 0 && cellAt(e.clientX, e.clientY) === cell) tryChip(cell);
  rebuildBlock();
  draw();
}

function tryChip(cell: number): void {
  const result = checkRemove(puzzle, sculpture, cell);
  if (result === 'ok') {
    sculpture[cell] = false;
    history.push(cell);
    paintShadows();
    popCube(cell);
    bumpCounter();
    cheer();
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
    say('A shadow needs this cube.', false);
  } else if (result === 'falls-apart') {
    const loose = looseAfterRemove(size, sculpture, cell);
    showRefusal({
      cells: new Set(),
      split: driftFor(cell, loose),
      refused: cell,
      start: performance.now(),
      preview: null,
    });
    say('It would break apart.', false);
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

/** What to say after a good chip. Mostly nothing: the big number already tells the score. */
function cheer(): void {
  const left = countCubes(sculpture);
  if (!anyRemovable(puzzle, sculpture)) {
    if (left < bestKnown) say('You beat the goal!', true);
    else if (left === bestKnown) say('Goal reached!', true);
    else say('No more moves. Undo to try again.', true);
    return;
  }
  if (left <= bestKnown) {
    say('Goal reached!', true);
    return;
  }
  steadyLine = '';
  if (left <= bestKnown + 2) say('Almost there!', false);
  else if (history.length === 1) say('Nice! Fewer cubes is better.', false);
  else say('', true);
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
};
const flying: Flying[] = [];
const crumbMaterial = new THREE.MeshStandardMaterial({ color: COLORS.marble, roughness: 0.6 });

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
  const add = (scale: number, speed: THREE.Vector3, life: number): void => {
    const mesh = new THREE.Mesh(cubeGeometry, crumbMaterial);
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
    });
  };
  add(1, away.clone().multiplyScalar(2.2).setY(2.4), 380);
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
    const t = (now - f.start) / 1000;
    const age = (now - f.start) / f.life;
    if (age >= 1) {
      scene.remove(f.mesh);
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
function kick(): void {
  if (running) return;
  running = true;
  requestAnimationFrame(frame);
}

function frame(): void {
  const now = performance.now();
  let busy = false;
  if (refusal) {
    if (now - refusal.start >= REFUSAL_MS) {
      refusal = null;
      paintShadows();
    } else {
      busy = true;
    }
    rebuildBlock();
  }
  if (moveFlying(now)) busy = true;
  draw();
  if (busy) requestAnimationFrame(frame);
  else running = false;
}

canvas.addEventListener('pointerup', (e) => endPress(e, true));
canvas.addEventListener('pointercancel', (e) => endPress(e, false));

undoButton.addEventListener('click', () => {
  const cell = history.pop();
  if (cell === undefined) return;
  sculpture[cell] = true;
  refusal = null;
  say(history.length === 0 ? HINT_START : '', true);
  paintShadows();
  rebuildBlock();
  draw();
});



placeShadowCells();
rebuildBlock();
paintShadows();
window.addEventListener('resize', resize);
resize();
// The first picture is drawn: lift the cover.
document.getElementById('cover')?.classList.add('gone');
