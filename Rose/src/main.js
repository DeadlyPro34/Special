import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createMeshMaterial, createPointMaterial, createLineMaterial } from './shaders.js';
import { buildRoseBouquet } from './bouquet.js';

const container = document.getElementById('canvas-container');

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 1);
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

const INITIAL_CAM_POS = new THREE.Vector3(0.0, -0.18, 8.8);
const INITIAL_TARGET = new THREE.Vector3(0.0, -0.22, 0.0);

const camera = new THREE.PerspectiveCamera(
  42,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.copy(INITIAL_CAM_POS);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(INITIAL_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 2.0;
controls.maxDistance = 16;
controls.autoRotateSpeed = 0.8;
controls.update();

const sharedUniforms = {
  uTime: { value: 0 },
  uWindStrength: { value: 1.0 },
  uPointScale: { value: 1.0 },
  uLineOpacity: { value: 1.0 },
  uPixelRatio: { value: pixelRatio },
};

const meshMaterial = createMeshMaterial(sharedUniforms);
const pointMaterial = createPointMaterial(sharedUniforms);
const lineMaterial = createLineMaterial(sharedUniforms);

let currentMesh = null;
let currentPoints = null;
let currentLines = null;
let currentSeed = 204;
let currentPalette = 'crimson';

function loadBouquet(seed, palette) {
  if (currentMesh) {
    scene.remove(currentMesh);
    currentMesh.geometry.dispose();
  }
  if (currentPoints) {
    scene.remove(currentPoints);
    currentPoints.geometry.dispose();
  }
  if (currentLines) {
    scene.remove(currentLines);
    currentLines.geometry.dispose();
  }

  const { meshGeometry, pointGeometry, lineGeometry } = buildRoseBouquet(seed, palette);

  currentMesh = new THREE.Mesh(meshGeometry, meshMaterial);
  currentMesh.renderOrder = 0;
  scene.add(currentMesh);

  currentPoints = new THREE.Points(pointGeometry, pointMaterial);
  currentPoints.renderOrder = 1;
  scene.add(currentPoints);

  currentLines = new THREE.LineSegments(lineGeometry, lineMaterial);
  currentLines.renderOrder = 2;
  scene.add(currentLines);
}

loadBouquet(currentSeed, currentPalette);

// UI Controls
const togglePanelBtn = document.getElementById('toggle-panel');
const controlsPanel = document.getElementById('controls-panel');
const paletteSelect = document.getElementById('ctrl-palette');
const windSlider = document.getElementById('ctrl-wind');
const pointSizeSlider = document.getElementById('ctrl-point-size');
const lineOpacitySlider = document.getElementById('ctrl-line-opacity');
const orbitCheckbox = document.getElementById('ctrl-orbit');
const resetBtn = document.getElementById('btn-reset');
const regenBtn = document.getElementById('btn-regenerate');

togglePanelBtn.addEventListener('click', () => {
  controlsPanel.classList.toggle('collapsed');
});

paletteSelect.addEventListener('change', (e) => {
  currentPalette = e.target.value;
  loadBouquet(currentSeed, currentPalette);
});

windSlider.addEventListener('input', (e) => {
  sharedUniforms.uWindStrength.value = parseFloat(e.target.value);
});

pointSizeSlider.addEventListener('input', (e) => {
  sharedUniforms.uPointScale.value = parseFloat(e.target.value);
});

lineOpacitySlider.addEventListener('input', (e) => {
  sharedUniforms.uLineOpacity.value = parseFloat(e.target.value);
});

orbitCheckbox.addEventListener('change', (e) => {
  controls.autoRotate = e.target.checked;
});

resetBtn.addEventListener('click', () => {
  camera.position.copy(INITIAL_CAM_POS);
  controls.target.copy(INITIAL_TARGET);
  controls.update();
});

regenBtn.addEventListener('click', () => {
  currentSeed = (currentSeed * 1664525 + 1013904223) >>> 0;
  loadBouquet(currentSeed, currentPalette);
});

window.addEventListener('resize', () => {
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  sharedUniforms.uPixelRatio.value = pr;
  renderer.setPixelRatio(pr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  sharedUniforms.uTime.value = clock.getElapsedTime();
  controls.update();
  renderer.render(scene, camera);
}
animate();

