// Evo Live Pro: 3D stage builder.
// Every piece of gear is modelled in code at its real size (metres) from Evo's 2026 Master
// Inventory, so the page loads with no model files. Swap any piece for a Blender .glb later by
// giving its catalog entry a `glb` path (see README in this folder).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

const $ = (s) => document.querySelector(s);
const FT = 0.3048, IN = 0.0254;
const ASSET = location.pathname.includes('/stage-builder') ? '../assets/' : './assets/';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const LOW = matchMedia('(max-width: 860px)').matches || (navigator.hardwareConcurrency || 8) <= 4;

/* ---------- materials ---------- */
const M = {
  metal: new THREE.MeshStandardMaterial({ color: 0xc8ccd1, metalness: 1, roughness: 0.3 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x141414, metalness: 0.3, roughness: 0.5 }),
  matte: new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.95 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.8, roughness: 0.4 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe9e7e2, roughness: 0.55 }),
  carpet: new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 1 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x050505, metalness: 0.7, roughness: 0.12 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0xbfc3c8, metalness: 1, roughness: 0.18, flatShading: true, envMapIntensity: 0.5 }),
};
function grilleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#2a2a2a'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#0b0b0b';
  for (let y = 0; y < 64; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < 64; x += 8) { g.beginPath(); g.arc(x + 2, y + 4, 2.6, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const GRILLE = grilleTexture();
function grilleMat(w, h) { const t = GRILLE.clone(); t.repeat.set(w * 14, h * 14); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, metalness: 0.5, roughness: 0.7 }); }

// Shared animated content for LED walls and screens: Evo's ember with the teal/blue from Tim's card.
const led = document.createElement('canvas'); led.width = 512; led.height = 256;
const ledCtx = led.getContext('2d');
const LEDTEX = new THREE.CanvasTexture(led); LEDTEX.colorSpace = THREE.SRGBColorSpace;
function drawLED(t) {
  const g = ledCtx, W = 512, H = 256;
  const gr = g.createLinearGradient(0, 0, W, H);
  const s = (Math.sin(t * 0.4) + 1) / 2;
  gr.addColorStop(0, '#0a0a0a'); gr.addColorStop(0.25 + s * 0.15, '#E8501E');
  gr.addColorStop(0.55 + s * 0.1, '#1f6fff'); gr.addColorStop(0.8, '#22d3a6'); gr.addColorStop(1, '#0a0a0a');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.5; g.fillStyle = '#000';
  for (let i = 0; i < 9; i++) { const x = ((t * 60 + i * 70) % (W + 120)) - 60; g.fillRect(x, 0, 18, H); }
  g.globalAlpha = 1; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 92px "Big Shoulders Display", Impact, sans-serif'; g.fillText('EVO LIVE PRO', W / 2, H / 2);
  LEDTEX.needsUpdate = true;
}

/* ---------- light beams ---------- */
const HAZE = { value: 0.75 }, TIME = { value: 0 };
const beamVS = `varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`;
const beamFS = `uniform vec3 uColor;uniform float uI;uniform float uHaze;uniform float uT;varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){float f=pow(clamp(abs(dot(normalize(vN),normalize(vV))),1e-4,1.),1.8);float d=.72+.14*sin(vUv.y*31.-uT*.9+vUv.x*19.)+.14*sin(vUv.y*13.+uT*.6-vUv.x*41.);float a=pow(clamp(1.-vUv.y,1e-4,1.),1.4)*f*uI*uHaze*d;gl_FragColor=vec4(uColor*a,a);}`;
function beamMat(color, i) {
  return new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(color) }, uI: { value: i }, uHaze: HAZE, uT: TIME },
    vertexShader: beamVS, fragmentShader: beamFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
}
const noPick = () => {};
function beam(len, near, far, color, i) {
  const geo = new THREE.CylinderGeometry(far, near, len, 40, 1, true); geo.translate(0, len / 2, 0);
  const m = new THREE.Mesh(geo, beamMat(color, i)); m.raycast = noPick; m.userData.fx = true; m.renderOrder = 5; return m;
}
const lensMat = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3) });

