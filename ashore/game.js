// Ashore — the game. Modes:
//   title  : the group crosses by itself behind the menu
//   solo   : you play one merfolk; bots play the rest
//   host   : this screen is the big screen; it runs the game for everyone who joins
//   client : you are one merfolk in someone's room
//   watch  : the experiment panel (bots only)
import * as THREE from 'three';
import { createWorld, W, ground, swimY, SEA } from './world.js';
import { Merfolk, RIB } from './chars.js';
import { createSim, DEFAULTS, ZONES, zoneOf, ALTARS, LEVER, PLATE_FAR, GATE, WALLS, C as SC, ABIL, inCurrent, onRope } from './sim.js';
import { hostRoom, joinRoom } from './net.js';
import { createVoice } from './voice.js';
import { mountHowto } from './howto.js';
import { sound } from './sound.js';

const Q = new URLSearchParams(location.search);
const NET = Q.get('net') === 'local' ? 'local' : 'peer';
const $ = id => document.getElementById(id);
const show = (id, on = true) => $(id).classList.toggle('hidden', !on);
const cap = k => k ? k[0].toUpperCase() + k.slice(1) : '';
const fmt = t => { const s = Math.max(0, Math.round(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = { hands: 'var(--hands)', sight: 'var(--sight)', tail: 'var(--tail)' };
const HEXS = { hands: '#e0503f', sight: '#3d86e0', tail: '#f0c03a' };
const randSeed = () => 1 + Math.floor(Math.random() * 99999);
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } };

const world = createWorld($('stage'), { lowQuality: Q.has('low') });
const { scene, camera } = world;
function onResize() { world.resize(innerWidth, innerHeight); }
addEventListener('resize', onResize); onResize();

// =====================================================================================
// state
// =====================================================================================
let mode = 'title';
let params = { ...DEFAULTS };
let sim = null, S = null, myId = -1, mer = [];
let speed = 1, acc = 0, modal = null, endShown = false, whiteK = 0, flashK = 0;
let room = null; const players = new Map(); let roomTime = 360, roomSize = 6;
let conn = null, voice = null, myName = '', names = {}, peerOfSlot = {}, ready = false;
const tipsShown = new Set();

function makeViews() { mer.forEach(m => m.dispose()); mer = S.m.map(a => new Merfolk(scene, a.id)); $('tags').innerHTML = ''; tagEls.clear(); }
function newLocalGame(p, humans = []) {
  sim = createSim(p);
  for (const [id, nm] of humans) sim.setHuman(id, nm);
  S = sim; makeViews();
  acc = 0; endShown = false; whiteK = 0;
}

// =====================================================================================
// screens
// =====================================================================================
const ALL = ['title', 'joinCard', 'howto', 'lobby', 'big', 'bigEnd', 'hud', 'ending', 'watchUI'];
function only(...ids) { ALL.forEach(id => show(id, ids.includes(id))); }

function toTitle() {
  if (conn) { try { conn.close(); } catch (e) { /* ignore */ } conn = null; }
  if (voice) { voice.stop(); voice = null; }
  if (room) { try { room.close(); } catch (e) { /* ignore */ } room = null; players.clear(); }
  mode = 'title'; modal = null; myId = -1; speed = 1;
  only('title');
  titleGame();
}
function titleGame() { newLocalGame({ ...DEFAULTS, seed: randSeed() }); const mx = () => sim.m.reduce((q, b) => q + b.x, 0) / sim.m.length; while (mx() < 92 && sim.t < 200 && !sim.over) sim.step(); }

function startSolo() {
  sound.init();
  mode = 'solo'; myId = 0; modal = 'howto';
  newLocalGame({ ...DEFAULTS, players: 6, seed: randSeed() }, [[0, 'You']]);
  only('howto');
  mountHowto({ doneLabel: 'Begin', onDone: () => { modal = null; only('hud'); hello(); } });
  rig.yaw = Math.PI / 2; rig.pitch = 0.32; rig.dist = 6;
}
function hello() {
  sound.bell(523, 0.25);
  toast('The Sea Witch’s cave');
  tip('cave', 'Swim to an altar and press <b>E</b> to give that ability up. Talk it over!', 10);
}

// ---- the big screen
async function startHost() {
  sound.init();
  mode = 'host'; modal = null; myId = -1;
  only('big'); show('bigLobby'); show('bigGame', false);
  $('bigCodeBig').textContent = '····'; $('bigErr').textContent = '';
  $('bigUrl').textContent = location.href.split('?')[0].replace(/index\.html$/, '') + (NET === 'local' ? '?net=local' : '');
  newLocalGame({ ...DEFAULTS, seed: randSeed() });
  try { room = await hostRoom(NET); }
  catch (e) { $('bigErr').textContent = 'Could not open a room: ' + (e.message || e.type || e) + '. Check the internet connection.'; return; }
  $('bigCodeBig').textContent = room.code;
  room.on('join', (cid, msg) => {
    players.set(cid, { name: (msg.name || 'Someone').slice(0, 14), ready: false, slot: -1 });
    if (sim && sim.m.some(a => a.human) && !sim.over) admitLate(cid);
    broadcastLobby();
  });
  room.on('leave', cid => { const p = players.get(cid); players.delete(cid); if (p && p.slot >= 0 && sim) sim.releaseHuman(p.slot); broadcastLobby(); });
  room.on('msg', (cid, msg) => {
    const p = players.get(cid); if (!p) return;
    if (msg.t === 'ready') { p.ready = !!msg.v; broadcastLobby(); return; }
    if (p.slot < 0 || !sim || sim.over) return;
    if (msg.t === 'in') sim.input(p.slot, msg);
    else if (msg.t === 'act') { if (msg.a === 'e') sim.interact(p.slot); else if (msg.a === 'q') sim.call(p.slot); else if (msg.a === 'c') sim.choose(p.slot, msg.k); }
  });
  broadcastLobby();
}
function broadcastLobby() {
  const list = [...players.entries()].map(([cid, p]) => ({ cid, name: p.name, ready: p.ready }));
  if (room) room.broadcast({ t: 'lobby', players: list });
  $('bigList').innerHTML = list.length ? list.map(p => `<div class="pl"><span class="nm">${esc(p.name)}</span>${p.ready ? '<span class="ok">✓ ready</span>' : '<span class="wait">reading…</span>'}</div>`).join('')
    : '<div class="pl"><span class="wait">Nobody has joined yet.</span></div>';
  $('bigStart').disabled = list.length === 0;
  $('bigStart').textContent = list.length && !list.every(p => p.ready) ? 'Start anyway' : 'Start';
}
const optRow = (id, set) => document.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => { set(+b.dataset.n); document.querySelectorAll(`#${id} button`).forEach(x => x.classList.toggle('on', x === b)); });
optRow('bigLen', n => roomTime = n); optRow('bigSize', n => roomSize = n);
$('bigStart').onclick = () => startRoomGame();
const nameMap = () => Object.fromEntries([...players.values()].filter(x => x.slot >= 0).map(x => [x.slot, x.name]));
const peerMap = () => Object.fromEntries([...players.entries()].filter(([, x]) => x.slot >= 0).map(([c, x]) => [x.slot, c]));
function startRoomGame() {
  const ps = [...players.entries()];
  newLocalGame({ ...DEFAULTS, players: Math.max(roomSize, ps.length), time: roomTime, seed: randSeed() }, ps.map(([, pl], i) => [i, pl.name]));
  ps.forEach(([, pl], i) => { pl.slot = i; });
  for (const [cid, pl] of ps) sendStart(cid, pl.slot);
  show('bigLobby', false); show('bigGame'); show('bigEnd', false);
  $('bigCode').innerHTML = `Room <b>${room.code}</b>`;
  buildTrack();
  sound.bell(523, 0.3);
}
function sendStart(cid, slot) { room.send(cid, { t: 'start', slot, p: sim.p, names: nameMap(), peers: peerMap() }); }
function admitLate(cid) {
  const p = players.get(cid);
  const free = sim.m.find(a => !a.human && !a.arrived && !a.foam);
  if (!free) return;
  sim.setHuman(free.id, p.name); p.slot = free.id; p.ready = true;
  sendStart(cid, free.id);
  room.broadcast({ t: 'names', names: nameMap(), peers: peerMap() });
}
$('bigAgain').onclick = () => { show('bigEnd', false); show('big'); show('bigGame', false); show('bigLobby'); for (const p of players.values()) p.slot = -1; if (room) room.broadcast({ t: 'again' }); broadcastLobby(); newLocalGame({ ...DEFAULTS, seed: randSeed() }); };
$('bigMenu').onclick = () => toTitle();

