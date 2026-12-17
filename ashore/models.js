// Ashore — shared modelling helpers: noise, procedural textures, smooth geometry builders.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export { mergeVertices, mergeGeometries };

// ---- 3D value noise + fbm (deterministic)
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let xf = x - xi, yf = y - yi, zf = z - zi;
  xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf); zf = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf), l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf), zf) * 2 - 1;
}
export function fbm(x, y, z, oct = 4) { let a = 0.5, f = 1, s = 0; for (let i = 0; i < oct; i++) { s += a * noise3(x * f, y * f, z * f); f *= 2.03; a *= 0.5; } return s; }
export function rng(seed) { let s = Math.floor(seed * 9973 + 17) % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// a smooth (indexed) sphere-ish base to displace
export function blob(detail = 5) { const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); return mergeVertices(g); }

function canvasTex(w, h, draw, srgb = true, wrap = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

// fish scales: overlapping rounded scales, bright centres and dark rims (grey, tinted by material colour)
export const SCALE_TEX = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#a8a8a8'; g.fillRect(0, 0, w, h);
  const R = 32, rows = 10;
  for (let r = -1; r < rows + 1; r++) for (let c = -1; c < 9; c++) {
    const x = c * R + (r % 2 ? R / 2 : 0), y = r * R * 0.78;
    const gr = g.createRadialGradient(x, y - R * 0.2, 2, x, y, R * 0.62);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#f0f0f0'); gr.addColorStop(0.88, '#c4c4c4'); gr.addColorStop(1, '#8c8c8c');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, R * 0.6, 0, Math.PI); g.lineTo(x - R * 0.6, y - R * 0.3); g.arc(x, y - R * 0.3, R * 0.6, Math.PI, 0, false); g.closePath(); g.fill();
  }
});
// a bump map from the same pattern: rims sink in
export const SCALE_BUMP = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  const R = 32, rows = 10;
  for (let r = -1; r < rows + 1; r++) for (let c = -1; c < 9; c++) {
    const x = c * R + (r % 2 ? R / 2 : 0), y = r * R * 0.78;
    const gr = g.createRadialGradient(x, y - R * 0.25, 1, x, y, R * 0.62); gr.addColorStop(0, '#fff'); gr.addColorStop(0.7, '#aaa'); gr.addColorStop(1, '#000');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, R * 0.6, 0, Math.PI); g.lineTo(x - R * 0.6, y - R * 0.3); g.arc(x, y - R * 0.3, R * 0.6, Math.PI, 0, false); g.closePath(); g.fill();
  }
}, false);
// fins: fine rays fanning out from the base, fading to a soft translucent edge
export const FIN_TEX = canvasTex(256, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.65, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0.25)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i <= 40; i++) { const a = (i / 40 - 0.5) * 2.4; g.strokeStyle = 'rgba(70,70,90,0.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, 0); g.quadraticCurveTo(w / 2 + Math.sin(a) * h * 0.5, h * 0.5, w / 2 + Math.sin(a) * h * 1.1, h * Math.cos(a) * 1.05); g.stroke(); }
}, true, false);
// wet skin speckle for creatures
export function spotTex(base, spot, n = 300, seed = 1) {
  const r = rng(seed);
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, s = 1 + r() * 5; g.fillStyle = spot; g.globalAlpha = 0.25 + r() * 0.5; g.beginPath(); g.ellipse(x, y, s, s * (0.6 + r() * 0.6), r() * 3, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
  });
}
// planks for the ship
export const PLANK_TEX = canvasTex(512, 512, (g, w, h) => {
  const r = rng(3); const rows = 12, rh = h / rows;
  for (let i = 0; i < rows; i++) {
    let x = -r() * 200;
    while (x < w) {
      const len = 160 + r() * 200, base = [118 + r() * 30, 80 + r() * 20, 50 + r() * 14];
      g.fillStyle = `rgb(${base[0] | 0},${base[1] | 0},${base[2] | 0})`; g.fillRect(x, i * rh, len, rh);
      for (let k = 0; k < 9; k++) { g.strokeStyle = `rgba(40,25,15,${0.08 + r() * 0.12})`; g.lineWidth = 1 + r() * 1.5; g.beginPath(); const yy = i * rh + r() * rh; g.moveTo(x, yy); g.bezierCurveTo(x + len * 0.3, yy + (r() - 0.5) * 6, x + len * 0.6, yy + (r() - 0.5) * 6, x + len, yy + (r() - 0.5) * 4); g.stroke(); }
      g.fillStyle = 'rgba(30,20,12,0.85)'; g.fillRect(x, i * rh, 2, rh);
      g.fillStyle = 'rgba(25,20,18,0.8)'; for (const yy of [0.25, 0.75]) { g.beginPath(); g.arc(x + 7, i * rh + rh * yy, 2.2, 0, 7); g.fill(); }
      x += len;
    }
    g.fillStyle = 'rgba(20,12,8,0.9)'; g.fillRect(0, i * rh, w, 2.5);
  }
  // algae and barnacle crust
  for (let i = 0; i < 1400; i++) { const x = r() * w, y = r() * h; const k = Math.sin(x * 0.02) * Math.cos(y * 0.03); if (k < 0.25) continue; g.fillStyle = r() < 0.6 ? `rgba(70,140,120,${0.2 + r() * 0.4})` : `rgba(230,225,200,${0.3 + r() * 0.4})`; g.beginPath(); g.arc(x, y, 1 + r() * 3.5, 0, 7); g.fill(); }
});

