import * as THREE from 'three';
const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const WIN = 10;
const PREFIX = 'pbrawl1v1-';

// ================= renderer / scene =================
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!Q.get('test') });
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_TOUCH ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !IS_TOUCH;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fd3ff);
scene.fog = new THREE.Fog(0x8fd3ff, 70, 150);
const BASE_FOV = 75;
const camera = new THREE.PerspectiveCamera(BASE_FOV, innerWidth / innerHeight, 0.05, 300);
camera.rotation.order = 'YXZ';
scene.add(camera);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
scene.add(new THREE.HemisphereLight(0xffffff, 0x9977bb, 1.2));
const sun = new THREE.DirectionalLight(0xfff2d0, 1.7);
sun.position.set(30, 50, 20); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, far: 140 });
scene.add(sun);

const grad = (() => { const t = new THREE.DataTexture(new Uint8Array([110, 180, 255]), 3, 1, THREE.RedFormat); t.needsUpdate = true; t.minFilter = t.magFilter = THREE.NearestFilter; return t; })();
const matCache = {};
const toon = c => matCache[c] || (matCache[c] = new THREE.MeshToonMaterial({ color: c, gradientMap: grad }));
const lineMat = new THREE.LineBasicMaterial({ color: 0x221133 });
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1d1030, side: THREE.BackSide });

// ================= arena: two floors =================
const solids = [];   // AABBs
const rayMeshes = []; // bullet blockers
function box(x, y, z, w, h, d, color, edges = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(color));
  m.position.set(x, y + h / 2, z);
  m.castShadow = m.receiveShadow = true;
  if (edges) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), lineMat));
  scene.add(m);
  solids.push({ min: new THREE.Vector3(x - w / 2, y, z - d / 2), max: new THREE.Vector3(x + w / 2, y + h, z + d / 2) });
  rayMeshes.push(m);
  return m;
}
const S = 24, F2 = 4.2;
box(0, -1, 0, S * 2, 1, S * 2, 0x9be36b, false); // ground (top at y=0)
for (let i = -S + 3; i < S; i += 6) for (let j = -S + 3; j < S; j += 6) if ((Math.round((i + j) / 6) & 1) === 0) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), toon(0x86d45a));
  p.rotation.x = -Math.PI / 2; p.position.set(i, 0.01, j); p.receiveShadow = true; scene.add(p);
}
// outer walls
const WALL = 0xff8fb1;
box(0, 0, -S, S * 2 + 1, 8, 1, WALL); box(0, 0, S, S * 2 + 1, 8, 1, WALL);
box(-S, 0, 0, 1, 8, S * 2, WALL); box(S, 0, 0, 1, 8, S * 2, WALL);
// second floor: two long balconies (north/south)
const slab = (x, z, w, d, c) => box(x, F2 - 0.4, z, w, 0.4, d, c);
slab(0, -19, S * 2 - 1, 9, 0xffd23f); slab(0, 19, S * 2 - 1, 9, 0xffd23f);
// center tower platform + bridges to balconies
slab(0, 0, 10, 10, 0x5ce1e6);
slab(0, -9.75, 4, 9.5, 0xffb347); slab(0, 9.75, 4, 9.5, 0xffb347);
// pillars
const PIL = 0xb07cff;
for (const [x, z] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5], [0, -9.75], [0, 9.75], [-10, -15], [10, -15], [-10, 15], [10, 15]])
  box(x, 0, z, 1, F2 - 0.4, 1, PIL);
// railings
const RAIL = 0x7a5cff;
const railX = (x0, x1, z) => box((x0 + x1) / 2, F2, z, Math.abs(x1 - x0), 1.0, 0.3, RAIL);
const railZ = (z0, z1, x) => box(x, F2, (z0 + z1) / 2, 0.3, 1.0, Math.abs(z1 - z0), RAIL);
for (const sz of [-1, 1]) { railX(-19, -2.2, sz * 14.65); railX(2.2, 19, sz * 14.65); }
for (const sx of [-1, 1]) { railZ(-5, -1.7, sx * 5); railZ(1.7, 5, sx * 5); }
for (const sz of [-1, 1]) { railX(-5, -2.2, sz * 5); railX(2.2, 5, sz * 5); railZ(sz * 5.1, sz * 14.4, -2); railZ(sz * 5.1, sz * 14.4, 2); }
// stairs (steps are solid blocks, 0.35 tall, 0.75 deep)
function stairs(x0, z0, dx, dz, width) {
  const n = Math.round(F2 / 0.35);
  for (let i = 0; i < n; i++) {
    const h = (i + 1) * 0.35;
    box(x0 + dx * i * 0.75, 0, z0 + dz * i * 0.75, dx ? 0.76 : width, h, dz ? 0.76 : width, i % 2 ? 0xffeab0 : 0xffcf6b, false);
  }
}
stairs(-21, -5.6, 0, -1, 3); stairs(21, -5.6, 0, -1, 3);   // up to north balcony
stairs(-21, 5.6, 0, 1, 3); stairs(21, 5.6, 0, 1, 3);       // up to south balcony
stairs(-13.4, 0, 1, 0, 3); stairs(13.4, 0, -1, 0, 3);      // up to center tower
// cover crates
const CR = 0xc98a4b;
for (const [x, z, w, h, d] of [[-9, -6, 2, 1.4, 2], [9, 6, 2, 1.4, 2], [-9, 7, 3, 1.1, 1.2], [9, -7, 3, 1.1, 1.2], [-16, 0, 1.2, 1.6, 4], [16, 0, 1.2, 1.6, 4],
  [0, -15, 2.2, 1.4, 2.2], [0, 15, 2.2, 1.4, 2.2], [-6, -11, 1.5, 2.2, 1.5], [6, 11, 1.5, 2.2, 1.5], [6, -12, 2, 1, 2], [-6, 12, 2, 1, 2]])
  box(x, 0, z, w, h, d, CR);
