import * as THREE from 'three';
import {
  TEST_PUZZLE,
  castShadows,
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

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const countLabel = document.getElementById('count') as HTMLElement;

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

const margin = 0.6;
const span = size + margin;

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
      if (onSideWall) {
        mesh.rotation.y = Math.PI / 2;
        mesh.position.set(0.01, z + 0.5, i + 0.5);
      } else {
        mesh.position.set(i + 0.5, z + 0.5, 0.01);
      }
      scene.add(mesh);
      row.push({ mesh, mat });
    }
    rows.push(row);
  }
  return rows;
}

const frontCells = makeShadowCells(false);
const sideCells = makeShadowCells(true);

function paintShadows(): void {
  const cast = castShadows(size, sculpture);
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
        m.makeTranslation(x + 0.5, z + 0.5, y + 0.5);
        cubes.setMatrixAt(slot, m);
        cubes.setColorAt(slot, tintFor(i));
        slotToCell.push(i);
        slot++;
      }
  cubes.count = slot;
  cubes.instanceMatrix.needsUpdate = true;
  if (cubes.instanceColor) cubes.instanceColor.needsUpdate = true;
  countLabel.textContent = String(countCubes(sculpture));
}

// ----- Camera: fit the whole corner on any screen shape -----

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;

  const target = new THREE.Vector3(span * 0.42, span * 0.42, span * 0.42);
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const needWide = (span * 0.78) / (half * camera.aspect);
  const needTall = (span * 0.8) / half;
  const distance = Math.max(needWide, needTall);
  const dir = new THREE.Vector3(1, 0.72, 1).normalize();
  camera.position.copy(target).addScaledVector(dir, distance);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  draw();
}

function draw(): void {
  renderer.render(scene, camera);
}

rebuildBlock();
paintShadows();
window.addEventListener('resize', resize);
resize();