/* ---------- geometry helpers (y = bottom) ---------- */
function box(w, h, d, mat, x = 0, y = 0, z = 0) { const mn = Math.min(w, h, d); const m = new THREE.Mesh(mn >= 0.05 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(0.014, mn * 0.18)) : new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); return m; }
function cyl(r, h, mat, x = 0, y = 0, z = 0, seg = 20) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y + h / 2, z); return m; }
const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
function rods(list, mat) { // [[a,b,r],...] -> one InstancedMesh
  const im = new THREE.InstancedMesh(UNIT_CYL, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  list.forEach(([a, b, r], i) => { const d = b.clone().sub(a), len = d.length(); q.setFromUnitVectors(up, d.normalize()); m.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(r, len, r)); im.setMatrixAt(i, m); });
  return im;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

let _wash, _blob;
function washTexture() { // soft vertical light wash for walls
  if (_wash) return _wash; const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 128, 2, 32, 128, 120); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 128); _wash = new THREE.CanvasTexture(c); return _wash;
}
function blobTexture() { // contact shadow
  if (_blob) return _blob; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); _blob = new THREE.CanvasTexture(c); return _blob;
}
/* ---------- gear models ---------- */
function truss(h) { // ProX F34: 290 mm square box truss on a 24" base plate
  const g = new THREE.Group(), s = 0.125, base = 0.014, top = h - 0.01, list = [];
  const P = [[-s, -s], [s, -s], [s, s], [-s, s]];
  P.forEach(([x, z]) => list.push([V(x, base, z), V(x, top, z), 0.024]));
  const n = Math.max(2, Math.round((top - base) / 0.29)), step = (top - base) / n;
  for (let f = 0; f < 4; f++) {
    const [ax, az] = P[f], [bx, bz] = P[(f + 1) % 4];
    for (let i = 0; i < n; i++) {
      const y0 = base + i * step, y1 = y0 + step;
      list.push(i % 2 ? [V(ax, y0, az), V(bx, y1, bz), 0.008] : [V(bx, y0, bz), V(ax, y1, az), 0.008]);
      list.push([V(ax, y0, az), V(bx, y0, bz), 0.008]);
    }
    list.push([V(ax, top, az), V(bx, top, bz), 0.008]);
  }
  g.add(rods(list, M.metal));
  g.add(box(0.61, base, 0.61, M.steel));
  g.add(box(0.3, 0.012, 0.3, M.steel, 0, top - 0.002, 0));
  return g;
}
function deck(w, d, h) { // ProX StageQ with black skirt
  const g = new THREE.Group();
  g.add(box(w, 0.045, d, M.carpet, 0, h - 0.045, 0));
  g.add(box(w + 0.01, 0.02, d + 0.01, M.steel, 0, h - 0.065, 0));
  g.add(box(w - 0.02, h - 0.065, d - 0.02, M.matte));
  return g;
}
function cabinet(w, h, d, x = 0, y = 0, z = 0) { // speaker box with a front grille
  const g = new THREE.Group(); g.position.set(x, y, z);
  g.add(box(w, h, d, M.dark));
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.03, h - 0.03), grilleMat(w, h)); gr.position.set(0, h / 2, d / 2 + 0.002); g.add(gr);
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.014), new THREE.MeshBasicMaterial({ color: 0xdddddd })); badge.position.set(w / 2 - 0.05, 0.04, d / 2 + 0.004); g.add(badge);
  return g;
}
function stand(top) { // tripod speaker stand
  const g = new THREE.Group(), list = [[V(0, 0.45, 0), V(0, top, 0), 0.018]];
  for (let i = 0; i < 3; i++) { const a = i * 2.094; list.push([V(0, 0.55, 0), V(Math.cos(a) * 0.55, 0.01, Math.sin(a) * 0.55), 0.012]); }
  g.add(rods(list, M.steel)); return g;
}
function movingHead(kind) { // base, yoke (pan) and head (tilt), lens points +Y at rest
  const g = new THREE.Group(), wash = kind === 'wash';
  g.add(box(0.34, 0.13, 0.26, M.dark));
  const pan = new THREE.Group(); pan.position.y = 0.13; g.add(pan);
  pan.add(box(0.035, 0.3, 0.1, M.dark, -0.15, 0, 0), box(0.035, 0.3, 0.1, M.dark, 0.15, 0, 0), box(0.32, 0.03, 0.1, M.dark));
  const tilt = new THREE.Group(); tilt.position.y = 0.22; pan.add(tilt);
  const r = wash ? 0.13 : 0.105, L = wash ? 0.2 : 0.3;
  const head = cyl(r, L, M.dark, 0, -L / 2, 0, 24); tilt.add(head);
  const lm = lensMat('#ffffff');
  const lens = new THREE.Mesh(new THREE.CircleGeometry(r * 0.82, 24), lm); lens.rotation.x = -Math.PI / 2; lens.position.y = L / 2 + 0.002; tilt.add(lens);
  const b = kind === 'beam' ? beam(16, 0.04, 0.16, '#fff', 1.1) : kind === 'wash' ? beam(9, 0.12, 2.4, '#fff', 0.45) : beam(13, 0.06, 0.55, '#fff', 0.8);
  b.position.y = L / 2; tilt.add(b);
  g.userData.fixture = { pan, tilt, lenses: [lm], beams: [b], kind };
  return g;
}
function hexLight() { // 350W retro hex: 7 warm cells on a yoke
  const g = new THREE.Group();
  g.add(box(0.36, 0.06, 0.24, M.dark));
  g.add(box(0.03, 0.4, 0.06, M.dark, -0.33, 0.04, 0), box(0.03, 0.4, 0.06, M.dark, 0.33, 0.04, 0));
  const face = new THREE.Group(); face.position.y = 0.4; g.add(face);
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.12, 6), M.dark); hex.rotation.set(Math.PI / 2, Math.PI / 6, 0); face.add(hex);
  const lenses = [];
  [[0, 0], [0.17, 0], [-0.17, 0], [0.085, 0.147], [-0.085, 0.147], [0.085, -0.147], [-0.085, -0.147]].forEach(([x, y]) => {
    const lm = lensMat('#ffb347'); lenses.push(lm);
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.065, 20), lm); c.position.set(x, y, 0.062); face.add(c);
  });
  const b = beam(6, 0.25, 1.4, '#ffb347', 0.22); b.rotation.x = Math.PI / 2; b.position.z = 0.06; face.add(b);
  g.userData.fixture = { lenses, beams: [b], kind: 'hex', face, warm: true };
  return g;
}
function strobe() {
  const g = new THREE.Group(); g.add(box(0.6, 0.22, 0.1, M.dark, 0, 0.02, 0)); g.add(box(0.5, 0.02, 0.2, M.dark));
  const lm = new THREE.MeshBasicMaterial({ color: 0x333333 }); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.16), lm); f.position.set(0, 0.13, 0.051); g.add(f);
  g.userData.fixture = { lenses: [lm], beams: [], kind: 'strobe' }; return g;
}
function par() {
  const g = new THREE.Group(); g.add(box(0.26, 0.03, 0.06, M.dark)); g.add(box(0.02, 0.2, 0.04, M.dark, -0.12, 0, 0), box(0.02, 0.2, 0.04, M.dark, 0.12, 0, 0));
  const tilt = new THREE.Group(); tilt.position.y = 0.17; tilt.rotation.x = 0.5; g.add(tilt);
  tilt.add(cyl(0.11, 0.24, M.dark, 0, -0.12, 0));
  const lm = lensMat('#fff'); const l = new THREE.Mesh(new THREE.CircleGeometry(0.095, 20), lm); l.rotation.x = -Math.PI / 2; l.position.y = 0.122; tilt.add(l);
  const b = beam(8, 0.09, 1.3, '#fff', 0.5); b.position.y = 0.12; tilt.add(b);
  g.userData.fixture = { lenses: [lm], beams: [b], kind: 'par' }; return g;
}
function washBar() {
  const g = new THREE.Group(); g.add(box(1, 0.08, 0.1, M.dark)); g.add(box(0.06, 0.03, 0.2, M.dark, -0.42, 0, 0), box(0.06, 0.03, 0.2, M.dark, 0.42, 0, 0));
  const lm = lensMat('#fff');
  for (let i = 0; i < 12; i++) { const c = new THREE.Mesh(new THREE.CircleGeometry(0.025, 12), lm); c.rotation.x = -Math.PI / 2; c.position.set(-0.44 + i * 0.08, 0.082, 0); g.add(c); }
  const b = beam(3.6, 0.3, 1.5, '#fff', 0.28); b.scale.x = 1.6; b.position.y = 0.08; b.rotation.x = -0.18; g.add(b);
  g.userData.fixture = { lenses: [lm], beams: [b], kind: 'bar' }; return g;
}
function uplight() {
  const g = new THREE.Group(); g.add(box(0.14, 0.2, 0.14, M.dark));
  const lm = lensMat('#fff'); const l = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), lm); l.rotation.x = -Math.PI / 2; l.position.y = 0.202; g.add(l);
  const b = beam(3.2, 0.05, 1.0, '#fff', 0.38); b.position.y = 0.2; b.rotation.x = -0.2; g.add(b);
  g.userData.fixture = { lenses: [lm], beams: [b], kind: 'up' }; return g;
}
function laser() {
  const g = new THREE.Group(); g.add(box(0.32, 0.15, 0.26, M.dark));
  const fan = new THREE.Group(); fan.position.set(0, 0.1, 0.13); fan.rotation.x = -0.12; g.add(fan);
  const mats = [];
  for (let i = 0; i < 11; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x22ff88, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 14, 4), m); r.geometry.translate(0, 7, 0);
    const holder = new THREE.Group(); holder.rotation.set(Math.PI / 2, 0, (i - 5) * 0.07); holder.add(r); r.raycast = noPick; r.userData.fx = true; fan.add(holder); mats.push(m);
  }
  g.userData.fixture = { lenses: [], beams: [], kind: 'laser', fan, mats }; return g;
}
function ledWall(w, h) {
  const g = new THREE.Group(), lift = 0.45;
  g.add(box(0.08, h + lift, 0.08, M.steel, -w / 2 + 0.3, 0, -0.18), box(0.08, h + lift, 0.08, M.steel, w / 2 - 0.3, 0, -0.18));
  g.add(box(w * 0.9, 0.04, 0.6, M.steel, 0, 0, -0.15));
  g.add(box(w, h, 0.1, M.dark, 0, lift, -0.06));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: LEDTEX, color: new THREE.Color(1.4, 1.4, 1.4) }));
  face.position.set(0, lift + h / 2, -0.008); g.add(face);
  const pts = [], cols = Math.round(w / 0.5), rows = Math.round(h / 0.5);
  for (let i = 1; i < cols; i++) { const x = -w / 2 + (i * w) / cols; pts.push(x, lift, 0, x, lift + h, 0); }
  for (let j = 1; j < rows; j++) { const y = lift + (j * h) / rows; pts.push(-w / 2, y, 0, w / 2, y, 0); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45 })));
  return g;
}
function screenOnStand(w, h) {
  const g = new THREE.Group(); g.add(cyl(0.28, 0.02, M.steel)); g.add(cyl(0.025, 1.05, M.steel));
  g.add(box(w + 0.03, h + 0.03, 0.06, M.dark, 0, 1.0, 0));
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: LEDTEX })); f.position.set(0, 1.015 + h / 2, 0.031); g.add(f);
  return g;
}
function humpter(withScreen) { // Humpter B3 performance console (approx. 66" x 42" x 30")
  const g = new THREE.Group(), W = 1.68, H = 1.07, D = 0.76;
  g.add(box(W, 0.05, D, M.dark, 0, H - 0.05, 0));
  g.add(box(0.06, H - 0.05, D, M.dark, -W / 2 + 0.03, 0, 0), box(0.06, H - 0.05, D, M.dark, W / 2 - 0.03, 0, 0));
  const front = box(W - 0.12, H - 0.12, 0.04, M.glass, 0, 0.02, 0); front.position.z = D / 2 - 0.06; front.rotation.x = -0.12; g.add(front);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(W, 0.018, 0.02), lensMat('#E8501E')); strip.position.set(0, H - 0.06, D / 2 + 0.005); g.add(strip);
  const base = new THREE.Mesh(new THREE.BoxGeometry(W, 0.018, 0.02), strip.material); base.position.set(0, 0.03, D / 2 - 0.02); g.add(base);
  let panel = null;
  if (withScreen) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.11, 0.62), new THREE.MeshBasicMaterial({ map: LEDTEX }));
    s.position.set(0, 0.5, D / 2 - 0.035); s.rotation.x = -0.12; g.add(s);
  } else { // no screen: the acrylic front is backlit in the show colour, so it never reads as a dead screen
    panel = new THREE.MeshBasicMaterial({ map: washTexture(), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.16, H - 0.16), panel); p.raycast = noPick;
    p.position.set(0, (H - 0.12) / 2 + 0.02, D / 2 - 0.035); p.rotation.x = -0.12; g.add(p);
  }
  g.userData.fixture = { lenses: [strip.material], beams: [], kind: 'strip', panel };
  return g;
}
function portableBooth(white) {
  const g = new THREE.Group(), W = 1.22, H = 1.0, D = 0.55;
  const list = [];
  [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]].forEach(([x, z]) => list.push([V(x, 0, z), V(x, H, z), 0.012]));
  g.add(rods(list, M.steel));
  g.add(box(W, 0.03, D, M.dark, 0, H - 0.03, 0));
  const scrimMat = new THREE.MeshStandardMaterial({ color: white ? 0xf2f0ea : 0x0d0d0d, roughness: 0.9, emissive: new THREE.Color(0), side: THREE.DoubleSide });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(W, H - 0.04), scrimMat); s.position.set(0, (H - 0.04) / 2, D / 2 + 0.005); g.add(s);
  g.userData.fixture = { lenses: [], beams: [], kind: 'scrim', scrim: white ? scrimMat : null };
  return g;
}
function djSet(n) { // Pioneer CDJ-3000s around a DJM-A9
  const g = new THREE.Group(), cw = 0.33, mw = 0.38, total = mw + n * (cw + 0.01);
  let x = -total / 2;
  const unit = (w, h, d, isMixer) => {
    const u = new THREE.Group(); u.add(box(w, h, d, M.dark));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(isMixer ? 0.1 : 0.2, isMixer ? 0.06 : 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.6, 1.2) }));
    scr.rotation.x = -Math.PI / 2; scr.position.set(0, h + 0.002, isMixer ? -0.15 : -0.12); u.add(scr);
    if (!isMixer) { const j = cyl(0.11, 0.01, M.steel, 0, h, 0.08, 32); u.add(j); }
    return u;
  };
  for (let i = 0; i < n + 1; i++) {
    const isM = i === n / 2, w = isM ? mw : cw, u = unit(w, isM ? 0.11 : 0.12, isM ? 0.46 : 0.45, isM);
    u.position.x = x + w / 2; x += w + 0.01; g.add(u);
  }
  return g;
}
function hazer() { const g = new THREE.Group(); g.add(box(0.5, 0.28, 0.3, M.dark)); g.add(cyl(0.03, 0.06, M.steel, 0.15, 0.28, 0.12)); return g; }
function sparkMachine() {
  const g = new THREE.Group(); g.add(box(0.34, 0.26, 0.34, M.dark)); g.add(box(0.2, 0.012, 0.2, M.steel, 0, 0.26, 0));
  const N = 220, pos = new Float32Array(N * 3), seeds = new Float32Array(N);
  for (let i = 0; i < N; i++) seeds[i] = Math.random();
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: new THREE.Color(3, 1.9, 0.8), size: 0.035, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  pts.position.y = 0.27; pts.raycast = noPick; pts.userData.fx = true; pts.frustumCulled = false; g.add(pts);
  g.userData.fixture = { lenses: [], beams: [], kind: 'spark', pts, seeds }; return g;
}
function co2Jet() {
  const g = new THREE.Group(); g.add(box(0.28, 0.3, 0.28, M.dark)); g.add(cyl(0.03, 0.12, M.steel, 0, 0.3, 0));
  const p = beam(4, 0.04, 0.6, '#ffffff', 0); p.position.y = 0.42; g.add(p);
  g.userData.fixture = { lenses: [], beams: [], kind: 'co2', plume: p }; return g;
}
let fogTex;
function fogTexture() {
  if (fogTex) return fogTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 30 + Math.random() * 60;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  }
  fogTex = new THREE.CanvasTexture(c); fogTex.wrapS = fogTex.wrapT = THREE.RepeatWrapping; return fogTex;
}
let fogEdge;
function fogEdgeTexture() { // soft oval so the cloud layer has no hard edges
  if (fogEdge) return fogEdge;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#aaa'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); fogEdge = new THREE.CanvasTexture(c); return fogEdge;
}
function nimbus() { // Chauvet Nimbus: low-lying "dancing on the clouds" fog
  const g = new THREE.Group(); g.add(box(0.62, 0.45, 0.4, M.dark)); g.add(cyl(0.06, 0.04, M.steel, 0, 0.45, 0));
  const layers = [];
  for (let i = 0; i < 3; i++) {
    const t = fogTexture().clone(); t.needsUpdate = true; t.repeat.set(1.5, 1.2);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 4.5), new THREE.MeshBasicMaterial({ map: t, alphaMap: fogEdgeTexture(), transparent: true, opacity: 0.8 - i * 0.18, depthWrite: false, color: 0xd5dce3 }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.05 + i * 0.1, 2.4); m.raycast = noPick; m.userData.fx = true; g.add(m); layers.push(m);
  }
  g.userData.fixture = { lenses: [], beams: [], kind: 'fog', layers }; return g;
}
function discoBall(dIn) {
  const g = new THREE.Group(), r = (dIn * IN) / 2, y = 3.6;
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 3), M.mirror); ball.position.y = y; g.add(ball);
  g.add(cyl(0.004, 6 - y - r, M.steel, 0, y + r, 0));
  g.userData.fixture = { lenses: [], beams: [], kind: 'disco', ball }; return g;
}
function photoBooth() {
  const g = new THREE.Group(); g.add(box(0.42, 1.25, 0.42, M.white)); g.add(box(0.46, 0.5, 0.14, M.white, 0, 1.25, 0.06));
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.38), new THREE.MeshBasicMaterial({ map: LEDTEX })); s.position.set(0, 1.5, 0.131); g.add(s);
  const lm = lensMat('#fff'); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 8, 40), lm); ring.position.set(0, 1.5, 0.135); g.add(ring);
  return g;
}

