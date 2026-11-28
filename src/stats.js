// The numbers an astrologer looks at, from the engine's chart: essential dignities
// (Egyptian terms, Dorothean triplicities, Chaldean faces, scored as Lilly scores them),
// accidental conditions, aspects applying or separating, the balance of elements and
// modes, the Moon (phase, light, void of course) and the planetary day and hour.
import { PLANETS, SIGNS, signOf, norm, sep, rulerOf, chartAt } from './astro.js';

export const SCHEME = 'Egyptian terms · Dorothean triplicities (all three lords +3) · Chaldean faces · scores after Lilly';

// [planet, end degree] for each sign
export const TERMS = [
  [['Jupiter', 6], ['Venus', 12], ['Mercury', 20], ['Mars', 25], ['Saturn', 30]],
  [['Venus', 8], ['Mercury', 14], ['Jupiter', 22], ['Saturn', 27], ['Mars', 30]],
  [['Mercury', 6], ['Jupiter', 12], ['Venus', 17], ['Mars', 24], ['Saturn', 30]],
  [['Mars', 7], ['Venus', 13], ['Mercury', 19], ['Jupiter', 26], ['Saturn', 30]],
  [['Jupiter', 6], ['Venus', 11], ['Saturn', 18], ['Mercury', 24], ['Mars', 30]],
  [['Mercury', 7], ['Venus', 17], ['Jupiter', 21], ['Mars', 28], ['Saturn', 30]],
  [['Saturn', 6], ['Mercury', 14], ['Jupiter', 21], ['Venus', 28], ['Mars', 30]],
  [['Mars', 7], ['Venus', 11], ['Mercury', 19], ['Jupiter', 24], ['Saturn', 30]],
  [['Jupiter', 12], ['Venus', 17], ['Mercury', 21], ['Saturn', 26], ['Mars', 30]],
  [['Mercury', 7], ['Jupiter', 14], ['Venus', 22], ['Saturn', 26], ['Mars', 30]],
  [['Mercury', 7], ['Venus', 13], ['Jupiter', 20], ['Mars', 25], ['Saturn', 30]],
  [['Venus', 12], ['Jupiter', 16], ['Mercury', 19], ['Mars', 28], ['Saturn', 30]],
];
// fire, earth, air, water: [by day, by night, participating]
export const TRIPLICITY = [['Sun', 'Jupiter', 'Saturn'], ['Venus', 'Moon', 'Mars'], ['Saturn', 'Mercury', 'Jupiter'], ['Venus', 'Mars', 'Moon']];
export const CHALDEAN = ['Saturn', 'Jupiter', 'Mars', 'Sun', 'Venus', 'Mercury', 'Moon'];
const EXALT = { Sun: 0, Moon: 1, Mercury: 5, Venus: 11, Mars: 9, Jupiter: 3, Saturn: 6 };
// mean daily motion (Lilly), to call a planet fast or slow
export const MEAN_SPEED = { Sun: 59 / 60, Moon: 13 + 11 / 60, Mercury: 59 / 60, Venus: 59 / 60, Mars: 31 / 60, Jupiter: 5 / 60, Saturn: 2 / 60 };
export const MODES = ['cardinal', 'fixed', 'mutable'];

export const termOf = (lon) => { const s = signOf(lon), d = norm(lon) - s * 30; return TERMS[s].find(([, end]) => d < end)[0]; };
// faces run in Chaldean order from Mars at 0° Aries
export const faceOf = (lon) => CHALDEAN[(Math.floor(norm(lon) / 10) + 2) % 7];

export function essential(p, lon, diurnal) {
  const s = signOf(lon), trip = TRIPLICITY[s % 4], tripLord = trip[diurnal ? 0 : 1];
  const r = {
    sign: s, ruler: rulerOf(s), exaltLord: Object.keys(EXALT).find((k) => EXALT[k] === s) || null, trip, tripLord, term: termOf(lon), face: faceOf(lon),
    domicile: rulerOf(s) === p, exaltation: EXALT[p] === s, triplicity: trip.includes(p), inTerm: termOf(lon) === p, inFace: faceOf(lon) === p,
    detriment: rulerOf((s + 6) % 12) === p, fall: EXALT[p] === (s + 6) % 12,
  };
  r.peregrine = !(r.domicile || r.exaltation || r.triplicity || r.inTerm || r.inFace);
  r.score = (r.domicile ? 5 : 0) + (r.exaltation ? 4 : 0) + (r.triplicity ? 3 : 0) + (r.inTerm ? 2 : 0) + (r.inFace ? 1 : 0) - (r.detriment ? 5 : 0) - (r.fall ? 4 : 0) - (r.peregrine ? 5 : 0);
  r.tags = [r.domicile && 'domicile', r.exaltation && 'exalted', r.triplicity && 'triplicity', r.inTerm && 'term', r.inFace && 'face', r.detriment && 'detriment', r.fall && 'fall', r.peregrine && 'peregrine'].filter(Boolean);
  return r;
}