for (const [x, z] of [[-12, -19], [12, -19], [-12, 19], [12, 19], [-4, -21], [4, 21]]) box(x, F2, z, 2, 1.2, 1.5, 0x4fc3a1);
// big decorative felt sun & clouds (outside walls)
const sunBall = new THREE.Mesh(new THREE.SphereGeometry(8, 20, 14), new THREE.MeshBasicMaterial({ color: 0xfff27a }));
sunBall.position.set(60, 55, -90); scene.add(sunBall);
for (let i = 0; i < 10; i++) {
  const c = new THREE.Group();
  for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(3 + Math.random() * 2, 10, 8), toon(0xffffff)); s.position.set(k * 3.5, Math.random() * 1.5, Math.random() * 2); c.add(s); }
  const a = i / 10 * Math.PI * 2; c.position.set(Math.cos(a) * 90, 25 + Math.random() * 15, Math.sin(a) * 90); scene.add(c);
}

const SPAWNS = [[-18, F2, -20], [18, F2, -20], [-18, F2, 20], [18, F2, 20], [-20, 0, -10], [20, 0, 10], [-12, 0, 12], [12, 0, -12], [0, F2, 0], [0, 0, -18], [0, 0, 18]];

// ================= puppet model (original felt marionette soldier) =================
const SKIN = [0xffc99a, 0xd99a6c, 0x9c6644, 0xf2b48a];
function cyl(r1, r2, h, c) { return new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 12), toon(c)); }
function sph(r, c) { return new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), toon(c)); }
function makeGun(kind) {
  const g = new THREE.Group();
  const dark = 0x3b4a3a, metal = 0x2a2a33;
  if (kind === 0) { // felt assault rifle
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.7), toon(dark)); g.add(b);
    const br = cyl(0.03, 0.03, 0.45, metal); br.rotation.x = Math.PI / 2; br.position.z = -0.55; g.add(br);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.12), toon(0xd18f2c)); mag.position.set(0, -0.18, -0.08); mag.rotation.x = 0.25; g.add(mag);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.28), toon(0x7a5230)); st.position.set(0, -0.03, 0.45); g.add(st);
    const gr = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.08), toon(0x7a5230)); gr.position.set(0, -0.15, 0.15); g.add(gr);
  } else { // button sniper
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.9), toon(0x556b2f)); g.add(b);
    const br = cyl(0.028, 0.035, 0.8, metal); br.rotation.x = Math.PI / 2; br.position.z = -0.85; g.add(br);
    const sc = cyl(0.06, 0.06, 0.42, 0x111111); sc.rotation.x = Math.PI / 2; sc.position.set(0, 0.15, -0.05); g.add(sc);
    const lens = cyl(0.065, 0.065, 0.02, 0x66e0ff); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.15, -0.27); g.add(lens);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.36), toon(0x8a5a2b)); st.position.set(0, -0.04, 0.58); g.add(st);
    const bolt = sph(0.04, 0xffd23f); bolt.position.set(0.08, 0.04, 0.12); g.add(bolt);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function makePuppet(team) {
  const root = new THREE.Group();
  const col = team ? 0x4d8dff : 0xff4d4d, col2 = team ? 0x2b5fc2 : 0xc22b2b;
  const skin = SKIN[team ? 2 : 0];
  const body = new THREE.Group(); root.add(body);
  // torso (felt sack w/ vest)
  const torso = outline(new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.45, 6, 12), toon(col)));
  torso.position.y = 0.95; body.add(torso);
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.35, 12), toon(0x556b2f)); vest.position.y = 1.0; body.add(vest);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.04, 6, 16), toon(0x3a2a1a)); belt.rotation.x = Math.PI / 2; belt.position.y = 0.75; body.add(belt);
  // head
  const head = new THREE.Group(); head.position.y = 1.55; body.add(head);
  const skull = outline(sph(0.3, skin), 1.07); head.add(skull);
  for (const sx of [-1, 1]) { // button eyes
    const e = cyl(0.085, 0.085, 0.04, 0xffffff); e.rotation.x = Math.PI / 2; e.position.set(sx * 0.11, 0.05, -0.27); head.add(e);
    const p = cyl(0.04, 0.04, 0.05, 0x111111); p.rotation.x = Math.PI / 2; p.position.set(sx * 0.11, 0.05, -0.29); head.add(p);
    const hole = sph(0.012, 0xffffff); hole.position.set(sx * 0.11 + 0.012, 0.06, -0.32); head.add(hole);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 4, 10, Math.PI), toon(0x5a1010)); mouth.rotation.z = Math.PI; mouth.position.set(0, -0.09, -0.27); head.add(mouth);
  const nose = sph(0.06, team ? 0xffa64d : 0xff6fa5); nose.position.set(0, -0.01, -0.3); head.add(nose);
  // army helmet with team stripe
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(0x4b5d2e)); helm.position.y = 0.06; head.add(helm);
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.03, 6, 20), toon(0x3d4c24)); brim.rotation.x = Math.PI / 2; brim.position.y = 0.06; head.add(brim);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 20), toon(col)); stripe.rotation.x = Math.PI / 2; stripe.position.y = 0.17; head.add(stripe);
  // yarn hair tufts poking out
  for (let i = 0; i < 6; i++) { const t = sph(0.06, team ? 0xffe14d : 0x7a3cff); const a = Math.PI * 0.3 + i * 0.45; t.position.set(Math.cos(a) * 0.3, -0.02, Math.sin(a) * 0.3); head.add(t); }
  // arms holding gun
  const arms = new THREE.Group(); arms.position.y = 1.18; body.add(arms);
  const armR = cyl(0.07, 0.07, 0.5, col2); armR.rotation.x = Math.PI / 2.3; armR.position.set(0.25, -0.08, -0.22); arms.add(armR);
  const armL = cyl(0.07, 0.07, 0.6, col2); armL.rotation.set(Math.PI / 2.2, 0, -0.5); armL.position.set(-0.1, -0.08, -0.35); arms.add(armL);
  const hR = sph(0.09, 0xffffff); hR.position.set(0.18, -0.15, -0.45); arms.add(hR);
  const hL = sph(0.09, 0xffffff); hL.position.set(0.02, -0.12, -0.68); arms.add(hL);
  const guns = [makeGun(0), makeGun(1)];
  for (const g of guns) { g.position.set(0.12, -0.08, -0.55); g.scale.setScalar(1.1); arms.add(g); }
  guns[1].visible = false;
  // legs (dangly marionette legs with wooden feet)
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.14, 0.62, 0); body.add(hip);
    const leg = cyl(0.08, 0.07, 0.5, 0x3d4c24); leg.position.y = -0.27; hip.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), toon(0x8a5a2b)); foot.position.set(0, -0.55, -0.06); hip.add(foot);
    legs.push(hip);
  }
  // marionette control bar + strings
  const ctrl = new THREE.Group(); ctrl.position.y = 3.1; root.add(ctrl);
  const barA = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.07), toon(0x9b6b3a)); ctrl.add(barA);
  const barB = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.7), toon(0x9b6b3a)); ctrl.add(barB);
  const strMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
  const strGeo = new THREE.BufferGeometry(); strGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(5 * 6), 3));
  const strings = new THREE.LineSegments(strGeo, strMat); strings.frustumCulled = false; root.add(strings);
  // hitboxes (invisible)
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitHead = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), hitMat); hitHead.position.y = 1.58; hitHead.userData.head = true; root.add(hitHead);
  const hitBody = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.3, 0.6), hitMat); hitBody.position.y = 0.7; root.add(hitBody);
  root.traverse(o => { if (o.isMesh && o.material !== hitMat && o.material !== outlineMat) o.castShadow = true; });
  const tmp = new THREE.Vector3();
  const anchorsLocal = [[-0.4, 3.1, 0], [0.4, 3.1, 0], [0, 3.1, -0.35], [0, 3.1, 0.35], [0, 3.1, 0]];
  return {
    root, body, head, arms, legs, guns, ctrl, hitboxes: [hitHead, hitBody], phase: 0,
    setGun(i) { guns[0].visible = i === 0; guns[1].visible = i === 1; },
    animate(dt, speed, t) {
      this.phase += dt * speed * 2.2;
      const sw = Math.sin(this.phase) * Math.min(1, speed / 4) * 0.7;
      legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
      body.position.y = Math.abs(Math.sin(this.phase)) * 0.08 * Math.min(1, speed / 4) + Math.sin(t * 2) * 0.02;
      ctrl.rotation.z = Math.sin(t * 1.3) * 0.12 + sw * 0.1; ctrl.rotation.x = Math.cos(t * 1.1) * 0.08;
      ctrl.position.y = 3.1 + Math.sin(t * 2) * 0.05;
      // strings from control bar ends to hands/head/knees
      const pos = strGeo.attributes.position.array;
      const ends = [[-0.35, 1.0, -0.3], [0.35, 1.0, -0.3], [0, 1.85, -0.05], [-0.14, 0.4 + body.position.y, 0], [0.14, 0.4 + body.position.y, 0]];
      const bars = [[-0.42, 0, 0], [0.42, 0, 0], [0, 0, 0], [0, 0, -0.33], [0, 0, 0.33]];
      for (let i = 0; i < 5; i++) {
        tmp.set(...bars[i]).applyEuler(ctrl.rotation).add(ctrl.position);
        pos.set([tmp.x, tmp.y, tmp.z, ends[i][0], ends[i][1] + (i < 2 ? body.position.y : 0), ends[i][2]], i * 6);
      }
      strGeo.attributes.position.needsUpdate = true;
    }
  };
}
function outline(mesh, s = 1.06) { const o = new THREE.Mesh(mesh.geometry, outlineMat); o.scale.setScalar(s); mesh.add(o); return mesh; }

