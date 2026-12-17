// Ashore — the merfolk. Everyone always has a tail. What you gave up shows on your body:
// no Hands  -> arms bound behind your back with a red ribbon's knot gone
// no Sight  -> eyes closed, head bowed, a hand feeling ahead
// no Tail   -> the tail hangs limp and pale; you pull yourself along with your arms
// The three coloured ribbons are the abilities you still have.
import * as THREE from 'three';
import { glowTexture } from './world.js';

export const RIB = ['hands', 'sight', 'tail'];
export const RIB_HEX = { hands: 0xe0503f, sight: 0x3d86e0, tail: 0xf0c03a };

import { sections, SCALE_TEX, SCALE_BUMP, FIN_TEX, taperTube } from './models.js';
const lathe = (pts, segs = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs);
// torso: hips (matching the tail) -> waist -> ribcage -> shoulders -> neck   [y, half-width, front depth, back depth]
const TORSO = sections([
  [0.80, 0.166, 0.134, 0.13], [0.86, 0.158, 0.125, 0.118], [0.93, 0.142, 0.112, 0.104], [1.0, 0.124, 0.098, 0.092],
  [1.06, 0.124, 0.1, 0.09], [1.13, 0.138, 0.112, 0.094], [1.2, 0.152, 0.122, 0.098], [1.26, 0.163, 0.118, 0.1],
  [1.31, 0.178, 0.104, 0.098], [1.355, 0.186, 0.088, 0.09], [1.39, 0.15, 0.075, 0.08], [1.42, 0.088, 0.062, 0.066],
  [1.445, 0.054, 0.05, 0.052], [1.5, 0.048, 0.046, 0.048], [1.55, 0.047, 0.045, 0.047]], 32);
