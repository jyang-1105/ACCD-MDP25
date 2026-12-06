// The light behind the page: a slow, warped field drawn in WebGL.
// Day is pale and almost white; at the moment of the reading it turns to night.
// It gathers around the Moon, brightens with the Moon's phase,
// and churns harder when the model is sampling at a higher temperature.

const VERT = `
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 u_res;
uniform float u_time, u_night, u_stir, u_bright, u_turb, u_pulse, u_sunAlt;
uniform vec2 u_sun;
uniform vec2 u_center, u_mouse;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float asp = u_res.x / u_res.y;
  vec2 p = uv - 0.5; p.x *= asp;
  vec2 c = u_center - 0.5; c.x *= asp;
  vec2 d = p - c;
  float r = length(d);

  // stirring: the field turns around the Moon
  float ang = u_stir * 3.0 * exp(-r * 2.2);
  p = c + mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * d;

  // the pointer parts the light a little
  vec2 m = u_mouse - 0.5; m.x *= asp;
  p += (p - m) * 0.12 * exp(-length(p - m) * 5.0);

  float t = u_time * (0.025 + 0.04 * u_turb + 0.22 * u_stir);
  vec2 q = vec2(fbm(p * 1.5 + t), fbm(p * 1.5 - t + 5.2));
  float warp = 1.6 + 1.6 * u_turb + 2.2 * u_stir;
  vec2 rr = vec2(fbm(p * 1.5 + warp * q + vec2(1.7, 9.2) + t * 1.3),
                 fbm(p * 1.5 + warp * q + vec2(8.3, 2.8) - t));
  float f = fbm(p * 1.5 + warp * rr);
  float glow = exp(-r * r * (2.6 - 1.6 * u_pulse)); // breathing widens the light
  float fn = smoothstep(0.18, 0.56, f); // spread the field to the full range

  // day: paper white with an opal drift of pale colour
  vec3 opal = mix(vec3(0.78, 0.84, 1.0), vec3(1.0, 0.84, 0.86), smoothstep(0.22, 0.52, q.x));
  opal = mix(opal, vec3(0.80, 0.97, 0.92), smoothstep(0.35, 0.6, rr.y) * 0.7);
  float veil = smoothstep(0.3, 0.95, fn) * (0.55 + 0.5 * glow);
  vec3 day = mix(vec3(1.0), opal, clamp(veil * (1.0 + 0.9 * u_pulse), 0.0, 1.0));

  // the real Sun: warm and low in the morning and evening, white at its height,
  // and its light comes in from the side of the page where it stands
  float up = clamp(u_sunAlt / 40.0, 0.0, 1.0);
  float warmth = 1.0 - smoothstep(0.0, 0.6, up);
  vec2 sp = u_sun - 0.5; sp.x *= asp;
  float bloom = exp(-dot(p - sp, p - sp) * 3.0);
  day = mix(day, day * vec3(1.0, 0.86, 0.72), warmth * 0.55 * (0.5 + 0.5 * bloom));
  day += vec3(1.0, 0.93, 0.80) * bloom * 0.18 * step(0.0, u_sunAlt);
  day = mix(day, vec3(0.42, 0.44, 0.58) * (0.8 + 0.4 * fn), smoothstep(0.0, -6.0, u_sunAlt) * 0.6);
  day = mix(day, vec3(1.0), pow(1.0 - fn, 3.0) * 0.6);

  // night: deep ink-blue, with light pooling and streaming where the Moon is
  vec3 night = vec3(0.012, 0.016, 0.06) + vec3(0.02, 0.01, 0.05) * (1.0 - uv.y);
  vec3 aur = mix(vec3(0.20, 0.35, 1.0), vec3(0.35, 1.0, 0.85), smoothstep(0.22, 0.52, q.y));
  aur = mix(aur, vec3(1.0, 0.50, 0.80), smoothstep(0.38, 0.62, rr.x) * 0.6);
  float inten = pow(fn, 1.8) * (0.45 + 1.1 * glow) * (0.7 + 0.6 * u_bright);
  // keep the middle of the page, where the words sit, a little darker
  float calm = 0.6 + 0.4 * smoothstep(0.1, 0.45, abs(uv.x - 0.5) + abs(uv.y - 0.42) * 0.6);
  night += aur * inten * 0.8 * calm;
  night += vec3(0.85, 0.9, 1.0) * pow(glow, 14.0) * (0.12 + 0.25 * u_bright + 0.3 * u_pulse);

  // dusk on the way between
  float dusk = u_night * (1.0 - u_night) * 4.0;
  vec3 duskCol = mix(vec3(0.55, 0.52, 0.80), vec3(0.95, 0.62, 0.70), smoothstep(0.22, 0.52, q.x)) * (0.7 + 0.5 * f);
  vec3 col = mix(day, night, smoothstep(0.0, 1.0, u_night));
  col = mix(col, duskCol, dusk * 0.55);
  float g = hash(gl_FragCoord.xy + fract(u_time * 7.0) * 100.0) - 0.5;
  col += g * mix(0.04, 0.07, u_night);
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Sky {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = { sunAlt: 30, sx: 0.5, sy: 0.8, pulse: 0, night: 0, stir: 0, bright: 0.5, turb: 0.3, cx: 0.5, cy: 0.7, mx: -1, my: -1 };
    this.target = { ...this.state };
    const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
    this.gl = gl;
    if (!gl) return;

    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("sky shader failed:", gl.getProgramInfoLog(prog));
      this.gl = null; // the page falls back to a plain dark background
      return;
    }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    for (const n of ["u_res", "u_time", "u_night", "u_stir", "u_bright", "u_turb", "u_pulse", "u_sunAlt", "u_sun", "u_center", "u_mouse"]) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }

    this.still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    addEventListener("resize", () => this.resize());
    addEventListener("pointermove", (e) => {
      this.target.mx = e.clientX / innerWidth;
      this.target.my = 1 - e.clientY / innerHeight;
    });
    this.resize();
    this.t0 = performance.now();
    requestAnimationFrame((n) => this.frame(n));
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(innerWidth * dpr);
    this.canvas.height = Math.round(innerHeight * dpr);
    this.gl && this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  set(values) { Object.assign(this.target, values); }

  // place the Sun's light: facing south, east is on the left and west on the right
  setSun(alt, az) {
    const sx = Math.min(1.1, Math.max(-0.1, 0.5 + ((az - 180) / 90) * 0.42));
    const sy = Math.min(1.1, Math.max(-0.1, 0.3 + (alt / 60) * 0.8));
    this.set({ sunAlt: alt, sx, sy });
  }
  jump(values) { Object.assign(this.target, values); Object.assign(this.state, values); }

  // follow an element on the page (the Moon) with the light
  follow(el) { this.followEl = el; }

  frame(now) {
    const gl = this.gl, s = this.state, tg = this.target;
    if (this.followEl) {
      const b = this.followEl.getBoundingClientRect();
      tg.cx = (b.left + b.width / 2) / innerWidth;
      tg.cy = 1 - (b.top + b.height / 2) / innerHeight;
    }
    const ease = (k, rate) => (s[k] += (tg[k] - s[k]) * rate);
    ease("night", 0.018);
    ease("pulse", 0.04);
    ease("sunAlt", 0.05);
    ease("sx", 0.05);
    ease("sy", 0.05);
    ease("stir", 0.03);
    ease("bright", 0.05);
    ease("turb", 0.05);
    ease("cx", 0.12);
    ease("cy", 0.12);
    ease("mx", 0.06);
    ease("my", 0.06);

    const time = this.still ? 20 : (now - this.t0) / 1000;
    gl.uniform2f(this.u.u_res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.u.u_time, time);
    gl.uniform1f(this.u.u_night, s.night);
    gl.uniform1f(this.u.u_stir, s.stir);
    gl.uniform1f(this.u.u_bright, s.bright);
    gl.uniform1f(this.u.u_turb, s.turb);
    gl.uniform1f(this.u.u_pulse, s.pulse);
    gl.uniform1f(this.u.u_sunAlt, s.sunAlt);
    gl.uniform2f(this.u.u_sun, s.sx, s.sy);
    gl.uniform2f(this.u.u_center, s.cx, s.cy);
    gl.uniform2f(this.u.u_mouse, s.mx, s.my);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame((n) => this.frame(n));
  }
}