/* ---------- catalog (names follow Evo's 2026 Master Inventory) ---------- */
const CATS = [['sound', 'Sound'], ['lighting', 'Lighting'], ['staging', 'Staging'], ['visuals', 'Video'], ['dj', 'DJ'], ['fx', 'FX']];
const C = [
  { id: 'hdl6', cat: 'sound', name: 'RCF HDL6-A Line Array', sub: '1400W 6" compact active module', photo: 'rcf-hdl6-a-line-array', tag: 'array', carries: ['array'], centers: true, build: () => cabinet(0.45, 0.19, 0.33) },
  { id: 'sub18', cat: 'sound', name: 'RCF SUB 18-AX', sub: '18" powered subwoofer', tag: 'sub', carries: ['sub', 'array', 'speaker'], centers: true, build: () => cabinet(0.54, 0.66, 0.72) },
  { id: 'sub8006', cat: 'sound', name: 'RCF SUB 8006-AS', sub: 'Dual 18" powered subwoofer', photo: 'rcf-sub-8006-as', tag: 'sub', carries: ['sub', 'array', 'speaker'], centers: true, build: () => cabinet(1.1, 0.55, 0.78) },
  { id: 'art915', cat: 'sound', name: 'RCF ART 915A', sub: '15" two-way active speaker', photo: 'rcf-art-915a', tag: 'speaker', opts: { stand: { label: 'Mount', choices: [[1, 'On a stand'], [0, 'On the floor or a sub']], def: 1 } },
    build: (o) => { const g = new THREE.Group(), y = o.stand ? 1.15 : 0; if (o.stand) g.add(stand(y)); g.add(cabinet(0.44, 0.71, 0.4, 0, y, 0)); return g; } },
  { id: 'evox12', cat: 'sound', name: 'RCF EVOX 12 Column Array', sub: 'Column system with 15" sub', photo: 'rcf-evox-12', tag: 'speaker',
    build: () => { const g = new THREE.Group(); g.add(cabinet(0.5, 0.6, 0.64)); g.add(cyl(0.018, 0.4, M.steel, 0, 0.6, 0)); g.add(cabinet(0.13, 1.15, 0.14, 0, 0.98, 0)); return g; } },

  { id: 'hybrid', cat: 'lighting', name: '300W 3-in-1 Hybrid Moving Head', sub: 'Beam, spot and wash', tag: 'fixture', build: () => movingHead('hybrid') },
  { id: 'beam275', cat: 'lighting', name: '275W Beam Moving Head', sub: 'Tight, punchy beam', photo: '275w-beam-moving-head', tag: 'fixture', build: () => movingHead('beam') },
  { id: 'wash1915', cat: 'lighting', name: '19x15W LED Wash Moving Head', sub: 'Zoom and Aura FX', photo: '19x15w-led-wash-moving-head', tag: 'fixture', build: () => movingHead('wash') },
  { id: 'hex', cat: 'lighting', name: '350W Retro Hex Stage Light', sub: 'Warm seven-cell look', tag: 'fixture', build: hexLight },
  { id: 'strobe', cat: 'lighting', name: '260W LED Strobe Panel', sub: 'Blinder and strobe', photo: '260w-led-strobe-panel', tag: 'fixture', build: strobe },
  { id: 'par', cat: 'lighting', name: '18x18W LED Par Can', sub: 'Colour wash', tag: 'fixture', build: par },
  { id: 'washbar', cat: 'lighting', name: 'LED Wash Light Bar', sub: 'Wall and backdrop wash', photo: 'led-wash-light-bar', tag: 'fixture', build: washBar },
  { id: 'uplight', cat: 'lighting', name: 'Wireless Uplight', sub: 'Battery, no cables', photo: 'wireless-uplight', tag: 'fixture', build: uplight },
  { id: 'laser', cat: 'lighting', name: 'Unity Raw 5 FB4 RGB Laser', sub: 'High-powered show laser', tag: 'fixture', build: laser },

  { id: 'tower', cat: 'staging', name: 'ProX F34 Truss Tower', sub: 'With weighted base plate', photo: 'prox-f34-truss-towers', tag: 'tower', carries: ['fixture', 'array'], centers: true,
    opts: { h: { label: 'Height', choices: [[8, '8 ft'], [6.56, '6.56 ft'], [4, '4 ft']], def: 8 } }, build: (o) => truss(o.h * FT) },
  { id: 'deck48', cat: 'staging', name: 'ProX StageQ 4x8 Deck', sub: 'Adjustable 28" to 48"', photo: 'prox-stageq-4x8', tag: 'deck', carries: '*',
    opts: { h: { label: 'Deck height', choices: [[28, '28"'], [36, '36"'], [48, '48"']], def: 36 } }, build: (o) => deck(8 * FT, 4 * FT, o.h * IN) },
  { id: 'deck28', cat: 'staging', name: 'ProX StageQ 2x8 Deck', sub: 'Adjustable 28" to 48"', photo: 'prox-stageq-2x8', tag: 'deck', carries: '*',
    opts: { h: { label: 'Deck height', choices: [[28, '28"'], [36, '36"'], [48, '48"']], def: 36 } }, build: (o) => deck(8 * FT, 2 * FT, o.h * IN) },

  { id: 'ledwall', cat: 'visuals', name: 'LED Video Wall', sub: 'Three sizes', tag: 'wall',
    opts: { s: { label: 'Size', choices: [['8x4', "8' x 4'"], ['14x7', "14' x 7'"], ['16.5x9.5', "16.5' x 9.5'"]], def: '14x7' } },
    build: (o) => { const [w, h] = o.s.split('x').map(Number); return ledWall(w * FT, h * FT); } },
  { id: 'screen50', cat: 'visuals', name: '50" Media Screen', sub: 'On a floor stand', photo: '50-media-screen', tag: 'screen', build: () => screenOnStand(1.11, 0.62) },
  { id: 'screen55', cat: 'visuals', name: '55" Media Screen', sub: 'On a floor stand', tag: 'screen', build: () => screenOnStand(1.22, 0.69) },

  { id: 'b3s', cat: 'dj', name: 'Humpter B3 with 50" Screen', sub: 'Performance DJ console', tag: 'booth', carries: ['dj'], centers: true, build: () => humpter(true) },
  { id: 'b3', cat: 'dj', name: 'Humpter B3 Performance Console', sub: 'Performance DJ console', tag: 'booth', carries: ['dj'], centers: true, build: () => humpter(false) },
  { id: 'boothW', cat: 'dj', name: 'Portable DJ Booth (White)', sub: 'Scrim front glows with your colour', tag: 'booth', carries: ['dj'], centers: true, build: () => portableBooth(true) },
  { id: 'boothB', cat: 'dj', name: 'Portable DJ Booth (Black)', sub: 'Clean black scrim', tag: 'booth', carries: ['dj'], centers: true, build: () => portableBooth(false) },
  { id: 'djset', cat: 'dj', name: 'Pioneer CDJ-3000s + DJM-A9', sub: 'Drop it on a booth', photo: 'pioneer-dj-cdj-3000', tag: 'dj',
    opts: { n: { label: 'Players', choices: [[2, '2 CDJs'], [4, '4 CDJs']], def: 2 } }, build: (o) => djSet(o.n) },

  { id: 'hazer', cat: 'fx', name: 'Water-Based Hazer', sub: 'Makes every beam visible', photo: 'water-based-hazer', tag: 'fx', build: hazer },
  { id: 'spark', cat: 'fx', name: 'Cold Sparkular Machine', sub: 'Cool-to-touch spark fountain', photo: 'cold-spark-machine', tag: 'fx', build: sparkMachine },
  { id: 'co2', cat: 'fx', name: 'CO2 Stage Blaster Jet', sub: 'Big white CO2 blasts', photo: 'co2-stage-blaster-jet', tag: 'fx', build: co2Jet },
  { id: 'nimbus', cat: 'fx', name: 'Chauvet Nimbus', sub: 'Dancing on the clouds', photo: 'dancing-on-the-clouds', tag: 'fx', build: nimbus },
  { id: 'disco', cat: 'fx', name: 'Disco Ball', sub: '8" to 30"', tag: 'fx', opts: { d: { label: 'Size', choices: [[8, '8"'], [16, '16"'], [20, '20"'], [30, '30"']], def: 20 } }, build: (o) => discoBall(o.d) },
  { id: 'photobooth', cat: 'fx', name: 'Salsa Photo Booth', sub: 'Digital photo booth', photo: 'salsa-digital-photo-booth', tag: 'fx', build: photoBooth },
];
const DEF = Object.fromEntries(C.map((d) => [d.id, d]));
const defaults = (d) => Object.fromEntries(Object.entries(d.opts || {}).map(([k, v]) => [k, v.def]));
const optLabel = (d, o) => Object.entries(d.opts || {}).map(([k, v]) => (v.choices.find((c) => c[0] === o[k]) || [0, ''])[1]).join(', ');

/* ---------- presets: Evo's own packages from the 2026 Master Inventory ---------- */
// [id, x, z, rotationDeg, opts, onIndex]
const PRESETS = [
  { id: 'main', name: 'Main stage', note: 'Stage decks, 8/6.56/4 ft towers, beams, line arrays on subs, 4 CDJs', items: [
    ['deck48', -1.22, -2.4, 0, { h: 36 }], ['deck48', 1.22, -2.4, 0, { h: 36 }], ['deck48', -1.22, -1.18, 0, { h: 36 }], ['deck48', 1.22, -1.18, 0, { h: 36 }],
    ['boothB', 0, -1.6, 0, {}, 2], ['djset', 0, -1.6, 0, { n: 4 }, 4],
    ['tower', -3.2, -2.6, 0, { h: 8 }], ['tower', 3.2, -2.6, 0, { h: 8 }], ['tower', -4.3, -1.2, 0, { h: 6.56 }], ['tower', 4.3, -1.2, 0, { h: 6.56 }],
    ['beam275', -3.2, -2.6, 0, {}, 6], ['beam275', 3.2, -2.6, 0, {}, 7], ['beam275', -4.3, -1.2, 0, {}, 8], ['beam275', 4.3, -1.2, 0, {}, 9],
    ['tower', -2.0, 0.35, 0, { h: 4 }], ['tower', 2.0, 0.35, 0, { h: 4 }], ['par', -2.0, 0.35, 0, {}, 14], ['par', 2.0, 0.35, 0, {}, 15],
    ['sub18', -3.5, 0.6, 0], ['sub18', 3.5, 0.6, 0], ['sub18', -3.5, 0.6, 0, {}, 18], ['sub18', 3.5, 0.6, 0, {}, 19],
    ['hdl6', -3.5, 0.6, 0, {}, 20], ['hdl6', 3.5, 0.6, 0, {}, 21], ['hdl6', -3.5, 0.6, 0, {}, 22], ['hdl6', 3.5, 0.6, 0, {}, 23], ['hdl6', -3.5, 0.6, 0, {}, 24], ['hdl6', 3.5, 0.6, 0, {}, 25],
    ['art915', -1.4, -0.75, 180, { stand: 0 }, 2], ['art915', 1.4, -0.75, 180, { stand: 0 }, 3],
    ['hazer', 0, -3.4, 0],
  ] },
  { id: 'production', name: 'Production package', note: 'Humpter B3, retro hexes, hybrids, wash bars, CO2', items: [
    ['b3', 0, -0.4, 0], ['djset', 0, -0.4, 0, { n: 2 }, 0],
    ['hex', -2.1, -2.2, 0], ['hex', -0.7, -2.2, 0], ['hex', 0.7, -2.2, 0], ['hex', 2.1, -2.2, 0],
    ['hybrid', -2.8, -1.2, 0], ['hybrid', -1.4, -1.4, 0], ['hybrid', 1.4, -1.4, 0], ['hybrid', 2.8, -1.2, 0],
    ['wash1915', -4.2, -0.6, 0], ['wash1915', 4.2, -0.6, 0],
    ...[-4.9, -3.5, -2.1, -0.7, 0.7, 2.1, 3.5, 4.9].map((x) => ['washbar', x, -3.4, 0]),
    ['evox12', -3.4, 0.6, 0], ['evox12', 3.4, 0.6, 0],
    ['co2', -2.4, 0.9, 0], ['co2', -1.0, 1.0, 0], ['co2', 1.0, 1.0, 0], ['co2', 2.4, 0.9, 0],
    ['hazer', 0, -3.0, 0],
  ] },
  { id: 'wedding', name: 'Wedding DJ', note: 'Humpter B3 with 50" screen, 2 hybrids on 6.56 ft towers, 2 EVOX 12', items: [
    ['b3s', 0, -0.6, 0], ['djset', 0, -0.6, 0, { n: 2 }, 0],
    ['tower', -1.6, -1.2, 0, { h: 6.56 }], ['tower', 1.6, -1.2, 0, { h: 6.56 }], ['hybrid', -1.6, -1.2, 0, {}, 2], ['hybrid', 1.6, -1.2, 0, {}, 3],
    ['evox12', -2.7, 0, 0], ['evox12', 2.7, 0, 0],
    ...[-4.5, -3, -1.5, 0, 1.5, 3, 4.5].map((x) => ['uplight', x, -3.6, 0]),
  ] },
  { id: 'video', name: 'Video wall', note: '14x7 LED wall, 8 ft towers with hybrids and pars, CO2, uplights', items: [
    ['ledwall', 0, -2.6, 0, { s: '14x7' }],
    ['tower', -2.9, -2.3, 0, { h: 8 }], ['tower', 2.9, -2.3, 0, { h: 8 }], ['hybrid', -2.9, -2.3, 0, {}, 1], ['hybrid', 2.9, -2.3, 0, {}, 2],
    ['tower', -4.3, -1.6, 0, { h: 8 }], ['tower', 4.3, -1.6, 0, { h: 8 }], ['par', -4.3, -1.6, 0, {}, 5], ['par', 4.3, -1.6, 0, {}, 6],
    ['boothW', 0, -0.5, 0], ['djset', 0, -0.5, 0, { n: 2 }, 9],
    ['co2', -1.8, 0.4, 0], ['co2', 1.8, 0.4, 0],
    ...[-5.6, -4.2, 4.2, 5.6].map((x) => ['uplight', x, -3.4, 0]),
    ['hazer', 0, -3.6, 0],
  ] },
  { id: 'clouds', name: 'First dance', note: 'Dancing on the clouds, cold sparks, disco ball, uplights', items: [
    ['nimbus', 0, -1.6, 0], ['spark', -2.2, -0.6, 0], ['spark', 2.2, -0.6, 0], ['spark', -2.2, 2.6, 0], ['spark', 2.2, 2.6, 0],
    ['disco', 0, 1.0, 0, { d: 20 }],
    ...[-5, -3.6, -2.2, -0.8, 0.8, 2.2, 3.6, 5].map((x) => ['uplight', x, -3.6, 0]),
  ] },
];

