// The astrology: the shared Dart engine (astro_engine.js, compiled from ../astro_engine –
// the same numbers as the Flutter app) and what the commentator needs to know about a chart.
// Traditional astrology as the app has it: Sun to Saturn, the nodes, Pars Fortuna,
// Alcabitus houses.

export const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
export const SIGN_GLYPH = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
export const ELEMENT = ['fire', 'earth', 'air', 'water'];
export const ELEMENT_COLOR = { fire: 0xff6a3d, earth: 0x6fcf6a, air: 0xffd84a, water: 0x4aa8ff };
export const signOf = (lon) => Math.floor(norm(lon) / 30);
export const elementOf = (sign) => ELEMENT[sign % 4];

export const PLANETS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
export const POINTS = ['North Node', 'South Node', 'Pars Fortuna'];
export const GLYPH = { Sun: '☉', Moon: '☽', Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃', Saturn: '♄', 'North Node': '☊', 'South Node': '☋', 'Pars Fortuna': '⊗', Asc: 'AC', MC: 'MC', Desc: 'DC', IC: 'IC' };

// traditional rulerships, exaltations
const RULER = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
const EXALT = { Sun: 0, Moon: 1, Mercury: 5, Venus: 11, Mars: 9, Jupiter: 3, Saturn: 6 };
export const rulerOf = (sign) => RULER[sign];

export function dignity(planet, lon) {
  if (!PLANETS.includes(planet)) return null;
  const s = signOf(lon);
  if (RULER[s] === planet) return 'domicile';
  if (EXALT[planet] === s) return 'exaltation';
  if (RULER[(s + 6) % 12] === planet) return 'detriment';
  if (EXALT[planet] === (s + 6) % 12) return 'fall';
  return null;
}

export const HOUSE_TOPIC = [
  '', 'self, body and first impressions', 'money and possessions', 'siblings, short trips and chatter',
  'home, family and roots', 'pleasure, romance and children', 'work, chores and health',
  'partners and open enemies', 'shared money, debts and death', 'long journeys, faith and big ideas',
  'career and reputation', 'friends, hopes and allies', 'secrets, solitude and hidden enemies',
];
export const HOUSE_SHORT = ['', 'the self', 'money', 'siblings', 'home', 'romance', 'work', 'partners', 'debts', 'travel', 'career', 'friends', 'secrets'];

export function norm(d) { const r = d % 360; return r < 0 ? r + 360 : r; }
export const sep = (a, b) => { const d = Math.abs(norm(a) - norm(b)); return d > 180 ? 360 - d : d; };

/** house number (1..12) of an ecliptic longitude, for 12 cusp longitudes */
export function houseOf(lon, cusps) {
  for (let i = 0; i < 12; i++) {
    const a = cusps[i], b = cusps[(i + 1) % 12];
    if (norm(lon - a) < norm(b - a)) return i + 1;
  }
  return 1;
}

const ASPECTS = [
  { name: 'conjunction', angle: 0, orb: 8, color: 0xffe066 },
  { name: 'opposition', angle: 180, orb: 8, color: 0xff4d5e },
  { name: 'square', angle: 90, orb: 8, color: 0xff4d5e },
  { name: 'trine', angle: 120, orb: 8, color: 0x4d8dff },
  { name: 'sextile', angle: 60, orb: 6, color: 0x7fe0ff },
];

export function aspects(chart) {
  const out = [];
  for (let i = 0; i < PLANETS.length; i++) {
    for (let j = i + 1; j < PLANETS.length; j++) {
      const a = PLANETS[i], b = PLANETS[j], d = sep(chart.objects[a].lon, chart.objects[b].lon);
      for (const asp of ASPECTS) {
        const off = Math.abs(d - asp.angle);
        if (off <= asp.orb) { out.push({ a, b, ...asp, off }); break; }
      }
    }
  }
  return out.sort((x, y) => x.off - y.off);
}

// ---- the engine

function engine() {
  if (typeof globalThis.astroChart !== 'function') throw new Error('astro_engine.js is not loaded');
  return globalThis;
}

/** the full chart for a moment (UTC ms) and a place, with a few things worked out */
export function chartAt(ms, lat, lon) {
  const c = JSON.parse(engine().astroChart(ms, lat, lon));
  c.ms = ms; c.lat = lat; c.lon = lon;
  c.cusps = c.houses.map((h) => h.lon);
  c.asc = c.angles.Asc.lon; c.mc = c.angles.MC.lon;
  c.ramc = c.sky.ramc; c.eps = c.sky.obliquity;
  c.houseOf = {};
  for (const n of [...PLANETS, ...POINTS]) c.houseOf[n] = houseOf(c.objects[n].lon, c.cusps);
  c.aspects = aspects(c);
  return c;
}

/** just the cusps (cheap): { cusps, ramc, obliquity } */
export function housesAt(ms, lat, lon) { return JSON.parse(engine().astroHouses(ms, lat, lon)); }

// ---- the sky: where things are seen

const RAD = Math.PI / 180;
export function eclToEq(lam, beta, eps) {
  const l = lam * RAD, b = beta * RAD, e = eps * RAD;
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  return { ra: norm(ra / RAD), dec: dec / RAD };
}
/** altitude (degrees) of an ecliptic point, seen from lat with local sidereal time ramc */
export function altitudeOf(lam, beta, chart) {
  const { ra, dec } = eclToEq(lam, beta, chart.eps);
  const H = (chart.ramc - ra) * RAD, d = dec * RAD, p = chart.lat * RAD;
  return Math.asin(Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H)) / RAD;
}

export function fmtDeg(lon) {
  const s = signOf(lon), d = norm(lon) - s * 30;
  return `${Math.floor(d)}° ${SIGNS[s]}`;
}
export const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
