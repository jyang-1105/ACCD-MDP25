// Ashore — the rules (no rendering, no networking).
// Everyone starts as a whole merfolk. In the Sea Witch's cave each gives up ONE ability
// (Hands, Sight or Tail) to earn the chance to go ashore; Voice is kept. Then the group crosses
// the sea floor together — Trench, Current, Clam Gate, Jellyfish — and climbs out onto the shore.
// x runs along the course (0 = the cave, 150 = the beach); z is across (0..24).

export const ABIL = ['hands', 'sight', 'tail'];
export const LANE = { Z0: 1, Z1: 23, ZC: 12 };
export const ZONES = [
  { key: 'cave',   name: 'The Witch’s Cave', x0: 0,   x1: 16 },
  { key: 'trench', name: 'The Dark Trench',  x0: 16,  x1: 50 },
  { key: 'canyon', name: 'The Current',      x0: 50,  x1: 82 },
  { key: 'gate',   name: 'The Clam Gate',    x0: 82,  x1: 98 },
  { key: 'jelly',  name: 'The Jellyfish',    x0: 98,  x1: 124 },
  { key: 'rise',   name: 'Up to the Shore',  x0: 124, x1: 160 },
];
export const zoneOf = x => { for (let i = ZONES.length - 1; i >= 0; i--) if (x >= ZONES[i].x0) return i; return 0; };

export const C = {
  DT: 0.05,
  SWIM: 4.4,            // with a tail
  CRAWL: 1.1,           // without a tail, pulling yourself along the floor
  ROPE: 2.6,            // without a tail, on a rope
  TOW_COST: 0.16,       // each merfolk holding on slows the leader a little
  GRAB_R: 1.9,
  CHOOSE_T: 45,         // the cave door opens when everyone has chosen, or after this long
  CURRENT: 2.6,
  EDDY_R: 2.4,
  ROPE_Z: 12, ROPE_W: 1.1,
  STING_R: 1.05, STUN: 1.3,
  SING_R: 2.2, SING_ADD: 1.9, SING_NEAR: 4.5,
  LEVER_R: 1.6, PLATE_R: 1.5,
  SHORE_X: 147,         // out of the water
  ARRIVE_X: 149,
};

// the Trench: walls of kelp across the lane, each with one gap; glowing coral marks the gaps
export const WALLS = [];
export const GAPS = [[22, 4], [28.5, 19], [35, 7], [41.5, 18], [47, 10]];
for (const [x, gz] of GAPS) {
  const g0 = gz - 1.9, g1 = gz + 1.9;
  if (g0 > 0) WALLS.push({ x0: x - 0.5, x1: x + 0.5, z0: -1, z1: g0, kind: 'kelp' });
  if (g1 < 25) WALLS.push({ x0: x - 0.5, x1: x + 0.5, z0: g1, z1: 25, kind: 'kelp' });
}
export const DOOR = { x0: 15.4, x1: 16.6 };                       // the cave door
export const GATE = { x0: 89.4, x1: 90.6, z0: 9, z1: 15 };        // the clam gate opening
export const LEVER = { x: 87, z: 4 };
export const PLATE_NEAR = { x: 87, z: 20 };                        // needs two
export const PLATE_FAR = { x: 93.5, z: 4 };                        // needs one
export const EDDIES = [[57, 7], [62, 17.5], [68, 6], [73.5, 17], [78, 8]];
export const ALTARS = { hands: { x: 11, z: 5.5 }, sight: { x: 12.5, z: 12 }, tail: { x: 11, z: 18.5 } };
export const WITCH = { x: 6.5, z: 12 };
export const PATH = [[4, 12], [13, 12], [18, 12], [22, 4], [25, 12], [28.5, 19], [32, 12], [35, 7], [38, 12], [41.5, 18], [44.5, 13], [47, 10],
  [51, 12], [80, 12], [86, 12], [90, 12], [95, 12], [111, 12], [125, 12], [140, 12], [153, 12]];

