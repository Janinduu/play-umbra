import * as THREE from 'three';

// Step 1 placeholder: one slowly turning block. It proves three.js loads and
// draws inside the Reddit post on this device. The real game replaces it.
const canvas = document.getElementById('stage') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b1d22);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(3.2, 2.6, 4.2);
camera.lookAt(0, 0, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3a44, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(3, 5, 2);
scene.add(sun);

const block = new THREE.Mesh(
  new THREE.BoxGeometry(1.6, 1.6, 1.6),
  new THREE.MeshStandardMaterial({ color: 0xe9e3d6, roughness: 0.6 })
);
scene.add(block);

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

renderer.setAnimationLoop((ms) => {
  if (!reduceMotion) block.rotation.y = ms * 0.0004;
  renderer.render(scene, camera);
});