// ================= first-person viewmodel =================
const view = new THREE.Group(); camera.add(view);
const vGuns = [makeGun(0), makeGun(1)];
for (const g of vGuns) { g.position.set(0.2, -0.2, -0.45); g.scale.setScalar(0.55); view.add(g); }
const vHand = sph(0.1, 0xffffff); vHand.position.set(0.2, -0.27, -0.36); vHand.scale.setScalar(0.6); view.add(vHand);
const vSleeve = cyl(0.09, 0.1, 0.5, 0xff4d4d); vSleeve.rotation.x = Math.PI / 2.4; vSleeve.position.set(0.24, -0.34, -0.15); vSleeve.scale.setScalar(0.6); view.add(vSleeve);
const flash = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffee66 }));
flash.visible = false; view.add(flash);
view.traverse(o => { if (o.isMesh) { o.castShadow = false; o.renderOrder = 10; } });

// ================= weapons =================
const WEAPONS = [
  { name: 'STITCHER AR', mag: 30, rate: 0.1, dmg: 15, head: 30, hip: 0.025, ads: 0.006, reload: 1.6, zoom: 55, auto: true, range: 120 },
  { name: 'BIG BUTTON SNIPER', mag: 5, rate: 1.05, dmg: 90, head: 200, hip: 0.09, ads: 0.0, reload: 2.0, zoom: 22, auto: false, range: 300 },
];