/* ---------- scene ---------- */
const stageEl = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
stageEl.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050505);
scene.fog = new THREE.FogExp2(0x050505, 0.03);
const pmrem = new THREE.PMREMGenerator(renderer);
const ENV = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = ENV; scene.environmentIntensity = 0.35;

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
camera.position.set(7.5, 5.4, 15);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.4, -1); controls.enableDamping = true; controls.maxPolarAngle = 1.5; controls.minDistance = 3; controls.maxDistance = 22;

const hemi = new THREE.HemisphereLight(0xdfe4ea, 0x0a0a0a, 0.35); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff1e6, 0.8); key.position.set(4, 9, 8); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 30 }); key.shadow.bias = -0.0005;
scene.add(key);
const rim = new THREE.DirectionalLight(0x8fb8ff, 0.25); rim.position.set(-6, 5, -8); scene.add(rim);
const frontWash = new THREE.SpotLight(0xffe2c4, 140, 22, 0.55, 0.7, 2); frontWash.position.set(1.5, 6.8, 7.5); frontWash.target.position.set(0, 1, -2); scene.add(frontWash, frontWash.target);

/* ---------- the room ---------- */
const WALLZ = -4.4;
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.repeat.set(rep[0], rep[1]); return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);
const parquet = canvasTex(1024, 1024, (g, W) => { // oak basket-weave dance floor
  g.fillStyle = '#2a1b10'; g.fillRect(0, 0, W, W); const n = 8, sz = W / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < 4; k++) {
    const v = (i + j) % 2, r = rnd(128, 168), x = v ? i * sz + (k * sz) / 4 : i * sz, y = v ? j * sz : j * sz + (k * sz) / 4, w = v ? sz / 4 - 2 : sz - 2, h = v ? sz - 2 : sz / 4 - 2;
    g.fillStyle = `rgb(${r | 0},${(r * 0.66) | 0},${(r * 0.4) | 0})`; g.fillRect(x + 1, y + 1, w, h);
    g.globalAlpha = 0.18; g.strokeStyle = '#3b2412';
    for (let q = 0; q < 5; q++) { g.beginPath(); if (v) { const gx = x + rnd(3, w - 3); g.moveTo(gx, y); g.bezierCurveTo(gx + rnd(-4, 4), y + h / 3, gx + rnd(-4, 4), y + h / 1.5, gx, y + h); } else { const gy = y + rnd(3, h - 3); g.moveTo(x, gy); g.bezierCurveTo(x + w / 3, gy + rnd(-4, 4), x + w / 1.5, gy + rnd(-4, 4), x + w, gy); } g.stroke(); }
    g.globalAlpha = 1;
  }
}, [2, 2]);
const carpet = canvasTex(512, 512, (g, W) => { // hotel ballroom carpet
  g.fillStyle = '#20151a'; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${rnd(40, 70) | 0},${rnd(25, 40) | 0},${rnd(30, 45) | 0},.5)`; g.fillRect(rnd(0, W), rnd(0, W), 2, 2); }
  g.strokeStyle = 'rgba(150,110,60,.35)'; g.lineWidth = 3;
  for (let k = -W; k < W * 2; k += 128) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + W, W); g.stroke(); g.beginPath(); g.moveTo(k + W, 0); g.lineTo(k, W); g.stroke(); }
  g.fillStyle = 'rgba(170,125,70,.4)';
  for (let x = 0; x <= W; x += 128) for (let y = 64; y <= W; y += 128) { g.beginPath(); g.arc((x + 64) % W, y, 10, 0, 7); g.fill(); }
}, [26, 26]);
const room = { ballroom: new THREE.Group(), dark: new THREE.Group() };
scene.add(room.ballroom, room.dark);
// back wall: pleated velour pipe-and-drape
const drapeGeo = new THREE.PlaneGeometry(26, 8.5, 360, 1);
{ const a = drapeGeo.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i); a.setZ(i, Math.sin(x * 18) * 0.045 + Math.sin(x * 7.3) * 0.02); } drapeGeo.computeVertexNormals(); }
const drape = new THREE.Mesh(drapeGeo, new THREE.MeshPhysicalMaterial({ color: 0x121014, roughness: 0.85, sheen: 1, sheenColor: new THREE.Color(0x4a4048), sheenRoughness: 0.45 }));
drape.position.set(0, 4.25, WALLZ); drape.receiveShadow = true; scene.add(drape);
const glow = new THREE.Mesh(new THREE.PlaneGeometry(24, 9), new THREE.ShaderMaterial({
  uniforms: { uC: { value: new THREE.Color('#E8501E') }, uK: { value: 0.16 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform vec3 uC;uniform float uK;varying vec2 vUv;void main(){float d=distance(vUv,vec2(.5,.15));float a=(1.-smoothstep(0.,.6,d))*uK;gl_FragColor=vec4(uC*a,a);}' }));
glow.position.set(0, 4.5, WALLZ + 0.08); scene.add(glow);
// floors
const DF = 16 * FT, DFZ = 2.65; // 16x16 ft dance floor in front of the stage
function floorPlane(w, d, mat, y) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; return m; }
room.ballroom.add(floorPlane(60, 60, new THREE.MeshStandardMaterial({ map: carpet, roughness: 1 }), 0));
const parquetMat = new THREE.MeshStandardMaterial({ map: parquet, roughness: 0.32, metalness: 0.05, transparent: !LOW, opacity: LOW ? 1 : 0.84 });
const dance = floorPlane(DF, DF, parquetMat, 0.01); dance.position.z = DFZ; room.ballroom.add(dance);
{ const trim = floorPlane(DF + 0.08, DF + 0.08, new THREE.MeshStandardMaterial({ color: 0x8a6a3a, metalness: 0.8, roughness: 0.3 }), 0.003); trim.position.z = DFZ; room.ballroom.add(trim); }
room.dark.add(floorPlane(60, 60, new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.55, metalness: 0.2, transparent: !LOW, opacity: LOW ? 1 : 0.72 }), 0.004));
if (!LOW) { // real reflections of beams, LED walls and gear in the floor
  const tw = Math.min(1024, (innerWidth * Math.min(devicePixelRatio, 1.5)) / 2) | 0;
  const r1 = new Reflector(new THREE.PlaneGeometry(DF, DF), { textureWidth: tw, textureHeight: tw, color: 0x9a9a9a, clipBias: 0.003 });
  r1.rotation.x = -Math.PI / 2; r1.position.set(0, 0.006, DFZ); room.ballroom.add(r1);
  const r2 = new Reflector(new THREE.PlaneGeometry(30, 22), { textureWidth: tw, textureHeight: (tw * 0.75) | 0, color: 0x777777, clipBias: 0.003 });
  r2.rotation.x = -Math.PI / 2; r2.position.set(0, 0.001, 5); room.dark.add(r2);
}
// ballroom walls, ceiling, sconces, chandeliers, tables
const wallMat = new THREE.MeshStandardMaterial({ color: 0x3a312a, roughness: 0.8 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0x4d4238, roughness: 0.6 });
const warm = (k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.42).multiplyScalar(k) });
const sconceMat = warm(3), chandMat = warm(3), downMat = warm(2);
for (const sx of [-1, 1]) {
  const w = new THREE.Mesh(new THREE.PlaneGeometry(24, 7.5), wallMat); w.rotation.y = -sx * Math.PI / 2; w.position.set(sx * 12, 3.75, 7.6); w.receiveShadow = true; room.ballroom.add(w);
  for (let z = -3; z <= 18; z += 3.5) {
    const pil = box(0.12, 7.5, 0.5, trimMat); pil.position.set(sx * 11.94, 0, z); pil.position.y = 3.75; room.ballroom.add(pil);
    const sc = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), sconceMat); sc.position.set(sx * 11.85, 2.6, z + 1.75); room.ballroom.add(sc);
    const wg = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), new THREE.MeshBasicMaterial({ map: washTexture(), color: 0xffb070, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    wg.rotation.y = -sx * Math.PI / 2; wg.position.set(sx * 11.97, 2.55, z + 1.75); wg.userData.sconce = true; room.ballroom.add(wg);
  }
}
const backWall = new THREE.Mesh(new THREE.PlaneGeometry(24, 7.5), wallMat); backWall.position.set(0, 3.75, WALLZ - 0.3); room.ballroom.add(backWall);
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ color: 0x1c1916, roughness: 0.9 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 7.5, 7.6); room.ballroom.add(ceil);
for (let x = -9; x <= 9; x += 3) for (let z = -2; z <= 16; z += 3) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16), downMat); d.rotation.x = Math.PI / 2; d.position.set(x, 7.49, z); room.ballroom.add(d); }
const chandLights = [];
for (const cx of [-4.8, 4.8]) {
  const c = new THREE.Group(); c.position.set(cx, 5.8, 6.5);
  c.add(cyl(0.01, 1.7, M.steel, 0, 0, 0)); c.add(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.02, 8, 48), M.metal).rotateX(Math.PI / 2));
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), chandMat); b.position.set(Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55); c.add(b);
    const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.03), M.mirror); drop.position.set(Math.cos(a + 0.17) * 0.5, -0.25 - (i % 3) * 0.12, Math.sin(a + 0.17) * 0.5); c.add(drop); }
  const pl = new THREE.PointLight(0xffc98a, 6, 14, 2); pl.position.y = -0.2; c.add(pl); chandLights.push(pl);
  room.ballroom.add(c);
}
const linen = new THREE.MeshStandardMaterial({ color: 0xefebe3, roughness: 0.95 });
const gold = new THREE.MeshStandardMaterial({ color: 0xb8975a, metalness: 0.7, roughness: 0.35 });
const tables = [[-8, 2.6], [-8, 6.2], [-5.6, 9], [8, 2.6], [8, 6.2], [6.2, 9.6], [-9.6, 10.2], [9.8, 12.6], [-2.6, 11.4]];
const chairs = []; const candles = [];
for (const [tx, tz] of tables) {
  const t = new THREE.Group(); t.position.set(tx, 0, tz);
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.76, 48, 1, true), linen); cloth.position.y = 0.38; cloth.castShadow = cloth.receiveShadow = true; t.add(cloth);
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.78, 48), linen); top.rotation.x = -Math.PI / 2; top.position.y = 0.761; top.receiveShadow = true; t.add(top);
  t.add(cyl(0.06, 0.32, M.glass, 0, 0.76, 0));
  for (let k = 0; k < 3; k++) { const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08 + k * 0.03, 10), warm(2.4)); cd.position.set(Math.cos(k * 2.1) * 0.2, 0.8 + k * 0.015, Math.sin(k * 2.1) * 0.2); t.add(cd); candles.push(cd); }
  room.ballroom.add(t);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2; chairs.push([tx + Math.cos(a) * 1.08, tz + Math.sin(a) * 1.08, -a + Math.PI / 2]); }
}
{ // chiavari chairs, instanced
  const seat = new THREE.InstancedMesh(new RoundedBoxGeometry(0.42, 0.05, 0.42, 2, 0.01), gold, chairs.length);
  const back = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.46, 0.03), gold, chairs.length);
  const legs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 6), gold, chairs.length * 4);
  const cush = new THREE.InstancedMesh(new RoundedBoxGeometry(0.38, 0.04, 0.38, 2, 0.015), linen, chairs.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  const put = (im, i, x, y, z, ry, lx = 0, lz = 0) => { q.setFromAxisAngle(up, ry); const off = new THREE.Vector3(lx, 0, lz).applyQuaternion(q); m.compose(new THREE.Vector3(x + off.x, y, z + off.z), q, one); im.setMatrixAt(i, m); };
  chairs.forEach(([x, z, ry], i) => {
    put(seat, i, x, 0.45, z, ry); put(cush, i, x, 0.49, z, ry); put(back, i, x, 0.72, z, ry, 0, 0.2);
    [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(([lx, lz], j) => put(legs, i * 4 + j, x, 0.225, z, ry, lx, lz));
  });
  [seat, back, legs, cush].forEach((im) => { im.castShadow = true; room.ballroom.add(im); });
}
let venue = 'ballroom';
function setVenue(v) {
  venue = v; room.ballroom.visible = v === 'ballroom'; room.dark.visible = v === 'dark';
  document.querySelectorAll('#room button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.r === v));
  const rt = $('#roomT'); rt.setAttribute('aria-pressed', v === 'dark'); rt.setAttribute('aria-label', v === 'dark' ? 'Switch to the ballroom' : 'Switch to a dark stage');
  scene.fog.color.set(v === 'ballroom' ? 0x0b0907 : 0x050505); scene.background.copy(scene.fog.color);
  try { localStorage.setItem('evo-stage-room', v); } catch (e) {}
  setShow(show);
}
const grid = new THREE.Group();
const g1 = new THREE.GridHelper(60 * FT, 60, 0x1e1e1e, 0x1e1e1e), g5 = new THREE.GridHelper(60 * FT, 12, 0x3a3a3a, 0x3a3a3a);
[g1, g5].forEach((g) => { g.material.transparent = true; g.material.opacity = 0; g.position.y = 0.002; grid.add(g); });
scene.add(grid);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// Safari (Metal) can turn an edge-case shader value into NaN/Infinity on a single pixel; bloom then
// blurs it across the whole frame and the stage goes black. Scrub those pixels before bloom.
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 vUv;float ok(float v){return (isnan(v)||isinf(v)||!(v>=0.&&v<=64.))?(v>64.?64.:0.):v;}void main(){vec4 c=texture2D(tDiffuse,vUv);gl_FragColor=vec4(ok(c.r),ok(c.g),ok(c.b),ok(c.a));}',
}));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.82); composer.addPass(bloom);
composer.addPass(new OutputPass());
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;

function resize() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h); bloom.resolution.set(w / 2, h / 2);
  camera.aspect = w / h; camera.fov = w / h < 1 ? 54 : w / h < 1.3 ? 50 : 40; camera.updateProjectionMatrix();
}
const ro = new ResizeObserver(resize); ro.observe(stageEl);

/* ---------- items ---------- */
let items = [], uid = 1, selected = null, show = true;
const MOODS = [
  { name: 'Evo Ember', c: ['#E8501E', '#ffb070'] },
  { name: 'Tim\'s card', c: ['#1fb5ff', '#22d3a6', '#ff8a3d'] },
  { name: 'Ice', c: ['#9fe3ff', '#ffffff'] },
  { name: 'Warm white', c: ['#fff0d2'] },
  { name: 'Club', c: ['#ff2d6f', '#2d7bff'] },
];
let mood = MOODS[0];

function measure(g) {
  const b = new THREE.Box3(); g.updateMatrixWorld(true);
  g.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && !o.userData.fx && !isFx(o)) b.expandByObject(o); });
  return b;
}
function isFx(o) { while (o) { if (o.userData && o.userData.fx) return true; o = o.parent; } return false; }

function create(id, o = {}) {
  const d = DEF[id]; const opts = { ...defaults(d), ...o };
  const g = d.build(opts); const b = measure(g); decorate(g, b);
  const it = { uid: uid++, id, d, o: opts, g, x: 0, z: 0, r: 0, on: null, h: b.max.y, box: b };
  g.userData.item = it; scene.add(g); items.push(it);
  return it;
}
function rebuild(it) { // after an option change
  const { g } = it; scene.remove(g); dispose(g);
  const n = it.d.build(it.o); const b = measure(n); decorate(n, b);
  n.userData.item = it; it.g = n; it.h = b.max.y; it.box = b; scene.add(n);
  applyMood(); if (selected === it) outline(it);
}
function decorate(g, b) { // shadows, a soft contact shadow, and a wall wash for uplights
  g.traverse((m) => { if (m.isMesh && !isFx(m) && !m.material.isMeshBasicMaterial) { m.castShadow = true; m.receiveShadow = true; } });
  const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  if (s.x < 3 && s.z < 3) {
    const bl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.7 }));
    bl.rotation.x = -Math.PI / 2; bl.scale.set(s.x * 1.5 + 0.2, s.z * 1.5 + 0.2, 1); bl.position.set(c.x, 0.014, c.z); bl.raycast = noPick; bl.userData.fx = true; bl.renderOrder = 1; g.add(bl); g.userData.blob = bl;
  }
  const f = g.userData.fixture;
  if (f && (f.kind === 'up' || f.kind === 'bar')) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(f.kind === 'bar' ? 3.2 : 1.8, 4).translate(0, 2, 0), new THREE.MeshBasicMaterial({ map: washTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
    w.raycast = noPick; w.userData.fx = true; g.add(w); f.wash = w;
  }
}
function dispose(g) { g.traverse((o) => { if (o.geometry && o.geometry !== UNIT_CYL) o.geometry.dispose(); }); }
function remove(it) {
  items.filter((c) => c.on === it).forEach((c) => { c.on = it.on; });
  scene.remove(it.g); dispose(it.g); items = items.filter((i) => i !== it);
  if (selected === it) select(null);
}
function topOf(it) { return baseY(it) + it.h; }
function baseY(it, seen = 0) { return it.on && seen < 20 ? baseY(it.on, seen + 1) + it.on.h : 0; }
function descendants(it) { const out = new Set([it]); let grew = true; while (grew) { grew = false; for (const c of items) if (c.on && out.has(c.on) && !out.has(c)) { out.add(c); grew = true; } } return out; }
function place() {
  for (const it of items) {
    it.g.position.set(it.x, baseY(it), it.z); it.g.rotation.y = (it.r * Math.PI) / 180;
    if (it.g.userData.blob) it.g.userData.blob.visible = !it.on;
    const f = it.g.userData.fixture;
    if (f && f.wash) { // throw the wash onto the back drape when the light sits near it
      const dist = it.z - WALLZ, a = (-it.r * Math.PI) / 180, dz = WALLZ + 0.06 - it.z;
      f.wash.position.set(dz * Math.sin(a), -baseY(it), dz * Math.cos(a)); f.wash.rotation.y = a;
      f.washK = dist > 0 && dist < 2.2 ? 1 - dist / 2.2 : 0;
    }
  }
}
function canCarry(sup, it) { const c = sup.d.carries; return c === '*' ? it.d.tag !== 'deck' : !!(c && c.includes(it.d.tag)); }
function inside(sup, x, z) {
  const a = (-sup.r * Math.PI) / 180, dx = x - sup.x, dz = z - sup.z;
  const lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a), b = sup.box, pad = sup.d.centers ? 0.15 : 0;
  return lx >= b.min.x - pad && lx <= b.max.x + pad && lz >= b.min.z - pad && lz <= b.max.z + pad;
}
function findSupport(it, x, z) {
  const skip = descendants(it); let best = null, bt = -1;
  for (const s of items) { if (skip.has(s) || !canCarry(s, it) || !inside(s, x, z)) continue; if (s.d.centers && items.some((c) => c.on === s && !skip.has(c))) continue; const t = topOf(s); if (t > bt) { bt = t; best = s; } }
  // stacking: if the best support already carries something of ours, climb to the top of that stack
  return best;
}
function settle(it) { // pick support at current x,z and snap onto it
  const s = findSupport(it, it.x, it.z); it.on = s;
  if (s && s.d.centers) { it.x = s.x; it.z = s.z; if (['array', 'sub', 'dj', 'speaker'].includes(it.d.tag)) it.r = s.r; }
}

/* ---------- state, undo, persistence ---------- */
const KEY = 'evo-stage-v1';
function serialize() { return JSON.stringify(items.map((it) => ({ t: it.id, x: +it.x.toFixed(3), z: +it.z.toFixed(3), r: it.r, o: it.o, on: it.on ? items.indexOf(it.on) : -1 }))); }
function load(json) {
  items.slice().forEach((it) => { scene.remove(it.g); dispose(it.g); }); items = []; select(null);
  let arr = []; try { arr = JSON.parse(json) || []; } catch (e) { arr = []; }
  const made = arr.filter((s) => DEF[s.t]).map((s) => { const it = create(s.t, s.o); Object.assign(it, { x: s.x, z: s.z, r: s.r || 0 }); return [it, s.on]; });
  made.forEach(([it, on]) => { it.on = on >= 0 && made[on] ? made[on][0] : null; });
  place(); applyMood(); refresh();
}
const hist = []; let lastSaved = '';
function commit() {
  const s = serialize(); if (s === lastSaved) return;
  hist.push(lastSaved); if (hist.length > 80) hist.shift(); lastSaved = s;
  try { localStorage.setItem(KEY, s); } catch (e) { /* private mode */ }
  $('#undo').disabled = !hist.length; refresh();
}
function undo() { if (!hist.length) return; const s = hist.pop(); lastSaved = s; load(s || '[]'); try { localStorage.setItem(KEY, lastSaved); } catch (e) {} $('#undo').disabled = !hist.length; }
function loadPreset(p) {
  items.slice().forEach((it) => { scene.remove(it.g); dispose(it.g); }); items = []; select(null);
  const made = p.items.map(([id, x, z, r, o]) => { const it = create(id, o || {}); Object.assign(it, { x, z, r: r || 0 }); return it; });
  p.items.forEach((row, i) => { if (row[5] != null) made[i].on = made[row[5]]; });
  place(); applyMood(); commit(); flyTo('front');
  hint(p.name + ': ' + p.note);
}

/* ---------- selection + inspector ---------- */
let outlineObj = null;
function outline(it) {
  if (outlineObj) { outlineObj.parent && outlineObj.parent.remove(outlineObj); outlineObj = null; }
  if (!it) return;
  const b = it.box, s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  outlineObj = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(s.x + 0.06, s.y + 0.06, s.z + 0.06)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }));
  outlineObj.position.copy(c); outlineObj.renderOrder = 10; outlineObj.raycast = noPick; outlineObj.userData.fx = true; it.g.add(outlineObj);
}
const fmt = (m) => { const i = Math.round(m / IN); return i >= 24 ? `${Math.floor(i / 12)}'${i % 12 ? ` ${i % 12}"` : ''}` : `${i}"`; };
function select(it) {
  selected = it; outline(it);
  const el = $('#sel');
  if (!it) { el.classList.remove('on'); el.innerHTML = ''; return; }
  const s = it.box.getSize(new THREE.Vector3());
  const opts = Object.entries(it.d.opts || {}).map(([k, v]) => `<div class="opts" role="group" aria-label="${v.label}"><label>${v.label}</label>${v.choices.map(([val, lab]) => `<button class="chip" data-k="${k}" data-v="${val}" aria-pressed="${it.o[k] === val}">${lab}</button>`).join('')}</div>`).join('');
  const where = it.on ? `Mounted on ${it.on.d.name}` : 'On the floor';
  const ar = (c, l, d) => `<button class="${c}" data-m="${c}" aria-label="${l}" title="${l}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></button>`;
  el.innerHTML = `<div class="top">${it.d.photo ? `<img alt="" src="${ASSET}gear/${it.d.photo}.webp">` : `<img alt="" src="${thumbs[it.id] || ''}">`}<div><h3>${it.d.name}</h3><div class="dims">${fmt(s.x)} wide, ${fmt(s.y)} tall · ${where}</div></div><button class="x" data-a="done" aria-label="Done">&times;</button></div>${opts}
  <div class="mv"><div class="arrows" role="group" aria-label="Move">${ar('up', 'Move away from me', 'M12 19V5M5 12l7-7 7 7')}${ar('lf', 'Move left', 'M19 12H5M12 5l-7 7 7 7')}${ar('dn', 'Move toward me', 'M12 5v14M5 12l7 7 7-7')}${ar('rt', 'Move right', 'M5 12h14M12 5l7 7-7 7')}</div>
  <div class="acts"><button data-a="rot">Turn</button><button data-a="dup">Copy</button><button data-a="del" class="del">Remove</button><button data-a="done" class="ok">Done</button></div></div>`;
  el.classList.add('on');
}
$('#sel').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !selected) return;
  if (b.dataset.m) { nudge(b.dataset.m); return; }
  if (b.dataset.k) { const ch = selected.d.opts[b.dataset.k].choices.find((c) => String(c[0]) === b.dataset.v); selected.o[b.dataset.k] = ch[0]; rebuild(selected); place(); commit(); select(selected); return; }
  act(b.dataset.a);
});
function nudge(dir) { // move one foot, relative to where the camera is looking
  const it = selected; if (!it) return;
  const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
  const fwd = Math.abs(f.x) > Math.abs(f.z) ? V(Math.sign(f.x), 0, 0) : V(0, 0, Math.sign(f.z));
  const right = V(-fwd.z, 0, fwd.x);
  const v = { up: fwd, dn: fwd.clone().negate(), rt: right, lf: right.clone().negate() }[dir].multiplyScalar(FT);
  const kids = [...descendants(it)];
  it.on = null; kids.forEach((c) => { c.x += v.x; c.z += v.z; }); settle(it);
  kids.forEach((c) => { if (c !== it && c.on === it) { c.x = it.x; c.z = it.z; } });
  place(); commit(); select(it);
}
function act(a) {
  const it = selected; if (!it) return;
  if (a === 'done') { select(null); return; }
  if (a === 'rot') { // turn 45 degrees; anything standing on it turns with it and stays on top
    const th = Math.PI / 4, cs = Math.cos(th), sn = Math.sin(th);
    for (const c of descendants(it)) {
      c.r = (c.r + 45) % 360;
      if (c !== it) { const dx = c.x - it.x, dz = c.z - it.z; c.x = it.x + dx * cs + dz * sn; c.z = it.z - dx * sn + dz * cs; }
    }
    place(); commit(); select(it);
  }
  if (a === 'del') { remove(it); place(); commit(); }
  if (a === 'dup') { const n = create(it.id, { ...it.o }); n.r = it.r; const [x, z] = freeSpot(it.x + 0.8, it.z); n.x = x; n.z = z; settle(n); place(); applyMood(); commit(); select(n); }
}