// ---- joining a room
function openJoin() { sound.init(); only('joinCard'); $('joinErr').textContent = ''; $('joinName').value = lsGet('ashoreName') || ''; $('joinCode').value = Q.get('room') || ''; setTimeout(() => ($('joinName').value ? $('joinCode') : $('joinName')).focus(), 50); }
$('btnJoinBack').onclick = () => only('title');
$('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnJoinGo').click(); });
$('btnJoinGo').onclick = async () => {
  const nm = $('joinName').value.trim() || 'Someone', code = $('joinCode').value.trim().toUpperCase();
  if (code.length !== 4) { $('joinErr').textContent = 'The room code has four letters.'; return; }
  $('btnJoinGo').disabled = true; $('joinErr').textContent = 'Connecting…';
  try { conn = await joinRoom(NET, code, nm); }
  catch (e) { $('joinErr').textContent = e.message || 'Could not connect.'; $('btnJoinGo').disabled = false; return; }
  $('btnJoinGo').disabled = false;
  myName = nm; lsSet('ashoreName', nm);
  mode = 'client'; myId = -1; ready = false; S = null; mer.forEach(m => m.dispose()); mer = [];
  conn.on('msg', onHostMsg);
  conn.on('close', () => { toast('The room closed.'); setTimeout(toTitle, 1500); });
  if (conn.peer && sound.ctx) { voice = createVoice(conn.peer, sound.ctx, sound.master); voice.start().then(ok => { $('lobbyErr').textContent = ok ? '' : 'No microphone. You can still play: hold Space to sing.'; }); }
  only('howto'); modal = 'howto';
  mountHowto({ doneLabel: 'Ready', onDone: () => { modal = null; ready = true; conn.send({ t: 'ready', v: true }); if (myId >= 0) { only('hud'); hello(); } else only('lobby'); } });
};
$('lobbyHow').onclick = () => { only('howto'); mountHowto({ doneLabel: 'Back', onDone: () => only(myId >= 0 ? 'hud' : 'lobby') }); };
$('lobbyMic').onclick = () => { if (!voice) { $('lobbyErr').textContent = 'Voice works only with the real network (not in test mode).'; return; } $('lobbyErr').textContent = voice.hasMic ? 'Microphone is on. Say something — the dot in the corner moves.' : 'No microphone found.'; };

// ---- what the host sends (packed: 8 numbers per merfolk, 3 per jellyfish)
const LOSTI = { hands: 1, sight: 2, tail: 3 }, LOSTK = [null, 'hands', 'sight', 'tail'];
function packState(s) {
  const m = [];
  for (const a of s.m) {
    const bits = (LOSTI[a.lost] || 0) | (a.human ? 4 : 0) | (a.sing || a.singT > 0 ? 8 : 0) | (a.stun > 0 ? 16 : 0) | (a.arrived ? 32 : 0) | (a.foam ? 64 : 0) | (a.lever ? 128 : 0);
    m.push(Math.round(a.x * 20), Math.round(a.z * 20), Math.round(a.yaw * 100), bits, a.hold, Math.round(a.ping * 10), Math.round((a.singR || 0) * 10), Math.round(a.arriveT || 0));
  }
  const j = []; for (const q of s.jel) j.push(Math.round(q.x * 10), Math.round(q.z * 10), q.calm > 0 ? 1 : 0);
  return { t: 's', T: Math.round(s.t * 10) / 10, o: s.over ? 1 : 0, w: s.win ? 1 : 0, d: s.doorOpen ? 1 : 0, g: Math.round(s.gateK * 100), lb: s.leverBy, pf: s.plateFar, m, j };
}
function unpackState(M, msg) {
  M.t = msg.T; M.over = !!msg.o; M.win = !!msg.w; M.doorOpen = !!msg.d; M.gateK = msg.g / 100; M.leverBy = msg.lb; M.plateFar = msg.pf;
  const n = msg.m.length / 8;
  while (M.m.length < n) M.m.push({ id: M.m.length, r: { hands: true, sight: true, tail: true, voice: true } });
  M.m.length = n;
  for (let i = 0; i < n; i++) {
    const a = M.m[i], o = i * 8, b = msg.m[o + 3];
    a.x = msg.m[o] / 20; a.z = msg.m[o + 1] / 20; a.yaw = msg.m[o + 2] / 100;
    a.lost = LOSTK[b & 3]; a.r = { hands: a.lost !== 'hands', sight: a.lost !== 'sight', tail: a.lost !== 'tail', voice: true };
    a.human = !!(b & 4); a.sing = !!(b & 8); a.stun = b & 16 ? 1 : 0; a.arrived = !!(b & 32); a.foam = !!(b & 64); a.lever = !!(b & 128);
    a.hold = msg.m[o + 4]; a.ping = msg.m[o + 5] / 10; a.singR = msg.m[o + 6] / 10; a.arriveT = msg.m[o + 7];
    a.name = names[i] || BOTN[i % BOTN.length];
  }
  const nj = msg.j.length / 3; M.jel.length = nj;
  for (let i = 0; i < nj; i++) M.jel[i] = { x: msg.j[i * 3] / 10, z: msg.j[i * 3 + 1] / 10, calm: msg.j[i * 3 + 2] };
}
const BOTN = ['Coral', 'Pearl', 'Kelp', 'Nori', 'Shell', 'Brine', 'Tide', 'Foam', 'Sandy', 'Reef', 'Moss', 'Drift'];