// ================= player state =================
const me = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, onGround: false,
  hp: 100, dead: false, gun: 1, ammo: [30, 5], reloading: 0, cooldown: 0, scoped: false, scopeT: 0,
  lastHurt: 0, kills: 0, deaths: 0, team: 0, recoil: 0
};
const PR = 0.35, PH = 1.7, EYE = 1.55;
const keys = {};
let firing = false, mode = 'menu', conn = null, peer = null, solo = false;
let enemy = null; // remote puppet info
const tmpV = new THREE.Vector3();

function overlaps(p, s) {
  return p.x + PR > s.min.x && p.x - PR < s.max.x && p.z + PR > s.min.z && p.z - PR < s.max.z && p.y + PH > s.min.y && p.y < s.max.y - 0.001;
}
function blocked(p) { for (const s of solids) if (overlaps(p, s)) return s; return null; }
function moveAxis(axis, amt) {
  if (!amt) return;
  const steps = Math.ceil(Math.abs(amt) / 0.2);
  for (let k = 0; k < steps; k++) {
    const old = me.pos[axis]; me.pos[axis] += amt / steps;
    const s = blocked(me.pos);
    if (!s) continue;
    // try step up
    const rise = s.max.y - me.pos.y;
    if (rise > 0 && rise <= 0.55 && (me.onGround || me.vel.y <= 0)) {
      const oy = me.pos.y; me.pos.y = s.max.y + 0.001;
      if (!blocked(me.pos)) { me.vel.y = Math.max(me.vel.y, 0); continue; }
      me.pos.y = oy;
    }
    me.pos[axis] = old; break;
  }
}
function physics(dt, input) {
  const sp = me.scoped ? 3.6 : 6.4;
  const f = new THREE.Vector3(-Math.sin(me.yaw), 0, -Math.cos(me.yaw));
  const r = new THREE.Vector3(Math.cos(me.yaw), 0, -Math.sin(me.yaw));
  const want = f.multiplyScalar(input.y).add(r.multiplyScalar(input.x));
  if (want.lengthSq() > 1) want.normalize();
  const accel = me.onGround ? 14 : 4;
  me.vel.x += (want.x * sp - me.vel.x) * Math.min(1, accel * dt);
  me.vel.z += (want.z * sp - me.vel.z) * Math.min(1, accel * dt);
  me.vel.y -= 22 * dt;
  moveAxis('x', me.vel.x * dt); moveAxis('z', me.vel.z * dt);
  // vertical
  me.onGround = false;
  const dy = me.vel.y * dt; me.pos.y += dy;
  const s = blocked(me.pos);
  if (s) {
    if (dy < 0) { me.pos.y = s.max.y; me.onGround = true; }
    else me.pos.y = s.min.y - PH - 0.001;
    me.vel.y = 0;
  } else {
    // ground probe for "onGround" when resting
    me.pos.y -= 0.03; if (blocked(me.pos)) me.onGround = true; me.pos.y += 0.03;
  }
  if (me.pos.y < -10) respawn();
}

// ================= input: keyboard / mouse =================
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (mode !== 'play') return;
  if (e.code === 'KeyQ' || e.code === 'Digit1' || e.code === 'Digit2') { if (e.code === 'Digit1') setGun(0); else if (e.code === 'Digit2') setGun(1); else setGun(1 - me.gun); }
  if (e.code === 'KeyR') startReload();
  if (e.code === 'Space') jump();
});
addEventListener('keyup', e => keys[e.code] = false);
const cv = renderer.domElement;
cv.addEventListener('mousedown', e => {
  if (mode !== 'play' || IS_TOUCH) return;
  if (document.pointerLockElement !== cv) { cv.requestPointerLock(); return; }
  if (e.button === 0) { firing = true; tryFire(true); }
  if (e.button === 2) setScope(true);
});
addEventListener('mouseup', e => { if (e.button === 0) firing = false; if (e.button === 2) setScope(false); });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => {
  if (document.pointerLockElement !== cv || mode !== 'play') return;
  look(e.movementX * 0.0022, e.movementY * 0.0022);
});
function look(dx, dy) {
  const k = camera.fov / BASE_FOV;
  me.yaw -= dx * k; me.pitch = Math.max(-1.5, Math.min(1.5, me.pitch - dy * k));
}
function jump() { if (me.onGround && !me.dead) { me.vel.y = 8; me.onGround = false; } }

