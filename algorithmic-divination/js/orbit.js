// The star map: a ring of the twelve houses with today's Moon and planets on it.
// House 1 begins at the left horizon and the houses run counter-clockwise, as in a birth chart.
// The ring can be turned by dragging; the Moon can be pressed and held.

import { GLYPHS, SIGNS, PLANETS, PLANET_GLYPHS, mulberry32 } from "./astro.js";

const NS = "http://www.w3.org/2000/svg";
const S = 400, C = 200, R = 150;
const rad = Math.PI / 180;
const el = (name, attrs = {}, parent) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
};
const pt = (deg, r) => [C - r * Math.cos(deg * rad), C + r * Math.sin(deg * rad)];
const arc = (a0, a1, r) => {
  const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r);
  return `M${x0},${y0} A${r},${r} 0 0 0 ${x1},${y1}`;
};
const ORD = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

function litPath(elong, r) {
  const e = ((elong % 360) + 360) % 360;
  const waxing = e <= 180;
  const k = Math.cos((waxing ? e : 360 - e) * rad);
  const rx = Math.abs(k * r);
  const edge = waxing ? 1 : 0;
  const term = waxing ? (k > 0 ? 0 : 1) : (k > 0 ? 1 : 0);
  return `M0,${-r} A${r},${r} 0 0 ${edge} 0,${r} A${rx},${r} 0 0 ${term} 0,${-r} Z`;
}