function onHostMsg(msg) {
  if (msg.t === 'lobby') {
    $('lobbyList').innerHTML = msg.players.map(p => `<div class="pl"><span class="nm">${esc(p.name)}${p.cid === conn.id ? ' (you)' : ''}</span>${p.ready ? '<span class="ok">✓ ready</span>' : '<span class="wait">reading…</span>'}</div>`).join('');
    if (voice) voice.connect(msg.players.map(p => p.cid), conn.id);
  } else if (msg.t === 'start') {
    myId = msg.slot; names = msg.names; peerOfSlot = msg.peers;
    S = { p: { ...msg.p }, m: [], jel: [], t: 0, over: false, gateK: 0, leverBy: -1, plateFar: 0, doorOpen: false };
    endShown = false; whiteK = 0; mer.forEach(m => m.dispose()); mer = [];
    rig.yaw = Math.PI / 2; rig.pitch = 0.32; rig.dist = 6;
    show('ending', false);
    if (modal !== 'howto') { only('hud'); hello(); }
  } else if (msg.t === 'names') { names = msg.names; peerOfSlot = msg.peers; }
  else if (msg.t === 's') {
    if (!S) return;
    unpackState(S, msg);
    if (mer.length !== S.m.length) makeViews();
  } else if (msg.t === 'ev') { if (S) handleEvents(msg.list); }
  else if (msg.t === 'end') { if (S) { S.help = msg.help; S.over = true; S.win = msg.win; showEnding(); } }
  else if (msg.t === 'again') { myId = -1; S = null; mer.forEach(m => m.dispose()); mer = []; $('tags').innerHTML = ''; tagEls.clear(); only('lobby'); $('lobbyNote').textContent = 'Another round is coming. Wait for the big screen.'; }
}

$('btnSolo').onclick = startSolo;
$('btnHost').onclick = startHost;
$('btnJoin').onclick = openJoin;
$('btnWatch').onclick = startWatch;

// =====================================================================================
// messages
// =====================================================================================
let toastT = 0, tipT = 0;
function toast(text, secs = 4) { $('toast').textContent = text; $('toast').style.opacity = 1; toastT = secs; }
function tip(key, html, secs = 7) { if (tipsShown.has(key)) return; tipsShown.add(key); $('tip').innerHTML = html; $('tip').classList.add('new'); tipT = secs; sound.pluck(988, 0.06); }
const nameOf = id => (S && S.m[id] && (S.m[id].human ? (S.m[id].name || names[id]) : S.m[id].name)) || '?';
const me = () => (myId >= 0 && S ? S.m[myId] : null);

function handleEvents(list) {
  const a0 = me();
  for (const e of list) {
    const mine = e.id === myId, close = a0 && S.m[e.id] && Math.hypot(S.m[e.id].x - a0.x, S.m[e.id].z - a0.z) < 14;
    if (e.type === 'choose') { if (mine) { toast(`You gave up your ${cap(e.k)}.`); sound.pluck(392, 0.2); } else sound.pluck(523, 0.06); }
    else if (e.type === 'door') { toast('The door opens. Go — together.'); sound.bell(440, 0.35); sound.whoosh(0.3); }
    else if (e.type === 'grab') { if (mine) toast(`You hold on to ${nameOf(e.to)}.`); else if (e.to === myId) toast(`${nameOf(e.id)} holds on to you.`); if (mine || e.to === myId) sound.pluck(784, 0.18); }
    else if (e.type === 'letgo') { if (mine) toast('You let go.', 2); }
    else if (e.type === 'lever') { if (close) sound.pluck(330, 0.2); }
    else if (e.type === 'gate') { if (e.open) { if (a0 && zoneOf(a0.x) >= 2 && zoneOf(a0.x) <= 3) { toast(e.by >= 0 ? `${nameOf(e.by)} holds the gate open.` : 'The gate opens.'); } sound.bell(587, 0.2); } }
    else if (e.type === 'sting') { if (mine) { toast('Stung! Sing to keep them away.', 2.5); flashK = 1; sound.whoosh(0.3); } }
    else if (e.type === 'arrive') { if (mine) { toast('You are out of the water.', 4); sound.bell(659, 0.35); } else if (close) sound.bell(784, 0.12); }
    else if (e.type === 'ping') { if (close && !mine) sound.pluck(1175, 0.12); }
  }
}

// =====================================================================================
// input
// =====================================================================================
const keys = new Set();
const playing = () => (mode === 'solo' || mode === 'client') && myId >= 0 && S && !S.over && !modal;
function act(a, k) {
  if (mode === 'solo') { if (a === 'e') sim.interact(myId); else if (a === 'q') sim.call(myId); else if (a === 'c') sim.choose(myId, k); }
  else if (mode === 'client' && conn) conn.send({ t: 'act', a, k });
}
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (k === ' ' ) e.preventDefault();
  if (k === 'h' && (mode === 'solo' || mode === 'client') && myId >= 0) { if (modal === 'howto') return; modal = 'howto'; mountHowto({ doneLabel: 'Back', onDone: () => { modal = null; } }); return; }
  if (k === 'escape') { if (modal === 'howto') { show('howto', false); modal = null; } return; }
  keys.add(k);
  if (!playing() || e.repeat) return;
  if (k === 'e') act('e');
  else if (k === 'q') act('q');
  else if (k === '1' || k === '2' || k === '3') { const a = me(); const key = ABIL[+k - 1]; if (a && !S.doorOpen && zoneOf(a.x) === 0) act('c', key); }
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

