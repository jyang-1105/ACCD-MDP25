// The sky part of the oracle: where the Sun and Moon are, and what that asks the model for.
// Positions use short series from Meeus, "Astronomical Algorithms" (good to well under a degree).

export const SIGNS = [
  "aries", "taurus", "gemini", "cancer", "leo", "virgo",
  "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
];
export const GLYPHS = ["♈︎", "♉︎", "♊︎", "♋︎", "♌︎", "♍︎", "♎︎", "♏︎", "♐︎", "♑︎", "♒︎", "♓︎"];

const rad = Math.PI / 180;
const norm = (a) => ((a % 360) + 360) % 360;
const daysSinceJ2000 = (date) => date.getTime() / 86400000 + 2440587.5 - 2451545.0;

export function sunLongitude(date) {
  const d = daysSinceJ2000(date);
  const g = norm(357.529 + 0.98560028 * d) * rad;
  const q = 280.459 + 0.98564736 * d;
  return norm(q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
}

export function moonLongitude(date) {
  const d = daysSinceJ2000(date);
  const L = 218.316 + 13.176396 * d;
  const Mm = norm(134.963 + 13.064993 * d) * rad;
  const M = norm(357.529 + 0.98560028 * d) * rad;
  const D = norm(297.85 + 12.190749 * d) * rad;
  const F = norm(93.272 + 13.22935 * d) * rad;
  return norm(
    L +
      6.289 * Math.sin(Mm) +
      1.274 * Math.sin(2 * D - Mm) +
      0.658 * Math.sin(2 * D) +
      0.214 * Math.sin(2 * Mm) -
      0.186 * Math.sin(M) -
      0.114 * Math.sin(2 * F)
  );
}

const PHASES = [
  "new moon", "waxing crescent", "first quarter", "waxing gibbous",
  "full moon", "waning gibbous", "last quarter", "waning crescent",
];

export function moonPhase(date) {
  const elong = norm(moonLongitude(date) - sunLongitude(date));
  return {
    angle: elong,
    illumination: (1 - Math.cos(elong * rad)) / 2,
    name: PHASES[Math.floor(norm(elong + 22.5) / 45) % 8],
  };
}

export const signOf = (lon) => Math.floor(lon / 30);

// Which part of life the Moon lights up, counted as the house it passes
// through when your Sun sign is house 1 ("solar houses").
const HOUSE_TOPIC = {
  1: "general", 2: "career", 3: "general", 4: "wellness",
  5: "love", 6: "wellness", 7: "love", 8: "love",
  9: "general", 10: "career", 11: "general", 12: "wellness",
};
const HOUSE_NAME = {
  1: "self", 2: "resources", 3: "words", 4: "home",
  5: "pleasure", 6: "routine", 7: "partners", 8: "depth",
  9: "distance", 10: "work", 11: "friends", 12: "rest",
};

// small deterministic random numbers, so a day's reading never changes
export function hashString(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, "0");
export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// birth: "YYYY-MM-DD"   now: Date
export function cast(birth, now = new Date()) {
  const [by, bm, bd] = birth.split("-").map(Number);
  const sunLon = sunLongitude(new Date(Date.UTC(by, bm - 1, bd, 12)));
  const sun = signOf(sunLon);

  // the day's sky is read at local noon, so it holds for the whole day
  const noon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const moonLon = moonLongitude(noon);
  const moon = signOf(moonLon);
  const phase = moonPhase(noon);
  const house = ((moon - sun + 12) % 12) + 1;
  const isBirthday = now.getMonth() + 1 === bm && now.getDate() === bd;
  const late = now.getHours() >= 12 || now.getHours() < 4;

  // full moon -> wilder sampling, new moon -> calmer; a late reading is less clear
  let temperature = 0.75 + 0.5 * phase.illumination;
  if (late) temperature += 0.25;

  const key = dateKey(now);
  return {
    date: key,
    sun, sunName: SIGNS[sun], sunLon,
    moon, moonName: SIGNS[moon], moonLon,
    house, houseName: HOUSE_NAME[house],
    phase,
    topic: isBirthday ? "birthday" : HOUSE_TOPIC[house],
    isBirthday,
    late,
    temperature: Math.round(temperature * 100) / 100,
    seed: hashString(birth + "|" + key),
  };
}

// when the Moon next moves into a new sign (to the minute)
export function nextIngress(from = new Date()) {
  const start = signOf(moonLongitude(from));
  let t = from.getTime();
  const hour = 3600000;
  while (signOf(moonLongitude(new Date(t + hour))) === start) t += hour;
  let lo = t, hi = t + hour;
  while (hi - lo > 60000) {
    const mid = (lo + hi) / 2;
    if (signOf(moonLongitude(new Date(mid))) === start) lo = mid;
    else hi = mid;
  }
  return { sign: (start + 1) % 12, time: new Date(hi) };
}

// Planets: Keplerian elements and rates per century (Standish, JPL, valid 1800-2050).
// Gives the geocentric ecliptic longitude, good to about a degree.
const ELEMENTS = {
  mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
            [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  venus:   [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
            [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  earth:   [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
            [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  mars:    [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
            [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
            [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  saturn:  [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
            [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
};

function helio(name, T) {
  const [el, rate] = ELEMENTS[name];
  const [a, e, I, L, varpi, Om] = el.map((v, i) => v + rate[i] * T);
  const w = (varpi - Om) * rad, O = Om * rad, inc = I * rad;
  let M = norm(L - varpi);
  if (M > 180) M -= 360;
  M *= rad;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(inc);
  return [
    (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
  ];
}

export const PLANETS = ["mercury", "venus", "mars", "jupiter", "saturn"];
export const PLANET_GLYPHS = { mercury: "☿", venus: "♀", mars: "♂", jupiter: "♃", saturn: "♄" };

export function planetLongitudes(date) {
  const T = daysSinceJ2000(date) / 36525;
  const [ex, ey] = helio("earth", T);
  const out = {};
  for (const p of PLANETS) {
    const [x, y] = helio(p, T);
    // + precession, so positions match the tropical zodiac of the date
    out[p] = norm(Math.atan2(y - ey, x - ex) / rad + 1.397 * T);
  }
  return out;
}

// The Sun as seen from a place on Earth: altitude above the horizon and compass direction.
export function sunPosition(date, lat, lon) {
  const d = daysSinceJ2000(date);
  const L = sunLongitude(date) * rad;
  const eps = (23.439 - 0.0000004 * d) * rad;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(eps) * Math.sin(L));
  const gmst = norm(280.46061837 + 360.98564736629 * d) * rad;
  const H = gmst + lon * rad - ra;
  const phi = lat * rad;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(phi) - Math.cos(dec) * Math.cos(H) * Math.sin(phi));
  return { alt: alt / rad, az: norm(az / rad) };
}

// sunrise, highest point and sunset for the local day of `date`
export function sunDay(date, lat, lon) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0);
  const path = [];
  let rise = null, set = null, noon = start, maxAlt = -90, prev = null;
  for (let m = 0; m <= 1440; m += 4) {
    const t = new Date(start.getTime() + m * 60000);
    const { alt } = sunPosition(t, lat, lon);
    path.push([t, alt]);
    if (alt > maxAlt) { maxAlt = alt; noon = t; }
    if (prev !== null) {
      if (prev < -0.833 && alt >= -0.833) rise = t;
      if (prev >= -0.833 && alt < -0.833) set = t;
    }
    prev = alt;
  }
  return { rise, noon, set, maxAlt, path };
}

const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
export const compass = (az) => COMPASS[Math.round(az / 45) % 8];