// ================= input: touch =================
const stick = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
const lookT = { id: null, x: 0, y: 0 };
const fireTouches = new Set();
function setupTouch() {
  const knob = $('knob'), stickEl = $('stick'), tl = $('touch');
  const btn = (id, down, up) => {
    const el = $(id);
    el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); for (const t of e.changedTouches) { down(t); if (id.startsWith('tFire')) { lookT.id = lookT.id ?? t.identifier; if (lookT.id === t.identifier) { lookT.x = t.clientX; lookT.y = t.clientY; } } } }, { passive: false });
    el.addEventListener('touchend', e => { e.preventDefault(); for (const t of e.changedTouches) { up && up(t); if (lookT.id === t.identifier) lookT.id = null; } }, { passive: false });
    el.addEventListener('touchcancel', e => { for (const t of e.changedTouches) { up && up(t); if (lookT.id === t.identifier) lookT.id = null; } });
  };
  btn('tFire', t => { fireTouches.add(t.identifier); firing = true; tryFire(true); }, t => { fireTouches.delete(t.identifier); firing = fireTouches.size > 0; });
  btn('tFire2', t => { fireTouches.add(t.identifier); firing = true; tryFire(true); }, t => { fireTouches.delete(t.identifier); firing = fireTouches.size > 0; });
  btn('tScope', () => setScope(!me.scoped));
  btn('tJump', () => jump());
  btn('tSwap', () => setGun(1 - me.gun));
  tl.addEventListener('touchstart', e => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.45 && stick.id === null) {
        stick.id = t.identifier; stick.cx = t.clientX; stick.cy = t.clientY;
        stickEl.style.left = (t.clientX - 65) + 'px'; stickEl.style.top = (t.clientY - 65) + 'px'; stickEl.style.bottom = 'auto';
      } else if (lookT.id === null) { lookT.id = t.identifier; lookT.x = t.clientX; lookT.y = t.clientY; }
    }
  }, { passive: false });
  addEventListener('touchmove', e => {
    if (mode !== 'play') return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) {
        let dx = t.clientX - stick.cx, dy = t.clientY - stick.cy; const L = Math.hypot(dx, dy), M = 55;
        if (L > M) { dx *= M / L; dy *= M / L; }
        stick.x = dx / M; stick.y = -dy / M; knob.style.left = (40 + dx) + 'px'; knob.style.top = (40 + dy) + 'px';
      } else if (t.identifier === lookT.id) {
        look((t.clientX - lookT.x) * 0.006, (t.clientY - lookT.y) * 0.006); lookT.x = t.clientX; lookT.y = t.clientY;
      }
    }
  }, { passive: false });
  const end = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === stick.id) { stick.id = null; stick.x = stick.y = 0; knob.style.left = knob.style.top = '40px'; stickEl.style.top = ''; stickEl.style.left = ''; stickEl.style.bottom = ''; }
      if (t.identifier === lookT.id) lookT.id = null;
    }
  };
  addEventListener('touchend', end); addEventListener('touchcancel', end);
}

// ================= audio (synth, original) =================
let actx = null;
function audio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (actx && actx.state === 'suspended') actx.resume(); }
function boom(kind, vol = 1) {
  if (!actx) return;
  const t = actx.currentTime, len = kind === 1 ? 0.5 : 0.12;
  const buf = actx.createBuffer(1, actx.sampleRate * len, actx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, kind === 1 ? 3 : 2);
  const src = actx.createBufferSource(); src.buffer = buf;
  const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 1 ? 1400 : 2600;
  const g = actx.createGain(); g.gain.value = 0.35 * vol;
  src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t);
}
function beep(freq, dur = 0.06, vol = 0.15, type = 'square') {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
}