/* ---------- catalog UI ---------- */
const thumbs = {};
let cat = 'sound';
const WORDS = { sound: 'speaker speakers audio sound music bass sub loud', lighting: 'light lights lighting lamp colour color beam', staging: 'stage truss tower deck riser platform', visuals: 'video screen tv led wall display', dj: 'dj booth table decks turntable music', fx: 'effects effect sparks smoke fog haze co2 cloud disco photo' };
function renderCats() {
  const q = ($('#q').value || '').trim().toLowerCase();
  $('#cats').innerHTML = CATS.map(([k, l]) => `<button class="chip" data-c="${k}" aria-pressed="${!q && k === cat}">${l}</button>`).join('');
  const hit = (d, extra) => q.split(/\s+/).every((w) => (d.name + ' ' + d.sub + (extra ? ' ' + WORDS[d.cat] : '')).toLowerCase().includes(w));
  let list = q ? C.filter((d) => hit(d, false)) : C.filter((d) => d.cat === cat);
  if (q && !list.length) list = C.filter((d) => hit(d, true));
  $('#items').innerHTML = list.length ? list.map((d) => `<button class="it" data-id="${d.id}"><img alt="" src="${thumbs[d.id] || ''}"><span><b>${d.name}</b><small>${d.sub}</small></span><span class="add" aria-hidden="true">Add</span></button>`).join('')
    : '<p class="none">Nothing matches that. Try "speaker", "light" or "sparks".</p>';
}
$('#cats').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { cat = b.dataset.c; $('#q').value = ''; renderCats(); } });
$('#q').addEventListener('input', renderCats);
$('#items').addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]'); if (!b) return;
  const it = create(b.dataset.id); const [x, z] = freeSpot(0, 1.2); it.x = x; it.z = z; settle(it); place(); applyMood(); commit(); select(it);
  hint(it.on ? `Added on top of the ${it.on.d.name}.` : 'Added. Drag it, or use the arrow buttons to move it.');
  if (PHONE.matches) sheet(false);
});
function freeSpot(x0, z0) {
  for (let r = 0; r < 12; r++) for (let a = 0; a < Math.max(1, r * 6); a++) {
    const x = x0 + Math.cos((a / Math.max(1, r * 6)) * 6.283) * r * 0.7, z = z0 + Math.sin((a / Math.max(1, r * 6)) * 6.283) * r * 0.7;
    if (!items.some((it) => !it.on && Math.hypot(it.x - x, it.z - z) < 0.75)) return [snap(x), snap(z)];
  }
  return [x0, z0];
}
const SNAP = 0.5 * FT; const snap = (v) => Math.round(v / SNAP) * SNAP;