const rig = { yaw: Math.PI / 2, pitch: 0.32, dist: 6, oYaw: 1.1, oPitch: 0.45, oDist: 15 };
let drag = null;
const canvas = world.renderer.domElement;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  if (myId >= 0) { rig.yaw -= dx * 0.005; rig.pitch = THREE.MathUtils.clamp(rig.pitch + dy * 0.004, -0.2, 1.1); }
  else { rig.oYaw -= dx * 0.004; rig.oPitch = THREE.MathUtils.clamp(rig.oPitch + dy * 0.003, 0.15, 1.35); }
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', e => { if (myId >= 0) rig.dist = THREE.MathUtils.clamp(rig.dist * (1 + e.deltaY * 0.001), 3, 12); else rig.oDist = THREE.MathUtils.clamp(rig.oDist * (1 + e.deltaY * 0.001), 8, 70); }, { passive: true });

let lastSent = 0, lastIn = '';
function readInput() {
  let f = 0, r = 0;
  if (keys.has('w') || keys.has('arrowup')) f += 1; if (keys.has('s') || keys.has('arrowdown')) f -= 1;
  if (keys.has('d') || keys.has('arrowright')) r += 1; if (keys.has('a') || keys.has('arrowleft')) r -= 1;
  const fx = Math.sin(rig.yaw), fz = Math.cos(rig.yaw);
  let x = fx * f + (-fz) * r, z = fz * f + fx * r; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
  const micSing = voice && voice.hasMic && voice.myLevel() > 0.14;
  return { x, z, sing: keys.has(' ') || !!micSing };
}
function sendInput(now) {
  if (!playing()) return;
  const inp = readInput();
  if (mode === 'solo') { sim.input(myId, inp); return; }
  const s = `${inp.x.toFixed(2)},${inp.z.toFixed(2)},${inp.sing}`;
  if (s !== lastIn || now - lastSent > 0.25) { if (now - lastSent > 0.06) { conn.send({ t: 'in', ...inp }); lastIn = s; lastSent = now; } }
}

// =====================================================================================
// endings
// =====================================================================================
function helpLines(id) {
  const H = (S.help || []).filter(h => h.kind === 'gate' || h.t1 - h.t0 > 1.5);
  const helped = new Map(), helpedBy = new Map();
  for (const h of H) {
    if (h.from === id && h.to !== id) helped.set(h.to, (helped.get(h.to) || []).concat(h.kind));
    if (h.to === id && h.from !== id) helpedBy.set(h.from, (helpedBy.get(h.from) || []).concat(h.kind));
  }
  const say = (m, verbTow, verbGate) => [...m.entries()].map(([who, ks]) => `${esc(nameOf(who))} (${[...new Set(ks)].map(k => k === 'tow' ? verbTow : verbGate).join(', ')})`).join(', ');
  return { helped: say(helped, 'pulled along', 'held the gate'), helpedBy: say(helpedBy, 'pulled you', 'held the gate'), n: helped.size, m: helpedBy.size };
}
function showEnding() {
  if (endShown) return; endShown = true;
  const a = me(); if (!a) return;
  const L = helpLines(myId);
  const all = S.m.filter(b => b.arrived).length;
  $('endTitle').textContent = a.arrived ? 'You made it ashore' : 'You became sea foam';
  $('endSub').textContent = a.arrived ? `${all} of ${S.m.length} reached the beach.` : `The sun rose before you reached the beach — like the mermaid in the story, you dissolved into the waves. ${all} of ${S.m.length} made it.`;
  $('endList').innerHTML = [
    `You gave up your <b style="color:${HEXS[a.lost]}">${cap(a.lost)}</b>.`,
    L.helpedBy ? `Helped by: ${L.helpedBy}` : 'Nobody had to help you.',
    L.helped ? `You helped: ${L.helped}` : 'You did not get to help anyone this time.',
  ].map(x => `<li>${x}</li>`).join('');
  const btns = mode === 'solo' ? [['Again', () => startSolo()], ['Menu', () => toTitle()]] : [['Menu', () => toTitle()]];
  $('endBtns').innerHTML = ''; btns.forEach(([t, f], i) => { const b = document.createElement('button'); b.textContent = t; if (!i) b.className = 'primary'; b.onclick = f; $('endBtns').appendChild(b); });
  setTimeout(() => show('ending'), 1800);
}
function showBigEnd() {
  if (endShown) return; endShown = true;
  const all = S.m.filter(b => b.arrived).length;
  $('bigEndTitle').textContent = all === S.m.length ? 'Everyone made it ashore' : `${all} of ${S.m.length} made it ashore`;
  const lost = { hands: 0, sight: 0, tail: 0 }; S.m.forEach(b => b.lost && lost[b.lost]++);
  $('bigEndSub').textContent = `${fmt(S.t)} · gave up: ${lost.hands} Hands, ${lost.sight} Sight, ${lost.tail} Tail`;
  drawHelpMap();
  $('bigCards').innerHTML = S.m.filter(b => b.human).concat(S.m.filter(b => !b.human)).map(b => {
    const L = helpLines(b.id);
    return `<div class="pc"><div class="h"><i class="dot" style="background:${HEXS[b.lost]}"></i>${esc(nameOf(b.id))}${b.human ? '' : ' <span style="color:var(--muted);font-weight:500">(bot)</span>'}<span style="margin-left:auto;font-weight:600;color:${b.arrived ? '#a6f3c2' : '#ffd0c0'}">${b.arrived ? 'ashore' : 'sea foam'}</span></div>
      <div class="s">gave up ${cap(b.lost)}${L.helped ? ` · helped ${L.helped}` : ''}${L.helpedBy ? ` · helped by ${L.helpedBy}` : ''}</div></div>`;
  }).join('');
  setTimeout(() => { show('big', false); show('bigEnd'); }, 2000);
}
function drawHelpMap() {
  // who helped whom: merfolk in a circle, threads for every time someone pulled another along or held the gate
  const n = S.m.length, cx = 500, cy = 260, R = 190;
  const pos = S.m.map((_, i) => [cx + Math.cos(i / n * Math.PI * 2 - Math.PI / 2) * R, cy + Math.sin(i / n * Math.PI * 2 - Math.PI / 2) * R]);
  const w = new Map();
  for (const h of (S.help || [])) { if (h.from === h.to) continue; const k = h.from + '>' + h.to; w.set(k, (w.get(k) || 0) + (h.kind === 'gate' ? 6 : Math.max(0, h.t1 - h.t0))); }
  let svg = '';
  for (const [k, v] of w) { if (v < 1.5) continue; const [f, t] = k.split('>').map(Number); const [x1, y1] = pos[f], [x2, y2] = pos[t]; const mx = (x1 + x2) / 2 + (y2 - y1) * 0.15, my = (y1 + y2) / 2 - (x2 - x1) * 0.15;
    svg += `<path d="M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}" stroke="#ffd38a" stroke-opacity=".8" stroke-width="${Math.min(9, 1.5 + v / 8).toFixed(1)}" fill="none"/>`; }
  S.m.forEach((b, i) => { const [x, y] = pos[i]; svg += `<circle cx="${x}" cy="${y}" r="20" fill="${b.arrived ? '#f3e9d6' : '#5a7088'}" stroke="${HEXS[b.lost] || '#fff'}" stroke-width="5"/><text x="${x}" y="${y + (y > cy ? 44 : -30)}" fill="#fff" font-size="16" font-weight="700" font-family="Gotham, Montserrat, sans-serif" text-anchor="middle">${esc(nameOf(b.id))}</text>`; });
  svg += `<text x="20" y="505" fill="#a6b8c8" font-size="14" font-family="Gotham, Montserrat, sans-serif">Threads: who pulled whom along, and who held the gate. Ring colour: what they gave up.</text>`;
  $('net').innerHTML = svg;
}

