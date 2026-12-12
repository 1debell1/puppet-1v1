import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const HIQ = !IS_TOUCH && !Q.get('lowq');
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
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.5, 0.88));
  composer.addPass(new OutputPass());
  // cinematic grade: warm highlights, teal-purple shadows, soft vignette, light film grain
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv;
      float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.299,0.587,0.114));
        c.rgb = mix(c.rgb * vec3(0.92,0.95,1.08), c.rgb * vec3(1.08,1.0,0.9), smoothstep(0.2,0.8,l));
        c.rgb = mix(vec3(l), c.rgb, 1.12);
        float v = smoothstep(0.95, 0.35, length(vUv - 0.5)); c.rgb *= mix(0.72, 1.0, v);
        c.rgb += (rnd(vUv) - 0.5) * 0.025; gl_FragColor = c; }`
  }));
}
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); composer && composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

// golden-hour lighting
scene.add(new THREE.HemisphereLight(0xffd6f2, 0x4a2a6a, 1.05));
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
// textures come in pairs: a color map and a normal map baked from a height map, so seams, mortar and plates catch the light
function normalFromHeight(hc, strength = 2) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const out = x.createImageData(w, h);
  const H = (i, j) => src[(((j + h) % h) * w + ((i + w) % w)) * 4] / 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (H(i + 1, j) - H(i - 1, j)) * strength, dy = (H(i, j + 1) - H(i, j - 1)) * strength;
    const L = Math.hypot(dx, dy, 1), k = (j * w + i) * 4;
    out.data[k] = (-dx / L * 0.5 + 0.5) * 255; out.data[k + 1] = (dy / L * 0.5 + 0.5) * 255; out.data[k + 2] = (1 / L * 0.5 + 0.5) * 255; out.data[k + 3] = 255;
  }
  x.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t;
}
function texPair(size, drawColor, drawHeight, strength) {
  const color = canvasTex(size, size, drawColor);
  const hc = document.createElement('canvas'); hc.width = hc.height = size; drawHeight(hc.getContext('2d'), size, size);
  return { map: color, normalMap: normalFromHeight(hc, strength) };
}
const rnd = (a, b) => a + Math.random() * (b - a);
function grime(x, w, h, n, col, rmax) { for (let i = 0; i < n; i++) { const cx = Math.random() * w, cy = Math.random() * h, r = rnd(10, rmax); const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); } }
function cracks(x, n, w, h, col, lw = 1.2) { x.strokeStyle = col; x.lineWidth = lw; for (let i = 0; i < n; i++) { let px = Math.random() * w, py = Math.random() * h; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += rnd(-14, 14); py += rnd(-14, 14); x.lineTo(px, py); } x.stroke(); } }
// floor: painted concrete slabs (2x2 per 4 m) with seams, wear and stains
const floorSeed = []; for (let i = 0; i < 4; i++) floorSeed.push(rnd(-10, 10));
const TP_FLOOR = texPair(512, (x, w, h) => {
  x.fillStyle = '#2b2236'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = floorSeed[i * 2 + j]; x.fillStyle = `hsl(272,${22 + v * 0.5}%,${30 + v * 0.4}%)`; x.fillRect(i * 256 + 3, j * 256 + 3, 250, 250); }
  grime(x, w, h, 26, 'rgba(20,10,30,.35)', 70); grime(x, w, h, 12, 'rgba(160,140,190,.18)', 50);
  cracks(x, 6, w, h, 'rgba(15,8,22,.6)'); noise(x, w, h, 0.09);
  x.fillStyle = 'rgba(255,197,49,.55)'; x.fillRect(0, 250, 6, 12); x.fillRect(250, 0, 12, 6);
}, (x, w, h) => { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); x.fillStyle = '#c0c0c0'; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) x.fillRect(i * 256 + 4, j * 256 + 4, 248, 248); cracks(x, 6, w, h, '#606060', 2); noise(x, w, h, 0.06); }, 3);
// walls: painted cinder blocks with mortar lines and grime toward the bottom
const TP_WALL = texPair(512, (x, w, h) => {
  x.fillStyle = '#4b3172'; x.fillRect(0, 0, w, h);
  const bw = w / 5, bh = h / 10;
  for (let r = 0; r < 10; r++) for (let c = -1; c < 6; c++) { const ox = (r % 2) * bw / 2; x.fillStyle = `hsl(268,${34 + rnd(-4, 4)}%,${36 + rnd(-3, 3)}%)`; x.fillRect(c * bw + ox + 2, r * bh + 2, bw - 4, bh - 4); }
  const g = x.createLinearGradient(0, h * 0.55, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(15,6,25,.45)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  grime(x, w, h, 14, 'rgba(20,8,30,.3)', 60); noise(x, w, h, 0.07);
}, (x, w, h) => { x.fillStyle = '#505050'; x.fillRect(0, 0, w, h); const bw = w / 5, bh = h / 10; x.fillStyle = '#c8c8c8'; for (let r = 0; r < 10; r++) for (let c = -1; c < 6; c++) x.fillRect(c * bw + (r % 2) * bw / 2 + 3, r * bh + 3, bw - 6, bh - 6); noise(x, w, h, 0.1); }, 2.5);
// catwalks: raised diamond-plate steel
const TP_PLATE = texPair(256, (x, w, h) => {
  x.fillStyle = '#4a4458'; x.fillRect(0, 0, w, h);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { x.save(); x.translate(i * 32 + (j % 2) * 16 + 8, j * 32 + 16); x.rotate((j + i) % 2 ? 0.7 : -0.7); x.fillStyle = '#6a6380'; x.fillRect(-9, -2.5, 18, 5); x.restore(); }
  grime(x, w, h, 10, 'rgba(10,5,20,.35)', 40); noise(x, w, h, 0.06);
}, (x, w, h) => { x.fillStyle = '#404040'; x.fillRect(0, 0, w, h); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { x.save(); x.translate(i * 32 + (j % 2) * 16 + 8, j * 32 + 16); x.rotate((j + i) % 2 ? 0.7 : -0.7); x.fillStyle = '#e0e0e0'; x.fillRect(-9, -2.5, 18, 5); x.restore(); } }, 4);
// interior plaster walls
const TP_PLASTER = texPair(256, (x, w, h) => { x.fillStyle = '#7a6a96'; x.fillRect(0, 0, w, h); grime(x, w, h, 18, 'rgba(40,25,60,.22)', 60); grime(x, w, h, 8, 'rgba(230,220,255,.15)', 40); cracks(x, 2, w, h, 'rgba(40,25,60,.5)', 1); noise(x, w, h, 0.05); },
  (x, w, h) => { x.fillStyle = '#808080'; x.fillRect(0, 0, w, h); noise(x, w, h, 0.18); }, 1.2);
// bare concrete (pillars, barriers)
const TP_CONC = texPair(256, (x, w, h) => { x.fillStyle = '#8c86a0'; x.fillRect(0, 0, w, h); grime(x, w, h, 16, 'rgba(40,30,60,.25)', 50); x.fillStyle = 'rgba(40,30,60,.35)'; for (const [a, b] of [[40, 40], [216, 40], [40, 216], [216, 216]]) { x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill(); } x.fillRect(0, 127, w, 2); noise(x, w, h, 0.1); },
  (x, w, h) => { x.fillStyle = '#909090'; x.fillRect(0, 0, w, h); x.fillStyle = '#404040'; for (const [a, b] of [[40, 40], [216, 40], [40, 216], [216, 216]]) { x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill(); } x.fillRect(0, 127, w, 2); noise(x, w, h, 0.15); }, 2);
// wooden supply crates (per-face, not tiled)
const TP_CRATE = texPair(256, (x, w, h) => {
  for (let i = 0; i < 6; i++) { x.fillStyle = `hsl(28,${38 + rnd(-6, 6)}%,${30 + rnd(-4, 4)}%)`; x.fillRect(0, i * h / 6, w, h / 6); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, i * h / 6, w, 2); }
  for (let k = 0; k < 40; k++) { x.strokeStyle = 'rgba(60,30,10,.25)'; x.beginPath(); const y = Math.random() * h; x.moveTo(0, y); x.bezierCurveTo(w / 3, y + rnd(-4, 4), w * 2 / 3, y + rnd(-4, 4), w, y); x.stroke(); }
  x.strokeStyle = '#5c3a1c'; x.lineWidth = 22; x.strokeRect(11, 11, w - 22, h - 22);
  x.fillStyle = '#9aa0a8'; for (const [a, b] of [[0, 0], [w - 26, 0], [0, h - 26], [w - 26, h - 26]]) x.fillRect(a, b, 26, 26);
  x.fillStyle = 'rgba(20,10,5,.7)'; x.font = 'bold 30px Arial'; x.fillText('PB-07', 70, 140);
  noise(x, w, h, 0.08);
}, (x, w, h) => { x.fillStyle = '#909090'; x.fillRect(0, 0, w, h); x.fillStyle = '#505050'; for (let i = 0; i < 6; i++) x.fillRect(0, i * h / 6, w, 3); x.strokeStyle = '#d0d0d0'; x.lineWidth = 22; x.strokeRect(11, 11, w - 22, h - 22); }, 3);
// corrugated shipping containers
function containerPair(hue) {
  return texPair(256, (x, w, h) => { for (let i = 0; i < 16; i++) { x.fillStyle = `hsl(${hue},45%,${i % 2 ? 30 : 38}%)`; x.fillRect(i * 16, 0, 16, h); } grime(x, w, h, 12, 'rgba(60,30,10,.35)', 50); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 0, w, 8); x.fillRect(0, h - 8, w, 8); noise(x, w, h, 0.06); },
    (x, w, h) => { for (let i = 0; i < 256; i++) { const v = 128 + Math.sin(i / 16 * Math.PI * 2) * 100; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, 0, 1, h); } }, 2);
}
const TP_CONT_A = containerPair(350), TP_CONT_B = containerPair(185);
const TP_SAND = texPair(128, (x, w, h) => { x.fillStyle = '#8a7a58'; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let c = -1; c < 3; c++) { x.fillStyle = `hsl(42,${28 + rnd(-4, 4)}%,${44 + rnd(-4, 4)}%)`; x.beginPath(); x.ellipse(c * 64 + (r % 2) * 32 + 32, r * 32 + 16, 30, 14, 0, 0, 7); x.fill(); } noise(x, w, h, 0.1); },
  (x, w, h) => { x.fillStyle = '#303030'; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let c = -1; c < 3; c++) { const g = x.createRadialGradient(c * 64 + (r % 2) * 32 + 32, r * 32 + 16, 2, c * 64 + (r % 2) * 32 + 32, r * 32 + 16, 30); g.addColorStop(0, '#f0f0f0'); g.addColorStop(1, '#303030'); x.fillStyle = g; x.beginPath(); x.ellipse(c * 64 + (r % 2) * 32 + 32, r * 32 + 16, 30, 14, 0, 0, 7); x.fill(); } }, 3);
const TEX = { floor: TP_FLOOR.map };
const std = (tp, o = {}) => new THREE.MeshStandardMaterial({ map: tp.map, normalMap: tp.normalMap, ...o });
const MAT = {
  floor: std(TP_FLOOR, { roughness: 0.82, metalness: 0.05 }),
  wall: std(TP_WALL, { roughness: 0.85 }),
  grate: std(TP_PLATE, { roughness: 0.45, metalness: 0.6 }),
  crate: std(TP_CRATE, { roughness: 0.75 }),
  concrete: std(TP_CONC, { roughness: 0.9 }),
  plaster: std(TP_PLASTER, { roughness: 0.9 }),
  contA: std(TP_CONT_A, { roughness: 0.55, metalness: 0.45 }),
  contB: std(TP_CONT_B, { roughness: 0.55, metalness: 0.45 }),
  sand: std(TP_SAND, { roughness: 1 }),
  rail: new THREE.MeshStandardMaterial({ color: 0xbfb4d6, roughness: 0.3, metalness: 0.8 }),
  step: std(TP_PLATE, { roughness: 0.5, metalness: 0.55, color: 0xd8d0e8 }),
  barrier: std(TP_CONC, { roughness: 0.85, color: 0xd8d0f0 }),
  neonPink: new THREE.MeshStandardMaterial({ color: 0xff4fd8, emissive: 0xff4fd8, emissiveIntensity: 2.2 }),
  neonCyan: new THREE.MeshStandardMaterial({ color: 0x4fe9ff, emissive: 0x4fe9ff, emissiveIntensity: 2.2 }),
  lamp: new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xfff1d6, emissiveIntensity: 1.6 }),
};
const TILE = { floor: 4, wall: 4, grate: 1.5, concrete: 3, step: 1.5, plaster: 3, contA: 2.4, contB: 2.4, sand: 1.2, barrier: 3 };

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
// pillars (tower + nest supports)
for (const [x, z] of [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]]) box(x, 0, z, 0.9, F3 - 0.4, 0.9, 'concrete');
for (const [x, z] of [[0, -9], [0, 9], [-19.9, -19.9], [19.9, 19.9]]) box(x, 0, z, 0.8, (Math.abs(x) > 10 ? F3 : F2) - 0.4, 0.8, 'concrete');
// walls with doorways and windows. openings: [center, width, bottom, top] (bottom 0 = door)
function wallRun(axis, a0, a1, fixed, y0, h, t, mat, openings = []) {
  const ops = openings.map(([c, w, b, tp]) => [c - w / 2, c + w / 2, b, tp]).sort((p, q) => p[0] - q[0]);
  const seg = (s0, s1, yb, yt) => { if (s1 - s0 < 0.01 || yt - yb < 0.01) return; const c = (s0 + s1) / 2, L = s1 - s0; if (axis === 'x') box(c, yb, fixed, L, yt - yb, t, mat); else box(fixed, yb, c, t, yt - yb, L, mat); };
  let cur = a0;
  for (const [s0, s1, b, tp] of ops) { seg(cur, s0, y0, y0 + h); if (b > 0) seg(s0, s1, y0, y0 + b); seg(s0, s1, y0 + tp, y0 + h); cur = s1; }
  seg(cur, a1, y0, y0 + h);
}
const IH = F2 - 0.4, D = (c, w = 2.2) => [c, w, 0, 2.6], WIN = (c, w = 2.4) => [c, w, 1.05, 2.2];
// ---- ground floor: enclosed corridors and rooms under the catwalk ring ----
for (const s of [-1, 1]) {
  wallRun('z', -20.5, 20.5, s * 20.65, 0, IH, 0.3, 'wall', [D(-16), WIN(-7), D(0, 2.6), WIN(7), D(16)]);
  wallRun('x', -20.5, 20.5, s * 20.65, 0, IH, 0.3, 'wall', [D(-15 * s), WIN(-7 * s), D(5 * s), WIN(11 * s), D(16.5 * s, 2)]);
  // partitions split each corridor into separate rooms (with doorways)
}
for (const p of [-10, 10]) { wallRun('x', -27.5, -20.8, p, 0, IH, 0.3, 'plaster', [D(-24.2, 1.8)]); wallRun('x', 20.8, 27.5, p, 0, IH, 0.3, 'plaster', [D(24.2, 1.8)]); wallRun('z', -27.5, -20.8, p, 0, IH, 0.3, 'plaster', [D(-24.2, 1.8)]); wallRun('z', 20.8, 27.5, p, 0, IH, 0.3, 'plaster', [D(24.2, 1.8)]); }
// corridor ceiling lights
for (const [x, z, w, d] of [[-24.2, -15, 0.25, 3], [-24.2, 0, 0.25, 3], [-24.2, 15, 0.25, 3], [24.2, -15, 0.25, 3], [24.2, 0, 0.25, 3], [24.2, 15, 0.25, 3], [-15, -24.2, 3, 0.25], [0, -24.2, 3, 0.25], [15, -24.2, 3, 0.25], [-15, 24.2, 3, 0.25], [0, 24.2, 3, 0.25], [15, 24.2, 3, 0.25]]) box(x, IH - 0.08, z, w, 0.08, d, 'lamp', false);
// cover inside the corridors
for (const [x, z, w, h, d] of [[-24, -5, 1.4, 1.2, 1.4], [24, 5, 1.4, 1.2, 1.4], [-5, -24.5, 1.4, 1.2, 1.4], [5, 24.5, 1.4, 1.2, 1.4], [-25.5, 13, 1.2, 1.0, 2.4], [25.5, -13, 1.2, 1.0, 2.4], [13, -25.5, 2.4, 1.0, 1.2], [-13, 25.5, 2.4, 1.0, 1.2], [-26, -16, 1.2, 2.0, 1.2], [26, 16, 1.2, 2.0, 1.2]]) box(x, 0, z, w, h, d, 'crate');
// ---- center room under the tower ----
for (const s of [-1, 1]) { wallRun('x', -5.95, 5.95, s * 5.6, 0, 3.2, 0.3, 'plaster', [D(0, 2.2), WIN(-3.6, 1.6), WIN(3.6, 1.6)]); wallRun('z', -5.45, 5.45, s * 5.6, 0, 3.2, 0.3, 'plaster', [D(0, 2.2)]); }
box(-3.2, 0, -3.2, 1.2, 1.1, 1.2, 'crate'); box(3.2, 0, 3.2, 1.2, 1.1, 1.2, 'crate'); box(2.5, 0, -2.6, 1.6, 1.0, 0.6, 'barrier');
box(0, 3.15, 0, 4, 0.08, 0.25, 'lamp', false);
// ---- mid-field: containers, L-walls, sandbags, barriers, crate stacks ----
function container(x, z, alongX, mat) { const L = 6, W = 2.4, H = 2.6; box(x, 0, z, alongX ? L : W, H, alongX ? W : L, mat); box(x, H, z, alongX ? L - 0.2 : W - 0.2, 0.06, alongX ? W - 0.2 : L - 0.2, mat, false); }
container(-13, -6, false, 'contA'); container(13, 6, false, 'contB'); container(-6, 13, true, 'contB'); container(6, -13, true, 'contA');
function lwall(x, z, sx, sz) { box(x, 0, z, 3, 1.6, 0.4, 'barrier'); box(x + sx * 1.3, 0, z + sz * 1.3, 0.4, 1.6, 2.6, 'barrier'); }
lwall(-10, 4, -1, 1); lwall(10, -4, 1, -1); lwall(-15, -14, 1, -1); lwall(15, 14, -1, 1);
function sandbags(x, z, rot) { for (let i = -1; i <= 1; i++) { const a = rot + i * 0.5; box(x + Math.sin(a) * 1.6, 0, z + Math.cos(a) * 1.6, 1.3, 0.95, 0.6, 'sand'); } }
sandbags(-16, 6, 0); sandbags(16, -6, Math.PI); sandbags(-4, -16, Math.PI / 2); sandbags(4, 16, -Math.PI / 2);
for (const [x, z, w, d] of [[-9, -10, 2.6, 0.6], [9, 10, 2.6, 0.6], [-17, 9, 0.6, 2.6], [17, -9, 0.6, 2.6], [-2.5, -17.5, 2.6, 0.6], [2.5, 17.5, 2.6, 0.6]]) box(x, 0, z, w, 1.0, d, 'barrier');
for (const [x, z] of [[-9, -2], [9, 2], [-2, 9], [2, -9]]) { box(x, 0, z, 1.4, 1.4, 1.4, 'crate'); box(x + 0.2, 1.4, z - 0.1, 1.1, 1.1, 1.1, 'crate'); }
for (const [x, z] of [[-14, 0], [14, 0], [0, -14], [0, 14]]) box(x, 0, z, 1.3, 1.3, 1.3, 'crate');
// ---- level 2: corner rooms on the ring (SW and NE) + cover ----
for (const [cx, cz, sx, sz] of [[-24, 24, -1, 1], [24, -24, 1, -1]]) {
  wallRun('x', cx - 3.5, cx + 3.5, cz - sz * 3.4, F2, 3.0, 0.3, 'plaster', [D(cx, 2.2), WIN(cx + sx * 2.3, 1.2)]);
  wallRun('z', cz - 3.5, cz + 3.5, cx - sx * 3.4, F2, 3.0, 0.3, 'plaster', [D(cz, 2.2), WIN(cz + sz * 2.3, 1.2)]);
  box(cx, F2 + 3.0, cz, 7, 0.3, 7, 'concrete');
  box(cx + sx * 1.8, F2, cz + sz * 1.8, 1.2, 1.1, 1.2, 'crate');
  box(cx, F2 + 2.9, cz, 1.6, 0.08, 0.25, 'lamp', false);
}
for (const [x, z, w, d] of [[-12, -24, 2, 1.4], [12, 24, 2, 1.4], [-24, 2, 1.4, 2], [24, -2, 1.4, 2], [-24, 13, 1.4, 1.4], [24, -13, 1.4, 1.4], [6, -24, 1.4, 1.4], [-6, 24, 1.4, 1.4]]) box(x, F2, z, w, 1.2, d, 'crate');
for (const [x, z, w, d] of [[-17, -24, 0.4, 3], [17, 24, 0.4, 3], [-24, -4, 3, 0.4], [24, 4, 3, 0.4]]) box(x, F2, z, w, 1.1, d, 'barrier');
// ---- level 3 cover ----
for (const [x, z] of [[-4.2, -4.2], [4.2, 4.2]]) box(x, F3, z, 1.6, 1.1, 1.6, 'crate');
box(-3.5, F3, 3, 0.4, 1.1, 2.4, 'barrier'); box(3.5, F3, -3, 0.4, 1.1, 2.4, 'barrier');
box(-25.5, F3, -25.5, 1.4, 1.0, 1.4, 'crate'); box(25.5, F3, 25.5, 1.4, 1.0, 1.4, 'crate');
box(-21, F3, -24, 0.4, 1.1, 2.2, 'barrier'); box(21, F3, 24, 0.4, 1.1, 2.2, 'barrier');
// soft interior lights so the rooms and corridors stay readable
for (const [x, y, z, c] of [[-24.2, 3.3, 0, 0xfff1d6], [24.2, 3.3, 0, 0xfff1d6], [0, 3.3, -24.2, 0xfff1d6], [0, 3.3, 24.2, 0xfff1d6], [0, 2.9, 0, 0xffd6f0]]) { const L = new THREE.PointLight(c, 22, 26, 1.6); L.position.set(x, y, z); scene.add(L); }
// a few rain puddles (small, glossy) on the ground floor
for (const [x, z, r] of [[-11, -15, 1.1], [12, 15, 0.9], [-17, 3, 0.8], [7, -7, 0.7]]) { const p = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshStandardMaterial({ color: 0x1e1430, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 })); p.rotation.x = -Math.PI / 2; p.scale.y = 0.65; p.position.set(x, 0.012, z); scene.add(p); }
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

// ---- secret route to the rocket launcher: hidden steps up from the NW nest to a ledge on top of the wall ----
const ROCKET_SPOT = new THREE.Vector3(-25.75, 12.4, -25.75);
box(-20.6, 9.2, -25.2, 1.2, 0.4, 1.2, 'wall'); box(-21.2, 10.4, -22.2, 1.2, 0.4, 1.2, 'wall'); box(-24.4, 11.6, -22.6, 1.2, 0.4, 1.2, 'wall');
box(-25.75, 12.0, -25.75, 3.5, 0.4, 3.5, 'grate');
box(-28, 12, -25.75, 1, 2.5, 4.5, 'wall'); box(-25.75, 12, -28, 4.5, 2.5, 1, 'wall');
neon(-25.75, 12.0, -24.0, 3.5, 0.08, 0.08, 'neonCyan'); neon(-24.0, 12.0, -25.75, 0.08, 0.08, 3.5, 'neonCyan');
// ---- palm trees outside the arena ----
{
  const leafTex = canvasTex(64, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.fillStyle = '#2f7a3a'; x.strokeStyle = '#1d5226'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.stroke();
    for (let y = 8; y < h - 6; y += 7) { const L = (w / 2 - 2) * Math.sin(Math.PI * y / h); x.beginPath(); x.moveTo(w / 2, y); x.lineTo(w / 2 - L, y + 14); x.lineTo(w / 2 - L + 3, y + 17); x.lineTo(w / 2, y + 5); x.moveTo(w / 2, y); x.lineTo(w / 2 + L, y + 14); x.lineTo(w / 2 + L - 3, y + 17); x.lineTo(w / 2, y + 5); x.fill(); }
  }, false);
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 0.95 });
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2 + Math.random() * 0.1, r = 34 + Math.random() * 14, h = 11 + Math.random() * 7;
    const palm = new THREE.Group(); palm.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    const lean = (Math.random() - 0.5) * 0.25; let p = new THREE.Vector3();
    for (let k = 0; k < 9; k++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.22 - k * 0.012, 0.26 - k * 0.012, h / 9 + 0.05, 8), barkMat); p = new THREE.Vector3(Math.sin(lean) * (k * h / 9) * (k / 9) * 2, k * h / 9 + h / 18, 0); seg.position.copy(p); seg.rotation.z = -lean * (k / 9) * 2; palm.add(seg); }
    const crown = new THREE.Group(); crown.position.set(p.x, h, 0); palm.add(crown);
    for (let f = 0; f < 9; f++) { const fr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 4.2), leafMat); fr.geometry.translate(0, 2.1, 0); const pivot = new THREE.Group(); pivot.rotation.y = f / 9 * Math.PI * 2; fr.rotation.x = 1.0 + Math.random() * 0.5; pivot.add(fr); crown.add(pivot); }
    palm.rotation.y = Math.random() * 6; scene.add(palm);
  }
}
const SPAWNS = [[-24, F2, -24], [24, F2, 24], [-24, F2, 8], [24, F2, -8], [-16, 0, -18], [16, 0, 18], [-17, 0, 14], [17, 0, -14], [0, F3, 2], [-2, 0, -19], [2, 0, 19], [-23.5, F3, -23.5], [23.5, F3, 23.5], [-24, 0, -4], [24, 0, 4], [4, 0, -24], [-4, 0, 24], [-24, 0, 20], [24, 0, -20], [10, F2, -24], [-10, F2, 24], [-3, 0, 0], [-24, F2, 24.5], [24, F2, -24.5]];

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

// ================= weapons (all original designs and names) =================
const WEAPONS = {
  kestrel:  { name: 'KESTREL BOLT', cat: 'SNIPER', model: 'sniper', mag: 5, rate: 0.85, dmg: { head: 250, body: 120, legs: 80 }, hip: 0.07, ads: 0, readyT: 0.1, reload: 1.8, zoom: 24, auto: false, range: 400, magnet: 0.38, scope: true, snd: 1, desc: 'Fast bolt-action. One-shot body, built to quick-scope.' },
  hawk:     { name: 'HAWK .50', cat: 'SNIPER', model: 'sniper2', mag: 4, rate: 1.15, dmg: { head: 300, body: 150, legs: 110 }, hip: 0.09, ads: 0, readyT: 0.16, reload: 2.3, zoom: 15, auto: false, range: 500, magnet: 0.3, scope: true, snd: 1, desc: 'Heavy hitter with a deeper zoom.' },
  stitcher: { name: 'STITCHER AR', cat: 'AR', model: 'ar', mag: 30, rate: 0.09, dmg: { head: 34, body: 17, legs: 12 }, hip: 0.022, ads: 0.006, readyT: 0.08, reload: 1.5, zoom: 55, auto: true, range: 140, snd: 0, desc: 'Balanced full-auto rifle.' },
  ranger:   { name: 'RANGER AR', cat: 'AR', model: 'ar2', mag: 25, rate: 0.13, dmg: { head: 46, body: 24, legs: 16 }, hip: 0.026, ads: 0.004, readyT: 0.1, reload: 1.7, zoom: 50, auto: true, range: 160, snd: 0, desc: 'Slower, harder-hitting rifle.' },
  wasp:     { name: 'WASP SMG', cat: 'SMG', model: 'smg', mag: 35, rate: 0.06, dmg: { head: 26, body: 13, legs: 10 }, hip: 0.03, ads: 0.012, readyT: 0.05, reload: 1.3, zoom: 62, auto: true, range: 70, fast: true, snd: 0, desc: 'Shreds up close. You move faster.' },
  vandal:   { name: 'VANDAL SMG', cat: 'SMG', model: 'smg2', mag: 30, rate: 0.075, dmg: { head: 30, body: 15, legs: 11 }, hip: 0.026, ads: 0.01, readyT: 0.06, reload: 1.4, zoom: 60, auto: true, range: 80, fast: true, snd: 0, desc: 'Suppressed, steady SMG.' },
  hornet:   { name: 'HORNET 9', cat: 'PISTOL', model: 'pistol', mag: 12, rate: 0.14, dmg: { head: 52, body: 26, legs: 18 }, hip: 0.018, ads: 0.006, readyT: 0.04, reload: 1.1, zoom: 65, auto: false, range: 90, fast: true, snd: 0, desc: 'Quick semi-auto sidearm.' },
  brick:    { name: 'BRICK .45', cat: 'PISTOL', model: 'revolver', mag: 6, rate: 0.38, dmg: { head: 100, body: 52, legs: 35 }, hip: 0.02, ads: 0.004, readyT: 0.06, reload: 1.9, zoom: 60, auto: false, range: 110, fast: true, snd: 1, desc: 'Big revolver. Two to the body.' },
  rocket:   { name: 'SKYBREAKER RL', cat: 'SECRET', model: 'rocket', mag: 1, rate: 0.9, dmg: { head: 0, body: 0, legs: 0 }, hip: 0.01, ads: 0, readyT: 0.1, reload: 1.4, zoom: 55, auto: false, range: 200, rocket: true, snd: 1, desc: 'Hidden up top.' },
};
const CLASS_IDS = ['kestrel', 'hawk', 'stitcher', 'ranger', 'wasp', 'vandal', 'hornet', 'brick'];

// ================= gun models =================
const M = (c, r = 0.5, m = 0.3, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });
const GUNMETAL = M(0x26262c, 0.35, 0.85), GRIP = M(0x1c1c1c, 0.8, 0.1), GLASS = M(0x66e0ff, 0.05, 0.2, { emissive: 0x2288aa, emissiveIntensity: 0.4 }), BRASS = M(0xd6a640, 0.3, 0.9), WOOD = M(0x8a5a2b, 0.6, 0.05), CHROME = M(0xdadde6, 0.15, 1.0);
function part(geo, mat, x, y, z, camo, list) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; if (camo) list.push(m); return m; }
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const C = (r1, r2, h, s = 16) => { const g = new THREE.CylinderGeometry(r1, r2, h, s); g.rotateX(Math.PI / 2); return g; };
function makeGun(id) {
  const g = new THREE.Group(), camo = [], base = CAMO_MATS[0], kind = WEAPONS[id].model;
  const P = (geo, mat, x, y, z, c) => { const m = part(geo, mat, x, y, z, c, camo); g.add(m); return m; };
  if (kind === 'ar' || kind === 'ar2') {
    const L = kind === 'ar2' ? 1.12 : 1;
    P(B(0.11, 0.15, 0.62 * L), base, 0, 0, 0, true); P(B(0.1, 0.05, 0.5 * L), GUNMETAL, 0, 0.1, -0.02);
    P(B(0.12, 0.12, 0.34), base, 0, -0.005, -0.46 * L, true); P(C(0.022, 0.022, 0.32 * L), GUNMETAL, 0, 0.01, -0.8 * L); P(C(0.035, 0.035, 0.07), GUNMETAL, 0, 0.01, -0.98 * L);
    const mag = P(B(0.075, 0.26, 0.12), GUNMETAL, 0, -0.18, -0.1); mag.rotation.x = kind === 'ar2' ? 0.12 : 0.28;
    P(B(0.09, 0.16, 0.3), base, 0, -0.03, 0.43 * L, true); const gr = P(B(0.07, 0.17, 0.08), GRIP, 0, -0.15, 0.15); gr.rotation.x = -0.25;
    if (kind === 'ar2') { P(B(0.05, 0.08, 0.2), GUNMETAL, 0, 0.17, 0.05); P(B(0.03, 0.06, 0.03), GUNMETAL, 0, 0.14, -0.6); } else P(B(0.06, 0.07, 0.12), GLASS, 0, 0.16, -0.05);
  } else if (kind === 'smg' || kind === 'smg2') {
    P(B(0.1, 0.14, 0.42), base, 0, 0, 0, true); P(B(0.09, 0.04, 0.36), GUNMETAL, 0, 0.09, 0);
    P(C(0.02, 0.02, 0.16), GUNMETAL, 0, 0.01, -0.29);
    if (kind === 'smg2') P(C(0.04, 0.04, 0.28), GRIP, 0, 0.01, -0.44); else P(B(0.11, 0.1, 0.12), base, 0, -0.01, -0.25, true);
    P(B(0.06, 0.32, 0.07), GUNMETAL, 0, -0.22, -0.06); const gr = P(B(0.065, 0.16, 0.08), GRIP, 0, -0.13, 0.13); gr.rotation.x = -0.2;
    P(B(0.02, 0.02, 0.28), GUNMETAL, 0.035, -0.02, 0.32); P(B(0.02, 0.02, 0.28), GUNMETAL, -0.035, -0.02, 0.32); P(B(0.09, 0.12, 0.03), GRIP, 0, -0.04, 0.46);
    P(B(0.05, 0.05, 0.08), GLASS, 0, 0.14, 0.02);
  } else if (kind === 'pistol') {
    P(B(0.07, 0.07, 0.3), base, 0, 0.03, -0.05, true); P(B(0.065, 0.05, 0.26), GUNMETAL, 0, -0.02, -0.04);
    const gr = P(B(0.06, 0.18, 0.08), GRIP, 0, -0.12, 0.06); gr.rotation.x = -0.2; P(C(0.014, 0.014, 0.04), GUNMETAL, 0, 0.03, -0.22);
  } else if (kind === 'revolver') {
    P(C(0.022, 0.022, 0.34), CHROME, 0, 0.04, -0.2); P(B(0.03, 0.03, 0.34), CHROME, 0, 0.075, -0.2);
    const cyl = P(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 6), base, 0, 0.02, 0.0, true); cyl.rotation.x = Math.PI / 2;
    P(B(0.05, 0.08, 0.16), CHROME, 0, 0.02, 0.06); const gr = P(B(0.055, 0.18, 0.08), WOOD, 0, -0.1, 0.12); gr.rotation.x = -0.35;
  } else if (kind === 'rocket') {
    P(C(0.09, 0.09, 1.1), base, 0, 0.03, -0.1, true); P(C(0.11, 0.09, 0.12), GUNMETAL, 0, 0.03, -0.68); P(C(0.1, 0.11, 0.1), GUNMETAL, 0, 0.03, 0.47);
    const war = P(new THREE.ConeGeometry(0.07, 0.18, 12), M(0xff4f6a, 0.4, 0.2, { emissive: 0xff2040, emissiveIntensity: 0.5 }), 0, 0.03, -0.8); war.rotation.x = -Math.PI / 2;
    P(B(0.06, 0.16, 0.08), GRIP, 0, -0.12, 0.05); P(B(0.06, 0.16, 0.08), GRIP, 0, -0.12, -0.3); P(B(0.08, 0.1, 0.14), GLASS, -0.11, 0.1, -0.1);
  } else { // snipers
    const big = kind === 'sniper2';
    P(B(0.1, 0.13, 0.62), base, 0, 0, 0, true); P(B(0.11, 0.12, 0.42), base, 0, -0.01, -0.5, true);
    P(C(big ? 0.034 : 0.024, big ? 0.04 : 0.03, 0.62), GUNMETAL, 0, 0.0, -0.98);
    for (let i = 0; i < 3; i++) P(B(0.055, 0.008, 0.5), GUNMETAL, 0, (i - 1) * 0.022, -0.95);
    P(B(big ? 0.1 : 0.07, big ? 0.08 : 0.06, 0.12), GUNMETAL, 0, 0, -1.32); P(B(0.072, 0.02, 0.02), GRIP, 0, 0.0, -1.3);
    P(C(big ? 0.06 : 0.048, big ? 0.06 : 0.048, 0.4), GUNMETAL, 0, 0.14, -0.02); P(C(big ? 0.08 : 0.064, 0.05, 0.09), GUNMETAL, 0, 0.14, -0.24);
    P(C(0.058, 0.048, 0.08), GUNMETAL, 0, 0.14, 0.19); P(C(big ? 0.075 : 0.058, big ? 0.075 : 0.058, 0.01), GLASS, 0, 0.14, -0.29);
    P(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 10), GUNMETAL, 0, 0.2, -0.02);
    P(B(0.03, 0.06, 0.03), GUNMETAL, 0, 0.08, -0.12); P(B(0.03, 0.06, 0.03), GUNMETAL, 0, 0.08, 0.1);
    const bolt = P(C(0.013, 0.013, 0.1), GUNMETAL, 0.08, 0.03, 0.12); bolt.rotation.y = Math.PI / 2; P(new THREE.SphereGeometry(0.024, 10, 8), BRASS, 0.13, 0.03, 0.12);
    P(B(0.06, 0.18, 0.1), GRIP, 0, -0.13, 0.22); P(B(0.085, 0.07, 0.42), base, 0, -0.02, 0.5, true); P(B(0.085, 0.07, 0.2), base, 0, -0.16, 0.62, true);
    P(B(0.085, 0.22, 0.05), GRIP, 0, -0.07, 0.74); P(B(0.06, 0.1, 0.08), GUNMETAL, 0, -0.1, -0.05);
    if (big) { for (const sx of [-1, 1]) { const leg = P(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 6), GUNMETAL, sx * 0.04, -0.1, -0.75); leg.rotation.x = 1.2; } }
  }
  g.userData.camo = camo; g.userData.level = 0;
  return g;
}
function setGunCamo(g, lvl) { if (g.userData.level === lvl) return; g.userData.level = lvl; for (const m of g.userData.camo) m.material = CAMO_MATS[lvl]; }

// ================= characters (original stylized soldiers) =================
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
  const jacketM = M(col2, 0.7, 0.05);
  for (const sx of [-1, 1]) { const jp = new THREE.Mesh(B(0.17, 0.5, 0.44), jacketM); jp.position.set(sx * 0.17, 0.28, 0.0); spine.add(jp); const lap = new THREE.Mesh(B(0.05, 0.22, 0.02), jacketM); lap.position.set(sx * 0.07, 0.46, -0.205); lap.rotation.z = sx * 0.35; spine.add(lap); }
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 6, 16), jacketM); collar.rotation.x = Math.PI / 2; collar.position.y = 0.55; spine.add(collar);
  // jetpack (shown during jetpack events)
  const jet = new THREE.Group(); jet.position.set(0, 0.3, 0.26); spine.add(jet); jet.visible = false;
  for (const sx of [-1, 1]) { const tank = Cap(0.08, 0.28, M(0xd8d8e0, 0.25, 0.85)); tank.position.x = sx * 0.1; jet.add(tank); const noz = Cy(0.05, 0.07, 0.08, M(0x333333, 0.4, 0.8)); noz.position.set(sx * 0.1, -0.26, 0); jet.add(noz); }
  const flames = new THREE.Group(); flames.position.y = -0.3; jet.add(flames);
  for (const sx of [-1, 1]) { const fl = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.4, 8), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85 })); fl.rotation.x = Math.PI; fl.position.set(sx * 0.1, -0.2, 0); flames.add(fl); }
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
  if (idx % 2) { const shadesM = M(0x0a0a0a, 0.1, 0.6); for (const sx of [-1, 1]) { const l = new THREE.Mesh(B(0.07, 0.035, 0.01), shadesM); l.position.set(sx * 0.055, 0.02, -0.165); head.add(l); } const br = new THREE.Mesh(B(0.17, 0.01, 0.01), shadesM); br.position.set(0, 0.035, -0.165); head.add(br); }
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
  const gunMount = new THREE.Group(); gunMount.position.set(0.1, -0.1, -0.45); gunMount.scale.setScalar(0.85); arms.add(gunMount);
  const gunCache = {}; let curGun = null, curCamo = 0;
  // legs with knees
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.11, -0.02, 0); hips.add(hip);
    const thigh = Cap(0.085, 0.3, pantsM); thigh.position.y = -0.22; hip.add(thigh);
    const pocket = new THREE.Mesh(B(0.04, 0.12, 0.1), M(0x323b22, 0.9, 0)); pocket.position.set(sx * 0.085, -0.25, 0); hip.add(pocket);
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
    root, head, arms, tag, hitboxes: [hitHead, hitBody, hitLegs],
    setGun(id) { if (!WEAPONS[id] || curGun === id) return; curGun = id; for (const k in gunCache) gunCache[k].visible = false; if (!gunCache[id]) { gunCache[id] = makeGun(id); gunMount.add(gunCache[id]); } gunCache[id].visible = true; setGunCamo(gunCache[id], curCamo); },
    setCamo(l) { curCamo = l; for (const k in gunCache) setGunCamo(gunCache[k], l); },
    setJet(on, thrust, t) { jet.visible = on; flames.visible = on && thrust; if (flames.visible) flames.scale.y = 0.8 + Math.sin(t * 40) * 0.25; },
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
      st.kick = Math.max(0, (st.kick || 0) - dt * 8); if (o.fired) st.kick = 1;
      st.rel = (st.rel || 0) + ((o.reload ? 1 : 0) - (st.rel || 0)) * Math.min(1, dt * 10);
      arms.rotation.x += st.rel * 0.6 - st.kick * 0.12; arms.rotation.z = st.rel * 0.35; gunMount.rotation.z = st.rel * 0.8;
      back.rotation.x = 0.15 + Math.sin(p * 2) * 0.12 * k + (airborne ? -0.3 : 0); // mullet bounce
      head.rotation.y = -spine.rotation.y * 0.8;
    }
  };
}

// ================= first-person viewmodel =================
const view = new THREE.Group(); camera.add(view);
const vMount = new THREE.Group(); view.add(vMount);
const vGunCache = {};
const VPOS = { pistol: [0.17, -0.17, -0.38, 0.7], revolver: [0.17, -0.17, -0.38, 0.7], smg: [0.19, -0.19, -0.42, 0.6], smg2: [0.19, -0.19, -0.42, 0.6], rocket: [0.22, -0.2, -0.4, 0.55] };
function vGun(id) {
  if (!vGunCache[id]) { const g = makeGun(id); const vp = VPOS[WEAPONS[id].model] || [0.2, -0.2, -0.45, 0.55]; g.position.set(vp[0], vp[1], vp[2]); g.scale.setScalar(vp[3]); g.traverse(o => { if (o.isMesh) o.castShadow = false; }); vMount.add(g); vGunCache[id] = g; }
  return vGunCache[id];
}
const vGlove = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), M(0x1d1d1d, 0.8, 0)); vGlove.position.set(0.19, -0.27, -0.36); vMount.add(vGlove);
const vSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.32, 14), M(0x9e1f1f, 0.7, 0.05)); vSleeve.rotation.x = Math.PI / 2.4; vSleeve.position.set(0.23, -0.34, -0.2); vMount.add(vSleeve);
const flash = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffdd77 }));
const flashLight = new THREE.PointLight(0xffaa55, 0, 6); flash.add(flashLight); flash.visible = false; view.add(flash);

// ================= state =================
const me = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, onGround: false, hp: 100, dead: false, slot: 0, loadout: ['kestrel', 'hornet'], ammo: [5, 12], reloading: 0, cooldown: 0, scoped: false, scopeT: 0, lastHurt: 0, recoil: 0, streak: 0, swapT: 0, rockets: 0, prevSlot: 0, landT: 0, firedT: 0 };
let myId = rid(), myName = '', myIdx = 0, isHost = false, solo = false, mode = 'menu', myCode = null, hostId = null;
let settings = { teams: 0, target: 10 };
let myClass = loadClass(), pendingClass = null;
const players = new Map();
let scores = {}, roundOver = false;
let jetT = 0, jetThrust = false, rocketAvail = true;
const keys = {};
let firing = false, jumpHeld = false;
const PR = 0.35, PH = 1.9, EYE = 1.75;
const teamOf = idx => idx % 2;
const isEnemy = pl => !settings.teams || teamOf(pl.idx) !== teamOf(myIdx);
const nameOf = id => id === myId ? myName : (players.get(id)?.name || 'Soldier');
const idxOf = id => id === myId ? myIdx : (players.get(id)?.idx ?? 1);
const curW = () => WEAPONS[curId()];
function curId() { return me.slot === 2 ? 'rocket' : me.loadout[me.slot]; }
function rid() { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 8; i++) s += a[(Math.random() * a.length) | 0]; return s; }
function loadClass() { try { const c = JSON.parse(localStorage.getItem('pb_class')); if (c && WEAPONS[c[0]] && WEAPONS[c[1]]) return c; } catch (e) { } return ['kestrel', 'hornet']; }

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
let sprinting = false;
function physics(dt, input) {
  const w = curW();
  sprinting = (keys.ShiftLeft || keys.ShiftRight || Math.hypot(stick.x, stick.y) > 0.95) && input.y > 0.5 && !me.scoped && !firing;
  const sp = (me.scoped ? 4.2 : sprinting ? 8.6 : 6.8) * (w.fast ? 1.08 : 1);
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  let wx = fx * input.y + rx * input.x, wz = fz * input.y + rz * input.x; const L = Math.hypot(wx, wz); if (L > 1) { wx /= L; wz /= L; }
  const accel = me.onGround ? 14 : (jetT > 0 ? 7 : 4);
  me.vel.x += (wx * sp - me.vel.x) * Math.min(1, accel * dt); me.vel.z += (wz * sp - me.vel.z) * Math.min(1, accel * dt);
  jetThrust = jetT > 0 && (keys.Space || jumpHeld) && !me.dead;
  if (jetThrust) me.vel.y = Math.min(7, me.vel.y + 34 * dt);
  me.vel.y -= (jetT > 0 ? 15 : 22) * dt;
  moveAxis('x', me.vel.x * dt); moveAxis('z', me.vel.z * dt);
  const wasAir = !me.onGround, fallV = me.vel.y;
  me.onGround = false;
  const dy = me.vel.y * dt; me.pos.y += dy;
  const s = blocked(me.pos);
  if (s) { if (dy < 0) { me.pos.y = s.max.y; me.onGround = true; if (wasAir && fallV < -7) me.landT = Math.min(0.25, -fallV * 0.02); } else me.pos.y = s.min.y - PH - 0.001; me.vel.y = 0; }
  else { me.pos.y -= 0.03; if (blocked(me.pos)) me.onGround = true; me.pos.y += 0.03; }
  if (me.pos.y > 30) { me.pos.y = 30; me.vel.y = Math.min(0, me.vel.y); }
  if (me.pos.y < -10) respawn();
}

// ================= input =================
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (mode !== 'play') return;
  if (e.code === 'Digit1') setSlot(0); else if (e.code === 'Digit2') setSlot(1); else if (e.code === 'Digit3' && me.rockets > 0) setSlot(2); else if (e.code === 'KeyQ') setSlot(me.slot === 0 ? 1 : 0);
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyC') openClass(true);
  if (e.code === 'Tab') { e.preventDefault(); $('board').style.display = 'block'; }
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Tab' && !IS_TOUCH) $('board').style.display = 'none'; });
const cv = renderer.domElement;
cv.addEventListener('mousedown', e => {
  if (mode !== 'play' || IS_TOUCH || classOpen) return;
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

// touch: left stick, right-side look. AIM sits right above FIRE: hold AIM to scope in, swipe DOWN onto FIRE to shoot.
const stick = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
const lookT = { id: null, x: 0, y: 0 };
const aimT = { id: null, fired: false, overFire: false };
const fireTouches = new Set();
function overEl(el, x, y) { const r = el.getBoundingClientRect(); const pad = 14; return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad; }
function setupTouch() {
  const knob = $('knob'), stickEl = $('stick'), tl = $('touch'), fireEl = $('tFire'), aimEl = $('tScope');
  const fireDown = t => { audio(); if (lookT.id === null) { lookT.id = t.identifier; lookT.x = t.clientX; lookT.y = t.clientY; } fireTouches.add(t.identifier); firing = true; tryFire(true); };
  const fireUp = t => { fireTouches.delete(t.identifier); firing = fireTouches.size > 0 || aimT.overFire; };
  const aimDown = t => { audio(); aimT.id = t.identifier; aimT.fired = false; aimT.overFire = false; lookT.id = t.identifier; lookT.x = t.clientX; lookT.y = t.clientY; setScope(true); aimEl.classList.add('held'); };
  const aimEnd = () => { if (aimT.overFire) { aimT.overFire = false; firing = fireTouches.size > 0; } aimT.id = null; setScope(false); aimEl.classList.remove('held'); fireEl.classList.remove('held'); };
  const btn = (id, down, up) => {
    const el = $(id);
    el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); for (const t of e.changedTouches) down(t, el); }, { passive: false });
    const end = e => { e.preventDefault(); for (const t of e.changedTouches) { up && up(t); if (t.identifier === aimT.id) aimEnd(); if (lookT.id === t.identifier) lookT.id = null; } };
    el.addEventListener('touchend', end, { passive: false }); el.addEventListener('touchcancel', end);
  };
  btn('tFire', fireDown, fireUp); btn('tFire2', fireDown, fireUp);
  btn('tScope', aimDown);
  btn('tJump', () => { jumpHeld = true; jump(); }, () => { jumpHeld = false; });
  btn('tSwap', () => setSlot(me.slot === 0 ? 1 : me.slot === 1 ? (me.rockets > 0 ? 2 : 0) : 0)); btn('tReload', () => startReload());
  tl.addEventListener('touchstart', e => {
    e.preventDefault(); audio();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.42 && stick.id === null) { stick.id = t.identifier; stick.cx = t.clientX; stick.cy = t.clientY; stickEl.style.left = (t.clientX - 65) + 'px'; stickEl.style.top = (t.clientY - 65) + 'px'; stickEl.style.bottom = 'auto'; }
      else if (lookT.id === null) { lookT.id = t.identifier; lookT.x = t.clientX; lookT.y = t.clientY; }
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
        // while swiping from AIM to FIRE, damp vertical look so the swipe doesn't yank the aim down
        const dyk = t.identifier === aimT.id ? 0.25 : 1;
        look((t.clientX - lookT.x) * 0.006, (t.clientY - lookT.y) * 0.006 * dyk); lookT.x = t.clientX; lookT.y = t.clientY;
      }
      if (t.identifier === aimT.id) {
        const over = overEl(fireEl, t.clientX, t.clientY);
        if (over && !aimT.overFire) {
          aimT.overFire = true; fireEl.classList.add('held');
          if (!curW().auto) { if (!aimT.fired) { aimT.fired = true; tryFire(true); } } else { firing = true; tryFire(true); }
        } else if (!over && aimT.overFire) {
          aimT.overFire = false; fireEl.classList.remove('held'); firing = fireTouches.size > 0;
          if (!curW().auto) { aimT.fired = false; setScope(true); }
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
  const len = kind === 2 ? 1.2 : kind === 1 ? 0.6 : 0.12;
  const buf = actx.createBuffer(1, actx.sampleRate * len, actx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, kind ? 4 : 2);
  const src = actx.createBufferSource(); src.buffer = buf;
  const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 2 ? 600 : kind === 1 ? 1600 : 2800;
  const g = actx.createGain(); g.gain.value = (kind === 2 ? 0.8 : 0.4) * vol;
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start();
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
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe9ff, transparent: true }));
  puff.position.copy(b); scene.add(puff); fxList.push({ o: puff, t: 0.3, max: 0.3, grow: true });
}
function sparks(p, color = 0xff3b3b, n = 6) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.04, 5, 4), new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.copy(p); m.userData.v = new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3);
    scene.add(m); fxList.push({ o: m, t: 0.5, max: 0.5, vel: true });
  }
}
function explosion(p) {
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true }));
  s.position.copy(p); scene.add(s); fxList.push({ o: s, t: 0.5, max: 0.5, grow: 2.2 });
  const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), new THREE.MeshBasicMaterial({ color: 0x3a2a40, transparent: true })); s2.position.copy(p); scene.add(s2); fxList.push({ o: s2, t: 1.1, max: 1.1, grow: 1.2, rise: true });
  const L = new THREE.PointLight(0xff8a30, 30, 18); L.position.copy(p); scene.add(L); setTimeout(() => scene.remove(L), 180);
  sparks(p, 0xffc060, 14);
  const d = p.distanceTo(me.pos); boom(2, Math.max(0.15, 1 - d / 60)); if (d < 12) me.recoil = Math.max(me.recoil, 0.8 * (1 - d / 12));
}
function setSlot(i) {
  if (me.dead || i === me.slot) return;
  if (i === 2 && me.rockets <= 0) return;
  me.prevSlot = me.slot; me.slot = i; me.reloading = 0; me.cooldown = 0.3; me.swapT = 0.3; setScope(false);
  showVGun(); beep(500, 0.05, 0.08); updateHud();
}
function showVGun() { for (const k in vGunCache) vGunCache[k].visible = false; vGun(curId()).visible = true; applyMyCamo(); }
function setScope(on) { if (on && (me.dead || me.reloading > 0)) return; if (on && me.scoped) return; me.scoped = on; me.scopeT = 0; }
function startReload() {
  const w = curW();
  if (me.reloading > 0 || me.dead || w.rocket) return;
  if (me.ammo[me.slot] === w.mag) return;
  me.reloading = w.reload; setScope(false); beep(300, 0.1, 0.08, 'triangle'); updateHud();
}
function targetsList() { const t = []; for (const pl of players.values()) if (!pl.dead && isEnemy(pl)) t.push(...pl.p.hitboxes); return t; }
function ownerOf(mesh) { for (const [id, pl] of players) if (pl.p.hitboxes.includes(mesh)) return id; return null; }
function syncCamera() { camera.position.set(me.pos.x, me.pos.y + EYE, me.pos.z); camera.rotation.set(me.pitch, me.yaw, 0); camera.updateMatrixWorld(true); for (const pl of players.values()) pl.p.root.updateMatrixWorld(true); }
function tryFire(press) {
  if (mode !== 'play' || me.dead || classOpen) return;
  const w = curW(), id = curId();
  if (!press && !w.auto) return;
  if (me.cooldown > 0 || me.reloading > 0 || me.swapT > 0) return;
  if (w.rocket) { if (me.rockets <= 0) return; fireRocket(); return; }
  if (me.ammo[me.slot] <= 0) { startReload(); return; }
  me.ammo[me.slot]--; me.cooldown = w.rate; me.firedT = 0.12;
  const ready = me.scoped && me.scopeT >= w.readyT;
  const spread = ready ? w.ads : w.hip * (me.onGround ? 1 : 1.5) * (sprinting ? 1.5 : 1);
  syncCamera();
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  dir.x += (Math.random() - 0.5) * spread * 2; dir.y += (Math.random() - 0.5) * spread * 2; dir.z += (Math.random() - 0.5) * spread * 2; dir.normalize();
  const origin = camera.getWorldPosition(new THREE.Vector3());
  ray.set(origin, dir); ray.far = w.range;
  const hits = ray.intersectObjects(rayMeshes.concat(targetsList()), false);
  let end = origin.clone().addScaledVector(dir, w.range), victim = null, zone = null;
  if (hits.length) { end = hits[0].point; const o = ownerOf(hits[0].object); if (o) { victim = o; zone = hits[0].object.userData.zone; } }
  if (!victim && ready && w.magnet) { // quick-scope assist: a scoped sniper shot that grazes a player still connects
    const wallD = hits.length ? hits[0].distance : w.range; let best = w.magnet;
    for (const [pid, pl] of players) {
      if (pl.dead || !isEnemy(pl)) continue;
      const c = pl.p.root.position.clone().add(new THREE.Vector3(0, 1.3, 0));
      const along = c.clone().sub(origin).dot(dir); if (along <= 0 || along > wallD) continue;
      const dist = origin.clone().addScaledVector(dir, along).distanceTo(c);
      if (dist < best) { best = dist; victim = pid; zone = 'body'; end = origin.clone().addScaledVector(dir, along); }
    }
  }
  if (victim) { dealDamage(victim, w.dmg[zone], zone === 'head', id); sparks(end); }
  else if (hits.length) sparks(end, 0xffe0a0, 3);
  const muzzle = new THREE.Vector3(0.2, -0.17, -0.95).applyMatrix4(camera.matrixWorld);
  tracer(muzzle, end);
  net({ t: 'fx', a: [origin.x, origin.y - 0.25, origin.z], b: [end.x, end.y, end.z], g: id });
  boom(w.snd); me.recoil = w.cat === 'SNIPER' ? 1 : w.cat === 'PISTOL' ? 0.5 : 0.3;
  me.pitch = Math.min(1.5, me.pitch + (w.cat === 'SNIPER' ? 0.025 : 0.007));
  flash.position.set(0.2, -0.19, w.cat === 'SNIPER' ? -1.2 : -0.85); flash.visible = true; flashLight.intensity = 6;
  setTimeout(() => { flash.visible = false; flashLight.intensity = 0; }, 45);
  if (w.cat === 'SNIPER') setTimeout(() => setScope(false), 70);
  if (me.ammo[me.slot] <= 0) setTimeout(startReload, 250);
  updateHud();
}
function dealDamage(victim, dmg, head, gun) {
  hitMarker(head);
  const pl = players.get(victim); if (!pl) return;
  if (pl.bot) damageBot(victim, dmg, head, gun);
  else net({ t: 'hit', to: victim, d: dmg, h: head ? 1 : 0, g: gun });
}
function hitMarker(head) { const h = $('hit'); h.style.color = head ? '#ffd23f' : '#ffffff'; h.style.opacity = 1; setTimeout(() => h.style.opacity = 0, 160); beep(head ? 1400 : 900, 0.05, 0.12); }

// rockets
const rockets = [];
const rocketGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8).rotateX(Math.PI / 2), rocketMat = M(0xff4f6a, 0.4, 0.3, { emissive: 0xff2040, emissiveIntensity: 0.6 });
function spawnRocket(pos, vel, mine) {
  const m = new THREE.Mesh(rocketGeo, rocketMat); m.position.copy(pos); m.lookAt(pos.clone().add(vel)); scene.add(m);
  const glow = new THREE.PointLight(0xffa040, 4, 6); m.add(glow);
  rockets.push({ m, vel: vel.clone(), mine, t: 0 });
}
function fireRocket() {
  syncCamera();
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  const pos = new THREE.Vector3(0.25, -0.15, -0.9).applyMatrix4(camera.matrixWorld);
  const vel = dir.multiplyScalar(38);
  spawnRocket(pos, vel, true);
  net({ t: 'rk', a: pos.toArray(), v: vel.toArray() });
  me.rockets--; me.cooldown = curW().rate; me.recoil = 1; boom(1, 0.8);
  if (me.rockets <= 0) setTimeout(() => { if (me.slot === 2) { me.slot = 2; setSlotForce(me.prevSlot === 2 ? 0 : me.prevSlot); } }, 400);
  updateHud();
}
function setSlotForce(i) { me.slot = -1; setSlot(i); }
function pointHitsWorld(p) { for (const s of solids) if (p.x > s.min.x && p.x < s.max.x && p.y > s.min.y && p.y < s.max.y && p.z > s.min.z && p.z < s.max.z) return true; return false; }
function updateRockets(dt) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i]; r.t += dt;
    let hit = false; const steps = 4;
    for (let k = 0; k < steps && !hit; k++) {
      r.m.position.addScaledVector(r.vel, dt / steps);
      if (pointHitsWorld(r.m.position) || r.t > 5) hit = true;
      for (const pl of players.values()) if (!pl.dead && pl.p.root.position.clone().add(new THREE.Vector3(0, 1.1, 0)).distanceTo(r.m.position) < 0.7) hit = true;
      if (!r.mine && me.pos.clone().add(new THREE.Vector3(0, 1.1, 0)).distanceTo(r.m.position) < 0.7) hit = true;
    }
    if (Math.random() < 0.6) { const sm = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), new THREE.MeshBasicMaterial({ color: 0xd8c8e8, transparent: true })); sm.position.copy(r.m.position); scene.add(sm); fxList.push({ o: sm, t: 0.6, max: 0.6, grow: 1.5 }); }
    if (hit) {
      const p = r.m.position.clone(); scene.remove(r.m); rockets.splice(i, 1); explosion(p);
      if (r.mine) {
        const R = 4.8;
        for (const [pid, pl] of players) { if (pl.dead || !isEnemy(pl)) continue; const d = pl.p.root.position.clone().add(new THREE.Vector3(0, 1, 0)).distanceTo(p); if (d < R) dealDamage(pid, Math.round(140 * (1 - d / R) + 20), false, 'rocket'); }
        const dm = me.pos.clone().add(new THREE.Vector3(0, 1, 0)).distanceTo(p); if (dm < R) { takeHit(Math.round(60 * (1 - dm / R)), false, 'rocket', myId); me.vel.y += 7 * (1 - dm / R); }
      }
    }
  }
}

// ================= damage / death / scoring =================
function takeHit(d, head, gun, from) {
  if (me.dead || mode !== 'play' || roundOver) return;
  me.hp -= d; me.lastHurt = performance.now(); if (from && from !== myId) showDamageDir(from);
  $('dmg').style.opacity = 1; setTimeout(() => $('dmg').style.opacity = 0, 250);
  beep(140, 0.12, 0.2, 'sawtooth');
  if (me.hp <= 0) {
    me.hp = 0; me.dead = true; me.streak = 0; me.rockets = 0; applyMyCamo(); setScope(false);
    big(from === myId ? '💥 Oops, your own rocket' : (head ? '💥 HEADSHOT by ' : '☠ Taken out by ') + (from === myId ? '' : nameOf(from)), 2500);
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
  scores = m.sc || scores;
  const kn = nameOf(m.k), vn = nameOf(m.v), wn = WEAPONS[m.g]?.name || '';
  feed(m.k === m.v ? `${vn} blew themselves up` : `${kn} [${wn}]${m.h ? ' 💥' : ''} ${vn}`);
  if (m.k === myId && m.v !== myId) { me.streak++; big(m.h ? '🎯 HEADSHOT!' : '☠ Took out ' + vn, 1100); beep(1200, 0.15, 0.15, 'triangle'); applyMyCamo(true); }
  updateHud();
}
function applyMyCamo(announce) {
  const lvl = camoLevel(me.streak);
  if (announce && CAMOS[lvl] && me.streak === CAMOS[lvl].at) {
    const el = $('camoToast'); el.textContent = `✦ ${CAMOS[lvl].at} KILL STREAK · ${CAMOS[lvl].name} CAMO ✦`; setTimeout(() => el.textContent = '', 2500);
    beep(660, 0.12, 0.15, 'triangle'); setTimeout(() => beep(990, 0.18, 0.15, 'triangle'), 120);
  }
  for (const k in vGunCache) setGunCamo(vGunCache[k], lvl);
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
  if (pendingClass) { myClass = pendingClass; pendingClass = null; }
  me.loadout = myClass.slice(); me.slot = 0; me.rockets = 0;
  let best = SPAWNS[0], bd = -1;
  for (const s of SPAWNS) {
    let dmin = 1e9; for (const pl of players.values()) if (isEnemy(pl)) dmin = Math.min(dmin, Math.hypot(s[0] - pl.p.root.position.x, s[1] - pl.p.root.position.y, s[2] - pl.p.root.position.z));
    const d = dmin + Math.random() * 6; if (d > bd) { bd = d; best = s; }
  }
  me.pos.set(best[0] + (Math.random() - 0.5), best[1] + 0.1, best[2] + (Math.random() - 0.5)); me.vel.set(0, 0, 0);
  me.yaw = Math.atan2(best[0], best[2]); me.pitch = 0;
  me.hp = 100; me.dead = false; me.ammo = [WEAPONS[me.loadout[0]].mag, WEAPONS[me.loadout[1]].mag]; me.reloading = 0; me.swapT = 0.3;
  showVGun(); updateHud();
}
let bigT = 0;
function big(text, ms) { $('big').textContent = text; clearTimeout(bigT); bigT = setTimeout(() => $('big').textContent = '', ms); }
function feed(text) { const d = document.createElement('div'); d.textContent = text; $('feed').prepend(d); while ($('feed').children.length > 5) $('feed').lastChild.remove(); setTimeout(() => d.remove(), 5000); }
function updateHud() {
  const tgt = settings.target;
  $('mode').textContent = (settings.teams ? 'Red vs Blue' : 'Free for all') + ' · first to ' + tgt;
  if (settings.teams) {
    const mine = teamOf(myIdx);
    $('score').innerHTML = `<div class="pill red"><small>RED${mine === 0 ? ' · YOU' : ''}</small>${teamScore(0)}</div><div class="pill tgt"><small>TO</small>${tgt}</div><div class="pill blue"><small>BLUE${mine === 1 ? ' · YOU' : ''}</small>${teamScore(1)}</div>`;
  } else {
    let lead = 0, leadId = null; for (const id in scores) if (scores[id] > lead && id !== myId) { lead = scores[id]; leadId = id; }
    $('score').innerHTML = `<div class="pill me"><small>YOU</small>${scores[myId] || 0}</div><div class="pill tgt"><small>TO</small>${tgt}</div><div class="pill"><small>${leadId ? escapeHtml(nameOf(leadId)).toUpperCase() : 'RIVALS'}</small>${lead}</div>`;
  }
  const rows = [[myId, myName, myIdx], ...[...players].map(([id, p]) => [id, p.name, p.idx])].sort((a, b) => (scores[b[0]] || 0) - (scores[a[0]] || 0));
  $('board').innerHTML = `<div style="opacity:.7"><span>${rows.length} PLAYER${rows.length > 1 ? 'S' : ''}</span><span>KILLS</span></div>` + rows.map(([id, n, i]) => `<div style="color:${teamOf(i) ? '#8ec0ff' : '#ff9a9a'};${id === myId ? 'font-weight:bold' : ''}"><span>${escapeHtml(n)}</span><span>${scores[id] || 0}</span></div>`).join('');
  const hp = Math.max(0, Math.round(me.hp));
  $('hp').style.width = hp + '%'; $('hpNum').textContent = hp;
  $('hp').style.background = hp > 50 ? '#7dff8a' : hp > 25 ? '#ffd23f' : '#ff4d4d';
  const w = curW(), lvl = camoLevel(me.streak);
  const count = w.rocket ? `${me.rockets}<small> RKT</small>` : me.reloading > 0 ? '<small>RELOADING</small>' : `${me.ammo[me.slot]}<small> / ${w.mag}</small>`;
  const slots = [0, 1, ...(me.rockets > 0 ? [2] : [])].map(i => `<div class="${i === me.slot ? 'on' : ''}">${i === 2 ? 'SKYBREAKER' : WEAPONS[me.loadout[i]].name}</div>`).join('');
  $('ammo').innerHTML = `<div class="n">${count}</div><div class="w">${w.name}</div><div id="wslots">${slots}</div>`;
  const next = CAMOS.slice(1).find(c => c.at > me.streak);
  $('streak').innerHTML = me.streak || next ? `STREAK ${me.streak}${lvl ? ' · <span style="color:#9ff3ff">' + CAMOS[lvl].name + '</span>' : ''}${next ? ` <span style="opacity:.6">· ${next.at - me.streak} TO ${next.name}</span>` : ''}` : '';
}
// dynamic crosshair: opens up with movement, airtime and hip-fire spread; tightens when aiming
let crossGap = 8;
function updateCross(dt, w, speed) {
  const ready = me.scoped && me.scopeT >= w.readyT;
  const spread = ready ? w.ads : w.hip * (me.onGround ? 1 : 1.5) * (sprinting ? 1.5 : 1);
  const target = 4 + spread * 320 + Math.min(speed, 8) * 1.2 + (me.firedT > 0 ? 6 : 0);
  crossGap += (target - crossGap) * Math.min(1, dt * 14);
  const g = crossGap;
  $('cxT').style.top = (-g - 9) + 'px'; $('cxB').style.top = g + 'px'; $('cxL').style.left = (-g - 9) + 'px'; $('cxR').style.left = g + 'px';
}
// minimap: static top-down render of the arena, rotated with the player; enemies appear when they fire
const mmBase = document.createElement('canvas'); mmBase.width = mmBase.height = 512;
{
  const x = mmBase.getContext('2d'), k = 512 / 58, o = 29;
  x.fillStyle = '#2a2238'; x.fillRect(0, 0, 512, 512);
  const sorted = solids.slice(1).sort((a, b) => a.max.y - b.max.y);
  for (const s of sorted) {
    const top = s.max.y, h = s.max.y - s.min.y;
    x.fillStyle = top > 11 ? '#c9b8ff' : top > F3 - 0.5 && h < 1 ? '#7a6aa8' : top > F2 - 0.5 && h < 1 ? '#584a80' : h > 2.5 ? '#9a8cc4' : '#6d5f94';
    if (top > F3 + 0.6 && top < 11) x.fillStyle = '#b4a6dc';
    x.fillRect((s.min.x + o) * k, (s.min.z + o) * k, (s.max.x - s.min.x) * k, (s.max.z - s.min.z) * k);
  }
}
const mmCtx = $('minimap').getContext('2d');
const lastShot = new Map();
function drawMinimap() {
  const c = mmCtx, W = 256, k = 512 / 58, zoom = 0.62;
  c.clearRect(0, 0, W, W); c.save();
  c.translate(W / 2, W / 2); c.rotate(me.yaw); c.scale(zoom, zoom);
  c.translate(-(me.pos.x + 29) * k, -(me.pos.z + 29) * k);
  c.globalAlpha = 0.9; c.drawImage(mmBase, 0, 0); c.globalAlpha = 1;
  const now = performance.now();
  for (const [id, pl] of players) {
    if (pl.dead) continue;
    const friend = !isEnemy(pl), shot = now - (lastShot.get(id) || -1e9) < 2500;
    if (!friend && !shot && !pl.bot) continue;
    c.fillStyle = friend ? '#4d9dff' : '#ff3b3b';
    c.beginPath(); c.arc((pl.p.root.position.x + 29) * k, (pl.p.root.position.z + 29) * k, 9, 0, 7); c.fill();
  }
  c.restore();
  c.fillStyle = '#ffc531'; c.beginPath(); c.moveTo(W / 2, W / 2 - 14); c.lineTo(W / 2 + 10, W / 2 + 10); c.lineTo(W / 2, W / 2 + 4); c.lineTo(W / 2 - 10, W / 2 + 10); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 2; c.beginPath(); c.moveTo(W / 2, W / 2); c.lineTo(W / 2 - 90, W / 2 - 160); c.moveTo(W / 2, W / 2); c.lineTo(W / 2 + 90, W / 2 - 160); c.stroke();
}
function showDamageDir(from) {
  const pl = players.get(from); if (!pl) return;
  const dx = pl.p.root.position.x - me.pos.x, dz = pl.p.root.position.z - me.pos.z;
  const ang = Math.atan2(dx, -dz) + me.yaw; // 0 = in front
  const el = $('dmgDir'); el.style.transform = `rotate(${ang}rad)`; el.style.transition = 'none'; el.style.opacity = 1;
  requestAnimationFrame(() => { el.style.transition = 'opacity .9s'; el.style.opacity = 0; });
}
const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ================= other players =================
function addPlayer(id, idx, name, bot = false) {
  let pl = players.get(id);
  if (pl && pl.idx === idx && pl.name === name) return pl;
  if (pl) scene.remove(pl.p.root);
  const p = makePuppet(idx, name); scene.add(p.root); p.root.position.set(0, -50, 0); p.setGun('kestrel');
  pl = { id, idx, name, p, target: new THREE.Vector3(0, -50, 0), yaw: 0, pitch: 0, dead: false, speed: 0, bot, hp: 100, seen: performance.now(), fired: false, reload: false, jet: 0 };
  players.set(id, pl); updateHud(); return pl;
}
function removePlayer(id) { const pl = players.get(id); if (pl) { scene.remove(pl.p.root); players.delete(id); updateHud(); } }
const prevV = new THREE.Vector3();
function updatePlayers(dt, t) {
  const now = performance.now();
  for (const pl of players.values()) {
    if (!pl.bot && !solo && now - pl.seen > 9000) { feed(pl.name + ' lost connection'); removePlayer(pl.id); if (isHost) broadcast({ t: 'leave', id: pl.id }); continue; }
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
    pl.p.setJet(jetT > 0, !!pl.jet, t);
    pl.p.animate(dt, pl.speed, t, { fwd, side, air: Math.abs(pl.vy) > 1.5 ? pl.vy : 0, dead: pl.dead, deadT: pl.deadT, fired: pl.fired, reload: pl.reload });
    pl.fired = false;
  }
}
// practice bots
function damageBot(id, d, head, gun) {
  const b = players.get(id); if (b.dead) return;
  b.hp -= d;
  if (b.hp <= 0) {
    b.dead = true; hostDeath(id, myId, head, gun);
    setTimeout(() => { b.hp = 100; b.dead = false; const s = SPAWNS[(Math.random() * SPAWNS.length) | 0]; b.target.set(s[0], s[1], s[2]); b.p.root.position.copy(b.target); }, 2200);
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

// ================= items: hidden rocket launcher + jetpack event =================
const rocketPickup = new THREE.Group();
{ const g = makeGun('rocket'); g.scale.setScalar(1.3); rocketPickup.add(g); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.04, 8, 32), MAT.neonCyan); ring.rotation.x = Math.PI / 2; ring.position.y = -0.6; rocketPickup.add(ring); const L = new THREE.PointLight(0x4fe9ff, 5, 6); rocketPickup.add(L); }
rocketPickup.position.copy(ROCKET_SPOT).add(new THREE.Vector3(0, 1.0, 0)); scene.add(rocketPickup);
let pickWait = 0;
function checkPickup(dt) {
  rocketPickup.visible = rocketAvail; rocketPickup.rotation.y += dt * 1.5; rocketPickup.position.y = ROCKET_SPOT.y + 1.0 + Math.sin(performance.now() / 400) * 0.1;
  pickWait -= dt;
  if (!rocketAvail || me.dead || pickWait > 0) return;
  if (me.pos.distanceTo(ROCKET_SPOT) < 1.6) { pickWait = 1.5; if (isHost) hostPick(myId); else net({ t: 'pick' }); }
}
function hostPick(id) {
  if (!rocketAvail) return;
  rocketAvail = false; broadcast({ t: 'items', rl: 0, by: id }); onItems({ rl: 0, by: id });
  if (id === myId) grantRocket(); else sendU(id, { t: 'grant', item: 'rl' });
  setTimeout(() => { rocketAvail = true; broadcast({ t: 'items', rl: 1 }); onItems({ rl: 1 }); }, 60000);
}
function grantRocket() { me.rockets = 4; me.prevSlot = me.slot === 2 ? 0 : me.slot; setSlotForce(2); big('🚀 SKYBREAKER RL — 4 rockets!', 2200); beep(880, 0.2, 0.15, 'triangle'); }
function onItems(m) { rocketAvail = !!m.rl; if (!m.rl && m.by && m.by !== myId) feed(`${nameOf(m.by)} found the secret rocket launcher!`); if (m.rl) feed('🚀 The secret rocket launcher is back…'); }
let jetRollT = 20;
function hostJetRoll(dt) {
  if (!isHost || jetT > 0) return;
  jetRollT -= dt;
  if (jetRollT <= 0) { jetRollT = 20; if (Math.random() < (Q.get('jet') ? 1 : 0.05)) { const m = { t: 'jet', s: 30 }; broadcast(m); startJet(m); } }
}
function startJet(m) { jetT = m.s; big('🚀 JETPACKS FOR EVERYONE! Hold JUMP to fly', 3000); beep(520, 0.15, 0.15, 'triangle'); setTimeout(() => beep(780, 0.25, 0.15, 'triangle'), 150); }

// ================= networking: MQTT relay (works through any network, no sign-in) =================
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081'];
let mq = null, brokerIdx = 0, base = '';
function brokerUrl(i) { return Q.get('mb') || BROKERS[i]; }
function connectBroker(i, willMsg) {
  return new Promise((resolve, reject) => {
    const c = mqtt.connect(brokerUrl(i), { clientId: 'pb_' + myId + '_' + rid().slice(0, 4), clean: true, keepalive: 20, connectTimeout: 7000, reconnectPeriod: 2000, will: { topic: base + 'r', payload: JSON.stringify(willMsg), qos: 0, retain: false } });
    let done = false;
    const to = setTimeout(() => { if (!done) { done = true; try { c.end(true); } catch (e) { } reject(new Error('timeout')); } }, 8000);
    c.on('connect', () => { if (done) return; done = true; clearTimeout(to); resolve(c); });
    c.on('error', () => { if (!done) { done = true; clearTimeout(to); try { c.end(true); } catch (e) { } reject(new Error('error')); } });
  });
}
function pub(sub, m) { if (mq) try { mq.publish(base + sub, JSON.stringify(m), { qos: 0 }); } catch (e) { } }
function broadcast(m) { if (solo) return; m.f = myId; pub('r', m); }
function sendU(id, m) { if (solo) return; m.f = myId; pub('u/' + id, m); }
function net(m) {
  if (solo || !mq) return;
  m.f = myId;
  if (m.t === 'hit') pub('u/' + m.to, m);
  else if (m.t === 'died' || m.t === 'hello' || m.t === 'pick') { if (isHost) hostData(m); else pub('h', m); }
  else pub('r', m);
}
function onMsg(topic, payload) {
  let m; try { m = JSON.parse(payload.toString()); } catch (e) { return; }
  if (!m || !m.t || m.f === myId) return;
  if (topic === base + 'h') { if (isHost) hostData(m); return; }
  onData(m);
}
function status(t) { $('status').textContent = t; }
function genCode() { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 6; i++) s += a[(Math.random() * a.length) | 0]; return s; }
function joinUrl() { return location.origin + location.pathname + '?join=' + myCode + '&b=' + brokerIdx + (Q.get('mb') ? '&mb=' + encodeURIComponent(Q.get('mb')) : ''); }
async function invite() {
  const url = joinUrl();
  const text = `🔫 ${myName} challenged you to Puppet Brawl (${settings.teams ? 'Red vs Blue' : 'free for all'}, first to ${settings.target}). Tap to join:`;
  if (navigator.share) { try { await navigator.share({ title: 'Puppet Brawl', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  if (IS_TOUCH) { location.href = 'sms:?&body=' + encodeURIComponent(text + ' ' + url); return; }
  try { await navigator.clipboard.writeText(url); status('Link copied! Paste it into a text.'); feed('Invite link copied'); } catch (e) { status('Text this link: ' + url); }
}
function readName() { myName = ($('name').value.trim() || 'Soldier' + ((Math.random() * 90 + 10) | 0)).slice(0, 12); try { localStorage.setItem('pb_name', myName); } catch (e) { } }
let nextIdx = 1;
async function host() {
  audio(); readName(); isHost = true; myIdx = 0; hostId = myId;
  for (const id of ['bHost', 'bSolo', 'modeRows', 'name', 'bClass']) $(id).style.display = 'none';
  status('Setting up your match…');
  myCode = genCode(); base = `pbrawl/v4/${myCode}/`;
  for (let i = 0; i < BROKERS.length; i++) {
    try { mq = await connectBroker(i, { t: 'hostleft', f: myId }); brokerIdx = i; break; } catch (e) { status('Trying another server…'); }
  }
  if (!mq) { status('Could not reach the game servers. Check your internet and try again.'); $('bHost').style.display = ''; return; }
  mq.on('message', onMsg);
  mq.subscribe([base + 'r', base + 'h', base + 'u/' + myId], { qos: 0 }, () => {
    $('sub').textContent = `Match ready (${settings.teams ? 'Red vs Blue' : 'Free for all'}, first to ${settings.target}). Text the same invite to everyone, up to 8 players.`;
    $('bInvite').style.display = '';
    $('bSolo').style.display = ''; $('bSolo').textContent = 'Enter arena';
    $('bSolo').onclick = () => { startGame(); big('Friends drop in as they join. Tap 📱 Invite to text more!', 3000); };
    status('Waiting for friends…');
  });
}
function hostData(m) {
  const id = m.f;
  switch (m.t) {
    case 'hello': {
      let pl = players.get(id);
      if (!pl) {
        if (players.size >= 7) { sendU(id, { t: 'full' }); return; }
        const used = new Set([0, ...[...players.values()].map(p => p.idx)]);
        let idx = nextIdx; while (used.has(idx)) idx++; nextIdx = idx + 1;
        pl = addPlayer(id, idx, String(m.n || 'Soldier').slice(0, 12));
        broadcast({ t: 'join', id, idx: pl.idx, n: pl.name });
        feed(pl.name + ' joined!'); beep(660, 0.2, 0.15, 'triangle');
      }
      pl.seen = performance.now();
      const roster = [{ id: myId, idx: myIdx, n: myName }, ...[...players.values()].filter(p => !p.bot).map(p => ({ id: p.id, idx: p.idx, n: p.name }))];
      sendU(id, { t: 'welcome', you: pl.idx, roster, settings, sc: scores, rl: rocketAvail ? 1 : 0, jet: jetT });
      if (mode !== 'play') startGame();
      break;
    }
    case 'died': hostDeath(id, m.by, m.h, m.g); break;
    case 'pick': hostPick(id); break;
  }
}
async function join(code, b) {
  audio(); readName();
  for (const id of ['bJoin', 'name', 'bClass']) $(id).style.display = 'none';
  status('Connecting…');
  base = `pbrawl/v4/${code}/`; myCode = code; brokerIdx = b;
  try { mq = await connectBroker(b, { t: 'leave', id: myId, f: myId }); }
  catch (e) { status('Could not reach the game server. Check your internet and tap Join again.'); $('bJoin').style.display = ''; return; }
  mq.on('message', onMsg);
  let welcomed = false, tries = 0;
  mq.subscribe([base + 'r', base + 'u/' + myId], { qos: 0 }, () => {
    const hello = () => { if (welcomed || mode === 'play') return; if (++tries > 8) { status("Couldn't find that match. Ask your friend to open the game and send a new invite."); $('bJoin').style.display = ''; return; } net({ t: 'hello', n: myName }); setTimeout(hello, 2000); };
    hello();
  });
  onWelcome = () => { welcomed = true; };
}
let onWelcome = () => { };
function onData(m) {
  switch (m.t) {
    case 'full': status('That match is full (8 players).'); break;
    case 'welcome':
      if (mode === 'play') return;
      onWelcome(); hostId = m.f; myIdx = m.you; settings = m.settings; scores = m.sc || {}; rocketAvail = !!m.rl; if (m.jet > 0) jetT = m.jet;
      for (const r of m.roster) if (r.id !== myId) addPlayer(r.id, r.idx, r.n);
      startGame(); big(`⚔️ ${settings.teams ? (teamOf(myIdx) ? 'You are BLUE' : 'You are RED') : 'FREE FOR ALL'} · first to ${settings.target}`, 2600);
      break;
    case 'join': if (m.id !== myId) { addPlayer(m.id, m.idx, m.n); feed(m.n + ' joined!'); } break;
    case 'leave': if (players.has(m.id)) { feed(nameOf(m.id) + ' left'); removePlayer(m.id); delete scores[m.id]; updateHud(); } break;
    case 'hostleft': if (!isHost) { big('The host ended the match', 5000); setTimeout(() => location.href = location.pathname, 5000); } break;
    case 's': {
      let pl = players.get(m.f);
      if (!pl) { if (mode !== 'play' || m.i === undefined) return; pl = addPlayer(m.f, m.i, m.n || 'Soldier'); }
      pl.seen = performance.now();
      pl.target.set(m.p[0], m.p[1], m.p[2]); pl.yaw = m.y; pl.pitch = m.x; pl.dead = !!m.d; pl.reload = !!m.r; pl.jet = m.j || 0;
      pl.p.setGun(m.g); pl.p.setCamo(camoLevel(m.k || 0));
      break;
    }
    case 'fx': {
      const a = new THREE.Vector3(...m.a), b = new THREE.Vector3(...m.b);
      tracer(a, b, 0xff9ee6); boom(WEAPONS[m.g]?.snd || 0, Math.max(0.15, 1 - a.distanceTo(me.pos) / 70));
      const pl = players.get(m.f); if (pl) pl.fired = true; lastShot.set(m.f, performance.now());
      break;
    }
    case 'rk': spawnRocket(new THREE.Vector3(...m.a), new THREE.Vector3(...m.v), false); break;
    case 'hit': takeHit(m.d, !!m.h, m.g, m.f); break;
    case 'kill': applyKill(m); break;
    case 'win': onWin(m); break;
    case 'reset': onReset(); break;
    case 'items': onItems(m); break;
    case 'grant': grantRocket(); break;
    case 'jet': startJet(m); break;
  }
}

// ================= create-a-class =================
let classOpen = false, classAfter = null, classDraft = null;
function renderClass() {
  const cats = ['SNIPER', 'AR', 'SMG', 'PISTOL'];
  const col = (slot) => `<div class="ccol"><h3>${slot ? 'SECONDARY' : 'PRIMARY'}</h3>` + cats.map(c => `<div class="ccat">${c === 'AR' ? 'ASSAULT RIFLES' : c === 'SMG' ? 'SMGs' : c + 'S'}</div>` + CLASS_IDS.filter(id => WEAPONS[id].cat === c).map(id => `<button class="cw ${classDraft[slot] === id ? 'on' : ''}" data-slot="${slot}" data-id="${id}"><b>${WEAPONS[id].name}</b><span>${WEAPONS[id].desc}</span></button>`).join('')).join('') + '</div>';
  $('classCols').innerHTML = col(0) + col(1);
  for (const b of document.querySelectorAll('.cw')) b.onclick = () => { classDraft[+b.dataset.slot] = b.dataset.id; renderClass(); };
}
function openClass(inGame, after) {
  classOpen = true; classAfter = after || null; classDraft = (pendingClass || myClass).slice();
  if (document.pointerLockElement) document.exitPointerLock();
  $('classScr').style.display = 'flex'; $('classNote').textContent = inGame ? 'Changes apply when you respawn.' : 'Pick any two weapons. Snipers are tuned for quick-scoping.';
  renderClass();
}
$('classGo').onclick = () => {
  $('classScr').style.display = 'none'; classOpen = false;
  try { localStorage.setItem('pb_class', JSON.stringify(classDraft)); } catch (e) { }
  if (mode === 'play') { pendingClass = classDraft.slice(); feed('New class ready for your next life'); }
  else myClass = classDraft.slice();
  updateClassLabel();
  if (classAfter) { const f = classAfter; classAfter = null; f(); }
};
function updateClassLabel() { const c = pendingClass || myClass; $('classLabel').textContent = `${WEAPONS[c[0]].name}  +  ${WEAPONS[c[1]].name}`; }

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
  $('menu').style.display = 'none'; $('hud').style.display = 'block'; $('topbtns').style.display = 'flex';
  if (IS_TOUCH) { $('touch').style.display = 'block'; try { document.documentElement.requestFullscreen?.().catch(() => { }); } catch (e) { } }
  else $('help').style.display = 'block';
  $('bInvite2').style.display = isHost && !solo ? '' : 'none';
  vSleeve.material = M(TEAMCOL[teamOf(myIdx)][1], 0.7, 0.05);
  respawn(); updateHud();
}
$('bHost').onclick = () => openClass(false, host);
$('bInvite').onclick = invite; $('bInvite2').onclick = invite;
$('bClass').onclick = () => openClass(false); $('bClass2').onclick = () => openClass(true);
$('bBoard').onclick = () => { const b = $('board'); b.style.display = b.style.display === 'block' ? 'none' : 'block'; };
$('hud').addEventListener('click', () => { });
$('bSolo').onclick = () => openClass(false, () => {
  readName(); solo = true; isHost = true;
  addPlayer('bot1', 1, 'Bot Buttons', true).target.set(0, 0, -10);
  addPlayer('bot2', 3, 'Bot Felty', true).target.set(10, 0, 8);
  startGame(); big('Practice: take out the bots! Secret weapon is hidden up high…', 2600);
});
const joinCode = Q.get('join');
if (joinCode) {
  $('sub').textContent = "🔫 You've been challenged to Puppet Brawl! Type your name and join.";
  $('bJoin').style.display = ''; $('bJoin').classList.add('green');
  for (const id of ['bHost', 'bSolo', 'modeRows']) $(id).style.display = 'none';
  $('bJoin').onclick = () => openClass(false, () => join(joinCode, +(Q.get('b') || 0)));
}
updateClassLabel();
if (IS_TOUCH) setupTouch();
$('board').style.display = 'none';
showVGun();

// one-time reflection capture so floors and metal reflect the neon arena and sunset
{
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const cc = new THREE.CubeCamera(0.5, 500, rt); cc.position.set(0, 6, 0); scene.add(cc);
  view.visible = false; cc.update(renderer, scene); view.visible = true;
  scene.environment = pmrem.fromCubemap(rt.texture).texture; scene.remove(cc);
}

// ================= loop =================
let last = performance.now(), sendT = 0, elapsed = 0, boltT = 0, sprintK = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; elapsed += dt;
  boltT -= dt; if (boltT <= 0) { boltT = 0.09; drawBolts(); }
  voidTex.offset.x += dt * 0.03; voidTex.offset.y += dt * 0.012;
  CAMO_MATS[3].emissive.setHSL(0.75 + Math.sin(elapsed * 0.7) * 0.08, 0.5, 0.4);
  if (composer) composer.passes[composer.passes.length - 1].uniforms.time.value = elapsed % 10;
  if (mode === 'play') {
    const input = { x: stick.x, y: stick.y };
    if (keys.KeyW || keys.ArrowUp) input.y += 1; if (keys.KeyS || keys.ArrowDown) input.y -= 1;
    if (keys.KeyD || keys.ArrowRight) input.x += 1; if (keys.KeyA || keys.ArrowLeft) input.x -= 1;
    if (keys.Space && jetT <= 0) jump();
    if (jetT > 0) { jetT -= dt; $('jet').style.display = 'block'; $('jet').textContent = `🚀 JETPACK ${Math.ceil(jetT)}s · hold JUMP to fly`; if (jetT <= 0) { $('jet').style.display = 'none'; feed('Jetpacks ran out of fuel'); } }
    if (!me.dead && !classOpen) physics(dt, input); else if (!me.dead) physics(dt, { x: 0, y: 0 });
    me.cooldown = Math.max(0, me.cooldown - dt); me.swapT = Math.max(0, me.swapT - dt); me.firedT = Math.max(0, me.firedT - dt); me.landT = Math.max(0, me.landT - dt * 0.8);
    if (me.reloading > 0) { me.reloading -= dt; if (me.reloading <= 0) { me.reloading = 0; me.ammo[me.slot] = curW().mag; updateHud(); } }
    if (firing) tryFire(false);
    if (me.scoped) me.scopeT += dt;
    if (!me.dead && me.hp < 100 && now - me.lastHurt > 4000) { me.hp = Math.min(100, me.hp + dt * 20); updateHud(); }
    const w = curW();
    const targetFov = me.scoped ? w.zoom : sprinting ? BASE_FOV + 6 : BASE_FOV;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 26); camera.updateProjectionMatrix();
    const speed = Math.hypot(me.vel.x, me.vel.z), moving = speed > 1 && me.onGround;
    const headBob = moving ? Math.abs(Math.sin(elapsed * (sprinting ? 13 : 10))) * (sprinting ? 0.06 : 0.035) : 0;
    camera.position.set(me.pos.x, me.pos.y + (me.dead ? 0.3 : EYE) - headBob - me.landT * 0.6, me.pos.z);
    camera.rotation.set(me.pitch, me.yaw, me.dead ? 0.6 : (moving ? Math.sin(elapsed * 5) * 0.004 : 0));
    const sniperScope = me.scoped && w.scope && camera.fov < 45;
    $('scope').style.display = sniperScope ? 'block' : 'none';
    $('cross').style.display = sniperScope ? 'none' : 'block';
    view.visible = !sniperScope && !me.dead;
    me.recoil = Math.max(0, me.recoil - dt * 6);
    // viewmodel animation: sway, bob, sprint tilt, reload dip, weapon-swap raise, recoil kick
    const bobX = moving ? Math.cos(elapsed * (sprinting ? 6.5 : 5)) * 0.008 : Math.sin(elapsed * 1.2) * 0.002;
    const bobY = moving ? -Math.abs(Math.sin(elapsed * (sprinting ? 6.5 : 5))) * (sprinting ? 0.03 : 0.014) : Math.sin(elapsed * 1.5) * 0.003;
    const relK = me.reloading > 0 ? Math.sin(Math.min(1, 1 - me.reloading / w.reload) * Math.PI) : 0;
    const swapK = me.swapT / 0.3;
    sprintK += ((sprinting ? 1 : 0) - sprintK) * Math.min(1, dt * 8);
    vMount.position.set(me.scoped ? -0.19 : bobX * (1 - sprintK * 0.5), bobY + (me.scoped ? 0.07 : 0) - relK * 0.12 - swapK * 0.25 - me.landT * 0.3 - sprintK * 0.015, me.recoil * 0.08 + sprintK * 0.02);
    vMount.rotation.set(me.recoil * 0.25 - relK * 0.5 + swapK * 0.6 - sprintK * 0.14 + (moving ? Math.sin(elapsed * (sprinting ? 13 : 10)) * 0.015 * (1 + sprintK) : 0), sprintK * 0.05, relK * 0.6 + sprintK * 0.06);
    updateCross(dt, w, speed);
    drawMinimap(dt);
    if (solo) { updateBots(dt); }
    hostJetRoll(dt);
    checkPickup(dt);
    updateRockets(dt);
    updatePlayers(dt, elapsed);
    sendT -= dt;
    if (sendT <= 0 && !solo && mq) { sendT = 1 / 15; net({ t: 's', p: [+me.pos.x.toFixed(2), +me.pos.y.toFixed(2), +me.pos.z.toFixed(2)], y: +me.yaw.toFixed(3), x: +me.pitch.toFixed(3), g: curId(), d: me.dead ? 1 : 0, k: me.streak, i: myIdx, n: myName, r: me.reloading > 0 ? 1 : 0, j: jetThrust ? 1 : 0 }); }
  } else {
    view.visible = false; camera.position.set(Math.sin(elapsed * 0.12) * 34, 18, Math.cos(elapsed * 0.12) * 34); camera.lookAt(0, 4, 0);
    updatePlayers(dt, elapsed);
  }
  for (let i = fxList.length - 1; i >= 0; i--) {
    const f = fxList[i]; f.t -= dt; f.o.material.opacity = Math.max(0, f.t / f.max);
    if (f.grow) f.o.scale.multiplyScalar(1 + dt * 6 * (f.grow === true ? 1 : f.grow));
    if (f.rise) f.o.position.y += dt * 1.5;
    if (f.vel) { f.o.userData.v.y -= 9 * dt; f.o.position.addScaledVector(f.o.userData.v, dt); }
    if (f.t <= 0) { scene.remove(f.o); f.o.geometry.dispose(); f.o.material.dispose(); fxList.splice(i, 1); }
  }
  if (composer) composer.render(); else renderer.render(scene, camera);
}
requestAnimationFrame(loop);
window.__pb = { me, players, get scores() { return scores; }, get settings() { return settings; }, get myId() { return myId; }, get jetT() { return jetT; }, get rocketAvail() { return rocketAvail; }, tryFire, setSlot, setScope, camera, onData, takeHit, applyMyCamo, startJet, grantRocket, get mq() { return mq; }, get joinUrl() { return joinUrl(); }, forceJet() { const m = { t: 'jet', s: 30 }; broadcast(m); startJet(m); }, ROCKET_SPOT };