// Lets the loading screen paint between chunks of work (the timer covers background tabs, where frames pause).
const breathe = () => new Promise((ok) => { requestAnimationFrame(() => setTimeout(ok)); setTimeout(ok, 80); });
async function renderThumbs(progress) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(128, 128); r.toneMapping = THREE.ACESFilmicToneMapping;
  const s = new THREE.Scene(); s.environment = ENV; s.environmentIntensity = 0.9;
  s.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.6)); const dl = new THREE.DirectionalLight(0xffffff, 2); dl.position.set(3, 5, 4); s.add(dl);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.01, 100);
  let last = performance.now();
  for (const [i, d] of C.entries()) {
    if (performance.now() - last > 40) { progress(i / C.length); await breathe(); last = performance.now(); }
    const g = d.build(defaults(d)); g.traverse((o) => { if (isFx(o)) o.visible = false; });
    if (d.id === 'disco') g.children[1].visible = false;
    const b = measure(g); if (d.id === 'disco') b.min.y = 3.1, b.max.y = 4.1;
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()), rad = sz.length() / 2;
    s.add(g); cam.position.copy(c).add(new THREE.Vector3(0.9, 0.55, 1.5).normalize().multiplyScalar(rad / Math.sin(0.25) * 0.95)); cam.lookAt(c);
    r.render(s, cam); thumbs[d.id] = r.domElement.toDataURL('image/png'); s.remove(g); dispose(g);
  }
  r.dispose(); r.forceContextLoss();
}

/* ---------- summary ---------- */
let groups = []; // [{ key, d, o, label, list: [items] }] for the package list
const ICON = { minus: 'M5 12h14', plus: 'M12 5v14M5 12h14', bin: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3' };
const ico = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[k]}"/></svg>`;
function refresh() {
  const m = new Map();
  for (const it of items) { const k = it.id + '|' + JSON.stringify(it.o); if (!m.has(k)) m.set(k, { key: k, d: it.d, o: it.o, label: optLabel(it.d, it.o), list: [] }); m.get(k).list.push(it); }
  groups = [...m.values()].sort((a, b) => b.list.length - a.list.length || a.d.name.localeCompare(b.d.name));
  const rows = groups.map((g) => [g.d.name + '|' + g.label, g.list.length]);
  $('#list').innerHTML = (groups.length ? groups.map((g, i) => `<div class="row" data-g="${i}"><button class="who" data-a="show" aria-label="Show ${g.d.name} on the stage"><img alt="" src="${thumbs[g.d.id] || ''}"><span><b>${g.d.name}</b>${g.label ? `<small>${g.label}</small>` : ''}<u>Show on stage</u></span></button>
    <div class="qty"><button data-a="less" aria-label="One less">${ico('minus')}</button><output aria-label="How many">${g.list.length}</output><button data-a="more" aria-label="One more">${ico('plus')}</button><button data-a="drop" class="del" aria-label="Remove all ${g.d.name}">${ico('bin')}</button></div></div>`).join('')
    : '<p class="empty">Your stage is empty. Pick a look, or add gear.</p>') + '<button class="more" data-a="add">+ Add more gear</button>';
  $('#tabn').textContent = items.length ? `(${items.length})` : '';
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = 0;
  for (const it of items) {
    if (it.id === 'disco') continue;
    const b = it.box.clone().applyMatrix4(new THREE.Matrix4().makeRotationY((it.r * Math.PI) / 180));
    minX = Math.min(minX, it.x + b.min.x); maxX = Math.max(maxX, it.x + b.max.x); minZ = Math.min(minZ, it.z + b.min.z); maxZ = Math.max(maxZ, it.z + b.max.z); maxY = Math.max(maxY, topOf(it));
  }
  const ok = isFinite(minX), w = ok ? Math.ceil((maxX - minX) / FT) : 0, dd = ok ? Math.ceil((maxZ - minZ) / FT) : 0, hh = Math.ceil(maxY / FT);
  $('#stats').innerHTML = `<div><b>${items.length}</b><small>pieces</small></div><div><b>${w}x${dd} ft</b><small>footprint</small></div><div><b>${hh} ft</b><small>tallest point</small></div>`;
  summaryText = rows.length ? 'Stage builder setup:\n' + rows.map(([k, n]) => { const [name, o] = k.split('|'); return `- ${n} x ${name}${o ? ` (${o})` : ''}`; }).join('\n') + `\nFootprint about ${w} ft wide x ${dd} ft deep, tallest point ${hh} ft.` : '';
}
let summaryText = '';
function focusOn(it) { // swing the camera to an item, keeping the current viewing angle
  const t = V(it.x, baseY(it) + it.h / 2, it.z), off = camera.position.clone().sub(controls.target);
  off.setLength(THREE.MathUtils.clamp(Math.max(it.box.getSize(new THREE.Vector3()).length() * 2.6, 3.2), controls.minDistance, controls.maxDistance));
  fly = { p0: camera.position.clone(), t0: controls.target.clone(), p: t.clone().add(off), t, s: performance.now() };
}
$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  if (b.dataset.a === 'add') { paneOn = 'gear'; showPane('gear'); return; }
  const g = groups[+b.closest('[data-g]').dataset.g]; if (!g) return;
  const last = g.list.filter((it) => !items.some((c) => c.on === it)).pop() || g.list[g.list.length - 1];
  if (b.dataset.a === 'show') { select(last); focusOn(last); if (PHONE.matches) sheet(false); return; }
  if (b.dataset.a === 'more') { const n = create(g.d.id, JSON.parse(JSON.stringify(g.o))); n.r = last.r; const [x, z] = freeSpot(last.x + 0.8, last.z); n.x = x; n.z = z; settle(n); place(); applyMood(); commit(); hint(`Added another ${g.d.name}.`); }
  if (b.dataset.a === 'less') { remove(last); place(); commit(); hint(`Removed one ${g.d.name}. Undo brings it back.`); }
  if (b.dataset.a === 'drop') { g.list.slice().forEach(remove); place(); commit(); hint(`Removed every ${g.d.name}. Undo brings them back.`); }
});