// =====================================================================================
// camera
// =====================================================================================
const camPos = new THREE.Vector3(-40, -4, 10), camLook = new THREE.Vector3(-60, -9, 0);
let orbitT = 0;
function updateCamera(dt, time) {
  let wantPos, wantLook, k = 3;
  const a = me();
  if (a && mer[myId]) {
    const m = mer[myId];
    const ashore = a.arrived || a.x > SC.SHORE_X - 1;
    wantLook = m.g.position.clone().add(new THREE.Vector3(0, ashore ? 1.1 : 0.9, 0));
    const blind = !a.r.sight;
    const dist = blind ? Math.min(rig.dist, 4.5) : rig.dist;
    const yaw = a.arrived ? rig.yaw : rig.yaw;
    const f = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    wantPos = wantLook.clone().addScaledVector(f, -dist * Math.cos(rig.pitch)).add(new THREE.Vector3(0, dist * Math.sin(rig.pitch), 0));
    // don't let a kelp wall (or the gate) come between the camera and you
    const ax = a.x, az = a.z, cxs = wantPos.x + 75, czs = wantPos.z + 12;
    for (let s2 = 0.15; s2 <= 1; s2 += 0.08) {
      const px = ax + (cxs - ax) * s2, pz = az + (czs - az) * s2;
      if (Math.abs(px - 90) < 1.1 && (pz < GATE.z0 || pz > GATE.z1) && Math.abs(ax - 90) > 0.8) {
        const k2 = Math.max(0.12, s2 - 0.1); wantPos.lerpVectors(wantLook, wantPos, k2); wantPos.y = Math.max(wantPos.y, wantLook.y + 0.6); break;
      }
    }
    const gnd = ground(wantPos.x + 75, wantPos.z + 12) + 0.5;
    if (!ashore) wantPos.y = Math.min(wantPos.y, SEA - 0.35);
    wantPos.y = Math.max(wantPos.y, gnd);
    k = 5;
  } else if (mode === 'title') {
    // the jellyfish meadow, slowly turning
    orbitT += dt;
    const c = W(111, 12, -4.5);
    wantLook = c; wantPos = c.clone().add(new THREE.Vector3(Math.cos(orbitT * 0.05) * 11, 1.5 + Math.sin(orbitT * 0.1), Math.sin(orbitT * 0.05) * 9));
    k = 1;
  } else if (mode === 'host' || mode === 'watch' || (mode === 'client' && S)) {
    // follow the group (people first)
    const L = S.m.filter(b => !b.foam && (!b.arrived || S.m.every(c => c.arrived || c.foam)));
    const pool = L.filter(b => b.human).length ? L.filter(b => b.human) : (L.length ? L : S.m);
    const c = pool.reduce((v, b) => v.add(W(b.x, b.z, swimY(b.x, b.z))), new THREE.Vector3()).divideScalar(pool.length);
    wantLook = c;
    const f = new THREE.Vector3(Math.sin(rig.oYaw), 0, Math.cos(rig.oYaw));
    wantPos = c.clone().addScaledVector(f, -rig.oDist * Math.cos(rig.oPitch)).add(new THREE.Vector3(0, rig.oDist * Math.sin(rig.oPitch), 0));
    const anyAshore = pool.some(b => b.x > SC.SHORE_X - 2);
    if (!anyAshore) wantPos.y = Math.min(wantPos.y, SEA - 0.5);
    wantPos.y = Math.max(wantPos.y, ground(wantPos.x + 75, wantPos.z + 12) + 1);
    k = 1.5;
  } else {
    // title: drift slowly along the course
    orbitT += dt;
    const x = 96 + ((orbitT * 1.6) % 50);
    wantLook = W(x + 6, 12, swimY(x + 6, 12) + 0.5);
    wantPos = W(x - 4, 4 + Math.sin(orbitT * 0.1) * 3, Math.min(swimY(x, 6) + 2.5, SEA - 0.6));
    if (x > 140) { wantPos.y = Math.max(wantPos.y, ground(x - 4 + 0, 4) + 1); }
    k = 1;
  }
  const kk = 1 - Math.exp(-dt * k);
  camPos.lerp(wantPos, kk); camLook.lerp(wantLook, kk);
  camera.position.copy(camPos); camera.lookAt(camLook);
}

