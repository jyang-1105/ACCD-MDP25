// Ashore — the merfolk. Everyone always has a tail. What you gave up shows on your body:
// no Hands  -> arms bound behind your back with a red ribbon's knot gone
// no Sight  -> eyes closed, head bowed, a hand feeling ahead
// no Tail   -> the tail hangs limp and pale; you pull yourself along with your arms
// The three coloured ribbons are the abilities you still have.
import * as THREE from 'three';
import { glowTexture } from './world.js';

export const RIB = ['hands', 'sight', 'tail'];
export const RIB_HEX = { hands: 0xe0503f, sight: 0x3d86e0, tail: 0xf0c03a };

const lathe = (pts, segs = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs);
const TORSO = lathe([[0.001, 0.82], [0.16, 0.84], [0.18, 0.92], [0.14, 1.04], [0.15, 1.14], [0.19, 1.25], [0.2, 1.34], [0.15, 1.42], [0.06, 1.46], [0.055, 1.52], [0.001, 1.53]], 24);
const HEAD = new THREE.SphereGeometry(0.135, 28, 20);
const HAIRCAP = new THREE.SphereGeometry(0.15, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.62);
const HAIRLONG = lathe([[0.001, 0.0], [0.11, 0.05], [0.15, 0.3], [0.13, 0.5], [0.001, 0.56]], 18);
const ARM = new THREE.CapsuleGeometry(0.042, 0.46, 4, 12);
const EYE = new THREE.SphereGeometry(0.018, 10, 8);
const LID = new THREE.BoxGeometry(0.042, 0.007, 0.01);
const BAND = lathe([[0.205, 1.22], [0.212, 1.26], [0.207, 1.33], [0.19, 1.36]], 24);
const FIN = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.14, -0.05, 0.36, -0.08, 0.48, -0.36);
  s.bezierCurveTo(0.34, -0.27, 0.14, -0.26, 0, -0.15);
  s.bezierCurveTo(-0.14, -0.26, -0.34, -0.27, -0.48, -0.36);
  s.bezierCurveTo(-0.36, -0.08, -0.14, -0.05, 0, 0);
  return new THREE.ShapeGeometry(s, 18);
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
  skin: [0xf2cdb4, 0xd9a07c, 0x8d5a3e, 0xf6dcc8, 0xb07a58].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })),
  hair: [0x16100d, 0x3a2016, 0x8a3218, 0x1c4a50, 0xe0cfd4, 0x34204a].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })),
  tailColors: [0x22b3ae, 0x7a5ad8, 0xee7a68, 0x34a070, 0x3a6fe0, 0xd8ae40, 0xe06aa0],
  ribbon: RIB.map(k => new THREE.MeshStandardMaterial({ color: RIB_HEX[k], roughness: 0.6, side: THREE.DoubleSide, emissive: RIB_HEX[k], emissiveIntensity: 0.4 })),
  dark: new THREE.MeshBasicMaterial({ color: 0x0a0a0c }),
};
const RINGS = 18, SIDES = 16;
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
    this.tailMat = new THREE.MeshPhysicalMaterial({ color: tc, roughness: 0.28, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.25,
      iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 650] });
    const add = (geo, mat, parent = this.body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; };
    add(TORSO, this.skin).scale.z = 0.72;
    add(BAND, this.tailMat).scale.z = 0.74;
    this.head = new THREE.Group(); this.head.position.y = 1.5; this.body.add(this.head);
    const hd = add(HEAD, this.skin, this.head); hd.position.y = 0.14; hd.scale.y = 1.12;
    const cap = add(HAIRCAP, hair, this.head); cap.position.set(0, 0.16, -0.012); cap.rotation.x = -0.35;
    this.hairLong = add(HAIRLONG, hair, this.head); this.hairLong.position.set(0, -0.3, -0.08); this.hairLong.scale.set(1, 0.9 + rnd() * 0.5, 0.45); this.hairLong.rotation.x = 0.12;
    this.eyes = [-1, 1].map(k => { const e = add(EYE, M.dark, this.head); e.position.set(0.045 * k, 0.165, 0.118); return e; });
    this.lids = [-1, 1].map(k => { const e = add(LID, M.dark, this.head); e.position.set(0.045 * k, 0.16, 0.124); e.visible = false; return e; });
    this.arms = [-1, 1].map(k => { const p = new THREE.Group(); p.position.set(0.2 * k, 1.36, 0); this.body.add(p); add(ARM, this.skin, p).position.y = -0.27; return p; });
    // the tail: a ring mesh rebuilt every frame along a swaying spine
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RINGS * (SIDES + 1) * 3), 3));
    const idx = [];
    for (let i = 0; i < RINGS - 1; i++) for (let j = 0; j < SIDES; j++) { const a = i * (SIDES + 1) + j, b = a + SIDES + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    tg.setIndex(idx);
    this.tail = add(tg, this.tailMat); this.tail.frustumCulled = false;
    this.finMat = new THREE.MeshStandardMaterial({ color: tc, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    this.fin = add(FIN, this.finMat);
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
  hand(out = new THREE.Vector3()) { return this.arms[1].localToWorld(out.set(0, -0.52, 0)); }
  tailTip(out = new THREE.Vector3()) { return this.fin.getWorldPosition(out); }
  anchor(k, out = new THREE.Vector3()) {
    if (k === 0) return this.arms[1].localToWorld(out.set(0, -0.35, 0));      // hands: on the wrist
    if (k === 1) return this.head.localToWorld(out.set(0, 0.3, -0.02));       // sight: in the hair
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
    const prof = u => (u < 0.18 ? THREE.MathUtils.lerp(0.165, 0.178, u / 0.18) : THREE.MathUtils.lerp(0.178, 0.035, Math.pow((u - 0.18) / 0.82, 0.8)));
    const side = _a, up = _b, t = _v;
    for (let i = 0; i < RINGS; i++) {
      t.subVectors(spine[Math.min(RINGS - 1, i + 1)], spine[Math.max(0, i - 1)]).normalize();
      side.set(1, 0, 0).addScaledVector(t, -t.x).normalize();
      up.crossVectors(t, side).normalize();
      const r = prof(i / (RINGS - 1)), c = spine[i];
      for (let j = 0; j <= SIDES; j++) {
        const th = j / SIDES * Math.PI * 2, cs = Math.cos(th) * r, sn = Math.sin(th) * r * 0.8;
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
    this.finMat.color.copy(this.tailMat.color);
    this.updateTail(opts.sit ? 0.03 : (r.tail ? 0.24 : 0.02), limp * (1 - this.sitK), this.sitK);
    // head: bowed without sight; looks up a little when swimming flat so the face is forward
    this.head.rotation.x = (r.sight ? 0 : 0.3) - this.pitch * 0.45;
    this.eyes.forEach(e => e.visible = r.sight); this.lids.forEach(e => e.visible = !r.sight);
    // arms
    const stroke = Math.sin(this.phase * 0.5);
    if (!r.hands) { this.arms[0].rotation.set(0.75, 0, 0.32); this.arms[1].rotation.set(0.75, 0, -0.32); }   // bound behind the back
    else if (opts.crawl) {
      // pulling along the floor, one arm after the other
      const c = time * 3.2 + this.id;
      this.arms[0].rotation.set(-2.6 + Math.sin(c) * 0.7, 0, -0.25); this.arms[1].rotation.set(-2.6 - Math.sin(c) * 0.7, 0, 0.25);
    } else if (opts.sit) { this.arms[0].rotation.set(-0.2, 0, -0.35); this.arms[1].rotation.set(-0.2, 0, 0.35); }
    else {
      this.arms[0].rotation.set(-0.3 - stroke * 0.5, 0, -0.35 - Math.abs(stroke) * 0.2);
      this.arms[1].rotation.set(-0.3 + stroke * 0.5, 0, 0.35 + Math.abs(stroke) * 0.2);
      if (!r.sight) this.arms[1].rotation.set(-1.9 + Math.sin(time * 1.3) * 0.2, 0, 0.15);   // feeling ahead
    }
    if (opts.holdTarget && r.hands) {
      this.g.updateMatrixWorld(true);
      const local = this.body.worldToLocal(opts.holdTarget.clone()).sub(this.arms[1].position).normalize();
      this.arms[1].quaternion.setFromUnitVectors(DOWN, local);
    }
    if (opts.lever && r.hands) { this.arms[0].rotation.set(-2.2, 0, -0.1); this.arms[1].rotation.set(-2.2, 0, 0.1); }
    // call: a beam of light straight up
    const ping = a.ping > 0 && !a.foam;
    this.beam.material.opacity = THREE.MathUtils.lerp(this.beam.material.opacity, ping ? 0.8 : 0, dt * 5);
    this.beam.visible = this.beam.material.opacity > 0.02;
    // a soft glow while singing (and always a little, so you can find each other in the dark)
    this.glow.material.opacity = THREE.MathUtils.lerp(this.glow.material.opacity, a.foam ? 0 : (opts.singing ? 0.55 + 0.15 * Math.sin(time * 9) : 0.12), dt * 5);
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
