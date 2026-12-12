import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const HIQ = !IS_TOUCH && !Q.get('lowq');
const PREFIX = 'pbrawl1v1-';
const MAX_PLAYERS = 8;

// ================= renderer =================
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!Q.get('test') });
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_TOUCH ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = HIQ ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.45;
scene.fog = new THREE.Fog(0x8a4f96, 70, 280);
const BASE_FOV = 78;
const camera = new THREE.PerspectiveCamera(BASE_FOV, innerWidth / innerHeight, 0.05, 600);
camera.rotation.order = 'YXZ';
scene.add(camera);
let composer = null;
if (HIQ) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.4, 0.45, 0.9));
  composer.addPass(new OutputPass());
}
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); composer && composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

// golden-hour lighting
scene.add(new THREE.HemisphereLight(0xffd6f2, 0x3a1a5a, 0.75));
const sun = new THREE.DirectionalLight(0xffb27a, 2.6);
sun.position.set(-55, 42, -45); sun.castShadow = true;
sun.shadow.mapSize.set(HIQ ? 2048 : 1024, HIQ ? 2048 : 1024);
Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 160 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun);
const fill = new THREE.DirectionalLight(0x8a7dff, 0.6); fill.position.set(40, 20, 50); scene.add(fill);

// sky dome (sunset gradient + sun glow)
{
  const g = new THREE.SphereGeometry(500, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: sun.position.clone().normalize() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 sunDir;
      void main(){ float h = vP.y;
        vec3 top = vec3(0.10,0.04,0.25), mid = vec3(0.55,0.22,0.55), hor = vec3(1.0,0.55,0.38);
        vec3 c = mix(hor, mid, smoothstep(0.0,0.25,h)); c = mix(c, top, smoothstep(0.2,0.8,h));
        c = mix(c, vec3(0.25,0.1,0.3), smoothstep(0.0,-0.3,h));
        float s = max(dot(vP, normalize(sunDir)),0.);
        c += vec3(1.0,0.75,0.45)*pow(s,400.)*3. + vec3(1.0,0.5,0.3)*pow(s,8.)*0.35;
        gl_FragColor = vec4(c,1.); }`
  });
  scene.add(new THREE.Mesh(g, m));
}

// ================= procedural textures (all original) =================
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; return t;
}
function noise(x, w, h, a = 0.08) { const d = x.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * 255 * a; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); }
const TEX = {
  floor: canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#2a1340'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#5a2c86' : '#4f2577'; x.fillRect(i * 128 + 3, j * 128 + 3, 122, 122); }
    noise(x, w, h, 0.07);
  }),
  wall: canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#6b34b6'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#5a2a9c'; for (let j = 0; j < 4; j++) x.fillRect(0, j * 64 + 60, w, 4);
    x.fillStyle = '#7d45cc'; for (let j = 0; j < 4; j++) x.fillRect(0, j * 64, w, 3);
    x.fillStyle = '#3b1a66'; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(i * 64 + 8, j * 64 + 10, 3, 0, 7); x.fill(); }
    noise(x, w, h, 0.05);
  }),
  grate: canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = '#3d2163'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#6a40a3'; x.lineWidth = 5;
    for (let i = -w; i < w * 2; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); }
    x.strokeStyle = '#2a1347'; x.lineWidth = 3; x.strokeRect(0, 0, w, h);
    noise(x, w, h, 0.05);
  }),
  crate: canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#4a2478'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#8a5bd1'; x.lineWidth = 18; x.strokeRect(9, 9, w - 18, h - 18);
    x.lineWidth = 14; x.beginPath(); x.moveTo(18, 18); x.lineTo(w - 18, h - 18); x.stroke();
    x.fillStyle = '#ffcf4d'; x.font = 'bold 30px sans-serif'; x.fillText('⚠', w - 58, 52);
    noise(x, w, h, 0.09);
  }, false),
  concrete: canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#8b74c9'; x.fillRect(0, 0, w, h); noise(x, w, h, 0.12); x.fillStyle = '#7360b0'; x.fillRect(0, 0, w, 10); }),
};
const MAT = {
  floor: new THREE.MeshStandardMaterial({ map: TEX.floor, roughness: 0.55, metalness: 0.05 }),
  wall: new THREE.MeshStandardMaterial({ map: TEX.wall, roughness: 0.75 }),
  grate: new THREE.MeshStandardMaterial({ map: TEX.grate, roughness: 0.7, metalness: 0.15 }),
  crate: new THREE.MeshStandardMaterial({ map: TEX.crate, roughness: 0.7 }),
  concrete: new THREE.MeshStandardMaterial({ map: TEX.concrete, roughness: 0.9 }),
  rail: new THREE.MeshStandardMaterial({ color: 0xc8a8ff, roughness: 0.3, metalness: 0.7 }),
  step: new THREE.MeshStandardMaterial({ map: TEX.grate, roughness: 0.7, metalness: 0.15, color: 0xc9b2ef }),
  barrier: new THREE.MeshStandardMaterial({ color: 0x9b5de5, roughness: 0.6 }),
  neonPink: new THREE.MeshStandardMaterial({ color: 0xff4fd8, emissive: 0xff4fd8, emissiveIntensity: 2.2 }),
  neonCyan: new THREE.MeshStandardMaterial({ color: 0x4fe9ff, emissive: 0x4fe9ff, emissiveIntensity: 2.2 }),
};
const TILE = { floor: 4, wall: 4, grate: 2, concrete: 4, step: 1.5 };

// ================= arena: three purple levels =================
const solids = [], rayMeshes = [];
function scaleUV(geo, w, h, d, tile) {
  const uv = geo.attributes.uv; const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  uv.needsUpdate = true;
}
function box(x, y, z, w, h, d, mat = 'concrete', solid = true) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (TILE[mat]) scaleUV(geo, w, h, d, TILE[mat]);
  const m = new THREE.Mesh(geo, MAT[mat]);
  m.position.set(x, y + h / 2, z); m.castShadow = solid; m.receiveShadow = true;
  scene.add(m);
  if (solid) { solids.push({ min: new THREE.Vector3(x - w / 2, y, z - d / 2), max: new THREE.Vector3(x + w / 2, y + h, z + d / 2) }); rayMeshes.push(m); }
  return m;
}
const neon = (x, y, z, w, h, d, c = 'neonPink') => { const m = box(x, y, z, w, h, d, c, false); m.castShadow = false; return m; };
const S = 28, F2 = 4.2, F3 = 8.4;
box(0, -1, 0, S * 2, 1, S * 2, 'floor');
// outer walls + neon trim
box(0, 0, -S, S * 2 + 1, 12, 1, 'wall'); box(0, 0, S, S * 2 + 1, 12, 1, 'wall');
box(-S, 0, 0, 1, 12, S * 2, 'wall'); box(S, 0, 0, 1, 12, S * 2, 'wall');
neon(0, 11.6, -S + 0.55, S * 2, 0.15, 0.1); neon(0, 11.6, S - 0.55, S * 2, 0.15, 0.1); neon(-S + 0.55, 11.6, 0, 0.1, 0.15, S * 2); neon(S - 0.55, 11.6, 0, 0.1, 0.15, S * 2);
// ---- Level 2: ring catwalk ----
const slab = (x, z, w, d, top, mat = 'grate') => box(x, top - 0.4, z, w, 0.4, d, mat);
slab(0, -24, S * 2 - 1, 7, F2); slab(0, 24, S * 2 - 1, 7, F2);
slab(-24, 0, 7, 41, F2); slab(24, 0, 7, 41, F2);
neon(0, F2 - 0.35, -20.45, 41, 0.1, 0.1, 'neonCyan'); neon(0, F2 - 0.35, 20.45, 41, 0.1, 0.1, 'neonCyan');
neon(-20.45, F2 - 0.35, 0, 0.1, 0.1, 41, 'neonCyan'); neon(20.45, F2 - 0.35, 0, 0.1, 0.1, 41, 'neonCyan');
// ---- Level 3: center tower + corner sniper nests ----
slab(0, 0, 12, 12, F3); slab(0, -8.75, 3.5, 5.5, F3); slab(0, 8.75, 3.5, 5.5, F3);
slab(-23.5, -23.5, 8, 8, F3); slab(23.5, 23.5, 8, 8, F3);
for (const [x, z, w, d] of [[0, -6.05, 12, 0.1], [0, 6.05, 12, 0.1], [-6.05, 0, 0.1, 12], [6.05, 0, 0.1, 12]]) neon(x, F3 - 0.35, z, w, 0.1, d);
neon(-19.45, F3 - 0.35, -23.5, 0.1, 0.1, 8); neon(-23.5, F3 - 0.35, -19.45, 8, 0.1, 0.1); neon(19.45, F3 - 0.35, 23.5, 0.1, 0.1, 8); neon(23.5, F3 - 0.35, 19.45, 8, 0.1, 0.1);
// pillars
for (const [x, z] of [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]]) box(x, 0, z, 0.9, F3 - 0.4, 0.9, 'concrete');
for (const [x, z] of [[0, -9], [0, 9], [-19.9, -19.9], [19.9, 19.9]]) box(x, 0, z, 0.8, (Math.abs(x) > 10 ? F3 : F2) - 0.4, 0.8, 'concrete');
for (const [x, z] of [[-21, -6], [-21, 6], [21, -6], [21, 6], [-10, -21], [10, -21], [-10, 21], [10, 21], [-21, -17], [21, 17], [-17, 21], [17, -21]]) box(x, 0, z, 0.8, F2 - 0.4, 0.8, 'concrete');
// railings (with gaps at stair tops)
const railX = (x0, x1, z, y) => box((x0 + x1) / 2, y, z, Math.abs(x1 - x0), 1.0, 0.18, 'rail');
const railZ = (z0, z1, x, y) => box(x, y, (z0 + z1) / 2, 0.18, 1.0, Math.abs(z1 - z0), 'rail');
for (const s of [-1, 1]) {
  railX(-20.5, -1.9, s * 20.35, F2); railX(1.9, 20.5, s * 20.35, F2);
  railZ(-20.5, -13.6, s * 20.35, F2); railZ(-10.4, 10.4, s * 20.35, F2); railZ(13.6, 20.5, s * 20.35, F2);
  railZ(-6, 6, s * 6, F3); railX(-6, -1.9, s * 6, F3); railX(1.9, 6, s * 6, F3);
  railZ(s * 6, s * 11.5, -1.9, F3); railZ(s * 6, s * 11.5, 1.9, F3);
}
railZ(-27.5, -19.5, -19.6, F3); railX(-23.4, -19.5, -19.6, F3); railZ(19.5, 27.5, 19.6, F3); railX(19.5, 23.4, 19.6, F3);
// stairs: each step 0.35 up, 0.75 deep
function stairs(x0, z0, dx, dz, width, base, bottom) {
  for (let i = 0; i < 12; i++) {
    const top = base + (i + 1) * 0.35;
    box(x0 + dx * i * 0.75, bottom, z0 + dz * i * 0.75, dx ? 0.76 : width, top - bottom, dz ? 0.76 : width, 'step');
  }
}
stairs(-11.6, -12, -1, 0, 3, 0, 0); stairs(-11.6, 12, -1, 0, 3, 0, 0);   // L1 -> L2 west
stairs(11.6, -12, 1, 0, 3, 0, 0); stairs(11.6, 12, 1, 0, 3, 0, 0);       // L1 -> L2 east
stairs(0, -20.1, 0, 1, 3.5, F2, F2 - 0.4); stairs(0, 20.1, 0, -1, 3.5, F2, F2 - 0.4); // L2 -> L3 tower
stairs(-25, -10.9, 0, -1, 3, F2, F2 - 0.4); stairs(25, 10.9, 0, 1, 3, F2, F2 - 0.4);  // L2 -> L3 nests
// cover
for (const [x, z, w, h, d] of [[-9, -5, 2, 1.5, 2], [9, 5, 2, 1.5, 2], [-8, 9, 3, 1.2, 1.2], [8, -9, 3, 1.2, 1.2], [-16, 0, 1.2, 1.6, 4], [16, 0, 1.2, 1.6, 4],
  [0, -15, 2.2, 1.5, 2.2], [0, 15, 2.2, 1.5, 2.2], [-15, -17, 1.6, 2.4, 1.6], [15, 17, 1.6, 2.4, 1.6], [-14, 16, 2, 1.1, 2], [14, -16, 2, 1.1, 2], [-3, 3, 1.4, 1.4, 1.4], [3, -3, 1.4, 1.4, 1.4]])
  box(x, 0, z, w, h, d, 'crate');
for (const [x, z, w, d] of [[-8, -2, 0.6, 3], [8, 2, 0.6, 3], [-3, -12, 3, 0.6], [3, 12, 3, 0.6]]) box(x, 0, z, w, 1.1, d, 'barrier');
for (const [x, z, w, d] of [[-12, -24, 2, 1.4], [12, -24, 2, 1.4], [-12, 24, 2, 1.4], [12, 24, 2, 1.4], [-24, 2, 1.4, 2], [24, -2, 1.4, 2], [-24, 16, 1.4, 2], [24, -16, 1.4, 2]]) box(x, F2, z, w, 1.2, d, 'crate');
for (const [x, z] of [[-4.2, -4.2], [4.2, 4.2]]) box(x, F3, z, 1.6, 1.1, 1.6, 'crate');
box(-25.5, F3, -25.5, 1.4, 1.0, 1.4, 'crate'); box(25.5, F3, 25.5, 1.4, 1.0, 1.4, 'crate');
// glowing floor rune in the middle
{ const r = new THREE.Mesh(new THREE.RingGeometry(2.6, 3, 48), MAT.neonPink); r.rotation.x = -Math.PI / 2; r.position.y = 0.02; scene.add(r); }
// skyline outside the arena (lit windows)
{
  const winTex = canvasTex(64, 128, (x, w, h) => { x.fillStyle = '#140826'; x.fillRect(0, 0, w, h); for (let j = 4; j < h; j += 10) for (let i = 4; i < w; i += 10) if (Math.random() < 0.45) { x.fillStyle = Math.random() < 0.7 ? '#ffd27a' : '#ff7ad9'; x.fillRect(i, j, 5, 6); } });
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * Math.PI * 2 + Math.random() * 0.05, r = 75 + Math.random() * 60, w = 8 + Math.random() * 12, h = 18 + Math.random() * 55;
    const t = winTex.clone(); t.needsUpdate = true; t.repeat.set(w / 6, h / 12);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshStandardMaterial({ color: 0x241040, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.9, roughness: 0.8 }));
    m.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r); scene.add(m);
  }
}
const SPAWNS = [[-24, F2, -24], [24, F2, 24], [-24, F2, 10], [24, F2, -10], [-16, 0, -20], [16, 0, 20], [-12, 0, 12], [12, 0, -12], [0, F3, 0], [0, 0, -20], [0, 0, 20], [-23.5, F3, -23.5], [23.5, F3, 23.5], [-20, 0, 0], [20, 0, 0], [10, F2, -24], [-10, F2, 24]];

// ================= camos (original killstreak finishes) =================
const CAMOS = [null, { at: 3, name: 'FROST FANG' }, { at: 5, name: 'THUNDERHIDE' }, { at: 10, name: 'EVENT HORIZON' }];
const tigerTex = canvasTex(256, 256, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#3fa0ff'); g.addColorStop(1, '#1b5fe0'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = '#0a1a40';
  for (let i = 0; i < 14; i++) {
    const y = i * 19 + Math.random() * 8; x.beginPath(); x.moveTo(-10, y);
    for (let k = 0; k <= 8; k++) x.quadraticCurveTo(k * 32 + 16, y + (Math.random() - 0.5) * 30, k * 32 + 32, y + (Math.random() - 0.5) * 10);
    x.lineTo(w + 10, y + 6 + Math.random() * 6);
    for (let k = 8; k >= 0; k--) x.quadraticCurveTo(k * 32 + 16, y + 9 + (Math.random() - 0.5) * 10, k * 32, y + 4 + Math.random() * 4);
    x.fill();
  }
  x.fillStyle = '#bfe3ff55'; for (let i = 0; i < 40; i++) x.fillRect(Math.random() * w, Math.random() * h, 2, 8);
});
const boltCanvas = document.createElement('canvas'); boltCanvas.width = boltCanvas.height = 256;
const boltTex = new THREE.CanvasTexture(boltCanvas); boltTex.colorSpace = THREE.SRGBColorSpace; boltTex.wrapS = boltTex.wrapT = THREE.RepeatWrapping;
function drawBolts() {
  const x = boltCanvas.getContext('2d'), w = 256;
  x.fillStyle = '#0b0f2e'; x.fillRect(0, 0, w, w);
  const g = x.createRadialGradient(128, 128, 10, 128, 128, 180); g.addColorStop(0, '#1d2a80'); g.addColorStop(1, '#0b0f2e'); x.fillStyle = g; x.fillRect(0, 0, w, w);
  for (let b = 0; b < 5; b++) {
    let px = Math.random() * w, py = 0; x.strokeStyle = b % 2 ? '#9ff3ff' : '#e9fdff'; x.lineWidth = 2 + Math.random() * 2; x.shadowColor = '#4fe9ff'; x.shadowBlur = 12;
    x.beginPath(); x.moveTo(px, py);
    while (py < w) { px += (Math.random() - 0.5) * 40; py += 10 + Math.random() * 20; x.lineTo(px, py); if (Math.random() < 0.15) { x.moveTo(px, py); x.lineTo(px + (Math.random() - 0.5) * 60, py + 30); x.moveTo(px, py); } }
    x.stroke();
  }
  x.shadowBlur = 0; boltTex.needsUpdate = true;
}
drawBolts();
const voidTex = canvasTex(512, 512, (x, w, h) => {
  x.fillStyle = '#04010a'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { const cx = Math.random() * w, cy = Math.random() * h, r = 60 + Math.random() * 140; const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); const c = ['#7a1cff', '#ff2bd6', '#2b6bff', '#a64dff'][i % 4]; g.addColorStop(0, c + 'aa'); g.addColorStop(1, '#00000000'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  for (let i = 0; i < 500; i++) { x.fillStyle = Math.random() < 0.8 ? '#ffffff' : '#ffd1ff'; const s = Math.random() < 0.95 ? 1 : 2.5; x.fillRect(Math.random() * w, Math.random() * h, s, s); }
});
const CAMO_MATS = [
  new THREE.MeshStandardMaterial({ color: 0x2f3530, roughness: 0.55, metalness: 0.4 }),
  new THREE.MeshStandardMaterial({ map: tigerTex, roughness: 0.4, metalness: 0.35 }),
  new THREE.MeshStandardMaterial({ map: boltTex, emissive: 0xffffff, emissiveMap: boltTex, emissiveIntensity: 1.3, roughness: 0.45, metalness: 0.15 }),
  new THREE.MeshStandardMaterial({ map: voidTex, emissive: 0xffffff, emissiveMap: voidTex, emissiveIntensity: 1.0, roughness: 0.35, metalness: 0.2 }),
];
function camoLevel(streak) { return streak >= 10 ? 3 : streak >= 5 ? 2 : streak >= 3 ? 1 : 0; }

// ================= guns (original designs) =================
const M = (c, r = 0.5, m = 0.3, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });
const GUNMETAL = M(0x26262c, 0.35, 0.85), GRIP = M(0x1c1c1c, 0.8, 0.1), GLASS = M(0x66e0ff, 0.05, 0.2, { emissive: 0x2288aa, emissiveIntensity: 0.4 }), BRASS = M(0xd6a640, 0.3, 0.9);
function part(geo, mat, x, y, z, camo, list) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; if (camo) list.push(m); return m; }
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const C = (r1, r2, h, s = 16) => { const g = new THREE.CylinderGeometry(r1, r2, h, s); g.rotateX(Math.PI / 2); return g; };
function makeGun(kind) {
  const g = new THREE.Group(), camo = [];
  const base = CAMO_MATS[0];
  if (kind === 0) { // STITCHER AR: compact assault rifle
    g.add(part(B(0.11, 0.15, 0.62), base, 0, 0, 0, true, camo));
    g.add(part(B(0.1, 0.05, 0.5), GUNMETAL, 0, 0.1, -0.02));
    g.add(part(B(0.12, 0.12, 0.34), base, 0, -0.005, -0.46, true, camo));
    g.add(part(C(0.022, 0.022, 0.32), GUNMETAL, 0, 0.01, -0.78));
    g.add(part(C(0.035, 0.035, 0.07), GUNMETAL, 0, 0.01, -0.95));
    const mag = part(B(0.075, 0.26, 0.12), GUNMETAL, 0, -0.18, -0.1); mag.rotation.x = 0.28; g.add(mag);
    g.add(part(B(0.09, 0.16, 0.3), base, 0, -0.03, 0.43, true, camo));
    const gr = part(B(0.07, 0.17, 0.08), GRIP, 0, -0.15, 0.15); gr.rotation.x = -0.25; g.add(gr);
    g.add(part(B(0.06, 0.07, 0.12), GLASS, 0, 0.16, -0.05));
  } else { // KESTREL BOLT: sleek bolt-action built for snap-scoping
    g.add(part(B(0.1, 0.13, 0.62), base, 0, 0, 0, true, camo));                 // receiver
    g.add(part(B(0.11, 0.12, 0.42), base, 0, -0.01, -0.5, true, camo));          // handguard
    g.add(part(C(0.024, 0.03, 0.62), GUNMETAL, 0, 0.0, -0.98));                  // fluted barrel
    for (let i = 0; i < 3; i++) g.add(part(B(0.055, 0.008, 0.5), GUNMETAL, 0, (i - 1) * 0.022, -0.95));
    g.add(part(B(0.07, 0.06, 0.12), GUNMETAL, 0, 0, -1.32));                     // muzzle brake
    g.add(part(B(0.072, 0.02, 0.02), GRIP, 0, 0.0, -1.3));
    g.add(part(C(0.048, 0.048, 0.4), GUNMETAL, 0, 0.14, -0.02));                // scope tube
    g.add(part(C(0.064, 0.05, 0.09), GUNMETAL, 0, 0.14, -0.24));
    g.add(part(C(0.058, 0.048, 0.08), GUNMETAL, 0, 0.14, 0.19));
    g.add(part(C(0.058, 0.058, 0.01), GLASS, 0, 0.14, -0.29));
    g.add(part(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 10), GUNMETAL, 0, 0.2, -0.02));
    g.add(part(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 10).rotateZ(Math.PI / 2), GUNMETAL, 0.06, 0.14, -0.02));
    g.add(part(B(0.03, 0.06, 0.03), GUNMETAL, 0, 0.08, -0.12)); g.add(part(B(0.03, 0.06, 0.03), GUNMETAL, 0, 0.08, 0.1));
    const bolt = part(C(0.013, 0.013, 0.1), GUNMETAL, 0.08, 0.03, 0.12); bolt.rotation.y = Math.PI / 2; g.add(bolt);
    g.add(part(new THREE.SphereGeometry(0.024, 10, 8), BRASS, 0.13, 0.03, 0.12));
    g.add(part(B(0.06, 0.18, 0.1), GRIP, 0, -0.13, 0.22));                       // grip
    g.add(part(B(0.085, 0.07, 0.42), base, 0, -0.02, 0.5, true, camo));           // stock top
    g.add(part(B(0.085, 0.07, 0.2), base, 0, -0.16, 0.62, true, camo));           // stock bottom (thumbhole)
    g.add(part(B(0.085, 0.22, 0.05), GRIP, 0, -0.07, 0.74));                      // butt pad
    g.add(part(B(0.06, 0.1, 0.08), GUNMETAL, 0, -0.1, -0.05));                    // mag
  }
  g.userData.camo = camo; g.userData.level = 0;
  return g;
}
function setGunCamo(g, lvl) { if (g.userData.level === lvl) return; g.userData.level = lvl; for (const m of g.userData.camo) m.material = CAMO_MATS[lvl]; }

// ================= puppet (original felt marionette soldier) =================
const felt = (c, sheenC) => HIQ ? new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.95, sheen: 1, sheenColor: new THREE.Color(sheenC ?? c).lerp(new THREE.Color(0xffffff), 0.5), sheenRoughness: 0.5 }) : new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });
const TEAMCOL = [[0xe23b3b, 0x9e1f1f], [0x3b7be2, 0x1f4a9e]];
const SKINS = [0xf2c29a, 0xc98d62, 0x8d5a3b, 0xffd9b8, 0xb07a52];
function nameSprite(text, team) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = 'bold 34px Trebuchet MS, sans-serif'; x.textAlign = 'center'; x.lineWidth = 7; x.strokeStyle = '#000a'; x.strokeText(text, 128, 44);
  x.fillStyle = team ? '#8ec0ff' : '#ff9a9a'; x.fillText(text, 128, 44);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true })); s.scale.set(1.6, 0.4, 1); s.renderOrder = 20; return s;
}
const HAIR = [0x5a3418, 0x2b1a0e, 0xc98a3c, 0x111111, 0x8a4a22, 0xe0c070];
function makePuppet(idx, name) { // original stylized soldier with a mullet
  const team = idx % 2;
  const root = new THREE.Group();
  const [col, col2] = TEAMCOL[team];
  const skinM = M(SKINS[idx % SKINS.length], 0.6, 0);
  const hairM = M(HAIR[idx % HAIR.length], 0.85, 0);
  const shirtM = felt(col), shirtDark = felt(col), pantsM = M(0x3a4428, 0.9, 0), bootM = M(0x221810, 0.55, 0.05), vestM = M(0x4a5530, 0.8, 0.05), gloveM = M(0x1d1d1d, 0.8, 0);
  const Cy = (r1, r2, h, m, s = 14) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, s), m);
  const Sp = (r, m, w = 18, h = 14) => new THREE.Mesh(new THREE.SphereGeometry(r, w, h), m);
  const Cap = (r, l, m) => new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 14), m);
  // rig: hips -> spine -> chest -> neck/head + shoulders ; hips -> legs
  const hips = new THREE.Group(); hips.position.y = 0.95; root.add(hips);
  const pelvis = Cap(0.17, 0.12, pantsM); pelvis.rotation.z = Math.PI / 2; hips.add(pelvis);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 22), M(0x2a1d12, 0.6, 0.1)); belt.rotation.x = Math.PI / 2; belt.position.y = 0.08; belt.scale.z = 0.75; hips.add(belt);
  const spine = new THREE.Group(); spine.position.y = 0.1; hips.add(spine);
  const torso = Cap(0.2, 0.3, shirtM); torso.position.y = 0.26; torso.scale.set(1.15, 1, 0.8); spine.add(torso);
  const vest = Cap(0.215, 0.2, vestM); vest.position.y = 0.3; vest.scale.set(1.15, 1, 0.85); spine.add(vest);
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(B(0.11, 0.12, 0.05), M(0x3a4425, 0.9, 0)); p.position.set(sx * 0.1, 0.28, -0.19); spine.add(p); }
  const badge = new THREE.Mesh(B(0.08, 0.05, 0.02), M(col, 0.4, 0.2, { emissive: col, emissiveIntensity: 0.3 })); badge.position.set(-0.1, 0.42, -0.19); spine.add(badge);
  // neck + head
  const neck = Cy(0.065, 0.075, 0.12, skinM); neck.position.y = 0.6; spine.add(neck);
  const head = new THREE.Group(); head.position.y = 0.78; spine.add(head);
  const skull = Sp(0.15, skinM, 22, 18); skull.scale.set(1, 1.12, 1.05); head.add(skull);
  const jaw = Sp(0.12, skinM); jaw.position.set(0, -0.07, -0.03); jaw.scale.set(1, 0.8, 1); head.add(jaw);
  for (const sx of [-1, 1]) {
    const eye = Sp(0.026, M(0xffffff, 0.2, 0), 10, 8); eye.position.set(sx * 0.055, 0.02, -0.135); head.add(eye);
    const iris = Sp(0.014, M(0x2a3a5a, 0.1, 0), 8, 6); iris.position.set(sx * 0.055, 0.02, -0.158); head.add(iris);
    const brow = new THREE.Mesh(B(0.06, 0.014, 0.02), hairM); brow.position.set(sx * 0.055, 0.065, -0.145); brow.rotation.z = sx * -0.15; head.add(brow);
    const ear = Sp(0.032, skinM, 8, 6); ear.position.set(sx * 0.15, 0.0, 0); ear.scale.set(0.5, 1, 0.8); head.add(ear);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.06, 8), skinM); nose.rotation.x = -Math.PI / 2; nose.position.set(0, -0.01, -0.165); head.add(nose);
  const mouth = new THREE.Mesh(B(0.06, 0.01, 0.01), M(0x5a1e1e, 0.6, 0)); mouth.position.set(0, -0.075, -0.148); head.add(mouth);
  const stache = new THREE.Mesh(B(0.08, 0.018, 0.02), hairM); stache.position.set(0, -0.05, -0.155); if (idx % 3 === 0) head.add(stache);
  // the mullet: short on top, tight on the sides, long in the back
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.162, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), hairM); top.position.y = 0.035; top.scale.set(1.02, 1.0, 1.08); head.add(top);
  const fringe = new THREE.Mesh(B(0.22, 0.05, 0.06), hairM); fringe.position.set(0, 0.11, -0.12); fringe.rotation.x = 0.35; head.add(fringe);
  for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 6), hairM); sp.position.set(-0.06 + i * 0.04, 0.2, -0.02 + (i % 2) * 0.03); sp.rotation.x = -0.4; head.add(sp); }
  for (const sx of [-1, 1]) { const sb = new THREE.Mesh(B(0.02, 0.08, 0.04), hairM); sb.position.set(sx * 0.148, -0.01, -0.04); head.add(sb); }
  const back = new THREE.Group(); back.position.set(0, 0.0, 0.1); head.add(back);
  const flow = Cap(0.1, 0.16, hairM); flow.position.set(0, -0.1, 0.03); flow.scale.set(1.25, 1, 0.55); flow.rotation.x = 0.25; back.add(flow);
  for (let i = 0; i < 5; i++) { const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 6), hairM); tip.position.set(-0.08 + i * 0.04, -0.26, 0.07); tip.rotation.x = Math.PI + 0.3; back.add(tip); }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.157, 0.017, 6, 26), M(col, 0.6, 0)); band.rotation.x = Math.PI / 2 + 0.12; band.position.y = 0.06; head.add(band);
  const tail = new THREE.Mesh(B(0.03, 0.12, 0.012), M(col, 0.6, 0)); tail.position.set(0.04, 0.0, 0.165); tail.rotation.z = 0.3; head.add(tail);
  // arms holding the gun (shoulder group follows aim pitch)
  const arms = new THREE.Group(); arms.position.y = 0.5; spine.add(arms);
  for (const sx of [-1, 1]) { const sh = Sp(0.085, shirtDark); sh.position.set(sx * 0.24, 0, 0); arms.add(sh); }
  const limb = (from, to, r, m) => { const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to); const L = a.distanceTo(b); const c = Cap(r, Math.max(0.01, L - r * 2), m); c.position.copy(a).lerp(b, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); arms.add(c); return c; };
  limb([0.24, 0, 0], [0.22, -0.2, -0.16], 0.065, shirtDark); limb([0.22, -0.2, -0.16], [0.12, -0.15, -0.36], 0.055, skinM);
  limb([-0.24, 0, 0], [-0.16, -0.17, -0.25], 0.065, shirtDark); limb([-0.16, -0.17, -0.25], [0.05, -0.1, -0.58], 0.055, skinM);
  const hR = Sp(0.05, gloveM, 10, 8); hR.position.set(0.12, -0.15, -0.38); arms.add(hR);
  const hL = Sp(0.05, gloveM, 10, 8); hL.position.set(0.05, -0.1, -0.6); arms.add(hL);
  const guns = [makeGun(0), makeGun(1)];
  for (const g of guns) { g.position.set(0.1, -0.1, -0.45); g.scale.setScalar(0.85); arms.add(g); }
  guns[0].visible = false;
  // legs with knees
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.11, -0.02, 0); hips.add(hip);
    const thigh = Cap(0.085, 0.3, pantsM); thigh.position.y = -0.22; hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
    const pad = Sp(0.06, M(0x2d3520, 0.8, 0), 10, 8); pad.position.set(0, 0, -0.05); pad.scale.z = 0.6; knee.add(pad);
    const shin = Cap(0.07, 0.3, pantsM); shin.position.y = -0.21; knee.add(shin);
    const boot = new THREE.Mesh(B(0.13, 0.1, 0.27), bootM); boot.position.set(0, -0.44, -0.05); knee.add(boot);
    legs.push({ hip, knee });
  }
  const tag = nameSprite(name || 'Soldier', team); tag.position.y = 2.15; root.add(tag);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitHead = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 6), hitMat); hitHead.position.y = 1.83; hitHead.userData.zone = 'head'; root.add(hitHead);
  const hitBody = new THREE.Mesh(B(0.6, 0.72, 0.42), hitMat); hitBody.position.y = 1.3; hitBody.userData.zone = 'body'; root.add(hitBody);
  const hitLegs = new THREE.Mesh(B(0.45, 0.95, 0.36), hitMat); hitLegs.position.y = 0.47; hitLegs.userData.zone = 'legs'; root.add(hitLegs);
  root.traverse(o => { if (o.isMesh && o.material !== hitMat) o.castShadow = true; });
  const st = { phase: 0, death: 0, land: 0 };
  return {
    root, head, arms, guns, tag, hitboxes: [hitHead, hitBody, hitLegs],
    setGun(i) { guns[0].visible = i === 0; guns[1].visible = i === 1; },
    setCamo(l) { setGunCamo(guns[0], l); setGunCamo(guns[1], l); },
    // speed: m/s, fwd: -1..1 (backpedal/forward), side: -1..1, air: vertical speed or 0 on ground, dead: bool
    animate(dt, speed, t, o = {}) {
      const k = Math.min(1, speed / 6.5), run = Math.max(0, Math.min(1, (speed - 3) / 3));
      st.phase += dt * (4 + speed * 1.15) * (o.fwd < -0.3 ? -1 : 1) * (speed > 0.3 ? 1 : 0);
      const p = st.phase, airborne = Math.abs(o.air || 0) > 1.5;
      // death: fall back and slump
      st.death = o.dead ? Math.min(1, st.death + dt * 2.6) : 0;
      if (st.death > 0) {
        const d = 1 - Math.pow(1 - st.death, 3);
        hips.rotation.x = d * 1.45; hips.position.y = 0.95 - d * 0.72; spine.rotation.x = d * 0.25; head.rotation.x = -d * 0.4;
        arms.rotation.x = -d * 0.9; legs[0].hip.rotation.x = -d * 0.2; legs[1].hip.rotation.x = -d * 0.5; legs[0].knee.rotation.x = d * 0.4; legs[1].knee.rotation.x = d * 0.9;
        root.visible = st.death < 1 || (o.deadT || 0) < 2.2;
        return;
      }
      root.visible = true; hips.rotation.x = 0;
      if (airborne) { // tuck legs in the air
        const up = (o.air > 0) ? 1 : 0.6;
        legs[0].hip.rotation.x = -0.7 * up; legs[0].knee.rotation.x = 1.1 * up;
        legs[1].hip.rotation.x = -0.2; legs[1].knee.rotation.x = 0.6;
        hips.position.y = 0.95; spine.rotation.x = 0.1; st.land = 0.25;
      } else {
        const sw = Math.sin(p) * (0.55 * k + 0.25 * run);
        for (let i = 0; i < 2; i++) {
          const s = i ? -1 : 1, ph = p + (i ? Math.PI : 0);
          legs[i].hip.rotation.x = s * sw * (o.side && Math.abs(o.fwd) < 0.3 ? 0.5 : 1);
          legs[i].hip.rotation.z = (o.side || 0) * Math.max(0, Math.sin(ph)) * 0.25 * k;
          legs[i].knee.rotation.x = Math.max(0, Math.sin(ph + 1.2)) * (0.9 * k + 0.4 * run) + 0.05;
        }
        st.land = Math.max(0, st.land - dt);
        const breathe = Math.sin(t * 1.8) * 0.006;
        hips.position.y = 0.95 - Math.abs(Math.cos(p)) * 0.045 * k - st.land * 0.25 + breathe;
        spine.rotation.x = 0.04 + run * 0.12 + st.land * 0.6;            // lean into a run
        spine.rotation.y = Math.sin(p) * 0.12 * k;                       // counter-rotate shoulders
        hips.rotation.y = -Math.sin(p) * 0.08 * k;
        spine.rotation.z = Math.sin(t * 1.1) * 0.01;
      }
      back.rotation.x = 0.15 + Math.sin(p * 2) * 0.12 * k + (airborne ? -0.3 : 0); // mullet bounce
      head.rotation.y = -spine.rotation.y * 0.8;
    }
  };
}

// ================= first-person viewmodel =================
const view = new THREE.Group(); camera.add(view);
const vGuns = [makeGun(0), makeGun(1)];
for (const g of vGuns) { g.position.set(0.2, -0.2, -0.45); g.scale.setScalar(0.55); view.add(g); }
const vGlove = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), M(0x222222, 0.8, 0)); vGlove.position.set(0.2, -0.28, -0.36); view.add(vGlove);
const vSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.3, 14), felt(0xe23b3b)); vSleeve.rotation.x = Math.PI / 2.4; vSleeve.position.set(0.23, -0.34, -0.2); view.add(vSleeve);
const flash = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffdd77 }));
const flashLight = new THREE.PointLight(0xffaa55, 0, 6); flash.add(flashLight);
flash.visible = false; view.add(flash);
view.traverse(o => { if (o.isMesh) o.castShadow = false; });

// ================= weapons =================
const WEAPONS = [
  { name: 'STITCHER AR', mag: 30, rate: 0.09, dmg: { head: 34, body: 17, legs: 12 }, hip: 0.022, ads: 0.006, readyT: 0.08, reload: 1.5, zoom: 55, auto: true, range: 140, magnet: 0 },
  { name: 'KESTREL BOLT', mag: 5, rate: 0.85, dmg: { head: 250, body: 120, legs: 80 }, hip: 0.07, ads: 0.0, readyT: 0.1, reload: 1.8, zoom: 24, auto: false, range: 400, magnet: 0.38 },
];

// ================= state =================
const me = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, onGround: false, hp: 100, dead: false, gun: 1, ammo: [30, 5], reloading: 0, cooldown: 0, scoped: false, scopeT: 0, lastHurt: 0, recoil: 0, streak: 0, best: 0 };
let myId = 'me', myName = '', myIdx = 0, isHost = false, solo = false, mode = 'menu', peer = null, hostConn = null, myCode = null;
let settings = { teams: 0, target: 10 };
const conns = new Map();   // host only: id -> conn
const players = new Map(); // remote players (and bots): id -> {...}
let scores = {};
let roundOver = false;
const keys = {};
let firing = false;
const PR = 0.35, PH = 1.9, EYE = 1.75;
const teamOf = idx => idx % 2;
const isEnemy = pl => !settings.teams || teamOf(pl.idx) !== teamOf(myIdx);
const nameOf = id => id === myId ? myName : (players.get(id)?.name || 'Puppet');
const idxOf = id => id === myId ? myIdx : (players.get(id)?.idx ?? 1);

// ================= physics =================
function overlaps(p, s) { return p.x + PR > s.min.x && p.x - PR < s.max.x && p.z + PR > s.min.z && p.z - PR < s.max.z && p.y + PH > s.min.y && p.y < s.max.y - 0.001; }
function blocked(p) { for (const s of solids) if (overlaps(p, s)) return s; return null; }
function moveAxis(axis, amt) {
  if (!amt) return;
  const steps = Math.ceil(Math.abs(amt) / 0.2);
  for (let k = 0; k < steps; k++) {
    const old = me.pos[axis]; me.pos[axis] += amt / steps;
    const s = blocked(me.pos); if (!s) continue;
    const rise = s.max.y - me.pos.y;
    if (rise > 0 && rise <= 0.55) { const oy = me.pos.y; me.pos.y = s.max.y + 0.001; if (!blocked(me.pos)) { me.vel.y = Math.max(me.vel.y, 0); continue; } me.pos.y = oy; }
    me.pos[axis] = old; break;
  }
}
function physics(dt, input) {
  const sp = me.scoped ? 4.2 : 6.8;
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  let wx = fx * input.y + rx * input.x, wz = fz * input.y + rz * input.x; const L = Math.hypot(wx, wz); if (L > 1) { wx /= L; wz /= L; }
  const accel = me.onGround ? 14 : 4;
  me.vel.x += (wx * sp - me.vel.x) * Math.min(1, accel * dt); me.vel.z += (wz * sp - me.vel.z) * Math.min(1, accel * dt);
  me.vel.y -= 22 * dt;
  moveAxis('x', me.vel.x * dt); moveAxis('z', me.vel.z * dt);
  me.onGround = false;
  const dy = me.vel.y * dt; me.pos.y += dy;
  const s = blocked(me.pos);
  if (s) { if (dy < 0) { me.pos.y = s.max.y; me.onGround = true; } else me.pos.y = s.min.y - PH - 0.001; me.vel.y = 0; }
  else { me.pos.y -= 0.03; if (blocked(me.pos)) me.onGround = true; me.pos.y += 0.03; }
  if (me.pos.y < -10) respawn();
}

// ================= input =================
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (mode !== 'play') return;
  if (e.code === 'Digit1') setGun(0); else if (e.code === 'Digit2') setGun(1); else if (e.code === 'KeyQ') setGun(1 - me.gun);
  if (e.code === 'KeyR') startReload();
  if (e.code === 'Tab') { e.preventDefault(); $('board').style.display = 'block'; }
});
addEventListener('keyup', e => { keys[e.code] = false; });
const cv = renderer.domElement;
cv.addEventListener('mousedown', e => {
  if (mode !== 'play' || IS_TOUCH) return;
  if (document.pointerLockElement !== cv) { cv.requestPointerLock(); return; }
  audio();
  if (e.button === 0) { firing = true; tryFire(true); }
  if (e.button === 2) setScope(true);
});
addEventListener('mouseup', e => { if (e.button === 0) firing = false; if (e.button === 2) setScope(false); });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => { if (document.pointerLockElement === cv && mode === 'play') look(e.movementX * 0.0022, e.movementY * 0.0022); });
function look(dx, dy) { const k = camera.fov / BASE_FOV; me.yaw -= dx * k; me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch - dy * k)); }
function jump() { if (me.onGround && !me.dead) { me.vel.y = 8; me.onGround = false; } }

// touch: left stick, right-side look; AIM and FIRE sit side by side: hold AIM to scope, swipe right onto FIRE to shoot
const stick = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
const lookT = { id: null, x: 0, y: 0 };
const aimT = { id: null, fired: false, overFire: false };
const fireTouches = new Set();
function overEl(el, x, y) { const r = el.getBoundingClientRect(); const pad = 12; return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad; }
function setupTouch() {
  const knob = $('knob'), stickEl = $('stick'), tl = $('touch'), fireEl = $('tFire'), aimEl = $('tScope');
  const fireDown = t => {
    audio();
    if (lookT.id === null) { lookT.id = t.identifier; lookT.x = t.clientX; lookT.y = t.clientY; }
    fireTouches.add(t.identifier); firing = true; tryFire(true);
  };
  const fireUp = t => { fireTouches.delete(t.identifier); firing = fireTouches.size > 0 || aimT.overFire; };
  const aimDown = t => {
    audio();
    aimT.id = t.identifier; aimT.fired = false; aimT.overFire = false;
    lookT.id = t.identifier; lookT.x = t.clientX; lookT.y = t.clientY;
    setScope(true); aimEl.classList.add('held');
  };
  const aimEnd = () => {
    if (aimT.overFire) { aimT.overFire = false; firing = fireTouches.size > 0; }
    aimT.id = null; setScope(false); aimEl.classList.remove('held'); fireEl.classList.remove('held');
  };
  const btn = (id, down, up) => {
    const el = $(id);
    el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); for (const t of e.changedTouches) down(t, el); }, { passive: false });
    const end = e => { e.preventDefault(); for (const t of e.changedTouches) { up && up(t); if (t.identifier === aimT.id) aimEnd(); if (lookT.id === t.identifier) lookT.id = null; } };
    el.addEventListener('touchend', end, { passive: false }); el.addEventListener('touchcancel', end);
  };
  btn('tFire', fireDown, fireUp); btn('tFire2', fireDown, fireUp);
  btn('tScope', aimDown);
  btn('tJump', () => jump()); btn('tSwap', () => setGun(1 - me.gun)); btn('tReload', () => startReload());
  tl.addEventListener('touchstart', e => {
    e.preventDefault(); audio();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.42 && stick.id === null) {
        stick.id = t.identifier; stick.cx = t.clientX; stick.cy = t.clientY;
        stickEl.style.left = (t.clientX - 65) + 'px'; stickEl.style.top = (t.clientY - 65) + 'px'; stickEl.style.bottom = 'auto';
      } else if (lookT.id === null) { lookT.id = t.identifier; lookT.x = t.clientX; lookT.y = t.clientY; }
    }
  }, { passive: false });
  addEventListener('touchmove', e => {
    if (mode !== 'play') return; e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) {
        let dx = t.clientX - stick.cx, dy = t.clientY - stick.cy; const L = Math.hypot(dx, dy), Mx = 55;
        if (L > Mx) { dx *= Mx / L; dy *= Mx / L; }
        stick.x = dx / Mx; stick.y = -dy / Mx; knob.style.left = (40 + dx) + 'px'; knob.style.top = (40 + dy) + 'px';
      } else if (t.identifier === lookT.id) {
        look((t.clientX - lookT.x) * 0.006, (t.clientY - lookT.y) * 0.006); lookT.x = t.clientX; lookT.y = t.clientY;
      }
      if (t.identifier === aimT.id) {
        // swipe right from AIM onto FIRE: shoots the moment the finger lands on FIRE
        const over = overEl(fireEl, t.clientX, t.clientY);
        if (over && !aimT.overFire) {
          aimT.overFire = true; fireEl.classList.add('held');
          if (me.gun === 1) { if (!aimT.fired) { aimT.fired = true; tryFire(true); } }
          else { firing = true; tryFire(true); }
        } else if (!over && aimT.overFire) {
          aimT.overFire = false; fireEl.classList.remove('held'); firing = fireTouches.size > 0;
          if (me.gun === 1) { aimT.fired = false; setScope(true); } // slide back to AIM to re-scope for the next shot
        }
      }
    }
  }, { passive: false });
  const end = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) { stick.id = null; stick.x = stick.y = 0; knob.style.left = knob.style.top = '40px'; stickEl.style.top = ''; stickEl.style.left = ''; stickEl.style.bottom = ''; }
      if (t.identifier === aimT.id) aimEnd();
      if (t.identifier === lookT.id) lookT.id = null;
    }
  };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
}

// ================= audio (synthesized) =================
let actx = null;
function audio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (actx && actx.state === 'suspended') actx.resume(); }
function boom(kind, vol = 1) {
  if (!actx) return;
  const len = kind === 1 ? 0.6 : 0.12;
  const buf = actx.createBuffer(1, actx.sampleRate * len, actx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, kind === 1 ? 4 : 2);
  const src = actx.createBufferSource(); src.buffer = buf;
  const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 1 ? 1600 : 2800;
  const g = actx.createGain(); g.gain.value = 0.4 * vol;
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start();
  if (kind === 1) setTimeout(() => beep(180, 0.08, 0.06 * vol, 'square'), 350);
}
function beep(freq, dur = 0.06, vol = 0.15, type = 'square') {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
}

// ================= shooting =================
const ray = new THREE.Raycaster();
const fxList = [];
function tracer(a, b, color = 0xfff0a0) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color, transparent: true }));
  scene.add(l); fxList.push({ o: l, t: 0.12, max: 0.12 });
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe9ff, transparent: true }));
  puff.position.copy(b); scene.add(puff); fxList.push({ o: puff, t: 0.3, max: 0.3, grow: true });
}
function fluff(p) { // stuffing burst on hit
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
    m.position.copy(p); m.userData.v = new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3);
    scene.add(m); fxList.push({ o: m, t: 0.6, max: 0.6, vel: true });
  }
}
function setGun(i) {
  if (me.dead || i === me.gun) return;
  me.gun = i; me.reloading = 0; me.cooldown = 0.3; setScope(false);
  vGuns[0].visible = i === 0; vGuns[1].visible = i === 1; beep(500, 0.05, 0.08);
  updateHud();
}
function setScope(on) { if (on && (me.dead || me.reloading > 0)) return; if (on && me.scoped) return; me.scoped = on; me.scopeT = 0; }
function startReload() {
  const w = WEAPONS[me.gun];
  if (me.reloading > 0 || me.ammo[me.gun] === w.mag || me.dead) return;
  me.reloading = w.reload; setScope(false); beep(300, 0.1, 0.08, 'triangle'); updateHud();
}
function targetsList() { const t = []; for (const pl of players.values()) if (!pl.dead && isEnemy(pl)) t.push(...pl.p.hitboxes); return t; }
function ownerOf(mesh) { for (const [id, pl] of players) if (pl.p.hitboxes.includes(mesh)) return id; return null; }
function tryFire(press, release = false) {
  if (mode !== 'play' || me.dead) return;
  const w = WEAPONS[me.gun];
  if (!press && !w.auto) return;
  if (me.cooldown > 0 || me.reloading > 0) { if (release) setScope(false); return; }
  if (me.ammo[me.gun] <= 0) { startReload(); return; }
  me.ammo[me.gun]--; me.cooldown = w.rate;
  const ready = me.scoped && me.scopeT >= w.readyT;
  const spread = ready ? w.ads : w.hip * (me.onGround ? 1 : 1.5);
  camera.position.set(me.pos.x, me.pos.y + EYE, me.pos.z); camera.rotation.set(me.pitch, me.yaw, 0); camera.updateMatrixWorld(true);
  for (const pl of players.values()) pl.p.root.updateMatrixWorld(true);
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  dir.x += (Math.random() - 0.5) * spread * 2; dir.y += (Math.random() - 0.5) * spread * 2; dir.z += (Math.random() - 0.5) * spread * 2; dir.normalize();
  const origin = camera.getWorldPosition(new THREE.Vector3());
  ray.set(origin, dir); ray.far = w.range;
  const hits = ray.intersectObjects(rayMeshes.concat(targetsList()), false);
  let end = origin.clone().addScaledVector(dir, w.range), victim = null, zone = null;
  if (hits.length) { end = hits[0].point; const id = ownerOf(hits[0].object); if (id) { victim = id; zone = hits[0].object.userData.zone; } }
  // quick-scope bullet magnetism: a scoped sniper shot that grazes a puppet still connects
  if (!victim && ready && w.magnet) {
    const wallD = hits.length ? hits[0].distance : w.range;
    let best = w.magnet;
    for (const [id, pl] of players) {
      if (pl.dead || !isEnemy(pl)) continue;
      const c = pl.p.root.position.clone().add(new THREE.Vector3(0, 1.3, 0));
      const along = c.clone().sub(origin).dot(dir); if (along <= 0 || along > wallD) continue;
      const dist = origin.clone().addScaledVector(dir, along).distanceTo(c);
      if (dist < best) { best = dist; victim = id; zone = 'body'; end = origin.clone().addScaledVector(dir, along); }
    }
  }
  if (victim) {
    const dmg = w.dmg[zone];
    hitMarker(zone === 'head'); fluff(end);
    const pl = players.get(victim);
    if (pl.bot) damageBot(victim, dmg, zone === 'head');
    else net({ t: 'hit', to: victim, d: dmg, h: zone === 'head' ? 1 : 0, g: me.gun });
  }
  const muzzle = new THREE.Vector3(0.2, -0.17, me.gun ? -1.15 : -0.95).applyMatrix4(camera.matrixWorld);
  tracer(muzzle, end);
  net({ t: 'fx', a: [origin.x, origin.y - 0.25, origin.z], b: [end.x, end.y, end.z], g: me.gun });
  boom(me.gun); me.recoil = me.gun === 1 ? 1 : 0.35;
  me.pitch = Math.min(1.5, me.pitch + (me.gun === 1 ? 0.025 : 0.007));
  flash.position.set(0.2, -0.19, me.gun ? -1.2 : -0.98); flash.visible = true; flashLight.intensity = 6;
  setTimeout(() => { flash.visible = false; flashLight.intensity = 0; }, 45);
  if (me.gun === 1) setTimeout(() => setScope(false), 70);
  updateHud();
}
function hitMarker(head) { const h = $('hit'); h.style.color = head ? '#ffd23f' : '#ff3b3b'; h.style.opacity = 1; setTimeout(() => h.style.opacity = 0, 160); beep(head ? 1400 : 900, 0.05, 0.12); }

// ================= damage / death / scoring =================
function takeHit(d, head, gun, from) {
  if (me.dead || mode !== 'play' || roundOver) return;
  me.hp -= d; me.lastHurt = performance.now();
  $('dmg').style.opacity = 1; setTimeout(() => $('dmg').style.opacity = 0, 250);
  beep(140, 0.12, 0.2, 'sawtooth');
  if (me.hp <= 0) {
    me.hp = 0; me.dead = true; me.streak = 0; applyMyCamo(); setScope(false);
    big(head ? '💥 HEADSHOT by ' + nameOf(from) : '🧸 Unstitched by ' + nameOf(from), 2500);
    if (isHost) hostDeath(myId, from, head, gun); else net({ t: 'died', by: from, h: head ? 1 : 0, g: gun });
    setTimeout(() => { if (!roundOver) respawn(); }, 2500);
  }
  updateHud();
}
function hostDeath(victim, killer, head, gun) {
  if (roundOver) return;
  if (killer && killer !== victim) scores[killer] = (scores[killer] || 0) + 1;
  const m = { t: 'kill', v: victim, k: killer, h: head ? 1 : 0, g: gun, sc: scores };
  broadcast(m); applyKill(m); checkWin();
}
function applyKill(m) {
  scores = m.sc;
  const kn = nameOf(m.k), vn = nameOf(m.v);
  feed(`${kn} ${m.g === 1 ? '⌖' : '🔫'}${m.h ? '💥' : ''} ${vn}`);
  if (m.k === myId && m.v !== myId) {
    me.streak++; me.best = Math.max(me.best, me.streak);
    big(m.h ? '🎯 HEADSHOT!' : '💥 Unstitched ' + vn, 1100); beep(1200, 0.15, 0.15, 'triangle');
    const before = me.gun; applyMyCamo(true); void before;
  }
  const pl = players.get(m.v); if (pl && !pl.bot) pl.streak = 0;
  updateHud();
}
function applyMyCamo(announce) {
  const lvl = camoLevel(me.streak);
  if (announce && CAMOS[lvl] && me.streak === CAMOS[lvl].at) {
    const el = $('camoToast'); el.textContent = `✦ ${CAMOS[lvl].at} KILL STREAK · ${CAMOS[lvl].name} CAMO ✦`; setTimeout(() => el.textContent = '', 2500);
    beep(660, 0.12, 0.15, 'triangle'); setTimeout(() => beep(990, 0.18, 0.15, 'triangle'), 120);
  }
  setGunCamo(vGuns[0], lvl); setGunCamo(vGuns[1], lvl);
}
function teamScore(t) { let s = 0; for (const id in scores) if (teamOf(idxOf(id)) === t) s += scores[id]; return s; }
function checkWin() {
  if (!isHost || roundOver) return;
  let winner = null;
  if (settings.teams) { for (const t of [0, 1]) if (teamScore(t) >= settings.target) winner = t ? 'BLUE TEAM' : 'RED TEAM'; }
  else for (const id in scores) if (scores[id] >= settings.target) winner = nameOf(id);
  if (winner) { const m = { t: 'win', w: winner }; broadcast(m); onWin(m); setTimeout(() => { const r = { t: 'reset' }; broadcast(r); onReset(); }, 6500); }
}
function onWin(m) {
  roundOver = true; setScope(false);
  const mine = m.w === myName || (settings.teams && m.w.startsWith(teamOf(myIdx) ? 'BLUE' : 'RED'));
  big((mine ? '🏆 ' : '😵 ') + m.w + ' WINS!', 6000); beep(mine ? 880 : 200, 0.6, 0.2, 'triangle');
}
function onReset() { roundOver = false; scores = {}; me.streak = 0; applyMyCamo(); respawn(); big('NEW ROUND · first to ' + settings.target, 1800); updateHud(); }
function respawn() {
  let best = SPAWNS[0], bd = -1;
  for (const s of SPAWNS) {
    let dmin = 1e9; for (const pl of players.values()) if (isEnemy(pl)) dmin = Math.min(dmin, Math.hypot(s[0] - pl.p.root.position.x, s[1] - pl.p.root.position.y, s[2] - pl.p.root.position.z));
    const d = dmin + Math.random() * 6; if (d > bd) { bd = d; best = s; }
  }
  me.pos.set(best[0] + (Math.random() - 0.5), best[1] + 0.1, best[2] + (Math.random() - 0.5)); me.vel.set(0, 0, 0);
  me.yaw = Math.atan2(best[0], best[2]); me.pitch = 0;
  me.hp = 100; me.dead = false; me.ammo = [WEAPONS[0].mag, WEAPONS[1].mag]; me.reloading = 0;
  updateHud();
}
let bigT = 0;
function big(text, ms) { $('big').textContent = text; clearTimeout(bigT); bigT = setTimeout(() => $('big').textContent = '', ms); }
function feed(text) { const d = document.createElement('div'); d.textContent = text; $('feed').prepend(d); while ($('feed').children.length > 5) $('feed').lastChild.remove(); setTimeout(() => d.remove(), 5000); }
function updateHud() {
  const tgt = settings.target;
  if (settings.teams) $('score').innerHTML = `<span style="color:#ff8a8a">RED ${teamScore(0)}</span> – <span style="color:#8ec0ff">${teamScore(1)} BLUE</span> · to ${tgt}`;
  else { let lead = 0; for (const id in scores) lead = Math.max(lead, scores[id]); $('score').textContent = `FREE FOR ALL · YOU ${scores[myId] || 0} · TOP ${lead} · to ${tgt}`; }
  const rows = [[myId, myName, myIdx], ...[...players].map(([id, p]) => [id, p.name, p.idx])].sort((a, b) => (scores[b[0]] || 0) - (scores[a[0]] || 0));
  $('board').innerHTML = rows.map(([id, n, i]) => `<div style="color:${teamOf(i) ? '#8ec0ff' : '#ff9a9a'};${id === myId ? 'font-weight:bold' : ''}"><span>${escapeHtml(n)}</span><span>${scores[id] || 0}</span></div>`).join('');
  $('hp').style.width = Math.max(0, me.hp) + '%';
  $('hp').style.background = me.hp > 50 ? 'linear-gradient(#7dff8a,#21b33a)' : me.hp > 25 ? 'linear-gradient(#ffe66d,#e0a800)' : 'linear-gradient(#ff8a8a,#d42020)';
  const w = WEAPONS[me.gun], lvl = camoLevel(me.streak);
  $('ammo').innerHTML = `${w.name}<br>${me.reloading > 0 ? 'RELOADING…' : me.ammo[me.gun] + ' / ' + w.mag}`;
  const next = CAMOS.slice(1).find(c => c.at > me.streak);
  $('streak').innerHTML = `🔥 Streak ${me.streak}${lvl ? ' · <span style="color:#9ff3ff">' + CAMOS[lvl].name + '</span>' : ''}${next ? ` <span style="opacity:.7">(${next.at - me.streak} to ${next.name})</span>` : ''}`;
}
const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ================= other players =================
function addPlayer(id, idx, name, bot = false) {
  let pl = players.get(id);
  if (pl && pl.idx === idx && pl.name === name) return pl;
  if (pl) scene.remove(pl.p.root);
  const p = makePuppet(idx, name); scene.add(p.root); p.root.position.set(0, -50, 0);
  pl = { id, idx, name, p, target: new THREE.Vector3(0, -50, 0), yaw: 0, pitch: 0, dead: false, speed: 0, streak: 0, bot, hp: 100 };
  players.set(id, pl); updateHud(); return pl;
}
function removePlayer(id) { const pl = players.get(id); if (pl) { scene.remove(pl.p.root); players.delete(id); updateHud(); } }
const prevV = new THREE.Vector3();
function updatePlayers(dt, t) {
  for (const pl of players.values()) {
    const r = pl.p.root; prevV.copy(r.position);
    if (r.position.distanceTo(pl.target) > 6) r.position.copy(pl.target); else r.position.lerp(pl.target, Math.min(1, dt * 14));
    let dy = pl.yaw - r.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.rotation.y += dy * Math.min(1, dt * 14);
    pl.p.arms.rotation.x = pl.pitch * 0.85; pl.p.head.rotation.x = pl.pitch * 0.45;
    const vx = (r.position.x - prevV.x) / Math.max(dt, 1e-3), vz = (r.position.z - prevV.z) / Math.max(dt, 1e-3), vy = (r.position.y - prevV.y) / Math.max(dt, 1e-3);
    const sp = Math.hypot(vx, vz);
    pl.speed += (sp - pl.speed) * Math.min(1, dt * 8);
    const fx = -Math.sin(r.rotation.y), fz = -Math.cos(r.rotation.y);
    const fwd = sp > 0.3 ? (vx * fx + vz * fz) / sp : 1, side = sp > 0.3 ? (vx * -fz + vz * fx) / sp : 0;
    pl.vy = (pl.vy || 0) + (vy - (pl.vy || 0)) * Math.min(1, dt * 10);
    pl.deadT = pl.dead ? (pl.deadT || 0) + dt : 0;
    pl.p.animate(dt, pl.speed, t, { fwd, side, air: Math.abs(pl.vy) > 1.5 ? pl.vy : 0, dead: pl.dead, deadT: pl.deadT });
  }
}
// practice bots
function damageBot(id, d, head) {
  const b = players.get(id); if (b.dead) return;
  b.hp -= d;
  if (b.hp <= 0) {
    b.dead = true; hostDeath(id, myId, head, me.gun);
    setTimeout(() => { b.hp = 100; b.dead = false; const s = SPAWNS[(Math.random() * SPAWNS.length) | 0]; b.target.set(s[0], s[1], s[2]); b.p.root.position.copy(b.target); }, 1800);
  }
}
let botT = 0;
function updateBots(dt) {
  botT += dt; let k = 0;
  for (const b of players.values()) {
    if (!b.bot || b.dead) { k++; continue; }
    const tt = botT + k * 10;
    b.target.x = Math.max(-18, Math.min(18, b.target.x + Math.cos(tt * 0.6) * dt * 4));
    b.target.z = Math.max(-18, Math.min(18, b.target.z + Math.sin(tt * 0.45) * dt * 4));
    b.yaw = Math.atan2(-(me.pos.x - b.target.x), -(me.pos.z - b.target.z));
    k++;
  }
}

// ================= networking (PeerJS star: host relays) =================
function peerOpts() {
  const o = { debug: 1, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] } };
  if (Q.get('ph')) Object.assign(o, { host: Q.get('ph'), port: +(Q.get('pp') || 9000), path: '/', secure: false });
  return o;
}
function sendTo(id, m) { const c = conns.get(id); if (c && c.open) try { c.send(m); } catch (e) { } }
function broadcast(m, except) { for (const [id, c] of conns) if (id !== except && c.open) try { c.send(m); } catch (e) { } }
function net(m) {
  if (solo) return;
  m.f = myId;
  if (isHost) { if (m.t === 'hit') sendTo(m.to, m); else broadcast(m); }
  else if (hostConn && hostConn.open) try { hostConn.send(m); } catch (e) { }
}
function status(t) { $('status').textContent = t; }
function genCode() { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 6; i++) s += a[(Math.random() * a.length) | 0]; return s; }
function joinUrl() { return location.origin + location.pathname + '?join=' + myCode + (Q.get('ph') ? '&ph=' + Q.get('ph') + '&pp=' + (Q.get('pp') || 9000) : ''); }
async function invite() {
  const url = joinUrl();
  const text = `🧸🔫 ${myName} challenged you to Puppet Brawl (${settings.teams ? 'Red vs Blue' : 'free for all'}, first to ${settings.target}). Tap to join:`;
  if (navigator.share) { try { await navigator.share({ title: 'Puppet Brawl', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  if (IS_TOUCH) { location.href = 'sms:?&body=' + encodeURIComponent(text + ' ' + url); return; }
  try { await navigator.clipboard.writeText(url); status('Link copied! Paste it into a text.'); feed('Invite link copied'); } catch (e) { status('Text this link: ' + url); }
}
function readName() { myName = ($('name').value.trim() || 'Puppet' + ((Math.random() * 90 + 10) | 0)).slice(0, 12); try { localStorage.setItem('pb_name', myName); } catch (e) { } }
let nextIdx = 1;
function host() {
  audio(); readName(); isHost = true; myIdx = 0;
  $('bHost').style.display = 'none'; $('bSolo').style.display = 'none'; $('modeRows').style.display = 'none'; $('name').style.display = 'none';
  status('Setting up your match…');
  myCode = genCode(); myId = PREFIX + myCode;
  peer = new Peer(myId, peerOpts());
  peer.on('open', () => {
    $('sub').textContent = `Match ready (${settings.teams ? 'Red vs Blue' : 'Free for all'}, first to ${settings.target}). Text the invite to as many friends as you want, up to 8 players.`;
    $('bInvite').style.display = '';
    $('bSolo').style.display = ''; $('bSolo').textContent = 'Enter arena';
    $('bSolo').onclick = () => { startGame(); big('Friends drop in as they join. Tap 📱 Invite to text more!', 3000); };
    status('Waiting for friends…');
  });
  peer.on('connection', c => {
    c.on('open', () => {
      if (conns.size >= MAX_PLAYERS - 1) { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); return; }
      conns.set(c.peer, c);
    });
    c.on('data', m => hostData(c, m));
    c.on('close', () => { if (!conns.has(c.peer)) return; const n = nameOf(c.peer); conns.delete(c.peer); removePlayer(c.peer); broadcast({ t: 'leave', id: c.peer }); feed(n + ' left'); });
  });
  peer.on('error', e => { if (e.type === 'unavailable-id') { peer.destroy(); host(); } else if (e.type !== 'peer-unavailable') status('Connection problem: ' + e.type); });
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { } });
}
function hostData(c, m) {
  if (!m || !m.t) return;
  const id = c.peer; m.f = id;
  switch (m.t) {
    case 'hello': {
      const used = new Set([0, ...[...players.values()].map(p => p.idx)]);
      let idx = nextIdx; while (used.has(idx)) idx++; nextIdx = idx + 1;
      const name = String(m.n || 'Puppet').slice(0, 12);
      addPlayer(id, idx, name);
      const roster = [{ id: myId, idx: myIdx, n: myName }, ...[...players.values()].filter(p => !p.bot).map(p => ({ id: p.id, idx: p.idx, n: p.name }))];
      sendTo(id, { t: 'welcome', you: idx, roster, settings, sc: scores });
      broadcast({ t: 'join', id, idx, n: name }, id);
      feed(name + ' joined!'); beep(660, 0.2, 0.15, 'triangle');
      if (mode !== 'play') startGame();
      break;
    }
    case 's': case 'fx': onData(m); broadcast(m, id); break;
    case 'hit': if (m.to === myId) onData(m); else sendTo(m.to, m); break;
    case 'died': hostDeath(id, m.by, m.h, m.g); break;
  }
}
function join(code) {
  audio(); readName();
  $('bJoin').style.display = 'none'; $('name').style.display = 'none';
  status('Connecting…');
  peer = new Peer(peerOpts());
  peer.on('open', id => {
    myId = id;
    const c = peer.connect(PREFIX + code, { reliable: true });
    const to = setTimeout(() => { if (!hostConn) { status('Could not reach the match. Ask for a fresh invite.'); $('bJoin').style.display = ''; } }, 15000);
    c.on('open', () => { clearTimeout(to); hostConn = c; c.send({ t: 'hello', n: myName }); status('Joining…'); });
    c.on('data', onData);
    c.on('close', () => { hostConn = null; for (const id of [...players.keys()]) removePlayer(id); big('The host ended the match', 5000); setTimeout(() => location.href = location.pathname, 5000); });
  });
  peer.on('error', e => {
    if (e.type === 'peer-unavailable') status('That match is over. Ask your friend for a new invite.');
    else status('Connection problem: ' + e.type);
    $('bJoin').style.display = '';
  });
}
function onData(m) {
  if (!m || !m.t) return;
  switch (m.t) {
    case 'full': status('That match is full (8 players).'); break;
    case 'welcome':
      myIdx = m.you; settings = m.settings; scores = m.sc || {};
      for (const r of m.roster) if (r.id !== myId) addPlayer(r.id, r.idx, r.n);
      startGame(); big(`⚔️ ${settings.teams ? (teamOf(myIdx) ? 'You are BLUE' : 'You are RED') : 'FREE FOR ALL'} · first to ${settings.target}`, 2600);
      break;
    case 'join': addPlayer(m.id, m.idx, m.n); feed(m.n + ' joined!'); break;
    case 'leave': feed(nameOf(m.id) + ' left'); removePlayer(m.id); break;
    case 's': {
      if (m.f === myId) return;
      const pl = players.get(m.f) || addPlayer(m.f, m.i ?? 1, m.n || 'Puppet');
      pl.target.set(m.p[0], m.p[1], m.p[2]); pl.yaw = m.y; pl.pitch = m.x; pl.dead = !!m.d;
      pl.p.setGun(m.g); pl.p.setCamo(camoLevel(m.k || 0));
      break;
    }
    case 'fx': {
      if (m.f === myId) return;
      const a = new THREE.Vector3(...m.a), b = new THREE.Vector3(...m.b);
      tracer(a, b, 0xff9ee6); boom(m.g, Math.max(0.15, 1 - a.distanceTo(me.pos) / 70));
      break;
    }
    case 'hit': takeHit(m.d, !!m.h, m.g, m.f); break;
    case 'kill': applyKill(m); break;
    case 'win': onWin(m); break;
    case 'reset': onReset(); break;
  }
}

// ================= menu / start =================
for (const b of document.querySelectorAll('.seg')) b.onclick = () => {
  const key = b.dataset.teams !== undefined ? 'teams' : 'target';
  for (const o of document.querySelectorAll('.seg')) if ((o.dataset.teams !== undefined) === (key === 'teams')) o.classList.toggle('on', o === b);
  settings[key] = +(b.dataset[key]);
};
try { $('name').value = localStorage.getItem('pb_name') || ''; } catch (e) { }
function startGame() {
  audio(); if (mode === 'play') return;
  mode = 'play';
  $('menu').style.display = 'none'; $('hud').style.display = 'block';
  if (IS_TOUCH) { $('touch').style.display = 'block'; try { document.documentElement.requestFullscreen?.().catch(() => { }); } catch (e) { } }
  else $('help').style.display = 'block';
  if (isHost && !solo) $('topbtns').style.display = 'flex';
  vGuns[0].visible = me.gun === 0; vGuns[1].visible = me.gun === 1;
  vSleeve.material = felt(TEAMCOL[teamOf(myIdx)][0]);
  respawn(); updateHud();
}
$('bHost').onclick = host;
$('bInvite').onclick = invite; $('bInvite2').onclick = invite;
$('bSolo').onclick = () => {
  readName(); solo = true; isHost = true; myId = 'me';
  addPlayer('bot1', 1, 'Bot Buttons', true).target.set(0, 0, -10);
  addPlayer('bot2', 3, 'Bot Felty', true).target.set(10, 0, 8);
  startGame(); big('Practice: unstitch the bots!', 2000);
};
const joinCode = Q.get('join');
if (joinCode) {
  $('sub').textContent = "🔫 You've been challenged to Puppet Brawl! Type your name and join.";
  $('bJoin').style.display = ''; $('bJoin').classList.add('green'); $('bHost').style.display = 'none'; $('bSolo').style.display = 'none'; $('modeRows').style.display = 'none';
  $('bJoin').onclick = () => join(joinCode);
}
if (IS_TOUCH) setupTouch();
$('board').style.display = IS_TOUCH ? 'block' : 'none';
addEventListener('keyup', e => { if (e.code === 'Tab' && !IS_TOUCH) $('board').style.display = 'none'; });

// ================= loop =================
let last = performance.now(), sendT = 0, elapsed = 0, boltT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; elapsed += dt;
  // animated camos
  boltT -= dt; if (boltT <= 0) { boltT = 0.09; drawBolts(); }
  voidTex.offset.x += dt * 0.03; voidTex.offset.y += dt * 0.012;
  CAMO_MATS[3].emissive.setHSL(0.75 + Math.sin(elapsed * 0.7) * 0.08, 0.5, 0.4);
  if (mode === 'play') {
    const input = { x: stick.x, y: stick.y };
    if (keys.KeyW || keys.ArrowUp) input.y += 1; if (keys.KeyS || keys.ArrowDown) input.y -= 1;
    if (keys.KeyD || keys.ArrowRight) input.x += 1; if (keys.KeyA || keys.ArrowLeft) input.x -= 1;
    if (keys.Space) jump();
    if (!me.dead) physics(dt, input);
    me.cooldown = Math.max(0, me.cooldown - dt);
    if (me.reloading > 0) { me.reloading -= dt; if (me.reloading <= 0) { me.reloading = 0; me.ammo[me.gun] = WEAPONS[me.gun].mag; updateHud(); } }
    if (firing) tryFire(false);
    if (me.scoped) me.scopeT += dt;
    if (!me.dead && me.hp < 100 && now - me.lastHurt > 4000) { me.hp = Math.min(100, me.hp + dt * 20); updateHud(); }
    const targetFov = me.scoped ? WEAPONS[me.gun].zoom : BASE_FOV;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 28); camera.updateProjectionMatrix();
    camera.position.set(me.pos.x, me.pos.y + (me.dead ? 0.3 : EYE), me.pos.z);
    camera.rotation.set(me.pitch, me.yaw, me.dead ? 0.6 : 0);
    const sniperScope = me.scoped && me.gun === 1 && camera.fov < 45;
    $('scope').style.display = sniperScope ? 'block' : 'none';
    $('cross').style.display = sniperScope ? 'none' : 'block';
    view.visible = !sniperScope && !me.dead;
    me.recoil = Math.max(0, me.recoil - dt * 6);
    const moving = Math.hypot(me.vel.x, me.vel.z) > 1 && me.onGround;
    const bob = moving ? Math.sin(elapsed * 10) * 0.012 : Math.sin(elapsed * 1.5) * 0.003;
    view.position.set(me.scoped ? -0.2 : (moving ? Math.cos(elapsed * 5) * 0.008 : 0), bob + (me.scoped ? 0.07 : 0), me.recoil * 0.08);
    view.rotation.x = me.recoil * 0.25;
    if (solo) updateBots(dt);
    updatePlayers(dt, elapsed);
    sendT -= dt;
    if (sendT <= 0 && !solo) { sendT = 1 / 20; net({ t: 's', p: [+me.pos.x.toFixed(3), +me.pos.y.toFixed(3), +me.pos.z.toFixed(3)], y: +me.yaw.toFixed(3), x: +me.pitch.toFixed(3), g: me.gun, d: me.dead ? 1 : 0, k: me.streak, i: myIdx, n: myName }); }
  } else {
    camera.position.set(Math.sin(elapsed * 0.12) * 34, 18, Math.cos(elapsed * 0.12) * 34); camera.lookAt(0, 4, 0);
  }
  for (let i = fxList.length - 1; i >= 0; i--) {
    const f = fxList[i]; f.t -= dt; f.o.material.opacity = Math.max(0, f.t / f.max);
    if (f.grow) f.o.scale.multiplyScalar(1 + dt * 6);
    if (f.vel) { f.o.userData.v.y -= 9 * dt; f.o.position.addScaledVector(f.o.userData.v, dt); }
    if (f.t <= 0) { scene.remove(f.o); f.o.geometry.dispose(); f.o.material.dispose(); fxList.splice(i, 1); }
  }
  if (composer) composer.render(); else renderer.render(scene, camera);
}
requestAnimationFrame(loop);
window.__pb = { me, players, get scores() { return scores; }, get settings() { return settings; }, get myId() { return myId; }, tryFire, setGun, setScope, camera, onData, takeHit, applyMyCamo, conns, get hostConn() { return hostConn; } };
