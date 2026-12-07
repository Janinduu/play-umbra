// Small pictures of sculptures, for the rows of the board.
//
// A row used to say only a name, a number and a medal: nothing told a player that every
// row hides a different sculpture, or that a tap shows it (the user, 28 Nov 2026, E-083).
// Now each row carries a small picture of that player's sculpture: the real cubes, with
// the game's own stone, lit by the same lamp, always seen from the same corner so that
// two sculptures can be compared at a glance.
//
// The pictures are drawn by a second, small 3D drawer of their own, so the big picture of
// the game is never disturbed. If a phone cannot give us that second drawer, the rows
// simply stay without pictures.

import * as THREE from 'three';

/** A picture is drawn this many points wide and high: well over twice its place in the strip, sharp on every phone. */
const PIXELS = 156;
/**
 * How much room the picture leaves around the whole block: 0.766 would let the block touch the
 * picture's top and bottom edge. At 0.95 no cube of any sculpture can reach the frame, the
 * top left corner where the place number stands, or the label "You" on the lower edge
 * (a player, 5 Dec, E-106: frame and number were overlapped).
 * If this or the strip's picture size (`.shot` in game.css) changes, look again at the preview
 * pages "board-full-...": they show whole blocks, the largest a sculpture can be.
 */
const ROOM_AROUND = 0.95;

type Drawer = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  stones: THREE.InstancedMesh | null;
  /** The block size the stones and the camera are set up for. */
  size: number;
};

/** Undefined: not tried yet. Null: this phone cannot do it. */
let drawer: Drawer | null | undefined;

function makeDrawer(): Drawer | null {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = PIXELS;
    canvas.height = PIXELS;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(PIXELS, PIXELS, false);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    // The game's lamp, from the front left and a little above. The sky is dimmer than in the game:
    // at this small size the three sides of a cube must differ clearly, or the shape cannot be read.
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8f867a, 0.55));
    const lamp = new THREE.DirectionalLight(0xfff3e2, 2.9);
    lamp.position.set(3.4, 11, 5.4);
    scene.add(lamp);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    return { renderer, scene, camera, stones: null, size: 0 };
  } catch {
    return null;
  }
}

/**
 * Draw one sculpture into a row's small canvas.
 * `kept` are the cells still standing, numbered as everywhere in the game (x, then y, then z upward).
 * `shape` and `map` are the game's own stone and marble. Returns false if no picture could be drawn.
 */
export function drawSculpture(
  into: HTMLCanvasElement,
  size: number,
  kept: readonly number[],
  shape: THREE.BufferGeometry,
  map: THREE.Texture | null
): boolean {
  if (drawer === undefined) drawer = makeDrawer();
  const d = drawer;
  if (!d) return false;
  try {
    if (d.size !== size || !d.stones) {
      if (d.stones) {
        d.scene.remove(d.stones);
        (d.stones.material as THREE.Material).dispose();
      }
      const stone = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, map });
      d.stones = new THREE.InstancedMesh(shape, stone, size ** 3);
      d.scene.add(d.stones);
      d.size = size;
      // Seen from the same corner as the room, and framed on the whole block: every picture of
      // one puzzle shows its sculpture in the same place and at the same size.
      const middle = new THREE.Vector3(size / 2, size / 2, size / 2);
      const reach = size * ROOM_AROUND;
      d.camera.left = -reach;
      d.camera.right = reach;
      d.camera.top = reach;
      d.camera.bottom = -reach;
      d.camera.position.copy(middle).add(new THREE.Vector3(1, 0.72, 1).normalize().multiplyScalar(30));
      d.camera.lookAt(middle);
      d.camera.updateProjectionMatrix();
    }
    const material = d.stones.material as THREE.MeshStandardMaterial;
    if (material.map !== map) {
      // The marble photo arrived after the first pictures were drawn.
      material.map = map;
      material.needsUpdate = true;
    }
    const m = new THREE.Matrix4();
    let n = 0;
    for (const cell of kept) {
      if (!Number.isInteger(cell) || cell < 0 || cell >= size ** 3) continue;
      const x = cell % size;
      const y = Math.floor(cell / size) % size;
      const z = Math.floor(cell / (size * size));
      m.makeTranslation(x + 0.5, z + 0.5, y + 0.5);
      d.stones.setMatrixAt(n, m);
      n++;
    }
    d.stones.count = n;
    d.stones.instanceMatrix.needsUpdate = true;
    d.renderer.render(d.scene, d.camera);
    into.width = PIXELS;
    into.height = PIXELS;
    const pen = into.getContext('2d');
    if (!pen) return false;
    pen.clearRect(0, 0, PIXELS, PIXELS);
    pen.drawImage(d.renderer.domElement, 0, 0);
    return true;
  } catch {
    // Something this phone cannot do. No pictures from here on; the rows work without them.
    drawer = null;
    return false;
  }
}