// =====================================================================================
// HUD
// =====================================================================================
function grabTargetOf(a) {
  if (!a.r.hands || a.hold >= 0 || a.lever) return -1;
  let best = -1, bd = SC.GRAB_R;
  for (const b of S.m) { if (b.id === a.id || b.arrived || b.foam || b.stun) continue; let c = b.id, n = 0, loop = false; while (c >= 0 && n++ < 20) { if (c === a.id) { loop = true; break; } c = S.m[c].hold; } if (loop) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < bd) { bd = d; best = b.id; } }
  return best;
}
function altarNear(a) { for (const k of ABIL) if (Math.hypot(a.x - ALTARS[k].x, a.z - ALTARS[k].z) < 2.4) return k; return null; }
function contextLine(a) {
  const zi = zoneOf(a.x);
  if (a.foam) return 'Sea foam.';
  if (a.arrived) { const left = S.m.filter(b => !b.arrived && !b.foam).length; return left ? `Ashore. ${left} still in the water — call to them!` : 'Everyone is ashore.'; }
  if (a.stun) return 'Stung!';
  if (zi === 0) {
    if (!a.lost) return 'Choose what to give up: swim to an altar, press E.';
    if (!S.doorOpen) { const w = S.m.filter(b => !b.lost).length; return `You gave up ${cap(a.lost)}. Waiting for ${w} more… (E at another altar to change)`; }
  }
  if (a.lever) return 'You hold the gate open. Let go when the others are through.';
  if (a.hold >= 0) return `Holding on to ${nameOf(a.hold)}. Tell them where to go.`;
  if (zi === 1) return a.r.sight ? 'Pitch dark. Hold on to someone who gave up Sight — they can feel the way.' : 'You feel the way here. Space sends out sound — lead the others through the gaps.';
  if (zi === 2) return a.r.tail ? 'Swim against the current. Rocks give shelter.' : (onRope(a.x, a.z) ? 'Pull yourself along the rope.' : 'The current pushes you back. Get to the rope, or hold on to a swimmer.');
  if (zi === 3) { if (S.gateK > 0.8) return 'The gate is open — through!'; return a.r.hands ? 'Pull the lever to open the clam gate.' : 'Someone with Hands must pull the lever.'; }
  if (zi === 4) return 'Hold Space and sing together — the jellyfish move away.';
  return 'Up to the light!';
}
function updateHUD() {
  const a = me(); if (!a) return;
  const left = (S.p.time || 360) - S.t;
  $('timer').textContent = S.doorOpen || S.t > 1 ? `Sunrise in ${fmt(left)}` : '';
  $('timer').classList.toggle('late', left < 45);
  $('zoneName').textContent = a.arrived ? 'The Shore' : ZONES[zoneOf(a.x)].name;
  $('meRibs').innerHTML = RIB.map(k => `<span class="rb ${a.r[k] ? '' : 'lost'}"><i class="dot" style="background:${CSS[k]}"></i>${cap(k)}</span>`).join('');
  if (tipT <= 0) { $('tip').classList.remove('new'); $('tip').textContent = contextLine(a); }
  const ps = [];
  if (!a.arrived && !a.foam) {
    const zi = zoneOf(a.x);
    const al = !S.doorOpen && zi === 0 ? altarNear(a) : null;
    if (al && a.lost !== al) ps.push(`<span class="p glass hot"><kbd>E</kbd> give up ${cap(al)}</span>`);
    else if (a.lever) ps.push(`<span class="p glass hot"><kbd>E</kbd> let go of the lever</span>`);
    else if (a.hold >= 0) ps.push(`<span class="p glass"><kbd>E</kbd> let go</span>`);
    else if (a.r.hands && zi === 3 && S.leverBy < 0 && Math.hypot(a.x - LEVER.x, a.z - LEVER.z) < SC.LEVER_R) ps.push(`<span class="p glass hot"><kbd>E</kbd> pull the lever</span>`);
    else { const g = grabTargetOf(a); if (g >= 0 && S.doorOpen) ps.push(`<span class="p glass ${!a.r.tail || !a.r.sight ? 'hot' : ''}"><kbd>E</kbd> hold on to ${esc(nameOf(g))}</span>`); }
    if (zi === 4) ps.push(`<span class="p glass ${a.sing ? 'hot' : ''}">hold <kbd>Space</kbd> sing</span>`);
  }
  $('prompt').innerHTML = ps.join('');
  // first-time hints
  const zi = zoneOf(a.x);
  if (S.doorOpen && zi === 1) tip('trench', a.r.sight ? 'Too dark for eyes. Find someone who <b>gave up Sight</b> and hold on (<b>E</b>) — here they lead.' : 'Here <b>you</b> are the guide. Hold <b>Space</b>: the echo shows the walls and the gaps. Call the others to you.', 10);
  if (zi === 2) tip('canyon', a.r.tail ? 'A strong current. Someone without a tail can <b>hold on to you</b>.' : 'No tail: hold on to a swimmer (<b>E</b>), or crawl along the <b>rope</b>.');
  if (zi === 3) tip('gate', 'One person holds the <b>lever</b>. On the far side, standing on the <b>shell</b> keeps the gate open for them.', 9);
  if (zi === 4) tip('jelly', 'Hold <b>Space</b> (or sing into your mic). <b>Together</b> = a bigger clear space.', 8);
  if (!a.r.sight && S.doorOpen) tip('blind', 'Without Sight the world goes soft. <b>Q</b> sends up a light so others can find you.', 7);
}
let trackEls = [];
function buildTrack() {
  const tr = $('track'); tr.querySelectorAll('.p,.z').forEach(e => e.remove());
  ZONES.forEach(z => { const d = document.createElement('div'); d.className = 'z'; d.style.left = (z.x0 + (Math.min(z.x1, 150) - z.x0) / 2) / 150 * 100 + '%'; d.textContent = z.name.replace('The ', ''); tr.appendChild(d); });
  trackEls = S.m.map(b => { const d = document.createElement('div'); d.className = 'p'; d.innerHTML = `<span class="n">${esc(nameOf(b.id))}</span><span class="d"></span>`; tr.appendChild(d); return d; });
}
function updateBig() {
  const left = (S.p.time || 360) - S.t;
  $('bigTimer').textContent = S.doorOpen ? `Sunrise in ${fmt(left)}` : `In the cave · ${S.m.filter(b => b.lost).length}/${S.m.length} have chosen`;
  if (trackEls.length !== S.m.length) buildTrack();
  S.m.forEach((b, i) => { const el = trackEls[i]; el.style.left = Math.min(100, b.x / 150 * 100) + '%'; el.style.opacity = b.foam ? 0.35 : 1; el.querySelector('.d').style.background = b.lost ? HEXS[b.lost] : '#fff'; el.querySelector('.n').style.display = b.human ? '' : 'none'; });
}