export function accidental(c, p) {
  const o = c.objects[p], h = c.houseOf[p];
  const kind = [1, 4, 7, 10].includes(h) ? 'angular' : [2, 5, 8, 11].includes(h) ? 'succedent' : 'cadent';
  const speed = Math.abs(o.lonspeed), mean = MEAN_SPEED[p];
  const pace = o.isStationary ? 'stationary' : speed > mean * 1.05 ? 'fast' : speed < mean * 0.95 ? 'slow' : 'average';
  let solar = null, side = null;
  if (p !== 'Sun') {
    const g = sep(o.lon, c.objects.Sun.lon);
    solar = g < 17 / 60 ? 'cazimi' : g < 8.5 ? 'combust' : g < 17 ? 'under the beams' : null;
    side = norm(c.objects.Sun.lon - o.lon) < 180 ? 'oriental' : 'occidental';
  }
  return { house: h, kind, pace, speed: o.lonspeed, retro: o.isRetrograde, solar, side };
}

/** the chart's aspects, each marked applying or separating (from the engine's speeds) */
export function aspectsWithMotion(c) {
  const dt = 0.02; // days
  return c.aspects.map((a) => {
    const A = c.objects[a.a], B = c.objects[a.b];
    const later = Math.abs(sep(A.lon + A.lonspeed * dt, B.lon + B.lonspeed * dt) - a.angle);
    return { ...a, applying: later < a.off, exact: a.off < 1 / 6 };
  });
}

export function balance(c) {
  const el = [0, 0, 0, 0], md = [0, 0, 0], who = { el: [[], [], [], []], md: [[], [], []] };
  const add = (name, lon, w) => { const s = signOf(lon); el[s % 4] += w; md[s % 3] += w; who.el[s % 4].push(name); who.md[s % 3].push(name); };
  for (const p of PLANETS) add(p, c.objects[p].lon, p === 'Sun' || p === 'Moon' ? 2 : 1);
  add('Asc', c.asc, 2);
  const above = PLANETS.filter((p) => c.houseOf[p] >= 7), east = PLANETS.filter((p) => [10, 11, 12, 1, 2, 3].includes(c.houseOf[p]));
  return { el, md, who, above, below: PLANETS.filter((p) => !above.includes(p)), east, west: PLANETS.filter((p) => !east.includes(p)) };
}

export function moonLight(c) {
  const e = norm(c.objects.Moon.lon - c.objects.Sun.lon);
  const lit = (1 - Math.cos(e * Math.PI / 180)) / 2;
  const names = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'];
  return { elongation: e, lit, waxing: e < 180, phase: names[Math.floor(norm(e + 22.5) / 45) % 8] };
}

const ASPECT_ANGLES = [[0, 'conjunction'], [60, 'sextile'], [90, 'square'], [120, 'trine'], [180, 'opposition']];
const angDiff = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;