// ================= shooting =================
const ray = new THREE.Raycaster();
const tracers = [];
function tracer(a, b, color = 0xfff27a) {
  const g = new THREE.BufferGeometry().setFromPoints([a, b]);
  const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 }));
  scene.add(l); tracers.push({ l, t: 0.12 });
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
  puff.position.copy(b); scene.add(puff); tracers.push({ l: puff, t: 0.25, grow: true });
}
function setGun(i) {
  if (me.dead || i === me.gun) return;
  me.gun = i; me.reloading = 0; me.cooldown = 0.35; setScope(false);
  vGuns[0].visible = i === 0; vGuns[1].visible = i === 1; beep(500, 0.05, 0.08);
  updateHud();
}
function setScope(on) {
  if (me.dead && on) return;
  if (on && me.reloading > 0) return;
  me.scoped = on; me.scopeT = 0;
}
function startReload() {
  const w = WEAPONS[me.gun];
  if (me.reloading > 0 || me.ammo[me.gun] === w.mag || me.dead) return;
  me.reloading = w.reload; setScope(false); beep(300, 0.1, 0.08, 'triangle');
}
function tryFire(press) {
  if (mode !== 'play' || me.dead) return;
  const w = WEAPONS[me.gun];
  if (!press && !w.auto) return;
  if (me.cooldown > 0 || me.reloading > 0) return;
  if (me.ammo[me.gun] <= 0) { startReload(); return; }
  me.ammo[me.gun]--; me.cooldown = w.rate;
  // quick-scope: accurate once scoped for 0.12s
  const scopedReady = me.scoped && me.scopeT > (me.gun === 1 ? 0.12 : 0.05);
  const spread = scopedReady ? w.ads : w.hip * (me.onGround ? 1 : 1.6);
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  dir.x += (Math.random() - 0.5) * spread * 2; dir.y += (Math.random() - 0.5) * spread * 2; dir.z += (Math.random() - 0.5) * spread * 2; dir.normalize();
  const origin = camera.getWorldPosition(new THREE.Vector3());
  ray.set(origin, dir); ray.far = w.range;
  const targets = rayMeshes.concat(enemy && !enemy.dead ? enemy.p.hitboxes : []);
  const hits = ray.intersectObjects(targets, false);
  let end = origin.clone().addScaledVector(dir, w.range);
  if (hits.length) {
    const h = hits[0]; end = h.point;
    if (enemy && enemy.p.hitboxes.includes(h.object)) {
      const head = !!h.object.userData.head;
      const dmg = head ? w.head : w.dmg;
      hitMarker(head);
      if (solo) damageDummy(dmg); else send({ t: 'hit', d: dmg, h: head ? 1 : 0, g: me.gun });
    }
  }
  const muzzle = new THREE.Vector3(0.28, -0.2, -1.1).applyMatrix4(camera.matrixWorld);
  tracer(muzzle, end);
  send({ t: 'fx', a: [origin.x, origin.y - 0.25, origin.z], b: [end.x, end.y, end.z], g: me.gun });
  boom(me.gun); me.recoil = me.gun === 1 ? 1 : 0.35;
  me.pitch = Math.min(1.5, me.pitch + (me.gun === 1 ? 0.03 : 0.008));
  flash.position.copy(vGuns[me.gun].position).add(new THREE.Vector3(0, 0.02, me.gun ? -0.75 : -0.5)); flash.visible = true; setTimeout(() => flash.visible = false, 45);
  if (me.gun === 1) setTimeout(() => setScope(false), 90); // sniper bolts after each shot: classic quick-scope rhythm
  updateHud();
}
function hitMarker(head) {
  const h = $('hit'); h.style.color = head ? '#ffd23f' : '#ff3b3b'; h.style.opacity = 1; setTimeout(() => h.style.opacity = 0, 160);
  beep(head ? 1400 : 900, 0.05, 0.12);
}

// ================= damage / death =================
function takeHit(d, head, gun) {
  if (me.dead || mode !== 'play') return;
  me.hp -= d; me.lastHurt = performance.now();
  $('dmg').style.opacity = 1; setTimeout(() => $('dmg').style.opacity = 0, 250);
  beep(140, 0.12, 0.2, 'sawtooth');
  if (me.hp <= 0) {
    me.hp = 0; me.dead = true; me.deaths++; setScope(false);
    send({ t: 'died', head, gun });
    big(head ? '💥 HEADSHOT! Stuffing everywhere…' : '🧸 You got unstitched!', 2800);
    feed(`They got you${gun === 1 ? ' with the sniper' : ''}${head ? ' (headshot)' : ''}`);
    setTimeout(() => { if (!checkWin()) respawn(); }, 2800);
  }
  updateHud();
}
function respawn() {
  const enemyPos = enemy ? enemy.p.root.position : new THREE.Vector3(1e3, 0, 1e3);
  let best = SPAWNS[0], bd = -1;
  for (const s of SPAWNS) { const d = Math.hypot(s[0] - enemyPos.x, s[2] - enemyPos.z) + Math.random() * 8; if (d > bd) { bd = d; best = s; } }
  me.pos.set(best[0], best[1] + 0.1, best[2]); me.vel.set(0, 0, 0);
  me.yaw = Math.atan2(best[0], best[2]); me.pitch = 0;
  me.hp = 100; me.dead = false; me.ammo = [WEAPONS[0].mag, WEAPONS[1].mag]; me.reloading = 0;
  updateHud();
}
function checkWin() {
  if (me.kills >= WIN || me.deaths >= WIN) {
    const won = me.kills >= WIN;
    big(won ? '🏆 YOU WIN! 🏆' : '😵 THEY WIN', 5000); beep(won ? 880 : 200, 0.6, 0.2, 'triangle');
    setTimeout(() => { me.kills = 0; me.deaths = 0; respawn(); big('Rematch! First to ' + WIN, 1800); updateHud(); }, 5000);
    return true;
  }
  return false;
}
let bigT = 0;
function big(text, ms) { $('big').textContent = text; clearTimeout(bigT); bigT = setTimeout(() => $('big').textContent = '', ms); }
function feed(text) { const d = document.createElement('div'); d.textContent = text; $('feed').prepend(d); setTimeout(() => d.remove(), 4000); }
function updateHud() {
  $('score').textContent = `YOU ${me.kills} – ${me.deaths} ${solo ? 'DUMMY' : 'THEM'}   (first to ${WIN})`;
  $('hp').style.width = Math.max(0, me.hp) + '%';
  $('hp').style.background = me.hp > 50 ? 'linear-gradient(#7dff8a,#21b33a)' : me.hp > 25 ? 'linear-gradient(#ffe66d,#e0a800)' : 'linear-gradient(#ff8a8a,#d42020)';
  const w = WEAPONS[me.gun];
  $('ammo').innerHTML = `${w.name}<br>${me.reloading > 0 ? 'RELOADING…' : me.ammo[me.gun] + ' / ' + w.mag}`;
}