// =====================================================================================
// experiment
// =====================================================================================
const sliders = [['sPlayers', 'players', 1, v => v], ['sCurrent', 'current', 1, v => v.toFixed(1) + '×'], ['sJellies', 'jellies', 1, v => v], ['sTime', 'time', 1, v => fmt(v)]];
function syncSliders() { for (const [id, key, , txt] of sliders) { $(id).value = params[key]; $('o' + id.slice(1)).textContent = txt(params[key]); } $('sMix').value = params.mix; }
for (const [id, key, , txt] of sliders) $(id).addEventListener('input', () => { params[key] = +$(id).value; $('o' + id.slice(1)).textContent = txt(params[key]); });
$('sMix').addEventListener('change', () => { params.mix = $('sMix').value; });
function startWatch() {
  sound.init(); mode = 'watch'; myId = -1; speed = 1; modal = null;
  params = { ...DEFAULTS, ...params };
  only('watchUI'); syncSliders(); $('res').innerHTML = ''; watchOne();
}
function watchOne() { newLocalGame({ ...params, seed: randSeed() }); rig.oDist = 15; rig.oPitch = 0.45; }
$('wRun').onclick = () => { speed = 1; watchOne(); };
$('wFast').onclick = () => { speed = speed === 4 ? 1 : 4; $('wFast').textContent = speed === 4 ? '×1' : '×4'; };
const MIXN = { diverse: 'Different things', random: 'At random', hands: 'All give up Hands', sight: 'All give up Sight', tail: 'All give up Tail' };
function batch(p, n) {
  let got = 0, all = 0, tSum = 0, wins = 0;
  for (let i = 0; i < n; i++) { const st = createSim({ ...p, seed: 1000 + i * 37 }).run(); got += st.arrived; all += st.n; if (st.win) { wins++; tSum += st.t; } }
  return { rate: got / all, wins, n, avgT: wins ? tSum / wins : 0 };
}
function resTable(rows) {
  $('res').innerHTML = `<table><tr><th>Condition</th><th>ashore</th><th>all made it</th><th>avg time</th></tr>${rows.map(([name, r]) => `<tr><td>${name}<div class="bar" style="width:${Math.round(r.rate * 100)}%"></div></td><td>${Math.round(r.rate * 100)}%</td><td>${r.wins}/${r.n}</td><td>${r.wins ? fmt(r.avgT) : '—'}</td></tr>`).join('')}</table>`;
}
$('wBatch').onclick = () => { $('res').textContent = 'Running…'; setTimeout(() => resTable([[MIXN[params.mix], batch(params, 30)]]), 30); };
$('wCompare').onclick = () => { $('res').textContent = 'Running…'; setTimeout(() => resTable(Object.keys(MIXN).map(k => [MIXN[k], batch({ ...params, mix: k }, 20)])), 30); };
$('wMenu').onclick = () => toTitle();

// =====================================================================================
// tags: names over people, names over the altars in the cave
// =====================================================================================
function project(p) { const v = p.clone().project(camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, ok: v.z < 1 && v.z > -1 }; }
const tagEls = new Map();
function tagFor(key, cls = 'tag') { let el = tagEls.get(key); if (!el) { el = document.createElement('div'); el.className = cls; $('tags').appendChild(el); tagEls.set(key, el); } return el; }
function updateTags() {
  const viewer = me();
  S.m.forEach((a, i) => {
    const el = tagFor('m' + i);
    const show = !!mer[i] && !a.foam && (a.human || mode === 'watch') && i !== myId && mode !== 'title' && !modal;
    if (!show) { el.style.display = 'none'; return; }
    const p = project(mer[i].g.position.clone().add(new THREE.Vector3(0, 2.1, 0)));
    const far = viewer && Math.hypot(a.x - viewer.x, a.z - viewer.z) > 30;
    el.style.display = p.ok && !far ? '' : 'none';
    el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    el.textContent = nameOf(i);
    const lv = voice && peerOfSlot[i] ? voice.levelOf(peerOfSlot[i]) : 0;
    el.classList.toggle('talk', lv > 0.08 || a.sing);
  });
  // altars: who gave up what (so the group can see and talk it over)
  const inCave = !S.doorOpen && mode !== 'title' && !modal && mode !== 'host';
  for (const k of ABIL) {
    const el = tagFor('a' + k, 'altar');
    if (!inCave) { el.style.display = 'none'; continue; }
    const p = project(W(ALTARS[k].x, ALTARS[k].z, ground(ALTARS[k].x, ALTARS[k].z) + 2.8));
    el.style.display = p.ok ? '' : 'none'; el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    const who = S.m.filter(b => b.lost === k).map(b => b.id === myId ? 'you' : nameOf(b.id));
    el.innerHTML = `<div class="k" style="color:${HEXS[k]}">GIVE UP ${k.toUpperCase()}</div>${who.length ? esc(who.join(' · ')) : '<span style="opacity:.6">nobody yet</span>'}`;
  }
}

// =====================================================================================
// the frame
// =====================================================================================
const clock = new THREE.Clock();
let time = 0, snapT = 0, ringT = 0, bubT = 0, blurK = 0, revealK = 0;
const soundAt = [];   // recent sounds (for those without sight): {x, z, t}
function frame() {
  try { frameBody(); } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}
