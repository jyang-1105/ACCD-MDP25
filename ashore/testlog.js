// Ashore — playtest log. Each finished round is saved in this browser; "Download test log" writes all of them to one CSV.
import { ZONES, zoneOf } from './sim.js';

const KEY = 'ashoreTestRounds';
const SYM = ['star', 'moon', 'shell', 'fish'];
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } };
const store = list => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* storage full or blocked */ } };
const mmss = t => (t === null || t === undefined) ? '' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const r1 = v => Math.round(v * 10) / 10;

export const roundCount = () => load().length;
export const clearRounds = () => store([]);

// turn a finished sim into a plain record and keep it
export function saveRound(sim, note = '', mode = '') {
  if (!sim || !sim.rec || sim.rec.saved) return;
  sim.rec.saved = true;
  const R = sim.rec, m = sim.m, list = load();
  const who = id => (m[id] ? m[id].name + (m[id].human ? '' : ' (bot)') : '');
  const help = sim.help || [];
  const helpStr = (id, dir) => {
    const map = new Map();
    for (const h of help) {
      if (h.from === h.to) continue; if (h.kind === 'tow' && h.t1 - h.t0 < 2) continue;
      const me = dir === 'out' ? h.from : h.to, other = dir === 'out' ? h.to : h.from; if (me !== id) continue;
      const k = (h.kind === 'ship' && dir === 'out' ? 'all' : other) + ':' + h.kind; map.set(k, (map.get(k) || 0) + (h.kind === 'tow' ? h.t1 - h.t0 : 1));
    }
    return [...map.entries()].map(([k, v]) => { const [o, kind] = k.split(':'); if (o === 'all') return 'opened the ship for everyone'; return kind === 'tow' ? `${dir === 'out' ? 'carried' : 'carried by'} ${who(+o)} ${Math.round(v)}s` : kind === 'ship' ? `${who(+o)} opened the ship` : dir === 'out' ? `pulled ${who(+o)} ashore` : `pulled ashore by ${who(+o)}`; }).join('; ');
  };
  const players = m.map(a => {
    const q = R.pl[a.id], last = q.picks[q.picks.length - 1];
    return {
      player: a.name, human: a.human ? 'yes' : 'bot', gaveUp: a.lost || '', changedMind: q.picks.length > 1 ? q.picks.map(p => p.k).join(' → ') : '',
      pickedAt: last ? mmss(last.t) : '', forced: last && last.forced ? 'yes' : '', result: a.arrived ? 'ashore' : 'sea foam', arrivedAt: a.arrived ? mmss(a.arriveT) : '',
      zoneT: q.zoneT.map(r1), swallowed: q.swallow, washed: q.washed, stung: q.sting, calls: q.ping, sang: r1(q.sing),
      holding: r1(q.towing), held: r1(q.towed), alone: r1(q.alone), idle: a.human ? r1(q.idle) : '',
      helped: helpStr(a.id, 'out'), helpedBy: helpStr(a.id, 'in'),
    };
  });
  const say = e => {
    switch (e.type) {
      case 'choose': return ['gave up ' + e.k, ''];
      case 'door': return ['door opened', 'everyone has chosen'];
      case 'grab': return ['took hold of ' + who(e.to), ''];
      case 'letgo': return ['let go of ' + who(e.to), ''];
      case 'ping': return ['called out (Q)', ''];
      case 'read': return ['read the code at the porthole', e.code ? e.code.map(c => SYM[c]).join(' ') : ''];
      case 'dial': return ['turned the wheel', SYM[e.sym] + ` (${e.n}/3)`];
      case 'wrong': return ['wrong code', ''];
      case 'shipOpen': return ['ship opened', e.reader !== undefined ? `read by ${who(e.reader)}, turned by ${who(e.by)}` : `turned by ${who(e.by)}`];
      case 'whale': return ['whale passed', ''];
      case 'wave': return ['big wave', ''];
      case 'washed': return ['washed back by a wave', ''];
      case 'swallow': return ['swallowed by an anglerfish', ''];
      case 'sting': return ['stung by a jellyfish', ''];
      case 'arrive': return ['reached the beach', ''];
      case 'mark': return ['★ OBSERVER MARK', ''];
      case 'end': return [e.win ? 'END: everyone ashore' : 'END', ''];
      default: return [e.type, ''];
    }
  };
  // the big ambient events (waves, whale) are kept but the noisiest ones are thinned
  const timeline = R.log.filter(e => e.type !== 'wave' || R.log.some(w => w.type === 'washed' && Math.abs(w.t - e.t) < 0.2)).map(e => {
    const [what, detail] = say(e);
    return { t: mmss(e.t), s: r1(e.t), zone: e.x !== undefined ? ZONES[zoneOf(e.x)].name : '', who: e.id !== undefined ? who(e.id) : '', what, detail };
  });
  const humans = players.filter(p => p.human === 'yes');
  const lost = { hands: 0, sight: 0, tail: 0 }; m.forEach(a => a.lost && lost[a.lost]++);
  const sum = k => players.reduce((n, p) => n + (+p[k] || 0), 0);
  const door = R.log.find(e => e.type === 'door'), ship = R.log.find(e => e.type === 'shipOpen');
  const active = Math.max(1, sim.t - (door ? door.t : 0));
  list.push({
    round: (list.length ? list[list.length - 1].round : 0) + 1,
    date: new Date(R.start).toLocaleDateString(), start: new Date(R.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    note, mode, players: m.length, humans: humans.length, limit: mmss(sim.p.time), mix: sim.p.mix,
    door: door ? mmss(door.t) : '', ship: ship ? mmss(ship.t) : '', ended: mmss(sim.t), result: sim.win ? 'everyone ashore' : `${m.filter(a => a.arrived).length} of ${m.length} ashore`,
    lost, swallowed: sum('swallowed'), washed: sum('washed'), stung: sum('stung'), holds: help.filter(h => h.kind === 'tow' && h.t1 - h.t0 > 2).length,
    idlePct: humans.length ? Math.round(humans.reduce((n, p) => n + p.idle, 0) / humans.length / active * 100) + '%' : '',
    zones: ZONES.map((z, i) => ({ zone: z.name, first: mmss(R.zoneFirst[i]), all: mmss(R.zoneAll[i]), avg: r1(players.reduce((n, p) => n + p.zoneT[i], 0) / m.length) })),
    playerRows: players, timeline,
  });
  store(list);
}

// one CSV, four tables: rounds side by side, then players, zones and the timeline of every round
export function buildCSV() {
  const list = load(); if (!list.length) return '';
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const row = a => a.map(q).join(',');
  const out = [row(['ASHORE — PLAYTEST LOG', 'exported ' + new Date().toLocaleString()]), ''];
  out.push('ROUNDS');
  out.push(row(['round', 'date', 'start', 'note', 'merfolk', 'people', 'time limit', 'door opened', 'ship opened', 'ended', 'result', 'gave up Hands', 'gave up Sight', 'gave up Tail', 'swallowed', 'washed back', 'stung', 'holds (2s+)', 'people idle']));
  for (const r of list) out.push(row([r.round, r.date, r.start, r.note, r.players, r.humans, r.limit, r.door, r.ship, r.ended, r.result, r.lost.hands, r.lost.sight, r.lost.tail, r.swallowed, r.washed, r.stung, r.holds, r.idlePct]));
  out.push('', 'PLAYERS  (times in seconds; "idle" = a person not moving, not held, not singing)');
  out.push(row(['round', 'player', 'person/bot', 'gave up', 'changed mind', 'chose at', 'chosen by timer', 'result', 'ashore at', ...ZONES.map(z => z.name), 'swallowed', 'washed back', 'stung', 'calls', 'sang', 'holding someone', 'held by someone', 'alone', 'idle', 'helped', 'helped by']));
  for (const r of list) for (const p of r.playerRows) out.push(row([r.round, p.player, p.human, p.gaveUp, p.changedMind, p.pickedAt, p.forced, p.result, p.arrivedAt, ...p.zoneT, p.swallowed, p.washed, p.stung, p.calls, p.sang, p.holding, p.held, p.alone, p.idle, p.helped, p.helpedBy]));
  out.push('', 'PLACES  (first in / everyone in, and average seconds each merfolk spent there)');
  out.push(row(['round', 'place', 'first in', 'everyone in', 'avg seconds']));
  for (const r of list) for (const z of r.zones) out.push(row([r.round, z.zone, z.first, z.all, z.avg]));
  out.push('', 'TIMELINE');
  out.push(row(['round', 'time', 'seconds', 'place', 'who', 'what', 'detail']));
  for (const r of list) for (const e of r.timeline) out.push(row([r.round, e.t, e.s, e.zone, e.who, e.what, e.detail]));
  return out.join('\n');
}
export function downloadLog() {
  const csv = buildCSV(); if (!csv) return false;
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  const d = new Date(); a.download = `ashore-playtest-${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}.csv`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  return true;
}