// ================= remote enemy =================
function makeEnemy(team) {
  if (enemy) scene.remove(enemy.p.root);
  const p = makePuppet(team); scene.add(p.root);
  enemy = { p, target: new THREE.Vector3(0, -50, 0), yaw: 0, pitch: 0, dead: false, speed: 0, last: new THREE.Vector3() };
  p.root.position.set(0, -50, 0);
}
function updateEnemy(dt, t) {
  if (!enemy) return;
  const r = enemy.p.root;
  const prev = tmpV.copy(r.position);
  if (r.position.distanceTo(enemy.target) > 6) r.position.copy(enemy.target);
  else r.position.lerp(enemy.target, Math.min(1, dt * 14));
  let dy = enemy.yaw - r.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); r.rotation.y += dy * Math.min(1, dt * 14);
  enemy.p.arms.rotation.x = enemy.pitch * 0.8; enemy.p.head.rotation.x = enemy.pitch * 0.5;
  const sp = Math.hypot(r.position.x - prev.x, r.position.z - prev.z) / Math.max(dt, 1e-3);
  enemy.speed += (sp - enemy.speed) * Math.min(1, dt * 8);
  r.visible = !enemy.dead;
  enemy.p.animate(dt, enemy.speed, t);
}

// ================= solo practice dummy =================
let dummyHp = 100, dummyT = 0;
function damageDummy(d) {
  if (enemy.dead) return;
  dummyHp -= d;
  if (dummyHp <= 0) {
    enemy.dead = true; me.kills++; feed('You popped the practice dummy!'); big('+1', 800); updateHud();
    setTimeout(() => { dummyHp = 100; enemy.dead = false; const s = SPAWNS[(Math.random() * SPAWNS.length) | 0]; enemy.target.set(s[0], s[1], s[2]); enemy.p.root.position.copy(enemy.target); if (me.kills >= WIN) { me.kills = 0; big('🏆 Practice complete! 🏆', 2000); } updateHud(); }, 1500);
  }
}
function updateDummy(dt) {
  dummyT += dt;
  if (enemy.dead) return;
  const b = enemy.target;
  b.x += Math.cos(dummyT * 0.7) * dt * 4; b.z += Math.sin(dummyT * 0.5) * dt * 4;
  b.x = Math.max(-20, Math.min(20, b.x)); b.z = Math.max(-20, Math.min(20, b.z));
  enemy.yaw = Math.atan2(-(me.pos.x - b.x), -(me.pos.z - b.z));
}