export function drawOrbit(svg, { startLon, moonLon, phaseAngle, house, sunLon, planets = {}, seed = 1, animate = true, onInfo = () => {} }) {
  svg.innerHTML = "";
  svg.setAttribute("viewBox", `0 0 ${S} ${S}`);
  const toAngle = (lon) => (((lon - startLon) % 360) + 360) % 360;
  const houseOf = (lon) => Math.floor(toAngle(lon) / 30) + 1;
  const signOfLon = (lon) => SIGNS[Math.floor((((lon % 360) + 360) % 360) / 30)];

  const spin = el("g", { class: "o-spin" }, svg); // everything that turns when dragged

  // a field of faint stars inside the ring, different for every birthday
  const rand = mulberry32(seed);
  const stars = el("g", { class: "o-stars" }, spin);
  for (let i = 0; i < 140; i++) {
    const a = rand() * 360, r = 30 + Math.sqrt(rand()) * (R - 40);
    const [x, y] = pt(a, r);
    const s = el("circle", { cx: x, cy: y, r: (0.4 + rand() * 1.1).toFixed(2), class: "o-star" }, stars);
    s.style.animationDelay = `${(rand() * 6).toFixed(2)}s`;
    s.style.animationDuration = `${(3 + rand() * 5).toFixed(2)}s`;
  }

  el("circle", { cx: C, cy: C, r: R, class: "o-ring" }, spin);
  el("circle", { cx: C, cy: C, r: R - 52, class: "o-ring o-faint" }, spin);
  if (house) el("path", { d: arc((house - 1) * 30, house * 30, R), class: "o-house" }, spin);

  for (let i = 0; i < 12; i++) {
    const a = i * 30;
    const [x0, y0] = pt(a, R - (i === 0 ? 14 : 6)), [x1, y1] = pt(a, R + (i === 0 ? 14 : 6));
    el("line", { x1: x0, y1: y0, x2: x1, y2: y1, class: "o-tick" }, spin);
    const [s0x, s0y] = pt(a, R - 52), [s1x, s1y] = pt(a, R - 6);
    el("line", { x1: s0x, y1: s0y, x2: s1x, y2: s1y, class: "o-spoke" }, spin);
    const sign = (Math.floor(startLon / 30) + i) % 12;
    const [gx, gy] = pt(a + 15, R + 24);
    el("text", { x: gx, y: gy, class: "o-glyph" }, spin).textContent = GLYPHS[sign];
    const [nx, ny] = pt(a + 15, R - 64);
    el("text", { x: nx, y: ny, class: house === i + 1 ? "o-num o-num-on" : "o-num" }, spin).textContent = i + 1;
  }

  // planets sit on an inner track
  for (const p of PLANETS) {
    if (planets[p] == null) continue;
    const [x, y] = pt(toAngle(planets[p]), R - 30);
    const g = el("g", { transform: `translate(${x},${y})`, class: "o-planet", tabindex: 0 }, spin);
    el("circle", { r: 9, class: "o-planet-hit" }, g);
    el("text", { class: "o-planet-glyph" }, g).textContent = PLANET_GLYPHS[p];
    const info = `${cap(p)} is in ${cap(signOfLon(planets[p]))}, in your ${ORD[houseOf(planets[p])]} house.`;
    el("title", {}, g).textContent = info;
    g.addEventListener("click", (e) => { e.stopPropagation(); onInfo(info); });
    g.addEventListener("keydown", (e) => { if (e.key === "Enter") onInfo(info); });
  }

  if (sunLon != null) {
    const [sx, sy] = pt(toAngle(sunLon), R);
    const g = el("g", { transform: `translate(${sx},${sy})`, class: "o-planet" }, spin);
    el("circle", { r: 7, class: "o-sun" }, g);
    el("circle", { r: 1.6, class: "o-sun-dot" }, g);
    el("title", {}, g).textContent = `Your Sun, in ${cap(signOfLon(sunLon))}.`;
    g.addEventListener("click", (e) => { e.stopPropagation(); onInfo(`Your Sun is in ${cap(signOfLon(sunLon))}. It anchors your first house.`); });
  }

  // the Moon, with a ring that fills while it is held
  const moon = el("g", { class: "o-moon" }, spin);
  el("circle", { r: 22, class: "o-moon-hit" }, moon);
  const hold = el("circle", { r: 17, class: "o-hold", transform: "rotate(-90)" }, moon);
  const holdLen = 2 * Math.PI * 17;
  hold.style.strokeDasharray = `${holdLen}`;
  hold.style.strokeDashoffset = `${holdLen}`;
  el("circle", { r: 10, class: "o-moon-dark" }, moon);
  el("path", { d: litPath(phaseAngle, 10), class: "o-moon-lit" }, moon);
  el("circle", { r: 10, class: "o-moon-edge" }, moon);

  const target = toAngle(moonLon);
  const place = (a) => {
    const [mx, my] = pt(a, R);
    moon.setAttribute("transform", `translate(${mx},${my})`);
  };
  const still = !animate || matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still) place(target);
  else {
    const t0 = performance.now(), dur = 2200;
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    (function tick(now) {
      const t = Math.min(1, (now - t0) / dur);
      place(target * ease(t));
      if (t < 1) requestAnimationFrame(tick);
    })(t0);
  }

  // drag the ring to turn it; it drifts back to where the sky really is
  let rot = 0, dragging = false, last = 0;
  const angleAt = (e) => {
    const b = svg.getBoundingClientRect();
    return Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) / rad;
  };
  const apply = () => spin.setAttribute("transform", `rotate(${rot} ${C} ${C})`);
  svg.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".o-moon") || e.target.closest(".o-planet")) return;
    dragging = true; last = angleAt(e); svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const a = angleAt(e);
    let d = a - last;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    rot += d; last = a; apply();
  });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    const back = () => {
      if (dragging) return;
      rot *= 0.9;
      apply();
      if (Math.abs(rot) > 0.1) requestAnimationFrame(back);
      else { rot = 0; apply(); }
    };
    setTimeout(() => requestAnimationFrame(back), 900);
  };
  svg.addEventListener("pointerup", release);
  svg.addEventListener("pointercancel", release);

  return {
    moon,
    // press and hold the Moon for `ms`; resolves when the hold completes
    awaitHold(ms = 2600) {
      moon.classList.add("o-moon-live");
      return new Promise((resolve) => {
        let t0 = 0, raf = 0;
        const set = (k) => (hold.style.strokeDashoffset = `${holdLen * (1 - k)}`);
        const step = (now) => {
          const k = Math.min(1, (now - t0) / ms);
          set(k);
          if (k >= 1) { cleanup(); resolve(); }
          else raf = requestAnimationFrame(step);
        };
        const down = (e) => { e.preventDefault(); t0 = performance.now(); raf = requestAnimationFrame(step); };
        const up = () => { cancelAnimationFrame(raf); if (hold.style.strokeDashoffset !== "0") set(0); };
        const keyDown = (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) down(e); };
        const cleanup = () => {
          moon.classList.remove("o-moon-live");
          moon.removeEventListener("pointerdown", down);
          removeEventListener("pointerup", up);
          moon.removeEventListener("keydown", keyDown);
          moon.removeEventListener("keyup", up);
        };
        moon.setAttribute("tabindex", "0");
        moon.addEventListener("pointerdown", down);
        addEventListener("pointerup", up);
        moon.addEventListener("keydown", keyDown);
        moon.addEventListener("keyup", up);
        moon.focus({ preventScroll: true });
      });
    },
  };
}