/** void of course: does the Moon perfect a Ptolemaic aspect before it leaves its sign? Stepped with the engine. */
export function voidOfCourse(c) {
  const H = 3600000, s0 = signOf(c.objects.Moon.lon);
  // f > 0 before, < 0 after: signed distance to each exact aspect
  const dist = (ch) => {
    const out = {};
    for (const p of PLANETS) {
      if (p === 'Moon') continue;
      const d = norm(ch.objects.Moon.lon - ch.objects[p].lon);
      for (const [ang, name] of ASPECT_ANGLES) for (const t of ang === 0 || ang === 180 ? [ang] : [ang, 360 - ang]) out[`${p}|${name}|${t}`] = angDiff(d, t);
    }
    return out;
  };
  let prev = c, prevD = dist(c), ingress = null, next = null;
  for (let h = 1; h <= 80 && !ingress; h++) {
    const ch = chartAt(c.ms + h * H, c.lat, c.lon), d = dist(ch);
    if (!next) {
      // (the first aspect to perfect in this hour, pinned to the minute)
      const hits = Object.keys(d).filter((k) => Math.abs(prevD[k]) < 20 && prevD[k] > 0 && d[k] <= 0).map((k) => {
        let lo = prev.ms, hi = ch.ms;
        while (hi - lo > 60000) { const m = (lo + hi) / 2; if (dist(chartAt(m, c.lat, c.lon))[k] > 0) lo = m; else hi = m; }
        const [p, name] = k.split('|'); return { planet: p, aspect: name, ms: hi };
      }).sort((a, b) => a.ms - b.ms);
      if (hits.length) next = hits[0];
    }
    if (signOf(ch.objects.Moon.lon) !== s0) {
      let lo = prev.ms, hi = ch.ms;
      while (hi - lo > 60000) { const m = (lo + hi) / 2; if (signOf(chartAt(m, c.lat, c.lon).objects.Moon.lon) === s0) lo = m; else hi = m; }
      ingress = { ms: hi, sign: signOf(ch.objects.Moon.lon) };
      if (next && next.ms > hi) next = null; // (perfected only after the ingress: too late)
    }
    prev = ch; prevD = d;
  }
  return { void: !!ingress && !next, next, ingress };
}

const WEEK = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
/** the planetary day and hour, from the engine's own day/night flips; offsetMin: local clock */
export function planetaryHour(c, offsetMin) {
  const diurnal = (ms) => chartAt(ms, c.lat, c.lon).general.isDiurnal;
  const now = c.general.isDiurnal, STEP = 10 * 60000;
  const find = (dir) => {
    let a = c.ms;
    for (let k = 1; k <= 26 * 6; k++) {
      const b = c.ms + dir * k * STEP;
      if (diurnal(b) !== now) { let lo = a, hi = b; while (Math.abs(hi - lo) > 30000) { const m = (lo + hi) / 2; if (diurnal(m) === now) lo = m; else hi = m; } return (lo + hi) / 2; }
      a = b;
    }
    return null;
  };
  const start = find(-1), end = find(1);
  if (start === null || end === null) return null;
  const len = (end - start) / 12, i = Math.min(11, Math.floor((c.ms - start) / len));
  // the planetary day begins at sunrise: by night it is the day whose sunrise came before this sunset
  // (a sunset falls on the same local day as the sunrise before it)
  const weekday = new Date(start + offsetMin * 60000).getUTCDay();
  const dayLord = WEEK[weekday];
  const hourLord = CHALDEAN[(CHALDEAN.indexOf(dayLord) + (now ? i : 12 + i)) % 7];
  return { dayLord, hourLord, hour: (now ? i : 12 + i) + 1, diurnal: now, start, end, len };
}

/** the lord of each house and where it sits */
export function houseLords(c) {
  return c.cusps.map((lon, i) => { const r = rulerOf(signOf(lon)); return { house: i + 1, lon, sign: signOf(lon), size: norm(c.cusps[(i + 1) % 12] - lon), lord: r, lordIn: c.houseOf[r] }; });
}

export function starHits(c, orb = 1.5) {
  const pts = [...PLANETS.map((p) => [p, c.objects[p].lon]), ['Asc', c.asc], ['MC', c.mc]], out = [];
  for (const [name, st] of Object.entries(c.fixedStars)) for (const [p, lon] of pts) { const d = sep(lon, st.lon); if (d <= orb) out.push({ star: name, point: p, orb: d, mag: st.mag }); }
  return out.sort((a, b) => a.orb - b.orb);
}

export function sectInfo(c) {
  const d = c.general.isDiurnal;
  return { diurnal: d, light: d ? 'Sun' : 'Moon', benefic: d ? 'Jupiter' : 'Venus', malefic: d ? 'Saturn' : 'Mars', contrary: d ? 'Mars' : 'Saturn' };
}

/** everything, for the panel */
export function allStats(c, offsetMin, heavy = true) {
  const diurnal = c.general.isDiurnal;
  const planets = PLANETS.map((p) => ({ p, lon: c.objects[p].lon, ess: essential(p, c.objects[p].lon, diurnal), acc: accidental(c, p) }));
  return {
    planets, aspects: aspectsWithMotion(c), balance: balance(c), moon: moonLight(c), lords: houseLords(c), stars: starHits(c), sect: sectInfo(c),
    chartRuler: rulerOf(signOf(c.asc)),
    voc: heavy ? voidOfCourse(c) : null, hour: heavy ? (planetaryHour(c, offsetMin) || { none: true }) : null,
  };
}
export { SIGNS };
