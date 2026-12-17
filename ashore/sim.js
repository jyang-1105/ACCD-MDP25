// Ashore — the rules (no rendering, no networking).
// Everyone starts as a whole merfolk. In the Sea Witch's cave each gives up ONE ability — Hands,
// Sight or Tail — for the chance to go ashore. Voice is kept. Each place on the way has one key:
//   Anglerfish Deep : only those WITHOUT sight are not fooled by the lure (and can feel the walls)
//   Whale Current   : only a tail keeps up with the whale's slipstream
//   Sunken Ship     : eyes read the code through the porthole, hands turn the dial
//   Jellyfish       : sing together; eyes see where the jellyfish are
//   Storm Shore     : nobody gets out of the surf alone — hold on to each other
// Holding on to someone lends you what they have. x runs along the course (0 cave .. 150 beach).

export const ABIL = ['hands', 'sight', 'tail'];
export const LANE = { Z0: 1, Z1: 23, ZC: 12 };
export const ZONES = [
  { key: 'cave',   name: 'The Witch’s Cave',     x0: 0,   x1: 16 },
  { key: 'abyss',  name: 'The Anglerfish Deep',  x0: 16,  x1: 50 },
  { key: 'whale',  name: 'The Whale Current',    x0: 50,  x1: 82 },
  { key: 'ship',   name: 'The Sunken Ship',      x0: 82,  x1: 98 },
  { key: 'jelly',  name: 'The Jellyfish',        x0: 98,  x1: 124 },
  { key: 'storm',  name: 'The Storm Shore',      x0: 124, x1: 160 },
];
export const zoneOf = x => { for (let i = ZONES.length - 1; i >= 0; i--) if (x >= ZONES[i].x0) return i; return 0; };

export const C = {
  DT: 0.05,
  SWIM: 4.4, CRAWL: 1.1, TOW_COST: 0.16, GRAB_R: 1.9,
  CHOOSE_T: 45,
  LURE_R: 5.2, SWALLOW_R: 1.3,
  CURRENT: 5.0, EDDY_R: 2.4, WHALE_PERIOD: 24, WHALE_PASS: 9, WHALE_V: 5.2, WAKE_PUSH: 2.8,
  DIAL_R: 1.8, PORT_R: 1.8,
  STING_R: 1.05, STUN: 1.3, SING_R: 2.2, SING_ADD: 1.9, SING_NEAR: 4.5,
  WAVE_EVERY: 7, WAVE_X: 128,
  SHORE_X: 147, ARRIVE_X: 149,
};

// Anglerfish Deep: walls of kelp, each with one gap, and anglerfish waiting off the path
export const WALLS = [];
export const GAPS = [[22, 4], [28.5, 19], [35, 7], [41.5, 18], [47, 10]];
for (const [x, gz] of GAPS) {
  const g0 = gz - 1.9, g1 = gz + 1.9;
  if (g0 > 0) WALLS.push({ x0: x - 0.5, x1: x + 0.5, z0: -1, z1: g0 });
  if (g1 < 25) WALLS.push({ x0: x - 0.5, x1: x + 0.5, z0: g1, z1: 25 });
}
export const LURES = [[26, 2.4], [31.8, 21.6], [38.6, 2.6], [44.8, 21.4]];
export const DOOR = { x0: 15.4, x1: 16.6 };
export const EDDIES = [[57, 6.5], [63, 17.5], [69, 6], [74.5, 17], [79, 8]];
export const SHIP = { x0: 89.2, x1: 90.8, z0: 10, z1: 14 };
export const DIAL = { x: 87.2, z: 5 };
export const PORT = { x: 86.6, z: 19.5 };
export const SYMBOLS = ['star', 'moon', 'shell', 'fish'];
export const ALTARS = { hands: { x: 11, z: 5.5 }, sight: { x: 12.5, z: 12 }, tail: { x: 11, z: 18.5 } };
export const WITCH = { x: 6.5, z: 12 };
export const PATH = [[4, 12], [13, 12], [18, 12], [22, 4], [25, 12], [28.5, 19], [32, 12], [35, 7], [38, 12], [41.5, 18], [44.5, 13], [47, 10],
  [51, 12], [80, 12], [86, 12], [90, 12], [95, 12], [111, 12], [125, 12], [140, 12], [153, 12]];

export function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const DEFAULTS = { players: 6, mix: 'diverse', current: 1, jellies: 26, time: 420, seed: 7 };
const NAMES = ['Coral', 'Pearl', 'Kelp', 'Nori', 'Shell', 'Brine', 'Tide', 'Foam', 'Sandy', 'Reef', 'Moss', 'Drift'];