/* ---------- pointer: pick and drag ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
let drag = null;
function setNdc(e) { const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); }
function pick() {
  const hits = ray.intersectObjects(items.map((i) => i.g), true);
  for (const h of hits) { let o = h.object; if (isFx(o)) continue; while (o && !o.userData.item) o = o.parent; if (o) return [o.userData.item, h.point]; }
  // Truss towers, stands and other thin gear are mostly air, so a finger misses the tubes.
  // Fall back to each piece's outline box, and take the nearest one the ray passes through.
  let best = null, bd = Infinity;
  for (const it of items) {
    PICKBOX.copy(it.box).expandByScalar(0.06).applyMatrix4(it.g.matrixWorld);
    if (ray.ray.intersectBox(PICKBOX, PICKPT)) { const d = PICKPT.distanceTo(ray.ray.origin); if (d < bd) { bd = d; best = [it, PICKPT.clone()]; } }
  }
  return best;
}
const PICKBOX = new THREE.Box3(), PICKPT = new THREE.Vector3();
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button > 0) return; setNdc(e); const p = pick();
  if (!p) { select(null); return; }
  const [it, pt] = p; select(it);
  plane.constant = -pt.y; ray.ray.intersectPlane(plane, hitP);
  drag = { it, ox: it.x - hitP.x, oz: it.z - hitP.z, moved: false, id: e.pointerId, kids: [...descendants(it)].filter((c) => c !== it).map((c) => [c, c.x - it.x, c.z - it.z]) };
  controls.enabled = false; renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener('pointermove', (e) => {
  setNdc(e);
  if (!drag) { renderer.domElement.style.cursor = pick() ? 'grab' : 'default'; return; }
  if (!ray.ray.intersectPlane(plane, hitP)) return;
  const it = drag.it; it.x = snap(hitP.x + drag.ox); it.z = snap(hitP.z + drag.oz); drag.moved = true;
  settle(it);
  for (const [c, dx, dz] of drag.kids) { if (c.on === it || descendants(it).has(c)) { c.x = it.x + dx; c.z = it.z + dz; } }
  place(); renderer.domElement.style.cursor = 'grabbing';
});
function endDrag() {
  if (!drag) return; const moved = drag.moved; drag = null; controls.enabled = true;
  if (moved) { commit(); select(selected); }
}
renderer.domElement.addEventListener('pointerup', endDrag);
renderer.domElement.addEventListener('pointercancel', endDrag);
addEventListener('keydown', (e) => {
  if (e.target.closest('input,textarea,select,dialog')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (!selected) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); act('del'); }
  else if (e.key.toLowerCase() === 'r') act('rot');
  else if (e.key.toLowerCase() === 'd' && !e.metaKey && !e.ctrlKey) act('dup');
  else if (e.key === 'Escape') select(null);
});

/* ---------- camera views ---------- */
const VIEWS = { front: [[4.6, 3.5, 11.6], [0, 1.6, -1.4]], audience: [[0, 1.7, 10], [0, 2.2, -2]], top: [[0, 17, 0.6], [0, 0, -0.6]], side: [[13, 3.5, 1.5], [0, 1.5, -1]] };
let fly = null;
function flyTo(k) { const [p, t] = VIEWS[k]; fly = { p0: camera.position.clone(), t0: controls.target.clone(), p: V(...p), t: V(...t), s: performance.now() }; if (REDUCED) { camera.position.copy(fly.p); controls.target.copy(fly.t); fly = null; } }
function orbit(dAz, k) {
  const off = camera.position.clone().sub(controls.target); off.applyAxisAngle(V(0, 1, 0), dAz);
  const len = THREE.MathUtils.clamp(off.length() * k, controls.minDistance, controls.maxDistance); off.setLength(len);
  fly = { p0: camera.position.clone(), t0: controls.target.clone(), p: controls.target.clone().add(off), t: controls.target.clone(), s: performance.now() };
}
$('#pad').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c;
  if (c === 'left') orbit(-0.6, 1); else if (c === 'right') orbit(0.6, 1); else if (c === 'in') orbit(0, 0.72); else if (c === 'out') orbit(0, 1.35); else flyTo(c === 'home' ? 'front' : 'top'); });
$('#views').innerHTML = [['front', 'Overview'], ['audience', 'Crowd view'], ['top', 'Floor plan'], ['side', 'From the side']].map(([k, l]) => `<button class="chip" data-v="${k}">${l}</button>`).join('');
$('#views').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) flyTo(b.dataset.v); });

/* ---------- show mode + colour ---------- */
function applyMood() {
  let i = 0;
  for (const it of items) {
    const f = it.g.userData.fixture; if (!f) continue;
    const col = new THREE.Color(f.warm ? '#ffb347' : mood.c[i++ % mood.c.length]);
    f.lenses.forEach((m) => m.color.copy(col).multiplyScalar(show ? 3 : 2.4));
    f.beams.forEach((b) => { b.material.uniforms.uColor.value.copy(col); b.visible = true; });
    if (f.mats) f.mats.forEach((m) => { m.color.set(mood.c[0]); m.visible = true; });
    if (f.scrim) f.scrim.emissive.copy(col).multiplyScalar(show ? 0.35 : 0.25);
    if (f.panel) f.panel.color.copy(col).multiplyScalar(show ? 0.9 : 0.6);
    if (f.wash) { f.wash.material.color.copy(col); f.wash.visible = f.washK > 0; f.wash.material.opacity = 0.85 * (f.washK || 0); }
  }
  glow.material.uniforms.uC.value.set(mood.c[0]);
}
function setShow(on) {
  show = on; document.querySelectorAll('#lights button').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.l === 'show') === on));
  const lt = $('#lightT'); lt.setAttribute('aria-pressed', !on); lt.setAttribute('aria-label', on ? 'Turn the room lights up' : 'Back to show lights');
  const ball = venue === 'ballroom';
  hemi.intensity = on ? (ball ? 0.22 : 0.35) : 1.3; key.intensity = on ? 0.6 : 2.0; scene.environmentIntensity = on ? 0.3 : 0.75; glow.visible = on;
  chandLights.forEach((l) => { l.intensity = on ? 1.2 : 9; }); chandMat.color.setRGB(1, 0.72, 0.42).multiplyScalar(on ? 1.2 : 3.5);
  downMat.color.setRGB(1, 0.72, 0.42).multiplyScalar(on ? 0.25 : 2.5); sconceMat.color.setRGB(1, 0.72, 0.42).multiplyScalar(on ? 1.5 : 3);
  room.ballroom.traverse((o) => { if (o.userData.sconce) o.material.opacity = on ? 0.3 : 0.55; });
  frontWash.intensity = on ? 110 : 40; bloom.strength = on ? 0.85 : 0.25; bloom.threshold = on ? 0.82 : 0.97;
  scene.fog.density = on ? 0.028 : 0.012; applyMood();
}
$('#lights').addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (b) setShow(b.dataset.l === 'show'); });
$('#room').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) setVenue(b.dataset.r); });
$('#moods').innerHTML = MOODS.map((m, i) => `<button class="sw" title="${m.name}" aria-label="${m.name}" aria-pressed="${i === 0}" style="background:linear-gradient(135deg,${m.c.join(',')})" data-m="${i}"></button>`).join('');
function setMood(i) {
  mood = MOODS[i]; document.querySelectorAll('.sw').forEach((s) => s.setAttribute('aria-pressed', +s.dataset.m === i));
  $('#moodT i').style.background = `linear-gradient(135deg,${mood.c.join(',')})`; $('#moodT').setAttribute('aria-label', `Light colour: ${mood.name}. Tap for the next colour`);
  if (!show) setShow(true); applyMood();
}
$('#moods').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) setMood(+b.dataset.m); });
$('#moodT').addEventListener('click', () => { setMood((MOODS.indexOf(mood) + 1) % MOODS.length); hint('Light colour: ' + mood.name); });
setMood(0);
$('#help').addEventListener('click', () => $('#coach').showModal());
$('#coachgo').addEventListener('click', () => $('#coach').close());
$('#coach').addEventListener('close', () => { try { localStorage.setItem('evo-stage-coach', '1'); } catch (e) {} });
$('#undo').addEventListener('click', undo);
$('#clear').addEventListener('click', () => { items.slice().forEach(remove); place(); commit(); hint('Stage cleared. Press undo to bring it back.'); });
const LOOK_ICON = { main: 'tower', production: 'hex', wedding: 'b3s', video: 'ledwall', clouds: 'spark' };
let lookOn = null;
function renderLooks() { $('#presets').innerHTML = PRESETS.map((p, i) => `<button class="look" data-p="${i}" aria-pressed="${lookOn === i}"><img alt="" src="${thumbs[LOOK_ICON[p.id]] || ''}"><span><b>${p.name}</b><small>${p.note}</small></span></button>`).join(''); }
$('#presets').addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (!b) return; lookOn = +b.dataset.p; loadPreset(PRESETS[lookOn]); renderLooks(); if (PHONE.matches) sheet(false); });
function showPane(k) {
  document.querySelectorAll('.step').forEach((b) => b.setAttribute('aria-pressed', b.dataset.s === k));
  document.querySelectorAll('#tabs .chip').forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === k));
  $('#pane-looks').classList.toggle('off', k !== 'looks'); $('#pane-gear').classList.toggle('off', k !== 'gear');
  $('#left').classList.toggle('off', k === 'setup'); $('#setup').classList.toggle('off', k !== 'setup');
}
// Phones: the panels open as a sheet over the venue. Tapping the open tab again, or "Show the stage", closes it.
const PHONE = matchMedia('(max-width:860px)');
let paneOn = 'looks';
function sheet(open) { document.documentElement.classList.toggle('sheet', open); resize(); }
document.querySelector('.steps').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (b) showPane(b.dataset.s); });
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-t]'); if (!b) return;
  const open = document.documentElement.classList.contains('sheet');
  if (open && paneOn === b.dataset.t) return sheet(false);
  paneOn = b.dataset.t; showPane(paneOn); sheet(true);
});
let dragged = false;
document.querySelectorAll('.shut').forEach((b) => b.addEventListener('click', () => { if (dragged) { dragged = false; return; } sheet(false); }));
$('#scrim').addEventListener('click', () => sheet(false)); // tap the stage above the panel to close it
// Swipe the panel down by its handle (or its heading) to close it; a short drag springs back.
document.querySelectorAll('#left, #setup').forEach((panel) => {
  let y0 = null, dy = 0;
  panel.addEventListener('pointerdown', (e) => {
    if (!PHONE.matches || !e.target.closest('.shut, .ph') || e.target.closest('button:not(.shut), input, a')) return;
    y0 = e.clientY; dy = 0; dragged = false; panel.classList.add('drag'); panel.classList.remove('back'); try { panel.setPointerCapture(e.pointerId); } catch (err) {}
  });
  panel.addEventListener('pointermove', (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); panel.style.transform = `translateY(${dy}px)`; });
  const end = () => {
    if (y0 == null) return; y0 = null; panel.classList.remove('drag');
    if (dy > 70) { panel.style.transform = ''; sheet(false); return; }
    panel.classList.add('back'); panel.style.transform = ''; dragged = dy > 4;
  };
  panel.addEventListener('pointerup', end); panel.addEventListener('pointercancel', end);
});
$('#roomT').addEventListener('click', () => { setVenue(venue === 'ballroom' ? 'dark' : 'ballroom'); hint(venue === 'ballroom' ? 'Ballroom' : 'Dark stage'); });
$('#lightT').addEventListener('click', () => { setShow(!show); hint(show ? 'Show lights' : 'Room lights up'); });
if (PHONE.matches) $('#setup').classList.add('off');
PHONE.addEventListener('change', (e) => { sheet(false); if (!e.matches) { $('#setup').classList.remove('off'); $('#left').classList.remove('off'); } else showPane(paneOn); });
let hintT;
function hint(t) { const h = $('#hint'); h.textContent = t; h.style.opacity = 1; clearTimeout(hintT); hintT = setTimeout(() => { h.style.opacity = 0; }, 5000); }