const SHOULDER = new THREE.SphereGeometry(0.058, 20, 14);
const FRILL = (() => {
  const n = 64, pos = [], uv = [], idx = [];
  for (let j = 0; j <= n; j++) { const a = j / n * Math.PI * 2, sc = 0.5 + 0.5 * Math.abs(Math.sin(a * 5)); const r0 = 0.168, r1 = 0.2 + 0.03 * sc, y1 = 0.73 - 0.06 * sc;
    pos.push(Math.sin(a) * r0, 0.85, Math.cos(a) * r0 * 0.8, Math.sin(a) * r1, y1, Math.cos(a) * r1 * 0.82); uv.push(j / n, 0, j / n, 0.7); }
  for (let j = 0; j < n; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
})();
// head: an egg with a narrower jaw and a small chin
const HEAD = (() => {
  const g = new THREE.SphereGeometry(0.128, 36, 28); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const lo = Math.max(0, -y / 0.128);                     // 0 at the equator, 1 at the chin
    x *= 1 - lo * 0.38; z *= 1 - lo * 0.12; if (z > 0) z *= 1 + lo * 0.1;
    if (y > 0) z *= 1.04;                                    // a rounder skull at the back
    if (z > 0.09 && y > -0.03 && y < 0.03) z += 0.006 * (1 - Math.abs(x) / 0.03) * (Math.abs(x) < 0.03 ? 1 : 0); // brow/cheek plane
    p.setXYZ(i, x * 0.94, y * 1.12, z);
  }
  g.computeVertexNormals(); return g;
})();
const NOSE = (() => { const g = new THREE.ConeGeometry(0.014, 0.04, 10); g.rotateX(Math.PI / 2 + 0.35); return g; })();
const HAIRCAP = (() => {
  const g = new THREE.SphereGeometry(0.134, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.64); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const fr = z > 0.04 ? 1 : 0; const w = 1 + 0.03 * Math.sin(Math.atan2(x, z) * 14);
    p.setXYZ(i, x * w, y * (fr ? 1 : 1.04) + (fr ? 0.004 : -0.01), z * w * (fr ? 0.98 : 1.05)); }
  g.computeVertexNormals(); return g;
})();
// one lock of hair: a flattened, tapered strand, built in segments so it can flow
const LOCK_SEG = (() => { const g = new THREE.CylinderGeometry(0.036, 0.03, 0.135, 10, 3); g.translate(0, -0.065, 0); g.scale(1.5, 1, 0.5); return g; })();
const LOCK_TIP = (() => { const g = new THREE.CylinderGeometry(0.03, 0.006, 0.15, 10, 3); g.translate(0, -0.07, 0); g.scale(1.5, 1, 0.5); return g; })();
const UPPER = (() => { const g = lathe([[0.001, 0.0], [0.04, -0.01], [0.047, -0.06], [0.043, -0.16], [0.036, -0.25], [0.03, -0.27], [0.001, -0.28]], 14); return g; })();
const FORE = (() => lathe([[0.001, 0.01], [0.033, 0.0], [0.034, -0.06], [0.028, -0.18], [0.022, -0.235], [0.001, -0.245]], 14))();
const PALM = (() => { const g = new THREE.SphereGeometry(1, 16, 12); g.scale(0.032, 0.05, 0.014); g.translate(0, -0.045, 0); return g; })();
const FINGERS = (() => { const g = new THREE.CapsuleGeometry(0.011, 0.045, 3, 8); g.translate(0, -0.11, 0); return g; })();
const THUMB = (() => { const g = new THREE.CapsuleGeometry(0.01, 0.03, 3, 8); g.rotateZ(0.7); g.translate(0.028, -0.05, 0.008); return g; })();
const EYE = (() => { const g = new THREE.SphereGeometry(1, 16, 12); g.scale(0.016, 0.022, 0.008); return g; })();
const SHINE = new THREE.SphereGeometry(0.0055, 8, 6);
const BROW = (() => { const g = new THREE.TorusGeometry(0.03, 0.004, 4, 12, 1.4); g.rotateZ(Math.PI / 2 - 0.7); return g; })();
const LID = (() => { const g = new THREE.TorusGeometry(0.017, 0.0035, 4, 12, Math.PI); g.rotateZ(Math.PI); return g; })();
const MOUTH = (() => { const g = new THREE.TorusGeometry(0.016, 0.0028, 4, 12, 1.6); g.rotateZ(Math.PI + (Math.PI - 1.6) / 2); return g; })();
// a scallop shell (top): a ribbed dome
const SHELL = (() => {
  const g = new THREE.SphereGeometry(0.07, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.42); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(x, z); const rib = 1 + 0.08 * Math.abs(Math.sin(a * 6)); p.setXYZ(i, x * rib, y * 0.7, z * rib); }
  g.rotateX(Math.PI / 2); g.computeVertexNormals(); return g;
})();
// the tail fluke: two flowing lobes with a scalloped trailing edge; uv for the ray texture
const FIN = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.02);
  s.bezierCurveTo(0.16, -0.02, 0.42, -0.1, 0.56, -0.46);
  // scalloped edge back in to the middle
  const lobe = [[0.56, -0.46], [0.44, -0.4], [0.34, -0.38], [0.24, -0.33], [0.13, -0.3], [0.05, -0.22], [0, -0.17]];
  for (let i = 1; i < lobe.length; i++) { const [x0, y0] = lobe[i - 1], [x1, y1] = lobe[i]; s.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 0.03, x1, y1); }
  for (let i = lobe.length - 2; i >= 0; i--) { const [x0, y0] = lobe[i + 1], [x1, y1] = lobe[i]; s.quadraticCurveTo(-(x0 + x1) / 2, (y0 + y1) / 2 - 0.03, -x1, y1); }
  s.bezierCurveTo(-0.42, -0.1, -0.16, -0.02, 0, 0.02);
  const g = new THREE.ShapeGeometry(s, 24); const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); uv.setXY(i, 0.5 + x * 0.8, -y / 0.5); p.setZ(i, Math.abs(x) * Math.abs(x) * 0.25); }
  g.computeVertexNormals(); return g;
})();
// small side fins near the hips
const SIDEFIN = (() => {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.08, 0.02, 0.2, -0.06, 0.24, -0.2); s.quadraticCurveTo(0.15, -0.15, 0.1, -0.17); s.quadraticCurveTo(0.06, -0.1, 0, -0.08); s.closePath();
  const g = new THREE.ShapeGeometry(s, 12); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) * 1.5, -p.getY(i) * 3); return g;
})();
const GLOW_TEX = glowTexture();
const BEAM_TEX = (() => {
  const cv = document.createElement('canvas'); cv.width = 32; cv.height = 256;
  const g = cv.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(200,240,255,0)'); gr.addColorStop(0.6, 'rgba(200,240,255,0.5)'); gr.addColorStop(1, 'rgba(230,250,255,0.9)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 256);
  const h = g.createLinearGradient(0, 0, 32, 0); h.addColorStop(0, 'rgba(0,0,0,1)'); h.addColorStop(0.5, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = h; g.fillRect(0, 0, 32, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const DOWN = new THREE.Vector3(0, -1, 0);

const M = {
  skin: [0xf0b48e, 0xd28c62, 0x8a5234, 0xf3c4a2, 0xae6e48].map(c => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.55, sheen: 0.35, sheenColor: new THREE.Color(0xff9a80), sheenRoughness: 0.6, emissive: new THREE.Color(c).multiplyScalar(0.6), emissiveIntensity: 0.16 })),
  hair: [0x2a1a14, 0x4a2a1c, 0xa23c1c, 0x1f5a60, 0xe8d6dc, 0x4a2a66].map(c => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.42, sheen: 0.6, sheenColor: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.35), sheenRoughness: 0.45 })),
  tailColors: [0x22b3ae, 0x7a5ad8, 0xee7a68, 0x34a070, 0x3a6fe0, 0xd8ae40, 0xe06aa0],
  ribbon: RIB.map(k => new THREE.MeshStandardMaterial({ color: RIB_HEX[k], roughness: 0.6, side: THREE.DoubleSide, emissive: RIB_HEX[k], emissiveIntensity: 0.4 })),
  dark: new THREE.MeshBasicMaterial({ color: 0x14100f }),
  white: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  lip: new THREE.MeshBasicMaterial({ color: 0x7a3a34 }),
  pearl: new THREE.MeshPhysicalMaterial({ color: 0xf4ece6, roughness: 0.25, iridescence: 1, iridescenceIOR: 1.5, clearcoat: 1 }),
};
const RINGS = 26, SIDES = 22;
const PALE = new THREE.Color(0.72, 0.74, 0.76);
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Merfolk {
  constructor(scene, id) {
    this.scene = scene; this.id = id;
    let s = id * 9973 + 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    this.g = new THREE.Group();
    this.pivot = new THREE.Group(); this.pivot.position.y = 0.86; this.g.add(this.pivot);   // the body bends forward around the hips
    this.body = new THREE.Group(); this.body.position.y = -0.86; this.pivot.add(this.body);
    this.skin = M.skin[Math.floor(rnd() * M.skin.length)].clone();
    const hair = M.hair[Math.floor(rnd() * M.hair.length)];
    const tc = M.tailColors[Math.floor(rnd() * M.tailColors.length)];
    this.tailColor = new THREE.Color(tc);
    this.tailMat = new THREE.MeshPhysicalMaterial({ color: tc, roughness: 0.3, metalness: 0.15, clearcoat: 0.9, clearcoatRoughness: 0.2,
      iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 650], map: SCALE_TEX, bumpMap: SCALE_BUMP, bumpScale: 1.2 });
    const add = (geo, mat, parent = this.body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; };
    add(TORSO, this.skin);
        // a frill of fin where skin turns to scales
    this.frill = add(FRILL, this.finMat2 = new THREE.MeshPhysicalMaterial({ color: tc, roughness: 0.3, transparent: true, opacity: 0.85, side: THREE.DoubleSide, map: FIN_TEX, depthWrite: false, iridescence: 0.8, emissive: tc, emissiveIntensity: 0.12 })); this.frill.castShadow = false;
    // scallop shells and a string of pearls
    for (const k of [-1, 1]) { const sh = add(SHELL, M.pearl); sh.position.set(0.072 * k, 1.235, 0.098); sh.rotation.set(-0.12, 0.42 * k, 0); }
    // head
    this.head = new THREE.Group(); this.head.position.y = 1.53; this.body.add(this.head);
    const hd = add(HEAD, this.skin, this.head); hd.position.y = 0.12;
    add(NOSE, this.skin, this.head).position.set(0, 0.105, 0.128);
    const cap = add(HAIRCAP, hair, this.head); cap.scale.set(1.0, 1, 1.02); cap.position.set(0, 0.13, -0.006); cap.rotation.x = -0.32;
    this.eyes = [-1, 1].map(k => { const e = new THREE.Group(); e.position.set(0.044 * k, 0.13, 0.112); e.rotation.y = 0.28 * k; this.head.add(e);
      e.add(new THREE.Mesh(EYE, M.dark)); const sh = new THREE.Mesh(SHINE, M.white); sh.position.set(0.005 * k, 0.008, 0.008); e.add(sh); return e; });
    for (const k of [-1, 1]) { const b2 = new THREE.Mesh(BROW, hair); b2.position.set(0.046 * k, 0.172, 0.114); b2.rotation.y = 0.28 * k; if (k < 0) b2.scale.x = -1; this.head.add(b2); }
    this.lids = [-1, 1].map(k => { const e = new THREE.Mesh(LID, M.dark); e.position.set(0.044 * k, 0.13, 0.12); e.rotation.y = 0.28 * k; e.visible = false; this.head.add(e); return e; });
    this.mouth = new THREE.Mesh(MOUTH, M.lip); this.mouth.position.set(0, 0.062, 0.118); this.head.add(this.mouth);
    // hair: locks that flow with the water and stream back when swimming
    this.locks = [];
    const nL = 11, lenB = 2 + Math.floor(rnd() * 3);
    for (let i = 0; i < nL; i++) {
      const a = Math.PI + (i / (nL - 1) - 0.5) * 3.0;              // around the back and sides
      const root = new THREE.Group(); root.position.set(Math.sin(a) * 0.118, 0.15 + Math.cos(a) * 0.035, Math.cos(a) * 0.105); this.head.add(root);
      const segs = []; let par = root; const n = lenB + (i % 3 === 0 ? 1 : 0);
      for (let j = 0; j < n; j++) { const sg = new THREE.Group(); if (j) sg.position.y = -0.125; par.add(sg); add(j === n - 1 ? LOCK_TIP : LOCK_SEG, hair, sg).scale.setScalar(1 - j * 0.1); segs.push(sg); par = sg; }
      this.locks.push({ root, segs, ph: rnd() * 6, side: Math.sin(a) });
    }
    for (let i = 0; i < 4; i++) { const b3 = new THREE.Mesh(LOCK_TIP, hair); b3.position.set((i - 1.5) * 0.045, 0.255, 0.1 - Math.abs(i - 1.5) * 0.012); b3.rotation.set(-0.5, 0, (i - 1.5) * 0.35); b3.scale.set(1.3, 0.8, 1); b3.castShadow = true; this.head.add(b3); }
    // arms: shoulder -> upper arm -> elbow -> forearm -> hand
    this.arms = [-1, 1].map(k => {
      const p = new THREE.Group(); p.position.set(0.19 * k, 1.35, -0.005); this.body.add(p);
      add(UPPER, this.skin, p); add(SHOULDER, this.skin, p).scale.set(0.85, 0.8, 0.8);
      const el = new THREE.Group(); el.position.y = -0.265; p.add(el); p.userData.elbow = el;
      add(FORE, this.skin, el);
      const hand = new THREE.Group(); hand.position.y = -0.235; el.add(hand); p.userData.hand = hand;
      add(PALM, this.skin, hand); add(FINGERS, this.skin, hand).scale.set(2.6, 1, 0.8); const th = add(THUMB, this.skin, hand); if (k < 0) th.scale.x = -1;
      // a pearl bracelet on the wrist
      const br = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.006, 6, 16), M.pearl); br.rotation.x = Math.PI / 2; br.position.y = -0.2; el.add(br);
      return p;
    });
    // the tail: a ring mesh rebuilt every frame along a swaying spine
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RINGS * (SIDES + 1) * 3), 3));
    const tuv = new Float32Array(RINGS * (SIDES + 1) * 2);
    for (let i = 0; i < RINGS; i++) for (let j = 0; j <= SIDES; j++) { const q = (i * (SIDES + 1) + j) * 2; tuv[q] = j / SIDES * 3; tuv[q + 1] = i / (RINGS - 1) * 5; }
    tg.setAttribute('uv', new THREE.BufferAttribute(tuv, 2));
    const idx = [];
    for (let i = 0; i < RINGS - 1; i++) for (let j = 0; j < SIDES; j++) { const a = i * (SIDES + 1) + j, b = a + SIDES + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    tg.setIndex(idx);
    this.tail = add(tg, this.tailMat); this.tail.frustumCulled = false;
    this.finMat = new THREE.MeshPhysicalMaterial({ color: tc, roughness: 0.3, metalness: 0.05, transparent: true, opacity: 0.9, side: THREE.DoubleSide, map: FIN_TEX, depthWrite: false,
      iridescence: 0.8, iridescenceIOR: 1.4, emissive: tc, emissiveIntensity: 0.12 });
    this.fin = add(FIN, this.finMat); this.fin.castShadow = false;
    this.sideFins = [-1, 1].map(k => { const f = add(SIDEFIN, this.finMat); f.castShadow = false; f.userData.k = k; return f; });
    // ribbons for the abilities still held (flat strips, world space)
    this.ribbons = M.ribbon.map(mat => {
      const n = 11, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
      const id2 = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; id2.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      g.setIndex(id2);
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m);
      return { mesh: m, pts: [], n, shown: true };
    });
    this.beam = new THREE.Sprite(new THREE.SpriteMaterial({ map: BEAM_TEX, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.beam.scale.set(1.1, 9, 1); this.beam.center.set(0.5, 0); this.beam.position.y = 1.6; this.g.add(this.beam);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, color: 0xbfefff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.0 }));
    this.glow.scale.setScalar(2.6); this.glow.position.y = 1.0; this.g.add(this.glow);
    this.youRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 0.95, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    this.youRing.rotation.x = -Math.PI / 2; this.youRing.visible = false; this.g.add(this.youRing);
    this.phase = rnd() * 10; this.yaw = 0; this.pitch = 0; this.placed = false; this.sitK = 0;
    this.vel = new THREE.Vector3();
    scene.add(this.g);
  }

  dispose() { this.scene.remove(this.g); this.ribbons.forEach(r => this.scene.remove(r.mesh)); }
  setVisible(v) { this.g.visible = v; this.ribbons.forEach(r => r.mesh.visible = v && r.shown); }
  hand(out = new THREE.Vector3()) { return this.arms[1].userData.hand.localToWorld(out.set(0, -0.08, 0)); }
  tailTip(out = new THREE.Vector3()) { return this.fin.getWorldPosition(out); }
  anchor(k, out = new THREE.Vector3()) {
    if (k === 0) return this.arms[1].userData.elbow.localToWorld(out.set(0, -0.2, 0));   // hands: on the wrist
    if (k === 1) return this.head.localToWorld(out.set(0.06, 0.24, -0.06));     // sight: in the hair
    return this.body.localToWorld(out.set(0, 0.45, -0.1));                    // tail: on the tail
  }

  updateTail(amp, limp, sit) {
    const pos = this.tail.geometry.attributes.position;
    const spine = this._spine || (this._spine = Array.from({ length: RINGS }, () => new THREE.Vector3()));
    for (let i = 0; i < RINGS; i++) {
      const u = i / (RINGS - 1);
      const w = Math.sin(this.phase - u * 3.4) * amp * u * u;
      // swimming: a long S; limp: the tail droops and drags; sitting: curled forward on the sand
      const sx = w * 0.35, sy = 0.88 - u * 1.3 + u * u * 0.22, sz = -u * u * 0.5 + w;
      const lx = 0, ly = 0.88 - u * 1.1 - u * u * 0.15, lz = -u * 0.55;
      const cx = Math.sin(u * 2.2) * 0.15, cy = 0.82 - u * 0.75, cz = u * 0.95 - u * u * 0.25;
      spine[i].set(sx, sy, sz).lerp(_v.set(lx, ly, lz), limp).lerp(_a.set(cx, Math.max(cy, 0.06), cz), sit);
    }
    const prof = u => { const sw = 0.166 + 0.02 * Math.sin(Math.min(1, u / 0.35) * Math.PI * 0.5); return u < 0.35 ? sw : THREE.MathUtils.lerp(0.186, 0.03, Math.pow((u - 0.35) / 0.65, 0.75)) + 0.012 * Math.max(0, (u - 0.93) / 0.07); };
    const side = _a, up = _b, t = _v;
    for (let i = 0; i < RINGS; i++) {
      t.subVectors(spine[Math.min(RINGS - 1, i + 1)], spine[Math.max(0, i - 1)]).normalize();
      side.set(1, 0, 0).addScaledVector(t, -t.x).normalize();
      up.crossVectors(t, side).normalize();
      const r = prof(i / (RINGS - 1)), c = spine[i];
      for (let j = 0; j <= SIDES; j++) {
        const th = j / SIDES * Math.PI * 2, cs = Math.cos(th) * r * (1 + 0.25 * (i / (RINGS - 1)) ** 3), sn = Math.sin(th) * r * (0.8 - 0.35 * (i / (RINGS - 1)) ** 2);
        pos.setXYZ(i * (SIDES + 1) + j, c.x + side.x * cs + up.x * sn, c.y + side.y * cs + up.y * sn, c.z + side.z * cs + up.z * sn);
      }
    }
    pos.needsUpdate = true;
    this.tail.geometry.computeVertexNormals();
    const end = spine[RINGS - 1], pre = spine[RINGS - 3];
    this.fin.position.copy(end);
    this.body.updateMatrixWorld(true);
    this.fin.lookAt(_v.copy(end).sub(pre).add(end).applyMatrix4(this.body.matrixWorld));
    this.fin.rotateX(Math.PI / 2);
    // side fins ride the tail a third of the way down, trailing back
    const si = Math.round(RINGS * 0.3), c0 = spine[si], c1 = spine[si + 2];
    this.sideFins.forEach(f => {
      const k = f.userData.k, r = prof(si / (RINGS - 1));
      f.position.set(c0.x + k * r * 0.95, c0.y, c0.z - 0.02);
      f.lookAt(_v.set(c1.x + k * r * 1.6, c1.y, c1.z - 0.06).applyMatrix4(this.body.matrixWorld));
      f.rotateY(k > 0 ? -Math.PI / 2 : Math.PI / 2); f.rotateZ(Math.sin(this.phase * 1.3 + k) * 0.25 * (k));
      f.scale.set(k, 1, 1);
    });
  }

  // a = sim merfolk; target = world position; opts: { camera, isPlayer, holdTarget, crawl, swim, singing, stunned, sit }
  update(a, target, dt, time, opts) {
    if (!this.placed) { this.placed = true; this.g.position.copy(target); }
    const prev = this.g.position.clone();
    this.g.position.lerp(target, 1 - Math.exp(-dt * 10));
    this.vel.copy(this.g.position).sub(prev).divideScalar(Math.max(dt, 1e-4));
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp > 0.25 && !opts.sit) {
      const want = Math.atan2(this.vel.x, this.vel.z);
      let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-dt * 6));
    }
    if (opts.faceYaw !== undefined) { let d = opts.faceYaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * (1 - Math.exp(-dt * 4)); }
    this.g.rotation.y = this.yaw;
    const r = a.r || { hands: true, sight: true, tail: true };
    this.sitK = THREE.MathUtils.lerp(this.sitK, opts.sit ? 1 : 0, dt * 2);
    // lean forward when swimming fast; crawlers lie almost flat
    const wantPitch = opts.sit ? 0 : (opts.crawl ? 1.25 : Math.min(1.15, 0.25 + sp * 0.22));
    this.pitch = THREE.MathUtils.lerp(this.pitch, wantPitch, dt * 3);
    this.pivot.rotation.x = this.pitch;
    this.pivot.rotation.z = opts.stunned ? Math.sin(time * 18) * 0.35 : 0;
    this.phase += dt * (r.tail ? 2.2 + sp * 1.6 : 0.6);
    const limp = r.tail ? 0 : 1;
    this.tailMat.color.copy(this.tailColor).lerp(PALE, limp * 0.55);
    this.finMat.color.copy(this.tailMat.color); this.finMat2.color.copy(this.tailMat.color);
    this.updateTail(opts.sit ? 0.03 : (r.tail ? 0.24 : 0.02), limp * (1 - this.sitK), this.sitK);
    // head: bowed without sight; looks up a little when swimming flat so the face is forward
    this.head.rotation.x = (r.sight ? 0 : 0.3) - this.pitch * 0.45;
    this.eyes.forEach(e => e.visible = r.sight); this.lids.forEach(e => e.visible = !r.sight);
    this.mouth.scale.set(1, opts.singing ? 1.8 + Math.sin(time * 9) * 0.4 : 1, 1);
    // arms (shoulder rotation + elbow bend)
    const stroke = Math.sin(this.phase * 0.5);
    let bend = [0.35, 0.35], ez = [0, 0];
    if (!r.hands) { this.arms[0].rotation.set(0.42, 0, -0.12); this.arms[1].rotation.set(0.42, 0, 0.12); bend = [0.15, 0.15]; ez = [1.35, -1.35]; }   // bound behind the back
    else if (opts.crawl) {
      // pulling along the floor, one arm after the other
      const c = time * 3.2 + this.id;
      this.arms[0].rotation.set(-2.6 + Math.sin(c) * 0.7, 0, -0.25); this.arms[1].rotation.set(-2.6 - Math.sin(c) * 0.7, 0, 0.25);
      bend = [0.2 + Math.max(0, Math.cos(c)) * 0.9, 0.2 + Math.max(0, -Math.cos(c)) * 0.9];
    } else if (opts.sit) { this.arms[0].rotation.set(-0.2, 0, -0.35); this.arms[1].rotation.set(-0.2, 0, 0.35); bend = [0.5, 0.5]; }
    else {
      // a breaststroke-like glide: reach, sweep, tuck
      this.arms[0].rotation.set(-0.3 - stroke * 0.55, 0, -0.32 - Math.abs(stroke) * 0.22);
      this.arms[1].rotation.set(-0.3 + stroke * 0.55, 0, 0.32 + Math.abs(stroke) * 0.22);
      bend = [0.3 + Math.max(0, stroke) * 0.6, 0.3 + Math.max(0, -stroke) * 0.6];
      if (!r.sight) { this.arms[1].rotation.set(-1.9 + Math.sin(time * 1.3) * 0.2, 0, 0.15); bend[1] = 0.15; }   // feeling ahead
    }
    if (opts.holdTarget && r.hands) {
      this.g.updateMatrixWorld(true);
      const local = this.body.worldToLocal(opts.holdTarget.clone()).sub(this.arms[1].position).normalize();
      this.arms[1].quaternion.setFromUnitVectors(DOWN, local); bend[1] = 0.1;
    }
    if (opts.lever && r.hands) { this.arms[0].rotation.set(-2.2, 0, -0.1); this.arms[1].rotation.set(-2.2, 0, 0.1); bend = [0.4, 0.4]; }
    this.arms.forEach((A, k) => { const el = A.userData.elbow, kk = 1 - Math.exp(-dt * 10); el.rotation.x = THREE.MathUtils.lerp(el.rotation.x, -bend[k], kk); el.rotation.z = THREE.MathUtils.lerp(el.rotation.z, ez[k], kk); });
    // hair flows: hangs in still water, streams back when swimming
    const stream = Math.min(1, sp / 3.5);
    this.locks.forEach((L, i) => L.segs.forEach((sg, j) => {
      const w = Math.sin(time * 1.6 + L.ph + j * 0.9) * (0.12 + j * 0.06) * (1 - stream * 0.5);
      sg.rotation.x = (j === 0 ? 0.22 + this.pitch * 0.42 + stream * 0.25 : 0.06 + stream * 0.08) + w;
      sg.rotation.z = (j === 0 ? L.side * 0.18 : -L.side * 0.04) + Math.sin(time * 1.1 + L.ph * 2 + j) * 0.06;
    }));
    // call: a beam of light straight up
    const ping = a.ping > 0 && !a.foam;
    this.beam.material.opacity = THREE.MathUtils.lerp(this.beam.material.opacity, ping ? 0.8 : 0, dt * 5);
    this.beam.visible = this.beam.material.opacity > 0.02;
    // a soft glow while singing (and always a little, so you can find each other in the dark)
    // (to someone who senses by echo, everyone glows warm, so they can always find each other)
    this.glow.material.color.setHex(opts.warm ? 0xffc58a : 0xbfefff);
    this.glow.material.opacity = THREE.MathUtils.lerp(this.glow.material.opacity, a.foam ? 0 : (opts.singing ? 0.55 + 0.15 * Math.sin(time * 9) : (opts.warm ? 0.6 : 0.12)), dt * 5);
    this.youRing.visible = !!opts.isPlayer && !a.foam && !opts.sit;
    if (this.youRing.visible) { this.youRing.position.y = 0.2; this.youRing.scale.setScalar(1 + 0.05 * Math.sin(time * 3)); }

    // ribbons stream back in the water
    const back = _a.set(0, 0, -1).applyQuaternion(this.g.quaternion).clone();
    const camRight = _b.set(1, 0, 0).applyQuaternion(opts.camera.quaternion).clone();
    this.ribbons.forEach((rb, k) => {
      const has = r[RIB[k]] && !a.foam;
      rb.shown = has; const show = has && this.g.visible; rb.mesh.visible = show;
      if (!show) { rb.pts.length = 0; return; }
      const anc = this.anchor(k);
      if (!rb.pts.length) for (let i = 0; i < rb.n; i++) rb.pts.push(anc.clone());
      rb.pts[0].copy(anc);
      for (let i = 1; i < rb.n; i++) {
        const drift = _v.set(Math.sin(time * 1.3 + i * 0.7 + k * 2 + this.id), Math.sin(time * 1.1 + i * 0.5 + k), Math.cos(time * 1.7 + i * 0.6 + k * 3)).multiplyScalar(0.5);
        const flow = back.clone().multiplyScalar(0.9).add(drift).add(new THREE.Vector3(0, opts.sit ? -0.8 : 0.3, 0)).addScaledVector(this.vel, -0.12).normalize();
        const want = rb.pts[i - 1].clone().addScaledVector(flow, 0.15);
        rb.pts[i].lerp(want, 1 - Math.exp(-dt * 10));
        rb.pts[i].sub(rb.pts[i - 1]).normalize().multiplyScalar(0.15).add(rb.pts[i - 1]);
      }
      const p = rb.mesh.geometry.attributes.position;
      for (let i = 0; i < rb.n; i++) {
        const w = 0.04 * (1 - i / rb.n * 0.6);
        const tw = new THREE.Vector3().subVectors(rb.pts[Math.min(i + 1, rb.n - 1)], rb.pts[Math.max(i - 1, 0)]).normalize();
        const side = new THREE.Vector3().crossVectors(tw, camRight).normalize().cross(tw).normalize().multiplyScalar(w);
        p.setXYZ(i * 2, rb.pts[i].x + side.x, rb.pts[i].y + side.y, rb.pts[i].z + side.z);
        p.setXYZ(i * 2 + 1, rb.pts[i].x - side.x, rb.pts[i].y - side.y, rb.pts[i].z - side.z);
      }
      p.needsUpdate = true; rb.mesh.geometry.computeVertexNormals();
    });
  }
}