export function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export const DEFAULTS = { players: 6, mix: 'diverse', current: 1, jellies: 26, time: 360, seed: 7 };
// mix: 'diverse' (bots fill what is missing), 'random', or 'hands' | 'sight' | 'tail' (everyone gives up the same)

const NAMES = ['Coral', 'Pearl', 'Kelp', 'Nori', 'Shell', 'Brine', 'Tide', 'Foam', 'Sandy', 'Reef', 'Moss', 'Drift'];

export const inEddy = (x, z) => EDDIES.some(([ex, ez]) => Math.hypot(x - ex, z - ez) < C.EDDY_R);
export const inCurrent = (x, z) => x > 52 && x < 81 && !inEddy(x, z);
export const onRope = (x, z) => x > 51 && x < 82 && Math.abs(z - C.ROPE_Z) < C.ROPE_W;

export function createSim(params = {}) {
  const p = { ...DEFAULTS, ...params };
  const rnd = mulberry32(p.seed * 7919 + 13);
  const s = {
    p, t: 0, over: false, win: false, doorOpen: false, events: [],
    gateK: 0, leverBy: -1, plateNear: 0, plateFar: 0,
    m: [], jel: [], help: [], log: [],
  };
  for (let i = 0; i < p.players; i++) {
    s.m.push({
      id: i, human: false, name: NAMES[i % NAMES.length],
      x: 2.5 + rnd() * 3, z: 8 + rnd() * 8, vx: 0, vz: 0, yaw: Math.PI / 2,
      lost: null, r: { hands: true, sight: true, tail: true, voice: true },
      inX: 0, inZ: 0, act: false, sing: false, singT: 0,
      hold: -1, lever: false, stun: 0, arrived: false, arriveT: 0, foam: false, ping: 0,
      // bot brain
      choseAt: 2 + rnd() * 6, wob: rnd() * 6, plan: null, wait: 0,
    });
  }
  for (let i = 0; i < p.jellies; i++) {
    const hx = 100 + rnd() * 22, hz = 2 + rnd() * 20;
    s.jel.push({ x: hx, z: hz, hx, hz, vx: 0, vz: 0, calm: 0, ph: rnd() * 6 });
  }

  const ev = e => s.events.push(e);
  const near = (a, x, z, r) => Math.hypot(a.x - x, a.z - z) < r;
  const free = a => !a.arrived && !a.foam;

  // ---------------------------------------------------------------- choosing
  s.choose = (id, k) => {
    const a = s.m[id]; if (!a || s.doorOpen || !ABIL.includes(k)) return;
    if (a.lost === k) return;
    a.lost = k; a.r = { hands: k !== 'hands', sight: k !== 'sight', tail: k !== 'tail', voice: true };
    ev({ type: 'choose', id, k });
  };
  const lostCount = (withWants = false) => { const n = { hands: 0, sight: 0, tail: 0 }; for (const a of s.m) { const k = a.lost || (withWants && a.want); if (k) n[k]++; } return n; };
  function botChoice(a) {
    if (ABIL.includes(p.mix)) return p.mix;
    if (p.mix === 'random') return ABIL[Math.floor(rnd() * 3)];
    const n = lostCount(true); let best = ABIL[0];
    for (const k of ABIL) if (n[k] < n[best] || (n[k] === n[best] && rnd() < 0.5)) best = k;
    return best;
  }

  // ---------------------------------------------------------------- holding on
  const chainHas = (from, id) => { let c = from, n = 0; while (c >= 0 && n++ < 20) { if (c === id) return true; c = s.m[c].hold; } return false; };
  const followers = id => s.m.filter(b => b.hold === id).length;
  const chainSize = id => { let n = 0; const st = [id]; while (st.length) { const c = st.pop(); for (const b of s.m) if (b.hold === c) { n++; st.push(b.id); } } return n; };
  // only those without a tail are dead weight; anyone with a tail swims along
  const chainLoad = id => { let n = 0; const st = [id]; while (st.length) { const c = st.pop(); for (const b of s.m) if (b.hold === c) { if (!b.r.tail) n++; st.push(b.id); } } return n; };
  s.grabTarget = id => {
    const a = s.m[id]; if (!a || !a.r.hands || a.hold >= 0 || a.lever || !free(a)) return -1;
    let best = -1, bd = C.GRAB_R;
    for (const b of s.m) {
      if (b.id === id || !free(b) || b.stun > 0 || chainHas(b.id, id)) continue;
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (d < bd) { bd = d; best = b.id; }
    }
    return best;
  };
  function grab(a, tid) {
    if (tid < 0) return false;
    a.hold = tid; ev({ type: 'grab', id: a.id, to: tid });
    s.help.push({ from: tid, to: a.id, kind: 'tow', t0: s.t, t1: s.t });
    return true;
  }
  function letGo(a) {
    if (a.hold < 0) return;
    ev({ type: 'letgo', id: a.id, to: a.hold }); a.hold = -1;
  }

  // ---------------------------------------------------------------- input from people
  s.setHuman = (id, name) => { const a = s.m[id]; if (!a) return; a.human = true; if (name) a.name = name; };
  s.releaseHuman = id => { const a = s.m[id]; if (a) { a.human = false; a.inX = a.inZ = 0; a.sing = false; } };
  s.input = (id, inp) => { const a = s.m[id]; if (!a) return; a.inX = inp.x || 0; a.inZ = inp.z || 0; a.sing = !!inp.sing; };
  // E: the one key for doing things — choose at an altar, hold the lever, take hold of someone / let go
  s.interact = id => {
    const a = s.m[id]; if (!a || !free(a)) return null;
    if (!s.doorOpen) {
      for (const k of ABIL) if (near(a, ALTARS[k].x, ALTARS[k].z, 2.4)) { s.choose(id, k); return 'choose'; }
    }
    if (a.lever) { a.lever = false; return 'lever-off'; }
    if (a.hold >= 0) { letGo(a); return 'letgo'; }
    if (a.r.hands && near(a, LEVER.x, LEVER.z, C.LEVER_R) && s.leverBy < 0) { a.lever = true; s.leverBy = id; a.x = LEVER.x; a.z = LEVER.z + 0.8; ev({ type: 'lever', id }); return 'lever'; }
    if (grab(a, s.grabTarget(id))) return 'grab';
    if (!a.r.hands) return 'nohands';
    return null;
  };
  s.call = id => { const a = s.m[id]; if (a && free(a)) { a.ping = 3; ev({ type: 'ping', id }); } };

  // ---------------------------------------------------------------- the bots
  function nextPathPoint(a) {
    for (const pt of PATH) if (pt[0] > a.x + 2.5) return pt;
    return PATH[PATH.length - 1];
  }
  // a way around the kelp walls: aim for the gap of the first wall between here and there
  function route(a, x, z) {
    const dir = Math.sign(x - a.x) || 1;
    const walls = GAPS.concat(s.gateK >= 0.8 ? [[90, 12]] : []);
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
  function think(a) {
    a.inX = a.inZ = 0; a.sing = false;
    if (!free(a) || a.stun > 0) return;
    if (!s.doorOpen) {
      if (!a.lost && s.t > a.choseAt) {
        const k = a.want || (a.want = botChoice(a)); const al = ALTARS[k];
        if (steerTo(a, al.x - 1, al.z) < 1.2) s.choose(a.id, k);
      } else if (a.lost) steerTo(a, 13.8, 8 + (a.id * 2.3) % 8, 0.6);
      return;
    }
    const zi = zoneOf(a.x);
    if (a.hold >= 0) {
      const L = s.m[a.hold];
      if (!free(L)) letGo(a);
      // at a closed gate, hands are needed: let go and help
      else if (zi === 3 && a.x < GATE.x0 && s.gateK < 0.8 && a.x > 84 && (s.leverBy < 0 || s.plateNear < 2)) letGo(a);
      else return;
    }
    if (zi === 4) a.sing = true;
    if (zi === 4) { // stay close to the others in the jellyfish so the song is bigger
      const others = s.m.filter(b => b !== a && free(b) && zoneOf(b.x) === 4);
      if (others.length) { const cx = others.reduce((q, b) => q + b.x, 0) / others.length, cz = others.reduce((q, b) => q + b.z, 0) / others.length; if (Math.hypot(cx - a.x, cz - a.z) > 3.5) { steerTo(a, cx, cz); return; } }
    }
    // the lever: hold it while anyone is still on the near side
    if (a.lever) {
      const behind = s.m.filter(b => b !== a && free(b) && b.x < GATE.x0 && b.hold !== a.id);
      const someoneOnFar = s.plateFar > 0;
      if (!behind.length && someoneOnFar) a.lever = false;
      return;
    }
    if (zi === 3) {
      const open = s.gateK > 0.8;
      const behind = s.m.filter(b => b !== a && free(b) && b.x < GATE.x0 - 0.2);
      if (a.x < GATE.x0) {
        if (!open) {
          if (a.r.hands && s.leverBy < 0) { if (steerTo(a, LEVER.x, LEVER.z) < C.LEVER_R - 0.3) s.interact(a.id); return; }
          steerTo(a, 88.2, 12, 0.5); return;
        }
        // the gate is open: if I am holding it open on the near plate, stay until the others are through
        steerTo(a, 92.5, 12, 1, true); return;
      }
      // past the gate: if someone is left behind (holding the lever), keep the door open from this side
      const notThrough = s.m.filter(b => b !== a && free(b) && b.x < GATE.x1 + 0.8);
      if (notThrough.length && a.x < 97) {
        // one keeper (the first one through who is free) stands on the plate
        const cands = s.m.filter(b => free(b) && b.x > GATE.x1 && b.x < 97 && b.hold < 0 && !b.human);
        if (cands.length && cands[0] === a) { steerTo(a, PLATE_FAR.x, PLATE_FAR.z); return; }
      }
    }
    // without a tail (or without sight): find someone with a tail and sight-ish to hold on to
    // in the dark trench the roles turn round: those who can see need someone without sight to lead
    const trench = zi === 1;
    const needLead = trench ? a.r.sight : (!a.r.tail || !a.r.sight);
    if (needLead && a.r.hands && zi >= 1 && zi <= 4 && !(zi === 2 && !a.r.tail && !s.m.some(b => b !== a && free(b) && b.r.tail && Math.hypot(b.x - a.x, b.z - a.z) < 4))) {
      const okLead = id => { const b = s.m[id]; return trench ? (b.r.tail && !b.r.sight) || (!a.r.tail && b.r.tail && !b.r.sight) : b.r.tail && (a.r.sight || b.r.sight); };
      let t = -1, td = C.GRAB_R;
      const sameSide = b => zi !== 3 || Math.sign(b.x - 90) === Math.sign(a.x - 90);
      for (const b of s.m) { if (b === a || !free(b) || b.stun > 0 || b.lever || !sameSide(b) || !okLead(b.id) || chainHas(b.id, a.id)) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < td) { td = d; t = b.id; } }
      if (t >= 0) { grab(a, t); return; }
      // move towards the best leader nearby
      let best = null, bd = 14;
      for (const b of s.m) { if (b === a || !free(b) || b.lever || !sameSide(b) || !okLead(b.id) || b.hold >= 0 && !b.r.tail) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < bd && chainSize(b.id) < 3) { bd = d; best = b; } }
      if (best) { steerTo(a, best.x, best.z); return; }
    }
    // in the trench, someone without sight sings (the echo) and waits for the others to catch hold
    if (trench && !a.r.sight) {
      a.sing = true;
      const lost = s.m.filter(b => b !== a && free(b) && b.hold < 0 && b.r.sight && zoneOf(b.x) === 1 && b.x < a.x + 1 && Math.hypot(b.x - a.x, b.z - a.z) < 12);
      if (lost.length && chainSize(a.id) < 3) { const b = lost[0]; steerTo(a, b.x + 0.9, b.z); return; }
    }
    // a leader with a tail goes back for anyone stuck far behind
    if (a.r.tail && zi >= 1 && zi <= 4 && chainSize(a.id) < 2 && !trench) {
      let stuck = null, sd = 18;
      for (const b of s.m) {
        if (b === a || !free(b) || b.hold >= 0 || !b.r.hands || b.lever || zoneOf(b.x) !== zi) continue;
        if ((b.r.tail && b.r.sight) || b.x > a.x - 0.5) continue;
        if (!a.r.sight && !b.r.sight) continue;
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        if (d < sd) { sd = d; stuck = b; }
      }
      if (stuck) { steerTo(a, stuck.x + 0.9, stuck.z); return; }
      // wait a little for followers who are lagging
      if (followers(a.id) === 0) {
        const lag = s.m.some(b => b !== a && free(b) && b.hold < 0 && b.x < a.x - 14 && !(b.r.tail && b.r.sight));
        if (lag && a.r.sight) { a.inX = a.inZ = 0; return; }
      }
    }
    // the way forward: on the rope if crawling in the current
    let [tx, tz] = nextPathPoint(a);
    if (!a.r.tail && zi === 2) tz = C.ROPE_Z;
    if (zi === 5 && a.x > 140) tz = 3 + (a.id * 3.4) % 18;
    // without sight you feel your way: slower, and you do not see the jellyfish coming
    // in the dark trench, eyes are no use: without a guide you feel along the kelp
    if (a.r.sight && zi === 1) {
      // feel along the wall in one direction until it opens; turn round at the sides
      if (!a.gdir) a.gdir = rnd() < 0.5 ? 1 : -1;
      if (a.z < 2 && a.gdir < 0 || a.z > 22 && a.gdir > 0) a.gdir *= -1;
      steerTo(a, a.x + 3, a.z + a.gdir * 3, 0.8, true, true); return;
    }
    steerTo(a, tx, tz, a.r.sight ? 1 : (zi === 2 ? 0.85 : 0.6), true);
    if (!a.r.sight && zi !== 2) { // without eyes your heading wanders
      const e = Math.sin(s.t * 0.45 + a.wob) * 1.0, c = Math.cos(e), sn = Math.sin(e);
      const ix = a.inX * c - a.inZ * sn, iz = a.inX * sn + a.inZ * c; a.inX = ix; a.inZ = iz;
    }
    if (a.r.sight && zi === 4) for (const j of s.jel) {
      if (j.calm > 0) continue;
      const dx = a.x - j.x, dz = a.z - j.z, d = Math.hypot(dx, dz);
      if (d < 2.6) { a.inX += dx / d * (2.6 - d) * 0.8; a.inZ += dz / d * (2.6 - d) * 0.8; }
    }
  }

  // ---------------------------------------------------------------- one step
  function collide(a) {
    a.z = Math.max(LANE.Z0, Math.min(LANE.Z1, a.z));
    if (!s.doorOpen && a.x > DOOR.x0 - 0.4) a.x = DOOR.x0 - 0.4;
    if (a.x < 0.8) a.x = 0.8;
    const rects = WALLS.slice();
    if (s.gateK < 0.8) rects.push({ x0: GATE.x0, x1: GATE.x1, z0: -1, z1: 25 });
    else { rects.push({ x0: GATE.x0, x1: GATE.x1, z0: -1, z1: GATE.z0 }, { x0: GATE.x0, x1: GATE.x1, z0: GATE.z1, z1: 25 }); }
    const R = 0.45;
    for (const w of rects) {
      if (a.x > w.x0 - R && a.x < w.x1 + R && a.z > w.z0 - R && a.z < w.z1 + R) {
        const pl = a.x - (w.x0 - R), pr = (w.x1 + R) - a.x, pd = a.z - (w.z0 - R), pu = (w.z1 + R) - a.z;
        const mn = Math.min(pl, pr, pd, pu);
        if (mn === pl) a.x = w.x0 - R; else if (mn === pr) a.x = w.x1 + R; else if (mn === pd) a.z = w.z0 - R; else a.z = w.z1 + R;
      }
    }
  }

  s.step = () => {
    const dt = C.DT; s.t += dt;
    if (s.over) return;
    // the door opens when everyone has chosen (people who wait too long get what is missing most)
    if (!s.doorOpen) {
      if (s.t > C.CHOOSE_T) for (const a of s.m) if (!a.lost) s.choose(a.id, botChoice(a));
      if (s.m.every(a => a.lost)) { s.doorOpen = true; s.doorT = s.t; ev({ type: 'door' }); }
    }
    for (const a of s.m) if (!a.human) think(a);

    // levers and plates -> the gate
    s.leverBy = -1; for (const a of s.m) if (a.lever && free(a)) s.leverBy = a.id;
    s.plateNear = s.m.filter(a => free(a) && near(a, PLATE_NEAR.x, PLATE_NEAR.z, C.PLATE_R)).length;
    s.plateFar = s.m.filter(a => free(a) && near(a, PLATE_FAR.x, PLATE_FAR.z, C.PLATE_R)).length;
    const open = s.leverBy >= 0 || s.plateFar >= 1;
    const wasOpen = s.gateK > 0.8;
    s.gateK = Math.max(0, Math.min(1, s.gateK + (open ? 1.4 : -1.1) * dt));
    if (!wasOpen && s.gateK > 0.8) ev({ type: 'gate', open: true, by: s.leverBy });
    if (wasOpen && s.gateK <= 0.8) ev({ type: 'gate', open: false });

    // singing: each singer clears a circle; singing together makes it bigger
    const singers = s.m.filter(a => free(a) && (a.sing || a.singT > 0));
    for (const a of s.m) a.singR = 0;
    for (const a of singers) {
      const n = singers.filter(b => b !== a && Math.hypot(b.x - a.x, b.z - a.z) < C.SING_NEAR).length;
      a.singR = C.SING_R + C.SING_ADD * n;
    }
    for (const j of s.jel) {
      j.calm = Math.max(0, j.calm - dt);
      let fx = (j.hx + Math.sin(s.t * 0.3 + j.ph) * 1.5 - j.x) * 0.4, fz = (j.hz + Math.cos(s.t * 0.25 + j.ph) * 1.5 - j.z) * 0.4;
      for (const a of singers) {
        const dx = j.x - a.x, dz = j.z - a.z, d = Math.hypot(dx, dz) || 0.01;
        if (d < a.singR + 1) { j.calm = 0.8; const push = (a.singR + 1 - d) * 3; fx += dx / d * push; fz += dz / d * push; }
      }
      j.vx += (fx - j.vx) * Math.min(1, dt * 3); j.vz += (fz - j.vz) * Math.min(1, dt * 3);
      j.x += j.vx * dt; j.z += j.vz * dt;
      j.x = Math.max(98.5, Math.min(123.5, j.x)); j.z = Math.max(0.5, Math.min(23.5, j.z));
    }

    // move: leaders and free merfolk first, then everyone holding on follows the one in front
    const order = s.m.slice().sort((a, b) => depth(a) - depth(b));
    function depth(a) { let n = 0, c = a.hold; while (c >= 0 && n < 20) { n++; c = s.m[c].hold; } return n; }
    const farBy = (s.m.find(b => free(b) && near(b, PLATE_FAR.x, PLATE_FAR.z, C.PLATE_R)) || {}).id;
    for (const a of order) a.px = a.x;
    for (const a of order) {
      a.singT = Math.max(0, a.singT - dt); a.ping = Math.max(0, a.ping - dt);
      if (!free(a)) { a.vx = a.vz = 0; continue; }
      if (a.stun > 0) { a.stun -= dt; a.x += a.vx * dt; a.z += a.vz * dt; a.vx *= 0.9; a.vz *= 0.9; collide(a); continue; }
      if (a.lever) { a.vx = a.vz = 0; a.x = LEVER.x; a.z = LEVER.z + 0.8; continue; }
      if (a.hold >= 0) {
        const L = s.m[a.hold];
        if (!free(L)) { letGo(a); }
        else {
          // stay just behind the one you hold on to
          const back = Math.atan2(L.vz, L.vx) || L.yaw;
          const sp = Math.hypot(L.vx, L.vz);
          const bx = sp > 0.3 ? -Math.cos(back) : (a.x - L.x), bz = sp > 0.3 ? -Math.sin(back) : (a.z - L.z), bl = Math.hypot(bx, bz) || 1;
          const tx = L.x + bx / bl * 1.15, tz = L.z + bz / bl * 1.15;
          const k = Math.min(1, dt * 6);
          const nx = a.x + (tx - a.x) * k, nz = a.z + (tz - a.z) * k;
          a.vx = (nx - a.x) / dt; a.vz = (nz - a.z) / dt; a.x = nx; a.z = nz;
          if (Math.hypot(a.vx, a.vz) > 0.2) a.yaw = Math.atan2(a.vz, a.vx);
          collide(a);
          const h = s.help[s.help.length - 1]; for (let i = s.help.length - 1; i >= 0; i--) { const e = s.help[i]; if (e.kind === 'tow' && e.to === a.id && e.from === L.id) { e.t1 = s.t; break; } }
          continue;
        }
      }
      let sp = a.r.tail ? C.SWIM : (onRope(a.x, a.z) ? C.ROPE : C.CRAWL);
      if (a.r.tail) sp /= 1 + C.TOW_COST * chainLoad(a.id);
      let il = Math.hypot(a.inX, a.inZ); let ix = a.inX, iz = a.inZ; if (il > 1) { ix /= il; iz /= il; il = 1; }
      let vx = ix * sp, vz = iz * sp;
      // the current pushes back everyone who is not holding a rope or sheltering behind a rock
      if (inCurrent(a.x, a.z) && !(!a.r.tail && onRope(a.x, a.z))) vx -= C.CURRENT * p.current;
      a.vx += (vx - a.vx) * Math.min(1, dt * 8); a.vz += (vz - a.vz) * Math.min(1, dt * 8);
      a.x += a.vx * dt; a.z += a.vz * dt;
      if (il > 0.1) a.yaw = Math.atan2(iz, ix);
      collide(a);
      // jellyfish sting
      if (zoneOf(a.x) === 4) for (const j of s.jel) {
        if (j.calm > 0) continue;
        if (Math.hypot(j.x - a.x, j.z - a.z) < C.STING_R) { a.stun = C.STUN; a.vx = -3.2; a.vz = (a.z - j.z) * 2; letGo(a); for (const b of s.m) if (b.hold === a.id) letGo(b); ev({ type: 'sting', id: a.id }); break; }
      }
      if (a.x >= C.ARRIVE_X) { a.arrived = true; a.arriveT = s.t; letGo(a); ev({ type: 'arrive', id: a.id }); }
    }
    // who opened the gate for whom
    for (const a of s.m) if (a.px < GATE.x0 && a.x >= GATE.x0) {
      const by = s.leverBy >= 0 ? s.leverBy : farBy;
      if (by !== undefined && by >= 0 && by !== a.id) s.help.push({ from: by, to: a.id, kind: 'gate', t0: s.t, t1: s.t });
    }
    // people holding on arrive with their leader
    for (const a of s.m) if (!a.arrived && !a.foam && a.x >= C.ARRIVE_X - 1.5 && a.hold >= 0) { a.arrived = true; a.arriveT = s.t; letGo(a); ev({ type: 'arrive', id: a.id }); }

    if (s.m.every(a => a.arrived)) { s.over = true; s.win = true; ev({ type: 'end', win: true }); }
    else if (s.t >= p.time) {
      for (const a of s.m) if (!a.arrived) { a.foam = true; letGo(a); a.lever = false; }
      s.over = true; s.win = false; ev({ type: 'end', win: false });
    }
  };

  s.stats = () => ({
    arrived: s.m.filter(a => a.arrived).length, n: s.m.length, t: s.t, win: s.win,
    lost: lostCount(),
    tows: s.help.filter(h => h.kind === 'tow' && h.t1 - h.t0 > 2).length,
  });
  s.run = (maxT = p.time + 1) => { while (!s.over && s.t < maxT) s.step(); return s.stats(); };
  return s;
}