// ================= networking (PeerJS, peer-to-peer) =================
function peerOpts() {
  const o = { debug: 1, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] } };
  if (Q.get('ph')) Object.assign(o, { host: Q.get('ph'), port: +(Q.get('pp') || 9000), path: '/', secure: false });
  return o;
}
function send(m) { if (conn && conn.open) try { conn.send(m); } catch (e) { } }
function status(t) { $('status').textContent = t; }
function code() { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < 6; i++) s += a[(Math.random() * a.length) | 0]; return s; }
let myCode = null;
function joinUrl() { return location.origin + location.pathname + '?join=' + myCode + (Q.get('ph') ? '&ph=' + Q.get('ph') + '&pp=' + (Q.get('pp') || 9000) : ''); }
async function invite() {
  const url = joinUrl();
  const text = '🧸🔫 1v1 me in Puppet Brawl! Tap to join my match:';
  if (navigator.share) { try { await navigator.share({ title: 'Puppet Brawl 1v1', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  if (IS_TOUCH) { location.href = 'sms:?&body=' + encodeURIComponent(text + ' ' + url); return; }
  try { await navigator.clipboard.writeText(url); status('Link copied! Paste it into a text to your friend.'); } catch (e) { status('Text this link to your friend: ' + url); }
}
function host() {
  audio();
  $('bHost').style.display = 'none'; $('bSolo').style.display = 'none';
  status('Setting up your match…');
  myCode = code();
  peer = new Peer(PREFIX + myCode, peerOpts());
  peer.on('open', () => {
    me.team = 0;
    $('sub').textContent = 'Match ready! Text the invite to your friend. You can wander the arena while you wait.';
    $('bInvite').style.display = ''; $('codebox').style.display = 'block'; $('codebox').textContent = joinUrl();
    $('bSolo').style.display = ''; $('bSolo').textContent = 'Enter arena while I wait';
    $('bSolo').onclick = () => { solo = false; startGame(); big('Waiting for your friend… tap 📱 Invite to text them', 3000); };
    status('Waiting for your friend to join…');
  });
  peer.on('connection', c => {
    if (conn && conn.open) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
    wire(c);
  });
  peer.on('error', e => { if (e.type === 'unavailable-id') { peer.destroy(); host(); } else status('Connection problem: ' + e.type + '. Try again.'); });
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { } });
}
function join(c) {
  audio();
  $('bJoin').style.display = 'none'; $('bHost').style.display = 'none'; $('bSolo').style.display = 'none';
  status('Connecting to your friend…');
  peer = new Peer(peerOpts());
  peer.on('open', () => {
    const cn = peer.connect(PREFIX + c, { reliable: true });
    const to = setTimeout(() => { if (!conn) status('Could not reach the match. Ask your friend to send a fresh invite.'); }, 15000);
    cn.on('open', () => clearTimeout(to));
    wire(cn);
  });
  peer.on('error', e => {
    if (e.type === 'peer-unavailable') status('That match is gone. Ask your friend to make a new one and text it again.');
    else status('Connection problem: ' + e.type);
    $('bHost').style.display = '';
  });
  me.team = 1;
}
function wire(c) {
  c.on('open', () => {
    conn = c;
    c.send({ t: 'hello', team: me.team });
    makeEnemy(1 - me.team);
    me.kills = 0; me.deaths = 0;
    if (mode !== 'play') startGame(); else { respawn(); }
    big('⚔️ FIGHT! First to ' + WIN, 2200); feed('Friend connected!'); beep(660, 0.2, 0.15, 'triangle');
    $('bInvite2').style.display = 'none';
    updateHud();
  });
  c.on('data', onData);
  c.on('close', () => { conn = null; feed('Your friend left'); big('Friend disconnected', 3000); if (enemy) { scene.remove(enemy.p.root); enemy = null; } if (myCode) $('bInvite2').style.display = ''; });
  c.on('error', () => { });
}
function onData(m) {
  if (!m || !m.t) return;
  switch (m.t) {
    case 'full': status('That match already has two players.'); break;
    case 's':
      if (!enemy) makeEnemy(1 - me.team);
      enemy.target.set(m.p[0], m.p[1], m.p[2]); enemy.yaw = m.y; enemy.pitch = m.x; enemy.dead = !!m.d;
      enemy.p.setGun(m.g);
      break;
    case 'fx': {
      const a = new THREE.Vector3(...m.a), b = new THREE.Vector3(...m.b);
      tracer(a, b, 0xff9e6b);
      const dist = a.distanceTo(me.pos); boom(m.g, Math.max(0.15, 1 - dist / 60));
      break;
    }
    case 'hit': takeHit(m.d, !!m.h, m.g); break;
    case 'died':
      me.kills++; feed(`You got them${m.gun === 1 ? ' with the sniper' : ''}${m.head ? ' — HEADSHOT!' : '!'}`);
      big(m.head ? '🎯 HEADSHOT!' : '💥 Unstitched!', 1200); beep(1200, 0.15, 0.15, 'triangle');
      updateHud(); checkWin();
      break;
  }
}

// ================= game start / loop =================
function startGame() {
  audio();
  mode = 'play';
  $('menu').style.display = 'none'; $('hud').style.display = 'block';
  if (IS_TOUCH) { $('touch').style.display = 'block'; try { document.documentElement.requestFullscreen?.(); } catch (e) { } }
  else $('help').style.display = 'block';
  if (myCode) { $('topbtns').style.display = 'flex'; $('bInvite2').style.display = conn ? 'none' : ''; }
  vGuns[0].visible = me.gun === 0; vGuns[1].visible = me.gun === 1;
  vSleeve.material = toon(me.team ? 0x4d8dff : 0xff4d4d);
  respawn(); updateHud();
}
$('bHost').onclick = host;
$('bInvite').onclick = invite; $('bInvite2').onclick = invite;
$('bSolo').onclick = () => { solo = true; makeEnemy(1); enemy.target.set(0, 0, -8); startGame(); big('Practice: pop the dummy!', 2000); };
const joinCode = Q.get('join');
if (joinCode) {
  $('sub').textContent = "🔫 You've been challenged to a puppet 1v1!";
  $('bJoin').style.display = ''; $('bJoin').classList.add('green'); $('bHost').style.display = 'none'; $('bSolo').style.display = 'none';
  $('bJoin').onclick = () => join(joinCode);
}
if (IS_TOUCH) setupTouch();

let last = performance.now(), sendT = 0, elapsed = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; elapsed += dt;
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
    // camera
    const targetFov = me.scoped ? WEAPONS[me.gun].zoom : BASE_FOV;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 18); camera.updateProjectionMatrix();
    camera.position.set(me.pos.x, me.pos.y + (me.dead ? 0.3 : EYE), me.pos.z);
    camera.rotation.set(me.pitch, me.yaw, me.dead ? 0.6 : 0);
    const sniperScope = me.scoped && me.gun === 1 && camera.fov < 40;
    $('scope').style.display = sniperScope ? 'block' : 'none';
    $('cross').style.display = sniperScope ? 'none' : 'block';
    view.visible = !sniperScope && !me.dead;
    me.recoil = Math.max(0, me.recoil - dt * 6);
    const bob = Math.hypot(me.vel.x, me.vel.z) > 1 && me.onGround ? Math.sin(elapsed * 10) * 0.015 : 0;
    view.position.set(me.scoped ? -0.2 : 0, bob + (me.scoped ? 0.08 : 0), me.recoil * 0.08);
    view.rotation.x = me.recoil * 0.25;
    if (solo && enemy) updateDummy(dt);
    updateEnemy(dt, elapsed);
    sendT -= dt;
    if (sendT <= 0 && conn) { sendT = 1 / 20; send({ t: 's', p: [me.pos.x, me.pos.y, me.pos.z], y: me.yaw, x: me.pitch, g: me.gun, d: me.dead ? 1 : 0 }); }
  } else {
    camera.position.set(Math.sin(elapsed * 0.15) * 30, 16, Math.cos(elapsed * 0.15) * 30); camera.lookAt(0, 2, 0);
  }
  for (let i = tracers.length - 1; i >= 0; i--) {
    const tr = tracers[i]; tr.t -= dt; tr.l.material.opacity = Math.max(0, tr.t * 6);
    if (tr.grow) tr.l.scale.multiplyScalar(1 + dt * 6);
    if (tr.t <= 0) { scene.remove(tr.l); tr.l.geometry.dispose(); tracers.splice(i, 1); }
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
// test hooks
window.__pb = { me, get enemy() { return enemy; }, get conn() { return conn; }, tryFire, setGun, setScope, camera, onData };