/* ---------- send my setup -> Stagera's Rental Request form ---------- */
// Stagera can't be prefilled from a link, so the gear list is copied for the customer to paste into "Gear you need".
// Same URL as STAGERA.rentals in assets/evo-fx.js.
const STAGERA_FORM = 'https://app.stagera.ai/form/rental-request-7vp1x6';
const sdlg = $('#sdlg'), sbody = $('#sbody'), scrop = $('#scrop');
let sframe = null, swait = 0;
async function copyList() {
  const text = summaryText; $('#glist').textContent = text;
  document.querySelector('.paste button').hidden = $('#gl').hidden = !text;
  if (!text) { $('#pt').textContent = 'Your stage is empty'; $('#ps').textContent = 'Tell us what you need in the form and we\'ll help you choose.'; return; }
  let ok = true; try { await navigator.clipboard.writeText(text); } catch (e) { ok = false; }
  $('#pt').textContent = ok ? 'Your gear list is copied' : 'Copy your gear list';
  $('#ps').textContent = ok ? 'Paste it in the \u201cGear you need\u201d box.' : 'Select the list below and copy it, then paste it in \u201cGear you need\u201d.';
  $('#pcopy').textContent = ok ? 'Copy Again' : 'Try Copying'; if (!ok) $('#gl').open = true;
}
function emailInstead() { clearTimeout(swait); sdlg.close(); openEmail(); }
function openStagera() {
  if (sdlg.classList.contains('sent')) { sframe.remove(); sframe = null; sdlg.classList.remove('sent'); $('#sdlgh').textContent = 'Get a price for this setup'; }
  if (!sframe) {
    sbody.classList.remove('on'); scrop.classList.remove('is-form');
    formH = 0; clearTimeout(probe); probe = 0; scrop.style.minHeight = '';
    sframe = document.createElement('iframe'); sframe.scrolling = 'no'; sframe.title = 'Rental request form'; sframe.src = STAGERA_FORM; scrop.append(sframe);
  }
  if (!sbody.classList.contains('on')) {
    // Stagera down or blocked: fall back to our own form, which emails the setup.
    clearTimeout(swait); swait = setTimeout(() => { sframe.remove(); sframe = null; if (sdlg.open) emailInstead(); }, 12000);
  }
  copyList(); sdlg.showModal(); sdlg.scrollTop = 0;
}
// Stagera posts its page height when the form renders, changes or is sent. That height is never less than the
// iframe's own, and the "thank you" screen always fills the iframe, so on its own it can't tell us the form was sent.
// Two steps do: keep the iframe 8px short of the form (it only cuts blank footer), and when a height at or under the
// iframe's comes in, shrink the iframe. The thank-you screen shrinks with it and reports again; a form doesn't.
let formH = 0, probe = 0;
const PROBE_H = 480, fit = (h) => { sframe.style.height = h + 'px'; };
window.addEventListener('message', (e) => {
  const d = e.data;
  if (!sframe || e.source !== sframe.contentWindow || e.origin !== new URL(STAGERA_FORM).origin || !d || d.type !== 'stagera-form-height' || !(d.height > 0)) return;
  if (sdlg.classList.contains('sent')) return;
  const h = Math.min(Math.ceil(d.height), 6000);
  if (probe) {
    clearTimeout(probe); probe = 0;
    if (h > PROBE_H + 20) { formH = h; fit(h - 8); scrop.style.minHeight = ''; return; } // still the form, now shorter
    $('#sdlgh').textContent = 'Your request is in';
    scrop.classList.remove('is-form'); scrop.style.minHeight = ''; sdlg.classList.add('sent'); sdlg.scrollTop = 0;
    if (window.evoTrack) window.evoTrack('stagera_form_sent', 'stage-builder'); return;
  }
  if (formH && h <= formH - 8) {
    scrop.style.minHeight = scrop.offsetHeight + 'px'; fit(PROBE_H);
    probe = setTimeout(() => { probe = 0; fit(formH - 8); scrop.style.minHeight = ''; }, 400); return;
  }
  if (h < 700 && !formH) return; // still loading
  clearTimeout(swait); sbody.classList.add('on'); scrop.classList.add('is-form'); formH = h; fit(h - 8);
});
$('#quote').addEventListener('click', () => { if (window.evoTrack) window.evoTrack('quote_click', 'stage-builder'); openStagera(); });
$('#pcopy').addEventListener('click', copyList);
$('#sclose').addEventListener('click', () => sdlg.close());
sdlg.addEventListener('close', () => clearTimeout(swait));
$('#salt').addEventListener('click', emailInstead);

/* ---------- backup quote form -> /api/inquiry (email) ---------- */
const dlg = $('#dlg'), form = $('#qform'), qmsg = $('#qmsg');
let subId = null, opened = 0;
function openEmail() {
  form.notes.value = summaryText || 'I\'d like help choosing a setup.';
  subId = subId || (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
  opened = Date.now(); qmsg.className = 'msg'; dlg.showModal();
}
$('#qclose').addEventListener('click', () => dlg.close());
$('#qcopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(form.notes.value); qmsg.textContent = 'Copied. Paste it into a text or email to Evo.'; }
  catch (e) { form.notes.select(); qmsg.textContent = 'Select the list above and copy it.'; }
  qmsg.className = 'msg on';
});
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  form.querySelectorAll('.err').forEach((s) => { s.textContent = ''; });
  const F = ['name', 'email', 'phone', 'company', 'event_type', 'event_name', 'start_date', 'end_date', 'start_time', 'end_time', 'venue', 'venue_address', 'guests', 'budget', 'notes', 'website'];
  const data = {}; F.forEach((k) => { const el = form.elements.namedItem(k); data[k] = el ? String(el.value || '') : ''; });
  data.submission_id = subId; data.elapsed_ms = Date.now() - opened; data.source = 'stage-builder';
  const btn = $('#qsend'); btn.disabled = true; btn.textContent = 'Sending...';
  try {
    const res = await fetch('/api/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    const j = await res.json().catch(() => ({}));
    if (res.ok && j.ok) { if (window.evoTrack && !data.website) window.evoTrack('generate_lead', data.source); qmsg.textContent = 'Sent. Evo has your setup and will be in touch soon.'; qmsg.className = 'msg on'; subId = null; btn.textContent = 'Sent'; return; }
    const errs = j.errors || {};
    Object.entries(errs).forEach(([k, v]) => { const s = form.querySelector(`[data-e="${k}"]`); if (s) s.textContent = v; });
    qmsg.textContent = j.message || 'That didn\'t go through. Call or text (201) 913-9558, or copy your setup list.';
  } catch (err) {
    qmsg.textContent = 'This preview can\'t send yet. On the live site this goes straight to Evo. Copy your setup list for now.';
  }
  qmsg.className = 'msg on'; btn.disabled = false; btn.textContent = 'Send to Evo';
});

/* ---------- animate ---------- */
const t0 = performance.now(); let frame = 0;
function tick() {
  const t = (performance.now() - t0) / 1000; TIME.value = t;
  if (fly) { const k = Math.min(1, (performance.now() - fly.s) / 900), e = 1 - (1 - k) ** 3; camera.position.lerpVectors(fly.p0, fly.p, e); controls.target.lerpVectors(fly.t0, fly.t, e); if (k >= 1) fly = null; }
  controls.update();
  const hazers = items.filter((i) => i.id === 'hazer').length;
  HAZE.value += ((hazers ? 1.15 : 0.7) * (show ? 1 : 0.75) - HAZE.value) * 0.05;
  const gOp = drag || !show || controls.getPolarAngle() < 0.5 ? 0.55 : 0; g1.material.opacity += (gOp * 0.6 - g1.material.opacity) * 0.15; g5.material.opacity += (gOp - g5.material.opacity) * 0.15;
  if (frame++ % 2 === 0) drawLED(t);
  const mv = REDUCED ? 0 : 1;
  items.forEach((it, n) => {
    const f = it.g.userData.fixture; if (!f) return; const ph = n * 0.9;
    if (f.pan) {
      f.pan.rotation.y = Math.sin(t * 0.45 + ph) * 0.9 * mv; f.tilt.rotation.x = (0.15 + Math.sin(t * 0.7 + ph * 1.3) * 0.45) * mv - (mv ? 0 : 0.3);
    }
    if (f.kind === 'hex') f.lenses.forEach((m, i) => { const k = 1.5 + 1.8 * (0.5 + 0.5 * Math.sin(t * 3 - i * 0.9)) * mv; m.color.set('#ffb347').multiplyScalar(k); });
    if (f.kind === 'strobe') { const on = mv && Math.sin(t * 2.2 + ph) > 0.93 && (frame % 4 < 2); f.lenses[0].color.setScalar(on ? 6 : 0.35); }
    if (f.kind === 'laser') { f.fan.rotation.y = Math.sin(t * 0.8 + ph) * 0.6 * mv; f.fan.rotation.x = -0.12 + Math.sin(t * 0.5) * 0.08 * mv; }
    if (f.kind === 'co2') { const c = ((t + ph) % 7) / 7, on = c < 0.18; f.plume.visible = on; if (on) { const k = c / 0.18; f.plume.scale.set(0.6 + k, Math.min(1, k * 3), 0.6 + k); f.plume.material.uniforms.uI.value = 1.3 * (1 - k); } }
    if (f.kind === 'spark') {
      f.pts.visible = true; { const a = f.pts.geometry.attributes.position; for (let i = 0; i < f.seeds.length; i++) { const s = f.seeds[i], life = (t * 0.9 + s * 3) % 1.1, v = 6.6 + s * 0.8, ang = s * 40; const y = v * life - 4.9 * life * life; a.setXYZ(i, Math.cos(ang) * life * 0.18 * s, Math.max(0, y), Math.sin(ang) * life * 0.18 * s); } a.needsUpdate = true; }
    }
    if (f.kind === 'fog') f.layers.forEach((l, i) => { l.visible = true; l.material.map.offset.set(t * 0.01 * (i + 1) * mv, t * 0.006 * mv); });
    if (f.kind === 'disco') f.ball.rotation.y = t * 0.3 * mv;
    if (f.wash) { f.wash.visible = (f.washK || 0) > 0; f.wash.material.opacity = 0.85 * (f.washK || 0); }
  });
  candles.forEach((c, i) => { c.scale.y = 1 + Math.sin(t * 9 + i * 1.7) * 0.06 * mv; });
  composer.render(); requestAnimationFrame(tick);
}

/* ---------- boot ---------- */
async function boot() {
  const step = async (p, text) => { EvoLoad.set(p, text); await breathe(); };
  await step(48, 'Unloading the gear');
  await Promise.race([document.fonts.load('800 40px "Big Shoulders Display"').catch(() => {}), new Promise((ok) => setTimeout(ok, 3000))]);
  await renderThumbs((k) => EvoLoad.set(48 + k * 32));
  renderCats(); renderLooks(); resize();
  await step(80, 'Setting up the room');
  let rv = 'ballroom'; try { rv = localStorage.getItem('evo-stage-room') || rv; } catch (e) {} setVenue(rv);
  await step(86, 'Placing the speakers and lights');
  let saved = null; try { saved = localStorage.getItem(KEY); } catch (e) {}
  const back = saved && saved !== '[]';
  if (back) { lastSaved = saved; load(saved); }
  else { lookOn = 2; loadPreset(PRESETS[2]); renderLooks(); hist.length = 0; $('#undo').disabled = true; }
  setShow(true);
  await step(94, 'Bringing up the lights');
  // The first frame compiles every shader and is the slowest one, so draw it before the curtain opens.
  camera.position.set(7, 5, 15); fly = null; tick();
  await breathe();
  EvoLoad.done();
  setTimeout(() => {
    flyTo('front');
    hint(back ? 'Welcome back. Your last stage is loaded.' : PRESETS[2].name + ': ' + PRESETS[2].note);
  }, 260);
  let seen = null; try { seen = localStorage.getItem('evo-stage-coach'); } catch (e) {}
  if (!seen) setTimeout(() => $('#coach').showModal(), 1500);
}
boot().catch((e) => { console.error(e); EvoLoad.fail(); });