function frameBody() {
  const rawDt = Math.min(clock.getDelta(), 0.5), dt = Math.min(rawDt, 0.05);
  time += dt;
  if (!S) { world.update(dt, time, { jel: [] }); updateCamera(dt, time); world.composer.render(); return; }

  // run the rules here (everyone but a client)
  if (sim && mode !== 'client') {
    sendInput(time);
    if (!modal || mode !== 'solo') {
      acc += (mode === 'host' ? rawDt : dt) * speed;
      let n = 0; while (acc >= SC.DT && n++ < 40) { acc -= SC.DT; sim.step(); }
    }
    const evs = sim.events.splice(0);
    if (evs.length) { if (mode === 'host' && room) room.broadcast({ t: 'ev', list: evs }); if (mode === 'solo') handleEvents(evs); }
    if (mode === 'host' && room && sim.m.some(a => a.human)) {
      snapT -= rawDt; if (snapT <= 0) { snapT = 1 / 15; room.broadcast(packState(sim)); }
      if (sim.over && !endShown) { room.broadcast({ t: 'end', win: sim.win, help: sim.help }); showBigEnd(); }
    }
    if (mode === 'title' && sim.over) { sim.overT = (sim.overT || 0) + dt; if (sim.overT > 6) titleGame(); }
    if (mode === 'watch' && sim.over) { sim.overT = (sim.overT || 0) + dt; if (sim.overT > 4) watchOne(); }
    if (mode === 'solo' && sim.over) showEnding();
  } else if (mode === 'client') sendInput(time);

  const viewer = me();
  const blind = viewer ? !viewer.r.sight && !viewer.arrived : false;
  const inTrench = viewer && !viewer.arrived && zoneOf(viewer.x) === 1 && S.doorOpen;
  const dawn = THREE.MathUtils.clamp((S.t - (S.p.time - 40)) / 40, 0, 1);
  world.update(dt, time, { dark: inTrench && !blind, echo: inTrench && blind, sonar: soundAt.filter(q => time - q.t < 4.5), focusDist: viewer && mer[myId] ? camera.position.distanceTo(mer[myId].g.position) : 0, doorOpen: S.doorOpen, gateK: S.gateK, leverOn: S.leverBy >= 0, plateOn: S.plateFar > 0, jel: S.jel, blind, dawn });
  // the glowing coral at the gaps: felt only by someone without sight (and shown to the audience)
  world.guides.forEach(g => g.visible = !viewer ? true : (blind && inTrench));

  // merfolk
  if (mer.length !== S.m.length) makeViews();
  S.m.forEach((a, i) => {
    const v = mer[i]; if (!v) return;
    v.setVisible(!a.foam);
    let y, crawl = false;
    const L = a.hold >= 0 ? S.m[a.hold] : null;
    if (a.arrived) y = ground(a.x, a.z) + 0.02;
    else if (L) y = mer[L.id] ? mer[L.id].g.position.y - 0.15 : swimY(a.x, a.z);
    else { y = swimY(a.x, a.z, a.r.tail); crawl = !a.r.tail && a.x < SC.SHORE_X; }
    if (a.x > SC.SHORE_X && !a.arrived) y = ground(a.x, a.z) + (a.r.tail ? 0.05 : 0.02);
    const holdTarget = L && mer[L.id] ? (L.r.tail ? mer[L.id].tailTip() : mer[L.id].hand()) : (a.lever ? W(LEVER.x, LEVER.z, ground(LEVER.x, LEVER.z) + 2.3) : null);
    v.update(a, W(a.x, a.z, y), dt, time, { camera, isPlayer: i === myId, holdTarget, crawl: crawl && !a.arrived, singing: a.sing, stunned: !!a.stun, sit: a.arrived, lever: a.lever, faceYaw: a.arrived ? -Math.PI / 2 : undefined });
  });

  // song rings, and talking (for those without sight they light up the water)
  ringT -= dt;
  if (ringT <= 0) {
    ringT = 0.42;
    S.m.forEach((a, i) => {
      if (a.foam || !mer[i]) return;
      const talk = voice && peerOfSlot[i] && voice.levelOf(peerOfSlot[i]) > 0.08 || (i === myId && voice && voice.hasMic && voice.myLevel() > 0.08);
      if (a.sing || talk) {
        const p = mer[i].g.position.clone(); p.y += 0.3;
        world.fx.ring(p, a.sing ? Math.max(2.5, a.singR || 2.5) : 3, a.sing ? 0xcff6ff : 0xffe6b0);
        if (!soundAt.some(q => q.id === i && time - q.t < 0.8)) soundAt.push({ x: a.x, z: a.z, t: time, id: i });
      }
      if (a.ping > 2.9) soundAt.push({ x: a.x, z: a.z, t: time, big: true });
    });
    while (soundAt.length && time - soundAt[0].t > 4.5) soundAt.shift();
  }
  bubT -= dt; if (bubT <= 0) { bubT = 0.3; S.m.forEach((a, i) => { if (mer[i] && !a.arrived && !a.foam && Math.random() < 0.25) world.fx.bubble(mer[i].g.position.clone().add(new THREE.Vector3(0, 1.6, 0))); }); }

  // without sight: soft focus that clears for a moment when someone nearby makes a sound
  let reveal = 0;
  if (viewer) for (const s of soundAt) { const d = Math.hypot(s.x - viewer.x, s.z - viewer.z); const age = time - s.t; if (age > 2) continue; reveal = Math.max(reveal, (1 - age / 2) * (1 - Math.min(1, d / (s.big ? 30 : 10)))); }
  revealK = THREE.MathUtils.lerp(revealK, reveal, dt * 6);
  blurK = THREE.MathUtils.lerp(blurK, blind && !inTrench ? 0.9 - 0.55 * revealK : 0, dt * 3);
  world.grade.uniforms.uBlur.value = blurK;
  flashK = Math.max(0, flashK - dt * 1.5); world.grade.uniforms.uFlash.value = flashK;
  const foamNow = viewer && viewer.foam;
  whiteK = THREE.MathUtils.lerp(whiteK, foamNow ? 0.7 : 0, dt * 0.8); world.grade.uniforms.uWhite.value = whiteK;

  // voice: where everyone's voice comes from
  if (voice && viewer && mer[myId]) {
    const sp = {};
    for (const [slot, cid] of Object.entries(peerOfSlot)) { const v = mer[slot]; if (v && +slot !== myId) sp[cid] = { x: v.g.position.x, y: v.g.position.y + 1.5, z: v.g.position.z, voiced: true }; }
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
    voice.update(sp, { pos: camera.position, fwd });
    const lv = voice.myLevel(); const dot = $('meMic').firstElementChild;
    dot.style.background = voice.hasMic ? (lv > 0.08 ? '#bff6ff' : '#7fb0c8') : '#4a5a6a'; dot.style.transform = `scale(${1 + Math.min(1.4, lv * 6)})`;
  }

  updateCamera(dt, time);
  if (viewer && !modal) updateHUD();
  if (mode === 'host' && S.m.some(a => a.human)) updateBig();
  if (mode === 'watch') { const st = S.m.filter(b => b.arrived).length; $('live').textContent = `${fmt(S.t)} · ${st}/${S.m.length} ashore · gave up ${['hands', 'sight', 'tail'].map(k => `${S.m.filter(b => b.lost === k).length} ${cap(k)}`).join(', ')}${S.over ? (S.win ? ' · everyone made it' : ' · sunrise') : ''}`; }
  updateTags();
  toastT -= dt; if (toastT < 0) $('toast').style.opacity = 0;
  tipT -= dt;
  world.composer.render();
}

// test hooks
window.__ashore = {
  get sim() { return sim; }, get S() { return S; }, get mode() { return mode; }, get myId() { return myId; }, get room() { return room; },
  startSolo, startHost, startWatch, openJoin, startRoomGame, keys, rig, world, get mer() { return mer; },
  step(t) { const s = sim; while (s && s.t < t && !s.over) s.step(); },
};
toTitle();
frame();
