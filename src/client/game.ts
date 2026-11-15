import * as THREE from 'three';
import {
  TEST_PUZZLE,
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

// Logic space has z up; three.js has y up. Logic (x, y, z) -> three (x, z, y).

const COLORS = {
  background: 0x191b20,
  wall: 0x8f8a80,
  wallShadow: 0x24262b,
  wallLeak: 0xf2c46b,
  floor: 0x6f6b63,
  marble: 0xece7dc,
};

const puzzle: Puzzle = TEST_PUZZLE;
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
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const HINT_START = 'Tap a cube to chip it. Drag to turn.';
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

scene.add(new THREE.HemisphereLight(0xffffff, 0x4a4640, 1.0));
const lamp = new THREE.DirectionalLight(0xfff4e2, 2.2);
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
const frontWall = addPanel(span, span, COLORS.wall);
frontWall.position.set(span / 2, span / 2, 0);

// Wall at logic x = 0 (three x = 0), carries the side shadow.
const sideWall = addPanel(span, span, COLORS.wall);
sideWall.rotation.y = Math.PI / 2;
sideWall.position.set(0, span / 2, span / 2);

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

const cubeGeometry = new THREE.BoxGeometry(0.97, 0.97, 0.97);
const cubeMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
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
            const out = reduceMotion ? 0 : Math.sin(age * Math.PI) * 0.45;
            dx = drift[0] * out;
            dy = drift[1] * out;
            dz = drift[2] * out;
            color = SPLIT_COLOR;
          } else if (refusal.cells.has(i) && !reduceMotion) {
            const shake = Math.sin(age * 60) * 0.06 * (1 - age);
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
const YAW_RANGE = THREE.MathUtils.degToRad(38);
const PITCH_MIN = THREE.MathUtils.degToRad(18);
const PITCH_MAX = THREE.MathUtils.degToRad(58);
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

/** Points that must stay on screen: the block and both shadow areas. */
function keyPoints(): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (const h of [0, size]) {
    for (const a of [gap, gap + size]) {
      for (const b of [gap, gap + size]) pts.push(new THREE.Vector3(a, h, b));
      pts.push(new THREE.Vector3(a, h, 0), new THREE.Vector3(0, h, a));
    }
  }
  return pts;
}

function fitCamera(): void {
  lookTarget.set(gap * 0.5 + size / 2, size * 0.5, gap * 0.5 + size / 2);
  // Start far away, measure how much of the screen the scene fills, then move in.
  yaw = BASE_YAW;
  distance = 60;
  for (let pass = 0; pass < 4; pass++) {
    placeCamera();
    camera.updateProjectionMatrix();
    let most = 0;
    for (const p of keyPoints()) {
      const n = p.clone().project(camera);
      most = Math.max(most, Math.abs(n.x) / 0.94, Math.abs(n.y) / 0.8);
    }
    distance *= most;
  }
  placeCamera();
}

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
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

type Press = { id: number; x: number; y: number; yaw: number; pitch: number; dragging: boolean };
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
  press = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch, dragging: false };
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
  if (!press.dragging) return;
  yaw = THREE.MathUtils.clamp(press.yaw - dx * 0.008, BASE_YAW - YAW_RANGE, BASE_YAW + YAW_RANGE);
  pitch = THREE.MathUtils.clamp(press.pitch + dy * 0.006, PITCH_MIN, PITCH_MAX);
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
    hint.textContent = anyRemovable(puzzle, sculpture)
      ? HINT_START
      : 'Nothing more can go. ' + countCubes(sculpture) + ' cubes left.';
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
    hint.textContent = 'A shadow needs that cube.';
  } else if (result === 'falls-apart') {
    const loose = looseAfterRemove(size, sculpture, cell);
    showRefusal({
      cells: new Set(),
      split: driftFor(cell, loose),
      refused: cell,
      start: performance.now(),
      preview: null,
    });
    hint.textContent = 'It would break in two. Keep it in one piece.';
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
  const tick = (): void => {
    if (refusal !== r) return;
    if (performance.now() - r.start >= REFUSAL_MS) {
      refusal = null;
      paintShadows();
      rebuildBlock();
      draw();
      return;
    }
    rebuildBlock();
    draw();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

canvas.addEventListener('pointerup', (e) => endPress(e, true));
canvas.addEventListener('pointercancel', (e) => endPress(e, false));

undoButton.addEventListener('click', () => {
  const cell = history.pop();
  if (cell === undefined) return;
  sculpture[cell] = true;
  refusal = null;
  hint.textContent = HINT_START;
  paintShadows();
  rebuildBlock();
  draw();
});



placeShadowCells();
rebuildBlock();
paintShadows();
window.addEventListener('resize', resize);
resize();
