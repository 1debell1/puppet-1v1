import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';
import { SSRPass } from 'three/addons/postprocessing/SSRPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const HIQ = !IS_TOUCH && !Q.get('lowq');
const TS = HIQ ? 1024 : 512; // texture resolution

// ================= renderer (adaptive resolution on phones) =================
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!Q.get('test') });
const DPR_MAX = Math.min(devicePixelRatio, IS_TOUCH ? 1.5 : 2);
let dpr = IS_TOUCH ? Math.min(DPR_MAX, 1.25) : DPR_MAX;
renderer.setPixelRatio(dpr);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = HIQ ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
if (!HIQ) renderer.shadowMap.autoUpdate = false;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.fog = new THREE.Fog(0xf0cfa8, 95, 380);
const BASE_FOV = 78;
const camera = new THREE.PerspectiveCamera(BASE_FOV, innerWidth / innerHeight, 0.1, 700);
camera.rotation.order = 'YXZ';
scene.add(camera);
let composer = null, basePass = null;
if (HIQ) {
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * dpr, innerHeight * dpr, { type: THREE.HalfFloatType, samples: 4 }));
  composer.setPixelRatio(dpr);
  basePass = new RenderPass(scene, camera); composer.addPass(basePass);
  if (!Q.get('noao')) { const ao = new GTAOPass(scene, camera, innerWidth, innerHeight); ao.blendIntensity = 0.85; ao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.5, thickness: 1.5, scale: 1.2, samples: 12 }); ao.updatePdMaterial({ radius: 6, rings: 2, samples: 12 }); composer.addPass(ao); }
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.3, 0.45, 0.92));
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv;
      float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.299,0.587,0.114));
        c.rgb = mix(c.rgb * vec3(0.94,0.98,1.05), c.rgb * vec3(1.06,1.0,0.92), smoothstep(0.2,0.8,l));
        c.rgb = mix(vec3(l), c.rgb, 1.16); c.rgb = (c.rgb - 0.5) * 1.05 + 0.5;
        float v = smoothstep(1.0, 0.4, length(vUv - 0.5)); c.rgb *= mix(0.8, 1.0, v);
        c.rgb += (rnd(vUv) - 0.5) * 0.018; gl_FragColor = c; }`
  }));
}
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); composer && composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

// late-afternoon tropical sun
scene.add(new THREE.HemisphereLight(0xcfe9ff, 0xd9b98a, 1.0));
const sun = new THREE.DirectionalLight(0xffe0b0, 3.0);
sun.position.set(-50, 55, 35); sun.castShadow = true;
sun.shadow.mapSize.set(HIQ ? 4096 : 1024, HIQ ? 4096 : 1024);
Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 32, bottom: -32, near: 1, far: 180 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
scene.add(sun);

if (HIQ) { // sun glare (lens flare) seen when you look toward the sun
  const fl = (sz, stops) => canvasTex(sz, sz, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (const [o, c] of stops) g.addColorStop(o, c); x.fillStyle = g; x.fillRect(0, 0, w, w); }, false);
  const t0 = fl(256, [[0, 'rgba(255,250,235,1)'], [0.2, 'rgba(255,220,170,.6)'], [1, 'rgba(255,200,140,0)']]), t1 = fl(128, [[0, 'rgba(255,255,255,0)'], [0.75, 'rgba(255,230,190,.25)'], [0.85, 'rgba(255,230,190,.08)'], [1, 'rgba(0,0,0,0)']]);
  const lf = new Lensflare(); lf.addElement(new LensflareElement(t0, 420, 0, new THREE.Color(0xffe6c0))); lf.addElement(new LensflareElement(t1, 90, 0.5)); lf.addElement(new LensflareElement(t1, 140, 0.75)); lf.addElement(new LensflareElement(t1, 60, 0.95));
  const holder = new THREE.Object3D(); holder.position.copy(sun.position).normalize().multiplyScalar(550); holder.add(lf); scene.add(holder);
}
// sky dome
{
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: sun.position.clone().normalize() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 sunDir;
      void main(){ float h = vP.y;
        vec3 top = vec3(0.16,0.42,0.85), mid = vec3(0.45,0.70,0.95), hor = vec3(1.0,0.82,0.62);
        vec3 c = mix(hor, mid, smoothstep(0.0,0.2,h)); c = mix(c, top, smoothstep(0.15,0.75,h));
        c = mix(c, vec3(0.2,0.55,0.65), smoothstep(0.0,-0.2,h));
        float s = max(dot(vP, normalize(sunDir)),0.);
        c += vec3(1.0,0.85,0.6)*pow(s,500.)*4. + vec3(1.0,0.7,0.45)*pow(s,10.)*0.3;
        // soft cloud bands
        float cl = smoothstep(0.55,0.8, sin(vP.x*9.+sin(vP.z*7.)*1.5)*0.5+0.5) * smoothstep(0.05,0.2,h) * (1.-smoothstep(0.3,0.5,h));
        c = mix(c, vec3(1.0,0.95,0.9), cl*0.45);
        gl_FragColor = vec4(c,1.); }`
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), m));
}

// ================= procedural textures (all original): color + baked normal maps =================
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = HIQ ? 8 : 4; return t;
}
function noise(x, w, h, a = 0.08) { const d = x.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * 255 * a; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); }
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
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = HIQ ? 8 : 4; return t;
}
function texPair(size, drawColor, drawHeight, strength) {
  const color = canvasTex(size, size, drawColor);
  const hc = document.createElement('canvas'); hc.width = hc.height = size; drawHeight(hc.getContext('2d', { willReadFrequently: true }), size, size);
  // roughness from height: grooves and pores are rougher than the faces
  const hd = hc.getContext('2d').getImageData(0, 0, size, size), rc = document.createElement('canvas'); rc.width = rc.height = size; const rx = rc.getContext('2d'), rd = rx.createImageData(size, size);
  for (let i = 0; i < hd.data.length; i += 4) { const v = 255 - hd.data[i] * 0.35; rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = v; rd.data[i + 3] = 255; }
  rx.putImageData(rd, 0, 0); const rough = new THREE.CanvasTexture(rc); rough.wrapS = rough.wrapT = THREE.RepeatWrapping; rough.colorSpace = THREE.NoColorSpace;
  return { map: color, normalMap: normalFromHeight(hc, strength), roughnessMap: rough };
}
const rnd = (a, b) => a + Math.random() * (b - a);
function blobs(x, w, h, n, col, rmin, rmax) { for (let i = 0; i < n; i++) { const cx = Math.random() * w, cy = Math.random() * h, r = rnd(rmin, rmax); const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); } }
function speckle(x, w, h, n, cols, s = 1.5) { for (let i = 0; i < n; i++) { x.fillStyle = cols[(Math.random() * cols.length) | 0]; x.fillRect(Math.random() * w, Math.random() * h, s * rnd(0.5, 1.5), s * rnd(0.5, 1.5)); } }
const T = TS;
// CC0 photo textures from ambientCG (see vendor/tex/CREDITS.txt); phones get the 512 px set
const TEXQ = HIQ ? 'hi' : 'lo';
const texLoader = new THREE.TextureLoader();
let texPending = 0; const texReady = [];
function photo(name, rep = 1) {
  const ld = (k, srgb) => { texPending++; const t = texLoader.load(`./vendor/tex/${TEXQ}/${name}_${k}.jpg`, () => { if (--texPending === 0) texReady.forEach(f => f()); }, undefined, () => { if (--texPending === 0) texReady.forEach(f => f()); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = HIQ ? 8 : 4; t.repeat.set(rep, rep); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: ld('c', true), normalMap: ld('n'), roughnessMap: ld('r') };
}
const TP = {
  sand: photo('sand'), asphalt: photo('road'), concrete: photo('concrete'), siding: photo('siding'), wood: photo('wood'), deck: photo('deck'), floor: photo('floor'),
  crate: photo('crate'), plaster: photo('plaster'), stone: photo('stonewall'), aggregate: photo('aggregate'), rock: photo('rock'), hedge: photo('hedge'),
  felt: photo('fuzz', 3), cloth: photo('cloth', 3), metal: photo('steel'), brushed: photo('brushed'), polymer: photo('polymer'), paint: photo('paint'), bark: photo('bark'),
  bamboo: texPair(T, (x, w, h) => { const n = 8, pw = w / n; for (let i = 0; i < n; i++) { const g = x.createLinearGradient(i * pw, 0, (i + 1) * pw, 0); g.addColorStop(0, '#8a7a3a'); g.addColorStop(0.35, '#d8c47a'); g.addColorStop(0.7, '#c0a85a'); g.addColorStop(1, '#6a5a28'); x.fillStyle = g; x.fillRect(i * pw, 0, pw, h); for (let k = 0; k < 3; k++) { const y = (k + ((i * 37) % 10) / 10) * h / 3; x.fillStyle = 'rgba(80,60,20,.7)'; x.fillRect(i * pw, y, pw, 3); } } },
    (x, w, h) => { const n = 8, pw = w / n; for (let i = 0; i < n; i++) { const g = x.createLinearGradient(i * pw, 0, (i + 1) * pw, 0); g.addColorStop(0, '#202020'); g.addColorStop(0.5, '#e0e0e0'); g.addColorStop(1, '#202020'); x.fillStyle = g; x.fillRect(i * pw, 0, pw, h); } }, 3),
};
const std = (tp, o = {}) => new THREE.MeshStandardMaterial({ map: tp.map, normalMap: tp.normalMap, roughnessMap: tp.roughnessMap, envMapIntensity: 0.7, ...o });
// world shader: breaks up tiling with world-space colour/roughness variation and adds grime where walls meet the ground
const GRIME0 = new Set();
function worldify(mat, grime = 1) {
  if (mat.userData.world || !mat.isMeshStandardMaterial) return; mat.userData.world = true;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uGrime = { value: grime };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform float uGrime;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float wn = vn(vWP.xz*0.13 + vWP.y*0.05)*0.6 + vn(vWP.xz*0.55 + vec2(vWP.y*0.7, -vWP.y*0.4))*0.4;
diffuseColor.rgb *= mix(0.84, 1.1, wn);
float gr = (1.0 - smoothstep(0.0, 0.85, vWP.y)) * uGrime;
diffuseColor.rgb *= 1.0 - gr * (0.22 + 0.15 * wn);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (wn - 0.5) * 0.18 + gr * 0.1, 0.04, 1.0);`);
  };
  mat.customProgramCacheKey = () => 'world' + grime;
}
const MAT = {
  sand: std(TP.sand, { roughness: 1, color: 0xffe2b0 }),
  asphalt: std(TP.asphalt, { roughness: 0.85 }),
  concrete: std(TP.concrete, { roughness: 1, color: 0xe8e2d8 }),
  floor: std(TP.floor, { roughness: 1 }),
  aggregate: std(TP.aggregate, { roughness: 1 }),
  rock: std(TP.rock, { roughness: 1 }),
  sidingA: std(TP.siding, { roughness: 1, color: 0x7fcab4 }),
  sidingB: std(TP.siding, { roughness: 1, color: 0xf09a80 }),
  sidingC: std(TP.siding, { roughness: 1, color: 0x86bce6 }),
  trim: std(TP.paint, { roughness: 1, color: 0xfaf6ee }),
  wood: std(TP.wood, { roughness: 1 }),
  deck: std(TP.deck, { roughness: 1, color: 0xd8cfc4 }),
  plaster: std(TP.plaster, { roughness: 1, color: 0xf3ebdd }),
  stone: std(TP.stone, { roughness: 1 }),
  bamboo: std(TP.bamboo, { roughness: 0.7 }),
  hedge: std(TP.hedge, { roughness: 1, color: 0xb8d8a0 }),
  roof: std(TP.concrete, { roughness: 1, color: 0xc9c0b2 }),
  crate: std(TP.crate, { roughness: 1 }),
  white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.6 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.9 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xdedede, roughness: 0.15, metalness: 1 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x1d2a33, roughness: 0.05, metalness: 0.6 }),
  thatch: new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 1 }),
  red: new THREE.MeshStandardMaterial({ color: 0xd83a3a, roughness: 0.6 }),
  neonCyan: new THREE.MeshStandardMaterial({ color: 0x4fe9ff, emissive: 0x4fe9ff, emissiveIntensity: 2 }),
  water: null,
};
Object.assign(MAT, {
  wallIn: std(TP.plaster, { roughness: 1, color: 0xf4e9d8, normalScale: new THREE.Vector2(0.35, 0.35) }), wallIn2: std(TP.plaster, { roughness: 1, color: 0xcfdcc6, normalScale: new THREE.Vector2(0.35, 0.35) }), ceil: std(TP.plaster, { roughness: 1, color: 0xfffaf2 }),
  cabinet: std(TP.paint, { roughness: 0.6, color: 0xe9e3d3 }), cabinet2: std(TP.paint, { roughness: 0.55, color: 0x3f6f74 }), darkwood: std(TP.wood, { roughness: 0.7, color: 0xc89a72 }),
  counter: std(TP.aggregate, { roughness: 0.35, color: 0xe6e2da }), steel: std(TP.brushed, { roughness: 0.3, metalness: 0.85, color: 0xd0d2d4 }),
  fabricR: std(TP.cloth, { roughness: 1, color: 0xb8483a }), fabricY: std(TP.felt, { roughness: 1, color: 0xe0a83a }), mattress: std(TP.cloth, { roughness: 1, color: 0xf3efe6 }), blanket: std(TP.cloth, { roughness: 1, color: 0x3c6fa8 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.06, metalness: 0.3, emissive: 0x0e1a26, emissiveIntensity: 0.5 }),
  glow: new THREE.MeshStandardMaterial({ color: 0xfff3da, emissive: 0xffe2b0, emissiveIntensity: 1.6, roughness: 0.6 }),
  shade: new THREE.MeshStandardMaterial({ color: 0xf3e6c8, emissive: 0xffcf8a, emissiveIntensity: 0.7, roughness: 0.9, side: THREE.DoubleSide }),
  rug: new THREE.MeshStandardMaterial({ roughness: 1, map: canvasTex(256, 256, (x, w) => { x.fillStyle = '#b7553d'; x.fillRect(0, 0, w, w); x.strokeStyle = '#f0dcb4'; x.lineWidth = 10; x.strokeRect(14, 14, w - 28, w - 28); x.lineWidth = 4; x.strokeRect(34, 34, w - 68, w - 68); x.fillStyle = '#2f5b6e'; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { x.save(); x.translate(58 + i * 35, 58 + j * 35); x.rotate(Math.PI / 4); x.fillRect(-8, -8, 16, 16); x.restore(); } for (let k = 0; k < 3000; k++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; x.fillRect(Math.random() * w, Math.random() * w, 2, 2); } }, false) }),
});
Object.assign(MAT, {
  tile: std(TP.stone, { roughness: 0.25, color: 0xf2f0ea }), pot: new THREE.MeshStandardMaterial({ color: 0xc8643c, roughness: 0.8, map: TP.concrete.map }), soil: new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 }),
  leafy: new THREE.MeshStandardMaterial({ color: 0x3f8f3a, roughness: 0.7, map: TP.hedge.map }), curtain: std(TP.cloth, { roughness: 1, color: 0xf1e2c4 }), fruit: new THREE.MeshStandardMaterial({ color: 0xff8c1a, roughness: 0.5 }),
  accent: std(TP.plaster, { roughness: 0.9, color: 0x2f5d62, normalScale: new THREE.Vector2(0.3, 0.3) }),
  porcelain: new THREE.MeshPhysicalMaterial({ color: 0xfbfbf8, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }), water2: new THREE.MeshStandardMaterial({ color: 0x9fd8e8, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.55 }),
  books: [0x8a2f2f, 0x2f4f8a, 0xd8b04a, 0x3f7a4a].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, map: TP.cloth.map })),
});
const FANS = [];
// original wall paintings (procedural abstracts: sunsets, waves, palms)
MAT.art = [0, 1, 2, 3].map(k => new THREE.MeshStandardMaterial({ roughness: 0.7, map: canvasTex(128, 96, (x, w, h) => {
  const pal = [['#ff9f68', '#ffd27a', '#2a6f97'], ['#1d3557', '#457b9d', '#f1faee'], ['#e76f51', '#f4a261', '#264653'], ['#7fcab4', '#f6e7c1', '#e07a5f']][k];
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = pal[2]; if (k === 0) { x.beginPath(); x.arc(w / 2, h * 0.62, 22, 0, 7); x.fillStyle = '#fff3c4'; x.fill(); x.fillStyle = pal[2]; x.fillRect(0, h * 0.66, w, h); }
  else if (k === 1) { for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(0, h * (0.4 + i * 0.15)); for (let u = 0; u <= w; u += 8) x.lineTo(u, h * (0.4 + i * 0.15) + Math.sin(u * 0.08 + i) * 6); x.lineTo(w, h); x.lineTo(0, h); x.globalAlpha = 0.5; x.fill(); } x.globalAlpha = 1; }
  else if (k === 2) { for (let i = 0; i < 6; i++) { x.fillStyle = pal[i % 3]; x.fillRect(10 + i * 18, h * 0.2 + (i % 2) * 14, 14, h * 0.6); } }
  else { x.fillStyle = '#3d5a40'; x.fillRect(w * 0.48, h * 0.35, 4, h); for (let i = 0; i < 6; i++) { x.save(); x.translate(w * 0.5, h * 0.35); x.rotate(i * 1.05); x.beginPath(); x.ellipse(18, 0, 18, 4, 0, 0, 7); x.fill(); x.restore(); } }
  x.strokeStyle = '#2a2018'; x.lineWidth = 6; x.strokeRect(0, 0, w, h);
}, false) }));
const TILE = { sand: 3.5, asphalt: 5, concrete: 2.5, floor: 2.2, aggregate: 1.6, rock: 2, trim: 1.5, sidingA: 2.2, sidingB: 2.2, sidingC: 2.2, wood: 1.6, deck: 2.4, plaster: 2, stone: 2.8, bamboo: 2, hedge: 1.5, roof: 3, crate: 1.2, wallIn: 1.1, wallIn2: 1.1, ceil: 1.5, tile: 0.6, accent: 1.1, cabinet: 1.2, cabinet2: 1.2, darkwood: 1.4, counter: 1.4, steel: 1.5, fabricR: 1, fabricY: 1, mattress: 1, blanket: 1 };
function carPaint(c) { return HIQ ? new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.35, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.08 }) : new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.55 }); }

// ================= world building: everything static gets merged per material (few draw calls) =================
const solids = [];
const STATIC_MESH = new Map();
const statics = new Map(); // material -> geometries
function addStatic(geo, mat, matrix) { geo = geo.index ? geo.toNonIndexed() : geo; if (matrix) geo.applyMatrix4(matrix); for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k); if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)); if (!statics.has(mat)) statics.set(mat, []); statics.get(mat).push(geo); }
function addMeshStatic(mesh) { mesh.updateMatrixWorld(true); mesh.traverse(o => { if (o.isMesh) addStatic(o.geometry.clone(), o.material, o.matrixWorld); }); }
function scaleUV(geo, w, h, d, tile) {
  const uv = geo.attributes.uv; const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  uv.needsUpdate = true;
}
const _m4 = new THREE.Matrix4();
let BEVEL = 0; // >0: build rounded-edge boxes (furniture, props) with world-projected UVs
function planarUV(geo, tile, ox, oy, oz) {
  const pa = geo.attributes.position, na = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < pa.count; i++) { const nx = Math.abs(na.getX(i)), ny = Math.abs(na.getY(i)), nz = Math.abs(na.getZ(i)), X = pa.getX(i) + ox, Y = pa.getY(i) + oy, Z = pa.getZ(i) + oz;
    if (ny >= nx && ny >= nz) uv.setXY(i, X / tile, Z / tile); else if (nx >= nz) uv.setXY(i, Z / tile, Y / tile); else uv.setXY(i, X / tile, Y / tile); }
  uv.needsUpdate = true;
}
function box(x, y, z, w, h, d, mat = 'concrete', solid = true) {
  const tl = typeof mat === 'string' ? TILE[mat] : mat.userData.tile;
  const bev = Math.min(BEVEL, Math.min(w, h, d) * 0.45);
  let geo;
  if (bev > 0.004) { geo = new RoundedBoxGeometry(w, h, d, 2, bev); planarUV(geo, tl || 1, x, y + h / 2, z); }
  else { geo = new THREE.BoxGeometry(w, h, d); if (tl) scaleUV(geo, w, h, d, tl); }
  addStatic(geo, typeof mat === 'string' ? MAT[mat] : mat, _m4.makeTranslation(x, y + h / 2, z));
  if (solid) solids.push({ min: new THREE.Vector3(x - w / 2, y, z - d / 2), max: new THREE.Vector3(x + w / 2, y + h, z + d / 2) });
}
const solidBox = (x0, y0, z0, x1, y1, z1) => solids.push({ min: new THREE.Vector3(Math.min(x0, x1), y0, Math.min(z0, z1)), max: new THREE.Vector3(Math.max(x0, x1), y1, Math.max(z0, z1)) });
function finalizeStatics() {
  for (const [mat, list] of statics) {
    if (mat !== MAT.glass && mat !== MAT.chrome && mat !== MAT.neonCyan && mat !== leafMat) worldify(mat, mat === MAT.sand ? 0 : mat === MAT.road ? 0.25 : 1);
    const g = mergeGeometries(list, false); if (!g) continue;
    const m = new THREE.Mesh(g, mat); m.castShadow = mat !== MAT.sand && mat !== MAT.asphalt; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); STATIC_MESH.set(mat, m);
  }
  statics.clear();
}
// walls with door and window openings: openings [center, width, bottom, top] (bottom 0 = door)
function wallRun(axis, a0, a1, fixed, y0, h, t, mat, openings = [], trimMat = 'trim', lining = false) {
  const ops = openings.map(([c, w, b, tp]) => [c - w / 2, c + w / 2, b, tp]).sort((p, q) => p[0] - q[0]);
  const seg = (s0, s1, yb, yt, m = mat) => { if (s1 - s0 < 0.01 || yt - yb < 0.01) return; const c = (s0 + s1) / 2, L = s1 - s0; if (axis === 'x') box(c, yb, fixed, L, yt - yb, t, m, !lining); else box(fixed, yb, c, t, yt - yb, L, m, !lining); };
  let cur = a0;
  for (const [s0, s1, b, tp] of ops) {
    seg(cur, s0, y0, y0 + h); if (b > 0) seg(s0, s1, y0, y0 + b); seg(s0, s1, y0 + tp, y0 + h); cur = s1;
    // white frames around openings (decor, slightly proud of the wall)
    const fr = (c0, c1, yb, yt) => { const c = (c0 + c1) / 2, L = Math.abs(c1 - c0); if (axis === 'x') box(c, yb, fixed, L, yt - yb, t + 0.06, trimMat, false); else box(fixed, yb, c, t + 0.06, yt - yb, L, trimMat, false); };
    if (tp >= h || lining) continue; // gaps that run above the wall (gates in fences) get posts instead of a floating header
    fr(s0 - 0.08, s0 + 0.012, y0 + b + (b > 0 ? 0.012 : 0), y0 + tp - 0.012); fr(s1 - 0.012, s1 + 0.08, y0 + b + (b > 0 ? 0.012 : 0), y0 + tp - 0.012); fr(s0 - 0.09, s1 + 0.09, y0 + tp - 0.012, y0 + tp + 0.1); if (b > 0) fr(s0 - 0.12, s1 + 0.12, y0 + b - 0.08, y0 + b + 0.012);
  }
  seg(cur, a1, y0, y0 + h);
}
function stairs(x0, z0, dx, dz, width, base, bottom, n, rise = 0.34, run = 0.7, mat = 'wood') {
  for (let i = 0; i < n; i++) { const top = base + (i + 1) * rise; box(x0 + dx * i * run, bottom, z0 + dz * i * run, dx ? run : width, top - bottom, dz ? run : width, mat); }
}

// ---------- island ground, beach and ocean ----------
const AX = 32, AZ = 24; // playable half-extents
box(0, -1, 0, 140, 1, 120, 'sand');
{ // ocean with moving ripples
  const wn = normalFromHeight((() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 400; i++) { const v = (Math.random() * 255) | 0; x.fillStyle = `rgba(${v},${v},${v},.5)`; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, rnd(6, 20), rnd(2, 6), 0, 0, 7); x.fill(); } return c; })(), 2);
  wn.repeat.set(60, 60);
  MAT.water = new THREE.MeshStandardMaterial({ color: 0x1fa3b5, roughness: 0.08, metalness: 0.25, normalMap: wn, normalScale: new THREE.Vector2(0.6, 0.6) });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), MAT.water); water.rotation.x = -Math.PI / 2; water.position.y = -0.25; scene.add(water);
  const shallow = new THREE.Mesh(new THREE.RingGeometry(70, 82, 64), new THREE.MeshStandardMaterial({ color: 0x7fe0d0, roughness: 0.2, transparent: true, opacity: 0.55 })); shallow.rotation.x = -Math.PI / 2; shallow.position.y = -0.2; shallow.scale.y = 0.86; scene.add(shallow);
}
// ---------- street ----------
{ // painted road: asphalt, worn tyre tracks, lines baked into one texture (no stacked decals = no flicker)
  const road = TP.asphalt;
  MAT.road = std(road, { roughness: 1 });
  const g = new THREE.PlaneGeometry(2 * AX, 8); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, v, u * 2 * AX / 8); } addStatic(g, MAT.road, _m4.makeTranslation(0, 0.025, 0)); }
for (const s of [-1, 1]) box(0, 0, s * 4.6, 2 * AX, 0.16, 1.4, 'concrete');
// ---------- boundary: coral stone walls + hedges ----------
for (const s of [-1, 1]) { box(0, 0, s * (AZ + 0.6), 2 * AX + 2.4, 3.2, 1.2, 'stone'); box(s * (AX + 0.6), 0, 0, 1.2, 3.2, 2 * AZ, 'stone'); box(0, 3.2, s * (AZ + 0.6), 2 * AX + 2.4, 1.0, 1.0, 'hedge'); box(s * (AX + 0.6), 3.2, 0, 1.0, 1.0, 2 * AZ, 'hedge'); }
for (const s of [-1, 1]) for (const sx of [-1, 1]) solidBox(sx * (AX + 0.1), 0, s * (AZ + 0.1), sx * (AX + 1.5), 30, -s * (AZ + 0.1)); // tall invisible barrier (no leaving the arena)
for (const s of [-1, 1]) solidBox(-AX - 1.5, 0, s * (AZ + 0.1), AX + 1.5, 30, s * (AZ + 1.5));

// ---------- beach houses (two, facing each other across the street) ----------
const FH = 3.1, SL = 0.3, F2 = FH + SL, RH = F2 + FH, ROOF = RH + SL;
let ROCKET_SPOT = null;
// ---------- interiors: painted plaster, ceilings, baseboards, furnished rooms (cover placed for fights) ----------
const houseLights = [];
const MIRRORS = [];
function interior(B, WRL, f, X, Z, WR) {
  const D = (c, w = 1.4) => [c, w, 0, 2.4], W = (c, w = 1.8, b = 1.0, t = 2.25) => [c, w, b, t];
  const ni = 0.165; // lining offset in from the wall centre line
  // ground floor linings (same openings as the outer walls)
  WRL('x', -5.68, 5.68, 4.85 - ni, 0.08, FH - 0.08, 'wallIn', [D(0), W(-3.8), W(3.8)]);
  WRL('x', -5.68, 5.68, -4.85 + ni, 0.08, FH - 0.08, 'wallIn', [D(3, 1.2), W(-3)]);
  WRL('z', -4.68, 4.68, -5.85 + ni, 0.08, FH - 0.08, 'wallIn', [W(0, 1.6)]);
  WRL('z', -4.68, 4.68, 5.85 - ni, 0.08, FH - 0.08, 'wallIn', [W(1, 1.6), D(-3, 1.2)]);
  // upstairs linings
  WRL('x', -5.68, 5.68, 4.85 - ni, F2, FH, 'wallIn2', [D(0, 1.4), W(-3.8, 2.0, 0.9, 2.4), W(3.8, 2.0, 0.9, 2.4)]);
  WRL('x', -5.68, 5.68, -4.85 + ni, F2, FH, 'wallIn2', [W(-3), W(2.5)]);
  WRL('z', -4.68, 4.68, -5.85 + ni, F2, FH, 'wallIn2', [W(1, 1.6)]);
  WRL('z', -4.68, 4.68, 5.85 - ni, F2, FH, 'wallIn2', [W(-2, 1.6)]);
  // interior-design details: crown moulding where walls meet ceilings, chair rail, accent wall behind the TV
  for (const [y0, top] of [[0.08, FH], [F2, RH]]) { const cy = top - 0.1; B(0, cy, 4.85 - ni - 0.03, 11.36, 0.1, 0.06, 'trim', false); B(0, cy, -4.85 + ni + 0.03, 11.36, 0.1, 0.06, 'trim', false); B(-5.85 + ni + 0.03, cy, 0, 0.06, 0.1, 9.36, 'trim', false); B(5.85 - ni - 0.03, cy, 0, 0.06, 0.1, 9.36, 'trim', false); }
  B(-5.85 + ni + 0.025, 0.9, -1.5, 0.05, 0.05, 2.6, 'trim', false); B(-5.85 + ni + 0.012, 0.08, -1.5, 0.02, 0.82, 2.6, 'cabinet', false); // dining wainscot + chair rail
  B(3.025, 0.08, 0.5 + ni + 0.01, 2.85, FH - 0.2, 0.02, 'accent', false);
  // ceilings (with the same stair holes as the slabs above)
  B(0, FH - 0.03, 0.75, 11.4, 0.03, 7.9, 'ceil', false); B(3.75, FH - 0.03, -3.975, 4.3, 0.03, 1.55, 'ceil', false);
  B(-0.75, RH - 0.03, 0, 10.4, 0.03, 9.4, 'ceil', false); B(5.1, RH - 0.03, 4.45, 1.3, 0.03, 0.5, 'ceil', false); B(5.1, RH - 0.03, -3.7, 1.3, 0.03, 2.0, 'ceil', false);
  // baseboards (skip door gaps)
  const bb = (lx0, lx1, lz, y) => B((lx0 + lx1) / 2, y, lz, Math.abs(lx1 - lx0), 0.12, 0.03, 'darkwood', false);
  const bbz = (lz0, lz1, lx, y) => B(lx, y, (lz0 + lz1) / 2, 0.03, 0.12, Math.abs(lz1 - lz0), 'darkwood', false);
  for (const y of [0.08, F2]) { bb(-5.68, -0.7, 4.85 - ni - 0.02, y); bb(0.7, 5.68, 4.85 - ni - 0.02, y); bbz(-4.68, 4.68, -5.85 + ni + 0.02, y); }
  bb(-5.68, 2.4, -4.85 + ni + 0.02, 0.08); bb(3.6, 5.68, -4.85 + ni + 0.02, 0.08); bbz(-2.4, 4.68, 5.85 - ni - 0.02, 0.08);
  const BV = (r, fn) => { const o = BEVEL; BEVEL = r; fn(); BEVEL = o; };
  const M3 = (geo, mat, lx, y, lz, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(X(lx), y, Z(lz)); m.rotation.y = ry; addMeshStatic(m); };
  const plant = (lx, y, lz, h = 1) => { M3(new THREE.CylinderGeometry(0.17 * h, 0.12 * h, 0.32 * h, 14), MAT.pot, lx, y + 0.16 * h, lz); M3(new THREE.CylinderGeometry(0.15 * h, 0.15 * h, 0.02, 14), MAT.soil, lx, y + 0.31 * h, lz);
    for (let k = 0; k < 7; k++) { const a = k * 2.4, r = 0.12 * h; const lf = new THREE.SphereGeometry(0.16 * h, 10, 8); lf.scale(1, 1.5, 0.45); M3(lf, MAT.leafy, lx + Math.cos(a) * r, y + (0.55 + (k % 3) * 0.18) * h, lz + Math.sin(a) * r, a); } };
  const books = (lx, y, lz, len, alongZ) => { let u = -len / 2; let k = 0; while (u < len / 2 - 0.05) { const w = 0.03 + ((k * 7) % 5) * 0.01, hh = 0.2 + ((k * 13) % 7) * 0.02; if (alongZ) B(lx, y, lz + u + w / 2, 0.16, hh, w, MAT.books[k % 4], false); else B(lx + u + w / 2, y, lz, w, hh, 0.16, MAT.books[k % 4], false); u += w + 0.004; k++; } };
  const curtains = (axis, c, fixed, y0, w, h, inward) => { for (const sd of [-1, 1]) { const off = c + sd * (w / 2 + 0.12); if (axis === 'x') B(off, y0, fixed + inward * 0.06, 0.32, h, 0.05, MAT.curtain, false); else B(fixed + inward * 0.06, y0, off, 0.05, h, 0.32, MAT.curtain, false); } if (axis === 'x') B(c, y0 + h, fixed + inward * 0.06, w + 0.9, 0.03, 0.03, 'steel', false); else B(fixed + inward * 0.06, y0 + h, c, 0.03, 0.03, w + 0.9, 'steel', false); };
  BV(0.025, () => {
  // ---- ground floor: kitchen (front left): cabinet run, stove + hood, sink, backsplash, fridge, island ----
  B(-5.5, 0.08, 2.1, 0.62, 0.84, 3.2, 'cabinet2'); B(-5.47, 0.92, 2.1, 0.7, 0.05, 3.24, 'counter', false);
  for (let k = 0; k < 4; k++) B(-5.17, 0.2, 0.75 + k * 0.82, 0.02, 0.6, 0.74, 'cabinet2', false);
  for (let k = 0; k < 4; k++) B(-5.15, 0.75, 0.75 + k * 0.82, 0.03, 0.03, 0.22, 'steel', false);
  B(-5.66, 0.97, 2.1, 0.02, 0.55, 3.2, 'tile', false); // backsplash
  B(-5.45, 0.975, 2.75, 0.56, 0.02, 0.6, 'dark', false); for (const [bx, bz] of [[-5.58, 2.6], [-5.58, 2.9], [-5.33, 2.6], [-5.33, 2.9]]) B(bx, 0.99, bz, 0.16, 0.01, 0.16, 'steel', false); // cooktop
  B(-5.16, 0.25, 2.75, 0.02, 0.5, 0.62, 'screen', false); B(-5.13, 0.68, 2.75, 0.03, 0.03, 0.5, 'steel', false); // oven door + handle
  B(-5.5, 1.75, 2.75, 0.55, 0.3, 0.7, 'steel', false); B(-5.65, 2.05, 2.75, 0.25, 1.0, 0.3, 'steel', false); // range hood
  B(-5.55, 1.65, 3.45, 0.4, 0.75, 0.55, 'cabinet', false); B(-5.55, 1.65, 1.55, 0.4, 0.75, 0.55, 'cabinet', false);
  B(-5.3, 0.97, 1.4, 0.5, 0.02, 0.4, 'steel', false); B(-5.6, 0.97, 1.4, 0.04, 0.32, 0.04, 'steel', false); B(-5.5, 1.27, 1.4, 0.24, 0.03, 0.03, 'steel', false);
  B(-5.38, 0.08, 4.15, 0.85, 1.95, 0.8, 'steel'); B(-4.93, 0.6, 3.9, 0.04, 0.9, 0.04, 'darkwood', false); B(-4.94, 1.1, 4.15, 0.01, 0.01, 0.78, 'dark', false);
  B(-2.8, 0.08, 1.6, 2.2, 0.88, 0.8, 'cabinet'); B(-2.8, 0.96, 1.6, 2.5, 0.06, 1.05, 'counter', false);
  for (const sx of [-3.6, -2.8, -2.0]) { B(sx, 0.08, 2.45, 0.05, 0.62, 0.05, 'steel', false); B(sx, 0.7, 2.45, 0.4, 0.07, 0.4, 'darkwood', false); }
  // ---- dining (middle left) ----
  B(-2.2, 0.08, -1.5, 1.8, 0.72, 0.95, 'darkwood'); B(-2.2, 0.8, -1.5, 1.95, 0.05, 1.08, 'darkwood', false); B(-2.2, 0.85, -1.5, 1.2, 0.01, 0.35, MAT.curtain, false);
  for (const [dx, dz] of [[-0.55, -0.8], [0.55, -0.8], [-0.55, 0.8], [0.55, 0.8]]) { B(-2.2 + dx, 0.08, -1.5 + dz, 0.44, 0.45, 0.44, 'fabricY', false); B(-2.2 + dx, 0.53, -1.5 + dz + Math.sign(dz) * 0.2, 0.44, 0.52, 0.06, 'darkwood', false); }
  B(-5.66, 1.3, -1.5, 0.03, 0.7, 0.95, MAT.art[0], false);
  // ---- living room (front right): sofa, coffee table with books, TV unit, lamp ----
  B(3.0, 0.082, 2.7, 3.2, 0.01, 2.2, 'rug', false);
  B(3.0, 0.08, 4.2, 2.6, 0.2, 0.85, 'darkwood', false);
  B(2.6, 0.22, 2.7, 0.35, 0.05, 0.25, MAT.books[1], false); B(3.4, 0.48, 2.7, 0.3, 0.12, 0.3, MAT.pot, false);
  B(3.0, 0.08, 2.7, 1.2, 0.4, 0.6, 'darkwood');
  B(2.8, 0.08, 0.85, 1.8, 0.5, 0.42, 'darkwood'); B(2.8, 0.97, 0.69, 1.6, 0.92, 0.05, 'dark', false); B(2.8, 1.01, 0.66, 1.5, 0.84, 0.02, 'screen', false); B(2.8, 0.58, 0.7, 0.3, 0.4, 0.08, 'dark', false);
  B(5.35, 0.08, 1.2, 0.3, 0.04, 0.3, 'steel', false); B(5.35, 0.12, 1.2, 0.04, 1.4, 0.04, 'steel', false);
  B(5.66, 1.5, 3.5, 0.03, 0.75, 1.0, MAT.art[1], false);
  // ---- entry: console table and coat hooks by the front door ----
  B(-1.3, 0.08, 4.45, 0.9, 0.8, 0.32, 'darkwood'); B(-1.3, 0.88, 4.45, 0.3, 0.08, 0.2, MAT.pot, false);
  for (let k = 0; k < 4; k++) B(1.0 + k * 0.18, 1.7, 4.66, 0.03, 0.03, 0.1, 'steel', false);
  // ---- den / laundry (back right): shelves of books, washer and dryer, boxes, bench by the back door ----
  B(5.25, 0.08, -0.55, 0.55, 1.95, 1.6, 'darkwood'); for (const y of [0.55, 1.05, 1.5]) { B(4.95, y, -0.55, 0.06, 0.04, 1.5, 'darkwood', false); books(5.15, y + 0.04, -0.55, 1.4, true); }
  B(2.4, 0.08, -0.15, 0.7, 0.9, 0.62, 'white'); B(2.4, 0.6, 0.17, 0.4, 0.4, 0.02, 'screen', false);
  B(1.6, 0.08, -0.15, 0.7, 0.9, 0.62, 'white'); B(1.6, 0.6, 0.17, 0.4, 0.4, 0.02, 'screen', false);
  B(4.6, 0.08, -4.2, 1.1, 0.9, 0.8, 'crate'); B(4.75, 0.98, -4.25, 0.8, 0.6, 0.6, 'crate');
  B(1.6, 0.08, -4.35, 1.3, 0.45, 0.4, 'darkwood');
  // ---- upstairs bedroom ----
  B(-4.2, F2, 2.6, 2.1, 0.32, 2.3, 'darkwood'); B(-4.2, F2, 3.82, 2.2, 1.1, 0.1, 'darkwood', false);
  for (const nx of [-5.55, -2.85]) B(nx, F2, 3.4, 0.5, 0.5, 0.45, 'darkwood');
  B(-4.2, F2, -0.2, 1.6, 0.95, 0.5, 'cabinet'); B(-4.2, F2 + 1.45, -0.44, 1.1, 0.8, 0.03, MAT.art[2], false); // dresser + painting on the bathroom wall
  B(-4.0, F2 + 0.002, 0.9, 2.4, 0.01, 1.2, 'rug', false);
  // ---- upstairs bathroom (en-suite): tiled, vanity with a working mirror, toilet, tub with shower ----
  WR('x', -5.7, -1.65, -0.5, F2, FH, 'wallIn2', [[-2.35, 0.9, 0, 2.2]]); WR('x', -5.7, -1.65, -3.15, F2, FH, 'wallIn2', []);
  B(-3.67, F2 + 0.003, -1.825, 4.0, 0.01, 2.6, 'tile', false);
  B(-4.235, F2 + 0.003, -0.68, 2.87, 1.25, 0.02, 'tile', false); B(-1.775, F2 + 0.003, -0.68, 0.25, 1.25, 0.02, 'tile', false); B(-3.67, F2 + 0.003, -2.97, 4.0, 1.25, 0.02, 'tile', false); B(-5.66, F2 + 0.003, -1.825, 0.02, 1.25, 2.4, 'tile', false); // wainscot tile
  B(-4.235, F2 + 1.25, -0.68, 2.87, 0.04, 0.04, 'darkwood', false); B(-3.67, F2 + 1.25, -2.97, 4.0, 0.04, 0.04, 'darkwood', false); B(-5.65, F2 + 1.25, -1.825, 0.04, 0.04, 2.4, 'darkwood', false);
  // ---- upstairs games lounge ----
  B(1.4, F2, 1.6, 2.4, 0.78, 1.3, 'darkwood'); B(1.4, F2 + 0.82, 1.6, 2.4, 0.06, 0.1, 'darkwood', false);
  B(4.2, F2, -1.0, 0.75, 1.75, 0.7, 'cabinet2'); B(4.2, F2 + 1.05, -1.38, 0.6, 0.45, 0.04, 'screen', false);
  B(-1.12, F2, 3.4, 0.42, 1.9, 1.6, 'darkwood'); for (const y of [0.45, 0.95, 1.45]) { B(-0.9, F2 + y, 3.4, 0.02, 0.03, 1.5, 'darkwood', false); books(-1.05, F2 + y + 0.02, 3.4, 1.4, true); }
  B(0, F2 + 1.3, -4.66, 0.95, 0.7, 0.03, MAT.art[3], false);
  });
  BV(0.09, () => { // soft upholstery: big round edges
    B(3.0, 0.28, 4.2, 2.6, 0.32, 0.85, MAT.sofa); B(3.0, 0.56, 4.52, 2.6, 0.5, 0.25, MAT.sofa, false); B(1.75, 0.56, 4.2, 0.24, 0.3, 0.85, MAT.sofa, false); B(4.25, 0.56, 4.2, 0.24, 0.3, 0.85, MAT.sofa, false);
    for (const cx of [2.35, 3.0, 3.65]) B(cx, 0.6, 4.15, 0.6, 0.12, 0.6, MAT.sofa, false);
    B(-4.2, F2 + 0.32, 2.6, 2.0, 0.24, 2.2, 'mattress', false); B(-4.2, F2 + 0.56, 2.25, 2.04, 0.06, 1.5, 'blanket', false);
    for (const px of [-4.7, -3.7]) B(px, F2 + 0.56, 3.45, 0.75, 0.15, 0.42, 'mattress', false);
    B(2.4, F2, 4.1, 1.0, 0.5, 0.85, 'fabricR'); B(2.4, F2 + 0.5, 4.42, 1.0, 0.45, 0.22, 'fabricR', false);
  });
  BV(0.04, () => {
    B(-5.4, F2, -1.6, 0.6, 0.82, 1.1, 'cabinet2'); B(-5.38, F2 + 0.82, -1.6, 0.66, 0.05, 1.16, 'counter', false); B(-5.32, F2 + 0.84, -1.6, 0.4, 0.1, 0.5, 'porcelain', false);
    B(-5.6, F2 + 0.87, -1.6, 0.04, 0.22, 0.04, 'steel', false); B(-5.5, F2 + 1.07, -1.6, 0.22, 0.03, 0.03, 'steel', false);
    B(-5.55, F2, -2.7, 0.2, 0.75, 0.42, 'porcelain'); B(-5.3, F2, -2.7, 0.5, 0.42, 0.4, 'porcelain', false); B(-5.25, F2 + 0.42, -2.7, 0.48, 0.04, 0.42, 'white', false); // toilet
    B(-3.2, F2, -2.6, 1.75, 0.58, 0.75, 'porcelain'); B(-3.2, F2 + 0.5, -2.6, 1.55, 0.06, 0.55, 'water2', false); // bathtub
  });
  B(-3.2, F2 + 2.05, -2.22, 1.8, 0.025, 0.025, 'steel', false); B(-2.55, F2 + 0.65, -2.22, 0.5, 1.4, 0.02, MAT.curtain, false); B(-4.0, F2 + 1.4, -2.95, 0.04, 0.5, 0.04, 'steel', false); M3(new THREE.CylinderGeometry(0.1, 0.06, 0.04, 16), MAT.steel, -4.0, F2 + 1.9, -2.85);
  B(-3.0, F2 + 1.3, -0.69, 0.7, 0.03, 0.04, 'steel', false); B(-3.0, F2 + 0.85, -0.7, 0.55, 0.45, 0.05, 'fabricR', false); // towel
  M3(new THREE.CylinderGeometry(0.22, 0.2, 0.06, 20), MAT.glow, -3.67, RH - 0.06, -1.825);
  { // working mirror (planar reflection, rendered only while it's on screen)
    const mw = 0.95, mh = 0.9, rx = -5.85 + 0.21, my = F2 + 1.62, mz = -1.6;
    B(rx - 0.005, my - mh / 2 - 0.05, mz, 0.03, mh + 0.1, mw + 0.1, 'darkwood', false);
    const mir = new Reflector(new THREE.PlaneGeometry(mw, mh), { textureWidth: HIQ ? 512 : 256, textureHeight: HIQ ? 512 : 256, color: 0xd8dde0, multisample: HIQ ? 4 : 0 });
    mir.position.set(X(rx + 0.012), my, Z(mz)); mir.rotation.y = f > 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(mir); MIRRORS.push(mir);
  }
  B(1.4, F2 + 0.78, 1.6, 2.2, 0.04, 1.1, MAT.fabricG || (MAT.fabricG = std(TP.felt, { roughness: 1, color: 0x2e7d4f })), false);
  // fruit bowl, lamps, shades, ceiling lights
  M3(new THREE.SphereGeometry(0.2, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), MAT.pot, -2.8, 1.2, 1.6); for (let k = 0; k < 4; k++) M3(new THREE.SphereGeometry(0.06, 10, 8), MAT.fruit, -2.8 + Math.cos(k * 1.6) * 0.08, 1.07, 1.6 + Math.sin(k * 1.6) * 0.08);
  M3(new THREE.CylinderGeometry(0.14, 0.22, 0.3, 18, 1, true), MAT.shade, 5.35, 1.55, 1.2);
  for (const nx of [-5.55, -2.85]) M3(new THREE.CylinderGeometry(0.08, 0.13, 0.2, 14, 1, true), MAT.shade, nx, F2 + 0.68, 3.4);
  for (const [lx, y, lz, r] of [[-2.8, FH, 1.6, 0.2], [-2.2, FH, -1.5, 0.25], [4.3, FH, 1.4, 0.22], [3.6, FH, -2.2, 0.2], [-3.6, RH, 1.2, 0.25], [1.4, RH, 1.6, 0.3]]) M3(new THREE.CylinderGeometry(r, r * 0.9, 0.06, 20), MAT.glow, lx, y - 0.06, lz);
  for (const [lx, lz] of [[-2.8, 1.6], [-2.2, -1.5]]) { B(lx, FH - 0.75, lz, 0.015, 0.72, 0.015, 'steel', false); M3(new THREE.ConeGeometry(0.22, 0.2, 18, 1, true), MAT.shade, lx, FH - 0.85, lz); }
  // plants
  plant(-5.3, 0.08, -3.0, 1.1); plant(5.3, 0.08, 3.9, 1.3); plant(0.9, 0.08, -0.15, 0.8); plant(-5.4, F2, 0.6, 1.0); plant(4.0, F2, 4.3, 1.2);
  // curtains on the inside of every window
  const ni2 = 0.165;
  for (const [c, w] of [[-3.8, 1.8], [3.8, 1.8]]) curtains('x', c, 4.85 - ni2, 0.9, w, 1.5, -1);
  curtains('x', -3, -4.85 + ni2, 0.9, 1.8, 1.5, 1); curtains('z', 0, -5.85 + ni2, 0.99, 1.6, 1.4, 1); curtains('z', 1, 5.85 - ni2, 0.9, 1.6, 1.5, -1);
  for (const [c, w] of [[-3.8, 2.0], [3.8, 2.0]]) curtains('x', c, 4.85 - ni2, F2 + 0.8, w, 1.7, -1);
  curtains('x', -3, -4.85 + ni2, F2 + 0.9, 1.8, 1.5, 1); curtains('z', 1, -5.85 + ni2, F2 + 0.9, 1.6, 1.5, 1);
  // ceiling fans (one spinning mesh each, shared animation)
  for (const [lx, y, lz] of [[3.0, FH, 2.7], [1.4, RH, -0.6]]) { const fan = new THREE.Group(); fan.position.set(X(lx), y - 0.35, Z(lz)); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 16), MAT.steel); fan.add(hub); const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6), MAT.steel); rod.position.y = 0.2; fan.add(rod);
    const bl = new THREE.Group(); fan.add(bl); for (let k = 0; k < 4; k++) { const p = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.015, 0.13, 2, 0.006), MAT.darkwood); p.position.set(Math.cos(k * Math.PI / 2) * 0.4, -0.02, Math.sin(k * Math.PI / 2) * 0.4); p.rotation.y = -k * Math.PI / 2; bl.add(p); }
    fan.userData.blades = bl; scene.add(fan); FANS.push(bl); }
  // warm interior fill lights on desktop (no shadows: cheap)
  if (HIQ && Q.get("ilights")) for (const [lx, y, lz] of [[-1, FH - 0.4, 1], [3, RH - 0.4, 0]]) { const l = new THREE.PointLight(0xffd9a8, 6, 9, 1.6); l.position.set(X(lx), y, Z(lz)); scene.add(l); houseLights.push(l); }
}
function house(cx, cz, f, siding) {
  // local coords: lx across, lz depth with the front door at lz=+5 facing the street; f=+1 faces +z, f=-1 faces -z
  const X = lx => cx + lx * f, Z = lz => cz + lz * f;
  const B = (lx, y, lz, w, h, d, m, solid = true) => box(X(lx), y, Z(lz), w, h, d, m, solid);
  const WR = (axis, a0, a1, fixed, y0, h, m, ops) => {
    if (axis === 'x') wallRun('x', Math.min(X(a0), X(a1)), Math.max(X(a0), X(a1)), Z(fixed), y0, h, 0.3, m, ops.map(o => [X(o[0]), o[1], o[2], o[3]]));
    else wallRun('z', Math.min(Z(a0), Z(a1)), Math.max(Z(a0), Z(a1)), X(fixed), y0, h, 0.3, m, ops.map(o => [Z(o[0]), o[1], o[2], o[3]]));
  };
  const WRL = (axis, a0, a1, fixed, y0, h, m, ops) => { // thin painted lining on the inside face of a wall (no collision, no frames)
    if (axis === 'x') wallRun('x', Math.min(X(a0), X(a1)), Math.max(X(a0), X(a1)), Z(fixed), y0, h, 0.02, m, ops.map(o => [X(o[0]), o[1], o[2], o[3]]), 'trim', true);
    else wallRun('z', Math.min(Z(a0), Z(a1)), Math.max(Z(a0), Z(a1)), X(fixed), y0, h, 0.02, m, ops.map(o => [Z(o[0]), o[1], o[2], o[3]]), 'trim', true);
  };
  const D = (c, w = 1.4) => [c, w, 0, 2.4], W = (c, w = 1.8, b = 1.0, t = 2.25) => [c, w, b, t];
  B(0, 0, 0, 11.5, 0.08, 9.5, 'floor'); // interior floor
  B(0, -0.3, 0, 12.5, 0.36, 10.5, 'stone', false); // foundation lip
  const band = y => { B(0, y, 4.85, 12.06, SL, 0.36, 'trim'); B(0, y, -4.85, 12.06, SL, 0.36, 'trim'); B(-5.85, y, 0, 0.36, SL, 9.34, 'trim'); B(5.85, y, 0, 0.36, SL, 9.34, 'trim'); };
  band(FH); band(RH);
  // ground floor
  WR('x', -6, 6, 4.85, 0, FH, siding, [D(0), W(-3.8), W(3.8)]);
  WR('x', -6, 6, -4.85, 0, FH, siding, [D(3, 1.2), W(-3)]);
  WR('z', -4.7, 4.7, -5.85, 0, FH, siding, [W(0, 1.6)]);
  WR('z', -4.7, 4.7, 5.85, 0, FH, siding, [W(1, 1.6), D(-3, 1.2)]);
  WR('x', 1.6, 5.7, 0.5, 0, FH, 'wallIn', [D(5.0, 1.1)]); // partition

  // upper floor slab with stair hole (stairs run along the back wall)
  B(0, FH + 0.004, 0.75, 11.4, SL - 0.008, 7.9, 'floor'); B(3.75, FH + 0.004, -3.975, 4.3, SL - 0.008, 1.55, 'floor');
  stairs(X(-5.2), Z(-4.0), f, 0, 1.4, 0, 0, 10, 0.34, 0.7, 'wood');
  // balcony out front, held up by porch posts
  B(0, FH, 5.815, 6, SL, 1.57, 'deck'); B(0, 0, 5.8, 6, 0.22, 1.6, 'deck');
  for (const px of [-2.9, 2.9]) B(px, 0.22, 6.5, 0.2, FH - 0.22, 0.2, 'trim');
  B(0, F2, 6.55, 6, 1.0, 0.1, 'trim'); B(-2.95, F2, 5.8, 0.1, 1.0, 1.6, 'trim'); B(2.95, F2, 5.8, 0.1, 1.0, 1.6, 'trim');
  // upper floor
  WR('x', -6, 6, 4.85, F2, FH, siding, [D(0, 1.4), W(-3.8, 2.0, 0.9, 2.4), W(3.8, 2.0, 0.9, 2.4)]);
  WR('x', -6, 6, -4.85, F2, FH, siding, [W(-3), W(2.5)]);
  WR('z', -4.7, 4.7, -5.85, F2, FH, siding, [W(1, 1.6)]);
  WR('z', -4.7, 4.7, 5.85, F2, FH, siding, [W(-2, 1.6)]);
  WR('z', -3.1, 4.7, -1.5, F2, FH, 'wallIn2', [D(1, 1.1)]);
  // stairs to the roof deck along the right wall
  stairs(X(5.2), Z(3.8), 0, -f, 1.2, F2, F2, 10, 0.34, 0.7, 'wood');
  // roof deck with parapet and a hole for the stairs
  B(-0.75, RH + 0.004, 0, 10.4, SL - 0.008, 9.4, 'roof'); B(5.1, RH + 0.004, 4.45, 1.3, SL - 0.008, 0.5, 'roof'); B(5.1, RH + 0.004, -3.7, 1.3, SL - 0.008, 2.0, 'roof');
  WR('x', -6, 6, 4.85, ROOF, 0.9, 'trim', []); WR('x', -6, 6, -4.85, ROOF, 0.9, 'trim', []);
  WR('z', -4.7, 4.7, -5.85, ROOF, 0.9, 'trim', []); WR('z', -4.7, 4.7, 5.85, ROOF, 0.9, 'trim', []);
  interior(B, WRL, f, X, Z, WR);
  // rooftop clutter: water tank + AC unit (good cover)
  B(-4.3, ROOF, -3.2, 1.4, 1.6, 1.4, 'white'); B(-1.5, ROOF, -3.6, 1.6, 0.9, 1.0, 'concrete');
  return { X, Z };
}
MAT.sofa = new THREE.MeshStandardMaterial({ color: 0x3f7fa0, roughness: 0.9, map: TP.felt.map, normalMap: TP.felt.normalMap });
const HN = house(-5, -14, 1, 'sidingA');   // north house faces the street (+z)
const HS = house(5, 14, -1, 'sidingB');    // south house faces the street (-z)
ROCKET_SPOT = new THREE.Vector3(HN.X(-4.3), ROOF, HN.Z(-1.9)); // tucked behind the north house water tank
const ROCKET_SPOTS = [ROCKET_SPOT.clone(), new THREE.Vector3(HS.X(-4.3), ROOF, HS.Z(-1.9)), new THREE.Vector3(-27.5, 2.8, -5)];

// ---------- yards: low picket fences, bamboo side fences, hedges ----------
function picket(axis, a0, a1, fixed, gaps = []) { wallRun(axis, a0, a1, fixed, 0, 0.95, 0.1, 'trim', gaps.map(g => [g, 1.6, 0, 1.2])); for (const g of gaps) for (const e of [-0.86, 0.86]) { if (axis === 'x') { box(g + e, 0, fixed, 0.16, 1.12, 0.16, 'trim'); box(g + e, 1.12, fixed, 0.22, 0.06, 0.22, 'trim', false); } else { box(fixed, 0, g + e, 0.16, 1.12, 0.16, 'trim'); box(fixed, 1.12, g + e, 0.22, 0.06, 0.22, 'trim', false); } } }
picket('x', -15, 5, -7.9, [-5, 2]); picket('x', -5, 15, 7.9, [5, -2]);
for (const [x, z0, z1] of [[-15, -7.9, -23.4], [5, -7.9, -15], [-5, 7.9, 15], [15, 7.9, 23.4]]) wallRun('z', Math.min(z0, z1), Math.max(z0, z1), x, 0, 2.1, 0.15, 'bamboo', [[(z0 + z1) / 2, 1.6, 0, 2.4]]);
for (const [x, z, w, d, h] of [[-12, -7.9, 3, 0.9, 1.1], [12, 7.9, 3, 0.9, 1.1], [9, -12, 0.9, 5, 1.4], [-9, 12, 0.9, 5, 1.4], [-20, -10, 6, 1, 1.5], [20, 10, 6, 1, 1.5], [-24, 6, 1, 4, 1.3], [24, -6, 1, 4, 1.3]]) box(x, 0, z, w, h, d, 'hedge');
// ---------- beach shacks in the back lanes ----------
function shack(cx, cz, open) {
  wallRun('x', cx - 2, cx + 2, cz - 1.85, 0, 2.6, 0.2, 'sidingC', [[cx + 0.8, 1.2, 1.0, 2.0]]);
  wallRun('x', cx - 2, cx + 2, cz + 1.85, 0, 2.6, 0.2, 'sidingC', [[cx + open, 1.2, 0, 2.2]]);
  wallRun('z', cz - 1.75, cz + 1.75, cx - 1.9, 0, 2.6, 0.2, 'sidingC', [[cz, 1.2, 1.0, 2.0]]);
  wallRun('z', cz - 1.75, cz + 1.75, cx + 1.9, 0, 2.6, 0.2, 'sidingC', []);
  box(cx, 2.6, cz, 4.4, 0.2, 4.2, 'deck'); box(cx, 0, cz, 3.8, 0.06, 3.6, 'deck', false);
}
shack(18, -18, -0.8); shack(-18, 18, 0.8);
// ---------- vehicles (original designs) ----------
const RB = (w, h, d, r = 0.12) => new RoundedBoxGeometry(w, h, d, 3, r);
function wheel(g, x, y, z, r = 0.38) { const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.28, 20).rotateX(Math.PI / 2), MAT.tire); t.position.set(x, y, z); g.add(t); const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.3, 12).rotateX(Math.PI / 2), MAT.chrome); hub.position.set(x, y, z); g.add(hub); }
const CARS = [];
function vehicle(kind, x, z, rotY, color) {
  const g = new THREE.Group(), paint = carPaint(color);
  const P = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); g.add(o); return o; };
  let L, Wd, H;
  if (kind === 'jeep') { L = 3.8; Wd = 1.8; H = 1.6;
    P(RB(3.8, 0.7, 1.8, 0.15), paint, 0, 0.75, 0); P(RB(1.2, 0.35, 1.7, 0.1), paint, 1.2, 1.2, 0);
    P(RB(0.08, 0.5, 1.6, 0.03), MAT.glass, 0.55, 1.35, 0);
    const bar = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 8, 20, Math.PI), MAT.dark); bar.rotation.y = Math.PI / 2; bar.position.set(-0.6, 1.1, 0); g.add(bar);
    P(RB(1.0, 0.45, 0.6, 0.1), MAT.dark, -0.2, 1.25, 0.4); P(RB(1.0, 0.45, 0.6, 0.1), MAT.dark, -0.2, 1.25, -0.4);
    P(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 18).rotateZ(Math.PI / 2), MAT.tire, -2.0, 0.85, 0);
    for (const [wx, wz] of [[1.25, 0.95], [1.25, -0.95], [-1.25, 0.95], [-1.25, -0.95]]) wheel(g, wx, 0.42, wz, 0.42);
  } else if (kind === 'van') { L = 4.8; Wd = 2.0; H = 2.2;
    P(RB(4.8, 1.75, 2.0, 0.25), paint, 0, 1.25, 0); P(RB(4.82, 0.5, 2.02, 0.2), MAT.white, 0, 0.6, 0);
    P(RB(0.1, 0.75, 1.8, 0.05), MAT.glass, 2.38, 1.6, 0); for (const s of [-1, 1]) for (const wx of [1.6, 0.2, -1.2]) P(RB(1.0, 0.55, 0.06, 0.04), MAT.glass, wx, 1.65, s * 1.0);
    P(RB(3.6, 0.08, 1.6, 0.03), MAT.chrome, -0.3, 2.18, 0);
    const board = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.35 })); board.scale.set(1.3, 0.06, 0.3); board.position.set(-0.3, 2.3, 0.4); g.add(board);
    const b2 = board.clone(); b2.material = new THREE.MeshStandardMaterial({ color: 0xff5fa0, roughness: 0.35 }); b2.position.z = -0.35; g.add(b2);
    for (const [wx, wz] of [[1.6, 1.0], [1.6, -1.0], [-1.6, 1.0], [-1.6, -1.0]]) wheel(g, wx, 0.4, wz, 0.4);
  } else if (kind === 'sedan') { L = 4.4; Wd = 1.8; H = 1.45;
    P(RB(4.4, 0.65, 1.8, 0.22), paint, 0, 0.65, 0); P(RB(2.3, 0.6, 1.62, 0.25), paint, -0.25, 1.2, 0);
    P(RB(2.0, 0.45, 1.66, 0.18), MAT.glass, -0.25, 1.22, 0);
    for (const s of [-1, 1]) { P(RB(0.08, 0.14, 0.4, 0.03), MAT.white, 2.2, 0.75, s * 0.6); P(RB(0.08, 0.12, 0.35, 0.03), new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0x600000 }), -2.2, 0.8, s * 0.6); }
    for (const [wx, wz] of [[1.4, 0.92], [1.4, -0.92], [-1.4, 0.92], [-1.4, -0.92]]) wheel(g, wx, 0.36, wz, 0.36);
  } else { L = 5.0; Wd = 1.9; H = 1.7; // boat on a trailer
    P(RB(4.2, 0.12, 0.3, 0.04), MAT.dark, 0, 0.45, 0); P(RB(1.2, 0.1, 0.12, 0.03), MAT.dark, 2.5, 0.45, 0);
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.4, 4.4, 16, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.3 })); hull.rotation.z = Math.PI / 2; hull.rotation.x = Math.PI; hull.position.set(0, 1.4, 0); hull.scale.set(1, 1, 0.7); g.add(hull);
    P(RB(4.4, 0.06, 1.8, 0.03), paint, 0, 1.42, 0); P(RB(0.8, 0.5, 1.0, 0.08), MAT.glass, 0.4, 1.7, 0);
    for (const wz of [0.85, -0.85]) wheel(g, -0.6, 0.35, wz, 0.33);
  }
  g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g); g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const along = Math.abs(Math.sin(rotY)) < 0.5; const hx = (along ? L : Wd) / 2, hz = (along ? Wd : L) / 2;
  solidBox(x - hx, 0, z - hz, x + hx, H, z + hz); solids[solids.length - 1].car = CARS.length;
  CARS.push({ g, x, z, H, color, hp: 260, dead: false, mats: null });
}
vehicle('jeep', -16, -1.6, 0, 0xe85d3a); vehicle('van', -2, 1.7, Math.PI, 0x3fb7c8); vehicle('sedan', 10, -1.8, 0, 0xf2e6c8); vehicle('boat', 22, 1.7, Math.PI, 0x2f6fd0);
vehicle('sedan', -26, 13, Math.PI / 2, 0x8a3fd0);
// ---------- street-side cover ----------
function planter(x, z) { box(x, 0, z, 1.8, 0.9, 1.8, 'aggregate'); }
planter(-8, -5.6); planter(8, 5.6); planter(16, -5.6); planter(-16, 5.6);
for (const [x, z, w, d] of [[4, -1.2, 2.6, 0.5], [-9, 1.4, 2.6, 0.5], [16, 1.2, 0.5, 2.4], [-23, -1.5, 0.5, 2.4]]) box(x, 0, z, w, 0.95, d, 'aggregate');
for (const [x, z] of [[-27, -10], [27, 10], [13, -17], [-13, 17], [24, -21], [-24, 21]]) { box(x, 0, z, 1.3, 1.3, 1.3, 'crate'); box(x + 0.15, 1.3, z - 0.1, 1.0, 1.0, 1.0, 'crate'); }
for (const [x, z] of [[-21, -16], [21, 16], [-27, 2], [27, -2]]) box(x, 0, z, 1.2, 1.1, 1.2, 'crate');
// lifeguard tower (west end) and tiki bar (east end)
{ const x = -27.5, z = -5; for (const [px, pz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) box(x + px, 0, z + pz, 0.2, 2.6, 0.2, 'trim');
  box(x, 2.6, z, 2.8, 0.2, 2.8, 'deck'); wallRun('x', x - 1.4, x + 1.4, z - 1.35, 2.8, 1.0, 0.08, 'trim', []); wallRun('z', z - 1.3, z + 1.3, x - 1.35, 2.8, 1.0, 0.08, 'trim', []); wallRun('z', z - 1.3, z + 0.2, x + 1.35, 2.8, 1.0, 0.08, 'trim', []);
  for (let i = 0; i < 6; i++) box(x + 4.0 - i * 0.48, 0, z + 0.9, 0.5, (i + 1) * 0.47, 1.0, 'deck');
  box(x, 4.6, z, 3.4, 0.12, 3.4, MAT.red, false); for (const [px, pz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) box(x + px, 2.8, z + pz, 0.08, 1.8, 0.08, 'trim', false); }
{ const x = 27, z = 4; box(x, 0, z, 3.6, 1.1, 0.9, 'bamboo'); box(x - 1.35, 0, z + 1.4, 0.9, 1.1, 2.0, 'bamboo'); box(x, 1.1, z, 3.8, 0.08, 1.1, 'wood', false);
  for (const [px, pz] of [[-1.7, -0.8], [1.7, -0.8], [-1.7, 2.4], [1.7, 2.4]]) box(x + px, 0, z + pz, 0.18, 2.8, 0.18, 'wood');
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.6, 8), MAT.thatch); roof.position.set(x, 3.6, z + 0.8); roof.castShadow = true; scene.add(roof); }
// ---------- palms (solid trunks inside the arena, more outside) ----------
const leafTex = canvasTex(64, 256, (x, w, h) => {
  x.clearRect(0, 0, w, h); x.fillStyle = '#3c8a3a'; x.strokeStyle = '#25602a'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.stroke();
  for (let y = 8; y < h - 6; y += 6) { const L = (w / 2 - 2) * Math.sin(Math.PI * y / h); x.fillStyle = `hsl(${105 + rnd(-10, 10)},45%,${32 + rnd(-6, 6)}%)`; x.beginPath(); x.moveTo(w / 2, y); x.lineTo(w / 2 - L, y + 14); x.lineTo(w / 2 - L + 3, y + 17); x.lineTo(w / 2, y + 5); x.moveTo(w / 2, y); x.lineTo(w / 2 + L, y + 14); x.lineTo(w / 2 + L - 3, y + 17); x.lineTo(w / 2, y + 5); x.fill(); }
}, false);
const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
const barkMat = std(TP.bark, { roughness: 1 });
function palm(px, pz, h, solid) {
  const g = new THREE.Group(); g.position.set(px, 0, pz);
  const lean = rnd(-0.25, 0.25), dir = rnd(0, 6.28); let p = new THREE.Vector3();
  for (let k = 0; k < 8; k++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.2 - k * 0.01, 0.24 - k * 0.01, h / 8 + 0.05, 8), barkMat); p = new THREE.Vector3(Math.sin(lean) * (k * h / 8) * (k / 8) * 2, k * h / 8 + h / 16, 0); seg.position.copy(p); seg.rotation.z = -lean * (k / 8) * 2; g.add(seg); }
  const crown = new THREE.Group(); crown.position.set(p.x, h, 0); g.add(crown);
  for (let f = 0; f < 11; f++) { const fg = new THREE.PlaneGeometry(1.2, 4.4, 2, 8); fg.translate(0, 2.2, 0); { const pa = fg.attributes.position; for (let i = 0; i < pa.count; i++) { const t = pa.getY(i) / 4.4, xx = pa.getX(i); pa.setZ(i, -t * t * 2.2 + Math.abs(xx) * 0.35 * t); } fg.computeVertexNormals(); } const fr = new THREE.Mesh(fg, leafMat); const pv = new THREE.Group(); pv.rotation.y = f / 11 * Math.PI * 2 + rnd(-0.15, 0.15); fr.rotation.x = 0.55 + Math.random() * 0.6; pv.add(fr); crown.add(pv); }
  for (let c = 0; c < 3; c++) { const nut = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), MAT.dark); nut.position.set(Math.cos(c * 2) * 0.2, -0.2, Math.sin(c * 2) * 0.2); crown.add(nut); }
  g.rotation.y = dir; addMeshStatic(g);
  if (solid) solidBox(px - 0.28, 0, pz - 0.28, px + 0.28, 6, pz + 0.28);
}
for (const [x, z] of [[-12, -5.8], [12, 5.8], [0, -6], [-22, 5.6], [22, -5.6], [-29, -18], [29, 18], [-8, 21], [8, -21], [-20, -21], [20, 21], [-29, 10], [29, -10]]) palm(x, z, rnd(6, 8.5), true);
for (let i = 0; i < (HIQ ? 30 : 16); i++) { const a = i / (HIQ ? 30 : 16) * Math.PI * 2, r = rnd(40, 62); palm(Math.cos(a) * r * 1.1, Math.sin(a) * r * 0.85, rnd(7, 11), false); }
// beach umbrellas & loungers out back
for (const [x, z, c] of [[-24, -14, 0xff6f61], [24, 14, 0x4fc3f7], [-6, 21.5, 0xffd23f], [6, -21.5, 0x7ed957]]) {
  box(x, 0, z, 0.08, 2.3, 0.08, 'trim', false);
  const um = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.5, 12, 1, true), new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, side: THREE.DoubleSide })); um.position.set(x, 2.3, z); um.castShadow = true; scene.add(um);
  box(x + 1.2, 0, z, 0.7, 0.4, 1.8, 'white');
}
// dune grass, beach bushes and rocks (merged into the static meshes)
const grassTex = canvasTex(128, 128, (x, w, h) => {
  x.clearRect(0, 0, w, h);
  for (let i = 0; i < 38; i++) { const bx = rnd(10, w - 10), lean = rnd(-28, 28), hh = rnd(h * 0.45, h * 0.98); x.strokeStyle = `hsl(${rnd(55, 95)},${rnd(30, 50)}%,${rnd(30, 55)}%)`; x.lineWidth = rnd(1.5, 3.5); x.beginPath(); x.moveTo(bx, h); x.quadraticCurveTo(bx + lean * 0.3, h - hh * 0.6, bx + lean, h - hh); x.stroke(); }
}, false);
const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 });
const clearAt = (x, z, r) => { for (const s of solids) if (s.max.y < 29 && x > s.min.x - r && x < s.max.x + r && z > s.min.z - r && z < s.max.z + r) return false; return Math.abs(z) > 5.6; };
{ const qa = new THREE.PlaneGeometry(1, 1); qa.translate(0, 0.5, 0);
  let placed = 0; for (let k = 0; k < 4000 && placed < (HIQ ? 520 : 260); k++) {
    const x = rnd(-AX + 0.5, AX - 0.5), z = rnd(-AZ + 0.5, AZ - 0.5); if (!clearAt(x, z, 0.3)) continue; placed++;
    const s = rnd(0.45, 0.95); for (let q = 0; q < 2; q++) addStatic(qa.clone(), grassMat, _m4.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, q * 1.57 + rnd(0, 3), 0)), new THREE.Vector3(s * 1.2, s, 1)));
  }
  for (let k = 0; k < 120; k++) { const a = rnd(0, 6.28), r = rnd(36, 60), x = Math.cos(a) * r * 1.1, z = Math.sin(a) * r * 0.85, s = rnd(0.6, 1.3); for (let q = 0; q < 2; q++) addStatic(qa.clone(), grassMat, _m4.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, q * 1.57 + a, 0)), new THREE.Vector3(s * 1.3, s, 1))); }
}
function rock(x, z, r) { const g = new THREE.IcosahedronGeometry(r, 1); const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pa, i); v.multiplyScalar(1 + (Math.sin(v.x * 7 + x) * Math.cos(v.z * 5 + z)) * 0.18); v.y *= 0.7; pa.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); addStatic(g, MAT.rock, _m4.makeTranslation(x, r * 0.25, z)); }
for (let k = 0; k < 26; k++) { const side = k % 4, t = rnd(-1, 1); const x = side < 2 ? t * AX : (side === 2 ? -1 : 1) * (AX + 2.2), z = side < 2 ? (side ? -1 : 1) * (AZ + 2.2) : t * AZ; rock(x, z, rnd(0.5, 1.2)); }
for (let k = 0; k < 18; k++) { const a = rnd(0, 6.28), r = rnd(55, 68); rock(Math.cos(a) * r * 1.1, Math.sin(a) * r * 0.85, rnd(0.8, 2.2)); }
// distant islands
for (const [x, z, r, h] of [[-220, -160, 50, 30], [260, 120, 70, 45], [40, -300, 60, 25], [-160, 260, 40, 20]]) { const isl = new THREE.Mesh(new THREE.ConeGeometry(r, h, 16), new THREE.MeshStandardMaterial({ color: 0x3f7a4a, roughness: 1 })); isl.position.set(x, h / 2 - 2, z); scene.add(isl); }
finalizeStatics();

const SPAWNS = [[-5, 0, -21], [5, 0, 21], [-26, 0, -20], [26, 0, 20], [-27, 0, 8], [27, 0, -8], [-5, 0, -14], [5, 0, 14], [-8, F2, -16], [8, F2, 16], [-2, ROOF, -12], [2, ROOF, 12], [18, 0, -14], [-18, 0, 14], [-12, 0, -20], [12, 0, 20], [-28, 0, -13], [28, 0, 13], [-20, 0, 0.5], [20, 0, -0.5]];
const BOT_POINTS = [[-20, -2], [-10, 2.5], [0, -2.5], [10, 2.5], [20, -2.5], [-25, 8], [25, -8], [-5, -11], [5, 11], [-12, -18], [12, 18], [-24, -18], [24, 18], [-18, 12], [18, -12], [-2, -6.5], [2, 6.5], [-28, -1], [28, 1]];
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
const CNM = { normalMap: TP.paint.normalMap, normalScale: new THREE.Vector2(0.7, 0.7) };
const CAMO_MATS = [
  new THREE.MeshStandardMaterial({ color: 0x3b4038, roughness: 0.5, metalness: 0.35, ...CNM }),
  new THREE.MeshStandardMaterial({ map: tigerTex, roughness: 0.38, metalness: 0.35, ...CNM }),
  new THREE.MeshStandardMaterial({ map: boltTex, emissive: 0xffffff, emissiveMap: boltTex, emissiveIntensity: 1.3, roughness: 0.45, metalness: 0.15, ...CNM }),
  new THREE.MeshStandardMaterial({ map: voidTex, emissive: 0xffffff, emissiveMap: voidTex, emissiveIntensity: 1.0, roughness: 0.3, metalness: 0.25, ...CNM }),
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
  // zombies-only arsenal (original designs)
  knife:  { name: 'TRENCH KNIFE', cat: 'MELEE', model: 'knife', mag: 1, rate: 0.55, dmg: { head: 180, body: 150, legs: 150 }, hip: 0, ads: 0, readyT: 0, reload: 0, zoom: 70, auto: false, range: 2.4, melee: true, snd: 0, desc: 'Close and personal.' },
  popper: { name: 'PLASMA POPPER', cat: 'WONDER', model: 'popper', mag: 20, rate: 0.28, dmg: { head: 900, body: 700, legs: 600 }, hip: 0.01, ads: 0.004, readyT: 0.05, reload: 2.0, zoom: 62, auto: false, range: 200, proj: true, reserve: 160, snd: 0, desc: 'Green plasma rings that pop on impact.' },
  gale:   { name: 'GALE CANNON', cat: 'WONDER', model: 'gale', mag: 2, rate: 1.1, dmg: { head: 99999, body: 99999, legs: 99999 }, hip: 0, ads: 0, readyT: 0.05, reload: 2.6, zoom: 66, auto: false, range: 14, blast: true, reserve: 12, snd: 1, desc: 'A hurricane in a barrel.' },
  coil:   { name: 'COILGUN', cat: 'WONDER', model: 'coil', mag: 15, rate: 0.32, dmg: { head: 1400, body: 1000, legs: 800 }, hip: 0.012, ads: 0.003, readyT: 0.08, reload: 2.2, zoom: 45, auto: false, range: 260, coil: true, reserve: 75, snd: 1, desc: 'Electric slugs that burst and chain.' },
};
const WONDER = ['popper', 'gale', 'coil'];
const CLASS_IDS = ['kestrel', 'hawk', 'stitcher', 'ranger', 'wasp', 'vandal', 'hornet', 'brick'];


// ================= gun models: beveled silhouettes, lathed barrels, PBR finishes (all original designs) =================
const M = (c, r = 0.5, m = 0.3, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });
const GM = {
  metal: M(0x2b2d31, 0.62, 0.8, { map: TP.metal.map, normalMap: TP.metal.normalMap, roughnessMap: TP.metal.roughnessMap, normalScale: new THREE.Vector2(0.6, 0.6) }),
  park: M(0x323438, 0.85, 0.5, { map: TP.metal.map, normalMap: TP.polymer.normalMap, roughnessMap: TP.polymer.roughnessMap, normalScale: new THREE.Vector2(0.6, 0.6) }),
  poly: M(0x8e8f92, 0.8, 0.05, { map: TP.polymer.map, normalMap: TP.polymer.normalMap, roughnessMap: TP.polymer.roughnessMap, normalScale: new THREE.Vector2(1, 1) }),
  hglass: new THREE.MeshStandardMaterial({ color: 0x9fe8d0, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }), // reflex sight window: see-through with a faint coating tint
  glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, // coated optic: dark core, violet-green rim like real lens coatings
    map: canvasTex(64, 64, (x, w) => { const g = x.createRadialGradient(w * 0.42, w * 0.4, 1, w / 2, w / 2, w / 2); g.addColorStop(0, '#2a3a40'); g.addColorStop(0.45, '#0b1418'); g.addColorStop(0.78, '#3b1d5a'); g.addColorStop(0.92, '#2f6a4a'); g.addColorStop(1, '#111'); x.fillStyle = g; x.fillRect(0, 0, w, w); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(w * 0.36, w * 0.32, w * 0.12, w * 0.06, -0.6, 0, 7); x.fill(); }, false),
    emissive: 0x0d1a22, emissiveIntensity: 0.4 }),
  brass: M(0xd6a640, 0.28, 0.95),
  chrome: M(0xe8eaf0, 0.5, 1.0, { map: TP.brushed.map, normalMap: TP.brushed.normalMap, roughnessMap: TP.brushed.roughnessMap, normalScale: new THREE.Vector2(0.3, 0.3) }),
  wood: std(TP.wood, { roughness: 0.5, color: 0xb07040 }),
  red: M(0xff3b4f, 0.35, 0.2, { emissive: 0xff2040, emissiveIntensity: 0.6 }),
  dot: new THREE.MeshBasicMaterial({ color: 0xff3030 }),
  dark: M(0x08090a, 0.55, 0.5),
  glowG: new THREE.MeshStandardMaterial({ color: 0x9dff7a, emissive: 0x4dff3a, emissiveIntensity: 2.2, roughness: 0.3 }),
  glowB: new THREE.MeshStandardMaterial({ color: 0x9fe6ff, emissive: 0x3ab8ff, emissiveIntensity: 2.4, roughness: 0.3 }),
  copper: M(0xc46a3a, 0.35, 0.95),
};
wearify(GM.metal, 1); wearify(GM.park, 0.8); wearify(GM.poly, 0.25, 0x5a5a58);
// photoreal finishes: dark anodized metal, black polymer, and procedural edge wear where bevels catch (fwidth of the surface normal)
function wearify(m, wear = 1, bare = 0x9a9a96) {
  const bc = new THREE.Color(bare);
  m.onBeforeCompile = sh => {
    sh.uniforms.uWear = { value: wear }; sh.uniforms.uBare = { value: bc };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWear; uniform vec3 uBare;')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
float edgeW = smoothstep(0.012, 0.07, length(fwidth(vNormal))) * uWear;
float grit = fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
edgeW *= 0.65 + 0.35 * grit;
diffuseColor.rgb = mix(diffuseColor.rgb, uBare, edgeW);
metalnessFactor = mix(metalnessFactor, 1.0, edgeW); roughnessFactor = mix(roughnessFactor, 0.32, edgeW);`);
  };
  m.customProgramCacheKey = () => 'wear' + wear;
  return m;
}
// side-profile helper: points are [z, y] in gun space (-z is forward); extruded across x and beveled
function prof(pts, width, o = {}) {
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) { const p = pts[i]; if (p.length === 4) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]); else sh.lineTo(p[0], p[1]); }
  sh.closePath();
  for (const hole of o.holes || []) { const h = new THREE.Path(); h.moveTo(hole[0][0], hole[0][1]); for (let i = 1; i < hole.length; i++) { const p = hole[i]; if (p.length === 4) h.quadraticCurveTo(p[0], p[1], p[2], p[3]); else h.lineTo(p[0], p[1]); } h.closePath(); sh.holes.push(h); }
  const bv = o.bevel ?? Math.min(0.012, width * 0.22);
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.001, width - bv * 2), bevelEnabled: true, bevelThickness: bv, bevelSize: bv * 0.8, bevelSegments: HIQ ? 3 : 2, curveSegments: HIQ ? 10 : 6 });
  g.translate(0, 0, -(width - bv * 2) / 2); g.rotateY(-Math.PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 3);
  return g;
}
const tube = (r1, r2, len, seg = 20) => new THREE.CylinderGeometry(r1, r2, len, seg).rotateX(Math.PI / 2); // along z
function lathe(pairs, seg = 24) { // pairs [radius, z] from back to front -> along z
  const g = new THREE.LatheGeometry(pairs.map(([r, z]) => new THREE.Vector2(r, z)), seg); g.rotateX(-Math.PI / 2); return g;
}
const rbox = (w, h, d, r = 0.008) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
// each weapon has its own factory finish (camos replace it on a kill streak)
const FINISH = { kestrel: 0x4a5139, hawk: 0x857456, stitcher: 0x7f6d52, ranger: 0x2a2c2f, wasp: 0x2c2e31, vandal: 0x3d4044, hornet: 0x8f959e, brick: 0x9aa0a8, rocket: 0x4f5638 }; // real-world finishes: OD green, flat dark earth, black, gunmetal
const finishMats = {};
function finishMat(id) { if (finishMats[id]) return finishMats[id]; return finishMats[id] = new THREE.MeshStandardMaterial({ color: FINISH[id] ?? 0x3b4038, map: id === 'brick' || id === 'hornet' ? TP.brushed.map : TP.paint.map, roughness: id === 'brick' ? 0.45 : 0.9, roughnessMap: TP.paint.roughnessMap, metalness: id === 'brick' || id === 'hornet' ? 0.85 : 0.25, ...CNM }), wearify(finishMats[id], id === 'brick' || id === 'hornet' ? 0.5 : 0.9, 0x8f8f8a); }
function holo(b, z, y) { // open box-frame holographic sight
  b.add('park', rbox(0.05, 0.022, 0.09, 0.006), 0, y + 0.011, z);
  for (const sx of [-1, 1]) b.add('park', rbox(0.008, 0.06, 0.07, 0.003), sx * 0.024, y + 0.05, z - 0.005);
  b.add('park', rbox(0.056, 0.01, 0.075, 0.003), 0, y + 0.083, z - 0.005);
  b.add('hglass', new THREE.PlaneGeometry(0.04, 0.05), 0, y + 0.052, z - 0.03); b.add('dot', new THREE.RingGeometry(0.006, 0.008, 16), 0, y + 0.052, z - 0.029);
}
function GB() { // gun builder: geometry is merged per finish (few draw calls)
  const parts = {};
  const e = new THREE.Euler(), q = new THREE.Quaternion(), mtx = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  const add = (k, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    geo = geo.index ? geo.toNonIndexed() : geo;
    for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a);
    q.setFromEuler(e.set(rx, ry, rz)); geo.applyMatrix4(mtx.compose(v.set(x, y, z), q, one));
    (parts[k] = parts[k] || []).push(geo);
  };
  let base = CAMO_MATS[0];
  const build = (m) => { base = m || base;
    const g = new THREE.Group(), camo = [];
    for (const k in parts) {
      const mesh = new THREE.Mesh(mergeGeometries(parts[k], false), k === 'furn' ? base : k === 'mag' ? GM.park : GM[k]);
      mesh.castShadow = true; g.add(mesh); if (k === 'furn') camo.push(mesh); if (k === 'mag') g.userData.mag = mesh;
    }
    g.userData.camo = camo; g.userData.level = 0; g.userData.base = base; return g;
  };
  return { add, build };
}
function rail(b, z0, z1, y, k = 'park') { b.add(k, rbox(0.03, 0.012, z1 - z0, 0.003), 0, y, (z0 + z1) / 2); for (let z = z0 + 0.01; z < z1 - 0.005; z += 0.022) b.add(k, new THREE.BoxGeometry(0.034, 0.008, 0.01), 0, y + 0.009, z); }
function redDot(b, z, y) { b.add('park', rbox(0.04, 0.025, 0.05, 0.006), 0, y + 0.012, z); b.add('metal', tube(0.026, 0.026, 0.07, 18), 0, y + 0.05, z); b.add('hglass', new THREE.CircleGeometry(0.021, 18), 0, y + 0.05, z + 0.036); b.add('dot', new THREE.CircleGeometry(0.003, 8), 0, y + 0.05, z + 0.0365); }
function scope(b, z, y, big) { // lathed riflescope: eyepiece, tube, turrets, objective bell
  const s = big ? 1.2 : 1;
  b.add('metal', lathe([[0.001, 0.2 * s], [0.034 * s, 0.2 * s], [0.036 * s, 0.13 * s], [0.024 * s, 0.1 * s], [0.022 * s, -0.09 * s], [0.026 * s, -0.12 * s], [0.046 * s, -0.2 * s], [0.048 * s, -0.27 * s], [0.04 * s, -0.275 * s], [0.001, -0.275 * s]], HIQ ? 28 : 16), 0, y, z);
  b.add('metal', tube(0.016, 0.016, 0.03, 14), 0, y + 0.028 * s, z, Math.PI / 2); b.add('metal', tube(0.016, 0.016, 0.03, 14), 0.028 * s, y, z, 0, Math.PI / 2);
  b.add('glass', new THREE.CircleGeometry(0.038 * s, 20), 0, y, z - 0.276 * s, Math.PI); b.add('glass', new THREE.CircleGeometry(0.028 * s, 18), 0, y, z + 0.201 * s);
  for (const dz of [-0.06, 0.07]) { b.add('park', tube(0.03 * s, 0.03 * s, 0.022, 16), 0, y, z + dz); b.add('park', rbox(0.03, 0.04, 0.022, 0.004), 0, y - 0.035 * s, z + dz); }
}
function muzzleBrake(b, z, y, r) { b.add('metal', lathe([[r * 0.6, 0], [r * 1.6, 0], [r * 1.7, -0.02], [r * 1.7, -0.07], [r * 1.4, -0.08], [r * 0.6, -0.08]], 16), 0, y, z); for (let i = 0; i < 3; i++) b.add('poly', rbox(r * 3.5, 0.006, 0.008, 0.002), 0, y, z - 0.025 - i * 0.017); }
function makeGun(id) {
  const b = GB(), kind = WEAPONS[id].model, A = b.add;
  if (kind === 'ar' || kind === 'ar2') {
    const L = kind === 'ar2' ? 1.1 : 1, heavy = kind === 'ar2';
    // upper receiver with forward assist hump and ejection port
    A('furn', prof([[0.2, 0], [0.2, 0.075], [0.16, 0.088], [-0.25, 0.088], [-0.27, 0.07], [-0.27, 0]], 0.078));
    A('poly', rbox(0.004, 0.03, 0.1, 0.002), 0.041, 0.045, -0.02); A('brass', tube(0.008, 0.008, 0.03, 8), 0.036, 0.045, -0.01);
    A('park', tube(0.012, 0.012, 0.04, 10), 0.045, 0.06, 0.13);
    // lower receiver: magwell + trigger guard (cut out)
    A('furn', prof([[0.19, 0], [0.19, -0.045], [0.08, -0.06], [0.06, -0.11], [0.06, -0.12], [-0.06, -0.12], [-0.065, -0.06], [-0.07, -0.115], [-0.19, -0.115], [-0.2, -0.04], [-0.24, -0.02], [-0.24, 0]], 0.07, { holes: [[[0.045, -0.07], [0.045, -0.105], [-0.045, -0.105], [-0.05, -0.07]]] }));
    A('metal', rbox(0.008, 0.035, 0.01, 0.003), 0, -0.08, 0.0, 0.3);
    // pistol grip with finger swell
    A('poly', prof([[0.05, -0.05], [0.12, -0.05], [0.19, -0.22], [0.185, -0.245], [0.11, -0.25], [0.095, -0.2], [0.08, -0.17, 0.085, -0.13], [0.04, -0.08]], 0.062));
    // magazine: curved for the Stitcher, straight and thick for the Ranger
    if (!heavy) A('mag', prof([[-0.075, -0.11], [-0.08, -0.25, -0.15, -0.36], [-0.24, -0.33], [-0.18, -0.22, -0.18, -0.11]], 0.058));
    else A('mag', prof([[-0.075, -0.11], [-0.09, -0.3], [-0.2, -0.3], [-0.185, -0.11]], 0.066));
    // handguard: octagonal tube with vent slots and rails
    const hg0 = -0.27, hg1 = -0.62 * L;
    A('park', tube(0.046, 0.046, hg0 - hg1, 8), 0, 0.035, (hg0 + hg1) / 2, 0, 0, Math.PI / 8); // two-tone: black handguard on a coloured receiver
    for (let z = hg0 - 0.05; z > hg1 + 0.03; z -= 0.06) for (const sx of [-1, 1]) A('poly', rbox(0.006, 0.014, 0.035, 0.003), sx * 0.045, 0.035, z);
    rail(b, -0.25, 0.18, 0.094); rail(b, hg1 + 0.02, hg0, 0.088);
    // barrel, gas block, muzzle device
    A('metal', tube(0.013, 0.013, 0.36 * L, 14), 0, 0.035, hg1 - 0.16 * L);
    A('park', rbox(0.04, 0.05, 0.04, 0.006), 0, 0.05, hg1 - 0.03);
    muzzleBrake(b, hg1 - 0.34 * L, 0.035, 0.014);
    // buffer tube + stock
    A('park', tube(0.022, 0.022, 0.26, 16), 0, 0.035, 0.32);
    if (!heavy) A('furn', prof([[0.28, 0.07], [0.55, 0.075], [0.57, 0.06], [0.58, -0.11], [0.55, -0.12], [0.5, -0.11], [0.44, -0.02], [0.28, 0.0]], 0.065, { holes: [[[0.36, 0.04], [0.5, 0.045], [0.46, -0.005]]] }));
    else A('furn', prof([[0.26, 0.075], [0.6, 0.08], [0.62, 0.06], [0.62, -0.13], [0.58, -0.14], [0.5, -0.07], [0.26, -0.01]], 0.07));
    A('poly', rbox(0.072, 0.21, 0.025, 0.01), 0, -0.03, heavy ? 0.625 : 0.585);
    A('metal', rbox(0.05, 0.012, 0.03, 0.004), 0, 0.09, 0.2);
    // realism details: ejection port + dust cover hinge, takedown pins, selector, bolt catch, mag release, BUIS, sling loop, handguard screws
    A('dark', rbox(0.004, 0.024, 0.075, 0.002), 0.0415, 0.05, 0.03); A('metal', tube(0.003, 0.003, 0.08, 6), 0.042, 0.036, 0.03);
    for (const pz of [0.17, -0.2]) A('metal', tube(0.0065, 0.0065, 0.074, 10), 0, -0.02, pz, 0, Math.PI / 2);
    A('metal', rbox(0.005, 0.009, 0.028, 0.002), 0.037, -0.028, 0.075, 0.4); A('metal', rbox(0.005, 0.03, 0.012, 0.002), -0.037, -0.04, -0.06);
    A('metal', tube(0.008, 0.008, 0.008, 10), 0.036, -0.06, -0.06, 0, Math.PI / 2);
    for (let z = hg0 - 0.08; z > hg1 + 0.05; z -= 0.12) for (const sx of [-1, 1]) A('metal', tube(0.004, 0.004, 0.004, 8), sx * 0.046, 0.06, z, 0, Math.PI / 2);
    A('metal', new THREE.TorusGeometry(0.016, 0.004, 6, 14), 0, -0.07, heavy ? 0.55 : 0.5, 0, Math.PI / 2);
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) A('mag', rbox(0.004, 0.11, 0.008, 0.002), sx * (heavy ? 0.034 : 0.03), -0.2, -0.12 - i * 0.022);
    if (heavy) { holo(b, -0.04, 0.1); A('park', rbox(0.03, 0.06, 0.02, 0.004), 0, 0.12, -0.12); A('park', rbox(0.03, 0.06, 0.02, 0.004), 0, 0.12, 0.05); A('poly', rbox(0.03, 0.1, 0.035, 0.012), 0, -0.04, -0.5, 0.15); }
    else redDot(b, -0.06, 0.1);
  } else if (kind === 'smg' || kind === 'smg2') {
    const sup = kind === 'smg2';
    // tubular upper receiver with end cap + polymer lower housing (instead of one flat slab)
    A('furn', tube(0.034, 0.034, 0.42, HIQ ? 24 : 16), 0, 0.052, -0.03); A('park', tube(0.036, 0.034, 0.02, 20), 0, 0.052, 0.185); A('park', tube(0.034, 0.03, 0.02, 20), 0, 0.052, -0.245);
    A('poly', prof([[0.17, 0.03], [0.17, -0.02], [0.12, -0.045], [-0.05, -0.05], [-0.2, -0.035], [-0.23, 0.02]], 0.064));
    A('metal', tube(0.005, 0.005, 0.05, 8), -0.04, 0.07, -0.16, 0, Math.PI / 2); A('poly', new THREE.SphereGeometry(0.01, 10, 8), -0.068, 0.07, -0.16); // cocking handle
    A('poly', prof([[0.02, -0.04], [0.09, -0.04], [0.15, -0.2], [0.145, -0.225], [0.08, -0.23], [0.065, -0.18], [0.04, -0.12], [0.0, -0.06]], 0.058));
    A('poly', prof([[0.05, -0.045], [0.05, -0.1], [-0.04, -0.1], [-0.05, -0.045]], 0.05, { holes: [[[0.035, -0.055], [0.035, -0.088], [-0.03, -0.088], [-0.035, -0.055]]] }));
    A('mag', prof([[-0.06, -0.045], [-0.07, -0.31], [-0.14, -0.31], [-0.13, -0.045]], 0.05));
    A('metal', rbox(0.012, 0.02, 0.07, 0.004), 0.04, 0.06, -0.08);
    rail(b, -0.2, 0.14, 0.096);
    A('dark', rbox(0.004, 0.025, 0.07, 0.002), 0.036, 0.05, 0.03); A('metal', tube(0.006, 0.006, 0.065, 10), 0, -0.02, 0.12, 0, Math.PI / 2); A('metal', tube(0.006, 0.006, 0.065, 10), 0, -0.02, -0.14, 0, Math.PI / 2);
    A('metal', rbox(0.005, 0.009, 0.026, 0.002), 0.033, -0.02, 0.06, 0.4);
    for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) A('mag', rbox(0.004, 0.18, 0.007, 0.002), sx * 0.026, -0.18, -0.075 - i * 0.012);
    if (sup) { A('metal', lathe([[0.001, -0.25], [0.034, -0.25], [0.038, -0.27], [0.038, -0.5], [0.03, -0.52], [0.012, -0.525], [0.001, -0.525]], 22), 0, 0.03, 0); A('poly', prof([[-0.14, -0.05], [-0.14, -0.17], [-0.2, -0.17], [-0.2, -0.05]], 0.04)); }
    else { A('metal', tube(0.013, 0.013, 0.12, 12), 0, 0.03, -0.3); A('metal', tube(0.02, 0.02, 0.03, 12), 0, 0.03, -0.36); A('metal', rbox(0.012, 0.04, 0.012, 0.003), 0, 0.12, -0.2); }
    redDot(b, -0.03, 0.1);
    // folding wire stock
    for (const sx of [-1, 1]) A('metal', tube(0.007, 0.007, 0.3, 8), sx * 0.025, sx > 0 ? 0.03 : -0.02, 0.35);
    A('poly', rbox(0.06, 0.14, 0.025, 0.008), 0, 0.0, 0.5);
  } else if (kind === 'pistol') {
    // slide with rear serrations, frame with cut-out trigger guard, textured grip
    A('furn', prof([[0.08, 0.02], [0.08, 0.075], [0.06, 0.085], [-0.18, 0.085], [-0.2, 0.07], [-0.2, 0.02]], 0.05));
    for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) A('poly', new THREE.BoxGeometry(0.004, 0.04, 0.004), sx * 0.026, 0.055, 0.06 - i * 0.008);
    A('poly', rbox(0.006, 0.012, 0.04, 0.002), 0.026, 0.06, -0.06);
    A('poly', prof([[0.07, 0.02], [0.07, -0.01], [0.02, -0.02], [-0.06, -0.025], [-0.18, -0.02], [-0.19, 0.02]], 0.046, { holes: [[[0.01, -0.025], [-0.055, -0.03], [-0.06, -0.06], [0.0, -0.065]]] }));
    A('poly', prof([[0.01, -0.02], [-0.06, -0.025], [-0.065, -0.07], [0.0, -0.075]], 0.044, { holes: [[[0.0, -0.03], [-0.05, -0.033], [-0.055, -0.062], [-0.005, -0.065]]] }));
    A('poly', prof([[0.02, -0.01], [0.075, -0.01], [0.11, -0.18], [0.1, -0.2], [0.04, -0.2], [0.03, -0.14], [0.0, -0.05]], 0.05));
    A('mag', prof([[0.03, -0.03], [0.068, -0.03], [0.098, -0.19], [0.058, -0.19]], 0.03)); A('mag', rbox(0.05, 0.016, 0.06, 0.005), 0, -0.2, 0.075, 0.38);
    A('dark', rbox(0.004, 0.022, 0.05, 0.002), 0.0255, 0.065, -0.03); A('dark', rbox(0.026, 0.003, 0.05, 0.001), 0.008, 0.0865, -0.03); // ejection port
    rail(b, -0.175, -0.07, -0.033, 'poly'); A('metal', rbox(0.004, 0.008, 0.02, 0.002), 0.024, 0.0, -0.05); A('metal', tube(0.004, 0.004, 0.05, 8), 0, 0.005, 0.03, 0, Math.PI / 2);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) for (const sx of [-1, 1]) A('poly', new THREE.BoxGeometry(0.003, 0.006, 0.006), sx * 0.026, -0.05 - i * 0.018, 0.05 + j * 0.012 + i * 0.004); // grip stippling
    A('metal', tube(0.01, 0.01, 0.03, 10), 0, 0.055, -0.205); A('metal', rbox(0.012, 0.016, 0.01, 0.003), 0, 0.093, -0.17); A('metal', rbox(0.02, 0.016, 0.012, 0.003), 0, 0.093, 0.065);
  } else if (kind === 'revolver') {
    A('chrome', tube(0.022, 0.022, 0.3, 16), 0, 0.045, -0.24); A('chrome', rbox(0.026, 0.025, 0.3, 0.006), 0, 0.068, -0.24);
    A('chrome', rbox(0.012, 0.025, 0.02, 0.004), 0, 0.09, -0.38);
    A('furn', tube(0.058, 0.058, 0.11, 6), 0, 0.03, -0.035, 0, 0, Math.PI / 6);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; A('poly', tube(0.012, 0.012, 0.112, 8), Math.cos(a) * 0.05, 0.03 + Math.sin(a) * 0.05, -0.035); }
    A('chrome', prof([[0.06, 0.08], [0.1, 0.06], [0.11, -0.02], [0.04, -0.04], [-0.1, -0.03], [-0.1, 0.02], [0.02, 0.02], [0.02, 0.08]], 0.05, { holes: [[[0.03, -0.035], [-0.05, -0.03], [-0.05, -0.08], [0.01, -0.085]].reverse()] }));
    A('chrome', prof([[0.035, -0.03], [-0.06, -0.03], [-0.065, -0.09], [0.02, -0.095]], 0.04, { holes: [[[0.02, -0.04], [-0.045, -0.04], [-0.05, -0.08], [0.01, -0.083]]] }));
    A('wood', prof([[0.06, -0.01], [0.11, -0.01], [0.16, -0.12, 0.13, -0.21], [0.07, -0.22], [0.05, -0.15, 0.03, -0.04]], 0.056));
    A('chrome', rbox(0.016, 0.03, 0.03, 0.004), 0, 0.1, 0.1, 0.4);
    A('chrome', tube(0.006, 0.006, 0.2, 10), 0, 0.012, -0.19); A('chrome', tube(0.008, 0.008, 0.015, 10), 0, 0.012, -0.29); // ejector rod + tip
    A('dark', tube(0.009, 0.009, 0.004, 12), 0, 0.045, -0.392); A('chrome', rbox(0.008, 0.015, 0.012, 0.002), 0.032, 0.005, -0.035); // muzzle bore, cylinder release
  } else if (kind === 'knife') {
    A('chrome', prof([[0.0, 0.0], [-0.24, 0.006], [-0.3, 0.03, -0.27, 0.04], [-0.12, 0.035], [0.0, 0.028]], 0.008, { bevel: 0.003 }), 0, 0.0, 0);
    A('metal', rbox(0.05, 0.06, 0.018, 0.006), 0, 0.012, 0.01); A('poly', prof([[0.02, -0.005], [0.14, -0.01], [0.15, 0.03], [0.02, 0.04]], 0.034), 0, -0.002, 0);
    for (let i = 0; i < 4; i++) A('metal', tube(0.004, 0.004, 0.036, 6), 0, 0.016, 0.04 + i * 0.028, 0, Math.PI / 2);
  } else if (kind === 'popper') { // retro plasma blaster: bulb chamber, cooling fins, glowing emitter
    A('furn', lathe([[0.001, 0.12], [0.05, 0.12], [0.07, 0.06], [0.075, -0.02], [0.05, -0.08], [0.03, -0.12], [0.03, -0.2], [0.04, -0.22], [0.04, -0.25], [0.001, -0.25]], HIQ ? 28 : 18), 0, 0.03, 0);
    for (let i = 0; i < 3; i++) A('metal', new THREE.TorusGeometry(0.045 - i * 0.006, 0.008, 8, 22), 0, 0.03, -0.1 - i * 0.04);
    A('glowG', new THREE.SphereGeometry(0.03, 16, 12), 0, 0.03, -0.26); A('glowG', tube(0.02, 0.02, 0.16, 14), 0, 0.03, 0.0);
    A('poly', prof([[0.04, -0.02], [0.1, -0.02], [0.14, -0.17], [0.09, -0.18], [0.05, -0.08]], 0.045)); A('metal', rbox(0.01, 0.03, 0.012, 0.003), 0, -0.05, 0.03, 0.3);
    for (let i = 0; i < 4; i++) A('metal', rbox(0.004, 0.05, 0.03, 0.002), 0, 0.09, 0.08 - i * 0.04);
  } else if (kind === 'gale') { // air-blast cannon: turbine bell, twin pressure tanks, ribbed barrel
    A('furn', lathe([[0.001, 0.25], [0.06, 0.25], [0.07, 0.1], [0.06, -0.15], [0.09, -0.3], [0.16, -0.42], [0.17, -0.46], [0.15, -0.46], [0.08, -0.33], [0.001, -0.33]], HIQ ? 30 : 20), 0, 0.04, 0);
    for (let i = 0; i < 5; i++) A('metal', new THREE.TorusGeometry(0.066, 0.01, 8, 24), 0, 0.04, -0.12 + i * 0.05);
    for (const sx of [-1, 1]) { A('brass', tube(0.032, 0.032, 0.3, 16), sx * 0.09, 0.02, 0.05); A('metal', tube(0.034, 0.034, 0.02, 16), sx * 0.09, 0.02, -0.1); }
    A('glowB', new THREE.TorusGeometry(0.12, 0.012, 8, 30), 0, 0.04, -0.42); A('poly', prof([[0.05, -0.03], [0.12, -0.03], [0.16, -0.2], [0.1, -0.21], [0.07, -0.1]], 0.05));
  } else if (kind === 'coil') { // coil rifle: copper rings along a rail, capacitor pack, glowing core
    A('furn', prof([[0.25, 0.0], [0.25, 0.08], [-0.15, 0.08], [-0.18, 0.04], [-0.18, -0.03], [0.1, -0.04], [0.25, -0.02]], 0.07));
    A('metal', rbox(0.03, 0.03, 0.55, 0.008), 0, 0.03, -0.43); A('glowB', tube(0.008, 0.008, 0.56, 10), 0, 0.055, -0.43);
    for (let i = 0; i < 9; i++) A('copper', new THREE.TorusGeometry(0.038, 0.011, 8, 22), 0, 0.04, -0.2 - i * 0.055);
    A('poly', prof([[0.06, -0.03], [0.12, -0.03], [0.17, -0.2], [0.11, -0.21], [0.08, -0.1]], 0.055)); A('park', rbox(0.06, 0.12, 0.08, 0.01), 0, -0.06, -0.05);
    A('glowB', rbox(0.02, 0.05, 0.05, 0.006), 0.035, -0.04, -0.05); scope(b, 0.02, 0.14, false);
    A('furn', prof([[0.25, 0.07], [0.5, 0.06], [0.52, -0.12], [0.46, -0.13], [0.3, -0.02]], 0.06));
  } else if (kind === 'rocket') {
    A('furn', lathe([[0.001, 0.52], [0.1, 0.52], [0.11, 0.47], [0.088, 0.42], [0.085, -0.55], [0.1, -0.6], [0.104, -0.68], [0.001, -0.68]], HIQ ? 28 : 18), 0, 0.03, 0);
    A('red', lathe([[0.001, -0.62], [0.07, -0.62], [0.075, -0.68], [0.06, -0.76], [0.02, -0.85], [0.001, -0.86]], 18), 0, 0.03, -0.02);
    for (const z of [-0.3, 0.2]) A('metal', tube(0.095, 0.095, 0.03, 20), 0, 0.03, z);
    A('poly', prof([[0.02, -0.07], [0.08, -0.07], [0.12, -0.22], [0.06, -0.23], [0.0, -0.1]], 0.05));
    A('poly', prof([[-0.3, -0.07], [-0.25, -0.07], [-0.23, -0.2], [-0.29, -0.21]], 0.045));
    A('park', rbox(0.06, 0.08, 0.12, 0.01), -0.11, 0.1, -0.1); A('glass', new THREE.CircleGeometry(0.025, 14), -0.11, 0.105, -0.161, Math.PI);
  } else { // bolt-action snipers
    const big = kind === 'sniper2';
    // receiver (round action) + bolt
    A('metal', tube(0.034, 0.034, 0.34, 18), 0, 0.03, -0.02);
    A('metal', tube(0.012, 0.012, 0.1, 8), 0.07, 0.035, 0.1, 0, Math.PI / 2); A('poly', new THREE.SphereGeometry(0.02, 14, 10), 0.12, 0.03, 0.1); A('dark', rbox(0.004, 0.028, 0.09, 0.002), 0.034, 0.045, -0.01); // bolt knob, ejection port
    // barrel: fluted, tapered, with brake
    const bl = big ? 0.82 : 0.75, r0 = big ? 0.026 : 0.021;
    A('metal', tube(r0 * 0.78, r0, bl, 16), 0, 0.03, -0.19 - bl / 2);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; A('park', new THREE.BoxGeometry(0.005, 0.005, bl * 0.55), Math.cos(a) * r0 * 0.92, 0.03 + Math.sin(a) * r0 * 0.92, -0.35 - bl * 0.27); }
    muzzleBrake(b, -0.19 - bl, 0.03, r0 * (big ? 1.1 : 0.9));
    if (!big) { // Kestrel: sculpted thumbhole stock in one piece
      A('furn', prof([[-0.55, 0.0], [-0.55, -0.045], [-0.2, -0.06], [0.04, -0.07], [0.1, -0.12], [0.15, -0.21], [0.22, -0.21], [0.24, -0.1], [0.34, -0.09], [0.6, -0.16], [0.64, -0.17], [0.66, 0.05], [0.62, 0.065], [0.42, 0.045], [0.25, 0.0], [0.17, 0.0]], 0.07,
        { holes: [[[0.135, -0.07], [0.215, -0.07], [0.205, -0.17], [0.16, -0.17]].reverse()] }));
      A('poly', rbox(0.075, 0.24, 0.03, 0.012), 0, -0.055, 0.665);
    } else { // Hawk: skeleton chassis stock + bipod
      A('furn', prof([[-0.62, 0.005], [-0.62, -0.05], [0.05, -0.07], [0.1, -0.13], [0.16, -0.23], [0.22, -0.23], [0.24, -0.08], [0.6, -0.09], [0.66, -0.18], [0.7, -0.18], [0.7, 0.07], [0.62, 0.075], [0.3, 0.04], [0.2, 0.005]], 0.074,
        { holes: [[[0.3, 0.0], [0.58, -0.05], [0.6, 0.04], [0.32, 0.025]].reverse(), [[-0.55, -0.015], [-0.2, -0.025], [-0.2, -0.045], [-0.55, -0.035]].reverse(), [[0.135, -0.075], [0.215, -0.075], [0.205, -0.19], [0.16, -0.19]].reverse()] }));
      A('poly', rbox(0.08, 0.27, 0.03, 0.012), 0, -0.055, 0.705);
      for (const sx of [-1, 1]) { A('metal', tube(0.009, 0.009, 0.3, 8), sx * 0.035, -0.12, -0.62, Math.PI / 2 - 0.25, 0, sx * 0.22); A('poly', new THREE.SphereGeometry(0.014, 8, 6), sx * 0.065, -0.26, -0.58); }
      A('park', rbox(0.05, 0.03, 0.05, 0.006), 0, -0.065, -0.6);
    }
    A('mag', prof([[-0.05, -0.06], [-0.06, -0.14], [-0.15, -0.14], [-0.14, -0.06]], 0.055));
    A('metal', rbox(0.006, 0.03, 0.006, 0.002), 0, -0.085, 0.165, 0.3);
    A('metal', new THREE.TorusGeometry(0.03, 0.004, 6, 18, Math.PI), 0, -0.07, 0.17, 0, Math.PI / 2, Math.PI); // trigger guard
    for (const sz of [-0.5, 0.55]) A('metal', tube(0.007, 0.007, 0.02, 8), 0, big ? -0.1 : -0.08, sz, Math.PI / 2);
    A('park', rbox(0.03, 0.05, 0.025, 0.004), 0, 0.075, -0.12); A('park', rbox(0.03, 0.05, 0.025, 0.004), 0, 0.075, 0.08);
    scope(b, -0.02, 0.135, big);
  }
  return b.build(finishMat(id));
}
function setGunCamo(g, lvl) { if (g.userData.level === lvl) return; g.userData.level = lvl; for (const m of g.userData.camo) m.material = lvl ? CAMO_MATS[lvl] : g.userData.base; }

// ================= characters: original fuzzy felt puppet people (big hinged mouths, googly eyes, yarn mullets) =================
const feltMat = (c, o = {}) => HIQ
  ? new THREE.MeshPhysicalMaterial({ color: c, map: TP.felt.map, normalMap: TP.felt.normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.95, sheen: 1, sheenColor: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.55), sheenRoughness: 0.45, ...o })
  : new THREE.MeshStandardMaterial({ color: c, map: TP.felt.map, normalMap: TP.felt.normalMap, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.95, ...o });
const TEAMCOL = [[0xe0353b, 0x8e1b20], [0x2f78e8, 0x1a4296]];
const FUR = [0xff9a3c, 0x6fcf5a, 0xb07be8, 0xffd84a, 0xff7fb0, 0x45c9c0, 0xf2b38a, 0x8fa6ff];
const NOSES = [0xff5050, 0xff8a00, 0xff4fa0, 0x9a5bff, 0x3fbf6a];
const HAIR = [0x5a3418, 0x2b1a0e, 0xd89a3c, 0x161616, 0x8a4a22, 0xf0d070, 0xe8e8e8];
function nameSprite(text, team) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.font = 'bold 34px Trebuchet MS, sans-serif'; x.textAlign = 'center'; x.lineWidth = 7; x.strokeStyle = '#000a'; x.strokeText(text, 128, 44);
  x.fillStyle = team ? '#8ec0ff' : '#ff9a9a'; x.fillText(text, 128, 44);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true })); s.scale.set(1.6, 0.4, 1); s.renderOrder = 20; return s;
}
const PUP = { white: M(0xffffff, 0.25, 0), pupil: M(0x080808, 0.15, 0), mouth: M(0x2a0508, 0.9, 0), tongue: M(0xff5a78, 0.6, 0), shoeSole: M(0xf4f1ea, 0.6, 0) };
const _sph = new THREE.SphereGeometry(1, 20, 14), _cap = new THREE.CapsuleGeometry(1, 1, 6, 14);
function yarnGeo(n, seed) { // merged strands for the mullet
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1) - 0.5) * 2.4, len = 0.22 + ((i * 37 + seed) % 7) / 60;
    const pts = [new THREE.Vector3(Math.sin(a) * 0.2, 0.02, Math.cos(a) * 0.17 + 0.03), new THREE.Vector3(Math.sin(a) * 0.22, -len * 0.45, Math.cos(a) * 0.2 + 0.06), new THREE.Vector3(Math.sin(a) * 0.2 + ((i % 3) - 1) * 0.02, -len, Math.cos(a) * 0.17 + 0.09)];
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.022, 5, false); list.push(g.index ? g.toNonIndexed() : g);
  }
  return mergeGeometries(list.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }), false);
}
// engine: collapse every rigid part of a bone into one mesh per material (≈85 draw calls per puppet down to ≈20, shadows included)
function mergeRig(groups, skip) {
  for (const grp of groups) {
    const by = new Map();
    for (const o of [...grp.children]) { if (!o.isMesh || skip.has(o) || o.isSprite) continue; if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(o); }
    for (const [mat, list] of by) {
      if (list.length < 2) continue;
      const geos = list.map(o => { o.updateMatrix(); let g = o.geometry.clone(); if (g.index) g = g.toNonIndexed(); g.applyMatrix4(o.matrix); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; });
      const mg = mergeGeometries(geos, false); if (!mg) continue;
      for (const o of list) grp.remove(o);
      const m = new THREE.Mesh(mg, mat); m.castShadow = true; grp.add(m);
    }
  }
}
function makePuppet(idx, name, opts = {}) {
  const ZB = !!opts.zombie;
  const team = idx % 2, [col, col2] = TEAMCOL[team];
  const root = new THREE.Group();
  const cloth = { map: TP.cloth.map, normalMap: TP.cloth.normalMap, roughnessMap: TP.cloth.roughnessMap };
  const fur = feltMat(ZB ? [0x8fae6a, 0x7f9a80, 0xa3a86a, 0x6f8f78][idx % 4] : FUR[idx % FUR.length]), shirt = feltMat(ZB ? [0x6b5f52, 0x5a6470, 0x7a5a4a][idx % 3] : col, cloth), shirt2 = feltMat(ZB ? 0x3a3430 : col2, cloth), pants = feltMat(ZB ? 0x3a3a34 : idx % 3 === 0 ? 0x4a6290 : idx % 3 === 1 ? 0x6a6a46 : 0x3e3e48, cloth);
  const hair = feltMat(HAIR[(idx * 3 + 1) % HAIR.length]), noseM = feltMat(NOSES[idx % NOSES.length]), shoeM = feltMat(idx % 2 ? 0xf5f5f5 : 0x2a2a2a);
  const S = (m, r, x, y, z, sx = 1, sy = 1, sz = 1, parent) => { const o = new THREE.Mesh(_sph, m); o.scale.set(r * sx, r * sy, r * sz); o.position.set(x, y, z); parent.add(o); return o; };
  const Cap = (m, r, len, parent) => { const o = new THREE.Mesh(_cap, m); o.scale.set(r, (len + 2 * r) / 3, r); parent.add(o); return o; }; // capsule of radius r, total straight length len
  // rig: hips -> spine -> (head, arms); hips -> legs
  const hips = new THREE.Group(); hips.position.y = 0.82; root.add(hips);
  S(pants, 0.2, 0, 0.02, 0, 1.15, 0.7, 0.9, hips);
  const spine = new THREE.Group(); spine.position.y = 0.06; hips.add(spine);
  const torso = S(shirt, 0.26, 0, 0.27, 0, 1.0, 1.25, 0.8, spine);
  S(shirt2, 0.27, 0, 0.08, 0, 1.0, 0.45, 0.82, spine); // waistband
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 8, 18), shirt2); collar.rotation.x = Math.PI / 2; collar.position.y = 0.58; spine.add(collar);
  const gear = new THREE.Group(); spine.add(gear);
  if (!ZB) {
  // tactical kit: plate carrier with pouches, cummerbund, shoulder straps, radio with antenna, belt rig, knee pads (original design)
  const vestC = [0x8f7d58, 0x5f6b48, 0x4a4f55][idx % 3];
  const vestM = new THREE.MeshStandardMaterial({ color: vestC, map: TP.cloth.map, normalMap: TP.cloth.normalMap, roughnessMap: TP.cloth.roughnessMap, roughness: 1 });
  const webM = new THREE.MeshStandardMaterial({ color: new THREE.Color(vestC).multiplyScalar(0.7), roughness: 1, map: TP.cloth.map });
  const blackM = PUP.kit || (PUP.kit = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.6, metalness: 0.2, map: TP.polymer.map, normalMap: TP.polymer.normalMap }));
  const G = (geo, m, x, y, z, rx = 0, parent = gear) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; parent.add(o); return o; };
  G(new RoundedBoxGeometry(0.46, 0.4, 0.09, 3, 0.035), vestM, 0, 0.31, -0.185, -0.08); G(new RoundedBoxGeometry(0.46, 0.42, 0.09, 3, 0.035), vestM, 0, 0.31, 0.185, 0.08);
  const cb = G(new THREE.CylinderGeometry(0.275, 0.27, 0.17, 22, 1, true), webM, 0, 0.2, 0); cb.scale.z = 0.82; cb.material.side = THREE.DoubleSide;
  for (const sx of [-1, 1]) { const st2 = G(new RoundedBoxGeometry(0.075, 0.05, 0.42, 2, 0.02), webM, sx * 0.15, 0.53, 0, 0); st2.rotation.z = sx * 0.1; }
  for (let k = 0; k < 3; k++) { G(new RoundedBoxGeometry(0.1, 0.13, 0.06, 2, 0.02), vestM, (k - 1) * 0.12, 0.2, -0.245); G(new RoundedBoxGeometry(0.104, 0.04, 0.065, 2, 0.015), webM, (k - 1) * 0.12, 0.26, -0.25); }
  G(new RoundedBoxGeometry(0.09, 0.17, 0.06, 2, 0.015), blackM, 0.13, 0.37, 0.25); const ant = G(new THREE.CylinderGeometry(0.006, 0.008, 0.36, 5), blackM, 0.15, 0.6, 0.26); ant.rotation.z = -0.15;
  const belt = G(new THREE.TorusGeometry(0.235, 0.028, 6, 22), webM, 0, 0.02, 0); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.85;
  G(new RoundedBoxGeometry(0.1, 0.12, 0.07, 2, 0.02), vestM, 0.2, -0.02, -0.12); G(new RoundedBoxGeometry(0.08, 0.1, 0.07, 2, 0.02), vestM, -0.21, -0.02, 0.1);
  // team patch on the plate so teams still read at a glance
  const patch = G(new RoundedBoxGeometry(0.14, 0.08, 0.012, 2, 0.01), M(col, 0.5, 0.1, { emissive: col, emissiveIntensity: 0.35 }), 0, 0.44, -0.236);
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.028, 14), M(0xffffff, 0.4, 0.3, { emissive: 0xffffff, emissiveIntensity: 0.3 })); badge.position.set(0, 0.44, -0.2435); badge.rotation.y = Math.PI; spine.add(badge);
  }
  // jetpack
  const jet = new THREE.Group(); jet.position.set(0, 0.3, 0.24); spine.add(jet); jet.visible = false;
  for (const sx of [-1, 1]) { const t = Cap(M(0xd8d8e0, 0.25, 0.85), 0.075, 0.26, jet); t.position.x = sx * 0.1; const nz = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.08, 10), M(0x333333, 0.4, 0.8)); nz.position.set(sx * 0.1, -0.24, 0); jet.add(nz); }
  const flames = new THREE.Group(); flames.position.y = -0.3; jet.add(flames);
  for (const sx of [-1, 1]) { const fl = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.4, 8), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85 })); fl.rotation.x = Math.PI; fl.position.set(sx * 0.1, -0.2, 0); flames.add(fl); }
  // neck + big puppet head
  const neck = new THREE.Group(); neck.position.y = 0.6; spine.add(neck);
  S(fur, 0.08, 0, 0.03, 0, 1, 1, 1, neck);
  const head = new THREE.Group(); head.position.y = 0.22; head.scale.setScalar(1.15); neck.add(head);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.25, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), fur); top.scale.set(1.05, 0.95, 1); head.add(top);
  S(PUP.mouth, 0.225, 0, -0.01, -0.005, 1.02, 0.6, 0.97, head); // mouth cavity
  const jaw = new THREE.Group(); jaw.position.set(0, -0.02, 0.15); head.add(jaw);
  const jawM = new THREE.Mesh(new THREE.SphereGeometry(0.24, 26, 12, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44), fur); jawM.position.set(0, 0.02, -0.15); jawM.scale.set(1.04, 0.75, 1); jaw.add(jawM);
  S(PUP.tongue, 0.11, 0, -0.03, -0.2, 1.1, 0.3, 1, jaw);
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = S(PUP.white, 0.085, sx * 0.095, 0.17, -0.175, 1, 1.1, 0.8, head);
    const p = new THREE.Mesh(_sph, ZB ? (PUP.zEye || (PUP.zEye = M(0xff2a1a, 0.3, 0, { emissive: 0xff2010, emissiveIntensity: 1.6 }))) : PUP.pupil); p.scale.setScalar(0.034); head.add(p);
    eyes.push({ c: e.position.clone(), p, ox: 0, oy: 0, vx: 0, vy: 0 });
    if (idx % 3 === 2) { const lid = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), fur); lid.position.copy(e.position); lid.rotation.x = -0.5; lid.scale.set(1.02, 1.1, 0.85); head.add(lid); }
    const brow = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.028, 0.03, 2, 0.012), hair); brow.position.set(sx * 0.1, 0.285, -0.16); brow.rotation.z = sx * -0.2; head.add(brow);
  }
  S(noseM, 0.068, 0, 0.07, -0.265, 1, 0.9, 1, head); // pom-pom nose
  if (idx % 2 === 0 && !ZB) { const hsM = PUP.kit || M(0x1d1f22, 0.6, 0.2); for (const sx of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16).rotateZ(Math.PI / 2), hsM); cup.position.set(sx * 0.26, 0.1, 0.0); head.add(cup); } const hb = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.014, 6, 24, Math.PI), hsM); hb.position.set(0, 0.1, 0); head.add(hb); const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 5), hsM); mic.rotation.set(Math.PI / 2 - 0.3, 0, 0.5); mic.position.set(-0.22, 0.03, -0.12); head.add(mic); }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.022, 8, 28), shirt); band.rotation.x = Math.PI / 2 + 0.2; band.position.set(0, 0.17, 0.01); head.add(band);
  // yarn mullet: tufty top, long in the back
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; S(hair, 0.07, Math.cos(a) * 0.1, 0.24 + (i % 2) * 0.02, Math.sin(a) * 0.1 + 0.02, 1, 0.8, 1, head); }
  S(hair, 0.09, 0, 0.27, 0, 1, 0.8, 1, head);
  const back = new THREE.Group(); back.position.set(0, 0.05, 0.02); head.add(back);
  back.add(new THREE.Mesh(yarnGeo(HIQ ? 13 : 8, idx), hair));
  // arms holding the gun (follows aim pitch); upper arm in shirt, furry forearm, mitten hands
  const arms = new THREE.Group(); arms.position.y = 0.48; spine.add(arms);
  for (const sx of [-1, 1]) S(shirt, 0.1, sx * 0.27, 0, 0, 1, 1, 1, arms);
  const limb = (from, to, r, m) => { const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to); const c = Cap(m, r, Math.max(0.01, a.distanceTo(b) - r), arms); c.position.copy(a).lerp(b, 0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); return c; };
  limb([0.27, 0, 0], [0.24, -0.2, -0.16], 0.075, shirt); limb([0.24, -0.2, -0.16], [0.12, -0.15, -0.36], 0.06, fur);
  limb([-0.27, 0, 0], [-0.17, -0.17, -0.27], 0.075, shirt); limb([-0.17, -0.17, -0.27], [0.04, -0.1, -0.58], 0.06, fur);
  for (const [hx, hy, hz] of [[0.12, -0.15, -0.38], [0.04, -0.1, -0.6]]) { S(fur, 0.07, hx, hy, hz, 1, 0.85, 1.1, arms); S(fur, 0.03, hx - 0.05, hy + 0.03, hz - 0.02, 1, 1, 1.4, arms); }
  const gunMount = new THREE.Group(); gunMount.position.set(0.1, -0.1, -0.45); gunMount.scale.setScalar(0.85); arms.add(gunMount);
  const gunCache = {}; let curGun = null, curCamo = 0;
  // legs with knees + big sneakers
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.12, -0.03, 0); hips.add(hip);
    const th = Cap(pants, 0.095, 0.24, hip); th.position.y = -0.19;
    const knee = new THREE.Group(); knee.position.y = -0.38; hip.add(knee);
    const sh = Cap(pants, 0.085, 0.22, knee); sh.position.y = -0.17;
    const kp = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.14, 0.07, 2, 0.03), PUP.kit || M(0x1d1f22, 0.6, 0.2)); kp.position.set(0, -0.03, -0.075); knee.add(kp);
    const foot = new THREE.Group(); foot.position.y = -0.33; knee.add(foot);
    const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.12, 0.32, 3, 0.055), shoeM); shoe.position.set(0, -0.0, -0.06); foot.add(shoe);
    const sole = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.04, 0.33, 2, 0.015), PUP.shoeSole); sole.position.set(0, -0.06, -0.06); foot.add(sole);
    legs.push({ hip, knee, foot });
  }
  mergeRig([hips, spine, gear, neck, head, jaw, back, arms, ...legs.flatMap(l => [l.hip, l.knee, l.foot])], new Set(eyes.map(e => e.p)));
  const tag = nameSprite(name || 'Puppet', team); tag.position.y = 2.4; root.add(tag);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitHead = new THREE.Mesh(new THREE.SphereGeometry(0.27, 8, 6), hitMat); hitHead.userData.zone = 'head'; root.add(hitHead);
  const hitBody = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.7, 0.46), hitMat); hitBody.userData.zone = 'body'; root.add(hitBody);
  const hitLegs = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.9, 0.4), hitMat); hitLegs.userData.zone = 'legs'; root.add(hitLegs);
  root.traverse(o => { if (o.isMesh && o.material !== hitMat && !o.isSprite) o.castShadow = true; });
  const st = { phase: 0, death: 0, land: 0, ck: 0, sk: 0, spk: 0, jaw: 0, talk: 0, hairV: 0, hairA: 0, kick: 0, rel: 0, lastY: 0, vy: 0 };
  const lerp = (a, b, k) => a + (b - a) * k;
  return {
    root, head, arms, tag, hitboxes: [hitHead, hitBody, hitLegs], furMat: fur, hairMat: hair, noseMat: noseM,
    // gore: hide the head (it just burst) and remember which way the shot pushed the body
    burstHead() { const p = new THREE.Vector3(); head.getWorldPosition(p); head.visible = false; st.burst = true; return p; },
    setDeathDir(dx, dz, force = 1) { st.dieA = Math.atan2(dx, -dz) + root.rotation.y; st.dieF = force; }, // fall along world (dx,dz)
    setGun(id) { if (!WEAPONS[id] || curGun === id) return; curGun = id; for (const k in gunCache) gunCache[k].visible = false; if (!gunCache[id]) { gunCache[id] = makeGun(id); gunMount.add(gunCache[id]); } gunCache[id].visible = true; setGunCamo(gunCache[id], curCamo); },
    setCamo(l) { curCamo = l; for (const k in gunCache) setGunCamo(gunCache[k], l); },
    setJet(on, thrust, t) { jet.visible = on; flames.visible = on && thrust; if (flames.visible) flames.scale.y = 0.8 + Math.sin(t * 40) * 0.25; },
    // speed m/s; o: fwd/side (-1..1), air (vertical speed, 0 on ground), dead, deadT, fired, reload, crouch, slide, sprint
    animate(dt, speed, t, o = {}) {
      const k = Math.min(1, speed / 6.5), run = Math.max(0, Math.min(1, (speed - 4) / 3.5));
      const kd = Math.min(1, dt * 10);
      st.ck = lerp(st.ck, o.crouch && !o.slide ? 1 : 0, kd); st.sk = lerp(st.sk, o.slide ? 1 : 0, Math.min(1, dt * 14)); st.spk = lerp(st.spk, o.sprint || run > 0.6 ? 1 : 0, kd);
      const turning = speed < 0.5 && Math.abs(o.turn || 0) > 1.2; // shuffle the feet when turning on the spot
      // gait phase advances with distance covered (feet never skate), longer strides when running
      st.phase += dt * (speed * 3.9 / (1 + run * 0.45) + (speed > 0.3 ? 0.6 : 0)) * (o.fwd < -0.3 ? -1 : 1) * (speed > 0.3 && !o.slide ? 1 : 0) + (turning ? dt * 7 : 0);
      const acc = (speed - (st.lastSp ?? speed)) / Math.max(dt, 1e-3); st.lastSp = speed; st.acc = lerp(st.acc || 0, Math.max(-12, Math.min(12, acc)), Math.min(1, dt * 6));
      st.flinch = Math.max(0, (st.flinch || 0) - dt * 5); if (o.hit) { st.flinch = 1; st.hitZ = (Math.random() - 0.5) * 0.5; }
      st.rt = o.reload ? (st.rt || 0) + dt : 0;
      const p = st.phase, airborne = Math.abs(o.air || 0) > 1.5;
      // hitboxes follow the stance
      const low = Math.max(st.ck * 0.55, st.sk * 0.8);
      hitHead.position.y = 1.82 - low * 0.75; hitBody.position.y = 1.25 - low * 0.5; hitBody.scale.y = 1 - low * 0.25; hitLegs.position.y = 0.45 - low * 0.12; hitLegs.scale.y = 1 - low * 0.35;
      // jaw: flaps when firing and chatters now and then (it's a puppet)
      st.talk -= dt; if (st.talk < -3 - Math.random() * 4) st.talk = 0.8;
      const jawT = o.dead ? 0.55 : o.fired ? 0.6 : st.talk > 0 ? Math.max(0, Math.sin(t * 22)) * 0.35 : 0.04;
      st.jaw = lerp(st.jaw, jawT, Math.min(1, dt * 18)); jaw.rotation.x = -st.jaw;
      // googly pupils: spring that reacts to body motion
      const ay = (o.air || 0) - st.vy; st.vy = o.air || 0;
      for (const e of eyes) {
        e.vx += (-e.ox * 120 - e.vx * 6 + (Math.random() - 0.5) * speed * 30) * dt; e.vy += (-e.oy * 120 - e.vy * 6 - ay * 3 + (o.fired ? 40 : 0)) * dt;
        e.ox = Math.max(-0.45, Math.min(0.45, e.ox + e.vx * dt)); e.oy = Math.max(-0.45, Math.min(0.45, e.oy + e.vy * dt));
        e.p.position.set(e.c.x + e.ox * 0.06, e.c.y + e.oy * 0.06 - 0.01, e.c.z - 0.06);
      }
      st.death = o.dead ? Math.min(1, st.death + dt * 1.9) : 0;
      if (!o.dead && st.burst) { st.burst = false; head.visible = true; st.dieA = undefined; }
      if (st.death > 0) { // ragdoll-style fall: topple the way the shot pushed, overshoot and settle, limbs go limp with lag
        const e = st.death, d = Math.min(1.08, 1 - Math.pow(1 - e, 3) + Math.sin(e * Math.PI * 2.5) * 0.12 * (1 - e));
        const a = st.dieA ?? Math.PI, F = st.dieF || 1, ca = Math.cos(a), sa = Math.sin(a); // a: fall direction in body space (PI = backwards)
        hips.rotation.order = 'YXZ';
        hips.rotation.x = -d * 1.5 * ca; hips.rotation.z = d * 1.5 * sa; hips.position.y = 0.82 - d * 0.62;
        hips.position.x = sa * d * 0.55 * F; hips.position.z = -ca * d * 0.55 * F;
        spine.rotation.x = -ca * d * 0.35 + Math.sin(e * 9) * 0.05 * (1 - e); spine.rotation.z = sa * d * 0.3;
        head.rotation.x = -ca * d * 0.6 + Math.sin(e * 11 + 1) * 0.12 * (1 - e); head.rotation.z = sa * d * 0.5;
        arms.rotation.x = -ca * d * 1.2 + Math.sin(e * 7) * 0.2 * (1 - e); arms.rotation.z = d * 0.5 * (sa >= 0 ? 1 : -1); arms.rotation.y = 0;
        for (let i = 0; i < 2; i++) { const L = legs[i], j = i ? 0.75 : 0.35; L.hip.rotation.x = ca * d * j + Math.sin(e * 8 + i) * 0.15 * (1 - e); L.hip.rotation.z = (i ? -1 : 1) * d * 0.25; L.knee.rotation.x = d * (0.4 + j); L.foot.rotation.x = d * 0.5; }
        st.hairV += ((1.2 * d - st.hairA) * 60 - st.hairV * 6) * dt; st.hairA += st.hairV * dt; back.rotation.x = st.hairA;
        root.visible = st.death < 1 || (o.deadT || 0) < 2.6;
        return;
      }
      hips.rotation.z = 0; hips.position.x = 0; hips.position.z = 0;
      root.visible = true;
      let hipY = 0.82, spX = 0.05, hipX = 0;
      if (airborne) {
        const up = o.air > 0 ? 1 : 0.6;
        legs[0].hip.rotation.x = -0.8 * up; legs[0].knee.rotation.x = 1.2 * up; legs[1].hip.rotation.x = -0.15; legs[1].knee.rotation.x = 0.7;
        spX = 0.12; st.land = 0.22;
        for (const l of legs) { l.hip.rotation.z = 0; l.foot.rotation.x = 0.3; }
      } else {
        // locomotion: stride scales with speed, sprint pumps harder; strafing crosses the legs over
        const stride = 0.5 * k + 0.28 * run + (turning ? 0.22 : 0), strafe = Math.abs(o.side || 0) > 0.5 && Math.abs(o.fwd || 0) < 0.5;
        for (let i = 0; i < 2; i++) {
          const s = i ? -1 : 1, ph = p + (i ? Math.PI : 0);
          const swing = Math.sin(ph) * stride;
          legs[i].hip.rotation.x = s * 0 + (strafe ? swing * 0.4 : swing);
          legs[i].hip.rotation.z = strafe ? Math.sin(ph) * 0.35 * (o.side || 0) * k : 0;
          legs[i].knee.rotation.x = Math.max(0, Math.sin(ph + 1.3)) * (0.95 * k + 0.5 * run) + 0.05;
          // foot planting: keep the sole flat while the foot is on the ground, roll onto the toe as it pushes off
          const stance = Math.cos(ph) > -0.2 ? 1 : 0;
          legs[i].foot.rotation.x = -(legs[i].hip.rotation.x + legs[i].knee.rotation.x) * stance * 0.9 - Math.max(0, Math.sin(ph + 2.2)) * 0.45 * k * (1 - stance) + 0.1 * k * stance * Math.max(0, -Math.sin(ph));
        }
        st.land = Math.max(0, st.land - dt);
        hipY = 0.82 - Math.abs(Math.cos(p)) * (0.075 * k + 0.05 * run) - st.land * 0.3 + Math.sin(t * 1.8) * 0.006;
        spX = 0.06 + k * 0.12 + run * 0.24 + st.land * 0.7 + Math.abs(Math.sin(p)) * 0.05 * k; // lean into the run, chest dips each footfall
        spine.rotation.y = Math.sin(p) * 0.22 * k * (1 - st.spk * 0.3); hips.rotation.y = -Math.sin(p) * 0.16 * k; // shoulders counter-twist the hips
        // crouch: knees bent, hips down
        if (st.ck > 0.01) { for (const l of legs) { l.hip.rotation.x = lerp(l.hip.rotation.x, -1.0 + l.hip.rotation.x * 0.4, st.ck); l.knee.rotation.x = lerp(l.knee.rotation.x, 1.7, st.ck); l.foot.rotation.x = lerp(l.foot.rotation.x, -0.6, st.ck); } hipY -= st.ck * 0.33; spX += st.ck * 0.25; }
        // slide: lead leg out front, trailing knee tucked, body leaned back
        if (st.sk > 0.01) { legs[0].hip.rotation.x = lerp(legs[0].hip.rotation.x, -1.45, st.sk); legs[0].knee.rotation.x = lerp(legs[0].knee.rotation.x, 0.15, st.sk); legs[1].hip.rotation.x = lerp(legs[1].hip.rotation.x, -0.4, st.sk); legs[1].knee.rotation.x = lerp(legs[1].knee.rotation.x, 2.0, st.sk); hipY -= st.sk * 0.55; hipX = -st.sk * 0.35; spX -= st.sk * 0.1; }
      }
      // smooth everything through critically damped followers: no snapping between poses
      const sm = Math.min(1, dt * 12), lean = st.acc * 0.018;
      st.hy = lerp(st.hy ?? hipY, hipY, Math.min(1, dt * 18)); st.sx = lerp(st.sx ?? spX, spX - st.flinch * 0.35 + lean + Math.sin(t * 2.1 + idx) * 0.012 * (1 - k), sm);
      st.sz = lerp(st.sz || 0, (o.side || 0) * -0.2 * k + Math.sin(p) * 0.07 * k + Math.max(-0.25, Math.min(0.25, (o.turn || 0) * speed * 0.004)) * (o.turnDir || 1) + (st.hitZ || 0), sm);
      hips.position.y = st.hy; hips.rotation.x = hipX; spine.rotation.x = st.sx; spine.rotation.z = st.sz; hips.position.x = Math.sin(p) * 0.05 * k;
      hips.rotation.z = -Math.sin(p) * 0.07 * k; // pelvis drops on the swing-leg side
      head.rotation.x += -(st.sx + hipX) * 0.45 + Math.sin(p * 2) * 0.05 * k; head.position.y = 0.22 + Math.cos(p * 2) * 0.012 * k; // head stays level, small nod per step
      st.hitZ = (st.hitZ || 0) * Math.max(0, 1 - dt * 6);
      // gun handling: sprint carry tilts the gun across the chest; recoil kick; reload dip
      st.kick = Math.max(0, st.kick - dt * 8); if (o.fired) st.kick = 1;
      st.rel = lerp(st.rel, o.reload ? 1 : 0, kd);
      // loose upper body: the carried gun bobs and sways with the stride, with a little lag (follow-through)
      st.armY = lerp(st.armY || 0, Math.sin(p - 0.5) * 0.1 * k, Math.min(1, dt * 10)); st.armX = lerp(st.armX || 0, Math.cos(p * 2 - 0.6) * 0.06 * k + run * 0.1, Math.min(1, dt * 10));
      arms.rotation.x += st.rel * 0.6 - st.kick * 0.14 - st.spk * 0.45 + st.armX;
      arms.rotation.z = st.rel * 0.35 + st.spk * 0.35 + st.armY * 0.6; arms.rotation.y = st.spk * 0.35 + st.armY;
      gunMount.rotation.z = st.rel * 0.8 + st.spk * 0.4; gunMount.position.z = -0.45 + st.kick * 0.05;
      if (o.zombie) { // shambling undead: arms reach out, crooked head, lurching torso, claw swipe on attack
        st.atk = Math.max(0, (st.atk || 0) - dt * 3); if (o.attack) st.atk = 1;
        arms.rotation.x = -0.35 + Math.sin(t * 2.3 + idx) * 0.12 - Math.sin(st.atk * Math.PI) * 0.9; arms.rotation.y = Math.sin(p) * 0.15; arms.rotation.z = Math.sin(t * 1.7 + idx) * 0.1;
        spine.rotation.z += Math.sin(p) * 0.14 + 0.08; spine.rotation.x += 0.18 + Math.sin(st.atk * Math.PI) * 0.3; head.rotation.z = 0.35 + Math.sin(t * 1.1 + idx) * 0.1; head.rotation.x += 0.2;
        st.jaw = Math.max(st.jaw, 0.25 + Math.sin(t * 6 + idx) * 0.2);
      }
      // mullet: springy bounce
      const hairT = 0.18 + Math.cos(p * 2) * 0.1 * k + (airborne ? -0.4 : 0) + spX * 0.5;
      st.hairV += ((hairT - st.hairA) * 90 - st.hairV * 9) * dt; st.hairA += st.hairV * dt; back.rotation.x = st.hairA;
      head.rotation.y = -spine.rotation.y * 0.8; head.rotation.z = Math.sin(t * 1.3 + idx) * 0.04 + st.flinch * 0.25;
      const g = gunCache[curGun], mg = g && g.userData.mag; // third-person mag swap during reloads
      if (mg) { const ph = (st.rt % 1.4) / 1.4; mg.position.y = o.reload ? -Math.sin(Math.min(1, ph * 1.6) * Math.PI) * 0.45 : 0; }
    }
  };
}

// ================= first-person viewmodel (felt mitten hands on the gun) =================
const view = new THREE.Group(); camera.add(view);
const vMount = new THREE.Group(); view.add(vMount);
const vGunCache = {};
const VPOS = { knife: [0.2, -0.2, -0.38, 0.9], popper: [0.18, -0.17, -0.42, 0.75], gale: [0.2, -0.2, -0.42, 0.6], coil: [0.2, -0.2, -0.44, 0.55], pistol: [0.17, -0.16, -0.4, 0.75], revolver: [0.17, -0.16, -0.4, 0.72], smg: [0.18, -0.18, -0.44, 0.62], smg2: [0.18, -0.18, -0.44, 0.62], rocket: [0.22, -0.2, -0.4, 0.55], sniper: [0.2, -0.2, -0.44, 0.5], sniper2: [0.2, -0.2, -0.44, 0.5] };
const HANDS = { knife: [[0, -0.0, 0.08], [-0.25, -0.2, 0.1]], popper: [[0, -0.1, 0.06], [-0.05, -0.12, 0.04]], gale: [[0, -0.12, 0.08], [0, -0.0, -0.2]], coil: [[0, -0.12, 0.08], [0, -0.04, -0.3]], ar: [[0, -0.14, 0.13], [0, -0.02, -0.45]], ar2: [[0, -0.14, 0.13], [0, -0.05, -0.5]], smg: [[0, -0.13, 0.08], [0, -0.03, -0.17]], smg2: [[0, -0.13, 0.08], [0, -0.13, -0.17]], pistol: [[0, -0.11, 0.06], [-0.045, -0.13, 0.04]], revolver: [[0, -0.11, 0.1], [-0.045, -0.14, 0.08]], sniper: [[0, -0.13, 0.19], [0, -0.06, -0.38]], sniper2: [[0, -0.15, 0.19], [0, -0.06, -0.4]], rocket: [[0, -0.15, 0.06], [0, -0.16, -0.27]] };
const vFur = feltMat(FUR[0]), vSleeve = feltMat(TEAMCOL[0][0]);
function vArm(g0, hand, elbow) {
  const g = new THREE.Group(); g0.add(g);
  const h = new THREE.Vector3(...hand), e = new THREE.Vector3(...elbow);
  const mit = new THREE.Mesh(_sph, vFur); mit.scale.set(0.075, 0.07, 0.09); mit.position.copy(h); g.add(mit);
  const thumb = new THREE.Mesh(_sph, vFur); thumb.scale.set(0.03, 0.03, 0.045); thumb.position.copy(h).add(new THREE.Vector3(-0.06, 0.04, -0.03)); g.add(thumb);
  const wrist = h.clone().lerp(e, 0.28), dir = e.clone().sub(wrist).normalize(), L = e.distanceTo(wrist);
  const fore = new THREE.Mesh(_cap, vFur); fore.scale.set(0.065, (L * 0.5 + 0.13) / 3, 0.065); fore.position.copy(h).lerp(wrist, 0.5); fore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.add(fore);
  const sl = new THREE.Mesh(_cap, vSleeve); sl.scale.set(0.085, (L + 0.17) / 3, 0.085); sl.position.copy(wrist).lerp(e, 0.5); sl.quaternion.copy(fore.quaternion); g.add(sl);
  return g;
}
function vGun(id) {
  if (!vGunCache[id]) {
    const g = makeGun(id), model = WEAPONS[id].model, vp = VPOS[model] || [0.2, -0.2, -0.45, 0.55];
    { // find the real muzzle: average of the frontmost vertices of the model
      g.updateMatrixWorld(true); const v = new THREE.Vector3(), pts = []; let mz = 1e9;
      g.traverse(o => { if (!o.isMesh) return; const pa = o.geometry.attributes.position; for (let k = 0; k < pa.count; k += 1) { v.fromBufferAttribute(pa, k).applyMatrix4(o.matrixWorld); pts.push(v.x, v.y, v.z); if (v.z < mz) mz = v.z; } });
      let sx = 0, sy = 0, n = 0; for (let k = 0; k < pts.length; k += 3) if (pts[k + 2] < mz + 0.015) { sx += pts[k]; sy += pts[k + 1]; n++; }
      g.userData.muzzle = new THREE.Vector3(sx / n, sy / n, mz - 0.01); g.userData.eject = new THREE.Vector3(0.03, sy / n + 0.015, mz * 0.22); }
    const [hr, hl] = HANDS[model] || HANDS.ar;
    vArm(g, hr, [hr[0] + 0.12, hr[1] - 0.45, hr[2] + 0.5]); g.userData.lhand = vArm(g, hl, [hl[0] - 0.3, hl[1] - 0.45, hl[2] + 0.35]); g.userData.hl = hl;
    if (g.userData.mag) g.userData.magHome = g.userData.mag.position.clone();
    g.position.set(vp[0], vp[1], vp[2]); g.scale.setScalar(vp[3]); g.traverse(o => { if (o.isMesh) o.castShadow = false; }); vMount.add(g); vGunCache[id] = g;
  }
  return vGunCache[id];
}
// muzzle flash: crossed additive cards with a procedural star burst, spun every shot; attached at each gun's real muzzle
const flashTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(255,250,230,1)'); g.addColorStop(0.4, 'rgba(255,200,90,0.9)'); g.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 30, 0, 7); x.fill();
  for (let k = 0; k < 7; k++) { x.rotate(Math.PI * 2 / 7 + Math.random() * 0.3); const L = 40 + Math.random() * 22; const gg = x.createLinearGradient(0, 0, L, 0); gg.addColorStop(0, 'rgba(255,230,160,0.95)'); gg.addColorStop(1, 'rgba(255,130,30,0)'); x.fillStyle = gg; x.beginPath(); x.moveTo(0, -6); x.lineTo(L, 0); x.lineTo(0, 6); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const flashSide = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, 'rgba(255,245,210,1)'); g.addColorStop(0.5, 'rgba(255,170,60,0.7)'); g.addColorStop(1, 'rgba(255,110,20,0)'); x.fillStyle = g;
  x.beginPath(); x.moveTo(0, 16); x.quadraticCurveTo(50, 0, 128, 14); x.lineTo(128, 18); x.quadraticCurveTo(50, 32, 0, 16); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const flashMatF = new THREE.MeshBasicMaterial({ map: flashTex, color: new THREE.Color(2.6, 2.1, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const flashMatS = new THREE.MeshBasicMaterial({ map: flashSide, color: new THREE.Color(2.4, 1.9, 1.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const flash = new THREE.Group();
{ const f = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), flashMatF); flash.add(f); flash.userData.front = f;
  for (const r of [0, Math.PI / 2]) { const sg = new THREE.PlaneGeometry(0.42, 0.11); sg.translate(0.2, 0, 0); const m = new THREE.Mesh(sg, flashMatS); m.rotation.set(r, Math.PI / 2, 0, 'YZX'); flash.add(m); } }
flash.traverse(o => { o.renderOrder = 5; o.frustumCulled = false; });
const flashLight = HIQ ? new THREE.PointLight(0xffaa55, 0, 6) : { intensity: 0 }; if (HIQ) flash.add(flashLight); flash.visible = false; view.add(flash);
// brass: casings kick out of the ejection port and tumble away (view-space, tiny pool)
const brassGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.028, 8).rotateZ(Math.PI / 2), brassMat = new THREE.MeshStandardMaterial({ color: 0xd8a640, metalness: 0.9, roughness: 0.3 });
const brass = []; let brassI = 0;
function ejectBrass(g) {
  let b = brass[brassI]; if (!b) { b = { m: new THREE.Mesh(brassGeo, brassMat), v: new THREE.Vector3(), w: 0, t: 0 }; b.m.frustumCulled = false; view.add(b.m); brass[brassI] = b; }
  brassI = (brassI + 1) % 10;
  g.updateMatrixWorld(true); const p = g.userData.eject.clone(); g.localToWorld(p); view.worldToLocal(p);
  b.m.position.copy(p); b.m.rotation.set(Math.random(), Math.random() * 3, 0); b.v.set(1.2 + Math.random() * 0.6, 1.3 + Math.random() * 0.5, 0.2 + Math.random() * 0.3); b.w = 18 + Math.random() * 10; b.t = 0.7; b.m.visible = true;
}
function updateBrass(dt) { for (const b of brass) { if (!b || b.t <= 0) continue; b.t -= dt; b.v.y -= 7 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.z += b.w * dt; b.m.rotation.x += b.w * 0.6 * dt; if (b.t <= 0) b.m.visible = false; } }

// ================= state =================
const PR = 0.35, PH = 1.9, CH = 1.2, EYE = 1.75;
const me = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), h: PH, yaw: 0, pitch: 0, onGround: false, hp: 100, dead: false, slot: 0, loadout: ['kestrel', 'hornet'], ammo: [5, 12], reloading: 0, cooldown: 0, scoped: false, scopeT: 0, lastHurt: 0, recoil: 0, streak: 0, swapT: 0, rockets: 0, prevSlot: 0, landT: 0, firedT: 0, crouch: false, slideT: 0 };
let myId = rid(), myName = '', myIdx = 0, isHost = false, solo = false, mode = 'menu', myCode = null, hostId = null;
let settings = { teams: 0, target: 10 };
let myClass = loadClass(), pendingClass = null;
const players = new Map();
let scores = {}, roundOver = false;
let jetT = 0, jetThrust = false, rocketAvail = true;
const keys = {};
let firing = false, jumpHeld = false, touchCrouch = false, slideReq = false;
const teamOf = idx => idx % 2;
const isEnemy = pl => !settings.zm && (!settings.teams || teamOf(pl.idx) !== teamOf(myIdx));
const nameOf = id => id === myId ? myName : (players.get(id)?.name || 'Puppet');
const idxOf = id => id === myId ? myIdx : (players.get(id)?.idx ?? 1);
const FORGED = {}; // upgraded versions made by the Stitch Forge
function forgedW(id) { const w = WEAPONS[id]; return FORGED[id] = FORGED[id] || { ...w, name: 'FORGED ' + w.name.split(' ')[0], dmg: { head: w.dmg.head * 3, body: w.dmg.body * 3, legs: w.dmg.legs * 3 }, mag: w.melee ? 1 : Math.ceil(w.mag * 1.5), reserve: Math.ceil((w.reserve || w.mag * 6) * 1.5), rate: w.rate * 0.85, forged: true }; }
const curW = () => me.forged && me.forged[me.slot] ? forgedW(curId()) : WEAPONS[curId()];
function curId() { return me.slot === 2 ? 'rocket' : me.loadout[me.slot]; }
function rid() { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 8; i++) s += a[(Math.random() * a.length) | 0]; return s; }
function loadClass() { try { const c = JSON.parse(localStorage.getItem('pb_class')); if (c && WEAPONS[c[0]] && WEAPONS[c[1]]) return c; } catch (e) { } return ['kestrel', 'hornet']; }

// ================= physics: shared by the player and the bots (collision + gravity + step-up) =================
function overlaps(p, h, s) { return p.x + PR > s.min.x && p.x - PR < s.max.x && p.z + PR > s.min.z && p.z - PR < s.max.z && p.y + h > s.min.y && p.y < s.max.y - 0.001; }
function blocked(p, h = PH) { for (const s of solids) if (overlaps(p, h, s)) return s; return null; }
function moveAxis(b, axis, amt) {
  if (!amt) return false;
  const steps = Math.ceil(Math.abs(amt) / 0.2);
  for (let k = 0; k < steps; k++) {
    const old = b.pos[axis]; b.pos[axis] += amt / steps;
    const s = blocked(b.pos, b.h); if (!s) continue;
    const rise = s.max.y - b.pos.y;
    if (rise > 0 && rise <= 0.55) { const oy = b.pos.y; b.pos.y = s.max.y + 0.001; if (!blocked(b.pos, b.h)) { b.vel.y = Math.max(b.vel.y, 0); continue; } b.pos.y = oy; }
    b.pos[axis] = old; b.vel[axis] = 0; return true;
  }
  return false;
}
function integrate(b, dt, grav) { // returns {hitWall, fallV}
  b.vel.y -= grav * dt;
  const hw = moveAxis(b, 'x', b.vel.x * dt) | moveAxis(b, 'z', b.vel.z * dt);
  const wasAir = !b.onGround, fallV = b.vel.y;
  b.onGround = false;
  const dy = b.vel.y * dt; b.pos.y += dy;
  const s = blocked(b.pos, b.h);
  if (s) { if (dy < 0) { b.pos.y = s.max.y; b.onGround = true; } else b.pos.y = s.min.y - b.h - 0.001; b.vel.y = 0; }
  else { b.pos.y -= 0.03; if (blocked(b.pos, b.h)) b.onGround = true; b.pos.y += 0.03; }
  return { hitWall: hw, landed: wasAir && b.onGround, fallV };
}
let sprinting = false;
const canStand = () => { const oh = me.h; me.h = PH; const ok = !blocked(me.pos, PH); me.h = oh; return ok; };
function physics(dt, input) {
  const w = curW();
  const crouchHeld = keys.KeyC || keys.ControlLeft || touchCrouch;
  const wantSprint = (keys.ShiftLeft || keys.ShiftRight || Math.hypot(stick.x, stick.y) > 0.95) && input.y > 0.5 && !me.scoped && !firing;
  // slide: crouch while sprinting on the ground
  if (slideReq && me.onGround && me.slideT <= 0 && Math.hypot(me.vel.x, me.vel.z) > 5) {
    const sp = Math.hypot(me.vel.x, me.vel.z); me.vel.x = me.vel.x / sp * 11.5; me.vel.z = me.vel.z / sp * 11.5; me.slideT = 0.85; touchCrouch = false; beep(180, 0.2, 0.06, 'triangle');
  }
  slideReq = false;
  if (me.slideT > 0) { me.slideT -= dt; if (Math.hypot(me.vel.x, me.vel.z) < 3.5 || !me.onGround && me.vel.y < -3) me.slideT = 0; }
  const sliding = me.slideT > 0;
  me.crouch = sliding || crouchHeld || (me.h < PH - 0.05 && !canStand());
  sprinting = wantSprint && !me.crouch;
  // stance height (standing up needs headroom)
  const th = me.crouch ? CH : PH;
  if (th < me.h) me.h = Math.max(th, me.h - dt * 6); else if (th > me.h) { const nh = Math.min(th, me.h + dt * 5); if (!blocked(me.pos, nh)) me.h = nh; }
  const sp = (me.scoped ? 4.2 : me.crouch ? 3.4 : sprinting ? 8.6 : 6.8) * (w.fast ? 1.08 : 1);
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  let wx = fx * input.y + rx * input.x, wz = fz * input.y + rz * input.x; const L = Math.hypot(wx, wz); if (L > 1) { wx /= L; wz /= L; }
  if (sliding) { const f = Math.max(0, 1 - dt * 1.7); me.vel.x = me.vel.x * f + wx * dt * 3; me.vel.z = me.vel.z * f + wz * dt * 3; }
  else { const accel = me.onGround ? 14 : (jetT > 0 ? 7 : 4); me.vel.x += (wx * sp - me.vel.x) * Math.min(1, accel * dt); me.vel.z += (wz * sp - me.vel.z) * Math.min(1, accel * dt); }
  jetThrust = jetT > 0 && (keys.Space || jumpHeld) && !me.dead;
  if (jetThrust) me.vel.y = Math.min(7, me.vel.y + 34 * dt);
  const r = integrate(me, dt, jetT > 0 ? 15 : 22);
  if (r.landed && r.fallV < -7) me.landT = Math.min(0.25, -r.fallV * 0.02);
  if (me.pos.y + me.h > 30) { me.pos.y = 30 - me.h; me.vel.y = Math.min(0, me.vel.y); }
  if (me.pos.y < -10) respawn();
}

// ================= input =================
addEventListener('keydown', e => {
  const was = keys[e.code]; keys[e.code] = true;
  if (mode !== 'play') return;
  if (e.code === 'Digit1') setSlot(0); else if (e.code === 'Digit2') setSlot(1); else if (e.code === 'Digit3' && me.rockets > 0) setSlot(2); else if (e.code === 'KeyQ') setSlot(me.slot === 0 ? 1 : 0);
  if (e.code === 'KeyR') startReload();
  if (settings.zm && e.code === 'KeyE' && !was) zUse(false);
  if (settings.zm && e.code === 'KeyV' && !was) zKnife();
  if ((e.code === 'KeyC' || e.code === 'ControlLeft') && !was && sprinting) slideReq = true;
  if (e.code === 'KeyL') openClass(true);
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
const swayIn = { x: 0, y: 0 };
function look(dx, dy) { const k = camera.fov / BASE_FOV; me.yaw -= dx * k; me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch - dy * k)); swayIn.x += dx; swayIn.y += dy; }
function jump() {
  if (me.dead) return;
  if (me.crouch && me.slideT <= 0) { touchCrouch = false; return; } // jump stands you up from a crouch
  if (me.onGround) { me.slideT = 0; me.vel.y = 8; me.onGround = false; }
}
function crouchTap() { if (sprinting && me.onGround) slideReq = true; else touchCrouch = !touchCrouch; }

// touch: left stick, right-side look. FIRE sits right above AIM: hold AIM to scope in, swipe UP onto FIRE to shoot.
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
    const el = $(id); if (!el) return;
    el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); for (const t of e.changedTouches) down(t, el); }, { passive: false });
    const end = e => { e.preventDefault(); for (const t of e.changedTouches) { up && up(t); if (t.identifier === aimT.id) aimEnd(); if (lookT.id === t.identifier) lookT.id = null; } };
    el.addEventListener('touchend', end, { passive: false }); el.addEventListener('touchcancel', end);
  };
  btn('tFire', fireDown, fireUp); btn('tFire2', fireDown, fireUp);
  btn('tScope', aimDown);
  btn('tJump', () => { jumpHeld = true; jump(); }, () => { jumpHeld = false; });
  btn('tCrouch', () => { crouchTap(); $('tCrouch').classList.toggle('on', touchCrouch); });
  btn('tSwap', () => setSlot(me.slot === 0 ? 1 : me.slot === 1 ? (me.rockets > 0 ? 2 : 0) : 0)); btn('tReload', () => startReload());
  btn('tUse', () => { ZM.useHeld = true; zUse(false); }, () => { ZM.useHeld = false; }); btn('tKnife', () => zKnife());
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
        // while swiping from AIM up to FIRE, damp vertical look so the swipe doesn't yank the aim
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

// ================= audio: synthesized gun sounds + original 5-track soundtrack (all generated live, no samples) =================
let actx = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
let musicOn = (() => { try { return localStorage.getItem('pb_music') !== '0'; } catch (e) { return true; } })();
function audio() {
  if (!actx) {
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = actx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(actx.destination);
      master = actx.createGain(); master.gain.value = 0.9; master.connect(comp);
      sfxBus = actx.createGain(); sfxBus.connect(master);
      musicBus = actx.createGain(); musicBus.gain.value = musicOn ? 0.16 : 0; musicBus.connect(master);
      noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      startMusic();
    } catch (e) { }
  }
  if (actx && actx.state === 'suspended') actx.resume();
}
function setMusic(on) { musicOn = on; try { localStorage.setItem('pb_music', on ? '1' : '0'); } catch (e) { } if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.16 : 0, actx.currentTime, 0.3); }
// building blocks
function nz(t, dur, { type = 'lowpass', f = 2000, f2 = null, q = 0.7, vol = 0.5, attack = 0.002, curve = 3, out = sfxBus } = {}) {
  const s = actx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const fl = actx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
  const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.setTargetAtTime(0.0001, t + attack, dur / curve);
  s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.1);
}
function tone(t, dur, { f = 100, f2 = null, type = 'sine', vol = 0.4, attack = 0.002, out = sfxBus } = {}) {
  const o = actx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
}
// per-weapon voices: crack (supersonic snap), body thump, environment tail, mechanical action
const GUN_SFX = {
  kestrel: { crack: [0.05, 2200, 0.7], thump: [95, 38, 0.28, 0.9], tail: [1.1, 900, 0.35], mech: 'bolt' },
  hawk: { crack: [0.06, 1800, 0.8], thump: [72, 30, 0.38, 1.0], tail: [1.4, 700, 0.45], mech: 'bolt' },
  stitcher: { crack: [0.03, 2600, 0.45], thump: [170, 60, 0.09, 0.6], tail: [0.32, 1900, 0.18], mech: 'tick' },
  ranger: { crack: [0.035, 2200, 0.5], thump: [135, 50, 0.12, 0.75], tail: [0.45, 1500, 0.22], mech: 'tick' },
  wasp: { crack: [0.025, 3200, 0.38], thump: [210, 80, 0.07, 0.5], tail: [0.2, 2600, 0.14], mech: 'tick' },
  vandal: { crack: null, thump: [160, 70, 0.07, 0.35], tail: [0.15, 900, 0.12], mech: 'tick', supp: true },
  hornet: { crack: [0.03, 2800, 0.45], thump: [190, 70, 0.08, 0.55], tail: [0.28, 2000, 0.15], mech: 'slide' },
  brick: { crack: [0.05, 1900, 0.7], thump: [85, 35, 0.22, 0.95], tail: [0.8, 1100, 0.32], mech: 'tick' },
  rocket: { rocket: true },
};
function gunSound(id, vol = 1, pos = null) {
  if (!actx) return;
  const P = GUN_SFX[id] || GUN_SFX.stitcher, t = actx.currentTime;
  const out = actx.createGain(); out.gain.value = vol;
  if (pos && actx.createStereoPanner) { const pn = actx.createStereoPanner(); const dx = pos.x - me.pos.x, dz = pos.z - me.pos.z; pn.pan.value = Math.max(-1, Math.min(1, (dx * Math.cos(me.yaw) - dz * Math.sin(me.yaw)) / (Math.hypot(dx, dz) + 1))); out.connect(pn); pn.connect(sfxBus); }
  else out.connect(sfxBus);
  if (P.rocket) { nz(t, 1.0, { type: 'bandpass', f: 400, f2: 2400, q: 1.2, vol: 0.8, attack: 0.02, out }); tone(t, 0.25, { f: 90, f2: 40, vol: 0.6, out }); return; }
  if (P.supp) { nz(t, 0.09, { type: 'bandpass', f: 1100, q: 1.5, vol: 0.5, out }); nz(t, 0.05, { type: 'highpass', f: 4000, vol: 0.12, out }); }
  if (P.crack) nz(t, P.crack[0], { type: 'highpass', f: P.crack[1], vol: P.crack[2], out, curve: 2 });
  tone(t, P.thump[2], { f: P.thump[0], f2: P.thump[1], vol: P.thump[3], out });
  nz(t + 0.004, P.tail[0], { type: 'lowpass', f: P.tail[1], f2: P.tail[1] * 0.35, vol: P.tail[2], out, curve: 4 });
  if (vol > 0.7) { // close up you also hear the action
    if (P.mech === 'bolt') { tone(t + 0.42, 0.04, { f: 900, f2: 600, type: 'square', vol: 0.06 }); nz(t + 0.45, 0.08, { type: 'bandpass', f: 2500, q: 3, vol: 0.12 }); nz(t + 0.62, 0.06, { type: 'bandpass', f: 3200, q: 3, vol: 0.14 }); }
    else if (P.mech === 'slide') nz(t + 0.03, 0.03, { type: 'bandpass', f: 4200, q: 4, vol: 0.08 });
    else nz(t + 0.02, 0.02, { type: 'bandpass', f: 3500, q: 5, vol: 0.06 });
  }
}
function reloadSound(id) {
  if (!actx) return; const t = actx.currentTime, w = WEAPONS[id], R = w ? w.reload : 1.5;
  const clk = (dt, f, v = 0.14) => { nz(t + dt, 0.05, { type: 'bandpass', f, q: 4, vol: v }); tone(t + dt, 0.03, { f: f / 6, type: 'square', vol: v * 0.3 }); };
  if (w && w.cat === 'SNIPER') { clk(0.1, 1800); clk(R * 0.45, 2600); clk(R * 0.75, 2200); clk(R * 0.85, 3000); return; }
  clk(0.12, 1500, 0.12); nz(t + 0.18, 0.12, { type: 'bandpass', f: 900, q: 2, vol: 0.06 }); clk(R * 0.6, 2400, 0.16); clk(R * 0.82, 3200, 0.14);
}
function boom(kind, vol = 1) { // explosions and generic thuds
  if (!actx) return; const t = actx.currentTime;
  if (kind === 2) { tone(t, 0.9, { f: 70, f2: 25, vol: 0.9 * vol }); nz(t, 1.6, { type: 'lowpass', f: 1400, f2: 120, vol: 0.9 * vol, curve: 4 }); nz(t, 0.2, { type: 'highpass', f: 2000, vol: 0.3 * vol }); return; }
  nz(t, kind ? 0.5 : 0.12, { type: 'lowpass', f: kind ? 1600 : 2800, vol: 0.4 * vol });
}
// footsteps: surface-aware (sand, wood floors, street), panned and faded with distance for enemies
function surfaceAt(x, y, z) { if (y > 0.3) return 'wood'; if (Math.abs(z) < 5.4 && Math.abs(x) < 32) return 'hard'; if ((Math.abs(x + 5) < 6 && Math.abs(z + 14) < 5) || (Math.abs(x - 5) < 6 && Math.abs(z - 14) < 5)) return 'wood'; return 'sand'; }
function footstep(pos, vol, own) {
  if (!actx || vol < 0.02) return; const t = actx.currentTime, sf = surfaceAt(pos.x, pos.y, pos.z);
  const out = actx.createGain(); out.gain.value = vol;
  if (!own && actx.createStereoPanner) { const pn = actx.createStereoPanner(); const dx = pos.x - me.pos.x, dz = pos.z - me.pos.z; pn.pan.value = Math.max(-1, Math.min(1, (dx * Math.cos(me.yaw) - dz * Math.sin(me.yaw)) / (Math.hypot(dx, dz) + 1))); out.connect(pn); pn.connect(sfxBus); } else out.connect(sfxBus);
  const r = 0.85 + Math.random() * 0.3;
  if (sf === 'sand') { nz(t, 0.13, { type: 'bandpass', f: 900 * r, q: 0.8, vol: 0.22, attack: 0.01, out }); nz(t + 0.02, 0.08, { type: 'highpass', f: 3500, vol: 0.05, out }); }
  else if (sf === 'wood') { tone(t, 0.07, { f: 150 * r, f2: 90, vol: 0.28, out }); nz(t, 0.05, { type: 'bandpass', f: 1300 * r, q: 2, vol: 0.18, out }); if (Math.random() < 0.15) tone(t + 0.03, 0.12, { f: 420 * r, f2: 380, type: 'triangle', vol: 0.03, out }); }
  else { tone(t, 0.05, { f: 110 * r, f2: 70, vol: 0.22, out }); nz(t, 0.06, { type: 'bandpass', f: 2400 * r, q: 1.5, vol: 0.14, out }); }
}
function beep(freq, dur = 0.06, vol = 0.15, type = 'square') { if (!actx) return; tone(actx.currentTime, dur, { f: freq, type, vol }); }
function hitSound(head) { if (!actx) return; const t = actx.currentTime; tone(t, 0.06, { f: head ? 1500 : 1050, type: 'triangle', vol: 0.18 }); nz(t, 0.04, { type: 'highpass', f: 5000, vol: head ? 0.25 : 0.12 }); if (head) tone(t + 0.03, 0.08, { f: 2200, type: 'sine', vol: 0.12 }); }
function killSound() { if (!actx) return; const t = actx.currentTime; tone(t, 0.12, { f: 880, type: 'triangle', vol: 0.2 }); tone(t + 0.07, 0.22, { f: 1320, type: 'triangle', vol: 0.2 }); }

// ---------- soundtrack: five original procedural tracks that cycle with crossfades ----------
const MIDI = n => 440 * Math.pow(2, (n - 69) / 12);
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixo: [0, 2, 4, 5, 7, 9, 10] };
// five original house tracks: four-on-the-floor kick, offbeat hats, claps on 2 and 4, chord stabs, pumping pads and basslines
const TRACKS = [
  { name: 'Coconut Groove', style: 'tropical', bpm: 116, swing: 0.12, root: 53, scale: 'major', prog: [0, 4, 5, 3], hat: '..x...x...x...x.', ch: '.x.x.x.x.x.x.x.x', bass: '..x...x...x..xx.', stab: '', lead: 'pluck' },
  { name: 'Velvet Tide', style: 'deep', bpm: 121, swing: 0.08, root: 50, scale: 'dorian', prog: [0, 3, 5, 4], hat: '..x...x...x...x.', ch: 'x.x.x.x.x.x.x.x.', bass: '..x...x.x.x...x.', stab: '...x..x....x..x.', lead: 'rhodes' },
  { name: 'Felt Floor', style: 'tech', bpm: 125, root: 45, scale: 'minor', prog: [0, 0, 5, 6], hat: '..x...x...x...x.', ch: 'xxxxxxxxxxxxxxxx', bass: 'x.xxx.xxx.xxx.xx', stab: 'x.....x.........', lead: 'none' },
  { name: 'Sunset Keys', style: 'piano', bpm: 123, root: 52, scale: 'major', prog: [5, 3, 0, 4], hat: '..x...x...x...x.', ch: '.x.x.x.x.x.x.x.x', bass: '..x...x...x...x.', stab: 'x..x..x...x.x...', lead: 'piano' },
  { name: 'Mullet Disco', style: 'disco', bpm: 127, root: 48, scale: 'mixo', prog: [0, 6, 3, 4], hat: '..x...x...x...x.', ch: 'x.x.x.x.x.x.x.x.', bass: 'x.x.x.x.x.x.x.x.', stab: '..x...x...x..x..', lead: 'filter' },
];
let mus = null;
function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function startMusic() {
  if (mus) return;
  mus = { track: (Math.random() * TRACKS.length) | 0, step: 0, next: actx.currentTime + 0.3, bars: 0, gain: null };
  newTrackGain();
  setInterval(musicTick, 40);
}
function newTrackGain() {
  if (mus.gain) { const old = mus.gain; old.gain.setTargetAtTime(0, actx.currentTime, 1.2); setTimeout(() => old.disconnect(), 6000); }
  mus.gain = actx.createGain(); mus.gain.gain.setValueAtTime(0, actx.currentTime); mus.gain.gain.setTargetAtTime(1, actx.currentTime, 1.0); mus.gain.connect(musicBus);
  const T = TRACKS[mus.track], r = seeded(mus.track * 977 + 13);
  mus.motif = Array.from({ length: 32 }, () => r() < 0.55 ? ((r() * 9) | 0) - 1 : null); // 2-bar melody in scale steps
  const np = document.getElementById('nowPlaying'); if (np) { np.textContent = '♪ ' + T.name; np.style.opacity = 1; setTimeout(() => np.style.opacity = 0, 4000); }
}
function musicTick() {
  if (!actx || actx.state !== 'running') return;
  if (mus.next < actx.currentTime - 1) mus.next = actx.currentTime + 0.05; // tab was asleep
  const T = TRACKS[mus.track], spb = 60 / T.bpm / 4; // seconds per 16th
  while (mus.next < actx.currentTime + 0.25) {
    const st = mus.step % 16, bar = Math.floor(mus.step / 16), t = mus.next + (st % 2 ? (T.swing || 0) * spb : 0);
    if (musicOn) playStep(T, st, bar, t, spb);
    mus.next += spb; mus.step++;
    if (st === 15) { mus.bars++; if (mus.bars >= 48) { mus.bars = 0; mus.step = 0; mus.track = (mus.track + 1) % TRACKS.length; newTrackGain(); return; } }
  }
}
function note(t, f, dur, type, vol, cutoff, out, detune = 0) {
  const o = actx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
  const fl = actx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cutoff;
  const g = actx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(fl); fl.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
}
function playStep(T, st, bar, t, spb) {
  const out = mus.gain, sc = SCALES[T.scale], chord = T.prog[bar % 4];
  const deg = d => { const o = Math.floor(d / 7); return T.root + sc[((d % 7) + 7) % 7] + 12 * o; };
  const phrase = mus.bars % 16, intro = mus.bars < 4, breakdown = phrase >= 12 && phrase < 14;
  // drums
  if (st % 4 === 0 && !breakdown) tone(t, 0.3, { f: 125, f2: 45, vol: 0.95, out });
  if ((st === 4 || st === 12) && !intro) { nz(t, 0.14, { type: 'bandpass', f: 1400, q: 0.9, vol: 0.4, out }); nz(t + 0.012, 0.1, { type: 'bandpass', f: 1700, q: 1, vol: 0.25, out }); }
  if (T.hat[st] === 'x') nz(t, 0.11, { type: 'highpass', f: 7000, vol: 0.13, out });
  if (T.ch[st] === 'x' && !intro) nz(t, 0.03, { type: 'highpass', f: 9500, vol: 0.06, out });
  if (T.style === 'tech' && st % 8 === 7) tone(t, 0.08, { f: 420, f2: 300, type: 'triangle', vol: 0.12, out }); // rim/perc
  if (T.style === 'tropical' && (st === 3 || st === 11)) tone(t, 0.06, { f: 900, f2: 700, type: 'sine', vol: 0.1, out }); // wood block
  // bass
  if (T.bass[st] === 'x' && !breakdown) {
    const oct = T.style === 'disco' && st % 4 === 2 ? 0 : -12, f = MIDI(deg(chord) + oct - 12);
    note(t, f, spb * (T.style === 'tech' ? 0.9 : 1.6), T.style === 'deep' ? 'sine' : 'sawtooth', T.style === 'deep' ? 0.42 : 0.3, T.style === 'tech' ? 300 + 250 * (0.5 + 0.5 * Math.sin(mus.bars * 0.4)) : 520, out);
  }
  // pumping pad (ducks under every kick, the classic house "breathing")
  if (st % 4 === 0 && T.style !== 'tech') for (const k of [0, 2, 4, 6]) {
    const o = actx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = MIDI(deg(chord + k)); o.detune.value = (k - 3) * 4;
    const fl = actx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = breakdown ? 2200 : 900;
    const g = actx.createGain(), L = spb * 4; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + L * 0.55); g.gain.linearRampToValueAtTime(0.0001, t + L);
    o.connect(fl); fl.connect(g); g.connect(out); o.start(t); o.stop(t + L + 0.02);
  }
  // chord stabs
  if (T.stab && T.stab[st] === 'x' && !intro) {
    const cut = T.style === 'disco' ? 600 + 1800 * (0.5 + 0.5 * Math.sin(mus.bars * 0.7)) : T.style === 'piano' ? 4000 : 1800;
    for (const k of [0, 2, 4, 6]) {
      const f = MIDI(deg(chord + k) + 12);
      if (T.style === 'piano') { note(t, f, 0.5, 'triangle', 0.07, cut, out); note(t, f * 2, 0.25, 'sine', 0.025, cut, out); }
      else if (T.style === 'deep') { note(t, f, 0.45, 'sine', 0.06, cut, out); note(t, f * 3, 0.12, 'sine', 0.012, cut, out); }
      else note(t, f, spb * 1.4, 'sawtooth', 0.045, cut, out);
    }
  }
  // lead motif
  const m = mus.motif[(bar % 2) * 16 + st];
  if (m !== null && phrase >= 4 && T.lead !== 'none' && T.lead !== 'filter') {
    const f = MIDI(deg(chord + m) + 12);
    if (T.lead === 'pluck') { note(t, f * 2, 0.32, 'sine', 0.11, 6000, out); note(t, f * 5.4, 0.08, 'sine', 0.03, 9000, out); }
    else if (T.lead === 'rhodes' && st % 2 === 0) { note(t, f, 0.7, 'sine', 0.06, 2000, out); note(t, f * 2, 0.35, 'triangle', 0.02, 2000, out); }
    else if (T.lead === 'piano' && phrase >= 8 && st % 2 === 0) note(t, f * 2, 0.4, 'triangle', 0.06, 5000, out);
  }
}
// ================= shooting =================
const ray = new THREE.Raycaster();
const fxList = [];
// bullets vs world: slab test against the same boxes the physics uses (no per-triangle raycasts)
const rayN = new THREE.Vector3(); let rayS = null;
function rayWorld(o, d, far) {
  let best = far; rayS = null;
  for (const s of solids) {
    if (s.max.y >= 29 || s.nb) continue; // invisible boundary barriers / see-through blockers
    let t0 = 0, t1 = best, ok = true, ax = 'y';
    for (const a of ['x', 'y', 'z']) {
      const inv = 1 / (d[a] || 1e-9); let ta = (s.min[a] - o[a]) * inv, tb = (s.max[a] - o[a]) * inv;
      if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
      if (ta > t0) { t0 = ta; ax = a; } if (tb < t1) t1 = tb; if (t0 > t1) { ok = false; break; }
    }
    if (ok && t0 < best) { best = t0; rayS = s; rayN.set(0, 0, 0); rayN[ax] = d[ax] > 0 ? -1 : 1; }
  }
  return best;
}
// bullet holes: a small recycled pool of decals
const decalMat = new THREE.MeshBasicMaterial({ map: canvasTex(64, 64, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 1, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(10,8,6,1)'); g.addColorStop(0.35, 'rgba(25,20,15,.9)'); g.addColorStop(0.6, 'rgba(60,50,40,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); }, false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
const decals = []; let decalI = 0; const decalGeo = new THREE.PlaneGeometry(0.11, 0.11);
function bulletHole(p, n) {
  let d = decals[decalI]; if (!d) { d = new THREE.Mesh(decalGeo, decalMat); scene.add(d); decals[decalI] = d; }
  decalI = (decalI + 1) % 40; d.position.copy(p).addScaledVector(n, 0.004); d.lookAt(p.clone().add(n)); d.rotation.z = Math.random() * 6; d.visible = true;
}
const fxSphere = new THREE.SphereGeometry(1, 8, 6);
const boomLight = HIQ ? new THREE.PointLight(0xff8a30, 0, 18) : null; if (boomLight) scene.add(boomLight);
function tracer(a, b, color = 0xfff0a0) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color, transparent: true }));
  scene.add(l); fxList.push({ o: l, t: 0.12, max: 0.12 });
  const puff = new THREE.Mesh(fxSphere, new THREE.MeshBasicMaterial({ color: 0xffe9ff, transparent: true })); puff.userData.shared = true; puff.scale.setScalar(0.08);
  puff.position.copy(b); scene.add(puff); fxList.push({ o: puff, t: 0.3, max: 0.3, grow: true });
}
function sparks(p, color = 0xff3b3b, n = 6) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(fxSphere, new THREE.MeshBasicMaterial({ color, transparent: true })); m.userData.shared = true; m.scale.setScalar(0.04);
    m.position.copy(p); m.userData.v = new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3);
    scene.add(m); fxList.push({ o: m, t: 0.5, max: 0.5, vel: true });
  }
}
function explosion(p) {
  const s = new THREE.Mesh(fxSphere, new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true })); s.userData.shared = true; s.scale.setScalar(0.6);
  s.position.copy(p); scene.add(s); fxList.push({ o: s, t: 0.5, max: 0.5, grow: 2.2 });
  const s2 = new THREE.Mesh(fxSphere, new THREE.MeshBasicMaterial({ color: 0x5a4a50, transparent: true })); s2.userData.shared = true; s2.scale.setScalar(0.9); s2.position.copy(p); scene.add(s2); fxList.push({ o: s2, t: 1.1, max: 1.1, grow: 1.2, rise: true });
  if (boomLight) { boomLight.position.copy(p); boomLight.intensity = 30; setTimeout(() => boomLight.intensity = 0, 180); }
  sparks(p, 0xffc060, 14);
  const d = p.distanceTo(me.pos); boom(2, Math.max(0.15, 1 - d / 60)); if (d < 12) me.recoil = Math.max(me.recoil, 0.8 * (1 - d / 12));
}
function setSlot(i) {
  if (me.dead || i === me.slot) return;
  if (i === 2 && me.rockets <= 0) return;
  if (i < 2 && !me.loadout[i]) return;
  me.prevSlot = me.slot; me.slot = i; me.reloading = 0; me.cooldown = 0.3; me.swapT = 0.3; setScope(false);
  showVGun(); beep(500, 0.05, 0.08); updateHud();
}
function showVGun() { for (const k in vGunCache) vGunCache[k].visible = false; vGun(curId()).visible = true; applyMyCamo(); }
function setScope(on) { if (on && (me.dead || me.reloading > 0)) return; if (on && me.scoped) return; me.scoped = on; me.scopeT = 0; }
function startReload() {
  const w = curW();
  if (me.reloading > 0 || me.dead || w.rocket) return;
  if (me.ammo[me.slot] === w.mag) return;
  if (settings.zm && (w.melee || me.reserve[me.slot] <= 0)) return;
  me.reloading = w.reload; setScope(false); reloadSound(curId()); updateHud();
}
function targetsList() { const t = []; if (settings.zm) for (const z of ZM.zs.values()) if (!z.dead && z.st) t.push(...z.p.hitboxes); for (const pl of players.values()) if (!pl.dead && isEnemy(pl)) t.push(...pl.p.hitboxes); return t; }
function ownerOf(mesh) { if (mesh.userData.zid !== undefined) return 'z:' + mesh.userData.zid + ':' + (mesh.userData.limb || ''); for (const [id, pl] of players) if (pl.p.hitboxes.includes(mesh)) return id; return null; }
function syncCamera() { camera.position.set(me.pos.x, me.pos.y + me.h - 0.15, me.pos.z); camera.rotation.set(me.pitch, me.yaw, 0); camera.updateMatrixWorld(true); for (const pl of players.values()) pl.p.root.updateMatrixWorld(true); }
function tryFire(press) {
  if (mode !== 'play' || me.dead || classOpen) return;
  const w = curW(), id = curId();
  if (!press && !w.auto) return;
  if (me.cooldown > 0 || me.reloading > 0 || me.swapT > 0) return;
  if (w.rocket) { if (me.rockets <= 0) return; fireRocket(); return; }
  if (settings.zm && ZM.forging > 0) return;
  if (settings.zm && me.ammo[me.slot] <= 0 && me.reserve[me.slot] <= 0) { if (press) beep(900, 0.03, 0.08); return; }
  if (settings.zm && zFire(w, id)) return;
  if (me.ammo[me.slot] <= 0) { startReload(); return; }
  me.ammo[me.slot]--; me.cooldown = w.rate; me.firedT = 0.12;
  const ready = me.scoped && me.scopeT >= w.readyT;
  const spread = ready ? w.ads : w.hip * (me.onGround ? 1 : 1.5) * (sprinting ? 1.5 : 1);
  syncCamera();
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  dir.x += (Math.random() - 0.5) * spread * 2; dir.y += (Math.random() - 0.5) * spread * 2; dir.z += (Math.random() - 0.5) * spread * 2; dir.normalize();
  const origin = camera.getWorldPosition(new THREE.Vector3());
  ray.set(origin, dir); ray.far = w.range;
  const wallD = rayWorld(origin, dir, w.range);
  const hits = ray.intersectObjects(targetsList(), false).filter(h => h.distance < wallD);
  let end = origin.clone().addScaledVector(dir, wallD), victim = null, zone = null;
  if (hits.length) { end = hits[0].point; const o = ownerOf(hits[0].object); if (o) { victim = o; zone = hits[0].object.userData.zone; } }
  if (!victim && ready && w.magnet) { // quick-scope assist: a scoped sniper shot that grazes a player still connects
    let best = w.magnet;
    for (const [pid, pl] of players) {
      if (pl.dead || !isEnemy(pl)) continue;
      const c = pl.p.root.position.clone().add(new THREE.Vector3(0, 1.3, 0));
      const along = c.clone().sub(origin).dot(dir); if (along <= 0 || along > wallD) continue;
      const dist = origin.clone().addScaledVector(dir, along).distanceTo(c);
      if (dist < best) { best = dist; victim = pid; zone = 'body'; end = origin.clone().addScaledVector(dir, along); }
    }
  }
  if (Q.get("test")) window.__lastShot = { victim, zone, wallD, nh: hits.length, ready };
  if (victim) { dealDamage(victim, w.dmg[zone], zone === 'head', id); sparks(end, String(victim).startsWith('z:') ? 0x5a1a12 : 0xff3b3b); }
  if (w.coil && settings.zm) zCoilBlast(end, victim, w);
  else if (wallD < w.range) { const n = rayN.clone(), hs = rayS; if (hs && hs.car !== undefined && !settings.zm) { sparks(end, 0xffd080, 6); carDamage(hs.car, w.dmg.body, myId); } else { sparks(end, 0xffe0a0, 3); bulletHole(end, n); } }
  const vg = vGun(id); vg.add(flash); flash.position.copy(vg.userData.muzzle); flash.updateMatrixWorld(true);
  const muzzle = new THREE.Vector3(); flash.getWorldPosition(muzzle);
  tracer(muzzle, end, w.coil ? 0x8fd8ff : undefined);
  if (w.model !== 'revolver' && w.model !== 'rocket') { if (w.cat === 'SNIPER') setTimeout(() => ejectBrass(vg), 260); else ejectBrass(vg); }
  net({ t: 'fx', a: [origin.x, origin.y - 0.25, origin.z], b: [end.x, end.y, end.z], g: id });
  if (w.coil) zSnd('coil'); else gunSound(id); me.recoil = w.cat === 'SNIPER' ? 1 : w.cat === 'PISTOL' ? 0.55 : 0.35; me.recRoll = (Math.random() - 0.5) * (w.cat === 'SNIPER' ? 0.12 : 0.06);
  // recoil: per-weapon climb with a little sideways wander; most of it recovers when you stop firing
  const kick = { SNIPER: 0.03, AR: 0.0085, SMG: 0.006, PISTOL: 0.014 }[w.cat] || 0.01, adsK = ready ? 0.65 : 1;
  me.pitch = Math.min(1.5, me.pitch + kick * adsK); me.yaw += (Math.random() - 0.45) * kick * 0.5 * adsK; recoilPool += kick * adsK;
  camKick = Math.min(1, camKick + (w.cat === 'SNIPER' ? 1 : 0.35));
  { const fs = id === 'vandal' ? 0.35 : w.cat === 'SNIPER' || id === 'brick' ? 1.5 : w.cat === 'PISTOL' ? 0.8 : 1; flash.scale.setScalar(fs * (0.85 + Math.random() * 0.3)); flash.userData.front.rotation.z = Math.random() * 6.28; }
  flash.visible = true; flashLight.intensity = id === 'vandal' ? 1.5 : 6;
  setTimeout(() => { flash.visible = false; flashLight.intensity = 0; }, w.auto ? 40 : 55);
  if (w.cat === 'SNIPER') setTimeout(() => setScope(false), 70);
  if (me.ammo[me.slot] <= 0) setTimeout(startReload, 250);
  updateHud();
}
function dealDamage(victim, dmg, head, gun) {
  hitMarker(head);
  if (typeof victim === 'string' && victim.startsWith('z:')) { const zp = victim.split(':'); zHitLocal(+zp[1], dmg, head, gun, zp[2] || undefined); return; }
  const pl = players.get(victim); if (!pl) return; pl.hitFx = true;
  if (pl.bot) damageBot(victim, dmg, head, gun);
  else net({ t: 'hit', to: victim, d: dmg, h: head ? 1 : 0, g: gun });
}
let recoilPool = 0, camKick = 0;
function hitMarker(head) { const h = $('hit'); h.style.color = head ? '#ffd23f' : '#ffffff'; h.style.opacity = 1; setTimeout(() => h.style.opacity = 0, 160); hitSound(head); }

// rockets
const rockets = [];
const rocketGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8).rotateX(Math.PI / 2), rocketMat = M(0xff4f6a, 0.4, 0.3, { emissive: 0xff2040, emissiveIntensity: 0.6 });
function spawnRocket(pos, vel, mine) {
  const m = new THREE.Mesh(rocketGeo, rocketMat); m.position.copy(pos); m.lookAt(pos.clone().add(vel)); scene.add(m);
  const glow = new THREE.Mesh(fxSphere, new THREE.MeshBasicMaterial({ color: 0xffc060 })); glow.scale.set(0.09, 0.09, 0.09); glow.position.z = 0.28; m.add(glow);
  rockets.push({ m, vel: vel.clone(), mine, t: 0 });
}
function fireRocket() {
  syncCamera();
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  const pos = new THREE.Vector3(0.25, -0.15, -0.9).applyMatrix4(camera.matrixWorld);
  const vel = dir.multiplyScalar(38);
  spawnRocket(pos, vel, true);
  net({ t: 'rk', a: pos.toArray(), v: vel.toArray() });
  me.rockets--; me.cooldown = curW().rate; me.recoil = 1; gunSound('rocket');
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
    if (Math.random() < 0.6) { const sm = new THREE.Mesh(fxSphere, new THREE.MeshBasicMaterial({ color: 0xe8e0d8, transparent: true })); sm.userData.shared = true; sm.scale.setScalar(0.1); sm.position.copy(r.m.position); scene.add(sm); fxList.push({ o: sm, t: 0.6, max: 0.6, grow: 1.5 }); }
    if (hit) {
      const p = r.m.position.clone(); scene.remove(r.m); rockets.splice(i, 1); explosion(p);
      if (r.mine) {
        const R = 4.8;
        CARS.forEach((c, ci) => { if (!c.dead && Math.hypot(c.x - p.x, c.z - p.z) < 4.5 && p.y < c.H + 2) carDamage(ci, 400, myId); });
        for (const [pid, pl] of players) { if (pl.dead || !isEnemy(pl)) continue; const d = pl.p.root.position.clone().add(new THREE.Vector3(0, 1, 0)).distanceTo(p); if (d < R) dealDamage(pid, Math.round(140 * (1 - d / R) + 20), false, 'rocket'); }
        const dm = me.pos.clone().add(new THREE.Vector3(0, 1, 0)).distanceTo(p); if (dm < R) { takeHit(Math.round(60 * (1 - dm / R)), false, 'rocket', myId); me.vel.y += 7 * (1 - dm / R); }
      }
    }
  }
}

// ================= damage / death / scoring =================
function takeHit(d, head, gun, from) {
  if (settings.zm) { zTakeHit(d); return; }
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
  let gained = 0;
  if (killer && killer !== victim) { scores[killer] = (scores[killer] || 0) + 1; streaks[killer] = (streaks[killer] || 0) + 1; gained = 100 + (head ? 50 : 0) + ([3, 5, 10].includes(streaks[killer]) ? 150 : 0); points[killer] = (points[killer] || 0) + gained; }
  deaths[victim] = (deaths[victim] || 0) + 1; streaks[victim] = 0;
  const m = { t: 'kill', v: victim, k: killer, h: head ? 1 : 0, g: gun, sc: scores, pt: points, de: deaths, gp: gained };
  broadcast(m); applyKill(m); checkWin();
}
// points (CoD-style): +100 a kill, +50 headshot, +150 for a 3/5/10 streak. Kept by the host, shown on the leaderboard.
let points = {}, deaths = {}, streaks = {};
let ptsT = 0;
function pointsPopup(lines) {
  const el = $('pts'); el.innerHTML = lines.map((l, i) => `<div class="${i ? 'sub' : ''}">${l}</div>`).join('');
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  clearTimeout(ptsT); ptsT = setTimeout(() => el.classList.remove('pop'), 1600);
}
function applyKill(m) {
  scores = m.sc || scores; points = m.pt || points; deaths = m.de || deaths;
  if (m.k === myId && m.v !== myId) { const L = [`+${m.gp || 100}`, 'KILL']; if (m.h) L.push('HEADSHOT +50'); if ((m.gp || 0) - 100 - (m.h ? 50 : 0) >= 150) L.push('STREAK BONUS +150'); pointsPopup(L); killSound(); }
  if (m.h && m.v !== myId && m.g !== 'rocket') { const vp = players.get(m.v), kp = m.k === myId ? me.pos : players.get(m.k)?.p.root.position; headBurst(vp, kp); }
  else if (m.v !== myId) { const vp = players.get(m.v), kp = m.k === myId ? me.pos : players.get(m.k)?.p.root.position; if (vp && kp) { const dx = vp.p.root.position.x - kp.x, dz = vp.p.root.position.z - kp.z; vp.p.setDeathDir(dx, dz, m.g === 'rocket' || m.g === 'car' ? 2 : 1); } }
  const kn = nameOf(m.k), vn = nameOf(m.v), wn = WEAPONS[m.g]?.name || (m.g === 'car' ? 'CAR BLAST' : '');
  feed(m.k === m.v ? `${vn} blew themselves up` : `${kn} [${wn}]${m.h ? ' 💥' : ''} ${vn}`);
  if (m.k === myId && m.v !== myId) { me.streak++; applyMyCamo(true); }
  updateHud();
}
function applyMyCamo(announce) {
  const lvl = camoLevel(me.streak);
  if (announce && CAMOS[lvl] && me.streak === CAMOS[lvl].at) {
    const el = $('camoToast'); el.textContent = `✦ ${CAMOS[lvl].at} KILL STREAK · ${CAMOS[lvl].name} CAMO ✦`; setTimeout(() => el.textContent = '', 2500);
    beep(660, 0.12, 0.15, 'triangle'); setTimeout(() => beep(990, 0.18, 0.15, 'triangle'), 120);
  }
  for (const k in vGunCache) setGunCamo(vGunCache[k], settings.zm ? (me.loadout.some((l, i) => l === k && me.forged[i]) ? 3 : 0) : lvl);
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
function onReset() { roundOver = false; scores = {}; points = {}; deaths = {}; streaks = {}; me.streak = 0; applyMyCamo(); respawn(); big('NEW ROUND · first to ' + settings.target, 1800); updateHud(); }
function respawn() {
  if (settings.zm) { zRespawn(); return; }
  if (pendingClass) { myClass = pendingClass; pendingClass = null; }
  me.loadout = myClass.slice(); me.slot = 0; me.rockets = 0;
  let best = SPAWNS[0], bd = -1;
  for (const s of SPAWNS) {
    let dmin = 1e9; for (const pl of players.values()) if (isEnemy(pl)) dmin = Math.min(dmin, Math.hypot(s[0] - pl.p.root.position.x, s[1] - pl.p.root.position.y, s[2] - pl.p.root.position.z));
    const d = dmin + Math.random() * 6; if (d > bd) { bd = d; best = s; }
  }
  me.pos.set(best[0] + (Math.random() - 0.5), best[1] + 0.1, best[2] + (Math.random() - 0.5)); me.vel.set(0, 0, 0);
  me.yaw = Math.atan2(best[0], best[2]); me.pitch = 0;
  me.hp = 100; me.dead = false; me.h = PH; me.crouch = false; me.slideT = 0; touchCrouch = false; $('tCrouch')?.classList.remove('on'); me.ammo = [WEAPONS[me.loadout[0]].mag, WEAPONS[me.loadout[1]].mag]; me.reloading = 0; me.swapT = 0.3;
  showVGun(); updateHud();
}
let bigT = 0;
function big(text, ms) { $('big').textContent = text; clearTimeout(bigT); bigT = setTimeout(() => $('big').textContent = '', ms); }
function feed(text) { const d = document.createElement('div'); d.textContent = text; $('feed').prepend(d); while ($('feed').children.length > 5) $('feed').lastChild.remove(); setTimeout(() => d.remove(), 5000); }
function updateHud() {
  if (settings.zm) { zHud(); return; }
  const tgt = settings.target;
  $('mode').textContent = (settings.teams ? 'Red vs Blue' : 'Free for all') + ' · first to ' + tgt;
  if (settings.teams) {
    const mine = teamOf(myIdx);
    $('score').innerHTML = `<div class="pill red"><small>RED${mine === 0 ? ' · YOU' : ''}</small>${teamScore(0)}</div><div class="pill tgt"><small>TO</small>${tgt}</div><div class="pill blue"><small>BLUE${mine === 1 ? ' · YOU' : ''}</small>${teamScore(1)}</div>`;
  } else {
    let lead = 0, leadId = null; for (const id in scores) if (scores[id] > lead && id !== myId) { lead = scores[id]; leadId = id; }
    $('score').innerHTML = `<div class="pill me"><small>YOU</small>${scores[myId] || 0}</div><div class="pill tgt"><small>TO</small>${tgt}</div><div class="pill"><small>${leadId ? escapeHtml(nameOf(leadId)).toUpperCase() : 'RIVALS'}</small>${lead}</div>`;
  }
  const rows = [[myId, myName, myIdx], ...[...players].map(([id, p]) => [id, p.name, p.idx])].sort((a, b) => (points[b[0]] || 0) - (points[a[0]] || 0) || (scores[b[0]] || 0) - (scores[a[0]] || 0));
  $('board').innerHTML = `<div class="hd"><span>#</span><span>${rows.length} PLAYER${rows.length > 1 ? 'S' : ''}</span><span>SCORE</span><span>K</span><span>D</span></div>` + rows.map(([id, n, i], r) => `<div class="${id === myId ? 'mine' : ''}" style="color:${teamOf(i) ? '#8ec0ff' : '#ff9a9a'}"><span>${r + 1}</span><span>${escapeHtml(n)}</span><span>${points[id] || 0}</span><span>${scores[id] || 0}</span><span>${deaths[id] || 0}</span></div>`).join('');
  $('myPts').textContent = (points[myId] || 0) + ' PTS';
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
const MM_K = 512 / 72, MM_O = 36;
const mmBase = document.createElement('canvas'); mmBase.width = mmBase.height = 512;
{
  const x = mmBase.getContext('2d'), k = MM_K, o = MM_O;
  x.fillStyle = '#d9c39a'; x.fillRect(0, 0, 512, 512);
  x.fillStyle = '#55555c'; x.fillRect(0, (o - 4) * k, 512, 8 * k); // street
  const sorted = solids.filter(s => s.max.y < 29 && s.max.y > 0.1).sort((a, b) => a.max.y - b.max.y);
  for (const s of sorted) {
    const top = s.max.y, h = s.max.y - s.min.y;
    x.fillStyle = top > ROOF - 0.2 ? '#f2efe6' : top > F2 - 0.2 && h < 1 ? '#b98f62' : h > 2.5 ? '#7d8a8a' : h < 1.2 ? '#a08a6a' : '#6f7c6a';
    x.fillRect((s.min.x + o) * k, (s.min.z + o) * k, Math.max(2, (s.max.x - s.min.x) * k), Math.max(2, (s.max.z - s.min.z) * k));
  }
}
const mmCtx = $('minimap').getContext('2d');
const lastShot = new Map();
function drawMinimap() {
  const c = mmCtx, W = 256, k = MM_K, zoom = 0.75;
  c.clearRect(0, 0, W, W); c.save();
  c.translate(W / 2, W / 2); c.rotate(me.yaw); c.scale(zoom, zoom);
  c.translate(-(me.pos.x + MM_O) * k, -(me.pos.z + MM_O) * k);
  c.globalAlpha = 0.9; c.drawImage(mmBase, 0, 0); c.globalAlpha = 1;
  const now = performance.now();
  for (const [id, pl] of players) {
    if (pl.dead) continue;
    const friend = !isEnemy(pl), shot = now - (lastShot.get(id) || -1e9) < 2500;
    if (!friend && !shot && !pl.bot) continue;
    c.fillStyle = friend ? '#4d9dff' : '#ff3b3b';
    c.beginPath(); c.arc((pl.p.root.position.x + MM_O) * k, (pl.p.root.position.z + MM_O) * k, 9, 0, 7); c.fill();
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
// smooth remote movement: render other players ~120 ms in the past, interpolating between received snapshots
const INTERP = 120;
const lerpAng = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };
function sampleSnaps(pl, now) {
  const S = pl.snaps, rt = now - INTERP;
  while (S.length > 2 && S[1].t < rt - 500) S.shift();
  let b = 0; while (b < S.length && S[b].t < rt) b++;
  if (b === 0) { const s = S[0]; pl.target.set(s.p[0], s.p[1], s.p[2]); pl.yaw = s.y; pl.pitch = s.x; return; }
  if (b === S.length) { // ran out of data: extrapolate briefly from the last two snapshots
    const s1 = S[S.length - 1], s0 = S[S.length - 2] || s1, span = Math.max(1, s1.t - s0.t), k = Math.min(rt - s1.t, 150) / span;
    pl.target.set(s1.p[0] + (s1.p[0] - s0.p[0]) * k, s1.p[1] + (s1.p[1] - s0.p[1]) * Math.min(k, 0.5), s1.p[2] + (s1.p[2] - s0.p[2]) * k); pl.yaw = s1.y; pl.pitch = s1.x; return;
  }
  const a = S[b - 1], c = S[b], k = (rt - a.t) / Math.max(1, c.t - a.t);
  if (Math.hypot(c.p[0] - a.p[0], c.p[2] - a.p[2]) > 6) { pl.target.set(c.p[0], c.p[1], c.p[2]); pl.yaw = c.y; pl.pitch = c.x; return; } // respawn teleport
  pl.target.set(a.p[0] + (c.p[0] - a.p[0]) * k, a.p[1] + (c.p[1] - a.p[1]) * k, a.p[2] + (c.p[2] - a.p[2]) * k);
  pl.yaw = lerpAng(a.y, c.y, k); pl.pitch = a.x + (c.x - a.x) * k;
}
function updatePlayers(dt, t) {
  const now = performance.now();
  for (const pl of players.values()) {
    if (!pl.bot && !solo && now - pl.seen > 9000) { feed(pl.name + ' lost connection'); removePlayer(pl.id); if (isHost) broadcast({ t: 'leave', id: pl.id }); continue; }
    const r = pl.p.root; prevV.copy(r.position);
    if (!pl.bot && pl.snaps && pl.snaps.length) { sampleSnaps(pl, now); r.position.copy(pl.target); r.rotation.y = pl.yaw; }
    else {
      if (r.position.distanceTo(pl.target) > 6) r.position.copy(pl.target); else r.position.lerp(pl.target, Math.min(1, dt * 14));
      let dy = pl.yaw - r.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.rotation.y += dy * Math.min(1, dt * 14);
    }
    pl.p.arms.rotation.x = pl.pitch * 0.85; pl.p.head.rotation.x = pl.pitch * 0.45;
    const vx = (r.position.x - prevV.x) / Math.max(dt, 1e-3), vz = (r.position.z - prevV.z) / Math.max(dt, 1e-3), vy = (r.position.y - prevV.y) / Math.max(dt, 1e-3);
    const sp = Math.hypot(vx, vz);
    pl.speed += (sp - pl.speed) * Math.min(1, dt * 8);
    const fx = -Math.sin(r.rotation.y), fz = -Math.cos(r.rotation.y);
    const fwd = sp > 0.3 ? (vx * fx + vz * fz) / sp : 1, side = sp > 0.3 ? (vx * -fz + vz * fx) / sp : 0;
    pl.vy = (pl.vy || 0) + (vy - (pl.vy || 0)) * Math.min(1, dt * 10);
    pl.deadT = pl.dead ? (pl.deadT || 0) + dt : 0;
    pl.p.setJet(jetT > 0, !!pl.jet, t);
    const turn = ((pl.lastYaw ?? r.rotation.y) - r.rotation.y) / Math.max(dt, 1e-3); pl.lastYaw = r.rotation.y;
    pl.p.animate(dt, pl.speed, t, { turn: Math.abs(Math.atan2(Math.sin(turn * dt), Math.cos(turn * dt))) / Math.max(dt, 1e-3), hit: pl.hitFx, fwd, side, turnDir: -Math.sign(turn), air: Math.abs(pl.vy) > 1.5 ? pl.vy : 0, dead: pl.dead, deadT: pl.deadT, fired: pl.fired, reload: pl.reload, crouch: pl.c === 1, slide: pl.c === 2, sprint: pl.speed > 7.6 });
    // enemy footsteps you can hear (quiet when crouched, none when sliding or airborne)
    if (!pl.dead && pl.c !== 2 && Math.abs(pl.vy) < 1.5 && sp > 1.2) { pl.stepD = (pl.stepD || 0) + sp * dt; const stepL = sp > 7 ? 1.05 : 0.8; if (pl.stepD > stepL) { pl.stepD = 0; const d = r.position.distanceTo(me.pos); if (d < 28) footstep(r.position, (pl.c === 1 ? 0.25 : sp > 7 ? 1 : 0.65) * Math.pow(1 - d / 28, 1.6), false); } }
    pl.fired = false; pl.hitFx = false;
  }
}
// practice bots: real bodies (collision + gravity), walk between waypoints they can see, fight back lightly
function botBody(b) { if (!b.body) b.body = { pos: b.target.clone(), vel: new THREE.Vector3(), h: PH, onGround: false }; return b.body; }
function damageBot(id, d, head, gun, killer) {
  const b = players.get(id); if (b.dead) return;
  b.hp -= d; b.alert = 3;
  if (b.hp <= 0) {
    b.dead = true; hostDeath(id, killer || myId, head, gun);
    setTimeout(() => { b.hp = 100; b.dead = false; const s = SPAWNS[(Math.random() * SPAWNS.length) | 0]; const bd = botBody(b); bd.pos.set(s[0], s[1] + 0.05, s[2]); bd.vel.set(0, 0, 0); b.goal = null; b.target.copy(bd.pos); b.p.root.position.copy(bd.pos); }, 2200);
  }
}
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
function clearPath(a, b, y) { _o.set(a.x, a.y + y, a.z); _d.set(b.x - a.x, (b.y || a.y) + y - _o.y, b.z - a.z); const L = _d.length(); if (L < 0.01) return true; _d.divideScalar(L); return rayWorld(_o, _d, L) >= L - 0.05; }
function pickGoal(b, body) {
  const opts = [];
  for (const [x, z] of BOT_POINTS) { const g = new THREE.Vector3(x, body.pos.y, z); const d = Math.hypot(x - body.pos.x, z - body.pos.z); if (d < 2) continue; const ok = clearPath(body.pos, g, 0.4) && clearPath(body.pos, g, 1.2); opts.push({ g, d, ok }); }
  const vis = opts.filter(o => o.ok);
  if (vis.length) { vis.sort((p, q) => p.d - q.d); return vis[(Math.random() * Math.min(vis.length, 4)) | 0].g; }
  // nothing in sight (e.g. indoors): wander in a random open direction
  for (let k = 0; k < 8; k++) { const a = Math.random() * 6.28, g = new THREE.Vector3(body.pos.x + Math.cos(a) * 4, body.pos.y, body.pos.z + Math.sin(a) * 4); if (clearPath(body.pos, g, 0.4)) return g; }
  return new THREE.Vector3(0, 0, 0);
}
function updateBots(dt) {
  for (const b of players.values()) {
    if (!b.bot) continue;
    const body = botBody(b);
    if (b.dead) { body.vel.x = body.vel.z = 0; continue; }
    if (!b.gun) { b.gun = CLASS_IDS[(Math.random() * CLASS_IDS.length) | 0]; b.p.setGun(b.gun); b.shotT = 2; b.stuck = 0; }
    const toMe = Math.hypot(me.pos.x - body.pos.x, me.pos.z - body.pos.z);
    const sees = !me.dead && toMe < 32 && clearPath(body.pos, { x: me.pos.x, y: me.pos.y, z: me.pos.z }, 1.6);
    if (!b.goal || Math.hypot(b.goal.x - body.pos.x, b.goal.z - body.pos.z) < 1 || b.stuck > 1.2) { b.goal = pickGoal(b, body); b.stuck = 0; }
    let wx = b.goal.x - body.pos.x, wz = b.goal.z - body.pos.z; const L = Math.hypot(wx, wz) || 1; wx /= L; wz /= L;
    let sp = 5.2;
    if (sees) { // strafe while fighting
      b.strafe = (b.strafe || 1); if (Math.random() < dt * 0.6) b.strafe *= -1;
      const ex = (me.pos.x - body.pos.x) / toMe, ez = (me.pos.z - body.pos.z) / toMe;
      wx = wx * 0.3 + -ez * b.strafe * 0.7; wz = wz * 0.3 + ex * b.strafe * 0.7; sp = 3.6;
      b.yaw = Math.atan2(-(me.pos.x - body.pos.x), -(me.pos.z - body.pos.z));
      b.pitch = Math.atan2(me.pos.y - body.pos.y, toMe) * 0.8;
      b.shotT -= dt;
      if (b.shotT <= 0 && !roundOver) {
        b.shotT = 0.8 + Math.random() * 0.9; b.fired = true; gunSound(b.gun, Math.max(0.12, 0.8 - toMe / 60), body.pos);
        const hit = Math.random() < Math.max(0.12, 0.42 - toMe / 70) * (me.crouch ? 0.7 : 1) * (sprinting ? 0.7 : 1);
        const from = body.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), to = me.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * (hit ? 0.3 : 2), me.h * 0.75, (Math.random() - 0.5) * (hit ? 0.3 : 2)));
        tracer(from, to, 0xffc0a0);
        if (hit) takeHit(8 + ((Math.random() * 5) | 0), false, b.gun, b.id);
      }
    } else { b.pitch = 0; const tY = Math.atan2(-wx, -wz); let dy = tY - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * Math.min(1, dt * 6); }
    const acc = body.onGround ? 10 : 2;
    body.vel.x += (wx * sp - body.vel.x) * Math.min(1, acc * dt); body.vel.z += (wz * sp - body.vel.z) * Math.min(1, acc * dt);
    const before = body.pos.clone();
    const r = integrate(body, dt, 22);
    if (r.hitWall && body.onGround && Math.random() < 0.3) body.vel.y = 7.5; // hop small obstacles
    if (before.distanceTo(body.pos) < sp * dt * 0.25) b.stuck += dt; else b.stuck = Math.max(0, b.stuck - dt);
    if (body.pos.y < -5) { body.pos.set(0, 0.1, 0); body.vel.set(0, 0, 0); }
    b.target.copy(body.pos);
  }
}
// ================= items: hidden rocket launcher + jetpack event =================
const rocketPickup = new THREE.Group();
{ const g = makeGun('rocket'); g.scale.setScalar(1.3); rocketPickup.add(g); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.04, 8, 32), MAT.neonCyan); ring.rotation.x = Math.PI / 2; ring.position.y = -0.6; rocketPickup.add(ring); if (HIQ) { const L = new THREE.PointLight(0x4fe9ff, 5, 6); rocketPickup.add(L); } }
rocketPickup.position.copy(ROCKET_SPOT).add(new THREE.Vector3(0, 1.0, 0)); scene.add(rocketPickup);
let pickWait = 0;
function checkPickup(dt) {
  rocketPickup.visible = rocketAvail; rocketPickup.rotation.y += dt * 1.5; rocketPickup.position.x = ROCKET_SPOT.x; rocketPickup.position.z = ROCKET_SPOT.z; rocketPickup.position.y = ROCKET_SPOT.y + 1.0 + Math.sin(performance.now() / 400) * 0.1;
  pickWait -= dt;
  if (!rocketAvail || me.dead || pickWait > 0) return;
  if (me.pos.distanceTo(ROCKET_SPOT) < 1.6) { pickWait = 1.5; if (isHost) hostPick(myId); else net({ t: 'pick' }); }
}
function hostPick(id) {
  if (!rocketAvail) return;
  rocketAvail = false; broadcast({ t: 'items', rl: 0, by: id }); onItems({ rl: 0, by: id });
  if (id === myId) grantRocket(); else sendU(id, { t: 'grant', item: 'rl' });
  setTimeout(() => { const s = (rocketSpot + 1 + ((Math.random() * (ROCKET_SPOTS.length - 1)) | 0)) % ROCKET_SPOTS.length; rocketAvail = true; broadcast({ t: 'items', rl: 1, s }); onItems({ rl: 1, s }); }, 60000);
}
function grantRocket() { me.rockets = 4; me.prevSlot = me.slot === 2 ? 0 : me.slot; setSlotForce(2); big('🚀 SKYBREAKER RL — 4 rockets!', 2200); beep(880, 0.2, 0.15, 'triangle'); }
let rocketSpot = 0;
function setRocketSpot(i) { rocketSpot = i | 0; ROCKET_SPOT = ROCKET_SPOTS[rocketSpot] || ROCKET_SPOTS[0]; }
function onItems(m) { rocketAvail = !!m.rl; if (m.s !== undefined) setRocketSpot(m.s); if (!m.rl && m.by && m.by !== myId) feed(`${nameOf(m.by)} found the secret rocket launcher!`); if (m.rl) feed('🚀 The secret rocket launcher respawned somewhere new…'); }
let jetRollT = 20;
function hostJetRoll(dt) {
  if (!isHost || jetT > 0) return;
  jetRollT -= dt;
  if (jetRollT <= 0) { jetRollT = 20; if (Math.random() < (Q.get('jet') ? 1 : 0.05)) { const m = { t: 'jet', s: 30 }; broadcast(m); startJet(m); } }
}
function startJet(m) { jetT = m.s; big('🚀 JETPACKS FOR EVERYONE! Hold JUMP to fly', 3000); beep(520, 0.15, 0.15, 'triangle'); setTimeout(() => beep(780, 0.25, 0.15, 'triangle'), 150); }


// ================= destructible cars: host owns HP, everyone sees the same blast =================
const charMat = new THREE.MeshStandardMaterial({ color: 0x1b1715, roughness: 0.95, metalness: 0.2, map: TP.metal ? TP.metal.map : null });
const emberMat = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.9, emissive: 0xff4a10, emissiveIntensity: 0.35 });
const debrisGeo = new THREE.BoxGeometry(1, 1, 1), wheelDebGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.24, 14).rotateX(Math.PI / 2);
const debris = [], carFires = [];
let carFixQ = [];
const carFireLight = HIQ ? new THREE.PointLight(0xff7a30, 0, 10, 2) : null; if (carFireLight) scene.add(carFireLight); // one shared light, made up front so nothing recompiles mid-fight
function carDamage(i, d, by) {
  const c = CARS[i]; if (!c || c.dead) return;
  c.flash = 0.08; // little spark on the client that shot it
  if (solo || isHost) hostCarDamage(i, d, by || myId); else net({ t: 'car', i, d });
}
function hostCarDamage(i, d, by) {
  const c = CARS[i]; if (!c || c.dead) return;
  c.hp -= Math.max(0, Math.min(600, +d || 0));
  if (c.hp <= 0) { const m = { t: 'carboom', i, k: by }; broadcast(m); onCarBoom(m); carFixQ.push({ i, at: performance.now() + 45000 }); }
  else if (c.hp < 110 && !c.smoking) { c.smoking = true; broadcast({ t: 'carsmoke', i }); }
}
function carCenter(c) { return new THREE.Vector3(c.x, c.H * 0.55, c.z); }
// soft billboard particles (linear growth, eased fade) so fire and smoke read as volume, not balls
const softTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.75)'); g.addColorStop(0.7, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; x.beginPath(); x.arc(32 + (Math.random() - 0.5) * 36, 32 + (Math.random() - 0.5) * 36, 3 + Math.random() * 7, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const parts = [];
function part(p, s0, s1, life, col, add, vel, op = 1, grav = 0) {
  if (parts.length > (HIQ ? 260 : 120)) return;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: col, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: !add, rotation: Math.random() * 6.28 }));
  sp.position.copy(p); sp.scale.setScalar(s0); scene.add(sp);
  parts.push({ sp, s0, s1, t: 0, life, v: vel || new THREE.Vector3(), op, add, grav });
}
function fireball(p, s, life, col) { part(p, s * 0.6, s * 2.4, life, col, true, new THREE.Vector3((Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2)); }
function smokePuff(p, s, life, dark) { part(p, s, s * 3.2, life, dark ? 0x26221f : 0x77706a, false, new THREE.Vector3((Math.random() - 0.5) * 0.6 + 0.4, 1.2 + Math.random() * 0.8, (Math.random() - 0.5) * 0.6), dark ? 0.85 : 0.55); }
function updateParts(dt) {
  for (let k = parts.length - 1; k >= 0; k--) {
    const q = parts[k]; q.t += dt; const u = q.t / q.life;
    if (u >= 1) { scene.remove(q.sp); q.sp.material.dispose(); parts.splice(k, 1); continue; }
    q.v.y -= q.grav * dt; q.sp.position.addScaledVector(q.v, dt); q.v.multiplyScalar(1 - dt * 0.6);
    q.sp.scale.setScalar(q.s0 + (q.s1 - q.s0) * (1 - (1 - u) * (1 - u)));
    q.sp.material.opacity = q.op * (u < 0.1 ? u / 0.1 : 1 - (u - 0.1) / 0.9);
    if (q.add) q.sp.material.color.lerp(_ember, dt * 2.5);
  }
}
const _ember = new THREE.Color(0x401008);
function onCarBoom(m) {
  const c = CARS[m.i]; if (!c || c.dead) return;
  const p = carCenter(c);
  // fireball core, rolling flame, black smoke column, shockwave ring
  fireball(p, 2.2, 0.3, 0xfff1c0);
  for (let k = 0; k < 9; k++) fireball(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 1.8, (Math.random() - 0.5) * 2)), 0.9 + Math.random() * 0.9, 0.5 + Math.random() * 0.5, k % 3 ? 0xff7a20 : 0xffb040);
  for (let k = 0; k < 14; k++) setTimeout(() => smokePuff(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3)), 1.0 + Math.random(), 4 + Math.random() * 2, true), 80 + k * 70);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.0, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe0b0, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  ring.position.set(c.x, 0.08, c.z); scene.add(ring); fxList.push({ o: ring, t: 0.45, max: 0.45, grow: 2.6 });
  if (boomLight) { boomLight.position.copy(p).y += 1.5; boomLight.intensity = 40; setTimeout(() => boomLight.intensity = 14, 120); setTimeout(() => boomLight.intensity = 0, 420); }
  sparks(p, 0xffc060, 26);
  // debris: body panels, glass and all four wheels thrown with real gravity and bounces
  const paint = new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.5, metalness: 0.4 });
  for (let k = 0; k < 16; k++) {
    const isW = k < 4, mesh = new THREE.Mesh(isW ? wheelDebGeo : debrisGeo, isW ? MAT.tire : k % 3 === 0 ? charMat : k % 5 === 0 ? MAT.glass : paint);
    if (!isW) mesh.scale.set(0.15 + Math.random() * 0.45, 0.04 + Math.random() * 0.08, 0.15 + Math.random() * 0.4);
    mesh.position.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.3, (Math.random() - 0.5) * 1.5)); mesh.castShadow = true;
    const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 6;
    debris.push({ m: mesh, v: new THREE.Vector3(Math.cos(a) * sp, 4 + Math.random() * 6, Math.sin(a) * sp), w: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12), t: 14 + Math.random() * 6, r: isW ? 0.38 : 0.06 });
    scene.add(mesh);
  }
  const d = p.distanceTo(me.pos); boom(2, Math.max(0.2, 1.2 - d / 60)); setTimeout(() => boom(1, Math.max(0.1, 0.8 - d / 70)), 140);
  if (d < 25) { me.recoil = Math.max(me.recoil, 1.4 * (1 - d / 25)); camKick = Math.max(camKick, 3 * (1 - d / 25)); }
  wreckCar(m.i, true);
  // area damage: each client hurts only itself; the host hurts the bots
  const R = 7, dm = me.pos.clone().add(new THREE.Vector3(0, 1, 0)).distanceTo(p);
  if (dm < R && mode === 'play') { takeHit(Math.round(130 * (1 - dm / R) + 10), false, 'car', m.k); const push = me.pos.clone().sub(p).setY(0).normalize().multiplyScalar(9 * (1 - dm / R)); me.vel.add(push); me.vel.y += 6 * (1 - dm / R); }
  if (isHost || solo) for (const [pid, pl] of players) { if (!pl.bot || pl.dead) continue; const db = pl.p.root.position.clone().add(new THREE.Vector3(0, 1, 0)).distanceTo(p); if (db < R) damageBot(pid, Math.round(130 * (1 - db / R) + 10), false, 'car', m.k); }
  feed('💥 ' + (m.k ? nameOf(m.k) + ' blew up a car' : 'A car exploded'));
}
function wreckCar(i, fresh) {
  const c = CARS[i]; if (!c || c.dead) return;
  c.dead = true; c.hp = 0; c.smoking = false; c.mats = [];
  c.g.traverse(o => { if (o.isMesh) { c.mats.push([o, o.material, o.visible]); if (o.material === MAT.glass) o.visible = false; else o.material = Math.random() < 0.18 ? emberMat : charMat; } });
  c.rot0 = [c.g.position.y, c.g.rotation.x, c.g.rotation.z];
  c.g.position.y = -0.22; c.g.rotation.z += (Math.random() - 0.5) * 0.12; c.g.rotation.x += (Math.random() - 0.5) * 0.08;
  c.burn = fresh ? 14 : 4; c.fireT = 0;
  if (carFireLight) { carFireLight.position.set(c.x, 1.5, c.z); c.fl = carFireLight; }
}
function fixCar(i) {
  const c = CARS[i]; if (!c || !c.dead) return;
  for (const [o, mt, v] of c.mats || []) { o.material = mt; o.visible = v; }
  if (c.rot0) { c.g.position.y = c.rot0[0]; c.g.rotation.x = c.rot0[1]; c.g.rotation.z = c.rot0[2]; }
  c.dead = false; c.hp = 260; c.burn = 0; c.smoking = false; if (c.fl) { c.fl.intensity = 0; c.fl = null; }
  smokePuff(carCenter(c), 1.6, 0.8, false);
}
function updateCars(dt) {
  updateParts(dt);
  const now = performance.now();
  if ((isHost || solo) && carFixQ.length) carFixQ = carFixQ.filter(q => { if (now < q.at) return true; if (!solo) broadcast({ t: 'carfix', i: q.i }); fixCar(q.i); return false; });
  for (const c of CARS) {
    if (c.flash > 0) { c.flash -= dt; }
    if (c.dead && c.burn > 0) {
      c.burn -= dt; c.fireT -= dt;
      if (c.fl) c.fl.intensity = 14 * Math.min(1, c.burn / 3) * (0.7 + Math.random() * 0.5);
      if (c.fireT <= 0) {
        c.fireT = 0.09;
        const p = new THREE.Vector3(c.x + (Math.random() - 0.5) * 2.4, 0.9 + Math.random() * 0.5, c.z + (Math.random() - 0.5) * 1.2);
        if (c.burn > 2) fireball(p, 0.45 + Math.random() * 0.4, 0.55, Math.random() < 0.5 ? 0xff6a18 : 0xffa030);
        if (Math.random() < 0.5) smokePuff(p.add(new THREE.Vector3(0, 0.8, 0)), 0.5 + Math.random() * 0.4, 3.2, true);
      }
    } else if (c.dead && c.fl) { c.fl.intensity = 0; c.fl = null; }
    if (!c.dead && c.smoking && Math.random() < dt * 6) smokePuff(new THREE.Vector3(c.x + (Math.random() - 0.5), c.H + 0.1, c.z + (Math.random() - 0.5)), 0.3, 2, false);
  }
  for (let k = debris.length - 1; k >= 0; k--) {
    const b = debris[k]; b.t -= dt;
    const fl = (b.floor || 0) + b.r;
    if (b.m.position.y > fl + 0.001 || b.v.y > 0) {
      b.v.y -= 22 * dt; b.m.position.addScaledVector(b.v, dt);
      b.m.rotation.x += b.w.x * dt; b.m.rotation.y += b.w.y * dt; b.m.rotation.z += b.w.z * dt;
      if (b.m.position.y < fl) { b.m.position.y = fl; if (Math.abs(b.v.y) > 2) { b.v.y *= -0.35; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(0.5); } else { b.v.set(0, 0, 0); } }
    }
    if (b.t < 1) b.m.scale.multiplyScalar(1 - dt * 2);
    if (b.t <= 0) { scene.remove(b.m); if (!b.keepMat && b.m.material !== MAT.tire && b.m.material !== charMat && b.m.material !== MAT.glass) b.m.material.dispose(); debris.splice(k, 1); }
  }
}
// engine: compile every shader the fight can need up front, so the first explosion, muzzle flash or wreck never hitches
function warmShaders() {
  const g = new THREE.Group(); g.position.copy(camera.position);
  for (const m of [charMat, emberMat, brassMat, flashMatF, flashMatS, MAT.tire, MAT.glass]) g.add(new THREE.Mesh(fxSphere, m));
  g.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));
  g.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, transparent: true, depthWrite: false })));
  scene.add(g); try { renderer.compile(scene, camera); } catch (e) {} scene.remove(g);
}

// ================= cartoon gore: headshot kills burst the felt head like a watermelon (stuffing, felt chunks, splat) =================
let goreOn = true; // always on (the user asked for the toggle to go)
function setGore(on) { goreOn = on; localStorage.setItem('pb_gore', on ? '1' : '0'); }
const chunkGeos = [0, 1, 2].map(k => { const g = new THREE.IcosahedronGeometry(1, 1); const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { const f = 0.7 + 0.5 * Math.abs(Math.sin(i * 12.9898 + k * 78.233)); pa.setXYZ(i, pa.getX(i) * f, pa.getY(i) * f * 0.6, pa.getZ(i) * f); } g.computeVertexNormals(); return g; });
const stuffMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ec, roughness: 1, map: TP.cloth.map });
const innerMat = new THREE.MeshStandardMaterial({ color: 0xc0283a, roughness: 0.9, map: TP.felt.map }); // red felt lining inside the head
const eyeGeo = new THREE.SphereGeometry(0.085, 14, 10);
const splatTex = canvasTex(256, 256, (x, w) => {
  x.translate(w / 2, w / 2);
  const blob = (r, n, jit) => { x.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, rr = r * (1 + (Math.random() - 0.5) * jit); x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.closePath(); x.fill(); };
  x.fillStyle = 'rgba(255,255,255,0.95)'; blob(60, 24, 0.55);
  for (let i = 0; i < 16; i++) { const a = Math.random() * 7, d = 60 + Math.random() * 55, r = 5 + Math.random() * 16; x.save(); x.translate(Math.cos(a) * d, Math.sin(a) * d); blob(r, 10, 0.5); x.restore(); x.fillRect(Math.cos(a) * 30, Math.sin(a) * 30, Math.cos(a) * (d - 30), 3); }
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; x.fillRect((Math.random() - 0.5) * 220, (Math.random() - 0.5) * 220, 3, 3); }
}, false);
const splats = []; const splatGeo = new THREE.PlaneGeometry(1, 1);
function splat(p, n, color, size) {
  const m = new THREE.Mesh(splatGeo, new THREE.MeshStandardMaterial({ map: splatTex, color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, roughness: 0.55 }));
  m.position.copy(p).addScaledVector(n, 0.01); m.lookAt(p.clone().add(n)); m.rotateZ(Math.random() * 6.28); m.scale.setScalar(size); scene.add(m);
  splats.push({ m, t: 22 }); if (splats.length > 14) { const o = splats.shift(); scene.remove(o.m); o.m.material.dispose(); }
}
function floorBelow(p) { _gO.copy(p); const d = rayWorld(_gO, _gDown, 12); return d < 12 ? p.y - d : 0; }
const _gO = new THREE.Vector3(), _gDown = new THREE.Vector3(0, -1, 0), _gDir = new THREE.Vector3();
function headBurst(pl, fromPos) {
  if (!goreOn || !pl || !pl.p.burstHead) return;
  const hp = pl.p.burstHead(); const fl = floorBelow(hp);
  const dir = _gDir.copy(hp).sub(fromPos || hp.clone().add(new THREE.Vector3(0, 0, 1))).setY(0).normalize();
  pl.p.setDeathDir(dir.x, dir.z, 1.4);
  // pop: white stuffing cloud + a bright felt flash
  part(hp, 0.35, 2.2, 0.4, 0xffffff, false, new THREE.Vector3(), 0.95); part(hp, 0.2, 1.2, 0.25, new THREE.Color(pl.p.furMat.color).getHex(), false, new THREE.Vector3(), 0.9);
  for (let k = 0; k < 18; k++) { const v = new THREE.Vector3((Math.random() - 0.5) * 5, 1.5 + Math.random() * 4, (Math.random() - 0.5) * 5).addScaledVector(dir, 3); part(hp.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3)), 0.18 + Math.random() * 0.2, 0.5 + Math.random() * 0.4, 1.4 + Math.random() * 1.2, 0xfffaf0, false, v, 0.95, 7); }
  // felt chunks, red lining, stuffing wads, both googly eyes, the pom-pom nose: real bouncing physics
  const mats = [pl.p.furMat, pl.p.furMat, pl.p.furMat, innerMat, stuffMat, stuffMat, pl.p.hairMat];
  for (let k = 0; k < (HIQ ? 22 : 14); k++) {
    const m = new THREE.Mesh(chunkGeos[k % 3], mats[k % mats.length]); const s = 0.04 + Math.random() * 0.07; m.scale.setScalar(s); m.position.copy(hp); m.castShadow = k < 6;
    const v = new THREE.Vector3((Math.random() - 0.5) * 7, 2 + Math.random() * 6, (Math.random() - 0.5) * 7).addScaledVector(dir, 4 + Math.random() * 3);
    scene.add(m); debris.push({ m, v, w: new THREE.Vector3(Math.random() * 15, Math.random() * 15, Math.random() * 15), t: 10 + Math.random() * 5, r: s * 0.6, floor: fl, keepMat: true });
  }
  for (const [mat, g, sc] of [[PUP.white, eyeGeo, 1], [PUP.white, eyeGeo, 1], [pl.p.noseMat, eyeGeo, 0.8]]) {
    const m = new THREE.Mesh(g, mat); m.scale.setScalar(sc); m.position.copy(hp); scene.add(m);
    if (mat === PUP.white) { const pu = new THREE.Mesh(_sph, PUP.pupil); pu.scale.setScalar(0.04); pu.position.z = -0.065; m.add(pu); }
    debris.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 6, 4 + Math.random() * 4, (Math.random() - 0.5) * 6).addScaledVector(dir, 3), w: new THREE.Vector3(Math.random() * 20, Math.random() * 20, 0), t: 12, r: 0.085 * sc, floor: fl, keepMat: true });
  }
  // splats: on the floor under the body and on whatever wall is right behind the head
  splat(new THREE.Vector3(hp.x + dir.x * 0.8, fl + 0.005, hp.z + dir.z * 0.8), new THREE.Vector3(0, 1, 0), new THREE.Color(pl.p.furMat.color).lerp(new THREE.Color(0xffffff), 0.25), 1.6 + Math.random() * 0.6);
  _gO.copy(hp); const wd = rayWorld(_gO, dir, 4); if (wd < 4) splat(hp.clone().addScaledVector(dir, wd), rayN.clone(), new THREE.Color(pl.p.furMat.color), 1.2);
  const d = hp.distanceTo(me.pos); squelch(Math.max(0.15, 1 - d / 50));
}
function squelch(vol) { if (!actx) return; const t = actx.currentTime; tone(t, 0.12, { f: 180, f2: 60, vol: 0.5 * vol }); nz(t, 0.25, { type: 'bandpass', f: 700, f2: 250, q: 2.5, vol: 0.45 * vol }); nz(t + 0.02, 0.4, { type: 'lowpass', f: 1800, f2: 300, vol: 0.25 * vol }); tone(t + 0.05, 0.08, { f: 900, f2: 1400, type: 'triangle', vol: 0.12 * vol }); }
function updateGore(dt) { for (const s of splats) { s.t -= dt; if (s.t < 3) s.m.material.opacity = Math.max(0, s.t / 3); } }

// ================= lighting: baked interior light probes + ULTRA screen-space ray-marched reflections (desktop) =================
// Honest note: true hardware ray tracing isn't available in phone browsers. ULTRA ray-marches the depth buffer (SSR) for
// reflections on floors, counters, glass and the ocean; interiors get baked reflection/irradiance probes captured inside the house.
function bakeInteriorProbes() {
  const probe = (x, y, z) => { const rt = new THREE.WebGLCubeRenderTarget(HIQ ? 128 : 64, { type: THREE.HalfFloatType }); const cc = new THREE.CubeCamera(0.1, 60, rt); cc.position.set(x, y, z); scene.add(cc); view.visible = false; cc.update(renderer, scene); view.visible = true; scene.remove(cc); const t = pmrem.fromCubemap(rt.texture).texture; rt.dispose(); return t; };
  const down = probe(-5, 1.5, -12.2), up = probe(-5, F2 + 1.5, -12.2);
  for (const m of [MAT.floor, MAT.wallIn, MAT.ceil, MAT.cabinet, MAT.cabinet2, MAT.darkwood, MAT.counter, MAT.steel, MAT.screen, MAT.tile, MAT.sofa, MAT.fabricY, MAT.curtain, MAT.white, MAT.dark, ...MAT.books]) if (m) { m.envMap = down; m.envMapIntensity = 1.35; m.needsUpdate = true; }
  for (const m of [MAT.wallIn2, MAT.mattress, MAT.blanket, MAT.fabricR, MAT.fabricG]) if (m) { m.envMap = up; m.envMapIntensity = 1.35; m.needsUpdate = true; }
  MAT.floor.roughness = 0.75; MAT.counter.roughness = 0.22; MAT.tile.roughness = 0.18;
}
let gfx = HIQ ? (localStorage.getItem('pb_gfx') || 'high') : 'auto', ssr = null;
function setGfx(mode) {
  if (!composer) return; gfx = mode; localStorage.setItem('pb_gfx', mode);
  if (mode === 'ultra') {
    if (!ssr) {
      const sel = [...STATIC_MESH.entries()].filter(([m]) => [MAT.floor, MAT.counter, MAT.tile, MAT.screen, MAT.steel, MAT.glass, MAT.road, MAT.chrome].includes(m)).map(([, me]) => me);
      scene.traverse(o => { if (o.isMesh && o.material === MAT.water) sel.push(o); });
      ssr = new SSRPass({ renderer, scene, camera, width: innerWidth, height: innerHeight, selects: sel, groundReflector: null });
      ssr.thickness = 0.05; ssr.maxDistance = 30; ssr.opacity = 0.4; ssr.blur = true; ssr.fresnel = true; ssr.distanceAttenuation = true; ssr.infiniteThick = false;
    }
    composer.passes[0] = ssr; ssr.setSize(innerWidth * dpr, innerHeight * dpr);
  } else composer.passes[0] = basePass;
  const b = $('bGfx'); if (b) b.textContent = mode === 'ultra' ? 'GFX ULTRA' : mode === 'high' ? 'GFX HIGH' : 'GFX AUTO';
}

// ================= mirrors: a full-body copy of you that only the mirrors can see =================
let selfP = null, mirFrame = -1, mirTick = 0;
function setupMirrors() {
  if (!MIRRORS.length) return;
  for (const mir of MIRRORS) {
    const orig = mir.onBeforeRender;
    mir.onBeforeRender = function (r, sc, cam) {
      if (mirFrame === mirTick) return; // render the reflection at most once per frame (post passes re-render the scene)
      mirFrame = mirTick;
      const vv = view.visible; view.visible = false; if (selfP) selfP.root.visible = !me.dead && mode === 'play';
      orig.call(this, r, sc, cam);
      view.visible = vv; if (selfP) selfP.root.visible = false;
    };
  }
}
function updateSelfPuppet(dt, t, speed) {
  mirTick++;
  const near = MIRRORS.some(m => m.position.distanceToSquared(me.pos) < 64);
  if (!near || mode !== 'play') return;
  if (!selfP) { selfP = makePuppet(myIdx || 0, myName || 'You'); selfP.tag.visible = false; selfP.root.visible = false; scene.add(selfP.root); for (const h of selfP.hitboxes) h.visible = false; }
  selfP.setGun(curId()); selfP.root.position.copy(me.pos); selfP.root.rotation.y = me.yaw;
  selfP.arms.rotation.x = me.pitch * 0.85; selfP.head.rotation.x = me.pitch * 0.45;
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), sp = Math.max(0.01, speed);
  selfP.animate(dt, speed, t, { fwd: (me.vel.x * fx + me.vel.z * fz) / sp, side: (me.vel.x * -fz + me.vel.z * fx) / sp, air: me.onGround ? 0 : me.vel.y, dead: me.dead, fired: me.firedT > 0.1, reload: me.reloading > 0, crouch: me.crouch && me.slideT <= 0, slide: me.slideT > 0, sprint: sprinting });
  selfP.root.visible = false; // only the mirrors switch it on, for their own render
}
// ================= "Unstitched": feral beach puppets, built from scratch for Zombies =================
// One shared felt material with vertex colors (one draw call per bone), a real skeleton
// (hips > spine > neck > head/jaw, shoulder > elbow, hip > knee > foot), limbs that come off,
// and a procedural animation set: shamble with a limp, jog, sprint, three attacks + a bite,
// window tearing, vaulting, rising from the dirt, flinches, crawling and ragdoll-style deaths.
const ZFELT = std(TP.felt, { vertexColors: true, roughness: 1, envMapIntensity: 0.5 });
const ZGLOW = [new THREE.MeshBasicMaterial({ color: 0xff4a1a }), new THREE.MeshBasicMaterial({ color: 0xc8ff3a })];
const ZHITM = new THREE.MeshBasicMaterial({ visible: false });
const ZVAR = [
  { skin: 0x7d9868, top: 0xd8503c, bot: 0x3d5a8a, hair: 0x3a2a1a, shoe: 0x4a3426, sleeve: 1, glow: 0 }, // beach shirt + jeans
  { skin: 0x8c9e8a, top: 0xe23b2b, bot: 0xf1c232, hair: 0xd9c27a, shoe: 0x2b2b2b, sleeve: 0, glow: 1 }, // lifeguard tank + shorts
  { skin: 0x6f8f78, top: 0xb9a98a, bot: 0x56703f, hair: 0x5a5a5a, shoe: 0x3a2a1f, sleeve: 2, glow: 0 }, // fisherman overalls
  { skin: 0x9aa684, top: 0x2fa6b8, bot: 0xd6c6a6, hair: 0x1f1a17, shoe: 0xe8e2d6, sleeve: 1, glow: 1 }, // tourist
];
const zhash = i => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
function zgeo(parts) { // [geometry, color, x, y, z, rx, ry, rz, sx, sy, sz] -> one merged, vertex-coloured geometry
  const list = parts.map(([g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1]) => {
    g = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const j = 0.86 + 0.22 * zhash(i + x * 31 + y * 17); a[i * 3] = col.r * j; a[i * 3 + 1] = col.g * j; a[i * 3 + 2] = col.b * j; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  });
  return mergeGeometries(list, false);
}
const zSph = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h), zCyl = (a, b, h, n = 9) => new THREE.CylinderGeometry(a, b, h, n), zRB = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, r), zIco = r => new THREE.IcosahedronGeometry(r, 0), zCone = (r, h) => new THREE.ConeGeometry(r, h, 5);
const ZGEO = [];
function zGeos(v) {
  if (ZGEO[v]) return ZGEO[v];
  const V = ZVAR[v], dark = new THREE.Color(V.skin).multiplyScalar(0.55).getHex(), stitch = 0x221a14, stuff = 0xf4efe2, red = 0x8e1c22, tooth = 0xe8dcae;
  const G = {};
  G.pelvis = zgeo([[zRB(0.36, 0.24, 0.25, 0.07), V.bot, 0, 0, 0], [zRB(0.38, 0.05, 0.27, 0.02), 0x2a2018, 0, 0.1, 0], [zRB(0.06, 0.04, 0.02, 0.01), 0xb8a060, 0, 0.1, -0.135]]);
  // torso: shirt or tank, a rip at the belly with stuffing spilling out, a felt patch with big stitches, ragged hem
  const T = [[zCyl(0.205, 0.17, 0.5, 10), V.top, 0, 0.25, 0, 0, 0, 0, 1, 1, 0.74], [zSph(0.2, 10, 6), V.top, 0, 0.47, 0, 0, 0, 0, 1.12, 0.45, 0.8],
    [zSph(0.07, 8, 6), V.skin, 0, 0.52, -0.05, 0, 0, 0, 1.3, 0.6, 1], // collar / throat skin
    [zRB(0.13, 0.11, 0.02, 0.01), V.skin, 0.05, 0.16, -0.135], [zIco(0.05), stuff, 0.06, 0.16, -0.145], [zIco(0.035), stuff, 0.02, 0.12, -0.15], [zIco(0.03), stuff, 0.09, 0.2, -0.14],
    [zRB(0.12, 0.1, 0.02, 0.01), new THREE.Color(V.top).offsetHSL(0.45, 0, -0.1).getHex(), -0.08, 0.34, -0.148, 0, 0, 0.2]];
  for (let k = 0; k < 4; k++) T.push([new THREE.BoxGeometry(0.035, 0.008, 0.012), stitch, -0.13 + k * 0.03, 0.34 + (k % 2) * 0.012, -0.16, 0, 0, 0.6]);
  for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; T.push([new THREE.BoxGeometry(0.07, 0.09 + zhash(k + v) * 0.08, 0.02), V.top, Math.sin(a) * 0.17, -0.02, Math.cos(a) * 0.13, 0.25 * Math.cos(a), a, 0]); }
  if (v === 2) T.push([new THREE.BoxGeometry(0.03, 0.42, 0.02), V.bot, -0.1, 0.3, -0.15], [new THREE.BoxGeometry(0.03, 0.42, 0.02), V.bot, 0.1, 0.3, -0.15], [zRB(0.26, 0.2, 0.02, 0.01), V.bot, 0, 0.12, -0.15]);
  G.torso = zgeo(T);
  G.neck = zgeo([[zCyl(0.055, 0.065, 0.14, 8), V.skin, 0, 0.05, 0], [new THREE.BoxGeometry(0.012, 0.1, 0.012), stitch, 0.04, 0.05, -0.04, 0, 0, 0.3]]);
  // head: lumpy cranium, heavy brow, sunken sockets, one sewn-on button eye, a crooked nose, torn ear, stitched scalp seam, stringy yarn hair, upper teeth
  const H = [[zSph(0.155, 12, 10), V.skin, 0, 0.1, 0, 0, 0, 0, 1, 1.08, 1.1], [zSph(0.07, 8, 6), V.skin, 0.06, 0.2, 0.03, 0, 0, 0, 1, 0.7, 1],
    [zRB(0.25, 0.05, 0.07, 0.02), dark, 0, 0.15, -0.135, 0.15, 0, 0.06], [zSph(0.05, 8, 6), 0x1c1410, -0.06, 0.1, -0.14, 0, 0, 0, 1, 0.9, 0.5], [zSph(0.05, 8, 6), 0x1c1410, 0.06, 0.1, -0.14, 0, 0, 0, 1, 0.9, 0.5],
    [zCyl(0.045, 0.045, 0.02, 10), 0x2a2a30, -0.06, 0.1, -0.165, Math.PI / 2, 0, 0], [zCyl(0.05, 0.05, 0.012, 10), 0x6a6a70, -0.06, 0.1, -0.16, Math.PI / 2, 0, 0],
    [new THREE.BoxGeometry(0.05, 0.006, 0.01), stitch, -0.06, 0.1, -0.178, 0, 0, 0.785], [new THREE.BoxGeometry(0.05, 0.006, 0.01), stitch, -0.06, 0.1, -0.178, 0, 0, -0.785],
    [zSph(0.035, 8, 6), dark, 0.015, 0.05, -0.17, 0, 0, 0.4, 1, 1.3, 1], [zSph(0.045, 8, 6), V.skin, -0.16, 0.08, 0, 0, 0, 0, 0.4, 1, 0.8], [zSph(0.04, 8, 6), V.skin, 0.155, 0.11, 0.01, 0, 0, 0.5, 0.4, 0.7, 0.7],
    [zRB(0.2, 0.025, 0.03, 0.01), V.skin, 0, -0.005, -0.12]];
  for (let k = 0; k < 6; k++) H.push([zCone(0.014, 0.04), tooth, -0.065 + k * 0.026, -0.03, -0.13, Math.PI, 0, (zhash(k + v * 9) - 0.5) * 0.5]);
  for (let k = 0; k < 6; k++) H.push([new THREE.BoxGeometry(0.008, 0.008, 0.04), stitch, 0.01 + (k % 2) * 0.01, 0.26 - k * 0.002, -0.08 + k * 0.035, 0, 0.5, 0]);
  for (let k = 0; k < 16; k++) { const a = -1.5 + k / 15 * 3.0, L = 0.12 + zhash(k * 3 + v) * 0.16, r = 0.13 + zhash(k + 7) * 0.03; H.push([zCyl(0.009, 0.006, L, 4), V.hair, Math.sin(a) * r, 0.25 - L / 2, Math.cos(a) * r, Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3]); }
  for (let k = 0; k < 5; k++) H.push([zSph(0.04, 6, 5), V.hair, -0.06 + k * 0.03, 0.25, 0.04 + (k % 2) * 0.03, 0, 0, 0, 1, 0.5, 1]);
  G.head = zgeo(H);
  G.eye = new THREE.SphereGeometry(0.03, 8, 6).translate(0.06, 0.1, -0.15);
  G.jaw = zgeo([[zRB(0.19, 0.06, 0.16, 0.03), V.skin, 0, -0.02, -0.06], [zRB(0.13, 0.02, 0.1, 0.01), 0x7a1f2a, 0, 0.012, -0.07], ...[0, 1, 2, 3, 4].map(k => [zCone(0.012, 0.035), tooth, -0.05 + k * 0.025, 0.02, -0.13, 0, 0, (zhash(k * 5 + v) - 0.5) * 0.6])]);
  // arms: long, skinny, ragged sleeve on top, knobbly elbow, clawed felt hand
  const sl = V.sleeve;
  G.upper = zgeo([[zSph(0.075, 8, 6), sl ? V.top : V.skin, 0, 0, 0], [zCyl(0.064, 0.052, 0.3, 8), V.skin, 0, -0.15, 0], ...(sl ? [[zCyl(0.07, 0.068, sl === 2 ? 0.26 : 0.12, 8), V.top, 0, sl === 2 ? -0.12 : -0.05, 0]] : []), [zSph(0.05, 8, 6), V.skin, 0, -0.31, 0]]);
  const F = [[zCyl(0.052, 0.04, 0.27, 8), V.skin, 0, -0.14, 0], [zRB(0.08, 0.09, 0.04, 0.015), V.skin, 0, -0.32, -0.01], [new THREE.BoxGeometry(0.012, 0.05, 0.012), stitch, 0.04, -0.12, -0.02]];
  for (let k = 0; k < 4; k++) { const x = -0.03 + k * 0.02; F.push([zCyl(0.009, 0.007, 0.07, 4), V.skin, x, -0.39, -0.015, 0.2, 0, 0], [zCone(0.008, 0.035), 0x2b231d, x, -0.44, -0.03, Math.PI + 0.3, 0, 0]); }
  F.push([zCyl(0.009, 0.007, 0.05, 4), V.skin, 0.045, -0.33, -0.04, 0.6, 0, 0.6]);
  G.fore = zgeo(F);
  G.thigh = zgeo([[zSph(0.085, 8, 6), V.bot, 0, 0, 0], [zCyl(0.08, 0.065, 0.4, 8), V.bot, 0, -0.2, 0], [zSph(0.062, 8, 6), V.bot, 0, -0.42, 0]]);
  const shortPants = v === 1;
  G.shin = zgeo([[zCyl(0.068, 0.05, 0.42, 8), shortPants ? V.skin : V.bot, 0, -0.21, 0], ...(shortPants ? [] : [[zRB(0.1, 0.06, 0.03, 0.01), V.skin, 0.0, -0.1, -0.055, 0, 0, 0.3], [zIco(0.025), stuff, 0.01, -0.1, -0.07]]), [zCyl(0.045, 0.05, 0.06, 8), V.skin, 0, -0.41, 0]]);
  G.foot = zgeo([[zRB(0.11, 0.08, 0.25, 0.035), V.shoe, 0, -0.01, -0.06], [zRB(0.115, 0.02, 0.26, 0.01), 0xd8d0c0, 0, -0.05, -0.06]]);
  G.stump = zgeo([[zIco(0.07), stuff, 0, 0, 0], [zIco(0.045), stuff, 0.03, -0.03, 0.02], [new THREE.TorusGeometry(0.06, 0.018, 5, 10), red, 0, 0.01, 0, Math.PI / 2, 0, 0]]);
  G.hHead = new THREE.SphereGeometry(0.19, 8, 6); G.hBody = new THREE.BoxGeometry(0.5, 0.66, 0.36); G.hArm = new THREE.BoxGeometry(0.15, 0.62, 0.15); G.hLeg = new THREE.BoxGeometry(0.2, 0.9, 0.22);
  G.fur = new THREE.MeshStandardMaterial({ color: V.skin, roughness: 1, map: TP.felt.map }); G.hairM = new THREE.MeshStandardMaterial({ color: V.hair, roughness: 1 }); G.noseM = new THREE.MeshStandardMaterial({ color: dark, roughness: 1 });
  return ZGEO[v] = G;
}
const ZLIMBS = ['armL', 'armR', 'legL', 'legR'];
function makeZombie(v) {
  const G = zGeos(v), V = ZVAR[v];
  const grp = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const mesh = (geo, parent, mat = ZFELT) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
  const hit = (geo, parent, y, zone, limb) => { const m = new THREE.Mesh(geo, ZHITM); m.position.y = y; m.userData.zone = zone; m.userData.limb = limb; parent.add(m); return m; };
  const root = new THREE.Group(), hips = grp(root, 0, 0.95, 0); mesh(G.pelvis, hips);
  const spine = grp(hips, 0, 0.08, 0); mesh(G.torso, spine);
  const neck = grp(spine, 0, 0.5, 0.02); mesh(G.neck, neck);
  const head = grp(neck, 0, 0.1, 0); mesh(G.head, head); mesh(G.eye, head, ZGLOW[V.glow]);
  const jaw = grp(head, 0, 0.0, -0.02); mesh(G.jaw, jaw);
  const sh = [], el = [], hp = [], kn = [], ft = [], stumps = {};
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    sh[i] = grp(spine, s * 0.25, 0.43, 0); mesh(G.upper, sh[i]); el[i] = grp(sh[i], 0, -0.31, 0); mesh(G.fore, el[i]);
    hp[i] = grp(hips, s * 0.11, -0.04, 0); mesh(G.thigh, hp[i]); kn[i] = grp(hp[i], 0, -0.42, 0); mesh(G.shin, kn[i]); ft[i] = grp(kn[i], 0, -0.43, 0); mesh(G.foot, ft[i]);
    const sa = mesh(G.stump, spine); sa.position.set(s * 0.25, 0.43, 0); sa.visible = false; stumps[i ? 'armR' : 'armL'] = sa;
    const sl = mesh(G.stump, hips); sl.position.set(s * 0.11, -0.06, 0); sl.visible = false; stumps[i ? 'legR' : 'legL'] = sl;
  }
  const sn = mesh(G.stump, spine); sn.position.set(0, 0.55, 0.02); sn.visible = false; stumps.head = sn;
  const allHit = [hit(G.hHead, head, 0.06, 'head'), hit(G.hBody, spine, 0.26, 'body'), hit(G.hArm, sh[0], -0.3, 'legs', 'armL'), hit(G.hArm, sh[1], -0.3, 'legs', 'armR'), hit(G.hLeg, hp[0], -0.44, 'legs', 'legL'), hit(G.hLeg, hp[1], -0.44, 'legs', 'legR')];
  const limbG = { armL: sh[0], armR: sh[1], legL: hp[0], legR: hp[1] };
  root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const S = { ph: Math.random() * 6, C: {}, death: 0, fl: 0, flz: null, rk: 0, ck: 0, dieA: undefined, dieF: 1, limp: v % 2 ? 1 : 0, quirk: zhash(v * 13 + Math.random() * 100) };
  const lost = new Set();
  const Z = {
    root, head, hips, spine, sh, el, S, tag: { visible: false }, hitboxes: allHit.slice(), allHit, lost, furMat: G.fur, hairMat: G.hairM, noseMat: G.noseM,
    reset() {
      lost.clear(); for (const k in limbG) limbG[k].visible = true; for (const k in stumps) stumps[k].visible = false; head.visible = true;
      Z.hitboxes = allHit.slice(); S.death = 0; S.dieA = undefined; S.fl = 0; S.ck = 0; S.C = {}; hips.rotation.set(0, 0, 0); hips.position.set(0, 0.95, 0); root.visible = true;
    },
    burstHead() { const p = new THREE.Vector3(); head.getWorldPosition(p); head.visible = false; stumps.head.visible = true; Z.hitboxes = Z.hitboxes.filter(h => h.userData.zone !== 'head'); return p; },
    setDeathDir(dx, dz, force = 1) { S.dieA = Math.atan2(dx, -dz) + root.rotation.y; S.dieF = force; },
    // tear a limb off: hide it on the body, show a stuffing stump, and throw a copy of the limb with real gravity
    detach(limb, dir, force = 1) {
      if (lost.has(limb) || !limbG[limb]) return null; lost.add(limb);
      const g = limbG[limb]; g.updateMatrixWorld(true);
      const piece = g.clone(true); piece.traverse(o => { if (o.isMesh && o.material === ZHITM) o.visible = false; });
      g.matrixWorld.decompose(piece.position, piece.quaternion, piece.scale); scene.add(piece);
      g.visible = false; stumps[limb].visible = true; Z.hitboxes = Z.hitboxes.filter(h => h.userData.limb !== limb);
      const w = piece.position.clone(), fl = floorAt(w.x, w.z, w.y);
      const vel = new THREE.Vector3((dir ? dir.x : 0) * 4 * force + (Math.random() - 0.5) * 2, 2.5 + Math.random() * 2.5 * force, (dir ? dir.z : 0) * 4 * force + (Math.random() - 0.5) * 2);
      debris.push({ m: piece, v: vel, w: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 12), t: 9, r: 0.06, floor: fl, keepMat: true });
      if (goreOn) { part(w, 0.12, 0.9, 0.35, 0xf4efe2, false, new THREE.Vector3(), 0.9); for (let k = 0; k < 6; k++) part(w.clone(), 0.04, 0.08, 0.6, k % 2 ? 0x8e1c22 : 0xf4efe2, false, new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 3), 1, 12); }
      return piece;
    },
    // o: { spd, run (0 walk / 1 jog / 2 sprint), st (0 rise, 1 to window, 2 tearing, 3 climbing, 4 hunting), atk (0..1 progress or -1), av (attack 0 overhead, 1 left, 2 right, 3 bite),
    //      dead, deadT, hit (zone/limb), crawl, rise (0..1), climb (0..1), t }
    animate(dt, o) {
      const t = o.t, C = S.C, P = {}, spd = o.spd || 0, armless = lost.has('armL') && lost.has('armR');
      if (o.hit) { S.fl = 1; S.flz = o.hit; }
      S.fl = Math.max(0, S.fl - dt * 4.5);
      S.ck += ((o.crawl ? 1 : 0) - S.ck) * Math.min(1, dt * 5);
      S.rk += ((o.run === 2 && spd > 3 ? 1 : o.run === 1 && spd > 2 ? 0.45 : 0) - S.rk) * Math.min(1, dt * 4);
      S.ph += dt * (o.crawl ? spd * 4.2 : spd * (2.9 - S.rk * 0.75)) + (spd < 0.2 ? 0 : 0);
      const ph = S.ph, k = Math.min(1, spd / 1.6), rk = S.rk, q = S.quirk, limp = S.limp;
      // ---- death: topple the way the hit pushed, overshoot, settle; limbs go limp ----
      S.death = o.dead ? Math.min(1, S.death + dt * 2.1) : 0;
      if (S.death > 0) {
        const e = S.death, d = Math.min(1.08, 1 - Math.pow(1 - e, 3) + Math.sin(e * Math.PI * 2.5) * 0.12 * (1 - e)), a = S.dieA ?? Math.PI, F = S.dieF || 1, ca = Math.cos(a), sa = Math.sin(a);
        const base = S.ck > 0.5 ? 0.18 : 0.95;
        hips.rotation.order = 'YXZ'; hips.rotation.x = -d * 1.45 * ca - S.ck * 1.35 * (1 - d); hips.rotation.z = d * 1.45 * sa; hips.position.y = base - d * (base - 0.2);
        hips.position.x = sa * d * 0.5 * F; hips.position.z = -ca * d * 0.5 * F;
        spine.rotation.set(-ca * d * 0.3 + Math.sin(e * 9) * 0.06 * (1 - e), 0, sa * d * 0.3); neck.rotation.set(-ca * d * 0.5, 0, sa * d * 0.4); head.rotation.set(Math.sin(e * 11) * 0.2 * (1 - e), 0, 0.4 * d); jaw.rotation.x = 0.7 * d;
        for (let i = 0; i < 2; i++) { sh[i].rotation.set(-ca * d * 1.3 + Math.sin(e * 7 + i) * 0.3 * (1 - e), 0, (i ? 1 : -1) * d * 0.9); el[i].rotation.x = d * 0.6; hp[i].rotation.set(ca * d * (i ? 0.7 : 0.35), 0, (i ? 1 : -1) * d * 0.25); kn[i].rotation.x = -d * (0.3 + i * 0.4); ft[i].rotation.x = d * 0.4; }
        root.visible = e < 1 || (o.deadT || 0) < 2.8; return;
      }
      // ---- locomotion: lopsided shamble (one dragging foot), loping jog, all-out sprint ----
      const ext = (i, a) => (i ? 1 : -1) * a; // outward roll for an arm/leg on side i
      for (let i = 0; i < 2; i++) {
        const phi = ph + (i ? Math.PI : 0), drag = i === limp, s = Math.sin(phi);
        const wTh = s * 0.42 * k * (drag ? 0.5 : 1) - 0.04, wKn = -(Math.max(0, Math.sin(phi + 1.2)) * 0.8 * k * (drag ? 0.35 : 1)) - 0.12;
        const rTh = s * 0.95, rKn = -(Math.max(0, Math.sin(phi + 1.3)) * 1.7) - 0.25;
        P['th' + i] = wTh + (rTh - wTh) * rk; P['kn' + i] = wKn + (rKn - wKn) * rk; P['thz' + i] = ext(i, 0.06);
        P['ft' + i] = -(P['th' + i] + P['kn' + i]) * 0.8 + (drag && rk < 0.5 ? -0.4 * (1 - rk * 2) : 0);
        // arms: reaching claws while shambling (one dangles on some), pumping and flailing when sprinting
        const dangle = (q > 0.55 && i === 0) && rk < 0.5;
        const wSh = dangle ? 0.35 + s * 0.3 : 1.8 + Math.sin(t * 1.9 + i * 2 + q * 6) * 0.14 + s * 0.08, wEl = dangle ? 0.15 : 0.3 + Math.sin(t * 2.3 + i) * 0.15;
        const rSh = -s * 1.1 + 0.35, rEl = 0.9 + Math.sin(t * 9 + i * 3) * 0.35;
        P['sh' + i] = wSh + (rSh - wSh) * rk; P['el' + i] = wEl + (rEl - wEl) * rk; P['shz' + i] = ext(i, dangle ? 0.05 : 0.12 + rk * (0.35 + Math.abs(Math.sin(t * 6 + i)) * 0.35)) - ext(i, 0.12 * (1 - rk) * (dangle ? 0 : 1)); P['shy' + i] = 0;
      }
      P.hy = 0.93 - Math.abs(Math.cos(ph)) * (0.05 * k + 0.05 * rk) + (limp >= 0 ? Math.sin(ph) * 0.025 * k * (1 - rk) : 0); P.hz = Math.sin(ph) * 0.09 * k * (1 - rk * 0.5); P.hyaw = Math.sin(ph) * 0.12 * k; P.hx = 0; P.hpz = 0;
      P.sx = -(0.3 + q * 0.12) - rk * 0.4 + Math.sin(ph * 2) * 0.04 * k; P.sz = Math.sin(ph) * 0.12 * k * (1 - rk) + (limp ? 0.09 : -0.09) * (1 - rk); P.sy = -Math.sin(ph) * (0.15 + rk * 0.15) * k;
      P.nx = 0.3 + rk * 0.35; P.nz = 0; P.hdx = 0.08 + Math.sin(ph * 2) * 0.07 * k + Math.sin(t * 13) * 0.03 * rk; P.hdz = (limp ? 0.22 : -0.22) * (1 - rk) + Math.sin(t * 1.3 + q * 9) * 0.12; P.hdy = Math.sin(t * 0.7 + q * 4) * 0.25 * (1 - rk);
      P.jaw = 0.18 + Math.max(0, Math.sin(t * 3.1 + q * 5)) * 0.3 + rk * 0.3;
      // ---- special states ----
      if (o.st === 0) { // clawing up out of the dirt
        const r = o.rise || 0; for (let i = 0; i < 2; i++) { P['sh' + i] = 2.6 + Math.sin(t * 7 + i * 2.5) * 0.4; P['el' + i] = 0.5 + Math.sin(t * 7 + i * 2.5 + 1) * 0.4; P['th' + i] = 0.5 * (1 - r); P['kn' + i] = -1.2 * (1 - r); P['ft' + i] = 0; }
        P.sx = -0.5 * (1 - r) - 0.1; P.nx = 0.6; P.jaw = 0.7; P.hy = 0.93 - (1 - r) * 0.25;
      } else if (o.st === 2) { // tearing boards: reach in, grab, rip back
        const c = (t * 0.8 + q) % 1, reach = c < 0.45 ? Math.sin(c / 0.45 * Math.PI / 2) : c < 0.7 ? 1 - (c - 0.45) / 0.25 : 0;
        for (let i = 0; i < 2; i++) { P['sh' + i] = 1.0 + reach * 1.25 + Math.sin(t * 9 + i) * 0.05; P['el' + i] = 1.3 - reach * 1.1; P['shz' + i] = ext(i, -0.1); }
        P.sx = -0.15 - reach * 0.45; P.jaw = 0.3 + (1 - reach) * 0.5; P.hpz = -reach * 0.12; P.nx = 0.5;
      } else if (o.st === 3) { // vaulting through the window: knee up on the sill, hands planted, then over
        const c = o.climb || 0, up = Math.sin(Math.min(1, c * 1.3) * Math.PI);
        P.th0 = 1.7 * up; P.kn0 = -2.1 * up; P.th1 = -0.3 * up; P.kn1 = -0.6 * up; for (let i = 0; i < 2; i++) { P['sh' + i] = 1.0 + 0.4 * up; P['el' + i] = 0.6; }
        P.sx = -0.9 * up - 0.2; P.nx = 0.8;
      }
      // ---- crawler: dragged along on its belly by its arms (after losing a leg) ----
      if (S.ck > 0.01) {
        const c = S.ck, cp = ph;
        const blend = (key, val) => { P[key] = P[key] + (val - P[key]) * c; };
        blend('hy', 0.22); blend('hx', -1.38); blend('sx', -0.05); blend('sz', Math.sin(cp) * 0.12); blend('sy', Math.sin(cp) * 0.2); blend('hz', 0); blend('nx', 1.15); blend('hdz', Math.sin(t * 1.1) * 0.15);
        for (let i = 0; i < 2; i++) { const s = Math.sin(cp + (i ? Math.PI : 0)); blend('sh' + i, 2.5 + s * 0.55); blend('el' + i, 0.15 + Math.max(0, -s) * 0.7); blend('shz' + i, ext(i, 0.35)); blend('th' + i, 0.12 + Math.sin(t * 2 + i) * 0.08); blend('kn' + i, -0.3 - Math.sin(t * 3 + i) * 0.15); blend('ft' + i, -0.3); }
      }
      // ---- attacks ----
      if (o.atk >= 0) {
        const a = o.atk, av = armless ? 3 : o.av | 0, e = x => x * x * (3 - 2 * x);
        const wind = e(Math.min(1, a / 0.38)), hitP = a < 0.38 ? 0 : e(Math.min(1, (a - 0.38) / 0.2)), rec = a < 0.62 ? 0 : e((a - 0.62) / 0.38);
        const W = wind * (1 - hitP) * (1 - rec), H = hitP * (1 - rec); // windup weight, strike weight
        const crawlK = S.ck;
        if (av === 0) { // two-handed overhead hammer
          for (let i = 0; i < 2; i++) { P['sh' + i] += (2.8 - P['sh' + i]) * W + (0.75 - P['sh' + i]) * H; P['el' + i] += (0.7 - P['el' + i]) * W + (0.05 - P['el' + i]) * H; }
          P.sx += 0.35 * W - 0.6 * H * (1 - crawlK); P.nx += 0.3 * W; P.hpz -= 0.28 * H * (1 - crawlK); P.jaw = Math.max(P.jaw, 0.8 * (W + H));
        } else if (av === 1 || av === 2) { // big backhand claw swipe across the body
          const i = av === 1 ? 0 : 1, sg = i ? 1 : -1;
          P['sh' + i] += (1.85 - P['sh' + i]) * (W + H); P['shz' + i] += (sg * 1.35 - P['shz' + i]) * W + (-sg * 0.55 - P['shz' + i]) * H; P['el' + i] += (1.0 - P['el' + i]) * W + (0.15 - P['el' + i]) * H;
          P.sy += -sg * 0.55 * W + sg * 0.65 * H; P.sx -= 0.3 * H; P.hpz -= 0.15 * H * (1 - crawlK); P.jaw = Math.max(P.jaw, 0.7 * (W + H));
        } else { // lunge and bite
          P.sx += 0.2 * W - 0.7 * H; P.nx += -0.2 * W + 0.6 * H; P.hdx += 0.3 * W - 0.35 * H; P.jaw = 0.2 + W * 0.9 + H * 0.2; P.hpz -= 0.3 * H * (1 - crawlK);
          for (let i = 0; i < 2; i++) { P['sh' + i] += (1.9 - P['sh' + i]) * H; P['el' + i] += (0.2 - P['el' + i]) * H; }
        }
      }
      // ---- flinch: where the bullet landed jolts ----
      if (S.fl > 0) {
        const f = S.fl * S.fl, z = S.flz;
        if (z === 'head') { P.hdx -= 0.7 * f; P.nx -= 0.3 * f; } else if (z === 'armL' || z === 'armR') { const i = z === 'armR' ? 1 : 0; P['sh' + i] -= 0.9 * f; P['shz' + i] += ext(i, 0.6 * f); } else if (z === 'legL' || z === 'legR') { const i = z === 'legR' ? 1 : 0; P['kn' + i] -= 0.8 * f; P.hy -= 0.08 * f; } else { P.sx += 0.45 * f; P.hpz += 0.08 * f; }
      }
      // ---- follow the targets through smoothing (strikes snap faster) ----
      const rate = Math.min(1, dt * (o.atk >= 0 ? 22 : 12));
      for (const key in P) C[key] = C[key] === undefined ? P[key] : C[key] + (P[key] - C[key]) * rate;
      hips.rotation.order = 'XYZ'; hips.position.set(0, C.hy, C.hpz); hips.rotation.set(C.hx, C.hyaw, C.hz);
      spine.rotation.set(C.sx, C.sy, C.sz); neck.rotation.set(C.nx, 0, 0); head.rotation.set(C.hdx, C.hdy, C.hdz); jaw.rotation.x = C.jaw;
      for (let i = 0; i < 2; i++) { sh[i].rotation.set(C['sh' + i], C['shy' + i], C['shz' + i]); el[i].rotation.x = C['el' + i]; hp[i].rotation.set(C['th' + i], 0, C['thz' + i]); kn[i].rotation.x = C['kn' + i]; ft[i].rotation.x = C['ft' + i]; }
      root.visible = true;
    },
  };
  return Z;
}
// ================= ZOMBIES: co-op wave survival (original take on the genre) =================
// Host runs the horde (spawns, pathing, attacks, rounds); everyone else mirrors 10 Hz snapshots.
// Points are kept by each player: +10 a hit, +60 a kill, +100 a headshot kill, +130 a knife kill, +10 a plank.
const ZM = { on: false, round: 0, toSpawn: 0, spawnT: 0, interT: 0, snapT: 0, nid: 1, zs: new Map(), pool: [], pens: [], doors: [], buys: [], spot: 0, boxUses: 0, boxMoveAt: 5, box: null, forge: null, over: false, checkT: 0, N: [], fields: new Map(), fieldT: 0, useT: 0, knifeT: 0, knifeCd: 0, kills: 0, balls: [], prompt: null, groanT: 2, forging: 0, built: false, pend: null };
const ZCAP = IS_TOUCH ? 14 : 24;
me.zpts = 0; me.reserve = [0, 0]; me.forged = [false, false];
const zV = new THREE.Vector3(), zV2 = new THREE.Vector3();
const zReserve = (id, forged) => forged ? forgedW(id).reserve : (WEAPONS[id].reserve || WEAPONS[id].mag * 5);

// ---------- world helpers (dynamic: only built when a zombies match starts) ----------
function zSolid(x0, y0, z0, x1, y1, z1, nb) { const s = { min: new THREE.Vector3(Math.min(x0, x1), y0, Math.min(z0, z1)), max: new THREE.Vector3(Math.max(x0, x1), y1, Math.max(z0, z1)) }; if (nb) s.nb = 1; solids.push(s); return s; }
function zUnsolid(s) { const i = solids.indexOf(s); if (i >= 0) solids.splice(i, 1); }
function zBox(parent, w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }
function zLabel(text, color = '#ffe9a8', sc = 1) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d');
  x.font = 'bold 44px Trebuchet MS, sans-serif'; x.textAlign = 'center'; x.lineWidth = 9; x.strokeStyle = '#000c'; x.strokeText(text, 256, 64); x.fillStyle = color; x.fillText(text, 256, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(2.4 * sc, 0.45 * sc, 1); return s;
}
// highest walkable top under (x,z) that is no more than a step above yh
function floorAt(x, z, yh) { let best = -5; for (const s of solids) { if (s.nb || s.max.y >= 29) continue; const t = s.max.y; if (t > yh + 0.6 || t <= best) continue; if (x > s.min.x && x < s.max.x && z > s.min.z && z < s.max.z) best = t; } return best; }
// segment vs boxes with a cheap bounding pre-test (nav building + zombie line of sight)
function zClear(a, b, h) {
  const ax = a.x, ay = a.y + h, az = a.z, dx = b.x - ax, dy = (b.y + h) - ay, dz = b.z - az;
  const mnx = Math.min(ax, b.x), mxx = Math.max(ax, b.x), mny = Math.min(ay, ay + dy), mxy = Math.max(ay, ay + dy), mnz = Math.min(az, b.z), mxz = Math.max(az, b.z);
  for (const s of solids) {
    if (s.max.y >= 29 || s.max.x < mnx || s.min.x > mxx || s.max.z < mnz || s.min.z > mxz || s.max.y < mny || s.min.y > mxy) continue;
    let t0 = 0, t1 = 1, ok = true;
    for (let k = 0; k < 3; k++) {
      const o = k === 0 ? ax : k === 1 ? ay : az, d = k === 0 ? dx : k === 1 ? dy : dz, lo = k === 0 ? s.min.x : k === 1 ? s.min.y : s.min.z, hi = k === 0 ? s.max.x : k === 1 ? s.max.y : s.max.z;
      if (Math.abs(d) < 1e-9) { if (o <= lo || o >= hi) { ok = false; break; } continue; }
      let ta = (lo - o) / d, tb = (hi - o) / d; if (ta > tb) { const q = ta; ta = tb; tb = q; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 >= t1) { ok = false; break; }
    }
    if (ok) return false;
  }
  return true;
}
// a free spot for a machine: floor at y and nothing in the way of a w x d footprint
function zFindSpot(x, y, z, w, d) {
  for (const r of [0, 0.4, 0.8, 1.2, 1.6, 2.0]) for (let a = 0; a < (r ? 8 : 1); a++) {
    const px = x + Math.cos(a * 0.785) * r, pz = z + Math.sin(a * 0.785) * r; const fy = floorAt(px, pz, y + 0.2);
    if (Math.abs(fy - y) > 0.3) continue;
    let hit = false; for (const s of solids) { if (s.max.y >= 29 || s.max.y <= fy + 0.12) continue; if (px + w / 2 + 0.1 > s.min.x && px - w / 2 - 0.1 < s.max.x && pz + d / 2 + 0.1 > s.min.z && pz - d / 2 - 0.1 < s.max.z && fy + 1.7 > s.min.y && fy + 0.12 < s.max.y) { hit = true; break; } }
    if (!hit) return new THREE.Vector3(px, fy, pz);
  }
  return new THREE.Vector3(x, Math.max(0, floorAt(x, z, y + 0.2)), z);
}

// ---------- spawn pens: a boarded window you must keep repaired ----------
const PEN_DEF = [[-30.8, 0, 1, 0], [30.8, 0, -1, 0], [14, -22.8, 0, 1], [-14, 22.8, 0, -1], [-5, -22.8, 0, 1], [5, 22.8, 0, -1]];
function zBuildPen(i, cx, cz, dx, dz) {
  const g = new THREE.Group(), ry = Math.atan2(dx, dz); g.position.set(cx, 0, cz); g.rotation.y = ry; scene.add(g);
  const toW = (lx, lz, y = 0) => new THREE.Vector3(cx + lx * Math.cos(ry) + lz * Math.sin(ry), y, cz - lx * Math.sin(ry) + lz * Math.cos(ry));
  const wall = MAT.sidingC || MAT.wood;
  zBox(g, 0.2, 2.6, 2.4, wall, -1.4, 1.3, 0); zBox(g, 0.2, 2.6, 2.4, wall, 1.4, 1.3, 0); zBox(g, 3.1, 0.16, 2.7, MAT.deck || MAT.wood, 0, 2.68, 0.05);
  zBox(g, 0.7, 2.6, 0.2, wall, -1.05, 1.3, 1.2); zBox(g, 0.7, 2.6, 0.2, wall, 1.05, 1.3, 1.2); zBox(g, 1.4, 0.6, 0.2, wall, 0, 0.3, 1.2); zBox(g, 1.4, 0.6, 0.2, wall, 0, 2.3, 1.2);
  const trim = MAT.trim || MAT.white; zBox(g, 1.6, 0.1, 0.3, trim, 0, 0.62, 1.22); zBox(g, 1.6, 0.1, 0.3, trim, 0, 2.0, 1.22); zBox(g, 0.1, 1.5, 0.3, trim, -0.75, 1.3, 1.22); zBox(g, 0.1, 1.5, 0.3, trim, 0.75, 1.3, 1.22);
  const dirt = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0x3b2e22, roughness: 1 })); dirt.position.set(0, 0.04, -0.3); g.add(dirt);
  const planks = [];
  for (let k = 0; k < 6; k++) { const p = zBox(g, 1.62, 0.17, 0.06, MAT.wood, 0, 0.78 + k * 0.215, 1.36); p.rotation.z = (k % 2 ? 1 : -1) * (0.12 + Math.random() * 0.12); p.rotation.y = (Math.random() - 0.5) * 0.1; p.userData.home = { y: p.position.y, rz: p.rotation.z }; planks.push(p); }
  const c = [toW(-1.55, -1.25), toW(1.55, -1.25), toW(-1.55, 1.42), toW(1.55, 1.42)];
  zSolid(Math.min(...c.map(v => v.x)), 0, Math.min(...c.map(v => v.z)), Math.max(...c.map(v => v.x)), 2.76, Math.max(...c.map(v => v.z)), true);
  const pen = { i, g, planks, n: 6, rise: toW(0, -0.35), win: toW(0, 0.8), out: toW(0, 2.1), dir: new THREE.Vector3(dx, 0, dz), ry, node: -1 };
  ZM.pens.push(pen); return pen;
}
function zSetPlanks(pen, n, fx) {
  const was = pen.n; pen.n = Math.max(0, Math.min(6, n));
  pen.planks.forEach((p, k) => { const on = k < pen.n; if (on && !p.visible) { p.position.y = p.userData.home.y + 0.6; p.userData.snap = 0.25; } p.visible = on; });
  if (fx && pen.n < was) { const p = pen.planks[pen.n]; const wp = new THREE.Vector3(); p.getWorldPosition(wp); const fly = new THREE.Mesh(p.geometry, p.material); fly.position.copy(wp); fly.rotation.copy(p.rotation); fly.rotation.y += pen.ry; scene.add(fly); ZM.flying = ZM.flying || []; ZM.flying.push({ m: fly, v: pen.dir.clone().multiplyScalar(-2.5).setY(2.5), t: 1.2 }); zSnd('plank', zVol(wp)); }
  if (n > was) zSnd('plank', 0.6);
}

// ---------- doors: debris you pay to clear; the other openings stay sealed ----------
function zBuildDoors() {
  const debris = (x, z, w, alongX, solid) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); if (!alongX) g.rotation.y = Math.PI / 2; scene.add(g);
    for (let k = 0; k < 5; k++) { const p = zBox(g, w + 0.4, 0.2, 0.08, MAT.wood, (Math.random() - 0.5) * 0.1, 0.35 + k * 0.45, 0.2 * (k % 2 ? 1 : -1)); p.rotation.z = (Math.random() - 0.5) * 0.7; }
    zBox(g, 0.75, 0.75, 0.75, MAT.crate || MAT.wood, -0.3, 0.375, 0); zBox(g, 0.6, 0.6, 0.6, MAT.crate || MAT.wood, 0.25, 0.3, 0.05).rotation.y = 0.4; zBox(g, 0.55, 0.55, 0.55, MAT.crate || MAT.wood, -0.1, 1.05, -0.02).rotation.y = -0.3;
    const s = alongX ? zSolid(x - w / 2 - 0.05, 0, z - 0.32, x + w / 2 + 0.05, 2.5, z + 0.32) : zSolid(x - 0.32, 0, z - w / 2 - 0.05, x + 0.32, 2.5, z + w / 2 + 0.05);
    return { g, s };
  };
  for (const [H, cost] of [[HN, 750], [HS, 1000]]) {
    const d = debris(H.X(0), H.Z(4.85), 1.4, true); const lab = zLabel(`CLEAR DEBRIS · ${cost}`); lab.position.set(H.X(0), 2.75, H.Z(5.3)); scene.add(lab);
    ZM.doors.push({ i: ZM.doors.length, ...d, lab, cost, open: false, p: new THREE.Vector3(H.X(0), 0, H.Z(4.85)), name: H === HN ? 'the north house' : 'the south house' });
    debris(H.X(3), H.Z(-4.85), 1.2, true); debris(H.X(5.85), H.Z(-3), 1.2, false); // back + side doors: sealed for good
    for (const [lx, lz, w, ax] of [[-3.8, 4.85, 1.8, 1], [3.8, 4.85, 1.8, 1], [-3, -4.85, 1.8, 1], [-5.85, 0, 1.6, 0], [5.85, 1, 1.6, 0]]) { // ground windows: invisible panes (bullets pass, puppets don't)
      const x = H.X(lx), z = H.Z(lz); if (ax) zSolid(x - w / 2, 0.9, z - 0.2, x + w / 2, 2.4, z + 0.2, true); else zSolid(x - 0.2, 0.9, z - w / 2, x + 0.2, 2.4, z + w / 2, true);
    }
  }
}
function zOpenDoor(i, by) {
  const d = ZM.doors[i]; if (!d || d.open) return; d.open = true; zUnsolid(d.s); scene.remove(d.lab);
  d.fall = 1; boom(1, zVol(d.p)); sparks(d.p.clone().setY(1.2), 0xc8a070, 12);
  feed(`${by === myId ? 'You' : nameOf(by)} opened ${d.name}`); zEdges(); renderer.shadowMap.needsUpdate = true;
}

// ---------- wall guns: chalk outline + the real gun mounted on the wall ----------
const ZBUY = [[HN, 'brick', 750, -1.8, 0, 1], [HS, 'wasp', 1000, -1.8, 0, 1], [HN, 'stitcher', 1200, -1.8, 0, -1], [HS, 'ranger', 1400, -1.8, 0, -1], [HN, 'kestrel', 1500, 1.8, 1, -1], [HS, 'vandal', 1300, 1.8, 1, -1]];
function zChalkTex(name, cost) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.strokeStyle = 'rgba(245,245,235,.85)'; x.fillStyle = 'rgba(245,245,235,.9)'; x.lineWidth = 5; x.lineCap = 'round';
  for (let k = 0; k < 2; k++) { x.beginPath(); x.rect(30 + k * 3, 40 - k * 2, 452 - k * 4, 150 + k * 3); x.stroke(); }
  for (let i = 0; i < 60; i++) { x.globalAlpha = 0.15; x.beginPath(); const px = 40 + Math.random() * 430, py = 50 + Math.random() * 130; x.moveTo(px, py); x.lineTo(px + Math.random() * 20 - 10, py + Math.random() * 6 - 3); x.stroke(); }
  x.globalAlpha = 1; x.font = 'bold 34px Trebuchet MS, sans-serif'; x.textAlign = 'center'; x.fillText(name, 256, 226); x.fillText(String(cost), 256, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function zBuildBuys() {
  for (const [H, id, cost, lx, fl, side] of ZBUY) {
    const y = fl ? F2 : 0, lz = side > 0 ? 5.02 : 4.66, n = new THREE.Vector3(0, 0, side * (H === HN ? 1 : -1));
    const p = new THREE.Vector3(H.X(lx), y + 1.55, H.Z(lz));
    const ch = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshStandardMaterial({ map: zChalkTex(WEAPONS[id].name, cost), transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
    ch.position.copy(p); ch.lookAt(p.clone().add(n)); scene.add(ch);
    const gun = makeGun(id); gun.scale.setScalar(0.9); gun.position.copy(p).addScaledVector(n, 0.07); gun.position.y += 0.02; gun.rotation.y = Math.atan2(n.x, n.z) + Math.PI / 2; scene.add(gun);
    ZM.buys.push({ id, cost, p: p.clone().addScaledVector(n, 0.9).setY(y), y });
  }
}

// ---------- Lucky Crate: a stitched mystery crate that hops between three spots ----------
function zBuildBox() {
  const g = new THREE.Group(); scene.add(g);
  const body = new THREE.Group(); g.add(body);
  zBox(body, 1.5, 0.62, 0.72, MAT.crate || MAT.wood, 0, 0.31, 0);
  const felt = new THREE.MeshStandardMaterial({ color: 0x6b2fa0, roughness: 0.95 }), gold = M(0xffd23f, 0.35, 0.6, { emissive: 0xffb000, emissiveIntensity: 0.9 });
  zBox(body, 0.5, 0.36, 0.02, felt, -0.35, 0.33, 0.37); zBox(body, 0.4, 0.3, 0.02, felt, 0.45, 0.3, 0.37);
  const star = new THREE.Mesh(new THREE.CircleGeometry(0.13, 5), gold); star.position.set(-0.35, 0.33, 0.385); body.add(star);
  const lid = new THREE.Group(); lid.position.set(0, 0.62, -0.36); g.add(lid); zBox(lid, 1.52, 0.1, 0.74, MAT.crate || MAT.wood, 0, 0.05, 0.36); const ls = new THREE.Mesh(new THREE.CircleGeometry(0.16, 5), gold); ls.rotation.x = -Math.PI / 2; ls.position.set(0, 0.101, 0.36); lid.add(ls);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 28, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 16; g.add(beam);
  const lab = zLabel('LUCKY CRATE · 950', '#bfefff', 0.7); lab.position.y = 1.45; g.add(lab);
  const spots = [zFindSpot(-21, 0, -6.4, 1.6, 0.8), zFindSpot(HN.X(3.2), 0.08, HN.Z(-2.8), 1.6, 0.8), zFindSpot(HS.X(-3.4), F2, HS.Z(2.4), 1.6, 0.8)];
  const moth = new THREE.Group(); { const sock = new THREE.MeshStandardMaterial({ color: 0x9a9a92, roughness: 1 }); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.55, 10), sock); moth.add(b); const h = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), sock); h.position.y = 0.33; h.scale.z = 1.3; moth.add(h); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), MAT.dark || M(0x111111)); e.position.set(s * 0.07, 0.4, 0.17); moth.add(e); const w = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.25), new THREE.MeshStandardMaterial({ color: 0xc8c0b0, side: THREE.DoubleSide, roughness: 1 })); w.position.set(s * 0.28, 0.1, -0.05); w.rotation.y = s * 0.5; moth.add(w); } }
  moth.visible = false; g.add(moth);
  ZM.box = { g, lid, beam, lab, spots, moth, solid: null, st: 'idle', t: 0, w: null, by: null, gunM: null, guns: {}, mv: false, ns: 0 };
  zPlaceBox(0);
}
function zPlaceBox(i) {
  const B = ZM.box; ZM.spot = i; const s = B.spots[i]; B.g.position.copy(s); B.g.visible = true; B.g.scale.setScalar(1);
  if (B.solid) zUnsolid(B.solid); B.solid = zSolid(s.x - 0.75, s.y, s.z - 0.36, s.x + 0.75, s.y + 0.68, s.z + 0.36);
  renderer.shadowMap.needsUpdate = true;
}
function zBoxGun(id) { const B = ZM.box; if (!B.guns[id]) { const g = makeGun(id); g.scale.setScalar(0.85); g.visible = false; g.rotation.y = Math.PI / 2; B.g.add(g); B.guns[id] = g; } return B.guns[id]; }

// ---------- Stitch Forge: the upgrade machine (upstairs, north house) ----------
function zBuildForge() {
  const s = zFindSpot(HN.X(0.6), F2, HN.Z(-2.2), 1.3, 0.9), g = new THREE.Group(); g.position.copy(s); g.rotation.y = HN.Z(1) > HN.Z(0) ? 0 : Math.PI; scene.add(g);
  // a big vintage industrial sewing machine on a quilted cabinet (original design)
  const RBX = (w, h, d, r, mat, x, y, z, par = g) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; par.add(m); return m; };
  const plum = std(TP.felt, { roughness: 1, color: 0x5a3270 }), enamel = M(0xe9dfc4, 0.28, 0.25), brass = M(0xd4a84a, 0.25, 0.95), steel = M(0xb8bcc4, 0.2, 0.95), glow = M(0xb36bff, 0.35, 0.1, { emissive: 0xa45cff, emissiveIntensity: 2.2 });
  RBX(1.4, 0.92, 0.9, 0.06, plum, 0, 0.46, 0); RBX(1.46, 0.06, 0.96, 0.02, brass, 0, 0.94, 0);
  for (const sx of [-0.45, 0.45]) RBX(0.5, 0.36, 0.03, 0.02, glow, sx, 0.5, 0.455);
  RBX(1.2, 0.14, 0.5, 0.05, enamel, 0, 1.04, -0.05); // bed
  RBX(0.3, 0.75, 0.42, 0.1, enamel, 0.42, 1.45, -0.05); // column
  RBX(1.05, 0.28, 0.36, 0.12, enamel, 0.0, 1.86, -0.05); // arm
  RBX(0.24, 0.42, 0.3, 0.08, enamel, -0.48, 1.7, -0.05); // head
  for (const y of [1.7, 1.99]) RBX(1.07, 0.025, 0.38, 0.01, brass, 0, y, -0.05);
  const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 8), steel); needle.position.set(-0.48, 1.35, 0.02); g.add(needle);
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 12), M(0xc4161c, 0.7, 0)); spool.position.set(0.15, 2.08, -0.05); g.add(spool);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 10, 28), brass); wheel.position.set(0.62, 1.62, -0.05); wheel.rotation.y = Math.PI / 2; g.add(wheel);
  for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.54, 0.03), brass); sp.rotation.x = k * Math.PI / 3; wheel.add(sp); }
  const lab = zLabel('STITCH FORGE · 5000', '#d9b8ff', 0.6); lab.position.set(0, 2.45, 0); g.add(lab);
  zSolid(s.x - 0.7, s.y, s.z - 0.5, s.x + 0.7, s.y + 1.9, s.z + 0.5);
  ZM.forge = { g, needle, wheel, p: s.clone() };
}

// ---------- nav graph: walkable points (street, yards, both floors, roofs, stairs) linked by clear lines ----------
function zNavBuild() {
  const N = ZM.N = [], P = new THREE.Vector3();
  const add = (x, y, z, manual) => { N.push({ x, y, z, nb: [], manual }); return N.length - 1; };
  const tryAdd = (x, y, z) => { const fy = floorAt(x, z, y + 0.3); if (Math.abs(fy - y) > 0.3) return -1; P.set(x, fy + 0.02, z); if (blocked(P, 1.6)) return -1; return add(x, fy, z); };
  for (let x = -30.75; x <= 30.8; x += 1.5) for (let z = -22.5; z <= 22.51; z += 1.5) tryAdd(x, 0, z);
  // fence gates: a node in each gap plus one either side, so narrow gaps always link up
  for (const [x, z, ax] of [[-5, -7.9, 1], [2, -7.9, 1], [5, 7.9, 1], [-2, 7.9, 1], [-15, -15.65, 0], [5, -11.45, 0], [-5, 11.45, 0], [15, 15.65, 0]]) for (const o of [-1.1, 0, 1.1]) tryAdd(ax ? x : x + o, 0, ax ? z + o : z);
  for (const H of [HN, HS]) {
    for (const [y, lz0, lz1] of [[0.08, -4.2, 4.3], [F2, -4.2, 4.3], [F2, 5.3, 6.3], [ROOF, -4.2, 4.2]]) for (let lx = -5.1; lx <= 5.11; lx += 1.2) for (let lz = lz0; lz <= lz1 + 0.01; lz += 1.1) tryAdd(H.X(lx), y, H.Z(lz));
    for (const lz of [6.1, 7.6, 9.0]) tryAdd(H.X(0), 0.2, H.Z(lz)); tryAdd(H.X(0), 0.08, H.Z(3.6)); // through the yard gate to the front door
    // stair chains (manual links, no line test)
    const chain = (pts) => { let prev = -1; for (const [lx, y, lz, man] of pts) { const i = add(H.X(lx), y, H.Z(lz), man); if (prev >= 0) { N[prev].nb.push(i); N[i].nb.push(prev); } prev = i; } };
    const c1 = [[-5.2, 0.08, -2.75, false]]; for (let k = 0; k < 10; k++) c1.push([-5.2 + 0.7 * k, 0.34 * (k + 1), -4.0, true]); c1.push([2.3, F2, -3.95, false]); chain(c1);
    const c2 = [[4.15, F2, 3.8, false]]; for (let k = 0; k < 10; k++) c2.push([5.2, F2 + 0.34 * (k + 1), 3.8 - 0.7 * k, true]); c2.push([5.1, ROOF, -3.5, false]); chain(c2);
  }
  for (const pen of ZM.pens) pen.node = add(pen.out.x, 0, pen.out.z);
  zEdges();
}
function zEdges() {
  const N = ZM.N, A = new THREE.Vector3(), B = new THREE.Vector3();
  for (const n of N) n.nb = [];
  // re-add manual stair links (each chain is contiguous in the list)
  for (let i = 1; i < N.length; i++) if ((N[i].manual || N[i - 1].manual) && Math.hypot(N[i].x - N[i - 1].x, N[i].z - N[i - 1].z) < 1.6) { N[i].nb.push(i - 1); N[i - 1].nb.push(i); }
  for (let i = 0; i < N.length; i++) { const a = N[i]; if (a.manual) continue;
    for (let j = i + 1; j < N.length; j++) { const b = N[j]; if (b.manual) continue;
      const d = Math.hypot(a.x - b.x, a.z - b.z); if (d > 2.6 || Math.abs(a.y - b.y) > 0.35 || d < 0.01) continue;
      A.set(a.x, a.y, a.z); B.set(b.x, b.y, b.z);
      if (!zClear(A, B, 0.4) || !zClear(A, B, 1.4)) continue;
      let ok = true; for (const k of [0.33, 0.66]) { const mx = a.x + (b.x - a.x) * k, mz = a.z + (b.z - a.z) * k; if (Math.abs(floorAt(mx, mz, Math.max(a.y, b.y) + 0.2) - (a.y + (b.y - a.y) * k)) > 0.45) { ok = false; break; } }
      if (ok) { a.nb.push(j); b.nb.push(i); }
    } }
  ZM.fields.clear();
}
function zNearestNode(p, maxD = 6) {
  const N = ZM.N, c = [];
  for (let i = 0; i < N.length; i++) { const n = N[i]; if (Math.abs(n.y - p.y) > 1.1) continue; const d = Math.hypot(n.x - p.x, n.z - p.z); if (d < maxD) c.push([d, i]); }
  c.sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < Math.min(c.length, 6); k++) { const n = N[c[k][1]]; zV.set(n.x, n.y, n.z); if (c[k][0] < 0.8 || zClear(p, zV, 0.5)) return c[k][1]; }
  return c.length ? c[0][1] : -1;
}
function zField(src) { // Dijkstra distances from src over the nav graph
  const N = ZM.N, D = new Float64Array(N.length).fill(1e9); if (src < 0) return D; D[src] = 0;
  const hd = [0], hi = [src]; // binary min-heap
  const push = (d, i) => { let k = hd.length; hd.push(d); hi.push(i); while (k > 0) { const p = (k - 1) >> 1; if (hd[p] <= hd[k]) break; [hd[p], hd[k]] = [hd[k], hd[p]]; [hi[p], hi[k]] = [hi[k], hi[p]]; k = p; } };
  const pop = () => { const d = hd[0], i = hi[0], ld = hd.pop(), li = hi.pop(); if (hd.length) { hd[0] = ld; hi[0] = li; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < hd.length && hd[l] < hd[m]) m = l; if (r < hd.length && hd[r] < hd[m]) m = r; if (m === k) break; [hd[m], hd[k]] = [hd[k], hd[m]]; [hi[m], hi[k]] = [hi[k], hi[m]]; k = m; } } return [d, i]; };
  while (hd.length) {
    const [d, i] = pop(); if (d > D[i]) continue; const a = N[i];
    for (const j of a.nb) { const b = N[j], nd = d + Math.hypot(a.x - b.x, a.z - b.z) + Math.abs(a.y - b.y); if (nd < D[j]) { D[j] = nd; push(nd, j); } }
  }
  return D;
}

// ---------- zombies: puppets from a pool ----------
function zAlloc(id) {
  let p = ZM.pool.pop();
  if (!p) { p = makeZombie((ZM.nid * 3 + ZM.pool.length) % ZVAR.length); scene.add(p.root); }
  p.reset(); for (const h of p.allHit) h.userData.zid = id;
  const z = { id, p, pos: new THREE.Vector3(), tgt: new THREE.Vector3(), yaw: 0, tyaw: 0, st: 0, t: 0, hp: 150, dead: false, deadT: 0, spd: 1.5, run: 0, atk: 0, cd: 0, cur: -1, next: -1, losT: 0, los: false, prog: 0, stuckT: 0, lp: new THREE.Vector3(), seen: performance.now(), vis: 0, hitFx: null, fly: null, spdNow: 0, crawl: false, lhp: {}, av: 0, st3t: 0, mask: 0 };
  ZM.zs.set(id, z); return z;
}
function zRelease(z) { z.p.root.visible = false; z.p.root.position.set(0, -50, 0); for (const h of z.p.allHit) delete h.userData.zid; ZM.zs.delete(z.id); ZM.pool.push(z.p); }
const zHP = r => r < 10 ? 150 + 100 * (r - 1) : Math.round(950 * Math.pow(1.1, r - 9));
const zCount = (r, n) => Math.round((r < 5 ? [6, 8, 13, 18][r - 1] : 24 + (r - 5) * 3) * (1 + 0.5 * (n - 1)));
function zTargets() { const t = []; if (!me.dead) t.push({ id: myId, pos: me.pos }); for (const pl of players.values()) if (!pl.bot && !pl.dead && pl.p.root.position.y > -20) t.push({ id: pl.id, pos: pl.p.root.position }); return t; }

// ---------- host: rounds, spawns, brains ----------
function zStartRound(r) {
  ZM.round = r; ZM.toSpawn = zCount(r, 1 + [...players.values()].filter(p => !p.bot).length); ZM.spawnT = 2.5; ZM.interT = 0;
  zcast({ t: 'zr', r });
}
function zSpawn() {
  const T = zTargets(); let tot = 0; const w = ZM.pens.map(pen => { let d = 99; for (const t of T) d = Math.min(d, pen.out.distanceTo(t.pos)); const v = 1 / Math.pow(1 + d / 10, 2); tot += v; return v; });
  let r = Math.random() * tot, pen = ZM.pens[0]; for (let k = 0; k < w.length; k++) { r -= w[k]; if (r <= 0) { pen = ZM.pens[k]; break; } }
  const z = zAlloc(ZM.nid++); z.pen = pen; z.pos.copy(pen.rise).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.4)); z.tgt.copy(z.pos);
  z.yaw = z.tyaw = Math.atan2(-pen.dir.x, -pen.dir.z); z.hp = zHP(ZM.round); for (const l of ZLIMBS) z.lhp[l] = Math.max(45, z.hp * 0.33);
  const R = ZM.round, roll = Math.random();
  z.run = R >= 5 && roll < Math.min(0.7, 0.2 + (R - 5) * 0.1) ? 2 : R >= 3 && roll < 0.6 ? 1 : 0;
  z.spd = [1.45 + Math.random() * 0.3, 2.9 + Math.random() * 0.4, 5.0 + Math.random() * 0.5][z.run];
  ZM.toSpawn--;
}
function zHostDamage(i, d, head, gun, by, limb) {
  const z = ZM.zs.get(i); if (!z || z.dead) return;
  z.hp -= d;
  const free = () => ZLIMBS.filter(l => !z.p.lost.has(l));
  if (z.hp <= 0) { // the killing blow can take a limb with it; explosives tear off one or two
    const l = []; if (limb && !z.p.lost.has(limb) && d >= (z.lhp[limb] || 0) * 0.6) l.push(limb);
    const n = gun === 'gale' ? 2 : (gun === 'popper' || gun === 'coil') && Math.random() < 0.6 ? 1 : 0;
    for (let k = 0; k < n; k++) { const f = free().filter(x => !l.includes(x)); if (f.length) l.push(f[(Math.random() * f.length) | 0]); }
    zcast({ t: 'zk', i, k: by, h: head ? 1 : 0, g: gun, l }); return;
  }
  if (limb && !z.p.lost.has(limb)) { z.lhp[limb] -= d; if (z.lhp[limb] <= 0) zcast({ t: 'zlimb', i, l: limb, k: by }); }
}
function zLoseLimb(z, l, kp, force = 1) {
  const dir = kp ? new THREE.Vector3(z.pos.x - kp.x, 0, z.pos.z - kp.z).normalize() : null;
  z.p.detach(l, dir, force); z.mask = ZLIMBS.reduce((m, x, i) => m | (z.p.lost.has(x) ? 1 << i : 0), 0);
  if (l === 'legL' || l === 'legR') { if (!z.crawl) { z.crawl = true; if (isHost) { z.spd = 0.75 + Math.random() * 0.35; z.run = 0; } } }
}
function zHostMsg(m) {
  if (!ZM.on) return;
  if (m.t === 'zh') zHostDamage(m.i, m.d, !!m.h, m.g, m.f, m.l);
  else if (m.t === 'zrep') { const pen = ZM.pens[m.i]; if (pen && pen.n < 6) zcast({ t: 'zpl', i: m.i, n: pen.n + 1 }); }
  else if (m.t === 'zbox') {
    const B = ZM.box; if (B.st !== 'idle') { if (m.f !== myId) sendU(m.f, { t: 'zrefund', c: 950 }); else me.zpts += 950; return; }
    ZM.boxUses++;
    const mv = ZM.boxUses >= ZM.boxMoveAt && Math.random() < 0.45;
    const have = m.have || []; const pool = [...CLASS_IDS, 'popper', 'gale', 'coil', 'coil'].filter(id => !have.includes(id));
    const w = pool[(Math.random() * pool.length) | 0];
    let ns = ZM.spot; if (mv) { ns = (ZM.spot + 1 + ((Math.random() * 2) | 0)) % 3; ZM.boxUses = 0; ZM.boxMoveAt = 4 + ((Math.random() * 4) | 0); }
    zcast({ t: 'zboxr', by: m.f, w, mv: mv ? 1 : 0, ns });
  }
}
function zSim(dt) {
  if (ZM.over || ZM.round === 0) return;
  ZM.checkT -= dt;
  if (ZM.checkT <= 0) { ZM.checkT = 0.5; if (zTargets().length === 0) { zcast({ t: 'zover', r: ZM.round }); setTimeout(() => { if (ZM.on) zcast({ t: 'zreset' }); }, 8000); return; } }
  let alive = 0; for (const z of ZM.zs.values()) if (!z.dead) alive++;
  if (ZM.interT > 0) { ZM.interT -= dt; if (ZM.interT <= 0) zStartRound(ZM.round + 1); }
  else {
    ZM.spawnT -= dt;
    if (ZM.toSpawn > 0 && alive < ZCAP && ZM.spawnT <= 0) { zSpawn(); ZM.spawnT = Math.max(0.45, 2.1 - ZM.round * 0.12); }
    if (ZM.toSpawn <= 0 && alive === 0) { ZM.interT = 9; zcast({ t: 'zre', r: ZM.round }); }
  }
  const T = zTargets();
  ZM.fieldT -= dt;
  if (ZM.fieldT <= 0) { ZM.fieldT = 0.45; ZM.fields.clear(); for (const t of T) ZM.fields.set(t.id, zField(zNearestNode(t.pos))); }
  const N = ZM.N;
  for (const z of ZM.zs.values()) {
    if (z.dead) continue;
    z.atk = Math.max(0, z.atk - dt); z.cd = Math.max(0, z.cd - dt);
    let goal = null, sp = 0;
    if (z.st === 0) { z.t += dt; if (z.t > 1.5) { z.st = 1; z.t = 0; } }
    else if (z.st === 1) { goal = z.pen.win; sp = 1.4; if (Math.hypot(goal.x - z.pos.x, goal.z - z.pos.z) < 0.12) { z.st = 2; z.t = 0; } }
    else if (z.st === 2) {
      z.tyaw = Math.atan2(-z.pen.dir.x, -z.pen.dir.z);
      if (z.pen.n > 0) { z.t += dt; if (z.t > 1.25) { z.t = 0; z.atk = 0.7; zcast({ t: 'zpl', i: z.pen.i, n: z.pen.n - 1, x: 1 }); } }
      else { z.st = 3; z.t = 0; }
    } else if (z.st === 3) {
      z.t += dt; const k = Math.min(1, z.t / 0.95); z.pos.lerpVectors(z.pen.win, z.pen.out, k); z.pos.y = Math.sin(k * Math.PI) * 0.75;
      if (k >= 1) { z.st = 4; z.cur = z.pen.node; z.next = -1; }
    } else {
      let tg = null, td = 1e9; for (const t of T) { const d = t.pos.distanceTo(z.pos) + Math.abs(t.pos.y - z.pos.y) * 3; if (d < td) { td = d; tg = t; } }
      if (tg) {
        const dx = tg.pos.x - z.pos.x, dz = tg.pos.z - z.pos.z, dy = tg.pos.y - z.pos.y, d = Math.hypot(dx, dz);
        if (d < 1.25 && Math.abs(dy) < 1.2) { // swipe: wind up, then connect if still close
          z.tyaw = Math.atan2(-dx, -dz);
          if (z.cd <= 0) { const L = z.p.lost; z.av = z.crawl || (L.has('armL') && L.has('armR')) ? 3 : L.has('armL') ? 2 : L.has('armR') ? 1 : [0, 1, 2, 1, 2][(Math.random() * 5) | 0]; z.cd = 1.3; z.atk = 0.8; z.hitAt = 0.4; z.victim = tg.id; zcast({ t: 'zsw', i: z.id, v: z.av }); }
        } else {
          z.losT -= dt;
          if (z.losT <= 0) { z.losT = 0.25 + Math.random() * 0.2; zV2.copy(tg.pos); z.los = Math.abs(dy) < 0.7 && d < 16 && zClear(z.pos, zV2, 0.45) && zClear(z.pos, zV2, 1.3); }
          if (z.los) { goal = tg.pos; z.cur = -1; z.next = -1; }
          else {
            const F = ZM.fields.get(tg.id);
            if (z.next < 0 || !F) { if (z.cur < 0) { z.cur = zNearestNode(z.pos, 8); z.next = z.cur; } else if (F) { let b = z.cur, bd = F[z.cur]; for (const j of N[z.cur].nb) if (F[j] < bd) { bd = F[j]; b = j; } z.next = b; } }
            if (z.next >= 0) { const n = N[z.next]; goal = zV.set(n.x, n.y, n.z).clone(); if (Math.hypot(n.x - z.pos.x, n.z - z.pos.z) < 0.35) { z.cur = z.next; z.next = -1; if (F && F[z.cur] < 0.5) { z.los = true; z.losT = 0.4; } } }
          }
          sp = z.spd;
        }
        if (z.hitAt !== undefined && z.atk > 0 && z.atk <= z.hitAt) { const v = T.find(t => t.id === z.victim); if (v && v.pos.distanceTo(z.pos) < 1.7 && Math.abs(v.pos.y - z.pos.y) < 1.3) { if (v.id === myId) zTakeHit(40); else sendU(v.id, { t: 'zhit', d: 40 }); } z.hitAt = undefined; }
      }
      // stuck? drop the current route and re-acquire
      z.stuckT += dt; if (z.stuckT > 1.5) { if (z.pos.distanceTo(z.lp) < 0.4 && sp > 0) { z.cur = -1; z.next = -1; z.los = false; z.losT = 0.6; } z.lp.copy(z.pos); z.stuckT = 0; }
    }
    if (goal && sp > 0) {
      const dx = goal.x - z.pos.x, dz = goal.z - z.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.01) { const st = Math.min(d, sp * dt); z.pos.x += dx / d * st; z.pos.z += dz / d * st; z.tyaw = Math.atan2(-dx, -dz); }
      z.spdNow = sp;
    } else z.spdNow = 0;
    if (z.st >= 4) { // floor follow (steps, stairs, falling off ledges)
      const fy = floorAt(z.pos.x, z.pos.z, z.pos.y); if (fy > z.pos.y) z.pos.y = Math.min(fy, z.pos.y + dt * 6); else z.pos.y = Math.max(fy, z.pos.y - dt * 9);
    }
  }
  // keep them from stacking into one blob
  const arr = [...ZM.zs.values()].filter(z => !z.dead && z.st >= 4);
  for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) { const a = arr[i], b = arr[j]; const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz); if (d < 0.62 && d > 1e-4 && Math.abs(a.pos.y - b.pos.y) < 1) { const push = (0.62 - d) * 0.5; a.pos.x -= dx / d * push; a.pos.z -= dz / d * push; b.pos.x += dx / d * push; b.pos.z += dz / d * push; } }
  ZM.snapT -= dt;
  if (ZM.snapT <= 0 && !solo) { ZM.snapT = 0.1; const z = []; for (const q of ZM.zs.values()) if (!q.dead) z.push([q.id, +q.pos.x.toFixed(2), +q.pos.y.toFixed(2), +q.pos.z.toFixed(2), +q.tyaw.toFixed(2), q.st, q.atk > 0 ? 1 : 0, q.run, +q.spdNow.toFixed(1), q.mask]); broadcast({ t: 'zs', z, r: ZM.round, p: ZM.pens.map(p => p.n).join(''), d: ZM.doors.map(d => d.open ? 1 : 0).join(''), b: ZM.spot }); }
}

// ---------- everyone: messages ----------
function zsend(m) { if (isHost) { m.f = myId; zHostMsg(m); } else net(m); }
function zcast(m) { broadcast(m); m.f = m.f || myId; zOn(m); }
function zOn(m) {
  if (!ZM.on) return;
  switch (m.t) {
    case 'zs': {
      if (isHost) return; const now = performance.now(); ZM.round = m.r;
      // self-healing world state (a missed event can't leave barriers, doors or the crate out of sync)
      if (m.p) ZM.pens.forEach((pen, i) => { const n = +m.p[i]; if (n !== pen.n) zSetPlanks(pen, n, n < pen.n); });
      if (m.d) ZM.doors.forEach((d, i) => { if (m.d[i] === '1' && !d.open) zOpenDoor(i, m.f); });
      if (m.b !== undefined && m.b !== ZM.spot && ZM.box.st === 'idle') zPlaceBox(m.b);
      for (const e of m.z) { let z = ZM.zs.get(e[0]); if (!z) { z = zAlloc(e[0]); z.pos.set(e[1], e[2], e[3]); z.yaw = e[4]; z.st = e[5]; z.t = 0; } if (z.dead) continue; z.tgt.set(e[1], e[2], e[3]); z.tyaw = e[4]; z.st = e[5]; z.run = e[7]; z.spdNow = e[8]; z.seen = now; if (e[9] && e[9] !== z.mask) ZLIMBS.forEach((l, i) => { if (e[9] & (1 << i) && !z.p.lost.has(l)) zLoseLimb(z, l, null, 0.5); }); }
      for (const z of ZM.zs.values()) if (!z.dead && now - z.seen > 1500) zRelease(z);
      break;
    }
    case 'zsw': { const z = ZM.zs.get(m.i); if (z) { z.atk = 0.8; z.av = m.v | 0; zSnd('swipe', zVol(z.pos)); } break; }
    case 'zlimb': { const z = ZM.zs.get(m.i); if (!z || z.dead) return; const kp = m.k === myId ? me.pos : players.get(m.k)?.p.root.position; zLoseLimb(z, m.l, kp, 1.2); squelch(zVol(z.pos) * 0.7); if (m.k === myId) { me.zpts += 20; feed(m.l.startsWith('leg') ? 'Leg off! It\'s crawling now (+20)' : 'Arm off! (+20)'); updateHud(); } break; }
    case 'zk': {
      const z = ZM.zs.get(m.i); if (!z || z.dead) return; z.dead = true; z.deadT = 0; ZM.killed = (ZM.killed || 0) + 1;
      const kp = m.k === myId ? me.pos : players.get(m.k)?.p.root.position || z.pos;
      const dx = z.pos.x - kp.x, dz = z.pos.z - kp.z, L = Math.hypot(dx, dz) || 1;
      for (const l of m.l || []) zLoseLimb(z, l, kp, m.g === 'gale' ? 2.5 : 1.5);
      if (m.g === 'gale') { z.p.setDeathDir(dx, dz, 3); z.fly = new THREE.Vector3(dx / L * 14, 7, dz / L * 14); }
      else if (m.h && m.g !== 'popper') headBurst({ p: z.p }, kp); else z.p.setDeathDir(dx, dz, m.g === 'coil' || m.g === 'popper' ? 2 : 1);
      if (m.g === 'coil') sparks(z.pos.clone().setY(z.pos.y + 1.2), 0x7fd4ff, 10); if (m.g === 'popper') sparks(z.pos.clone().setY(z.pos.y + 1.1), 0x7dff6a, 10);
      if (m.k === myId) { const bonus = m.g === 'knife' ? 130 : m.h ? 100 : 60; me.zpts += bonus; ZM.kills++; pointsPopup([`+${bonus}`, m.g === 'knife' ? 'KNIFE KILL' : m.h ? 'HEADSHOT KILL' : 'KILL']); killSound(); updateHud(); }
      break;
    }
    case 'zr': {
      ZM.round = m.r; ZM.over = false; big(`ROUND ${m.r}`, 3200); zSnd('round');
      if (me.dead) { zRespawn(); feed('You are back in the fight'); }
      updateHud(); break;
    }
    case 'zre': feed(`Round ${m.r} survived`); zSnd('roundend'); big(`ROUND ${m.r} CLEARED`, 2500); break;
    case 'zpl': { const pen = ZM.pens[m.i]; if (pen) zSetPlanks(pen, m.n, !!m.x); break; }
    case 'zdoor': zOpenDoor(m.i, m.f); break;
    case 'zboxr': zBoxStart(m); break;
    case 'zboxt': { const B = ZM.box; if (B.st === 'ready' || B.st === 'spin') { B.st = 'close'; B.t = 0; } break; }
    case 'zrefund': me.zpts += m.c; updateHud(); break;
    case 'zhit': zTakeHit(m.d); break;
    case 'zover': ZM.over = true; big(`GAME OVER · SURVIVED ${m.r} ROUND${m.r === 1 ? '' : 'S'}`, 7500); zSnd('roundend'); break;
    case 'zreset': zReset(); break;
    case 'zfx': zFx(m, false); break;
    case 'zforge': if (m.f !== myId) { ZM.forging = 3; zSnd('forge'); } break;
  }
}
function zWelcome() { return { r: ZM.round, d: ZM.doors.map(d => d.open ? 1 : 0), s: ZM.spot, p: ZM.pens.map(p => p.n) }; }

// ---------- player side: getting hit, respawning, points ----------
function zTakeHit(d) {
  if (me.dead || mode !== 'play' || !ZM.on) return;
  me.hp -= d; me.lastHurt = performance.now();
  $('dmg').style.opacity = 1; setTimeout(() => $('dmg').style.opacity = 0, 300); beep(120, 0.15, 0.2, 'sawtooth'); me.recoil = Math.max(me.recoil, 0.5);
  if (me.hp <= 0) { me.hp = 0; me.dead = true; setScope(false); me.zpts = Math.floor(me.zpts * 0.9); big('💀 YOU WENT DOWN · back next round if your team survives', 4000); }
  updateHud();
}
const ZSPAWN = [[6, 0, 0.6], [7.5, 0, 2.6], [3, 0, -2.6], [-6, 0, -1.6], [5.5, 0, -2.8], [-6.5, 0, 0.4], [1.5, 0, 3.0], [-4.5, 0, -2.9]];
function zRespawn() {
  me.loadout = ['hornet', null]; me.forged = [false, false]; me.slot = 0; me.rockets = 0;
  me.ammo = [WEAPONS.hornet.mag, 0]; me.reserve = [48, 0];
  const s = ZSPAWN[myIdx % ZSPAWN.length]; me.pos.set(s[0], 0.1, s[2]); me.vel.set(0, 0, 0); me.yaw = Math.atan2(s[0], s[2]); me.pitch = 0;
  me.hp = 100; me.dead = false; me.h = PH; me.crouch = false; me.slideT = 0; touchCrouch = false; me.reloading = 0; me.swapT = 0.3; me.streak = 0;
  showVGun(); updateHud();
}
function zSpend(c) { if (me.zpts < c) { zSnd('deny'); feed(`Need ${c} points`); return false; } me.zpts -= c; zSnd('buy'); updateHud(); return true; }
function zGive(id) {
  let slot = me.loadout[1] ? me.slot : 1; if (me.slot === 2) slot = 0;
  me.loadout[slot] = id; me.forged[slot] = false; me.ammo[slot] = WEAPONS[id].mag; me.reserve[slot] = zReserve(id, false);
  setSlotForce(slot); big(WEAPONS[id].name, 1500);
}

// ---------- interaction (E / USE) ----------
function zFindPrompt() {
  if (me.dead) return null; const p = me.pos; let best = null, bd = 1e9;
  const consider = (d, o) => { if (d < bd) { bd = d; best = o; } };
  for (const d of ZM.doors) if (!d.open && Math.abs(p.y) < 1.2) consider(Math.hypot(d.p.x - p.x, d.p.z - p.z) - 0.4, { k: 'door', d, txt: `clear the debris [${d.cost}]` });
  for (const b of ZM.buys) if (Math.abs(p.y - b.y) < 1.2) { const i = me.loadout.indexOf(b.id); consider(Math.hypot(b.p.x - p.x, b.p.z - p.z), { k: 'buy', b, txt: i >= 0 ? `buy ammo [${me.forged[i] ? 2500 : b.cost >> 1}]` : `buy ${WEAPONS[b.id].name} [${b.cost}]` }); }
  const B = ZM.box; if (B && B.g.visible) { const d = Math.hypot(B.g.position.x - p.x, B.g.position.z - p.z); if (Math.abs(p.y - B.g.position.y) < 1.2) { if (B.st === 'idle') consider(d - 0.3, { k: 'box', txt: 'open the Lucky Crate [950]' }); else if (B.st === 'ready' && B.by === myId) consider(d - 0.3, { k: 'take', txt: `take ${WEAPONS[B.w].name}` }); } }
  const F = ZM.forge; if (F && Math.abs(p.y - F.p.y) < 1.2 && me.slot < 2 && !ZM.forging) { const id = curId(); consider(Math.hypot(F.p.x - p.x, F.p.z - p.z) - 0.2, { k: 'forge', txt: me.forged[me.slot] ? 'weapon already forged' : `forge ${WEAPONS[id].name} [5000]` }); }
  for (const pen of ZM.pens) if (pen.n < 6) consider(Math.hypot(pen.out.x - p.x, pen.out.z - p.z) - 0.6, { k: 'rep', pen, txt: 'rebuild barrier (+10)' });
  return bd < 2.0 ? best : null;
}
function zUse(auto) {
  const P = ZM.prompt; if (!P || me.dead || ZM.useT > 0) return;
  if (auto && P.k !== 'rep') return;
  ZM.useT = P.k === 'rep' ? 0.55 : 0.4;
  if (P.k === 'door') { if (zSpend(P.d.cost)) { const m = { t: 'zdoor', i: P.d.i }; zcast(m); } }
  else if (P.k === 'buy') {
    const i = me.loadout.indexOf(P.b.id);
    if (i >= 0) { const c = me.forged[i] ? 2500 : P.b.cost >> 1; const w = me.forged[i] ? forgedW(P.b.id) : WEAPONS[P.b.id]; if (me.ammo[i] === w.mag && me.reserve[i] === zReserve(P.b.id, me.forged[i])) return; if (zSpend(c)) { me.ammo[i] = w.mag; me.reserve[i] = zReserve(P.b.id, me.forged[i]); updateHud(); } }
    else if (zSpend(P.b.cost)) zGive(P.b.id);
  } else if (P.k === 'box') { if (zSpend(950)) zsend({ t: 'zbox', have: me.loadout.filter(Boolean) }); }
  else if (P.k === 'take') { zGive(ZM.box.w); zcast({ t: 'zboxt' }); }
  else if (P.k === 'forge') {
    if (me.forged[me.slot]) return;
    if (zSpend(5000)) { const slot = me.slot; ZM.forging = 3; zSnd('forge'); zcast({ t: 'zforge' }); vMount.visible = false; setTimeout(() => { me.forged[slot] = true; const id = me.loadout[slot]; me.ammo[slot] = forgedW(id).mag; me.reserve[slot] = zReserve(id, true); vMount.visible = true; showVGun(); big(forgedW(id).name, 1800); updateHud(); }, 3000); }
  } else if (P.k === 'rep') { zsend({ t: 'zrep', i: P.pen.i }); me.zpts += 10; updateHud(); }
}

// ---------- the crate's show ----------
function zBoxStart(m) {
  const B = ZM.box; B.st = 'spin'; B.t = 0; B.w = m.w; B.by = m.by; B.mv = !!m.mv; B.ns = m.ns; zSnd('box', zVol(B.g.position));
  if (m.mv && m.by === myId) { me.zpts += 950; }
}
function zBoxUpdate(dt) {
  const B = ZM.box; if (!B) return; B.t += dt;
  B.beam.material.opacity = 0.09 + Math.sin(elapsed * 2) * 0.03;
  const showGun = (id) => { for (const k in B.guns) B.guns[k].visible = false; if (id) { const g = zBoxGun(id); g.visible = true; g.position.set(0, 0.75 + Math.min(1, B.t / 3) * 0.55, 0); B.gunM = g; } };
  if (B.st === 'idle') { B.lid.rotation.x += (0 - B.lid.rotation.x) * Math.min(1, dt * 8); return; }
  B.lid.rotation.x += (-1.7 - B.lid.rotation.x) * Math.min(1, dt * 6);
  if (B.st === 'spin') {
    const rate = 0.06 + Math.pow(B.t / 3.2, 2) * 0.35; B.cyc = (B.cyc || 0) - dt;
    if (B.cyc <= 0) { B.cyc = rate; const ids = [...CLASS_IDS, ...WONDER]; showGun(ids[(Math.random() * ids.length) | 0]); }
    if (B.t >= 3.2) {
      if (B.mv) { B.st = 'moth'; B.t = 0; showGun(null); B.moth.visible = true; B.moth.position.set(0, 0.6, 0); if (B.by === myId) big('The crate is moving… points refunded', 2200); feed('The Lucky Crate is moving!'); }
      else { B.st = 'ready'; B.t = 0; showGun(B.w); if (B.by === myId) feed(`Lucky Crate: ${WEAPONS[B.w].name}${WONDER.includes(B.w) ? ' ✦ WONDER WEAPON' : ''}`); }
    }
  } else if (B.st === 'ready') {
    if (B.gunM) { B.gunM.position.y = 1.25 - Math.min(1, B.t / 9) * 0.55; B.gunM.rotation.y += dt * 0.6; }
    if (B.t > 9) { B.st = 'close'; B.t = 0; }
  } else if (B.st === 'close') { showGun(null); if (B.t > 0.6) B.st = 'idle'; }
  else if (B.st === 'moth') {
    B.moth.position.y = 0.6 + B.t * 1.4; B.moth.rotation.y += dt * 5; B.moth.children.forEach((c, k) => { if (k > 3) c.rotation.y = Math.sin(elapsed * 25) * 0.8; });
    if (B.t > 2.6) { B.moth.visible = false; B.g.scale.setScalar(Math.max(0.01, 1 - (B.t - 2.6) * 2)); }
    if (B.t > 3.2) { zPlaceBox(B.ns); B.st = 'idle'; feed('The Lucky Crate reappeared somewhere else'); }
  }
}

// ---------- weapons: knife, Plasma Popper, Gale Cannon, Coilgun ----------
function zKnife() {
  if (me.dead || ZM.knifeCd > 0 || mode !== 'play' || ZM.forging) return;
  ZM.knifeCd = 0.6; ZM.knifeT = 0.32; zSnd('knife');
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw); let best = null, bd = 2.3;
  for (const z of ZM.zs.values()) { if (z.dead || z.st === 0) continue; const dx = z.pos.x - me.pos.x, dz = z.pos.z - me.pos.z, d = Math.hypot(dx, dz); if (d < bd && Math.abs(z.pos.y - me.pos.y) < 1.3 && (dx * fx + dz * fz) / (d || 1) > 0.45) { bd = d; best = z; } }
  if (best) { hitMarker(false); zHitLocal(best.id, 150, false, 'knife'); sparks(best.pos.clone().setY(best.pos.y + 1.2), 0x6a1010, 6); }
}
function zHitLocal(id, dmg, head, gun, limb) {
  const z = ZM.zs.get(id); if (!z || z.dead) return;
  me.zpts += 10; z.hitFx = limb || (head ? 'head' : 'body'); updateHud();
  if (isHost) zHostDamage(id, dmg, head, gun, myId, limb); else net({ t: 'zh', i: id, d: dmg, h: head ? 1 : 0, g: gun, l: limb });
}
function zMuzzle() { const vg = vGun(curId()); vg.add(flash); flash.position.copy(vg.userData.muzzle); flash.updateMatrixWorld(true); const p = new THREE.Vector3(); flash.getWorldPosition(p); return p; }
// popper and gale are handled here; returns true when it took the shot
function zFire(w, id) {
  if (!w.proj && !w.blast) return false;
  if (me.ammo[me.slot] <= 0) { startReload(); return true; }
  me.ammo[me.slot]--; me.cooldown = w.rate; me.firedT = 0.12; syncCamera();
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir); const origin = camera.getWorldPosition(new THREE.Vector3()), mz = zMuzzle();
  if (w.proj) { const v = dir.clone().multiplyScalar(42); zBall(mz, v, true, w.dmg.body, id); net({ t: 'zfx', k: 'pop', a: mz.toArray().map(n => +n.toFixed(2)), v: v.toArray().map(n => +n.toFixed(2)) }); zSnd('pop'); me.recoil = 0.45; }
  else {
    zSnd('gale'); me.recoil = 1; camKick = 1; boom(1, 0.6);
    for (const z of ZM.zs.values()) { if (z.dead || z.st === 0) continue; zV.copy(z.pos).setY(z.pos.y + 1.1).sub(origin); const d = zV.length(); if (d < w.range && zV.normalize().dot(dir) > 0.72) zHitLocal(z.id, w.dmg.body, false, 'gale'); }
    zFx({ k: 'gale', a: mz.toArray(), d: dir.toArray() }, true); net({ t: 'zfx', k: 'gale', a: mz.toArray().map(n => +n.toFixed(2)), d: dir.toArray().map(n => +n.toFixed(3)) });
  }
  if (me.ammo[me.slot] <= 0) setTimeout(startReload, 250);
  updateHud(); return true;
}
const zBallGeo = new THREE.SphereGeometry(0.11, 10, 8), zBallMat = new THREE.MeshBasicMaterial({ color: 0x9dff7a });
function zBall(p, v, mine, dmg, id) { const m = new THREE.Mesh(zBallGeo, zBallMat); m.position.copy(p); scene.add(m); const halo = new THREE.Mesh(fxSphere, new THREE.MeshBasicMaterial({ color: 0x5dff4a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.setScalar(0.25); m.add(halo); ZM.balls.push({ m, v: v.clone(), mine, dmg, id, t: 0 }); }
function zBallsUpdate(dt) {
  for (let i = ZM.balls.length - 1; i >= 0; i--) {
    const b = ZM.balls[i]; b.t += dt; let hit = false;
    for (let k = 0; k < 4 && !hit; k++) {
      b.m.position.addScaledVector(b.v, dt / 4);
      if (b.t > 3 || pointHitsWorld(b.m.position)) hit = true;
      for (const z of ZM.zs.values()) if (!z.dead && z.st && Math.abs(b.m.position.y - z.pos.y - 1) < 1.1 && Math.hypot(b.m.position.x - z.pos.x, b.m.position.z - z.pos.z) < 0.45) hit = true;
    }
    if (hit) {
      const p = b.m.position.clone(); scene.remove(b.m); ZM.balls.splice(i, 1);
      part(p, 0.2, 2.6, 0.35, 0x7dff6a, true, new THREE.Vector3(), 0.8); sparks(p, 0x9dff7a, 10); zSnd('zap', zVol(p) * 0.6);
      if (b.mine) for (const z of ZM.zs.values()) if (!z.dead && z.st && z.pos.clone().setY(z.pos.y + 1).distanceTo(p) < 2.4) zHitLocal(z.id, b.dmg, false, 'popper');
    }
  }
}
function zBolt(a, b, color = 0x8fd8ff) { // jagged lightning between two points
  const pts = [a.clone()], n = 7; for (let k = 1; k < n; k++) { const q = a.clone().lerp(b, k / n); q.x += (Math.random() - 0.5) * 0.5; q.y += (Math.random() - 0.5) * 0.5; q.z += (Math.random() - 0.5) * 0.5; pts.push(q); } pts.push(b.clone());
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true })); scene.add(l); fxList.push({ o: l, t: 0.25, max: 0.25 });
}
function zCoilBlast(end, victim, w) {
  const hitIds = new Set(); if (victim && victim.startsWith && victim.startsWith('z:')) hitIds.add(+victim.split(':')[1]);
  const chain = [];
  for (const z of ZM.zs.values()) { if (z.dead || !z.st || hitIds.has(z.id)) continue; const c = z.pos.clone().setY(z.pos.y + 1.1), d = c.distanceTo(end); if (d < 3) { hitIds.add(z.id); zHitLocal(z.id, Math.round(w.dmg.body * 0.7), false, 'coil'); } }
  const cand = [...ZM.zs.values()].filter(z => !z.dead && z.st && !hitIds.has(z.id)).map(z => [z, z.pos.distanceTo(end)]).filter(e => e[1] < 9).sort((a, b) => a[1] - b[1]).slice(0, 3);
  for (const [z] of cand) { zHitLocal(z.id, Math.round(w.dmg.body * 0.55), false, 'coil'); chain.push(z.pos.clone().setY(z.pos.y + 1.1)); }
  const m = { k: 'coil', e: end.toArray().map(n => +n.toFixed(2)), c: chain.map(v => v.toArray().map(n => +n.toFixed(2))) };
  zFx(m, true); net({ t: 'zfx', ...m });
}
function zFx(m, mine) {
  if (m.k === 'pop' && !mine) { zBall(new THREE.Vector3(...m.a), new THREE.Vector3(...m.v), false, 0, 'popper'); zSnd('pop', zVol(new THREE.Vector3(...m.a))); }
  else if (m.k === 'gale') {
    const a = new THREE.Vector3(...m.a), d = new THREE.Vector3(...m.d);
    for (let k = 0; k < 6; k++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3 + k * 0.5, 0.06, 6, 24), new THREE.MeshBasicMaterial({ color: 0xcfefff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); ring.position.copy(a).addScaledVector(d, 1 + k * 1.6); ring.lookAt(ring.position.clone().add(d)); scene.add(ring); fxList.push({ o: ring, t: 0.35 + k * 0.06, max: 0.35 + k * 0.06, grow: 0.5 }); }
    if (!mine) zSnd('gale', zVol(a));
  } else if (m.k === 'coil') {
    const e = new THREE.Vector3(...m.e);
    const s = new THREE.Mesh(fxSphere, new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); s.userData.shared = true; s.scale.setScalar(0.5); s.position.copy(e); scene.add(s); fxList.push({ o: s, t: 0.4, max: 0.4, grow: 2.2 });
    sparks(e, 0xbfeaff, 14); for (let k = 0; k < 4; k++) zBolt(e, e.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 2, (Math.random() - 0.5) * 4)));
    let prev = e; for (const c of m.c) { const v = new THREE.Vector3(...c); zBolt(prev, v); zBolt(prev, v, 0xffffff); prev = v; }
    zSnd('zap', zVol(e)); if (boomLight) { boomLight.color.set(0x7fd4ff); boomLight.position.copy(e); boomLight.intensity = 25; setTimeout(() => { boomLight.intensity = 0; boomLight.color.set(0xff8a30); }, 120); }
  }
}

// ---------- sounds ----------
function zVol(p) { return Math.max(0.05, 1 - p.distanceTo(me.pos) / 40); }
function zSnd(kind, vol = 1) {
  if (!actx) return; const t = actx.currentTime;
  if (kind === 'groan') { const f = 65 + Math.random() * 55; tone(t, 0.9, { f, f2: f * 0.7, type: 'sawtooth', vol: 0.06 * vol }); nz(t, 0.85, { type: 'bandpass', f: 420 + Math.random() * 380, f2: 260, q: 4, vol: 0.2 * vol, attack: 0.08 }); }
  else if (kind === 'pop') { tone(t, 0.2, { f: 1500, f2: 260, type: 'square', vol: 0.14 * vol }); tone(t, 0.25, { f: 700, f2: 1400, type: 'sine', vol: 0.12 * vol }); nz(t, 0.1, { type: 'highpass', f: 3000, vol: 0.1 * vol }); }
  else if (kind === 'gale') { nz(t, 1.3, { type: 'lowpass', f: 3500, f2: 140, vol: 0.9 * vol, attack: 0.01 }); tone(t, 0.7, { f: 110, f2: 28, vol: 0.6 * vol }); nz(t, 0.5, { type: 'bandpass', f: 600, f2: 2400, q: 1, vol: 0.4 * vol }); }
  else if (kind === 'zap') { nz(t, 0.35, { type: 'bandpass', f: 2500, f2: 6500, q: 1.5, vol: 0.35 * vol }); tone(t, 0.3, { f: 95, f2: 45, type: 'square', vol: 0.12 * vol }); for (let k = 0; k < 5; k++) nz(t + k * 0.04, 0.03, { type: 'highpass', f: 5000, vol: 0.2 * vol }); }
  else if (kind === 'coil') { tone(t, 0.18, { f: 300, f2: 2200, type: 'sawtooth', vol: 0.14 }); nz(t, 0.25, { type: 'bandpass', f: 3500, q: 2, vol: 0.35 }); tone(t, 0.25, { f: 70, f2: 40, vol: 0.4 }); }
  else if (kind === 'plank') { nz(t, 0.16, { type: 'bandpass', f: 850, q: 2, vol: 0.4 * vol }); tone(t, 0.09, { f: 170, f2: 80, vol: 0.35 * vol }); }
  else if (kind === 'buy') { tone(t, 0.1, { f: 660, type: 'triangle', vol: 0.15 }); tone(t + 0.09, 0.16, { f: 990, type: 'triangle', vol: 0.15 }); }
  else if (kind === 'deny') tone(t, 0.18, { f: 140, type: 'square', vol: 0.1 });
  else if (kind === 'round') { [196, 233, 294, 233, 392].forEach((f, i) => tone(t + i * 0.28, 0.5, { f, type: 'triangle', vol: 0.12 })); tone(t, 1.8, { f: 49, type: 'sawtooth', vol: 0.05 }); }
  else if (kind === 'roundend') [392, 330, 294, 262].forEach((f, i) => tone(t + i * 0.3, 0.45, { f, type: 'triangle', vol: 0.12 }));
  else if (kind === 'box') { for (let i = 0; i < 14; i++) tone(t + i * 0.22, 0.12, { f: 520 + ((i * 7) % 5) * 90, type: 'triangle', vol: 0.07 * vol }); }
  else if (kind === 'forge') { for (let i = 0; i < 20; i++) nz(t + i * 0.13, 0.08, { type: 'bandpass', f: 1800, q: 4, vol: 0.15 }); tone(t, 2.8, { f: 80, f2: 160, type: 'sawtooth', vol: 0.06 }); tone(t + 2.8, 0.5, { f: 880, f2: 1760, type: 'triangle', vol: 0.15 }); }
  else if (kind === 'swipe') nz(t, 0.14, { type: 'bandpass', f: 1500, f2: 500, q: 1, vol: 0.35 * vol });
  else if (kind === 'knife') nz(t, 0.12, { type: 'highpass', f: 2500, f2: 6000, vol: 0.25 });
}

// ---------- per frame (everyone) ----------
function zUpdate(dt, t) {
  if (!ZM.on) return;
  if (isHost) zSim(dt);
  ZM.useT = Math.max(0, ZM.useT - dt); ZM.knifeCd = Math.max(0, ZM.knifeCd - dt);
  // zombie bodies
  for (const z of [...ZM.zs.values()]) {
    if (!isHost && !z.dead) { z.pos.lerp(z.tgt, Math.min(1, dt * 10)); }
    if (z.dead) { z.deadT += dt; if (z.fly) { z.pos.addScaledVector(z.fly, dt); z.fly.y -= 18 * dt; const fy = floorAt(z.pos.x, z.pos.z, z.pos.y + 0.5); if (z.pos.y < fy) { z.pos.y = fy; z.fly = null; } } if (z.deadT > 3.2) { zRelease(z); continue; } }
    let dy = z.tyaw - z.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); z.yaw += dy * Math.min(1, dt * 8);
    z.t2 = (z.t2 || 0) + dt; const rise = z.st === 0 ? Math.min(1, z.t2 / 1.5) : 1;
    const r = z.p.root; r.position.set(z.pos.x, z.pos.y - (1 - rise) * 1.7, z.pos.z); r.rotation.y = z.yaw;
    if (z.st === 0 && Math.random() < dt * 8) part(z.pos.clone().setY(0.1), 0.06, 0.18, 0.6, 0x3b2e22, false, new THREE.Vector3((Math.random() - 0.5) * 2, 2.5, (Math.random() - 0.5) * 2), 1, 9);
    if (!isHost) z.atk = Math.max(0, z.atk - dt);
    z.st3t = z.st === 3 ? (z.st3t || 0) + dt : 0;
    z.p.animate(dt, { t: t + z.id * 1.7, spd: z.dead ? 0 : z.spdNow, run: z.run, st: z.st, atk: z.atk > 0 && z.st >= 4 ? 1 - z.atk / 0.8 : -1, av: z.av, dead: z.dead, deadT: z.deadT, hit: z.hitFx, crawl: z.crawl, rise: Math.min(1, z.t2 / 1.5), climb: Math.min(1, z.st3t / 0.95) });
    z.hitFx = null;
  }
  // groans from whoever is closest
  ZM.groanT -= dt; if (ZM.groanT <= 0) { ZM.groanT = 0.7 + Math.random() * 1.6; let c = null, cd = 30; for (const z of ZM.zs.values()) if (!z.dead) { const d = z.pos.distanceTo(me.pos); if (d < cd && Math.random() < 0.6) { cd = d; c = z; } } if (c) zSnd('groan', zVol(c.pos) * (c.run === 2 ? 1.3 : 1)); }
  // flying planks, debris falling away
  if (ZM.flying) for (let i = ZM.flying.length - 1; i >= 0; i--) { const f = ZM.flying[i]; f.t -= dt; f.v.y -= 12 * dt; f.m.position.addScaledVector(f.v, dt); f.m.rotation.x += dt * 6; if (f.t <= 0) { scene.remove(f.m); ZM.flying.splice(i, 1); } }
  for (const pen of ZM.pens) for (const p of pen.planks) if (p.visible && p.position.y > p.userData.home.y) p.position.y = Math.max(p.userData.home.y, p.position.y - dt * 3);
  for (const d of ZM.doors) if (d.fall > 0) { d.fall -= dt; d.g.position.y -= dt * 3; d.g.rotation.x += dt * 0.6; if (d.fall <= 0) d.g.visible = false; }
  zBoxUpdate(dt); zBallsUpdate(dt);
  // forge machine
  if (ZM.forge) { ZM.forge.wheel.rotation.x += dt * (ZM.forging > 0 ? 14 : 0.8); ZM.forge.needle.position.y = 1.48 + (ZM.forging > 0 ? Math.sin(t * 40) * 0.08 : 0); if (ZM.forging > 0) { ZM.forging -= dt; if (Math.random() < dt * 20) sparks(ZM.forge.p.clone().setY(ZM.forge.p.y + 1.1), 0xd9b8ff, 2); } }
  // knife slash on the viewmodel
  const kg = vGunCache.knife;
  if (ZM.knifeT > 0) { ZM.knifeT -= dt; const k = 1 - ZM.knifeT / 0.32; for (const id in vGunCache) vGunCache[id].visible = id === 'knife'; const g = vGun('knife'); g.rotation.set(-0.3 + Math.sin(k * Math.PI) * 0.6, 0.9 - k * 1.8, -0.4 + k * 0.6); if (ZM.knifeT <= 0) { g.rotation.set(0, 0, 0); showVGun(); } }
  else if (kg && kg.visible && curId() !== 'knife') kg.visible = false;
  // prompt + held USE for repairs
  ZM.prompt = zFindPrompt(); const pr = $('zprompt');
  const txt = ZM.prompt ? `${IS_TOUCH ? 'Tap USE to' : 'Press E to'} ${ZM.prompt.txt}` : '';
  if (pr.textContent !== txt) pr.textContent = txt;
  if (IS_TOUCH) $('tUse').style.opacity = ZM.prompt ? 1 : 0.35;
  if ((keys.KeyE || ZM.useHeld) && ZM.prompt && ZM.prompt.k === 'rep') zUse(true);
}

// ---------- start / reset ----------
function zInit() {
  if (ZM.on) return; ZM.on = true;
  rocketAvail = false; rocketPickup.visible = false; jetT = 0;
  if (!ZM.built) { ZM.built = true; PEN_DEF.forEach((d, i) => zBuildPen(i, ...d)); zBuildDoors(); zBuildBuys(); zBuildBox(); zBuildForge(); zNavBuild(); }
  for (let k = 0; k < 6; k++) { const z = zAlloc(-1 - k); zRelease(z); }
  me.zpts = 500; ZM.kills = 0;
  const W = ZM.pend; ZM.pend = null;
  if (W) { ZM.round = W.r; (W.d || []).forEach((o, i) => { if (o) zOpenDoor(i, hostId); }); if (W.s) zPlaceBox(W.s); (W.p || []).forEach((n, i) => ZM.pens[i] && zSetPlanks(ZM.pens[i], n)); }
  $('zprompt').style.display = 'block'; if (IS_TOUCH) { $('tUse').style.display = ''; $('tKnife').style.display = ''; }
  $('bClass2').style.display = 'none'; $('help').textContent = 'WASD move · mouse aim/shoot · E use/buy · V knife · R reload · Q swap · C crouch/slide · TAB points';
  if (isHost && ZM.round === 0) setTimeout(() => { if (ZM.on && ZM.round === 0) zStartRound(1); }, 4000);
  renderer.shadowMap.needsUpdate = true;
}
function zReset() {
  for (const z of [...ZM.zs.values()]) zRelease(z);
  for (const d of ZM.doors) if (d.open) { d.open = false; d.fall = 0; d.g.position.y = 0; d.g.rotation.x = 0; d.g.visible = true; solids.push(d.s); scene.add(d.lab); }
  for (const pen of ZM.pens) zSetPlanks(pen, 6); ZM.box.st = 'idle'; zPlaceBox(0); ZM.boxUses = 0;
  zEdges(); ZM.round = 0; ZM.over = false; ZM.toSpawn = 0; ZM.interT = 0; me.zpts = 500; ZM.kills = 0;
  zRespawn(); big('NEW GAME · get ready', 2500);
  if (isHost) setTimeout(() => { if (ZM.on && ZM.round === 0) zStartRound(1); }, 3500);
}
function zHud() {
  $('mode').textContent = 'Zombies · co-op';
  $('score').innerHTML = `<div class="zround">${ZM.round || '–'}</div>`;
  const rows = [[myId, myName, me.zpts, ZM.kills, me.dead], ...[...players].filter(([, p]) => !p.bot).map(([id, p]) => [id, p.name, p.zp || 0, p.zk || 0, p.dead])].sort((a, b) => b[2] - a[2]);
  $('board').innerHTML = `<div class="hd"><span>#</span><span>ROUND ${ZM.round}</span><span>POINTS</span><span>KILLS</span><span></span></div>` + rows.map(([id, n, pts, k, dd], r) => `<div class="${id === myId ? 'mine' : ''}" style="color:#ffe9a8"><span>${r + 1}</span><span>${escapeHtml(n)}${dd ? ' 💀' : ''}</span><span>${pts}</span><span>${k}</span><span></span></div>`).join('');
  $('myPts').textContent = me.zpts + ' PTS';
  const hp = Math.max(0, Math.round(me.hp)); $('hp').style.width = hp + '%'; $('hpNum').textContent = hp; $('hp').style.background = hp > 50 ? '#7dff8a' : hp > 25 ? '#ffd23f' : '#ff4d4d';
  const w = curW();
  const count = me.reloading > 0 ? '<small>RELOADING</small>' : `${me.ammo[me.slot]}<small> / ${me.reserve[me.slot]}</small>`;
  const slots = [0, 1].filter(i => me.loadout[i]).map(i => `<div class="${i === me.slot ? 'on' : ''}">${me.forged[i] ? forgedW(me.loadout[i]).name : WEAPONS[me.loadout[i]].name}</div>`).join('');
  $('ammo').innerHTML = `<div class="n">${count}</div><div class="w">${w.name}</div><div id="wslots">${slots}</div>`;
  $('streak').innerHTML = '';
}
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
  else if (m.t === 'died' || m.t === 'hello' || m.t === 'pick' || m.t === 'car' || m.t === 'zh' || m.t === 'zrep' || m.t === 'zbox') { if (isHost) hostData(m); else pub('h', m); }
  else pub('r', m);
}
function onMsg(topic, payload) {
  let m; try { m = JSON.parse(payload.toString()); } catch (e) { return; }
  if (!m || !m.t || m.f === myId) return;
  if (Q.get('test')) { const rx = window.__rx = window.__rx || {}; rx[m.t] = (rx[m.t] || 0) + 1; }
  if (topic === base + 'h') { if (isHost) hostData(m); return; }
  onData(m);
}
function status(t) { $('status').textContent = t; }
function genCode() { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 6; i++) s += a[(Math.random() * a.length) | 0]; return s; }
function joinUrl() { return location.origin + location.pathname + '?join=' + myCode + '&b=' + brokerIdx + (Q.get('mb') ? '&mb=' + encodeURIComponent(Q.get('mb')) : ''); }
async function invite() {
  const url = joinUrl();
  const text = settings.zm ? `🧟 ${myName} needs backup in Puppet Brawl ZOMBIES (co-op). Tap to join:` : `🔫 ${myName} challenged you to Puppet Brawl (${settings.teams ? 'Red vs Blue' : 'free for all'}, first to ${settings.target}). Tap to join:`;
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
    $('sub').textContent = settings.zm ? 'Zombies lobby ready. Text the invite to up to 7 friends, then enter.' : `Match ready (${settings.teams ? 'Red vs Blue' : 'Free for all'}, first to ${settings.target}). Text the same invite to everyone, up to 8 players.`;
    $('bInvite').style.display = '';
    $('bSolo').style.display = ''; $('bSolo').textContent = 'Enter arena';
    $('bSolo').onclick = () => { startGame(); big('Friends drop in as they join. Tap 📱 Invite to text more!', 3000); };
    status('Waiting for friends…');
  });
}
function hostData(m) {
  const id = m.f;
  switch (m.t) {
    case 'car': hostCarDamage(m.i, m.d, id); break;
    case 'zh': case 'zrep': case 'zbox': zHostMsg(m); break;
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
      sendU(id, { t: 'welcome', you: pl.idx, roster, settings, sc: scores, pt: points, de: deaths, rl: rocketAvail ? 1 : 0, rs: rocketSpot, cars: CARS.map(c => c.dead ? 1 : 0), jet: jetT, z: settings.zm ? zWelcome() : undefined });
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
      onWelcome(); hostId = m.f; myIdx = m.you; settings = m.settings; scores = m.sc || {}; points = m.pt || {}; deaths = m.de || {}; rocketAvail = !!m.rl; setRocketSpot(m.rs || 0); (m.cars || []).forEach((d, i) => { if (d) wreckCar(i, false); }); if (m.jet > 0) jetT = m.jet;
      for (const r of m.roster) if (r.id !== myId) addPlayer(r.id, r.idx, r.n);
      if (settings.zm) { ZM.pend = m.z; startGame(); big('🧟 ZOMBIES CO-OP · hold the line together', 2600); break; }
      startGame(); big(`⚔️ ${settings.teams ? (teamOf(myIdx) ? 'You are BLUE' : 'You are RED') : 'FREE FOR ALL'} · first to ${settings.target}`, 2600);
      break;
    case 'join': if (m.id !== myId) { addPlayer(m.id, m.idx, m.n); feed(m.n + ' joined!'); } break;
    case 'leave': if (players.has(m.id)) { feed(nameOf(m.id) + ' left'); removePlayer(m.id); delete scores[m.id]; updateHud(); } break;
    case 'hostleft': if (!isHost) { big('The host ended the match', 5000); setTimeout(() => location.href = location.pathname, 5000); } break;
    case 's': {
      let pl = players.get(m.f);
      if (!pl) { if (mode !== 'play' || m.i === undefined || !m.n) return; pl = addPlayer(m.f, m.i, m.n); }
      pl.seen = performance.now();
      { // jitter buffer: stamp with the sender's clock mapped onto ours (tracks the fastest delivery seen)
        const now = performance.now(), ts = m.ts ?? now; const off = now - ts;
        pl.off = pl.off === undefined ? off : Math.min(off, pl.off + 2);
        (pl.snaps = pl.snaps || []).push({ t: ts + pl.off, p: m.p, y: m.y, x: m.x });
        if (pl.snaps.length > 30) pl.snaps.shift();
      } pl.dead = !!m.d; pl.reload = !!m.r; pl.jet = m.j || 0; pl.c = m.c || 0;
      pl.p.setGun(m.g); pl.p.setCamo(camoLevel(m.k || 0)); if (m.zp !== undefined && (pl.zp !== m.zp || pl.zk !== m.zk || pl.dd !== pl.dead)) { pl.zp = m.zp; pl.zk = m.zk; pl.dd = pl.dead; updateHud(); }
      break;
    }
    case 'fx': {
      const a = new THREE.Vector3(...m.a), b = new THREE.Vector3(...m.b);
      tracer(a, b, 0xff9ee6); gunSound(m.g, Math.max(0.12, 1 - a.distanceTo(me.pos) / 80), a);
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
    case 'carboom': onCarBoom(m); break;
    case 'carsmoke': if (CARS[m.i]) CARS[m.i].smoking = true; break;
    case 'carfix': fixCar(m.i); break;
    default: if (m.t[0] === 'z' && settings.zm) zOn(m);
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
  if (settings.zm && inGame) return;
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
  if (key === 'teams') { settings.zm = settings.teams === 2 ? 1 : 0; if (settings.zm) settings.teams = 0; $('targetRow').style.display = settings.zm ? 'none' : ''; $('bClass').style.display = settings.zm ? 'none' : ''; $('classLabel').style.display = settings.zm ? 'none' : ''; }
};
try { $('name').value = localStorage.getItem('pb_name') || ''; } catch (e) { }
function startGame() {
  audio(); if (mode === 'play') return;
  mode = 'play';
  $('menu').style.display = 'none'; $('hud').style.display = 'block'; $('topbtns').style.display = 'flex';
  if (IS_TOUCH) { $('touch').style.display = 'block'; try { document.documentElement.requestFullscreen?.().catch(() => { }); } catch (e) { } }
  else $('help').style.display = 'block';
  $('bInvite2').style.display = isHost && !solo ? '' : 'none';
  vSleeve.color.set(TEAMCOL[teamOf(myIdx)][0]); vFur.color.set(FUR[myIdx % FUR.length]);
  if (settings.zm) zInit();
  respawn(); updateHud();
}
$('bHost').onclick = () => settings.zm ? host() : openClass(false, host);
$('bInvite').onclick = invite; $('bInvite2').onclick = invite;
$('bClass').onclick = () => openClass(false); $('bClass2').onclick = () => openClass(true);
$('bMusic').onclick = () => { audio(); setMusic(!musicOn); $('bMusic').style.opacity = musicOn ? 1 : 0.45; };
$('bMusic').style.opacity = musicOn ? 1 : 0.45;
$('bBoard').onclick = () => { const b = $('board'); b.style.display = b.style.display === 'block' ? 'none' : 'block'; };
$('hud').addEventListener('click', () => { });
$('bSolo').onclick = () => settings.zm ? (readName(), solo = true, isHost = true, startGame(), big('🧟 ZOMBIES · survive as many rounds as you can', 3000)) : openClass(false, () => {
  readName(); solo = true; isHost = true;
  addPlayer('bot1', 1, 'Bot Buttons', true).target.set(-20, 0.05, 0.5);
  addPlayer('bot2', 3, 'Bot Felty', true).target.set(20, 0.05, -0.5);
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

// one-time reflection capture so paint, glass and metal reflect the sky and the island
function captureEnv() {
  const rt = new THREE.WebGLCubeRenderTarget(HIQ ? 256 : 128, { type: THREE.HalfFloatType });
  const cc = new THREE.CubeCamera(0.5, 500, rt); cc.position.set(0, 9, 0); scene.add(cc);
  view.visible = false; cc.update(renderer, scene); view.visible = true;
  scene.environment = pmrem.fromCubemap(rt.texture).texture; scene.remove(cc);
}
setupMirrors();
function lightingReady() { captureEnv(); bakeInteriorProbes(); if (gfx === 'ultra') setGfx('ultra'); warmShaders(); renderer.shadowMap.needsUpdate = true; }
if (texPending === 0) lightingReady(); else texReady.push(lightingReady);
if (!HIQ) $('bGfx').style.display = 'none';
$('bGfx').textContent = gfx === 'ultra' ? 'GFX ULTRA' : 'GFX HIGH';
$('bGfx').onclick = () => { setGfx(gfx === 'ultra' ? 'high' : 'ultra'); feed(gfx === 'ultra' ? 'ULTRA: ray-marched screen-space reflections on floors, glass and water' : 'HIGH graphics'); };
// ================= loop =================
// reload choreography per weapon type: tilt, mag out, new mag in, charge (bolt / cylinder / tube for the others)
const _rp = { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0 };
const seg = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a))), ease = x => x * x * (3 - 2 * x), bump = (t, a, b) => Math.sin(seg(t, a, b) * Math.PI);
function reloadPose(w, t) {
  const g = vGunCache[curId()]; const P = _rp; P.px = P.py = P.pz = P.rx = P.ry = P.rz = 0;
  const mag = g && g.userData.mag, lh = g && g.userData.lhand;
  if (mag) { mag.position.copy(g.userData.magHome); mag.visible = true; }
  if (lh) lh.position.set(0, 0, 0);
  if (t < 0 || !g) return P;
  const tilt = ease(seg(t, 0, 0.15)) * (1 - ease(seg(t, 0.85, 1)));
  if (w.cat === 'SNIPER') { // roll the rifle, work the bolt, thumb rounds in, close the bolt
    P.rz = tilt * 0.35; P.rx = tilt * 0.12; P.py = -tilt * 0.03;
    if (lh) { const k = bump(t, 0.12, 0.28) + bump(t, 0.75, 0.9); lh.position.set(0.18 * k, 0.12 * k, 0.45 * k); for (let i = 0; i < 3; i++) { const b = bump(t, 0.32 + i * 0.13, 0.42 + i * 0.13); lh.position.x += 0.12 * b; lh.position.y += 0.1 * b; lh.position.z += 0.3 * b; } }
    P.pz += bump(t, 0.12, 0.28) * 0.02 + bump(t, 0.75, 0.9) * 0.02;
  } else if (w.model === 'revolver') { // swing the cylinder out, dump, speed-load, snap shut
    P.rz = -tilt * 0.9; P.rx = tilt * 0.35 + bump(t, 0.25, 0.4) * 0.4; P.py = -tilt * 0.02;
    if (lh) { const k = ease(seg(t, 0.4, 0.55)) * (1 - ease(seg(t, 0.7, 0.8))); lh.position.set(0.04 * k, -0.25 * k, 0.1 * k); }
    P.rz += bump(t, 0.82, 0.92) * 0.25;
  } else if (w.rocket) { P.py = -tilt * 0.12; P.rx = -tilt * 0.4; }
  else { // magazine weapons
    P.rz = tilt * (w.cat === 'PISTOL' ? 0.35 : 0.5); P.rx = tilt * 0.15; P.py = -tilt * 0.02;
    if (mag) {
      const out = ease(seg(t, 0.15, 0.38)), inn = ease(seg(t, 0.48, 0.68));
      if (t < 0.48) { mag.position.y -= out * 0.6; mag.visible = out < 0.9; }
      else { mag.position.y -= (1 - inn) * 0.5; mag.position.z += (1 - inn) * 0.08; }
      if (lh) { // left hand follows the mag down and brings the new one up
        const hl = g.userData.hl, mh = g.userData.magHome; const toMag = new THREE.Vector3(mh.x - hl[0], mh.y - hl[1] - 0.12, mh.z - hl[2] + 0.06);
        const k = ease(seg(t, 0.15, 0.3)) * (1 - ease(seg(t, 0.72, 0.85)));
        lh.position.copy(toMag).multiplyScalar(k); lh.position.y -= k * (t < 0.48 ? out * 0.25 : (1 - inn) * 0.5);
      }
      P.py += bump(t, 0.6, 0.7) * 0.02; // seat the mag
    }
    const ch = bump(t, 0.76, 0.9); P.pz += ch * 0.05; P.rx -= ch * 0.08; // charge
  }
  return P;
}
let tuck = 0;
let last = performance.now(), sendT = 0, elapsed = 0, boltT = 0, sprintK = 0, slideK = 0, adsK = 0, stepPh = 0, sendN = 0, lastSig = '', vyLag = 0, vyLagV = 0, frameN = 0, perfT = 0, perfN = 0;
let shadowEvery = 3, statN = 0, statT = 0;
const statsEl = Q.get('stats') ? Object.assign(document.body.appendChild(document.createElement('div')), { style: 'position:fixed;left:6px;bottom:6px;z-index:99;font:11px monospace;color:#fff;background:#0008;padding:3px 6px;border-radius:4px;pointer-events:none' }) : null;
const sway = { x: 0, y: 0, vx: 0, vy: 0, roll: 0 };
// phones: keep frame rate up by trading resolution (adaptive pixel ratio)
function adaptQuality(dt) {
  if (!IS_TOUCH && !Q.get('adapt')) return;
  perfT += dt; perfN++;
  if (perfT >= 2) {
    const ms = perfT / perfN * 1000; perfT = 0; perfN = 0;
    let nd = dpr; if (ms > 24 && dpr > 0.7) nd = Math.max(0.7, dpr - 0.15); else if (ms < 15 && dpr < DPR_MAX) nd = Math.min(DPR_MAX, dpr + 0.1);
    // second tier of the frame budget: once resolution is at its floor, refresh shadows less often instead of dropping frames
    if (ms > 26 && dpr <= 0.71) shadowEvery = Math.min(8, shadowEvery + 2); else if (ms < 16) shadowEvery = Math.max(3, shadowEvery - 1);
    if (nd !== dpr) { dpr = nd; renderer.setPixelRatio(dpr); composer && composer.setPixelRatio && composer.setPixelRatio(dpr); }
  }
}
function loop(now) {
  requestAnimationFrame(loop); if (window.__pbPause) return; // test hook: lets several games share one software GPU
  const dt = Math.min(0.05, (now - last) / 1000); last = now; elapsed += dt;
  boltT -= dt; if (boltT <= 0) { boltT = 0.09; drawBolts(); }
  frameN++; adaptQuality(dt);
  if (!renderer.shadowMap.autoUpdate && frameN % shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
  if (statsEl) { statN++; statT += dt; if (statT > 0.5) { statsEl.textContent = `${Math.round(statN / statT)} fps · ${(statT / statN * 1000).toFixed(1)} ms · ${renderer.info.render.calls} calls · dpr ${(+dpr).toFixed(2)} · shadow/${shadowEvery}`; statN = 0; statT = 0; } }
  for (const f of FANS) f.rotation.y += dt * 4.5;
  MAT.water.normalMap.offset.set(elapsed * 0.004, elapsed * 0.0025);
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
    if (me.reloading > 0) { me.reloading -= dt; if (me.reloading <= 0) { me.reloading = 0; if (settings.zm) { const take = Math.min(curW().mag - me.ammo[me.slot], me.reserve[me.slot]); me.ammo[me.slot] += take; me.reserve[me.slot] -= take; } else me.ammo[me.slot] = curW().mag; updateHud(); } }
    if (firing) tryFire(false);
    if (!firing && recoilPool > 0) { const rec = Math.min(recoilPool, dt * 0.15); me.pitch -= rec * 0.75; recoilPool -= rec; }
    camKick = Math.max(0, camKick - dt * 7);
    if (me.scoped) me.scopeT += dt;
    if (!me.dead && me.hp < 100 && now - me.lastHurt > 4000) { me.hp = Math.min(100, me.hp + dt * 20); updateHud(); }
    const w = curW();
    const targetFov = (me.scoped ? w.zoom : sprinting ? BASE_FOV + 6 : me.slideT > 0 ? BASE_FOV + 8 : BASE_FOV) - camKick * 1.5;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 26); camera.updateProjectionMatrix();
    const speed = Math.hypot(me.vel.x, me.vel.z), sliding = me.slideT > 0, moving = speed > 1 && me.onGround && !sliding;
    slideK += ((sliding ? 1 : 0) - slideK) * Math.min(1, dt * 10);
    // gait-driven bob: phase advances with distance walked, so steps, bob and footstep sounds stay in sync
    const bobF = sprinting ? 13 : me.crouch ? 7 : 10;
    if (moving) { const prevStep = Math.floor(stepPh / Math.PI); stepPh += dt * speed * (sprinting ? 1.45 : me.crouch ? 2.2 : 1.75); if (Math.floor(stepPh / Math.PI) !== prevStep) footstep(me.pos, me.crouch ? 0.12 : sprinting ? 0.42 : 0.28, true); }
    else stepPh += (Math.round(stepPh / Math.PI) * Math.PI - stepPh) * Math.min(1, dt * 6);
    const headBob = moving ? Math.abs(Math.sin(stepPh)) * (sprinting ? 0.05 : 0.026) : 0;
    adsK += ((me.scoped ? 1 : 0) - adsK) * Math.min(1, dt * 16);
    // jump/fall inertia: the gun floats up as you rise and dips on landing (critically damped spring)
    vyLagV += ((Math.max(-0.05, Math.min(0.05, -me.vel.y * 0.006)) - vyLag) * 160 - vyLagV * 22) * dt; vyLag += vyLagV * dt;
    me.recRoll = (me.recRoll || 0) * Math.max(0, 1 - dt * 10);
    // strafe lean: roll the view a touch toward the side you're moving
    const sideV = (me.vel.x * Math.cos(me.yaw) - me.vel.z * Math.sin(me.yaw));
    sway.roll += ((me.dead ? 0.6 : -sideV * 0.004 + slideK * 0.06) - sway.roll) * Math.min(1, dt * 8);
    camera.position.set(me.pos.x, me.pos.y + (me.dead ? 0.3 : me.h - 0.15) - headBob - me.landT * 0.6, me.pos.z);
    camera.rotation.set(me.pitch, me.yaw, sway.roll + (moving ? Math.sin(stepPh) * 0.004 : 0));
    const sniperScope = me.scoped && w.scope && camera.fov < 45;
    $('scope').style.display = sniperScope ? 'block' : 'none';
    $('cross').style.display = sniperScope ? 'none' : 'block';
    view.visible = !sniperScope && !me.dead;
    me.recoil = Math.max(0, me.recoil - dt * 6);
    // viewmodel animation: sway, bob, sprint tilt, reload dip, weapon-swap raise, recoil kick
    const bobX = (moving ? Math.cos(stepPh) * (sprinting ? 0.014 : 0.008) : Math.sin(elapsed * 1.2) * 0.002) * (1 - adsK * 0.85);
    const bobY = (moving ? -Math.abs(Math.sin(stepPh)) * (sprinting ? 0.03 : 0.014) : Math.sin(elapsed * 1.5) * 0.003) * (1 - adsK * 0.85);
    const relK = me.reloading > 0 ? Math.sin(Math.min(1, 1 - me.reloading / w.reload) * Math.PI) * 0.35 : 0;
    const rl = reloadPose(w, me.reloading > 0 ? 1 - me.reloading / w.reload : -1);
    const swapK = me.swapT / 0.3;
    sprintK += ((sprinting ? 1 : 0) - sprintK) * Math.min(1, dt * 8);
    // weapon sway: the gun lags behind your look and springs back (less when aiming)
    const swK = me.scoped ? 0.25 : 1;
    sway.vx += ((-swayIn.x * 0.6 * swK - sway.x) * 140 - sway.vx * 14) * dt; sway.vy += ((-swayIn.y * 0.6 * swK - sway.y) * 140 - sway.vy * 14) * dt;
    sway.x = Math.max(-0.08, Math.min(0.08, sway.x + sway.vx * dt)); sway.y = Math.max(-0.08, Math.min(0.08, sway.y + sway.vy * dt)); swayIn.x = swayIn.y = 0;
    vMount.position.set(-0.19 * adsK + bobX * (1 - sprintK * 0.5) + sway.x * 0.5 - slideK * 0.03, bobY + 0.07 * adsK + vyLag - relK * 0.12 - swapK * 0.25 - me.landT * 0.3 - sprintK * 0.015 - sway.y * 0.4 - slideK * 0.03, me.recoil * 0.08 + sprintK * 0.02);
    // weapon tuck: pull the gun in and down when you're pressed against a wall so it never pokes through
    { _o.copy(camera.position); camera.getWorldDirection(_d); const wd = rayWorld(_o, _d, 1.3); tuck += (Math.max(0, Math.min(1, (1.15 - wd) / 0.7)) - tuck) * Math.min(1, dt * 12); }
    vMount.position.z += tuck * 0.32; vMount.position.y -= tuck * 0.08; vMount.rotation.x -= 0;
    vMount.position.x += rl.px; vMount.position.y += rl.py; vMount.position.z += rl.pz;
    vMount.rotation.set(rl.rx - tuck * 0.5 + me.recoil * 0.25 - relK * 0.5 + swapK * 0.6 - sprintK * 0.14 + sway.y * 1.2 + (moving ? Math.sin(stepPh * 2) * 0.012 * (1 + sprintK) * (1 - adsK) : 0) - vyLag * 2, rl.ry + sprintK * 0.05 + sway.x * 1.5, rl.rz + relK * 0.6 + sprintK * 0.06 + slideK * 0.25 + sway.x * 0.8 + me.recRoll);
    updateCross(dt, w, speed);
    drawMinimap(dt);
    if (solo) updateBots(dt);
    if (!settings.zm) { hostJetRoll(dt); checkPickup(dt); } else zUpdate(dt, elapsed);
    updateRockets(dt); updateCars(dt); updateBrass(dt); updateGore(dt); updateSelfPuppet(dt, elapsed, speed);
    updatePlayers(dt, elapsed);
    sendT -= dt;
    if (sendT <= 0 && !solo && mq) {
      // bandwidth: 20 Hz while anything changes, 10 Hz when idle; identity (name/idx) only twice a second
      const st = { t: 's', ts: Math.round(performance.now()), p: [+me.pos.x.toFixed(2), +me.pos.y.toFixed(2), +me.pos.z.toFixed(2)], y: +me.yaw.toFixed(3), x: +me.pitch.toFixed(3), g: curId(), d: me.dead ? 1 : 0, k: settings.zm ? (me.forged[me.slot] ? 10 : 0) : me.streak, r: me.reloading > 0 ? 1 : 0, j: jetThrust ? 1 : 0, c: me.slideT > 0 ? 2 : me.crouch ? 1 : 0 };
      const sig = JSON.stringify([st.p, st.y, st.x, st.g, st.d, st.r, st.j, st.c]);
      if (settings.zm) { st.zp = me.zpts; st.zk = ZM.kills; }
      sendN = (sendN || 0) + 1; const idle = sig === lastSig;
      if (!idle || sendN % 2 === 0) { if (idle || sendN % 10 === 0) { st.i = myIdx; st.n = myName; } net(st); lastSig = sig; }
      sendT = 1 / 20;
    }
  } else {
    view.visible = false; camera.position.set(Math.sin(elapsed * 0.12) * 34, 18, Math.cos(elapsed * 0.12) * 34); camera.lookAt(0, 4, 0);
    updatePlayers(dt, elapsed);
    if (ZM.on) zUpdate(dt, elapsed);
  }
  for (let i = fxList.length - 1; i >= 0; i--) {
    const f = fxList[i]; f.t -= dt; f.o.material.opacity = Math.max(0, f.t / f.max);
    if (f.grow) f.o.scale.multiplyScalar(1 + dt * 6 * (f.grow === true ? 1 : f.grow));
    if (f.rise) f.o.position.y += dt * 1.5;
    if (f.vel) { f.o.userData.v.y -= 9 * dt; f.o.position.addScaledVector(f.o.userData.v, dt); }
    if (f.t <= 0) { scene.remove(f.o); if (!f.o.userData.shared) f.o.geometry.dispose(); f.o.material.dispose(); fxList.splice(i, 1); }
  }
  if (composer) composer.render(); else renderer.render(scene, camera);
}
requestAnimationFrame(loop);
window.__pb = { renderer, me, players, get scores() { return scores; }, get settings() { return settings; }, get myId() { return myId; }, get jetT() { return jetT; }, get rocketAvail() { return rocketAvail; }, tryFire, setSlot, setScope, camera, onData, takeHit, applyMyCamo, startJet, grantRocket, get mq() { return mq; }, get joinUrl() { return joinUrl(); }, makeGun, scene, forceJet() { const m = { t: 'jet', s: 30 }; broadcast(m); startJet(m); }, get ROCKET_SPOT() { return ROCKET_SPOT; }, CARS, carDamage, flash, headBurst, applyKill, setGore, solids, ZM, zStartRound, zsend, zOn, zUpdate, zUse, zKnife, zGive, syncCamera, zClear, floorAt, zEdges, zField, zNearestNode, get elapsed() { return elapsed; } };
