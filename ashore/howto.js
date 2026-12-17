// Ashore — the instruction cards shown before the game (like a recipe card before a level).
const C = { hands: '#e0503f', sight: '#3d86e0', tail: '#f0c03a', sea: '#0f4f8a', sand: '#f3e9d6', ink: '#ffffff', glow: '#bff6ff', gold: '#ffd38a' };

// a small merfolk: x, y = middle of the body; dir = 1 faces right
const mer = (x, y, { lost = null, s = 1, dir = 1, crawl = false, glow = false } = {}) => {
  const k = s, d = dir;
  const tailCol = lost === 'tail' ? '#b9c3c9' : '#29b5ae';
  const rot = crawl ? 70 * d : 18 * d;
  const ribs = ['hands', 'sight', 'tail'].filter(r => r !== lost).map((r, i) => `<path d="M${-2 + i * 2} ${-8} q${-8 * d} ${-6} ${-16 * d} ${-2 + i * 3}" stroke="${C[r]}" stroke-width="2" fill="none" stroke-linecap="round"/>`).join('');
  const eyes = lost === 'sight' ? `<path d="M${3 * d} -21 l3 0" stroke="#222" stroke-width="1.6"/>` : `<circle cx="${4 * d}" cy="-21" r="1.4" fill="#222"/>`;
  const arms = lost === 'hands' ? `<path d="M0 -10 q${-6 * d} 4 ${-3 * d} 8" stroke="#ecc9b3" stroke-width="3.2" fill="none" stroke-linecap="round"/>`
    : `<path d="M${2 * d} -11 q${8 * d} 2 ${12 * d} ${crawl ? 10 : 2}" stroke="#ecc9b3" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
  const tail = lost === 'tail' ? `<path d="M-4 2 Q${-6 * d} 14 ${-16 * d} 20 l${-5 * d} -3 l1 7 l${5 * d} -1" fill="${tailCol}"/>`
    : `<path d="M-5 2 Q${-2 * d} 16 ${-14 * d} 18 Q${-20 * d} 14 ${-24 * d} 8 l2 8 l-2 7 Q${-16 * d} 22 ${-6 * d} 22 Q${4 * d} 14 5 2 Z" fill="${tailCol}"/>`;
  return `<g transform="translate(${x} ${y}) scale(${k}) rotate(${rot})">${glow ? `<circle r="22" fill="${C.glow}" opacity=".18"/>` : ''}${tail}<rect x="-6" y="-16" width="12" height="20" rx="6" fill="#ecc9b3"/><circle cx="0" cy="-22" r="6.5" fill="#ecc9b3"/><path d="M-6 -24 q6 -9 12 0 q0 8 -3 14" fill="#2b1b16"/>${eyes}${arms}${ribs}</g>`;
};
const bg = (top = '#0c3f73', bot = '#1e8fcf') => `<defs><linearGradient id="g${top.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bot}"/></linearGradient></defs><rect width="400" height="300" fill="url(#g${top.slice(1)})"/>`;
const T = (x, y, t, o = {}) => `<text x="${x}" y="${y}" fill="${o.c || '#fff'}" font-size="${o.s || 12}" font-weight="${o.w || 600}" font-family="Gotham, Montserrat, sans-serif" text-anchor="${o.a || 'middle'}" letter-spacing="${o.ls || 0}" opacity="${o.o || 1}">${t}</text>`;

export const CARDS = [
  {
    step: '1 / 5', title: 'Get everyone ashore',
    text: 'Cross the sea floor together and climb out onto the beach <b>before the sun comes up</b>.<br>Every place on the way needs something <b>one of you</b> has. Nobody gets there alone.',
    svg: `<svg viewBox="0 0 400 300">${bg('#1b2160', '#2aa8df')}
      <path d="M0 240 C80 236 120 250 190 236 S300 160 330 120 L400 112 L400 300 L0 300 Z" fill="#e9dcc6" opacity=".9"/>
      <path d="M318 126 L400 118" stroke="#fff" stroke-width="2" opacity=".6"/>
      <rect x="0" y="0" width="400" height="118" fill="#000" opacity="0"/>
      <circle cx="372" cy="60" r="16" fill="#ffe7a8"/>
      ${['CAVE', 'ANGLERFISH', 'WHALE', 'SHIP', 'JELLYFISH', 'SHORE'].map((t, i) => T(22 + i * 72, 280 - i * (i > 3 ? 30 : 6), t, { s: 9, ls: 1, o: .85, a: 'start' })).join('')}
      <path d="M30 222 C90 214 140 226 200 210 S290 150 340 110" stroke="#fff" stroke-width="2" stroke-dasharray="4 6" fill="none" opacity=".8"/>
      ${mer(60, 210, { lost: 'tail', s: .9 })}${mer(92, 206, { lost: 'sight', s: .9 })}${mer(124, 210, { lost: 'hands', s: .9 })}
      ${mer(345, 98, { s: .8 })}</svg>`,
  },
  {
    step: '2 / 5', title: 'Give up one thing',
    text: 'In the Sea Witch’s cave, each of you gives up <b>one</b>: <b style="color:#ff8a7a">Hands</b>, <b style="color:#7fb4ff">Sight</b> or <b style="color:#ffd76a">Tail</b>.<br>You keep your <b>voice</b>. Talk it over first — if everyone gives up the same thing, the way gets very hard.',
    svg: `<svg viewBox="0 0 400 300">${bg('#1d1650', '#3a3575')}
      <ellipse cx="200" cy="300" rx="260" ry="80" fill="#2a2360"/>
      <g transform="translate(200 120)"><ellipse rx="34" ry="42" fill="#6a3d9a"/><circle cx="-12" cy="-6" r="4" fill="#ffe27a"/><circle cx="12" cy="-6" r="4" fill="#ffe27a"/>
        ${[...Array(6)].map((_, i) => `<path d="M${-25 + i * 10} 30 q${(i - 2.5) * 12} 40 ${(i - 2.5) * 22} 46" stroke="#6a3d9a" stroke-width="8" fill="none" stroke-linecap="round"/>`).join('')}</g>
      ${[['hands', 90], ['sight', 200], ['tail', 310]].map(([k, x]) => `<ellipse cx="${x}" cy="236" rx="34" ry="12" fill="#f3e6dc"/><circle cx="${x}" cy="222" r="15" fill="${C[k]}"/><circle cx="${x}" cy="222" r="26" fill="${C[k]}" opacity=".2"/>${T(x, 268, k.toUpperCase(), { s: 11, ls: 2 })}`).join('')}
      ${T(200, 34, 'VOICE STAYS WITH YOU', { s: 11, ls: 2, c: C.glow })}</svg>`,
  },
  {
    step: '3 / 5', title: 'Each place has one key',
    text: '<b>Anglerfish</b> — their lights fool anyone who can see. Those who gave up <b style="color:#7fb4ff">Sight</b> sense the way by echo: they lead.<br><b>Whale</b> — only a <b style="color:#ffd76a">Tail</b> keeps up with its wake.<br><b>Ship</b> — eyes read the code, <b style="color:#ff8a7a">Hands</b> turn the wheel.<br><b>Holding on lends you what they have.</b>',
    svg: `<svg viewBox="0 0 400 300">${bg('#0d3e70', '#1d86c4')}
      <rect x="0" y="0" width="133" height="300" fill="#fff" opacity=".04"/><rect x="266" y="0" width="134" height="300" fill="#fff" opacity=".04"/>
      <g filter="url(#bl)"><defs><filter id="bl"><feGaussianBlur stdDeviation="4"/></filter></defs><circle cx="40" cy="80" r="18" fill="#7fe0ff" opacity=".6"/><rect x="70" y="60" width="40" height="70" rx="20" fill="#5aa" opacity=".5"/></g>
      <circle cx="66" cy="160" r="30" fill="none" stroke="${C.glow}" stroke-width="2" opacity=".7"/><circle cx="66" cy="160" r="48" fill="none" stroke="${C.glow}" stroke-width="1.5" opacity=".35"/>
      ${mer(66, 170, { lost: 'sight' })}
      ${mer(230, 186, { s: 1 })}${mer(186, 196, { lost: 'tail', crawl: true })}<path d="M196 190 L214 186" stroke="#ecc9b3" stroke-width="3" stroke-linecap="round"/>
      ${mer(334, 170, { lost: 'hands' })}<path d="M352 150 l18 0 m-6 -6 l6 6 l-6 6" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      ${T(66, 262, 'NO SIGHT', { s: 11, ls: 2, c: '#9cc4ff' })}${T(200, 262, 'NO TAIL', { s: 11, ls: 2, c: C.tail })}${T(334, 262, 'NO HANDS', { s: 11, ls: 2, c: '#ff9a8a' })}</svg>`,
  },
  {
    step: '4 / 5', title: 'Help each other through',
    text: '<kbd>E</kbd> hold on to someone — they carry you, you share what you have. <kbd>E</kbd> again to let go.<br>At the ship: <kbd>E</kbd> at the porthole reads the code, <kbd>1</kbd>–<kbd>4</kbd> at the wheel turns it.<br>Hold <kbd>Space</kbd> to <b>sing</b> — it parts the jellyfish, and lets the echo-sensing see.<br>The storm washes back anyone alone: <b>hold on, three together</b>.',
    svg: `<svg viewBox="0 0 400 300">${bg('#0f5a96', '#2bb0e0')}
      <path d="M0 250 L400 250 L400 300 L0 300 Z" fill="#e8d6c4"/>
      <rect x="182" y="70" width="20" height="180" fill="#3f8f98"/><ellipse cx="192" cy="160" rx="16" ry="40" fill="#f0e2e6"/>
      <rect x="96" y="208" width="6" height="42" fill="#ee8a9c"/><path d="M99 210 L116 186" stroke="#f6d6a0" stroke-width="4" stroke-linecap="round"/><circle cx="116" cy="186" r="6" fill="#fff1d8"/>
      ${mer(124, 206, {})}${mer(260, 200, { glow: true })}${mer(296, 210, { glow: true })}
      <circle cx="278" cy="205" r="38" fill="none" stroke="${C.glow}" stroke-width="2" opacity=".6"/><circle cx="278" cy="205" r="56" fill="none" stroke="${C.glow}" stroke-width="1.4" opacity=".3"/>
      ${[[340, 120], [360, 170], [320, 90], [240, 110]].map(([x, y]) => `<g opacity=".8"><path d="M${x - 9} ${y} a9 8 0 0 1 18 0 Z" fill="#ffa6d6"/><path d="M${x - 5} ${y} l-2 14 M${x} ${y} l0 16 M${x + 5} ${y} l2 14" stroke="#ffa6d6" stroke-width="1.4"/></g>`).join('')}
      <rect x="40" y="30" width="6" height="150" fill="${C.glow}" opacity=".35"/>${mer(43, 196, { s: .8 })}</svg>`,
  },
  {
    step: '5 / 5', title: 'Controls',
    text: `<div class="keys">
      <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span>swim</span>
      <span>drag</span><span>look around</span>
      <span><kbd>E</kbd></span><span>choose · hold on · let go · read</span>
      <span><kbd>1</kbd>–<kbd>4</kbd></span><span>turn the ship’s wheel</span>
      <span>hold <kbd>Space</kbd></span><span>sing</span>
      <span><kbd>Q</kbd></span><span>send up a light</span>
      <span><kbd>H</kbd></span><span>this screen</span>
    </div><p style="margin:14px 0 0;color:#bff6ff">Talk! People near you can hear you.</p>`,
    svg: `<svg viewBox="0 0 400 300">${bg('#0c3f73', '#1e8fcf')}
      ${[['W', 200, 110], ['A', 150, 160], ['S', 200, 160], ['D', 250, 160]].map(([k, x, y]) => `<rect x="${x - 22}" y="${y - 22}" width="44" height="44" rx="9" fill="none" stroke="#fff" stroke-width="2"/>${T(x, y + 6, k, { s: 18 })}`).join('')}
      <rect x="70" y="214" width="260" height="38" rx="9" fill="none" stroke="#fff" stroke-width="2"/>${T(200, 239, 'SPACE · SING', { s: 13, ls: 2 })}
      <rect x="40" y="96" width="44" height="44" rx="9" fill="none" stroke="#fff" stroke-width="2"/>${T(62, 124, 'Q', { s: 18 })}
      <rect x="316" y="96" width="44" height="44" rx="9" fill="none" stroke="#fff" stroke-width="2"/>${T(338, 124, 'E', { s: 18 })}</svg>`,
  },
];

export function mountHowto({ onDone, doneLabel = 'Ready' }) {
  let i = 0;
  const $ = id => document.getElementById(id);
  const render = () => {
    const c = CARDS[i];
    $('howArt').innerHTML = c.svg; $('howStep').textContent = c.step; $('howTitle').textContent = c.title; $('howText').innerHTML = c.text;
    $('howDots').innerHTML = CARDS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
    $('howBack').disabled = i === 0;
    $('howNext').textContent = i === CARDS.length - 1 ? doneLabel : 'Next';
  };
  $('howBack').onclick = () => { if (i > 0) { i--; render(); } };
  $('howNext').onclick = () => { if (i < CARDS.length - 1) { i++; render(); } else { $('howto').classList.add('hidden'); onDone && onDone(); } };
  $('howto').classList.remove('hidden');
  render();
}
