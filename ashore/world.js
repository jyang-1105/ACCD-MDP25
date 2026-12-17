// Ashore — the place: one long stretch of sea floor from the Sea Witch's cave up to the beach.
// Cave -> Dark Trench (kelp walls) -> the Current (canyon, rope, rocks) -> the Clam Gate
// -> the Jellyfish -> up the slope, out of the water, onto white sand under a blue sky.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { blob, fbm, noise3, rng, paint, sections, taperTube, mergeLoose, spotTex, PLANK_TEX, FIN_TEX, SCALE_TEX } from './models.js';
import { WALLS, GAPS, LURES, EDDIES, SHIP, DIAL, PORT, SYMBOLS, ALTARS, WITCH, C as SC } from './sim.js';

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

export function symbolTexture(kind, color = '#ffffff') {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  g.fillStyle = color; g.strokeStyle = color; g.lineWidth = 8; g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath();
  if (kind === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 22 : 52; g.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r); } g.closePath(); g.fill(); }
  else if (kind === 'moon') { g.arc(64, 64, 46, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(86, 50, 40, 0, Math.PI * 2); g.fill(); }
  else if (kind === 'shell') { g.moveTo(64, 112); for (let i = 0; i <= 6; i++) { const a = Math.PI + i * Math.PI / 6; g.lineTo(64 + Math.cos(a) * 54, 92 + Math.sin(a) * 64); } g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 6; for (let i = 1; i < 6; i++) { const a = Math.PI + i * Math.PI / 6; g.beginPath(); g.moveTo(64, 108); g.lineTo(64 + Math.cos(a) * 50, 92 + Math.sin(a) * 58); g.stroke(); } }
  else { g.ellipse(56, 64, 40, 24, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(88, 64); g.lineTo(118, 40); g.lineTo(118, 88); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(36, 58, 6, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// zone looks: fog colour and thickness by where the camera is
const LOOK = [
  [0, 0x231c5e, 0.05], [16, 0x0a2d52, 0.06], [50, 0x0d568f, 0.045], [82, 0x0f6ea3, 0.042], [98, 0x0f7fbd, 0.036], [124, 0x137fbf, 0.034], [146, 0x1f9ed6, 0.028],
];
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
function lookAt(x) {
  let i = 0; while (i < LOOK.length - 1 && x > LOOK[i + 1][0]) i++;
  const a = LOOK[i], b = LOOK[Math.min(LOOK.length - 1, i + 1)];
  const k = a === b ? 0 : smooth(b[0] - 5, b[0] + 3, x);
  return { color: _c1.set(a[1]).lerp(_c2.set(b[1]), k).clone(), density: THREE.MathUtils.lerp(a[2], b[2], k) };
}

// Underwater fog the way the sea looks: looking up toward the surface the water is bright and clear,
// looking down or far away it sinks into deep blue. (Replaces three.js's flat fog for every material.)
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogWorld;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogWorld = ( inverse( viewMatrix ) * mvPosition ).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogWorld;\n #ifdef FOG_EXP2\n  uniform float fogDensity;\n #else\n  uniform float fogNear; uniform float fogFar;\n #endif\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  vec3 fogC = fogColor;
  if ( cameraPosition.y < 0.0 ) {
    vec3 fdir = normalize( vFogWorld - cameraPosition );
    float up = smoothstep( -0.3, 0.9, fdir.y );
    vec3 surf = fogColor * 1.75 + vec3( 0.03, 0.13, 0.17 );
    vec3 deep = fogColor * 0.42;
    fogC = mix( deep, surf, up );
  }
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );
#endif`;

export function createWorld(container, { lowQuality = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowQuality ? 1 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 1500);
  scene.add(camera);
  scene.fog = new THREE.FogExp2(0x135f9c, 0.04);
  scene.background = new THREE.Color(0x135f9c);
  const uTime = { value: 0 }; function uTimeRef() { return uTime; }

  // caustics: moving light on everything under the water
  // echo: rings of sound that outline walls and floor (only for someone without sight, in the dark trench)
  const sonU = { uSon: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -99, 0)) }, uSonOn: { value: 0 } };
  function caustics(mat, k = 1, son = 0) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uCT = uTime; sh.uniforms.uSon = sonU.uSon; sh.uniforms.uSonOn = sonU.uSonOn;
      sh.vertexShader = 'varying vec3 vCW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vec4 cwp = vec4(transformed, 1.0);\n #ifdef USE_INSTANCING\n cwp = instanceMatrix * cwp;\n #endif\n vCW = (modelMatrix * cwp).xyz;');
      sh.fragmentShader = 'uniform float uCT; uniform vec4 uSon[4]; uniform float uSonOn; varying vec3 vCW;\nfloat chs(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }\nfloat cvn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(chs(i),chs(i+vec2(1,0)),f.x), mix(chs(i+vec2(0,1)),chs(i+vec2(1,1)),f.x), f.y); }\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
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
          vec2 q = vCW.xz * 0.42;
          float r1 = 1.0 - abs(cvn(q + vec2(uCT * 0.13, uCT * 0.07)) * 2.0 - 1.0);
          float r2 = 1.0 - abs(cvn(q * 1.37 + vec2(-uCT * 0.09, uCT * 0.11) + 7.3) * 2.0 - 1.0);
          float c = pow(r1 * r2, 7.0);
          gl_FragColor.rgb += vec3(0.75, 0.97, 1.0) * c * ${(0.32 * k).toFixed(3)} * smoothstep(0.0, 1.0, dep) * exp(-dep * 0.06);
        }`);
    };
    return mat;
  }
  const std = (o, k) => caustics(new THREE.MeshStandardMaterial({ roughness: 0.95, ...o }), k);

  // ---- light: a sun high above the water
  const deepDome = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uC: { value: new THREE.Color(0x0d568f) }, uT: uTimeRef() },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uC; uniform float uT; varying vec3 vD; void main(){
      float up = smoothstep(-0.3, 0.9, vD.y);
      vec3 c = mix(uC * 0.42, uC * 1.75 + vec3(0.03,0.13,0.17), up);
      float win = smoothstep(0.62, 0.98, vD.y); c += vec3(0.55,0.8,0.85) * win * win * 0.9;
      float rays = pow(abs(sin(atan(vD.z, vD.x) * 9.0 + uT * 0.15)), 18.0) * smoothstep(0.2, 0.8, vD.y) * 0.25; c += vec3(0.6,0.85,0.9) * rays;
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  deepDome.frustumCulled = false; scene.add(deepDome);
  const hemi = new THREE.HemisphereLight(0xbfe9ff, 0x2a4a6a, 1.15); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xe8f6ff, 1.6); sun.position.set(30, 100, 20); scene.add(sun, sun.target);
  if (!lowQuality) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 140 });
  }
  const camFill = new THREE.PointLight(0xcfeaff, 6, 12, 1.6); camFill.position.set(0, 0.5, 0); camera.add(camFill);

  // ---- the sea floor
  {
    const geo = new THREE.PlaneGeometry(220, 70, lowQuality ? 330 : 440, lowQuality ? 105 : 140);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    const zc = [[0, 0x55507e], [16, 0x3b6a7c], [50, 0x7e9db4], [82, 0xb9b8a4], [98, 0xe2c3bd], [124, 0xd9cdb4], [146, 0xf1ead9]].map(([x, h]) => [x, new THREE.Color(h)]);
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
      const grain = (0.94 + 0.12 * Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453 % 1)) * (x > 96 && x < 150 ? 0.86 + 0.14 * Math.sin(x * 2.1 + Math.sin(z * 0.55) * 2.2) : 1);
      col.set([c.r * grain, c.g * grain, c.b * grain], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    { const fl = new THREE.Mesh(geo, caustics(new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true }), 1, 0.25)); fl.receiveShadow = true; scene.add(fl); }
  }

  // ---- big, calm rock forms (shared helper): soft, slightly lumpy, moss on top
  const ROCK_GEO = [0, 1, 2, 3].map(v => {
    // a weathered boulder: layered noise, flattened base, ledges; colour darkens in hollows, moss and sponges on top
    const g = blob(22), p = g.attributes.position, sd = v * 7.3 + 1;
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
      let k = 1 + 0.36 * fbm(X * 1.1 + sd, Y * 1.1, Z * 1.1 - sd, 5) + 0.09 * Math.abs(noise3(X * 5 + sd, Y * 5, Z * 5)) - 0.05 * Math.abs(noise3(X * 12, Y * 12 + sd, Z * 12));
      const strata = 0.05 * Math.sin(Y * 14 + fbm(X * 2, Y, Z * 2 + sd) * 4);   // sediment ledges
      k += strata;
      let y = Y * k; if (y < -0.35) y = -0.35 + (y + 0.35) * 0.3;
      p.setXYZ(i, X * k, y, Z * k);
    }
    g.computeVertexNormals();
    const base = new THREE.Color(0x3f7f8a), hi = new THREE.Color(0x8fd2c8), deep = new THREE.Color(0x1e4552), moss = new THREE.Color(0xa8b048), pinkC = new THREE.Color(0xc9909e), white = new THREE.Color(0xeef2e6);
    paint(g, (c, x, y, z, nx, ny, nz) => {
      const r = Math.hypot(x, y, z), cav = THREE.MathUtils.clamp((r - 0.85) * 2.2, 0, 1);
      c.copy(deep).lerp(base, cav).lerp(hi, THREE.MathUtils.clamp((y + 0.3) * 0.6, 0, 1) * 0.55 * cav);
      const m = ny + 0.35 * fbm(x * 3 + sd, y * 3, z * 3, 3);
      if (m > 0.78) c.lerp(moss, THREE.MathUtils.clamp((m - 0.78) * 4, 0, 1) * 0.7);
      const sp = noise3(x * 9 + sd, y * 9, z * 9);
      const sp2 = noise3(x * 16 + sd, y * 16, z * 16); if (sp2 > 0.7) c.lerp(sp2 > 0.8 ? white : pinkC, 0.6);                      // barnacles and encrusting sponge
    });
    return g;
  });
  const rockMat = std({ vertexColors: true, roughness: 0.95 });
  function rockForm(x, z, sx, sy, sz, seed = 1, mossy = true) {
    const m = new THREE.Mesh(ROCK_GEO[Math.floor(Math.abs(seed * 3.7)) % 4], rockMat); m.scale.set(sx, sy, sz); m.position.copy(W(x, z, ground(x, z) + sy * 0.3)); m.rotation.y = seed;
    m.castShadow = m.receiveShadow = true; scene.add(m); return m;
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
    const skinTex = spotTex('#ffffff', '#c8a0e0', 520, 4);
    const skin = new THREE.MeshPhysicalMaterial({ color: 0x7a46ad, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.35, emissive: 0x2a0f4a, emissiveIntensity: 0.55, map: skinTex, vertexColors: true });
    // the mantle: a soft, heavy head with ridges, sagging back
    const mg = blob(16); { const p = mg.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const sag = y > 0 ? 1 + y * 0.45 : 1; const back = z < 0 ? 1 + (-z) * y * 0.4 : 1;
      const k = 1 + 0.07 * fbm(x * 2.2, y * 2.2, z * 2.2, 3) + 0.025 * Math.sin(y * 18 + x * 3);
      p.setXYZ(i, x * k * 1.15, y * k * sag * 1.25, z * k * back); } mg.computeVertexNormals();
      paint(mg, (c, x, y, z) => { c.set(0xffffff).lerp(new THREE.Color(0xe6b9ff), THREE.MathUtils.clamp(-y * 0.8, 0, 1)); }); }
    const mantle = new THREE.Mesh(mg, skin); mantle.scale.setScalar(1.35); mantle.position.set(0, 4.3, -0.3); mantle.rotation.x = -0.35; wg.add(mantle); mantle.castShadow = true;
    // eyes: gold, with a horizontal slit and a heavy lid
    const eyeM = new THREE.MeshStandardMaterial({ color: 0xffd25a, emissive: 0xffb02a, emissiveIntensity: 1.1, roughness: 0.2 });
    const pupM = new THREE.MeshBasicMaterial({ color: 0x120818 });
    cave.lids = [];
    for (const k of [-1, 1]) {
      const eg = new THREE.Group(); eg.position.set(0.72 * k, 3.55, 1.05); eg.rotation.y = k * 0.45; wg.add(eg);
      const sock = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 14), skin); sock.scale.set(1, 0.9, 0.7); sock.position.z = -0.08; eg.add(sock);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 16), eyeM); ball.position.z = 0.06; eg.add(ball);
      const pup = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.05), pupM); pup.position.z = 0.29; eg.add(pup);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), skin); lid.position.z = 0.06; lid.rotation.x = -0.5; eg.add(lid); cave.lids.push(lid);
    }
    // tentacles: rebuilt each frame from a curling spine; purple above, pale below, with suckers
    const NT = 8, NS = 44, SIDESW = 12;
    cave.tents = [];
    const suckG = new THREE.CylinderGeometry(1, 0.8, 0.35, 10); const suckM = new THREE.MeshStandardMaterial({ color: 0xf2c6e0, roughness: 0.5, emissive: 0x4a1a3a, emissiveIntensity: 0.4 });
    const suckers = new THREE.InstancedMesh(suckG, suckM, NT * 16); suckers.frustumCulled = false; wg.add(suckers); cave.suckers = suckers;
    for (let i = 0; i < NT; i++) {
      const g = new THREE.BufferGeometry(); const n = (NS + 1) * (SIDESW + 1);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const col = new Float32Array(n * 3), cc = new THREE.Color();
      for (let a = 0; a <= NS; a++) for (let j = 0; j <= SIDESW; j++) { const th = j / SIDESW * Math.PI * 2, under = Math.max(0, -Math.sin(th)); cc.set(0xffffff).lerp(new THREE.Color(0xf6c8e6), Math.pow(under, 0.6)); col.set([cc.r, cc.g, cc.b], (a * (SIDESW + 1) + j) * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const uvA = new Float32Array(n * 2); for (let a = 0; a <= NS; a++) for (let j = 0; j <= SIDESW; j++) { uvA[(a * (SIDESW + 1) + j) * 2] = j / SIDESW; uvA[(a * (SIDESW + 1) + j) * 2 + 1] = a / NS * 3; }
      g.setAttribute('uv', new THREE.BufferAttribute(uvA, 2));
      const idx = []; for (let a = 0; a < NS; a++) for (let j = 0; j < SIDESW; j++) { const q = a * (SIDESW + 1) + j, r = q + SIDESW + 1; idx.push(q, r, q + 1, q + 1, r, r + 1); } g.setIndex(idx);
      const m = new THREE.Mesh(g, skin); m.frustumCulled = false; m.castShadow = true; wg.add(m);
      cave.tents.push({ m, a: i / NT * Math.PI * 2 + 0.2, ph: i * 1.7, len: 5.2 + (i % 3) * 0.6, spine: Array.from({ length: NS + 1 }, () => new THREE.Vector3()) });
    }
    const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    cave.updateTentacles = time => {
      let si = 0;
      cave.tents.forEach((T, ti) => {
        const out = _o.set(Math.cos(T.a), 0, Math.sin(T.a));
        // integrate a curve in the (out, up) plane: starts going out and down, curls up at the tip
        let px = 0.75, py = 3.3, ang = -0.55 + 0.1 * Math.sin(time * 0.6 + T.ph);
        const dl = T.len / NS, twist = 0.35 * Math.sin(time * 0.5 + T.ph);
        for (let k = 0; k <= NS; k++) {
          const u = k / NS;
          T.spine[k].set(out.x * px - out.z * Math.sin(u * 2 + T.ph) * twist * u, Math.max(py, 0.12 + u * 0.1), out.z * px + out.x * Math.sin(u * 2 + T.ph) * twist * u);
          const curl = (u > 0.55 ? (u - 0.55) * 9 : 0) * (0.8 + 0.4 * Math.sin(time * 0.8 + T.ph)), wave = Math.sin(time * 1.3 - u * 6 + T.ph) * 0.35;
          ang += (-0.42 + curl + wave) * dl * (py < 0.4 && u < 0.6 ? 0 : 1);
          if (py < 0.2 && ang < 0) ang *= 0.5;                       // rest along the floor
          px += Math.cos(ang) * dl; py += Math.sin(ang) * dl;
        }
        const pos = T.m.geometry.attributes.position;
        for (let k = 0; k <= NS; k++) {
          const u = k / NS, c = T.spine[k];
          _d.subVectors(T.spine[Math.min(NS, k + 1)], T.spine[Math.max(0, k - 1)]).normalize();
          _s.crossVectors(_d, Y).normalize(); if (_s.lengthSq() < 0.01) _s.set(1, 0, 0);
          _u.crossVectors(_s, _d).normalize();
          const r = 0.36 * Math.pow(1 - u, 1.1) + 0.025;
          for (let j = 0; j <= SIDESW; j++) {
            const th = j / SIDESW * Math.PI * 2, cs = Math.cos(th) * r, sn = Math.sin(th) * r * (Math.sin(th) < 0 ? 0.62 : 1);
            pos.setXYZ(k * (SIDESW + 1) + j, c.x + _s.x * cs + _u.x * sn, c.y + _s.y * cs + _u.y * sn, c.z + _s.z * cs + _u.z * sn);
          }
          // suckers along the underside, two by two
          if (k % 3 === 1 && k < NS - 4 && si < NT * 16) {
            const rr = r * 0.6; _sc.setScalar(Math.max(0.03, r * 0.32));
            _q.setFromUnitVectors(Y, _u.clone().negate());
            _m4.compose(c.clone().addScaledVector(_u, -rr * 0.95), _q, _sc); suckers.setMatrixAt(si++, _m4);
          }
        }
        pos.needsUpdate = true; T.m.geometry.computeVertexNormals();
      });
      for (; si < NT * 16; si++) { _m4.makeScale(0, 0, 0); suckers.setMatrixAt(si, _m4); }
      suckers.instanceMatrix.needsUpdate = true;
      const blink = (time % 6.5) < 0.18 ? 1 : 0; cave.lids.forEach(l => l.rotation.x = blink ? 0.5 : -0.55);
    };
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
    // one kelp plant in unit height: a thin stipe, ruffled blades alternating up it, each with a little float bulb
    // (instances scale y by the plant height, so blade lengths are written in units of height)
    const blade = (() => {
      const parts = [];
      const stipe = new THREE.CylinderGeometry(0.018, 0.035, 1, 6, 16, true); stipe.translate(0, 0.5, 0); parts.push(paint(stipe, c => c.set(0x4b5a22)));
      const r = rng(11), nB = 13;
      for (let b = 0; b < nB; b++) {
        const h0 = 0.08 + b / nB * 0.86, side = b % 2 ? 1 : -1, ang = r() * 6.28, len = 0.13 + r() * 0.07, wid = 0.075 + r() * 0.05;
        const segL = 10, pos = [], idx = [], col = [];
        for (let i = 0; i <= segL; i++) {
          const u = i / segL, w = wid * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.7 * (1 - u * 0.25);
          const out = 0.04 + u * 0.14, up = h0 + u * len;           // grows outward and up from the stipe
          const ruf = Math.sin(u * 30 + b) * 0.018 * Math.min(1, u * 3);
          for (const e of [-1, 1]) {
            const lx = out, lz = e * w, ly = up + (e * ruf) / 6;
            pos.push(Math.cos(ang) * lx - Math.sin(ang) * (lz + e * Math.abs(ruf) * 0.6), ly, Math.sin(ang) * lx + Math.cos(ang) * (lz + e * Math.abs(ruf) * 0.6));
            const cc = new THREE.Color(0x6b7a2a).lerp(new THREE.Color(0xd8c457), u * 0.9 * (0.5 + h0 * 0.5)); if (Math.abs(e) && u > 0.05) cc.multiplyScalar(0.92 + 0.08 * Math.sin(u * 40));
            col.push(cc.r, cc.g, cc.b);
          }
        }
        for (let i = 0; i < segL; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
        parts.push(g);
        const bulb = new THREE.SphereGeometry(0.022, 8, 6); bulb.scale(1, 1 / 5, 1); bulb.translate(Math.cos(ang) * 0.04, h0, Math.sin(ang) * 0.04); parts.push(paint(bulb, c => c.set(0x8a8a32)));
      }
      return mergeLoose(parts);
    })();
    const mat = caustics(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide, vertexColors: true }), 0.6, 0.6);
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
        float fade = 1.0 - smoothstep(0.6, 1.6, cd);
        if (bayer(gl_FragCoord.xy) < fade) discard;`); };
    const list = [];
    let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (const w of WALLS) for (let z = Math.max(-1, w.z0); z < Math.min(25, w.z1); z += 0.28) for (let r = 0; r < 2; r++) {
      const x = (w.x0 + w.x1) / 2 + (rnd() - 0.5) * 1.3, zz = z + (rnd() - 0.5) * 0.3, h = 4.2 + rnd() * 2.6;
      list.push([x, zz, h, rnd()]);
    }
    const inst = new THREE.InstancedMesh(blade, mat, list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), c = new THREE.Color();
    list.forEach(([x, z, h, r], i) => { e.set(0, r * 6, (r - 0.5) * 0.15); q.setFromEuler(e); m4.compose(W(x, z, ground(x, z) - 0.2), q, sc.set(1, h, 1)); inst.setMatrixAt(i, m4); inst.setColorAt(i, c.set(0xffffff).lerp(new THREE.Color(0xc8e09a), r * 0.6)); });
    inst.castShadow = true;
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

  // ---- 2b. the anglerfish: a dark shape in the dark, and a beautiful light hanging in front of its mouth
  const anglers = [];
  {
    const bodyM = caustics(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.4, map: spotTex('#ffffff', '#5a6a80', 700, 9) }), 0.3);
    const toothM = new THREE.MeshPhysicalMaterial({ color: 0xeee8d6, roughness: 0.25, transmission: 0.2, thickness: 0.1 });
    const finM = new THREE.MeshStandardMaterial({ color: 0x3a4a62, roughness: 0.6, transparent: true, opacity: 0.8, side: THREE.DoubleSide, map: FIN_TEX, depthWrite: false });
    // a heavy round head, a big mouth at the front, the body tapering away behind; lumps and warts all over
    const AB = (() => {
      const g = blob(16), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const back = Math.max(0, -z); x *= 1 - back * 0.45; y *= 1 - back * 0.35; z = z < 0 ? z * 1.55 : z;
        if (z > 0.3 && y < 0.1) { y -= (z - 0.3) * 0.25; }                 // the lower lip juts out
        const k = 1 + 0.09 * fbm(x * 2.6 + 3, y * 2.6, z * 2.6, 4) + Math.max(0, noise3(x * 9, y * 9, z * 9) - 0.55) * 0.25;
        p.setXYZ(i, x * k * 1.35, y * k * 1.05, z * k * 1.15);
      }
      g.computeVertexNormals();
      return paint(g, (c, x, y, z, nx, ny) => { c.set(0x2a3346).lerp(new THREE.Color(0x6d7c8e), THREE.MathUtils.clamp(-ny * 0.9, 0, 1) * 0.7).lerp(new THREE.Color(0x151a26), THREE.MathUtils.clamp(ny, 0, 1) * 0.5); });
    })();
    const JAW = (() => { const g = new THREE.SphereGeometry(1.25, 32, 16, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + 0.06 * fbm(x * 3, y * 3, z * 3, 3); p.setXYZ(i, x * k, y * k, z * k + Math.max(0, z) * 0.15); }
      g.computeVertexNormals(); return paint(g, c => c.set(0x59677a)); })();
    const MOUTH_IN = new THREE.SphereGeometry(1.15, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const mouthM = new THREE.MeshBasicMaterial({ color: 0x1a0710, side: THREE.BackSide });
    const fang = (() => { const g = new THREE.ConeGeometry(0.075, 0.5, 7, 3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) + (0.25 - y) * (0.25 - y) * 0.35); } g.computeVertexNormals(); return g; })();
    const pecG = (() => { const s2 = new THREE.Shape(); s2.moveTo(0, 0); s2.bezierCurveTo(0.4, 0.3, 1.0, 0.25, 1.1, -0.1); s2.bezierCurveTo(0.9, -0.3, 0.5, -0.45, 0, -0.3); s2.closePath(); const g = new THREE.ShapeGeometry(s2, 12); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getY(i), p.getX(i)); return g; })();
    LURES.forEach(([lx, lz], i) => {
      const side = lz < 12 ? -1 : 1;           // the fish hides against the wall, lure hanging toward the path
      const g = new THREE.Group(); g.position.copy(W(lx, lz + side * 2.4, ground(lx, lz) + 1.9)); g.rotation.y = side > 0 ? Math.PI : 0; scene.add(g);
      const body = new THREE.Mesh(AB, bodyM); body.scale.setScalar(1.3); body.castShadow = true; g.add(body);
      const jaw = new THREE.Group(); jaw.position.set(0, -0.35, 1.2); g.add(jaw);
      const jawM = new THREE.Mesh(JAW, bodyM); jawM.scale.set(1.15, 0.62, 1.05); jaw.add(jawM);
      const inner = new THREE.Mesh(MOUTH_IN, mouthM); inner.scale.set(1.0, 0.5, 0.9); inner.position.set(0, 0.0, 0.0); g.add(inner); inner.position.set(0, -0.3, 1.25);
      const r2 = rng(i + 3);
      for (let k = 0; k < 11; k++) { const t = new THREE.Mesh(fang, toothM); const a = (k / 10 - 0.5) * 2.5; const L = 0.6 + r2() * 0.9; t.scale.set(1, L, 1); t.position.set(Math.sin(a) * 1.22, 0.1 + L * 0.2, Math.cos(a) * 1.08); t.rotation.set(-0.25 + (r2() - 0.5) * 0.4, 0, (r2() - 0.5) * 0.4); jaw.add(t); }
      for (let k = 0; k < 9; k++) { const t = new THREE.Mesh(fang, toothM); const a = (k / 8 - 0.5) * 2.2; const L = 0.5 + r2() * 0.6; t.scale.set(1, L, 1); t.position.set(Math.sin(a) * 1.2, -0.28, 1.15 + Math.cos(a) * 0.08); t.rotation.set(Math.PI + 0.25, 0, (r2() - 0.5) * 0.4); g.add(t); }
      const eyeG = new THREE.SphereGeometry(0.16, 16, 12), eyeM2 = new THREE.MeshStandardMaterial({ color: 0x9fc6ff, emissive: 0x6fa0ff, emissiveIntensity: 0.9, roughness: 0.1 });
      for (const k of [-1, 1]) { const e = new THREE.Mesh(eyeG, eyeM2); e.position.set(0.95 * k, 0.7, 1.05); g.add(e); const pu = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0x050810 })); pu.position.set(0.98 * k + 0.05 * k, 0.72, 1.18); g.add(pu); }
      // fins: pectorals at the sides, a ragged tail, spines along the back
      for (const k of [-1, 1]) { const f = new THREE.Mesh(pecG, finM); f.position.set(1.6 * k, -0.4, -0.3); f.rotation.set(0.4, k > 0 ? -0.5 : Math.PI + 0.5, -0.5 * k); g.add(f); }
      const tail = new THREE.Mesh(pecG, finM); tail.scale.set(1.4, 1.6, 1); tail.position.set(0, 0.1, -2.6); tail.rotation.set(0, Math.PI / 2, 0); g.add(tail);
      for (let k = 0; k < 6; k++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.6 - k * 0.06, 5), bodyM); sp.position.set(0, 1.35 - k * 0.12, -0.3 - k * 0.38); sp.rotation.x = -0.6; g.add(sp); }
      // the stalk and the lure: warm, gentle, irresistible
      const lureW = W(lx, lz, ground(lx, lz) + 2.6);
      const stalkCurve = new THREE.QuadraticBezierCurve3(g.position.clone().add(new THREE.Vector3(0, 1.5, 0)), g.position.clone().lerp(lureW, 0.5).add(new THREE.Vector3(0, 2.6, 0)), lureW);
      const stalk = new THREE.Mesh(new THREE.TubeGeometry(stalkCurve, 20, 0.045, 6), bodyM); scene.add(stalk);
      const lureM = new THREE.MeshBasicMaterial({ color: 0xfff1c4 });
      const lure = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), lureM); lure.position.copy(lureW); scene.add(lure);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,236,180,1)'), color: 0xffe6a8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9, fog: false }));
      halo.scale.setScalar(3.4); halo.position.copy(lureW); scene.add(halo);
      const light = new THREE.PointLight(0xffd99a, 6, 7, 1.6); light.position.copy(lureW); scene.add(light);
      anglers.push({ g, jaw, lure, halo, light, stalk, base: lureW.clone(), snap: 0 });
    });
  }

  // ---- 3. the Whale Current: a canyon of rushing water, rocks to shelter behind, and a whale
  const streaks = [];
  {
    EDDIES.forEach(([ex, ez], i) => rockForm(ex + 1.9, ez, 1.6, 2.4, 1.7, i * 2.3 + 1));
    const sm = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const sg = new THREE.PlaneGeometry(1.8, 0.035);
    for (let i = 0; i < (lowQuality ? 60 : 110); i++) { const m = new THREE.Mesh(sg, sm); m.userData = { x: 52 + Math.random() * 30, z: 1 + Math.random() * 22, y: 0.3 + Math.random() * 5, sp: 7 + Math.random() * 4 }; scene.add(m); streaks.push(m); }
  }
  const whale = {};
  {
    // a long, soft whale: pale belly, blue-grey back, slow fluke strokes
    const g = new THREE.Group(); g.scale.setScalar(1.45); scene.add(g); whale.g = g;
    const pts = []; for (let i = 0; i <= 30; i++) { const u = i / 30; const r = Math.sin(Math.pow(u, 0.7) * Math.PI) * (u < 0.25 ? 1.0 : 1.0 - (u - 0.25) * 0.75) * 2.4 + 0.08; pts.push(new THREE.Vector2(r, u * 16)); }
    const bodyG = new THREE.LatheGeometry(pts, 56); bodyG.rotateZ(-Math.PI / 2); bodyG.translate(8, 0, 0);
    const p = bodyG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i); let y = p.getY(i), z = p.getZ(i);
      y *= 0.82; if (y < 0 && x > 2) y *= 1.15;                      // a fuller throat
      if (x > 9) { const u = (x - 9) / 7; y += u * u * 0.6 * (y > 0 ? -0.6 : 0.3); }  // flat head, long jaw
      p.setXYZ(i, x, y, z * (1 + 0.04 * Math.sin(x * 3)));
    }
    bodyG.computeVertexNormals();
    paint(bodyG, (c, x, y, z, nx, ny, nz) => {
      c.set(0x2f5a7e).lerp(new THREE.Color(0x4a7ea6), THREE.MathUtils.clamp((y + 0.6) * 0.3, 0, 1));
      const belly = THREE.MathUtils.clamp((-y - 0.4) * 0.9, 0, 1);
      // throat grooves: pale stripes running back from the chin
      const groove = x > 4 && y < -0.5 ? 0.5 + 0.5 * Math.sin(Math.atan2(z, -y) * 26) : 0;
      c.lerp(new THREE.Color(0xe8eef0), belly).lerp(new THREE.Color(0xa9bccb), belly * groove * 0.6);
      if (fbm(x * 0.8, y * 0.8, z * 0.8, 3) > 0.32) c.lerp(new THREE.Color(0xdfe6ea), 0.55);  // mottled patches
      if (x > 12 && noise3(x * 4, y * 4, z * 4) > 0.55) c.set(0xd7d2c4);                 // barnacles on the chin
      if (x > 13.8 && Math.abs(y + 0.2) < 0.08) c.multiplyScalar(0.45);                   // mouth line
    });
    const bm = std({ vertexColors: true, roughness: 0.5 }, 0.6);
    const bodyMesh = new THREE.Mesh(bodyG, bm); bodyMesh.castShadow = true; g.add(bodyMesh);
    // knobs on the head
    { const kn = new THREE.SphereGeometry(0.11, 8, 6); for (let k = 0; k < 18; k++) { const xx = 11 + (k % 6) * 0.65, zz = ((k / 6) | 0) - 1; const m = new THREE.Mesh(kn, bm); m.position.set(xx, 0.95 - (xx - 11) * 0.12, zz * 0.45); g.add(m); } }
    // dorsal fin
    { const s2 = new THREE.Shape(); s2.moveTo(0, 0); s2.quadraticCurveTo(0.6, 0.15, 1.2, 0.75); s2.quadraticCurveTo(1.1, 0.25, 1.7, 0); s2.closePath();
      const dg = new THREE.ExtrudeGeometry(s2, { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); dg.translate(0, 0, -0.06);
      const d = new THREE.Mesh(dg, std({ color: 0x2f5a7e }, 0.6)); d.position.set(-3.2, 1.25, 0); d.rotation.y = Math.PI; g.add(d); }
    whale.tail = new THREE.Group(); whale.tail.position.set(-7.6, 0, 0); g.add(whale.tail);
    // flukes: wide, pointed, with a ragged trailing edge; pale underside
    const fl = new THREE.Shape(); fl.moveTo(0, 0); fl.bezierCurveTo(-1.0, 0.5, -2.4, 2.4, -2.5, 3.6);
    for (let k = 0; k <= 10; k++) { const u = k / 10; fl.lineTo(-2.5 + u * 2.2 + (k % 2) * 0.12, 3.6 - u * 3.0 + (k % 2 ? -0.12 : 0) + Math.sin(u * 3) * 0.3); }
    fl.lineTo(0, 0.45);
    for (let k = 10; k >= 0; k--) { const u = k / 10; fl.lineTo(2.5 - u * 2.2 - (k % 2) * 0.12, 3.6 - u * 3.0 + (k % 2 ? -0.12 : 0) + Math.sin(u * 3) * 0.3); }
    fl.bezierCurveTo(2.4, 2.4, 1.0, 0.5, 0, 0);
    const flG = new THREE.ExtrudeGeometry(fl, { depth: 0.1, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 16 }); flG.translate(0, 0, -0.05);
    flG.rotateZ(Math.PI / 2); flG.rotateX(Math.PI / 2); flG.computeVertexNormals();
    paint(flG, (c, x, y, z, nx, ny) => { c.set(ny < 0 ? 0xe4e9ec : 0x2f5a7e); if (ny < 0 && noise3(x * 2, y * 2, z * 2) > 0.3) c.set(0x3a4a5a); });
    const flm = new THREE.Mesh(flG, std({ vertexColors: true, roughness: 0.5 }, 0.6)); whale.tail.add(flm);
    // long humpback flippers with bumps along the leading edge
    const flip = (() => { const s2 = new THREE.Shape(); s2.moveTo(0, -0.35);
      for (let k = 0; k <= 12; k++) { const u = k / 12; s2.lineTo(u * 5.2, -0.35 + Math.sin(u * Math.PI) * 0.15 - (k % 2 ? 0.08 : 0) - u * 0.1); }
      s2.quadraticCurveTo(5.5, 0.1, 5.0, 0.3); s2.quadraticCurveTo(2.5, 0.75, 0, 0.45); s2.closePath();
      const fg = new THREE.ExtrudeGeometry(s2, { depth: 0.12, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 10 }); fg.translate(0, 0, -0.06); fg.rotateX(Math.PI / 2); fg.computeVertexNormals();
      return paint(fg, (c, x, y, z, nx, ny) => { c.set(ny < 0 ? 0xeef2f3 : 0x3a6a90).lerp(new THREE.Color(0xeef2f3), x > 4 ? 0.6 : 0); if (noise3(x * 3, y * 3, z * 3) > 0.5) c.set(0xd8d2c2); }); })();
    whale.flips = [-1, 1].map(k => { const f = new THREE.Mesh(flip, std({ vertexColors: true, roughness: 0.5 }, 0.6)); f.position.set(7.2, -1.3, k * 1.9); f.rotation.order = 'YZX'; f.rotation.set(0, -k * (Math.PI - 0.9), -0.35); g.add(f); return f; });
    const eyeM = new THREE.MeshBasicMaterial({ color: 0x0b1422 });
    for (const k of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), eyeM); e.position.set(11.2, -0.3, k * 1.55); g.add(e); }
    g.visible = false; whale.x = 30; whale.vis = 0;
    // its wake: streaks of water going the same way as the whale
    whale.wake = []; const wm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.05), wm); m.userData = { dx: -Math.random() * 9, dz: (Math.random() - 0.5) * 10, dy: Math.random() * 4 - 1 }; m.visible = false; scene.add(m); whale.wake.push(m); }
  }

  // ---- 4. the Sunken Ship: a hull across the way, a hatch, a dial with four symbols, a code seen through a porthole
  const ship = {};
  {
    const pt = PLANK_TEX.clone(); pt.needsUpdate = true; pt.repeat.set(0.22, 0.32);
    const wood = std({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, map: pt }, 0.7);
    const pt2 = PLANK_TEX.clone(); pt2.needsUpdate = true; pt2.repeat.set(1, 1);
    const woodB = std({ color: 0xd8c0a8, roughness: 0.85, map: pt2 }, 0.6);
    // the hull: a U-shaped cross-section pulled out along its length, pinched at bow and stern, keeled over on its side
    const sec = new THREE.Shape(); sec.moveTo(-2.6, 2.4); sec.quadraticCurveTo(-2.8, -1.6, 0, -2.6); sec.quadraticCurveTo(2.8, -1.6, 2.6, 2.4); sec.lineTo(2.3, 2.4); sec.quadraticCurveTo(2.5, -1.3, 0, -2.25); sec.quadraticCurveTo(-2.5, -1.3, -2.3, 2.4); sec.closePath();
    const hullG = new THREE.ExtrudeGeometry(sec, { depth: 26, steps: 40, bevelEnabled: false, curveSegments: 18 }); hullG.translate(0, 0, -13);
    const p = hullG.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), u = Math.abs(z) / 13, pinch = 1 - Math.pow(u, 2.6) * 0.92;
      p.setX(i, p.getX(i) * pinch); p.setY(i, p.getY(i) * (1 - Math.pow(u, 3) * 0.3) + Math.pow(u, 2) * 0.9);
      const y = p.getY(i), plank = Math.floor((y + 3) * 2.4) % 2, rot = Math.sin(z * 1.7 + y * 3.1) > 0.85;
      c.set(plank ? 0xf0e0d0 : 0xd8c4b0); if (rot) c.set(0x6fa09a); if (y < -1.4) c.lerp(new THREE.Color(0x4f8f88), 0.5);
      if (Math.sin(z * 0.9 + y * 0.7) > 0.7 && y > 1.4) c.set(0xe9c84a);   // moss along the rail
      col.set([c.r, c.g, c.b], i * 3);
    }
    hullG.setAttribute('color', new THREE.BufferAttribute(col, 3)); hullG.computeVertexNormals();
    const hull = new THREE.Mesh(hullG, wood); hull.position.copy(W(90.2, 12, ground(90, 12) + 1.4)); hull.rotation.set(0, 0, -0.32); hull.castShadow = hull.receiveShadow = true; scene.add(hull);
    // a deck cabin, keeled over with the ship
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 4.2), woodB); cabin.position.copy(W(91.6, 19, ground(91, 19) + 3.6)); cabin.rotation.z = -0.32; scene.add(cabin);
    // ribs and a broken mast
    const ribM = std({ color: 0x5e4029 }, 0.6);
    for (const z of [-11.5, -9, 9.5, 11.6]) { const r = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.12, 8, 24, Math.PI), ribM); r.position.copy(W(90.2, 12 + z, ground(90, 12 + z) + 1.6)); r.rotation.set(0, Math.PI / 2, Math.PI - 0.32); scene.add(r); }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 13, 10), ribM); mast.position.copy(W(95.5, 7, ground(95, 7) + 1.2)); mast.rotation.set(0.15, 0.35, 1.32); scene.add(mast);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.5, 8, 6), std({ color: 0xd9cdb6, side: THREE.DoubleSide, roughness: 1 }, 0.6)); { const sp = sail.geometry.attributes.position; for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.sin(sp.getX(i) * 0.9) * 0.4 + Math.sin(sp.getY(i) * 1.3) * 0.3); sail.geometry.computeVertexNormals(); } sail.position.copy(W(97, 4, ground(97, 4) + 1.0)); sail.rotation.set(-1.25, 0.2, 0.3); scene.add(sail);
    // the hatch in the middle: two doors that swing open
    ship.doors = [];
    for (const k of [-1, 1]) { const d = new THREE.Group(); d.position.copy(W(89.4, 12 + k * 2, ground(89.4, 12) + 0.2)); scene.add(d); const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4, 2), woodB); m.position.set(0, 2, -k * 1); d.add(m); ship.doors.push({ d, k }); }
    // porthole: a brass ring in the hull, and inside, three glowing symbols
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.13, 10, 32), new THREE.MeshStandardMaterial({ color: 0xd9b15a, metalness: 0.7, roughness: 0.35 }));
    ring.position.copy(W(88.1, PORT.z, ground(88.1, PORT.z) + 2.4)); ring.rotation.y = Math.PI / 2; scene.add(ring);
    ship.portGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(190,240,255,1)'), color: 0xbff6ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
    ship.portGlow.scale.setScalar(2.2); ship.portGlow.position.copy(ring.position); scene.add(ship.portGlow);
    ship.codeSprites = [0, 1, 2].map(i => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false })); sp.scale.setScalar(0.5); sp.position.copy(ring.position).add(new THREE.Vector3(0.6, 0.25 - (i === 1 ? 0.18 : 0), (i - 1) * 0.42)); scene.add(sp); return sp; });
    // the dial: a ship's wheel on a post, with the four symbols around it
    ship.wheel = new THREE.Group(); ship.wheel.position.copy(W(DIAL.x, DIAL.z, ground(DIAL.x, DIAL.z) + 1.7)); scene.add(ship.wheel);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.7, 10), ribM); post.position.y = -0.85; ship.wheel.add(post);
    ship.spin = new THREE.Group(); ship.spin.rotation.y = Math.PI / 2; ship.wheel.add(ship.spin);
    const wh = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.07, 8, 32), new THREE.MeshStandardMaterial({ color: 0xd9b15a, metalness: 0.6, roughness: 0.4 })); ship.spin.add(wh);
    for (let k = 0; k < 4; k++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6), ribM); sp.rotation.z = k * Math.PI / 4; ship.spin.add(sp); }
    ship.dialIcons = SYMBOLS.map((sym, k) => { const s2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: symbolTexture(sym, '#ffffff'), transparent: true, depthWrite: false, fog: false })); s2.scale.setScalar(0.42); const a = k / 4 * Math.PI * 2 + Math.PI / 4; s2.position.set(0, Math.sin(a) * 1.15, Math.cos(a) * 1.15); ship.spin.add(s2); return s2; });
    ship.light = new THREE.PointLight(0xffe3a8, 4, 9, 1.6); ship.light.position.copy(ship.wheel.position).add(new THREE.Vector3(-1, 1, 0)); scene.add(ship.light);
  }

  // ---- 5. the Jellyfish (meshes moved by the game from the sim's positions) and the coral meadow
  const jellies = [];
  // bell: a soft dome with a scalloped, slightly flared rim and radial canals
  const bellG = (() => { const pts = []; for (let i = 0; i <= 20; i++) { const u = i / 20, a = u * Math.PI * 0.55; pts.push(new THREE.Vector2(Math.sin(a) * 0.55 * (1 + Math.max(0, u - 0.8) * 0.5), Math.cos(a) * 0.5)); }
    const g = new THREE.LatheGeometry(pts, 48); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), rim = THREE.MathUtils.clamp((0.25 - y) / 0.25, 0, 1); const sc = 1 + 0.06 * rim * Math.cos(a * 16); p.setXYZ(i, x * sc, y - rim * 0.04 * Math.abs(Math.sin(a * 8)), z * sc); }
    g.computeVertexNormals(); return paint(g, (c, x, y, z) => { const a = Math.atan2(z, x); c.setScalar(0.8 + 0.2 * Math.pow(Math.abs(Math.cos(a * 4)), 8) + (y > 0.38 ? 0.25 : 0)); }); })();
  const gonadG = (() => { const g = new THREE.TorusGeometry(0.16, 0.05, 8, 24); g.rotateX(Math.PI / 2); g.translate(0, 0.25, 0); return g; })();
  const tentG = new THREE.CylinderGeometry(0.008, 0.002, 1.9, 3, 12, true);
  // oral arms: frilly twisted ribbons under the bell
  const armG = (() => { const pos = [], idx = [], n = 24; for (let i = 0; i <= n; i++) { const u = i / n, w = 0.07 * (1 - u * 0.6), tw = u * 7, y = -u * 1.3, fr = Math.sin(u * 40) * 0.015;
      pos.push(Math.cos(tw) * (w + fr), y, Math.sin(tw) * (w + fr), -Math.cos(tw) * (w + fr), y, -Math.sin(tw) * (w + fr)); }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; })();
  function makeJelly(i) {
    const col = [0xffa6d6, 0xbfe8ff, 0xd8b8ff][i % 3];
    const mat = new THREE.MeshPhysicalMaterial({ color: col, emissive: col, emissiveIntensity: 0.5, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, vertexColors: true, roughness: 0.15, clearcoat: 1, iridescence: 0.6 });
    const inner = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.4), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending });
    const g = new THREE.Group(); const bell = new THREE.Mesh(bellG, mat); g.add(bell);
    const gon = new THREE.Mesh(gonadG, inner); bell.add(gon);
    g.userData.tents = [];
    for (let k = 0; k < 12; k++) { const t = new THREE.Mesh(tentG, mat); const a = k / 12 * Math.PI * 2; t.position.set(Math.cos(a) * 0.5, -0.9, Math.sin(a) * 0.5); g.add(t); g.userData.tents.push(t); }
    for (let k = 0; k < 4; k++) { const ar = new THREE.Mesh(armG, mat); ar.position.set(Math.cos(k * 1.57) * 0.08, 0.05, Math.sin(k * 1.57) * 0.08); ar.rotation.y = k * 1.57; g.add(ar); g.userData.tents.push(ar); }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.3 })); glow.scale.setScalar(1.6); g.add(glow);
    Object.assign(g.userData, { mat, glow, bell, col: new THREE.Color(col) });
    scene.add(g); return g;
  }
  const GLOW = glowTexture();
  {
    let sd = 41; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const cols = [0xff7fa8, 0xffc93f, 0xff9a52, 0x6fe3c4, 0xb48cff].map(c => new THREE.Color(c));
    // sea fan: a flat net of branching twigs
    const fanG = (() => { const parts = [], r = rng(5);
      const twig = (x, y, a, len, w, d) => { if (d > 5 || len < 0.05) return; const x2 = x + Math.sin(a) * len, y2 = y + Math.cos(a) * len;
        const c = new THREE.LineCurve3(new THREE.Vector3(x, y, 0), new THREE.Vector3(x2, y2, 0)); parts.push(new THREE.TubeGeometry(c, 1, w, 4, false));
        twig(x2, y2, a - 0.35 - r() * 0.3, len * 0.78, w * 0.75, d + 1); twig(x2, y2, a + 0.35 + r() * 0.3, len * 0.78, w * 0.75, d + 1); };
      twig(0, 0, 0, 0.28, 0.03, 0); twig(0, 0, -0.5, 0.22, 0.025, 1); twig(0, 0, 0.5, 0.22, 0.025, 1);
      return mergeLoose(parts); })();
    // brain coral: a dome covered in winding ridges
    const brainG = (() => { const g = blob(14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const rid = Math.abs(Math.sin((x * 9 + fbm(x * 2, y * 2, z * 2, 2) * 6) + Math.sin(z * 9) * 1.5)); const k = 0.6 + 0.04 * (1 - rid); if (y < 0) y *= 0.2; p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals();
      return paint(g, (c, x, y, z) => { const rid = Math.abs(Math.sin((x * 15 + fbm(x * 3.3, y * 3.3, z * 3.3, 2) * 10) + Math.sin(z * 15) * 1.5)); c.setScalar(0.65 + 0.35 * rid); }); })();
    // tube sponges: a clump of open tubes with flared lips
    const tubeG = (() => { const parts = [], r = rng(8);
      for (let k = 0; k < 5; k++) { const h = 0.5 + r() * 0.7, rad = 0.07 + r() * 0.06; const pts = [new THREE.Vector2(rad * 0.8, 0), new THREE.Vector2(rad, h * 0.6), new THREE.Vector2(rad * 1.25, h), new THREE.Vector2(rad * 1.05, h + 0.02), new THREE.Vector2(rad * 0.7, h - 0.08)];
        const g = new THREE.LatheGeometry(pts, 14); g.rotateZ((r() - 0.5) * 0.4); g.translate((r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35); paint(g, (c, x, y) => c.setScalar(0.75 + 0.25 * (y / h))); parts.push(g); }
      return mergeLoose(parts); })();
    // staghorn: forking antlers
    const stagG = (() => { const parts = [], r = rng(13);
      const br = (o, dir, len, w, d) => { if (d > 3) { const tip = new THREE.SphereGeometry(w * 1.2, 6, 4); tip.translate(o.x, o.y, o.z); parts.push(tip); return; } const e = o.clone().addScaledVector(dir, len);
        const cyl = new THREE.CylinderGeometry(w * 0.8, w, len, 6); cyl.translate(0, len / 2, 0); cyl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)); cyl.translate(o.x, o.y, o.z); parts.push(cyl);
        for (let k = 0; k < 2; k++) { const nd = dir.clone().add(new THREE.Vector3((r() - 0.5) * 1.2, 0.3, (r() - 0.5) * 1.2)).normalize(); br(e, nd, len * 0.75, w * 0.75, d + 1); } };
      for (let k = 0; k < 4; k++) br(new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.cos(k * 1.6) * 0.5, 1, Math.sin(k * 1.6) * 0.5).normalize(), 0.3, 0.05, 0);
      return mergeLoose(parts); })();
    const kinds = [[fanG, []], [brainG, []], [tubeG, []], [stagG, []]];
    for (let i = 0; i < 110; i++) {
      const x = 99 + rnd() * 40, z = 0.5 + rnd() * 23, k = rnd() < 0.2 ? 1 : (rnd() < 0.5 ? 0 : 2), c = cols[Math.floor(rnd() * cols.length)];
      if (x > 138) continue;
      if (k === 2 && rnd() < 0.5) kinds[3][1].push([x, z, 0.8 + rnd() * 0.8, c, rnd() * 6]);
      else kinds[k][1].push([x, z, k === 1 ? 0.6 + rnd() * 0.7 : k === 0 ? 1.4 + rnd() * 1.4 : 0.8 + rnd() * 0.6, c, rnd() * 6]);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
    kinds.forEach(([geo, list], ki) => {
      const inst = new THREE.InstancedMesh(geo, std({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide, vertexColors: true }, 0.8), list.length);
      list.forEach(([x, z, s, c, ry], i) => { e.set(0, ry, 0); q.setFromEuler(e); const y = ground(x, z) - 0.05; m4.compose(W(x, z, y), q, sc.set(s, s, s)); inst.setMatrixAt(i, m4); inst.setColorAt(i, c); });
      inst.castShadow = inst.receiveShadow = true;
      scene.add(inst);
    });
  }

  // ---- 6. up to the shore: light shafts, fish, the surface, the beach and its stone pillars
  const shafts = [];
  {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uT: uTime },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vCam; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); vCam = distance(cameraPosition, w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uT; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vCam;
        float h(float x){ return fract(sin(x*91.17)*43758.5); } float n1(float x){ float i=floor(x), f=fract(x); return mix(h(i), h(i+1.), f*f*(3.-2.*f)); }
        void main(){
          float stripes = n1(vUv.x*22.0 + uT*0.4) * n1(vUv.x*9.0 - uT*0.25 + 3.0);
          float a = pow(stripes, 1.6) * smoothstep(0.0, 0.85, vUv.y) * pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
          a *= smoothstep(1.5, 6.0, vCam) * (1.0 - smoothstep(30.0, 60.0, vCam));
          gl_FragColor = vec4(vec3(0.82,0.96,1.0), a*0.16);
        }`,
    });
    const g = new THREE.CylinderGeometry(2.2, 5.2, 18, 32, 1, true); g.translate(0, -9, 0);
    for (let i = 0; i < (lowQuality ? 22 : 40); i++) { const sh = new THREE.Mesh(g, mat); const x = 4 + i * 3.9 + Math.sin(i * 2.3) * 2, z = 2 + ((i * 7.3) % 20); sh.position.copy(W(x, z, 0)); sh.rotation.set(0.28, 0, 0.18); sh.scale.setScalar(0.8 + ((i * 37) % 10) / 20); scene.add(sh); shafts.push({ sh, ph: i * 1.7 }); }
  }
  // marine snow: tiny drifting specks around the camera — depth for free
  const snow = (() => {
    const n = lowQuality ? 900 : 1800, pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = (Math.random() - 0.5) * 40;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdff6ff, size: 0.06, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }));
    pts.frustumCulled = false; scene.add(pts); return pts;
  })();
  const schools = [];
  {
    // a little reef fish pointing +x: deep body, forked tail, dorsal and belly fins, pale belly and a dark eye
    const fishG = (() => {
      const body = sections([[-0.2, 0.012, 0.012, 0.012], [-0.15, 0.03, 0.05, 0.05], [-0.06, 0.05, 0.1, 0.1], [0.04, 0.055, 0.11, 0.11], [0.12, 0.045, 0.085, 0.085], [0.19, 0.025, 0.04, 0.04], [0.215, 0.004, 0.004, 0.004]], 14);
      body.rotateZ(-Math.PI / 2); body.rotateX(Math.PI / 2);        // length along x, depth along y, thin in z
      // after rotations: y(length)->x, x(width)->z, z(depth)->y
      body.computeVertexNormals();
      paint(body, (c, x, y, z) => { c.setRGB(1, 1, 1); if (y < -0.03) c.setRGB(1.6, 1.6, 1.6); if (Math.abs(x - 0.02) < 0.018 || Math.abs(x + 0.08) < 0.014) c.setRGB(0.25, 0.25, 0.3); });
      const tri = (pts, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return paint(g, c => c.setRGB(col, col, col)); };
      const tail = tri([-0.19, 0, 0, -0.3, 0.1, 0, -0.26, 0, 0, -0.19, 0, 0, -0.26, 0, 0, -0.3, -0.1, 0], 0.9);
      const dors = tri([0.08, 0.1, 0, -0.08, 0.15, 0, -0.14, 0.05, 0], 0.85);
      const anal = tri([-0.02, -0.09, 0, -0.12, -0.12, 0, -0.14, -0.04, 0], 0.85);
      const eye = new THREE.SphereGeometry(0.016, 8, 6); eye.scale(1, 1, 2.4); eye.translate(0.14, 0.02, 0); paint(eye, c => c.setRGB(0.04, 0.04, 0.05));
      return mergeLoose([body, tail, dors, anal, eye]);
    })();
    const pals = [[0xffe14d, 0xffffff], [0x3d7bff, 0xffd34d], [0xff8f6b, 0xffffff]];
    [[64, 20, 4], [108, 4, 5], [132, 18, 6], [118, 20, 4], [38, 4, 3], [8, 3, 3], [74, 4, 4], [96, 20, 4], [140, 5, 5], [0, 0, 3.2]].forEach(([cx, cz, r], s3) => {
      const n = s3 === 9 ? 40 : 90, pal = pals[s3 % 3];
      const fm = caustics(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.25, vertexColors: true, side: THREE.DoubleSide }), 0.5);
      const fob = fm.onBeforeCompile; fm.onBeforeCompile = sh => { fob(sh); sh.vertexShader = 'uniform float uCT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float wig = sin(uCT * 11.0 + float(gl_InstanceID) * 1.7 - position.x * 14.0) * 0.06 * (1.0 - smoothstep(-0.3, 0.15, position.x));
        transformed.z += wig;`); };
      const inst = new THREE.InstancedMesh(fishG, fm, n);
      for (let i = 0; i < n; i++) inst.setColorAt(i, new THREE.Color(i % 3 ? pal[0] : pal[1]));
      inst.frustumCulled = false; scene.add(inst);
      schools.push({ follow: s3 === 9, inst, offs: Array.from({ length: n }, () => [Math.random() * 6.28, (Math.random() - 0.5) * 3.2, (Math.random() - 0.5) * 2.2, 0.85 + Math.random() * 0.3]), cx, cz, r, sp: 0.25 + s3 * 0.04, y: Math.max(ground(cx, cz) + 3, -6) });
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
    fragmentShader: `uniform float uDawn, uStorm; varying vec3 vD; void main(){ float h = clamp(vD.y, 0.0, 1.0);
      vec3 top = mix(vec3(0.02,0.36,0.93), vec3(0.98,0.6,0.45), uDawn*0.6), hor = mix(vec3(0.3,0.7,1.0), vec3(1.0,0.82,0.6), uDawn);
      vec3 c = mix(hor, top, pow(h, 0.5)); float s = max(dot(vD, normalize(vec3(0.6,0.5,-0.3))), 0.0); c += vec3(1.0,0.95,0.85) * (smoothstep(0.9985,0.9992,s) + pow(s, 80.0)*0.25);
      c = mix(c, vec3(0.5,0.56,0.64) - h*0.15, uStorm*0.75);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, uniforms: { uDawn: { value: 0 }, uStorm: { value: 0 } },
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 20), skyMat); scene.add(sky);
  const gulls = [];
  {
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, -0.6, 0.15, 0.1, -0.25, 0, -0.08, 0, 0, 0, 0.6, 0.15, 0.1, 0.25, 0, -0.08]), 3));
    const gm = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false });
    for (let i = 0; i < 6; i++) { const g = new THREE.Mesh(wing.clone(), gm); g.scale.setScalar(1.5); scene.add(g); gulls.push({ g, ph: Math.random() * 6, r: 8 + Math.random() * 10, h: 10 + Math.random() * 6, cx: 160 + Math.random() * 10, cz: 6 + Math.random() * 12 }); }
  }

  // ---- the storm's surf: a moving wall of foam
  const surf = { k: -1 };
  surf.m = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 30, 24, 1, true, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  surf.m.rotation.x = Math.PI / 2; surf.m.rotation.z = Math.PI / 2; surf.m.visible = false; scene.add(surf.m);
  let stormK = 0;
  const SYM_TEX = Object.fromEntries(SYMBOLS.map(k => [k, symbolTexture(k, '#bff6ff')]));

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
          vec3 c = mix(vec3(0.2,0.62,0.82), vec3(0.85,0.97,1.0), win*0.55 + r*0.3);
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
    // a stream of light from one point to another (giving an ability to the Witch)
    const streams = [];
    fx.stream = (from, to, color) => { for (let i = 0; i < 26; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 })); sp.scale.setScalar(0.35 + Math.random() * 0.3); sp.visible = false; scene.add(sp); streams.push({ sp, from: from.clone(), to: to.clone(), t: -i * 0.05, d: 1.6 + Math.random() * 0.4, wob: Math.random() * 6 }); } };
    fx.update = dt => {
      for (let i = streams.length - 1; i >= 0; i--) { const q = streams[i]; q.t += dt; if (q.t < 0) continue; const k = q.t / q.d; if (k >= 1) { scene.remove(q.sp); q.sp.material.dispose(); streams.splice(i, 1); continue; } q.sp.visible = true; q.sp.position.lerpVectors(q.from, q.to, k * k * (3 - 2 * k)); q.sp.position.y += Math.sin(k * Math.PI) * 1.5 + Math.sin(q.t * 8 + q.wob) * 0.15; q.sp.material.opacity = Math.sin(k * Math.PI); }

      for (const b of pool) if (b.life > 0) { b.life -= dt; b.s.position.addScaledVector(b.v, dt); if (b.s.position.y > SEA - 0.05 || b.life <= 0) { b.life = 0; b.s.visible = false; } }
      for (const g of rings) if (g.m.visible) { g.life += dt; const k = g.life / g.max; if (k >= 1) { g.m.visible = false; continue; } g.m.scale.setScalar(0.4 + g.r * k); g.m.material.opacity = (1 - k) * 0.7; }
    };
  }

  // ---- post: bloom, then the grade (colour, vignette, the soft world of someone without sight)
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.45, 0.6, 0.72); composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uBlur: { value: 0 }, uEcho: { value: 0 }, uRes: { value: new THREE.Vector2(1280, 720) }, uWhite: { value: 0 }, uFlash: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uBlur, uWhite, uFlash, uEcho; uniform vec2 uRes; varying vec2 vUv;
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
        if (uEcho > 0.001) {
          // echo sight: no colour, no blur — a deep blue world drawn in glowing lines; bright things (voices, people) glow warm
          vec2 px = 1.0 / uRes * 1.5;
          float tl = dot(texture2D(tDiffuse, vUv + vec2(-px.x, px.y)).rgb, vec3(0.33)), tc = dot(texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb, vec3(0.33)), tr = dot(texture2D(tDiffuse, vUv + vec2(px.x, px.y)).rgb, vec3(0.33));
          float ml = dot(texture2D(tDiffuse, vUv + vec2(-px.x, 0.0)).rgb, vec3(0.33)), mr = dot(texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb, vec3(0.33));
          float bl = dot(texture2D(tDiffuse, vUv + vec2(-px.x, -px.y)).rgb, vec3(0.33)), bc = dot(texture2D(tDiffuse, vUv + vec2(0.0, -px.y)).rgb, vec3(0.33)), br = dot(texture2D(tDiffuse, vUv + vec2(px.x, -px.y)).rgb, vec3(0.33));
          float gx = -tl - 2.0*ml - bl + tr + 2.0*mr + br, gy = -tl - 2.0*tc - tr + bl + 2.0*bc + br;
          float edge = clamp(sqrt(gx*gx + gy*gy) * 2.4, 0.0, 1.0);
          float lum = dot(c.rgb, vec3(0.299,0.587,0.114));
          vec3 e = vec3(0.02, 0.05, 0.12) + vec3(0.4, 0.82, 1.0) * edge * 0.75 + vec3(0.2, 0.4, 0.6) * lum * 0.12;
          e += vec3(1.0, 0.78, 0.5) * smoothstep(0.88, 1.0, lum) * 0.6;
          c.rgb = mix(c.rgb, e, uEcho);
        }
        float l = dot(c.rgb, vec3(0.299,0.587,0.114));
        c.rgb = mix(vec3(l), c.rgb, 1.22);
        c.rgb = c.rgb * vec3(0.97, 1.0, 1.03) + vec3(0.0, 0.012, 0.02) * (1.0 - l);
        float r = length(vUv-0.5)*1.4; c.rgb *= mix(1.0, smoothstep(1.25, 0.25, r), 0.38);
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
    uTime.value = time; grade.uniforms.uTime.value = time;
    { const f = st.focus || camera.position; sun.target.position.copy(f); sun.position.copy(f).add(new THREE.Vector3(18, 60, 10)); } kelpFade.value = st.focusDist || 0;
    sonU.uSonOn.value = st.echo ? 1 : 0;
    (st.sonar || []).slice(-4).forEach((p, i) => sonU.uSon.value[i].set(p.x - 75, p.z - 12, p.t, 1));
    const cx = camera.position.x + 75, under = camera.position.y < SEA - 0.02;
    if (under) {
      const L = lookAt(cx);
      scene.fog.color.copy(L.color); scene.fog.density = L.density * (st.blind ? 1.5 : 1); scene.background = null; sky.visible = false; deepDome.visible = true; deepDome.position.copy(camera.position); deepDome.material.uniforms.uC.value.copy(L.color);
      hemi.intensity = THREE.MathUtils.lerp(0.75, 1.1, smooth(0, 140, cx)); sun.intensity = THREE.MathUtils.lerp(0.6, 1.3, smooth(0, 140, cx));
      // the Dark Trench: pitch dark for eyes; someone without sight feels it by echo instead
      const tk = smooth(15.5, 19, cx) * (1 - smooth(47, 51, cx));
      if (tk > 0 && (st.dark || st.echo)) {
        scene.fog.color.lerp(_c2.set(st.echo ? 0x020a16 : 0x01040a), tk); scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, st.echo ? 0.07 : 0.2, tk);
        deepDome.material.uniforms.uC.value.copy(scene.fog.color); hemi.intensity *= 1 - 0.85 * tk; sun.intensity *= 1 - 0.9 * tk;
        camFill.intensity = 6 * (1 - (st.echo ? 0.4 : 0.3) * tk);
      } else camFill.intensity = 6;
      bloom.strength = THREE.MathUtils.lerp(0.42, 0.2, smooth(110, 145, cx)); renderer.toneMappingExposure = THREE.MathUtils.lerp(1.0, 0.88, smooth(120, 146, cx));
    } else {
      scene.fog.color.set(0xa8dcff).lerp(_c2.set(0x8a9aae), stormK * 0.8); scene.fog.density = 0.004 + stormK * 0.006; scene.background = null; sky.visible = true; deepDome.visible = false;
      hemi.intensity = 1.05; sun.intensity = 1.6; bloom.strength = 0.1; renderer.toneMappingExposure = 0.82;
    }
    skyMat.uniforms.uDawn.value = st.dawn || 0; skyMat.uniforms.uStorm.value = stormK;
    // cave: the door sinks when everyone has chosen; the Witch sways
    cave.door.position.y = THREE.MathUtils.lerp(cave.door.position.y, st.doorOpen ? -20 : -6.5, dt * 0.8);
    cave.updateTentacles(time);
    cave.witch.position.y = ground(WITCH.x, WITCH.z) + Math.sin(time * 0.8) * 0.15;
    cave.jarM.emissiveIntensity = 1 + 0.3 * Math.sin(time * 2);
    for (const k in altars) { const A = altars[k]; A.orb.position.y = 0.95 + Math.sin(time * 1.5 + k.length) * 0.08; A.icon.material.opacity = st.doorOpen ? 0.25 : 1; }
    // the anglerfish: lures sway; hidden from those who sense by echo (they hear the fish instead)
    anglers.forEach((A, i) => {
      const sw = Math.sin(time * 0.9 + i * 2) * 0.25;
      A.lure.position.copy(A.base).add(new THREE.Vector3(sw, Math.sin(time * 1.3 + i) * 0.15, sw * 0.6)); A.halo.position.copy(A.lure.position); A.light.position.copy(A.lure.position);
      const showLure = !st.echo; A.lure.visible = A.halo.visible = showLure; A.light.intensity = showLure ? 6 + Math.sin(time * 3 + i) * 1.2 : 0;
      A.halo.material.opacity = 0.75 + 0.2 * Math.sin(time * 2.2 + i);
      A.snap = Math.max(0, A.snap - dt); A.jaw.rotation.x = A.snap > 0 ? -0.1 : 0.45 + Math.sin(time * 0.6 + i) * 0.08;
    });
    // the whale
    const wl = st.whale || { on: false };
    if (wl.on) { whale.x = wl.x; whale.vis = Math.min(1, whale.vis + dt); } else { whale.vis = Math.max(0, whale.vis - dt * 2); whale.x += 5.2 * dt; }
    whale.g.visible = whale.vis > 0.01;
    if (whale.g.visible) {
      const wx = whale.x, y = Math.min(ground(wx, 12) + 4.6, SEA - 3.2) + Math.sin(time * 0.7) * 0.3 + Math.max(0, wx - 76) * 0.9;   // past the canyon it rises up and away
      whale.g.position.copy(W(wx, 12, y)); whale.g.rotation.set(0, 0, Math.sin(time * 1.4) * 0.04 + Math.min(0.5, Math.max(0, wx - 76) * 0.06));
      whale.tail.rotation.z = Math.sin(time * 1.4) * 0.35; whale.flips.forEach((f, k) => f.rotation.x = Math.sin(time * 0.7 + k) * 0.15);
      whale.wake.forEach(m => { const u = m.userData; m.visible = wl.on; u.dx -= dt * 2; if (u.dx < -10) u.dx = 0; m.position.copy(W(wx - 6 + u.dx, 12 + u.dz, y - 2 + u.dy)); m.lookAt(camera.position); });
    } else whale.wake.forEach(m => m.visible = false);
    // the ship: hatch opens; dial turns to the last symbol entered; the code glows in the porthole
    const sh = st.ship || {};
    ship.doors.forEach(({ d, k }) => { d.rotation.y = THREE.MathUtils.lerp(d.rotation.y, sh.open ? -k * 1.5 : 0, dt * 2); });
    ship.spin.rotation.x = THREE.MathUtils.lerp(ship.spin.rotation.x, (sh.last || 0) * Math.PI / 2, dt * 6);
    (sh.code || []).forEach((c, i) => { const t = SYM_TEX[SYMBOLS[c]]; if (ship.codeSprites[i].material.map !== t) { ship.codeSprites[i].material.map = t; ship.codeSprites[i].material.needsUpdate = true; } });
    ship.codeSprites.forEach(sp => sp.visible = !sh.open && !st.echo && !!sh.code);
    ship.portGlow.material.opacity = sh.open ? 0.15 : 0.5 + 0.2 * Math.sin(time * 2);
    ship.light.intensity = sh.open ? 2 : 4 + Math.sin(time * 3);
    // the storm: a wall of surf rushes back toward the sea
    surf.k = st.wave > 0 ? 1 - st.wave / 1.2 : -1;
    surf.m.visible = surf.k >= 0;
    if (surf.m.visible) { const sx = 152 - surf.k * 26; surf.m.position.copy(W(sx, 12, SEA + 0.6)); surf.m.material.opacity = 0.55 * Math.sin(Math.min(1, surf.k * 1.2) * Math.PI); }
    stormK = THREE.MathUtils.lerp(stormK, st.storm ? 1 : 0, dt * 0.6);
    // the current
    for (const m of streaks) { const u = m.userData; u.x -= u.sp * dt; if (u.x < 52) u.x = 81; m.position.copy(W(u.x, u.z, ground(u.x, u.z) + u.y)); m.lookAt(camera.position); m.rotation.z = 0; }
    // marine snow follows the camera, drifting slowly down
    { const pa = snow.geometry.attributes.position, c = camera.position; for (let i = 0; i < pa.count; i++) { let x = pa.getX(i), y = pa.getY(i) - dt * 0.15, z = pa.getZ(i); const rx = x - c.x, ry = y - c.y, rz = z - c.z; if (rx > 20) x -= 40; else if (rx < -20) x += 40; if (ry > 20) y -= 40; else if (ry < -20) y += 40; if (rz > 20) z -= 40; else if (rz < -20) z += 40; pa.setXYZ(i, x, Math.min(y, SEA - 0.2), z); } pa.needsUpdate = true; snow.visible = under && !st.echo; }
    for (const s of shafts) { s.sh.visible = under && !st.echo && !(st.dark); s.sh.rotation.z = 0.18 + Math.sin(time * 0.15 + s.ph) * 0.04; }
    for (const sc of schools) {
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
      if (sc.follow) { const f = st.focus || camera.position; sc.fx = sc.fx === undefined ? f.x : THREE.MathUtils.lerp(sc.fx, f.x, dt * 0.5); sc.fz = sc.fz === undefined ? f.z : THREE.MathUtils.lerp(sc.fz, f.z, dt * 0.5); sc.fy = sc.fy === undefined ? f.y : THREE.MathUtils.lerp(sc.fy, f.y + 1.5, dt * 0.5); sc.inst.visible = under; }
      sc.offs.forEach(([ph, dr, dy, spd], i) => { const a = time * sc.sp * spd + ph * 0.25 + i * 0.02, rr = sc.r + dr; if (sc.follow) p.set(sc.fx + Math.cos(a) * rr, sc.fy + dy + Math.sin(a * 3 + ph) * 0.15, sc.fz + Math.sin(a) * rr); else p.copy(W(sc.cx + Math.cos(a) * rr, sc.cz + Math.sin(a) * rr, sc.y + dy + Math.sin(a * 3 + ph) * 0.15)); e.set(0, -a + Math.PI, Math.sin(time * 9 + ph) * 0.15); q.setFromEuler(e); m4.compose(p, q, one); sc.inst.setMatrixAt(i, m4); });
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
      u.tents.forEach((t, k) => { t.rotation.x = Math.sin(time * 1.4 + k + i) * 0.12; t.rotation.z = Math.cos(time * 1.1 + k * 0.7 + i) * 0.12; });
      const calm = j.calm > 0; u.mat.emissiveIntensity = calm ? 1.0 : 0.45; u.glow.material.opacity = calm ? 0.5 : 0.25;
      // to echo-sense, a jellyfish is silent — until a song makes it glow
      g.visible = !st.echo || calm;
    });
    fx.update(dt);
    return { under };
  }

  return { renderer, scene, camera, composer, grade, bloom, fx, guides, altars, anglers, cave, whale, resize, update, ground };
}
