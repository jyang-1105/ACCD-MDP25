// Ashore — the place: one long stretch of sea floor from the Sea Witch's cave up to the beach.
// Cave -> Dark Trench (kelp walls) -> the Current (canyon, rope, rocks) -> the Clam Gate
// -> the Jellyfish -> up the slope, out of the water, onto white sand under a blue sky.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WALLS, GAPS, GATE, LEVER, PLATE_FAR, EDDIES, ALTARS, WITCH, C as SC } from './sim.js';

export const W = (x, z, y = 0) => new THREE.Vector3(x - 75, y, z - 12);
export function smooth(a, b, x) { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
const n2 = (x, z) => Math.sin(x * 0.37 + Math.sin(z * 0.21) * 2) * 0.5 + Math.sin(z * 0.43 + x * 0.11) * 0.5;

// ---------------------------------------------------------------- the shape of the floor
function baseH(x) {
  let h = -10;
  h += (-11 + 10) * smooth(14, 20, x);            // into the trench
  h += (-9.5 + 11) * smooth(47, 53, x);           // canyon
  h += (-8.5 + 9.5) * smooth(80, 86, x);          // gate
  h += (-7.5 + 8.5) * smooth(96, 101, x);         // jellyfish meadow
  h += (0.5 + 7.5) * smooth(124, 147, x);         // up to the beach
  h += 0.7 * smooth(150, 166, x);                 // dunes
  return h;
}
function wallH(x) {
  if (x < 18) return 13;
  if (x < 50) return 10;
  if (x < 82) return 11;
  if (x < 98) return 8;
  if (x < 124) return 4.5;
  return 3.2;
}
export function ground(x, z) {
  let h = baseH(x) + n2(x * 1.3, z * 1.3) * 0.25;
  const dz = Math.max(0, -z, z - 24);
  const steep = x > 50 && x < 82 ? 2.5 : 6;
  h += wallH(x) * smooth(0, steep, dz) * (0.85 + 0.15 * n2(x * 0.6, z * 0.9));
  if (x < 0) h += 13 * smooth(0, 6, -x);
  return h;
}
export const SEA = 0;
export const swimY = (x, z, tail = true) => {
  const g = ground(x, z);
  if (x > SC.SHORE_X) return g;
  return Math.min(g + (tail ? 1.25 : 0.32), Math.max(g + 0.32, SEA - 0.55));
};

export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.45)')); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function iconTexture(kind, color) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round';
  if (kind === 'hands') { // an open hand
    g.beginPath(); g.moveTo(46, 104); g.lineTo(42, 66); g.moveTo(52, 70); g.lineTo(50, 30); g.moveTo(64, 68); g.lineTo(64, 24); g.moveTo(76, 70); g.lineTo(78, 30); g.moveTo(86, 76); g.lineTo(96, 50);
    g.moveTo(42, 66); g.quadraticCurveTo(40, 104, 66, 106); g.quadraticCurveTo(90, 104, 86, 76); g.stroke();
  } else if (kind === 'sight') { // an eye
    g.beginPath(); g.moveTo(16, 64); g.quadraticCurveTo(64, 14, 112, 64); g.quadraticCurveTo(64, 114, 16, 64); g.stroke();
    g.beginPath(); g.arc(64, 64, 15, 0, Math.PI * 2); g.fill();
  } else { // a tail fin
    g.beginPath(); g.moveTo(64, 18); g.quadraticCurveTo(72, 60, 64, 80); g.moveTo(64, 80); g.quadraticCurveTo(40, 92, 24, 110); g.quadraticCurveTo(50, 102, 64, 92); g.quadraticCurveTo(78, 102, 104, 110); g.quadraticCurveTo(88, 92, 64, 80); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// zone looks: fog colour and thickness by where the camera is
const LOOK = [
  [0, 0x2a2466, 0.05], [16, 0x0f3a63, 0.062], [50, 0x135f9c, 0.042], [82, 0x1673ad, 0.04], [98, 0x1b8bcc, 0.034], [124, 0x2aa8df, 0.03], [146, 0x45c3ea, 0.024],
];
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
function lookAt(x) {
  let i = 0; while (i < LOOK.length - 1 && x > LOOK[i + 1][0]) i++;
  const a = LOOK[i], b = LOOK[Math.min(LOOK.length - 1, i + 1)];
  const k = a === b ? 0 : smooth(b[0] - 5, b[0] + 3, x);
  return { color: _c1.set(a[1]).lerp(_c2.set(b[1]), k).clone(), density: THREE.MathUtils.lerp(a[2], b[2], k) };
}

export function createWorld(container, { lowQuality = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowQuality ? 1 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 1500);
  scene.add(camera);
  scene.fog = new THREE.FogExp2(0x135f9c, 0.04);
  scene.background = new THREE.Color(0x135f9c);
  const uTime = { value: 0 };

  // caustics: moving light on everything under the water
  // echo: rings of sound that outline walls and floor (only for someone without sight, in the dark trench)
  const sonU = { uSon: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -99, 0)) }, uSonOn: { value: 0 } };
  function caustics(mat, k = 1, son = 0) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uCT = uTime; sh.uniforms.uSon = sonU.uSon; sh.uniforms.uSonOn = sonU.uSonOn;
      sh.vertexShader = 'varying vec3 vCW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vec4 cwp = vec4(transformed, 1.0);\n #ifdef USE_INSTANCING\n cwp = instanceMatrix * cwp;\n #endif\n vCW = (modelMatrix * cwp).xyz;');
      sh.fragmentShader = 'uniform float uCT; uniform vec4 uSon[4]; uniform float uSonOn; varying vec3 vCW;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (uSonOn > 0.5 && ${son.toFixed(2)} > 0.0) {
          vec3 sc = vec3(0.0);
          for (int i = 0; i < 4; i++) { vec4 P = uSon[i]; float age = uCT - P.z; if (age < 0.0 || age > 4.5) continue;
            float r = age * 9.0; float d = distance(vCW.xz, P.xy);
            float ring = exp(-pow((d - r) / 0.7, 2.0)) * 0.8; float after = (1.0 - smoothstep(r - 0.5, r + 0.5, d)) * exp(-age * 1.1) * 0.22;
            sc += vec3(0.45, 0.95, 1.0) * (ring + after) * (1.0 - smoothstep(11.0, 17.0, d)); }
          gl_FragColor.rgb += sc * ${son.toFixed(2)};
        }
        float dep = -vCW.y;
        if (dep > 0.05) {
          vec2 q = vCW.xz * 0.5;
          float c1 = abs(sin(q.x * 1.7 + sin(q.y * 1.3 + uCT * 0.8) * 1.4 + uCT * 0.5));
          float c2 = abs(sin(q.y * 1.9 + sin(q.x * 1.1 - uCT * 0.6) * 1.6 - uCT * 0.45));
          float c = pow(1.0 - min(c1, c2), 16.0);
          gl_FragColor.rgb += vec3(0.7, 0.95, 1.0) * c * ${(0.09 * k).toFixed(3)} * smoothstep(0.0, 1.0, dep) * exp(-dep * 0.05);
        }`);
    };
    return mat;
  }
  const std = (o, k) => caustics(new THREE.MeshStandardMaterial({ roughness: 0.95, ...o }), k);

  // ---- light: a sun high above the water
  const hemi = new THREE.HemisphereLight(0xbfe9ff, 0x2a4a6a, 1.15); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xe8f6ff, 1.6); sun.position.set(30, 100, 20); scene.add(sun, sun.target);
  const camFill = new THREE.PointLight(0xcfeaff, 6, 12, 1.6); camFill.position.set(0, 0.5, 0); camera.add(camFill);

  // ---- the sea floor
  {
    const geo = new THREE.PlaneGeometry(220, 70, lowQuality ? 330 : 440, lowQuality ? 105 : 140);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    const zc = [[0, 0x55507e], [16, 0x3b6a7c], [50, 0x7e9db4], [82, 0xb9b8a4], [98, 0xead0c8], [124, 0xf0e6d4], [146, 0xf8f4ea]].map(([x, h]) => [x, new THREE.Color(h)]);
    const rock = new THREE.Color(0x3e8c95), rockHi = new THREE.Color(0x7ccfc6), moss = new THREE.Color(0xe2cf3e), pink = new THREE.Color(0xf4a3bd), yel = new THREE.Color(0xf6d665);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + 75 + 40, z = pos.getZ(i) + 12;   // plane spans x -35..185
      pos.setX(i, x - 75); const h = ground(x, z); pos.setY(i, h);
      let j = 0; while (j < zc.length - 1 && x > zc[j + 1][0]) j++;
      c.copy(zc[j][1]); if (j < zc.length - 1) c.lerp(zc[j + 1][1], smooth(zc[j + 1][0] - 4, zc[j + 1][0] + 2, x));
      // coral meadow patches in the jellyfish field
      if (x > 99 && x < 124) { const nn = Math.sin(x * 0.45 + Math.sin(z * 0.3) * 2) * Math.sin(z * 0.37 + x * 0.1); if (nn > 0.35) c.lerp(Math.floor(x * 0.1 + z * 0.13) % 2 ? pink : yel, Math.min(1, (nn - 0.35) * 2.5) * 0.7); }
      // rock walls at the sides, moss on top
      const dz = Math.max(0, -z, z - 24), wall = smooth(0.5, 3, dz) + (x < 0 ? smooth(0, 3, -x) : 0);
      if (wall > 0) { c.lerp(rock, Math.min(1, wall)); c.lerp(rockHi, Math.min(1, wall) * smooth(0, 1, (h - baseH(x)) / wallH(x)) * 0.6); if (h - baseH(x) > wallH(x) * 0.82 && n2(x * 2, z * 2) > 0.1) c.lerp(moss, 0.75); }
      const grain = 0.94 + 0.12 * Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453 % 1);
      col.set([c.r * grain, c.g * grain, c.b * grain], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    scene.add(new THREE.Mesh(geo, caustics(new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true }), 1, 0.45)));
  }

  // ---- big, calm rock forms (shared helper): soft, slightly lumpy, moss on top
  const rockMat = std({ vertexColors: true, roughness: 1 });
  function rockForm(x, z, sx, sy, sz, seed = 1, mossy = true) {
    const g = new THREE.IcosahedronGeometry(1, 4);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
      const k = 0.88 + 0.12 * Math.sin(X * 2.1 + seed) * Math.sin(Y * 2.4 + seed * 0.7) + 0.05 * Math.sin(Z * 5 + seed);
      p.setXYZ(i, X * k, Y * k, Z * k);
      c.set(0x3f8f98).lerp(new THREE.Color(0x86d6cc), (Y + 1) / 2 * 0.7);
      if (mossy && Y > 0.6 + 0.15 * Math.sin(X * 3 + seed)) c.set(0xe4d040);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, rockMat); m.scale.set(sx, sy, sz); m.position.copy(W(x, z, ground(x, z) + sy * 0.35)); m.rotation.y = seed;
    scene.add(m); return m;
  }
  // pillars like stone flowers, here and there along the walls
  function pillar(x, z, h, r, seed) {
    const pts = []; for (let i = 0; i <= 26; i++) { const u = i / 26; let w = r * (0.82 + 0.18 * Math.sin(u * 8 + seed)); if (u > 0.85) w *= 1.0 + (u - 0.85) * 3 - Math.max(0, u - 0.95) * 30; pts.push(new THREE.Vector2(Math.max(0.05, w), u * h)); }
    const g = new THREE.LatheGeometry(pts, 26); const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const u = p.getY(i) / h, ang = Math.atan2(p.getZ(i), p.getX(i)); const k = 1 + 0.07 * Math.sin(ang * 3 + u * 6 + seed); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
      c.set(0x6cc4c0).lerp(new THREE.Color(0xf2f4ee), 1 - smooth(0.0, 0.3, u)); const mn = Math.sin(ang * 4 + seed) * Math.sin(u * 20 + seed); if (u > 0.9 || mn > 0.75) c.set(0xe2d23c); col.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, rockMat); m.position.copy(W(x, z, ground(x, z) - 0.4)); m.rotation.y = seed; scene.add(m); return m;
  }

  // ---- 1. the Sea Witch's cave
  const altars = {}, cave = {};
  {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(14, 48, 24, Math.PI + 0.55, Math.PI * 2 - 1.1, 0, Math.PI * 0.5),
      std({ color: 0x3a3570, side: THREE.BackSide, roughness: 1 }, 0.6));
    dome.position.copy(W(6.5, 12, -10.6)); dome.scale.set(1, 0.72, 1); scene.add(dome);
    // a hole in the roof lets in a little light
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 3.2, 10, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    shaft.position.copy(W(7, 12, -5)); scene.add(shaft);
    // the Witch: a great, soft octopus with a lantern of gathered gifts
    const wg = new THREE.Group(); wg.position.copy(W(WITCH.x, WITCH.z, ground(WITCH.x, WITCH.z))); scene.add(wg);
    const skin = new THREE.MeshStandardMaterial({ color: 0x6a3d9a, roughness: 0.5, emissive: 0x2a0f4a, emissiveIntensity: 0.6 });
    const mantle = new THREE.Mesh(new THREE.SphereGeometry(1.5, 32, 24), skin); mantle.scale.set(1, 1.35, 1); mantle.position.y = 4.1; wg.add(mantle);
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xffe27a });
    for (const k of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), eyeM); e.position.set(0.55 * k, 3.6, 1.3); mantle.parent.add(e); }
    cave.tentacles = [];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, tg = new THREE.Group(); tg.position.set(Math.cos(a) * 0.9, 2.9, Math.sin(a) * 0.9); tg.rotation.y = -a; wg.add(tg);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.9, -1.2, 0), new THREE.Vector3(2.0, -2.2, 0.3), new THREE.Vector3(3.2, -2.7, -0.2)]);
      const t = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.22, 10), skin);
      const pos = t.geometry.attributes.position; // taper
      for (let j = 0; j < pos.count; j++) { const v = new THREE.Vector3().fromBufferAttribute(pos, j); const u = Math.min(1, v.length() / 4.2); const c = curve.getPoint(u); v.sub(c).multiplyScalar(1 - u * 0.8).add(c); pos.setXYZ(j, v.x, v.y, v.z); }
      t.geometry.computeVertexNormals(); tg.add(t); cave.tentacles.push(tg);
    }
    const jarM = new THREE.MeshStandardMaterial({ color: 0xcfe9ff, emissive: 0xb8e0ff, emissiveIntensity: 1.2, transparent: true, opacity: 0.75 });
    cave.jar = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 18), jarM); cave.jar.position.set(1.8, 1.6, 0); wg.add(cave.jar); cave.jarM = jarM;
    cave.light = new THREE.PointLight(0xc9a8ff, 30, 22, 1.6); cave.light.position.set(1, 4, 0); wg.add(cave.light);
    cave.witch = wg;
    // the three altars where an ability is given up
    for (const k of ['hands', 'sight', 'tail']) {
      const A = ALTARS[k], col = { hands: 0xe0503f, sight: 0x3d86e0, tail: 0xf0c03a }[k];
      const g = new THREE.Group(); g.position.copy(W(A.x, A.z, ground(A.x, A.z))); scene.add(g);
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.9, 28, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), std({ color: 0xf3e6dc, roughness: 0.6, side: THREE.DoubleSide }));
      shell.scale.set(1, 0.55, 1); shell.position.y = 0.55; g.add(shell);
      const orbM = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.3 });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), orbM); orb.position.y = 0.9; g.add(orb);
      const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture(k, '#ffffff'), transparent: true, depthWrite: false, fog: false }));
      icon.scale.setScalar(0.9); icon.position.y = 2.1; g.add(icon);
      const light = new THREE.PointLight(col, 8, 7, 1.5); light.position.y = 1.3; g.add(light);
      altars[k] = { g, orb, orbM, light, icon };
    }
    // the door out of the cave
    cave.door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 9, 30, 1, 8, 12), std({ color: 0x4a447e }, 0.5));
    cave.door.position.copy(W(16, 12, -11 + 4.5)); scene.add(cave.door);
  }

  // ---- 2. the Dark Trench: walls of kelp; glowing coral marks the gaps (only for those who can see)
  const kelp = { mat: null }; const guides = []; const kelpFade = { value: 0 };
  {
    const blade = new THREE.PlaneGeometry(0.42, 1, 1, 12); blade.translate(0, 0.5, 0);
    const mat = caustics(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide, vertexColors: false }), 0.6, 1.1);
    const ob = mat.onBeforeCompile;
    mat.onBeforeCompile = sh => { ob(sh); sh.vertexShader = 'uniform float uCT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float sw = sin(uCT * 1.1 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5) * position.y * position.y * 0.6;
        transformed.x += sw; transformed.z += sw * 0.6;`);
      // blades right in front of the camera dissolve, so the kelp never blocks your view
      sh.uniforms.uFade = kelpFade;
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform float uFade;
float bayer(vec2 p){ p = mod(floor(p), 4.0); return mod(p.x*8.0 + p.y*4.0 + p.x*p.y*3.0, 16.0)/16.0; }
void main() {
        float cd = distance(vCW, cameraPosition);
        float fade = max(1.0 - smoothstep(1.0, 2.6, cd), 0.6 * (1.0 - smoothstep(uFade - 1.4, uFade - 0.4, cd)));
        if (bayer(gl_FragCoord.xy) < fade) discard;`); };
    const list = [];
    let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (const w of WALLS) for (let z = Math.max(-1, w.z0); z < Math.min(25, w.z1); z += 0.28) for (let r = 0; r < 2; r++) {
      const x = (w.x0 + w.x1) / 2 + (rnd() - 0.5) * 1.3, zz = z + (rnd() - 0.5) * 0.3, h = 6 + rnd() * 5;
      list.push([x, zz, h, rnd()]);
    }
    const inst = new THREE.InstancedMesh(blade, mat, list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), c = new THREE.Color();
    list.forEach(([x, z, h, r], i) => { e.set(0, r * 6, (r - 0.5) * 0.15); q.setFromEuler(e); m4.compose(W(x, z, ground(x, z) - 0.2), q, sc.set(1, h, 1)); inst.setMatrixAt(i, m4); inst.setColorAt(i, c.set(0x5d8a34).lerp(new THREE.Color(0xc9b24a), r * 0.6)); });
    scene.add(inst); kelp.mat = mat;
    const gm = new THREE.MeshStandardMaterial({ color: 0x9ffcff, emissive: 0x5ff0ff, emissiveIntensity: 1.6 });
    const ggeo = new THREE.IcosahedronGeometry(0.28, 2);
    for (const [gx, gz] of GAPS) {
      const grp = new THREE.Group(); scene.add(grp);
      for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(ggeo, gm); const zz = gz + side * (2.1 + i * 0.12), yy = ground(gx, zz) + 0.25 + i * 0.35;
        b.position.copy(W(gx - 0.9 + i * 0.25, zz, yy)); b.scale.setScalar(1 - i * 0.15); grp.add(b);
      }
      const l = new THREE.PointLight(0x7ff6ff, 10, 9, 1.5); l.position.copy(W(gx - 1, gz, ground(gx, gz) + 1.5)); grp.add(l);
      guides.push(grp);
    }
  }

  // ---- 3. the Current: a canyon, a rope along the floor, rocks to shelter behind
  const streaks = [];
  {
    // rope with posts, sagging between them
    const pts = [];
    for (let x = 51; x <= 82; x += 0.5) { const seg = ((x - 51) % 6) / 6; pts.push(W(x, SC.ROPE_Z, ground(x, SC.ROPE_Z) + 0.55 - Math.sin(seg * Math.PI) * 0.25)); }
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.06, 8), std({ color: 0xe6c98f, roughness: 0.9 })));
    const postM = std({ color: 0x9a7a55 });
    for (let x = 51; x <= 82; x += 6) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.9, 10), postM); p.position.copy(W(x, SC.ROPE_Z, ground(x, SC.ROPE_Z) + 0.35)); scene.add(p); }
    // big rocks: the water is calm just behind them
    EDDIES.forEach(([ex, ez], i) => rockForm(ex + 1.9, ez, 1.5, 2.2, 1.6, i * 2.3 + 1));
    // streaks of water rushing back toward the cave
    const sm = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const sg = new THREE.PlaneGeometry(1.6, 0.03);
    for (let i = 0; i < (lowQuality ? 50 : 90); i++) { const m = new THREE.Mesh(sg, sm); m.userData = { x: 52 + Math.random() * 30, z: 1 + Math.random() * 22, y: 0.3 + Math.random() * 5, sp: 5 + Math.random() * 4 }; scene.add(m); streaks.push(m); }
  }

  // ---- 4. the Clam Gate: a wall of rock, a giant clam that opens, a lever, a plate on the far side
  const gate = {};
  {
    const wallM = std({ color: 0x3f8f98 });
    for (const [z0, z1] of [[-3, GATE.z0], [GATE.z1, 27]]) {
      const g = new THREE.BoxGeometry(1.4, 8, z1 - z0, 2, 10, 16); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1.2 - (y + 4) / 8 * 0.4) + Math.sin(p.getZ(i) * 1.3 + y) * 0.15); }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, wallM); m.position.copy(W(90, (z0 + z1) / 2, ground(90, 12) + 3.6)); scene.add(m);
    }
    // the clam: two ridged halves hinged at the bottom of the opening
    const ridged = (top) => {
      const g = new THREE.SphereGeometry(3.2, 40, 16, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2);
      const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
      for (let i = 0; i < p.count; i++) { const X = p.getX(i), Z = p.getZ(i), a = Math.atan2(Z, X); const r = 1 + 0.05 * Math.abs(Math.sin(a * 9)); p.setX(i, X * r); p.setZ(i, Z * r); c.set(0xf0e2e6).lerp(new THREE.Color(0xd99ab8), 0.5 + 0.5 * Math.sin(a * 9)); col.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;   // (keep the sphere's own normals: recomputing them breaks at the pole)
    };
    const cm = std({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
    gate.g = new THREE.Group(); gate.g.position.copy(W(90, 12, ground(90, 12) + 0.2)); scene.add(gate.g);
    gate.top = new THREE.Group(); gate.top.position.set(0, 0, 0); gate.g.add(gate.top);
    const t = new THREE.Mesh(ridged(true), cm); t.scale.set(0.35, 1.0, 1); t.position.set(0, 0, 0); gate.top.add(t);
    gate.bot = new THREE.Mesh(ridged(false), cm); gate.bot.scale.set(0.35, 0.25, 1); gate.g.add(gate.bot);
    gate.pearlM = new THREE.MeshStandardMaterial({ color: 0xfff6ea, emissive: 0xffe6c0, emissiveIntensity: 0.4, roughness: 0.2 });
    gate.pearl = new THREE.Mesh(new THREE.SphereGeometry(0.55, 28, 20), gate.pearlM); gate.pearl.position.set(0, 0.6, 0); gate.g.add(gate.pearl);
    gate.light = new THREE.PointLight(0xffe6c0, 4, 12, 1.5); gate.light.position.set(0, 2, 0); gate.g.add(gate.light);
    // the lever: a coral post with a pearl handle
    gate.lever = new THREE.Group(); gate.lever.position.copy(W(LEVER.x, LEVER.z, ground(LEVER.x, LEVER.z))); scene.add(gate.lever);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.3, 14), std({ color: 0xee8a9c })); post.position.y = 0.65; gate.lever.add(post);
    gate.arm = new THREE.Group(); gate.arm.position.y = 1.3; gate.lever.add(gate.arm);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 10), std({ color: 0xf6d6a0 })); stick.position.y = 0.65; gate.arm.add(stick);
    gate.knobM = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffd28a, emissiveIntensity: 0.8 });
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), gate.knobM); knob.position.y = 1.35; gate.arm.add(knob);
    gate.leverLight = new THREE.PointLight(0xffd28a, 5, 6, 1.6); gate.leverLight.position.y = 2.6; gate.lever.add(gate.leverLight);
    // the plate: a shell disc that glows when someone stays on it
    gate.plateM = new THREE.MeshStandardMaterial({ color: 0xf2e7d8, emissive: 0x9fe8ff, emissiveIntensity: 0.15, roughness: 0.5 });
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.22, 40), gate.plateM); plate.position.copy(W(PLATE_FAR.x, PLATE_FAR.z, ground(PLATE_FAR.x, PLATE_FAR.z) + 0.1)); scene.add(plate);
    gate.plateRing = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.5, 48), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.6, side: THREE.DoubleSide })); gate.plateRing.rotation.x = -Math.PI / 2;
    gate.plateRing.position.copy(plate.position).add(new THREE.Vector3(0, 0.13, 0)); scene.add(gate.plateRing);
    gate.plateLight = new THREE.PointLight(0x9fe8ff, 0, 7, 1.6); gate.plateLight.position.copy(plate.position).add(new THREE.Vector3(0, 1.5, 0)); scene.add(gate.plateLight);
  }

  // ---- 5. the Jellyfish (meshes moved by the game from the sim's positions) and the coral meadow
  const jellies = [];
  const bellG = new THREE.SphereGeometry(0.55, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const tentG = new THREE.CylinderGeometry(0.018, 0.004, 1.7, 4, 10, true);
  function makeJelly(i) {
    const col = [0xffa6d6, 0xbfe8ff, 0xd8b8ff][i % 3];
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.9, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
    const g = new THREE.Group(); const bell = new THREE.Mesh(bellG, mat); g.add(bell);
    for (let k = 0; k < 7; k++) { const t = new THREE.Mesh(tentG, mat); t.position.set(Math.cos(k) * 0.28, -0.85, Math.sin(k) * 0.28); g.add(t); }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 })); glow.scale.setScalar(2.4); g.add(glow);
    g.userData = { mat, glow, bell, col: new THREE.Color(col) };
    scene.add(g); return g;
  }
  const GLOW = glowTexture();
  {
    let sd = 41; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const cols = [0xff9fbe, 0xffd75e, 0xffb38a, 0x8fe6cf, 0xf4a6c8].map(c => new THREE.Color(c));
    const fanG = new THREE.CircleGeometry(0.9, 18, 0, Math.PI), spongeG = new THREE.IcosahedronGeometry(0.6, 3), tubeG = new THREE.CapsuleGeometry(0.14, 0.8, 4, 10);
    const kinds = [[fanG, []], [spongeG, []], [tubeG, []]];
    for (let i = 0; i < 60; i++) {
      const x = 99 + rnd() * 40, z = 0.5 + rnd() * 23, k = rnd() < 0.2 ? 1 : (rnd() < 0.5 ? 0 : 2), c = cols[Math.floor(rnd() * cols.length)];
      if (x > 138) continue;
      if (k === 2) { for (let j = 0; j < 5; j++) kinds[2][1].push([x + (rnd() - 0.5) * 0.8, z + (rnd() - 0.5) * 0.8, 0.5 + rnd(), c, 0]); }
      else kinds[k][1].push([x, z, k === 1 ? 0.5 + rnd() * 0.6 : 1 + rnd() * 1.3, c, rnd() * 6]);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
    kinds.forEach(([geo, list], ki) => {
      const inst = new THREE.InstancedMesh(geo, std({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide }, 0.8), list.length);
      list.forEach(([x, z, s, c, ry], i) => { e.set(0, ry, 0); q.setFromEuler(e); const y = ground(x, z) + (ki === 1 ? s * 0.2 : ki === 2 ? s * 0.5 : 0); m4.compose(W(x, z, y), q, ki === 1 ? sc.set(s, s * 0.6, s) : sc.set(s, s, s)); inst.setMatrixAt(i, m4); inst.setColorAt(i, c); });
      scene.add(inst);
    });
  }

  // ---- 6. up to the shore: light shafts, fish, the surface, the beach and its stone pillars
  const shafts = [];
  {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vUv; void main(){ float a = smoothstep(0.0, 1.0, vUv.y) * (0.3 + 0.7*pow(abs(sin(vUv.x*3.14159*3.0)), 3.0)); gl_FragColor = vec4(vec3(0.85,0.97,1.0), a*0.13); }`,
    });
    const g = new THREE.CylinderGeometry(1.4, 4.2, 14, 24, 1, true); g.translate(0, -7, 0);
    for (let i = 0; i < 12; i++) { const sh = new THREE.Mesh(g, mat); const x = 52 + i * 8 + Math.sin(i * 2.3) * 3, z = 3 + ((i * 11) % 18); sh.position.copy(W(x, z, 0)); sh.rotation.set(0.22, i, 0.12); scene.add(sh); shafts.push({ sh, ph: i * 1.7 }); }
  }
  const schools = [];
  {
    const fishG = new THREE.ConeGeometry(0.1, 0.38, 6); fishG.rotateZ(-Math.PI / 2); fishG.scale(1, 1.4, 0.45);
    const pals = [[0xffe14d, 0xffffff], [0x3d7bff, 0xffd34d], [0xff8f6b, 0xffffff]];
    [[64, 20, 4], [108, 4, 5], [132, 18, 6], [118, 20, 4], [38, 4, 3]].forEach(([cx, cz, r], s3) => {
      const n = 50, pal = pals[s3 % 3];
      const inst = new THREE.InstancedMesh(fishG, std({ color: 0xffffff, roughness: 0.6 }, 0.5), n);
      for (let i = 0; i < n; i++) inst.setColorAt(i, new THREE.Color(i % 3 ? pal[0] : pal[1]));
      inst.frustumCulled = false; scene.add(inst);
      schools.push({ inst, offs: Array.from({ length: n }, () => [Math.random() * 6.28, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 1.4, 0.8 + Math.random() * 0.4]), cx, cz, r, sp: 0.25 + s3 * 0.04, y: Math.max(ground(cx, cz) + 3, -6) });
    });
  }
  // the beach: stone pillars with yellow moss, rocks, a blue sky
  {
    let sd = 9; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    [[152, -3, 13], [158, 26, 17], [163, 4, 10], [168, 20, 15], [156, 10, 0], [172, 12, 19], [149, 28, 9], [176, -1, 14]].forEach(([x, z, h], i) => { if (h) pillar(x, z, h, 1.1 + rnd() * 0.6, i * 1.7); });
    [[150, 2, 1.4], [154, 22, 1.8], [161, 15, 1.2], [166, 7, 1.6]].forEach(([x, z, s], i) => rockForm(x, z, s * 1.3, s * 0.8, s, i + 7));
    // a few pillars rising out of the deep, too
    [[30, -3, 11], [66, 27, 12], [104, -2, 9], [116, 26, 10], [136, -2, 10]].forEach(([x, z, h], i) => pillar(x, z, h, 1.3, i * 3.1 + 2));
  }
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position = p.xyww; }`,
    fragmentShader: `uniform float uDawn; varying vec3 vD; void main(){ float h = clamp(vD.y, 0.0, 1.0);
      vec3 top = mix(vec3(0.02,0.36,0.93), vec3(0.98,0.6,0.45), uDawn*0.6), hor = mix(vec3(0.3,0.7,1.0), vec3(1.0,0.82,0.6), uDawn);
      vec3 c = mix(hor, top, pow(h, 0.5)); float s = max(dot(vD, normalize(vec3(0.6,0.5,-0.3))), 0.0); c += vec3(1.0,0.95,0.85) * (smoothstep(0.9985,0.9992,s) + pow(s, 80.0)*0.25);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, uniforms: { uDawn: { value: 0 } },
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 20), skyMat); scene.add(sky);
  const gulls = [];
  {
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, -0.6, 0.15, 0.1, -0.25, 0, -0.08, 0, 0, 0, 0.6, 0.15, 0.1, 0.25, 0, -0.08]), 3));
    const gm = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false });
    for (let i = 0; i < 6; i++) { const g = new THREE.Mesh(wing.clone(), gm); g.scale.setScalar(1.5); scene.add(g); gulls.push({ g, ph: Math.random() * 6, r: 8 + Math.random() * 10, h: 10 + Math.random() * 6, cx: 160 + Math.random() * 10, cz: 6 + Math.random() * 12 }); }
  }

  // ---- the surface of the sea
  const waterU = { uTime, uSky: { value: new THREE.Color(0x6fc4ff) } };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(500, 300, 1, 1), new THREE.ShaderMaterial({
    uniforms: waterU, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uSky; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 q = vW.xz*0.6 + vec2(uTime*0.25, uTime*0.18); float r = vn(q)*vn(q*2.3+5.0);
        vec3 v = normalize(cameraPosition - vW);
        if (cameraPosition.y < vW.y) {
          float win = smoothstep(0.3, 0.95, -v.y);
          vec3 c = mix(vec3(0.25,0.75,0.9), vec3(0.92,1.0,1.0), win*0.8 + r*0.4);
          gl_FragColor = vec4(c, 0.9);
        } else {
          float fres = pow(1.0 - max(v.y, 0.0), 4.0);
          vec3 c = mix(vec3(0.08,0.72,0.86), uSky, fres*0.7) + vec3(r*0.18);
          float shore = smoothstep(${(SC.SHORE_X - 77).toFixed(1)}, ${(SC.SHORE_X - 73).toFixed(1)}, vW.x);
          c = mix(c, vec3(1.0), shore * (0.5 + 0.5*sin(vW.z*0.8 + uTime*1.5)) * 0.6);
          gl_FragColor = vec4(c, mix(0.82, 0.55, shore));
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, SEA, 0); scene.add(water);

  // ---- particles: bubbles and song rings
  const fx = {};
  {
    const bubM = new THREE.SpriteMaterial({ map: glowTexture('rgba(230,250,255,1)'), transparent: true, depthWrite: false, opacity: 0.7 });
    const pool = []; for (let i = 0; i < 160; i++) { const s = new THREE.Sprite(bubM); s.visible = false; s.scale.setScalar(0.12); scene.add(s); pool.push({ s, life: 0, v: new THREE.Vector3() }); }
    let k = 0;
    fx.bubble = (p, n = 1) => { for (let i = 0; i < n; i++) { const b = pool[k++ % pool.length]; b.s.position.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3)); b.v.set((Math.random() - 0.5) * 0.2, 0.8 + Math.random() * 0.8, (Math.random() - 0.5) * 0.2); b.life = 2 + Math.random() * 2; b.s.visible = true; b.s.scale.setScalar(0.06 + Math.random() * 0.12); } };
    const ringG = new THREE.RingGeometry(0.92, 1.0, 64);
    const rings = []; for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: 0xcff6ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.visible = false; scene.add(m); rings.push({ m, life: 0, max: 1, r: 1 }); }
    let rk = 0;
    // a song ring: a circle of light that spreads out flat from someone singing or talking
    fx.ring = (p, r, color = 0xcff6ff) => { const g = rings[rk++ % rings.length]; g.m.position.copy(p); g.m.rotation.x = -Math.PI / 2; g.m.material.color.setHex(color); g.life = 0; g.max = 1.4; g.r = r; g.m.visible = true; };
    fx.update = dt => {
      for (const b of pool) if (b.life > 0) { b.life -= dt; b.s.position.addScaledVector(b.v, dt); if (b.s.position.y > SEA - 0.05 || b.life <= 0) { b.life = 0; b.s.visible = false; } }
      for (const g of rings) if (g.m.visible) { g.life += dt; const k = g.life / g.max; if (k >= 1) { g.m.visible = false; continue; } g.m.scale.setScalar(0.4 + g.r * k); g.m.material.opacity = (1 - k) * 0.7; }
    };
  }

  // ---- post: bloom, then the grade (colour, vignette, the soft world of someone without sight)
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.45, 0.6, 0.72); composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uBlur: { value: 0 }, uRes: { value: new THREE.Vector2(1280, 720) }, uWhite: { value: 0 }, uFlash: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uBlur, uWhite, uFlash; uniform vec2 uRes; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec4 c = texture2D(tDiffuse, vUv);
        if (uBlur > 0.001) {
          // without Sight: a soft, frosted world — colours stay, edges melt (never dark)
          vec2 px = 1.0 / uRes * (2.0 + 16.0 * uBlur);
          vec4 acc = vec4(0.0); float wsum = 0.0;
          for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) { float w = exp(-float(i*i + j*j) / 8.0); acc += texture2D(tDiffuse, vUv + vec2(float(i), float(j)) * px) * w; wsum += w; }
          vec4 b = acc / wsum;
          float l = dot(b.rgb, vec3(0.299,0.587,0.114));
          b.rgb = mix(b.rgb, vec3(l), 0.25*uBlur) + vec3(0.05,0.08,0.1)*uBlur;
          c = mix(c, b, clamp(uBlur, 0.0, 1.0));
        }
        float l = dot(c.rgb, vec3(0.299,0.587,0.114));
        c.rgb = mix(vec3(l), c.rgb, 1.12);
        float r = length(vUv-0.5)*1.4; c.rgb *= mix(1.0, smoothstep(1.2, 0.3, r), 0.28);
        c.rgb = mix(c.rgb, vec3(1.0, 0.75, 0.85), uFlash*0.35);
        c.rgb = mix(c.rgb, vec3(0.95,0.98,1.0), uWhite);
        c.rgb += (hash(vUv*1000.0+uTime)-0.5)*0.012;
        gl_FragColor = c; }`,
  });
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  function resize(w, h) { renderer.setSize(w, h); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); grade.uniforms.uRes.value.set(w, h); }

  // ---- every frame
  function update(dt, time, st) {
    uTime.value = time; grade.uniforms.uTime.value = time; kelpFade.value = st.focusDist || 0;
    sonU.uSonOn.value = st.echo ? 1 : 0;
    (st.sonar || []).slice(-4).forEach((p, i) => sonU.uSon.value[i].set(p.x - 75, p.z - 12, p.t, 1));
    const cx = camera.position.x + 75, under = camera.position.y < SEA - 0.02;
    if (under) {
      const L = lookAt(cx);
      scene.fog.color.copy(L.color); scene.fog.density = L.density * (st.blind ? 1.5 : 1); scene.background = L.color; sky.visible = false;
      hemi.intensity = THREE.MathUtils.lerp(0.75, 1.1, smooth(0, 140, cx)); sun.intensity = THREE.MathUtils.lerp(0.6, 1.3, smooth(0, 140, cx));
      // the Dark Trench: pitch dark for eyes; someone without sight feels it by echo instead
      const tk = smooth(15.5, 19, cx) * (1 - smooth(47, 51, cx));
      if (tk > 0 && (st.dark || st.echo)) {
        scene.fog.color.lerp(_c2.set(st.echo ? 0x020a16 : 0x01040a), tk); scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, st.echo ? 0.07 : 0.2, tk);
        scene.background = scene.fog.color; hemi.intensity *= 1 - 0.85 * tk; sun.intensity *= 1 - 0.9 * tk;
        camFill.intensity = 6 * (1 - (st.echo ? 0.4 : 0.55) * tk);
      } else camFill.intensity = 6;
      bloom.strength = THREE.MathUtils.lerp(0.45, 0.18, smooth(110, 145, cx)); renderer.toneMappingExposure = THREE.MathUtils.lerp(1.05, 0.9, smooth(120, 146, cx));
    } else {
      scene.fog.color.set(0xa8dcff); scene.fog.density = 0.004; scene.background = null; sky.visible = true;
      hemi.intensity = 1.05; sun.intensity = 1.6; bloom.strength = 0.1; renderer.toneMappingExposure = 0.82;
    }
    skyMat.uniforms.uDawn.value = st.dawn || 0;
    // cave: the door sinks when everyone has chosen; the Witch sways
    cave.door.position.y = THREE.MathUtils.lerp(cave.door.position.y, st.doorOpen ? -20 : -6.5, dt * 0.8);
    cave.tentacles.forEach((t, i) => { t.rotation.z = Math.sin(time * 0.9 + i) * 0.18; t.rotation.x = Math.sin(time * 0.7 + i * 2) * 0.1; });
    cave.witch.position.y = ground(WITCH.x, WITCH.z) + Math.sin(time * 0.8) * 0.15;
    cave.jarM.emissiveIntensity = 1 + 0.3 * Math.sin(time * 2);
    for (const k in altars) { const A = altars[k]; A.orb.position.y = 0.95 + Math.sin(time * 1.5 + k.length) * 0.08; A.icon.material.opacity = st.doorOpen ? 0.25 : 1; }
    kelp.mat && 0;
    // gate
    const gk = st.gateK || 0;
    gate.top.rotation.z = -gk * 1.25; gate.bot.rotation.z = gk * 0.2;
    gate.top.position.y = gk * 0.3;
    gate.pearlM.emissiveIntensity = 0.3 + gk * 0.5; gate.light.intensity = 3 + gk * 5;
    gate.arm.rotation.z = st.leverOn ? -0.9 : 0; gate.knobM.emissiveIntensity = st.leverOn ? 2 : 0.6 + 0.4 * Math.sin(time * 3);
    gate.plateM.emissiveIntensity = st.plateOn ? 1.4 : 0.15; gate.plateLight.intensity = st.plateOn ? 10 : 0; gate.plateRing.material.opacity = st.plateOn ? 0.9 : 0.35 + 0.25 * Math.sin(time * 3);
    // the current
    for (const m of streaks) { const u = m.userData; u.x -= u.sp * dt; if (u.x < 52) u.x = 81; m.position.copy(W(u.x, u.z, ground(u.x, u.z) + u.y)); m.lookAt(camera.position); m.rotation.z = 0; }
    for (const s of shafts) { s.sh.visible = under; s.sh.rotation.z = 0.12 + Math.sin(time * 0.2 + s.ph) * 0.06; }
    for (const sc of schools) {
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
      sc.offs.forEach(([ph, dr, dy, spd], i) => { const a = time * sc.sp * spd + ph * 0.25 + i * 0.02, rr = sc.r + dr; p.copy(W(sc.cx + Math.cos(a) * rr, sc.cz + Math.sin(a) * rr, sc.y + dy + Math.sin(a * 3 + ph) * 0.15)); e.set(0, -a + Math.PI, Math.sin(time * 9 + ph) * 0.15); q.setFromEuler(e); m4.compose(p, q, one); sc.inst.setMatrixAt(i, m4); });
      sc.inst.instanceMatrix.needsUpdate = true;
    }
    for (const g of gulls) { const a = time * 0.18 + g.ph; g.g.position.copy(W(g.cx + Math.cos(a) * g.r, g.cz + Math.sin(a) * g.r * 0.6, g.h)); g.g.rotation.set(0, -a, 0); const f = Math.sin(time * 6 + g.ph) * 0.35, p = g.g.geometry.attributes.position; p.setY(1, 0.15 + f); p.setY(4, 0.15 + f); p.needsUpdate = true; }
    // jellyfish
    const J = st.jel || [];
    while (jellies.length < J.length) jellies.push(makeJelly(jellies.length));
    J.forEach((j, i) => {
      const g = jellies[i], u = g.userData; const y = ground(j.x, j.z) + 2.2 + Math.sin(time * 1.2 + i) * 0.4;
      g.position.lerp(W(j.x, j.z, y), 1 - Math.exp(-dt * 8)); if (!g.userData.placed) { g.position.copy(W(j.x, j.z, y)); g.userData.placed = true; }
      const pulse = Math.sin(time * 2.5 + i); u.bell.scale.set(1 + pulse * 0.1, 1 - pulse * 0.08, 1 + pulse * 0.1);
      const calm = j.calm > 0; u.mat.emissiveIntensity = calm ? 0.25 : 1.0; u.glow.material.opacity = calm ? 0.15 : 0.55;
    });
    fx.update(dt);
    return { under };
  }

  return { renderer, scene, camera, composer, grade, bloom, fx, guides, altars, resize, update, ground };
}