export const inEddy = (x, z) => EDDIES.some(([ex, ez]) => Math.hypot(x - ex, z - ez) < C.EDDY_R);
export const inCurrent = (x, z) => x > 52 && x < 81 && !inEddy(x, z);
export function whaleAt(t, doorT) {
  if (doorT === undefined || doorT === null) return { on: false, x: 40 };
  const ph = (t - doorT - 6) % C.WHALE_PERIOD;
  if (ph < 0 || ph > C.WHALE_PASS) return { on: false, x: 40, next: ph < 0 ? -ph : C.WHALE_PERIOD - ph };
  return { on: true, x: 44 + ph * C.WHALE_V, ph };
}
export const inWake = (w, x, z) => w.on && x > w.x - 9 && x < w.x + 0.8 && Math.abs(z - 12) < 5.5;

export function createSim(params = {}) {
  const p = { ...DEFAULTS, ...params };
  const rnd = mulberry32(p.seed * 7919 + 13);
  const s = {
    p, t: 0, over: false, win: false, doorOpen: false, doorT: null, events: [],
    whale: { on: false, x: 40 },
    ship: { code: [0, 1, 2].map(() => Math.floor(rnd() * 4)), entered: [], open: false, known: false },
    waveT: C.WAVE_EVERY, wave: 0,
    m: [], jel: [], help: [],
  };
  for (let i = 0; i < p.players; i++) {
    s.m.push({
      id: i, human: false, name: NAMES[i % NAMES.length],
      x: 2.5 + rnd() * 3, z: 8 + rnd() * 8, vx: 0, vz: 0, yaw: Math.PI / 2,
      lost: null, r: { hands: true, sight: true, tail: true, voice: true },
      inX: 0, inZ: 0, sing: false, singT: 0, singR: 0,
      hold: -1, stun: 0, wash: 0, arrived: false, arriveT: 0, foam: false, ping: 0, swallowed: 0,
      choseAt: 2 + rnd() * 6, wob: rnd() * 6, wait: 0,
    });
  }
  for (let i = 0; i < p.jellies; i++) { const hx = 100 + rnd() * 22, hz = 2 + rnd() * 20; s.jel.push({ x: hx, z: hz, hx, hz, vx: 0, vz: 0, calm: 0, ph: rnd() * 6 }); }

  // ---------------------------------------------------------------- the test recorder: everything that happens, for playtests
  const blankP = () => ({ picks: [], zoneT: [0, 0, 0, 0, 0, 0], zoneIn: [null, null, null, null, null, null], idle: 0, towed: 0, towing: 0, alone: 0,
    swallow: 0, washed: 0, sting: 0, ping: 0, sing: 0, grabs: 0, reads: 0, dials: 0, wrong: 0 });
  const R = s.rec = { start: Date.now(), log: [], pl: s.m.map(blankP), zoneFirst: [0, null, null, null, null, null], zoneAll: [0, null, null, null, null, null] };
  let forcing = false;
  const ev = e => {
    s.events.push(e);
    const q = R.pl[e.id];
    R.log.push({ t: s.t, ...e, x: s.m[e.id] ? s.m[e.id].x : undefined });
    if (!q) return;
    if (e.type === 'choose') q.picks.push({ t: s.t, k: e.k, forced: forcing });
    else if (e.type === 'swallow') q.swallow++; else if (e.type === 'washed') q.washed++; else if (e.type === 'sting') q.sting++;
    else if (e.type === 'ping') q.ping++; else if (e.type === 'grab') q.grabs++; else if (e.type === 'read') q.reads++;
    else if (e.type === 'dial') q.dials++; else if (e.type === 'wrong') q.wrong++;
  };
  // an observer's mark (pressed on the big screen), so notes and video can be matched to the log
  s.mark = () => ev({ type: 'mark' });
  const near = (a, x, z, r) => Math.hypot(a.x - x, a.z - z) < r;
  const free = a => !a.arrived && !a.foam;
  const alive = () => s.m.filter(a => !a.foam);

  // ---------------------------------------------------------------- choosing
  s.choose = (id, k) => {
    const a = s.m[id]; if (!a || s.doorOpen || !ABIL.includes(k) || a.lost === k) return;
    a.lost = k; a.r = { hands: k !== 'hands', sight: k !== 'sight', tail: k !== 'tail', voice: true };
    ev({ type: 'choose', id, k });
  };
  const lostCount = (withWants = false) => { const n = { hands: 0, sight: 0, tail: 0 }; for (const a of s.m) { const k = a.lost || (withWants && a.want); if (k) n[k]++; } return n; };
  function botChoice() {
    if (ABIL.includes(p.mix)) return p.mix;
    if (p.mix === 'random') return ABIL[Math.floor(rnd() * 3)];
    const n = lostCount(true); let best = ABIL[0];
    for (const k of ABIL) if (n[k] < n[best] || (n[k] === n[best] && rnd() < 0.5)) best = k;
    return best;
  }

  // ---------------------------------------------------------------- holding on (and sharing)
  const chainHas = (from, id) => { let c = from, n = 0; while (c >= 0 && n++ < 20) { if (c === id) return true; c = s.m[c].hold; } return false; };
  const followers = id => s.m.filter(b => b.hold === id).length;
  const chainLoad = id => { let n = 0; const st = [id]; while (st.length) { const c = st.pop(); for (const b of s.m) if (b.hold === c) { if (!b.r.tail) n++; st.push(b.id); } } return n; };
  // everyone linked to a by holding, either way round
  function group(a) {
    const seen = new Set([a.id]), st = [a.id];
    while (st.length) { const c = s.m[st.pop()]; const nb = s.m.filter(b => !b.foam && (b.hold === c.id || c.hold === b.id)); for (const b of nb) if (!seen.has(b.id)) { seen.add(b.id); st.push(b.id); } }
    return [...seen].map(i => s.m[i]);
  }
  s.group = id => group(s.m[id]).map(b => b.id);
  // what a merfolk can do right now: their own abilities, plus everything their group has
  s.shared = id => { const g = group(s.m[id]); return { hands: g.some(b => b.r.hands), sight: g.some(b => b.r.sight), tail: g.some(b => b.r.tail), echo: g.some(b => !b.r.sight) }; };
  const needChain = () => Math.min(3, alive().length);
  // close enough to a guide's voice (or holding on to someone) that the lure cannot fool you
  const guided = a => s.shared(a.id).echo || s.m.some(b => b !== a && free(b) && !b.r.sight && Math.hypot(b.x - a.x, b.z - a.z) < 2.8);
  s.guided = id => guided(s.m[id]);
  s.needChain = needChain;
  s.grabTarget = id => {
    const a = s.m[id]; if (!a || !a.r.hands || a.hold >= 0 || !free(a)) return -1;
    let best = -1, bd = C.GRAB_R;
    for (const b of s.m) { if (b.id === id || b.foam || b.stun > 0 || chainHas(b.id, id)) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < bd) { bd = d; best = b.id; } }
    return best;
  };
  function grab(a, tid) {
    if (tid < 0) return false;
    a.hold = tid; ev({ type: 'grab', id: a.id, to: tid });
    s.help.push({ from: tid, to: a.id, kind: 'tow', t0: s.t, t1: s.t });
    return true;
  }
  function letGo(a) { if (a.hold < 0) return; ev({ type: 'letgo', id: a.id, to: a.hold }); a.hold = -1; }

  // ---------------------------------------------------------------- input from people
  s.setHuman = (id, name) => { const a = s.m[id]; if (!a) return; a.human = true; if (name) a.name = name; };
  s.releaseHuman = id => { const a = s.m[id]; if (a) { a.human = false; a.inX = a.inZ = 0; a.sing = false; } };
  s.input = (id, inp) => { const a = s.m[id]; if (!a) return; a.inX = inp.x || 0; a.inZ = inp.z || 0; a.sing = !!inp.sing; };
  // E: choose at an altar · read the code at the porthole · take hold of someone / let go
  s.interact = id => {
    const a = s.m[id]; if (!a || !free(a)) return null;
    if (!s.doorOpen) { for (const k of ABIL) if (near(a, ALTARS[k].x, ALTARS[k].z, 2.4)) { s.choose(id, k); return 'choose'; } }
    if (a.hold >= 0) { letGo(a); return 'letgo'; }
    if (!s.ship.open && near(a, PORT.x, PORT.z, C.PORT_R) && s.shared(id).sight) { s.read(id); return 'read'; }
    if (grab(a, s.grabTarget(id))) return 'grab';
    return a.r.hands ? null : 'nohands';
  };
  s.call = id => { const a = s.m[id]; if (a && free(a)) { a.ping = 3; ev({ type: 'ping', id }); } };
  s.read = id => { if (s.ship.open) return; s.ship.known = true; s.ship.readBy = id; ev({ type: 'read', id, code: s.ship.code.slice() }); };
  // 1-4 at the dial: turn it to a symbol (needs hands — your own, or the hands of someone holding you)
  s.dial = (id, sym) => {
    const a = s.m[id]; if (!a || !free(a) || s.ship.open || !near(a, DIAL.x, DIAL.z, C.DIAL_R) || !s.shared(id).hands) return false;
    s.ship.entered.push(sym); s.ship.dialBy = id; ev({ type: 'dial', id, sym, n: s.ship.entered.length });
    if (s.ship.entered.length === 3) {
      if (s.ship.entered.every((v, i) => v === s.ship.code[i])) {
        s.ship.open = true; ev({ type: 'shipOpen', by: id, reader: s.ship.readBy });
        for (const b of s.m) if (b.id !== id) s.help.push({ from: id, to: b.id, kind: 'ship', t0: s.t, t1: s.t });
        if (s.ship.readBy !== undefined && s.ship.readBy !== id) for (const b of s.m) if (b.id !== s.ship.readBy) s.help.push({ from: s.ship.readBy, to: b.id, kind: 'ship', t0: s.t, t1: s.t });
      } else { s.ship.entered = []; ev({ type: 'wrong', id }); }
    }
    return true;
  };

  // ---------------------------------------------------------------- the bots
  function nextPathPoint(a) { for (const pt of PATH) if (pt[0] > a.x + 2.5) return pt; return PATH[PATH.length - 1]; }
  function route(a, x, z) {
    const dir = Math.sign(x - a.x) || 1;
    const walls = GAPS.concat(s.ship.open ? [[90, 12]] : []);
    let first = null;
    for (const [gx, gz] of walls) {
      const ahead = dir > 0 ? (gx > a.x - 0.7 && gx < x) : (gx < a.x + 0.7 && gx > x);
      if (ahead && (!first || Math.abs(gx - a.x) < Math.abs(first[0] - a.x))) first = [gx, gz];
    }
    if (!first) return [x, z];
    const [gx, gz] = first;
    if (Math.abs(a.x - gx) < 0.75 || Math.abs(a.z - gz) < 1.0) return [gx + dir * 1.8, gz];
    return [gx - dir * 1.3, gz];
  }
  function steerTo(a, x, z, slow = 1, through = false, blind = false) {
    if (!blind) [x, z] = route(a, x, z);
    const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz);
    if (d < 0.25) { a.inX = a.inZ = 0; return d; }
    const k = (through ? 1 : Math.min(1, d / 1.2)) * slow;
    a.inX = dx / d * k; a.inZ = dz / d * k; return d;
  }
  // who is a good one to hold on to, here
  function goodLead(a, b, zi) {
    if (!b.r.tail) return false;
    if (zi === 1) return !b.r.sight;                // in the deep, follow someone who is not fooled by the light
    if (zi === 4) return b.r.sight || a.r.sight;    // among the jellyfish, someone has to see
    return true;
  }
  function needsLead(a, zi) {
    if (zi === 1) return a.r.sight || !a.r.tail;
    if (zi === 2) return !a.r.tail;
    if (zi === 4) return !a.r.sight || !a.r.tail;
    return false;
  }
  function think(a) {
    a.inX = a.inZ = 0; a.sing = false;
    if (!free(a) || a.stun > 0 || a.wash > 0) return;
    if (!s.doorOpen) {
      if (!a.lost && s.t > a.choseAt) { const k = a.want || (a.want = botChoice()); const al = ALTARS[k]; if (steerTo(a, al.x - 1, al.z) < 1.2) s.choose(a.id, k); }
      else if (a.lost) steerTo(a, 13.8, 8 + (a.id * 2.3) % 8, 0.6);
      return;
    }
    const zi = zoneOf(a.x);
    // the storm: get into a chain of at least three, then go
    if (zi === 5) {
      const g = group(a);
      if (g.length < needChain() && !s.m.every(b => b.foam || b.arrived || g.includes(b))) {
        if (a.hold < 0 && a.r.hands) {
          let t = -1, td = C.GRAB_R;
          for (const b of s.m) { if (b === a || b.foam || g.includes(b) || chainHas(b.id, a.id)) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < td) { td = d; t = b.id; } }
          if (t >= 0) { grab(a, t); return; }
        }
        if (a.hold >= 0) return;
        const others = s.m.filter(b => b !== a && !b.foam && !g.includes(b) && b.x > 124);
        if (others.length) { const cost = b => Math.hypot(b.x - a.x, b.z - a.z) + (a.r.hands || b.r.hands ? 0 : 200); others.sort((u, v) => cost(u) - cost(v)); const o = others[0]; steerTo(a, o.x - 0.6, o.z, 1, true); }
        else steerTo(a, Math.min(a.x, 131), 12, 0.6);
        return;
      }
      if (a.hold >= 0) return;
      steerTo(a, 153, 12, 1, true); return;
    }
    if (a.hold >= 0) {
      const L = s.m[a.hold];
      if (!free(L)) letGo(a);
      else if (zi === 3 && !s.ship.open && a.x > 84.5 && (a.r.hands || a.r.sight)) letGo(a);   // the ship needs eyes and hands: let go and help
      else return;
    }
    if (zi === 4) a.sing = true;
    if (zi === 4) {
      const others = s.m.filter(b => b !== a && free(b) && zoneOf(b.x) === 4);
      if (others.length) { const cx = others.reduce((q, b) => q + b.x, 0) / others.length, cz = others.reduce((q, b) => q + b.z, 0) / others.length; if (Math.hypot(cx - a.x, cz - a.z) > 3.5) { steerTo(a, cx, cz); return; } }
    }
    // the sunken ship
    if (zi === 3 && !s.ship.open) {
      if (a.x < SHIP.x0) {
        const atDial = s.m.find(b => b !== a && free(b) && near(b, DIAL.x, DIAL.z, C.DIAL_R));
        const atPort = s.m.find(b => b !== a && free(b) && near(b, PORT.x, PORT.z, C.PORT_R));
        if (a.r.hands && (!atDial || atDial.human && atDial.wait > 20)) {
          if (steerTo(a, DIAL.x, DIAL.z) < 0.6) {
            a.wait += C.DT;
            if (s.ship.known && a.wait > 1.5 && (a.wait % 0.8) < C.DT) s.dial(a.id, s.ship.code[s.ship.entered.length]);
          }
          return;
        }
        if (a.r.sight && !atPort) { if (steerTo(a, PORT.x, PORT.z) < 0.6) { a.wait += C.DT; if (a.wait > 2 && !s.ship.known) s.read(a.id); } return; }
        steerTo(a, 87.6, 12 + Math.sin(a.wob) * 2, 0.6); return;
      }
    }
    if (zi === 3) a.wait = 0;
    // the whale current: wait in shelter, then ride the whale's wake
    if (zi === 2 || (zi === 1 && a.x > 48)) {
      const w = s.whale;
      if (a.r.tail && a.hold < 0) {
        const riding = inWake(w, a.x, a.z) || (w.on && w.x > a.x - 1 && w.x < a.x + 10);
        const behindMe = s.m.filter(b => b !== a && free(b) && b.hold < 0 && !b.r.tail && b.x < a.x + 1 && b.x > a.x - 12 && b.r.hands);
        if (behindMe.length && chainLoad(a.id) < 2) { const b = behindMe[0]; steerTo(a, b.x + 0.9, b.z); return; }
        if (riding) { steerTo(a, Math.max(a.x + 2, w.x - 3), 12, 1, true); return; }
        // shelter: before the canyon, or in the nearest eddy behind a rock
        let best = [50.5, 12], bd = Math.abs(a.x - 50.5) + 3;
        for (const [ex, ez] of EDDIES) { const d = Math.hypot(ex - a.x, ez - a.z); if (ex <= a.x + 1 && d < bd) { bd = d; best = [ex, ez]; } }
        steerTo(a, best[0], best[1]); return;
      }
    }
    // need someone to hold on to?
    if (needsLead(a, zi) && a.r.hands && zi >= 1 && zi <= 4) {
      let t = -1, td = C.GRAB_R;
      for (const b of s.m) { if (b === a || !free(b) || b.stun > 0 || !goodLead(a, b, zi) || chainHas(b.id, a.id)) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < td) { td = d; t = b.id; } }
      if (t >= 0) { grab(a, t); return; }
      let best = null, bd = 14;
      for (const b of s.m) { if (b === a || !free(b) || !goodLead(a, b, zi) || (b.hold >= 0 && !b.r.tail)) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < bd && chainLoad(b.id) < 3) { bd = d; best = b; } }
      if (best) { steerTo(a, best.x, best.z); return; }
    }
    // in the deep, those without sight sing (the echo) and wait for the others to catch hold
    if (zi === 1 && !a.r.sight) {
      a.sing = true;
      // someone who can see but has no hands cannot hold on to me — so I hold on to them, and lend them my echo
      const nh = s.m.filter(b => b !== a && free(b) && !b.r.hands && b.r.sight && zoneOf(b.x) === 1 && !s.shared(b.id).echo && Math.hypot(b.x - a.x, b.z - a.z) < 14);
      if (nh.length && a.hold < 0) { const b = nh[0]; if (Math.hypot(b.x - a.x, b.z - a.z) < C.GRAB_R) { grab(a, b.id); return; } steerTo(a, b.x, b.z); return; }
      const lost = s.m.filter(b => b !== a && free(b) && b.hold < 0 && b.r.hands && b.r.sight && zoneOf(b.x) <= 1 && b.x < a.x + 1 && !s.shared(b.id).echo).sort((u, v) => Math.hypot(u.x - a.x, u.z - a.z) - Math.hypot(v.x - a.x, v.z - a.z));
      if (lost.length && chainLoad(a.id) < 3) { const b = lost[0]; steerTo(a, b.x + 0.9, b.z); return; }
    }
    // anyone leading an echo group goes back for those still lost in the dark
    if (zi === 1 && a.hold < 0 && s.shared(a.id).echo && chainLoad(a.id) < 3) {
      const lost = s.m.filter(b => b !== a && free(b) && b.hold < 0 && b.r.hands && b.r.sight && zoneOf(b.x) <= 1 && b.x < a.x + 1 && !s.shared(b.id).echo && !group(a).includes(b)).sort((u, v) => Math.hypot(u.x - a.x, u.z - a.z) - Math.hypot(v.x - a.x, v.z - a.z));
      if (lost.length) { const b = lost[0]; steerTo(a, b.x + 0.9, b.z); return; }
    }
    if (zi === 1 && !a.r.sight && followers(a.id) === 0 && s.m.some(b => b !== a && free(b) && zoneOf(b.x) <= 1 && b.r.sight && !guided(b) && b.x < a.x)) { a.sing = true; return; }
    // a swimmer goes back for anyone stuck behind
    if (a.r.tail && (zi === 4) && chainLoad(a.id) < 2) {
      let stuck = null, sd = 18;
      for (const b of s.m) { if (b === a || !free(b) || b.hold >= 0 || !b.r.hands || zoneOf(b.x) !== zi || b.x > a.x - 0.5) continue; if (b.r.tail && b.r.sight) continue; if (!a.r.sight && !b.r.sight) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < sd) { sd = d; stuck = b; } }
      if (stuck) { steerTo(a, stuck.x + 0.9, stuck.z); return; }
    }
    let [tx, tz] = nextPathPoint(a);
    // the deep, with eyes and no guide: the lights are all you see; you feel along the kelp
    // no hands to hold on with: stay right by the guide's voice
    if (zi <= 1 && s.doorOpen && a.r.sight && !a.r.hands && !s.shared(a.id).echo) {
      const gs = s.m.filter(b => b !== a && free(b) && !b.r.sight).sort((u, v) => Math.hypot(u.x - a.x, u.z - a.z) - Math.hypot(v.x - a.x, v.z - a.z));
      if (gs.length) { const g = gs[0]; steerTo(a, g.x + Math.cos(a.wob) * 1.2, g.z + Math.sin(a.wob) * 1.2); return; }
    }
    if (a.r.sight && zi === 1 && !guided(a)) {
      if (!a.gdir) a.gdir = rnd() < 0.5 ? 1 : -1;
      if (a.z < 2 && a.gdir < 0 || a.z > 22 && a.gdir > 0) a.gdir *= -1;
      steerTo(a, a.x + 3, a.z + a.gdir * 3, 0.8, true, true); return;
    }
    steerTo(a, tx, tz, a.r.sight || zi === 1 ? 1 : 0.6, true);
    if (!a.r.sight && zi !== 1 && zi !== 2) { const e = Math.sin(s.t * 0.45 + a.wob), c = Math.cos(e), sn = Math.sin(e); const ix = a.inX * c - a.inZ * sn, iz = a.inX * sn + a.inZ * c; a.inX = ix; a.inZ = iz; }
    if (a.r.sight && zi === 4) for (const j of s.jel) { if (j.calm > 0) continue; const dx = a.x - j.x, dz = a.z - j.z, d = Math.hypot(dx, dz); if (d < 2.6) { a.inX += dx / d * (2.6 - d) * 0.8; a.inZ += dz / d * (2.6 - d) * 0.8; } }
  }

  // ---------------------------------------------------------------- one step
  function collide(a) {
    a.z = Math.max(LANE.Z0, Math.min(LANE.Z1, a.z));
    if (!s.doorOpen && a.x > DOOR.x0 - 0.4) a.x = DOOR.x0 - 0.4;
    if (a.x < 0.8) a.x = 0.8;
    const rects = WALLS.slice();
    if (!s.ship.open) rects.push({ x0: SHIP.x0, x1: SHIP.x1, z0: -1, z1: 25 });
    else rects.push({ x0: SHIP.x0, x1: SHIP.x1, z0: -1, z1: SHIP.z0 }, { x0: SHIP.x0, x1: SHIP.x1, z0: SHIP.z1, z1: 25 });
    const R = 0.45;
    for (const w of rects) {
      if (a.x > w.x0 - R && a.x < w.x1 + R && a.z > w.z0 - R && a.z < w.z1 + R) {
        const pl = a.x - (w.x0 - R), pr = (w.x1 + R) - a.x, pd = a.z - (w.z0 - R), pu = (w.z1 + R) - a.z, mn = Math.min(pl, pr, pd, pu);
        if (mn === pl) a.x = w.x0 - R; else if (mn === pr) a.x = w.x1 + R; else if (mn === pd) a.z = w.z0 - R; else a.z = w.z1 + R;
      }
    }
  }

  s.step = () => {
    const dt = C.DT; s.t += dt;
    if (s.over) return;
    if (!s.doorOpen) {
      if (s.t > C.CHOOSE_T) { forcing = true; for (const a of s.m) if (!a.lost) s.choose(a.id, botChoice()); forcing = false; }
      if (s.m.every(a => a.lost)) { s.doorOpen = true; s.doorT = s.t; ev({ type: 'door' }); }
    }
    const wasOn = s.whale.on;
    s.whale = whaleAt(s.t, s.doorT);
    if (s.whale.on && !wasOn) ev({ type: 'whale' });
    for (const a of s.m) if (!a.human) think(a);

    // singing: each singer clears a circle; singing together makes it bigger
    const singers = s.m.filter(a => free(a) && (a.sing || a.singT > 0));
    for (const a of s.m) a.singR = 0;
    for (const a of singers) a.singR = C.SING_R + C.SING_ADD * singers.filter(b => b !== a && Math.hypot(b.x - a.x, b.z - a.z) < C.SING_NEAR).length;
    for (const j of s.jel) {
      j.calm = Math.max(0, j.calm - dt);
      let fx = (j.hx + Math.sin(s.t * 0.3 + j.ph) * 1.5 - j.x) * 0.4, fz = (j.hz + Math.cos(s.t * 0.25 + j.ph) * 1.5 - j.z) * 0.4;
      for (const a of singers) { const dx = j.x - a.x, dz = j.z - a.z, d = Math.hypot(dx, dz) || 0.01; if (d < a.singR + 1) { j.calm = 0.8; const push = (a.singR + 1 - d) * 3; fx += dx / d * push; fz += dz / d * push; } }
      j.vx += (fx - j.vx) * Math.min(1, dt * 3); j.vz += (fz - j.vz) * Math.min(1, dt * 3);
      j.x = Math.max(98.5, Math.min(123.5, j.x + j.vx * dt)); j.z = Math.max(0.5, Math.min(23.5, j.z + j.vz * dt));
    }

    // the storm: a big wave every few seconds washes back anyone not in a chain
    s.waveT -= dt; s.wave = Math.max(0, s.wave - dt);
    if (s.waveT <= 0) {
      s.waveT = C.WAVE_EVERY; s.wave = 1.2; ev({ type: 'wave' });
      for (const a of s.m) if (free(a) && a.x > C.WAVE_X && group(a).length < needChain()) { a.wash = 0.8; for (const b of group(a)) { b.wash = 0.8; } ev({ type: 'washed', id: a.id }); }
    }

    const order = s.m.slice().sort((a, b) => depth(a) - depth(b));
    function depth(a) { let n = 0, c = a.hold; while (c >= 0 && n < 20) { n++; c = s.m[c].hold; } return n; }
    for (const a of order) {
      a.singT = Math.max(0, a.singT - dt); a.ping = Math.max(0, a.ping - dt); a.swallowed = Math.max(0, a.swallowed - dt);
      if (!free(a)) { a.vx = a.vz = 0; continue; }
      if (a.wash > 0) { a.wash -= dt; a.vx = -8; a.vz *= 0.5; a.x += a.vx * dt; collide(a); continue; }
      if (a.stun > 0) { a.stun -= dt; a.x += a.vx * dt; a.z += a.vz * dt; a.vx *= 0.9; a.vz *= 0.9; collide(a); continue; }
      if (a.hold >= 0) {
        const L = s.m[a.hold];
        if (L.foam) letGo(a);
        else {
          const back = Math.atan2(L.vz, L.vx) || L.yaw, sp = Math.hypot(L.vx, L.vz);
          const bx = sp > 0.3 ? -Math.cos(back) : (a.x - L.x), bz = sp > 0.3 ? -Math.sin(back) : (a.z - L.z), bl = Math.hypot(bx, bz) || 1;
          const tx = L.x + bx / bl * 1.15, tz = L.z + bz / bl * 1.15, k = Math.min(1, dt * 6);
          const nx = a.x + (tx - a.x) * k, nz = a.z + (tz - a.z) * k;
          a.vx = (nx - a.x) / dt; a.vz = (nz - a.z) / dt; a.x = nx; a.z = nz;
          if (Math.hypot(a.vx, a.vz) > 0.2) a.yaw = Math.atan2(a.vz, a.vx);
          collide(a);
          for (let i = s.help.length - 1; i >= 0; i--) { const e = s.help[i]; if (e.kind === 'tow' && e.to === a.id && e.from === L.id) { e.t1 = s.t; break; } }
          continue;
        }
      }
      let sp = a.r.tail ? C.SWIM : C.CRAWL;
      if (a.r.tail) sp /= 1 + C.TOW_COST * chainLoad(a.id);
      let il = Math.hypot(a.inX, a.inZ), ix = a.inX, iz = a.inZ; if (il > 1) { ix /= il; iz /= il; il = 1; }
      let vx = ix * sp, vz = iz * sp;
      // the current: too strong to swim against, except in the whale's wake (if you have a tail) or behind a rock
      if (inCurrent(a.x, a.z)) {
        if (inWake(s.whale, a.x, a.z)) { if (a.r.tail) vx += C.WAKE_PUSH; }
        else vx -= C.CURRENT * p.current;
      }
      // the anglerfish lure pulls in anyone who can see it — unless they are holding on to someone it cannot fool
      if (zoneOf(a.x) === 1 && a.r.sight && !guided(a)) {
        for (const [lx, lz] of LURES) {
          const dx = lx - a.x, dz = lz - a.z, d = Math.hypot(dx, dz);
          if (d < C.LURE_R) { const pull = 2.6 + 2.6 * (1 - d / C.LURE_R); vx += dx / d * pull; vz += dz / d * pull; }
        }
      }
      a.vx += (vx - a.vx) * Math.min(1, dt * 8); a.vz += (vz - a.vz) * Math.min(1, dt * 8);
      a.x += a.vx * dt; a.z += a.vz * dt;
      if (il > 0.1) a.yaw = Math.atan2(iz, ix);
      // nobody climbs out of the surf alone
      if (a.x > C.ARRIVE_X - 0.6 && group(a).length < needChain() && !s.m.every(b => b === a || b.foam || b.arrived || group(a).includes(b)) && !s.m.some(b => b.arrived && b.r.hands && Math.hypot(b.x - a.x, b.z - a.z) < 2.6)) a.x = C.ARRIVE_X - 0.6;
      collide(a);
      if (zoneOf(a.x) === 1) for (const [lx, lz] of LURES) if (Math.hypot(lx - a.x, lz - a.z) < C.SWALLOW_R) {
        // swallowed — and spat out at the start of the deep
        for (const b of group(a)) { b.hold = -1; }
        a.x = 18; a.z = 12; a.vx = a.vz = 0; a.stun = 1; a.swallowed = 2.5; ev({ type: 'swallow', id: a.id }); break;
      }
      if (zoneOf(a.x) === 4) for (const j of s.jel) {
        if (j.calm > 0) continue;
        if (Math.hypot(j.x - a.x, j.z - a.z) < C.STING_R) { a.stun = C.STUN; a.vx = -3.2; a.vz = (a.z - j.z) * 2; letGo(a); for (const b of s.m) if (b.hold === a.id) letGo(b); ev({ type: 'sting', id: a.id }); break; }
      }
    }
    // time accounting for the log
    if (s.doorOpen) {
      for (const a of s.m) {
        const q = R.pl[a.id]; if (!free(a)) continue;
        const zi = zoneOf(a.x); q.zoneT[zi] += dt;
        if (q.zoneIn[zi] === null) { q.zoneIn[zi] = s.t; if (R.zoneFirst[zi] === null) R.zoneFirst[zi] = s.t; }
        const heldBy = s.m.some(b => b.hold === a.id);
        if (a.hold >= 0) q.towed += dt; if (heldBy) q.towing += dt;
        if (a.hold < 0 && !heldBy) q.alone += dt;
        if (a.sing || a.singT > 0) q.sing += dt;
        if (a.human && a.hold < 0 && Math.hypot(a.inX, a.inZ) < 0.1 && !a.sing && a.stun <= 0) q.idle += dt;
      }
      for (let zi = 1; zi < 6; zi++) if (R.zoneAll[zi] === null && s.m.every(a => a.foam || R.pl[a.id].zoneIn[zi] !== null)) R.zoneAll[zi] = s.t;
    }
    // reaching the beach: the whole chain comes out together
    for (const a of s.m) if (free(a) && a.x > C.SHORE_X - 3) {
      const g = group(a);
      // those already on the beach can pull you out by the hand
      const pull = s.m.find(b => b.arrived && b.r.hands && Math.hypot(b.x - a.x, b.z - a.z) < 2.6);
      if (a.x < C.ARRIVE_X - 0.7 && !pull) continue;
      if (pull && g.length < needChain()) s.help.push({ from: pull.id, to: a.id, kind: 'shore', t0: s.t, t1: s.t });
      if (g.length >= needChain() || pull || s.m.every(b => b.foam || b.arrived || g.includes(b))) for (const b of g) if (!b.arrived) { b.arrived = true; b.arriveT = s.t; ev({ type: 'arrive', id: b.id }); }
    }
    if (s.m.every(a => a.arrived || a.foam) && s.m.some(a => a.arrived)) { s.over = true; s.win = s.m.every(a => a.arrived); ev({ type: 'end', win: s.win }); }
    else if (s.t >= p.time) { for (const a of s.m) if (!a.arrived) { a.foam = true; a.hold = -1; } s.over = true; s.win = false; ev({ type: 'end', win: false }); }
  };

  s.stats = () => ({ arrived: s.m.filter(a => a.arrived).length, n: s.m.length, t: s.t, win: s.win, lost: lostCount(), tows: s.help.filter(h => h.kind === 'tow' && h.t1 - h.t0 > 2).length });
  s.run = (maxT = p.time + 1) => { while (!s.over && s.t < maxT) s.step(); return s.stats(); };
  return s;
}