// a sculpted surface from elliptical cross-sections: rings = [[y, rx, rzFront, rzBack, xOff?]]
export function sections(rings, segs = 28, cap = true) {
  const pos = [], idx = [], uv = [];
  rings.forEach(([y, rx, rf, rb], i) => {
    for (let j = 0; j <= segs; j++) {
      const a = j / segs * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      const rz = c > 0 ? rf : rb;
      pos.push(s * rx, y, c * rz); uv.push(j / segs, i / (rings.length - 1));
    }
  });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, b = a + segs + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  if (cap) {
    const top = pos.length / 3; pos.push(0, rings[rings.length - 1][0], 0); uv.push(0.5, 1);
    const bot = top + 1; pos.push(0, rings[0][0], 0); uv.push(0.5, 0);
    const L = (rings.length - 1) * (segs + 1);
    for (let j = 0; j < segs; j++) { idx.push(L + j, L + j + 1, top); idx.push(j + 1, j, bot); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}

// a tapered tube along a curve, with an optional per-u radius function and flatten factor
export function taperTube(curve, n, sides, radius, flat = 1) {
  const g = new THREE.TubeGeometry(curve, n, 1, sides, false);
  const p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i <= n; i++) {
    const u = i / n, c = curve.getPoint(u), r = radius(u);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j; const nx = nr.getX(k), ny = nr.getY(k), nz = nr.getZ(k);
      p.setXYZ(k, c.x + nx * r, c.y + ny * r * flat, c.z + nz * r);
    }
  }
  g.computeVertexNormals(); return g;
}

// add a colour attribute from a function of (x,y,z,normal)
export function paint(g, fn) {
  const p = g.attributes.position; if (!g.attributes.normal) g.computeVertexNormals(); const n = g.attributes.normal;
  const col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(c, p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), i); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
export function strip(g) { const out = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) out.deleteAttribute(k); return out; }
// merge geometries that may differ in attributes: keep position/normal/color (fill white)
export function mergeLoose(list) {
  const fixed = list.map(g => {
    let o = g.index ? g.toNonIndexed() : g.clone(); if (!o.attributes.normal) o.computeVertexNormals();
    if (!o.attributes.color) { const a = new Float32Array(o.attributes.position.count * 3).fill(1); o.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    if (!o.attributes.uv) o.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(o.attributes.position.count * 2), 2));
    for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) o.deleteAttribute(k);
    return o;
  });
  return mergeGeometries(fixed);
}
