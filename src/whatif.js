// "If you had been born 20 minutes earlier…": the nearest moment, or place, at which
// something in the chart actually changes – searched outward from the chart and pinned
// down by bisection, then checked against a full chart from the engine, so the
// commentator only ever says what the engine produces.
import { chartAt, housesAt, houseOf, signOf, PLANETS, norm, sep } from './astro.js';

const KM_PER_DEG = 111.32;

// the things that may flip, as keys → values, for a chart-like { cusps, lon(planet) }
function stateOf(cusps, lonOf, withPlanets = true) {
  const s = { asc: signOf(cusps[0]), mc: signOf(cusps[9]) };
  for (let k = 1; k < 12; k++) if (k !== 9) s[`cusp${k + 1}`] = signOf(cusps[k]);
  if (withPlanets) for (const p of PLANETS) s[`house:${p}`] = houseOf(lonOf(p), cusps);
  return s;
}

// walk outward from 0 by `step` up to `max` in direction `dir`; for every key whose value
// changes, bisect to `eps`. f(delta) → state.
function firstFlips(f, dir, step, max, eps) {
  const base = f(0), found = {};
  let prev = 0, prevS = base;
  for (let d = step; d <= max && Object.keys(found).length < Object.keys(base).length; d += step) {
    const s = f(dir * d);
    for (const k of Object.keys(base)) {
      if (found[k] || s[k] === prevS[k]) continue;
      let lo = prev, hi = d;
      while (hi - lo > eps) { const m = (lo + hi) / 2; if (f(dir * m)[k] === prevS[k]) lo = m; else hi = m; }
      found[k] = { delta: dir * hi, from: base[k], to: f(dir * hi)[k] };
    }
    prev = d; prevS = s;
  }
  return found;
}

function describe(key, flip, base, alt, kind) {
  const r = { kind, delta: flip.delta, key, from: flip.from, to: flip.to, alt };
  if (key === 'asc') return { ...r, what: 'asc', ghostLon: alt.asc };
  if (key === 'mc') return { ...r, what: 'mc', ghostLon: alt.mc };
  if (key.startsWith('cusp')) { const n = +key.slice(4); return { ...r, what: 'cusp', cusp: n, ghostLon: alt.cusps[n - 1] }; }
  if (key.startsWith('house:')) {
    const p = key.slice(6), pl = alt.objects[p].lon;
    // (the ghost: the cusp that moved over the planet)
    const cusp = alt.cusps.reduce((best, c) => (sep(c, pl) < sep(best, pl) ? c : best), alt.cusps[0]);
    return { ...r, what: 'house', planet: p, to: alt.houseOf[p], ghostLon: cusp };
  }
  return r;
}

// verify against the engine's own full chart for the alternative
function confirmed(w, base) {
  const a = w.alt;
  switch (w.what) {
    case 'asc': return signOf(a.asc) === w.to && signOf(base.asc) === w.from;
    case 'mc': return signOf(a.mc) === w.to && signOf(base.mc) === w.from;
    case 'cusp': return signOf(a.cusps[w.cusp - 1]) === w.to && signOf(base.cusps[w.cusp - 1]) === w.from;
    case 'house': return a.houseOf[w.planet] !== base.houseOf[w.planet] && a.houseOf[w.planet] === w.to;
    case 'sun': return signOf(a.objects.Sun.lon) === w.to;
    case 'moon': return signOf(a.objects.Moon.lon) === w.to;
    case 'sect': return a.general.isDiurnal === w.to;
    case 'retro': return a.objects[w.planet].isRetrograde === w.to;
    default: return false;
  }
}

/** everything nearby in time (born earlier/later): a list of what-ifs */
export function timeWhatIfs(base) {
  const { ms, lat, lon } = base, MIN = 60000, out = [];
  const lonOf = (dtMin) => (p) => base.objects[p].lon + base.objects[p].lonspeed * dtMin / 1440;
  const f = (dt) => stateOf(housesAt(ms + dt * MIN, lat, lon).cusps, lonOf(dt));
  const b0 = f(0);
  for (const dir of [-1, 1]) {
    const flips = firstFlips(f, dir, 2, 12 * 60, 1 / 6);
    for (const [k, fl] of Object.entries(flips)) {
      if (b0[k] !== fl.from) continue;
      const alt = chartAt(ms + fl.delta * MIN, lat, lon);
      out.push(describe(k, fl, base, alt, 'time'));
    }
    // the big ones: whole charts, coarser
    const full = (dt) => { const c = chartAt(ms + dt * MIN, lat, lon); return { sun: signOf(c.objects.Sun.lon), moon: signOf(c.objects.Moon.lon), sect: c.general.isDiurnal, ...Object.fromEntries(['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].map((p) => [`retro:${p}`, c.objects[p].isRetrograde])) }; };
    const hours = firstFlips((dt) => { const s = full(dt); return { moon: s.moon, sect: s.sect }; }, dir, 30, 4 * 1440, 1);
    const days = firstFlips((dt) => { const s = full(dt); const { moon, sect, ...rest } = s; return rest; }, dir, 1440, 120 * 1440, 30);
    for (const [k, fl] of Object.entries({ ...hours, ...days })) {
      const alt = chartAt(ms + fl.delta * MIN, lat, lon);
      if (k.startsWith('retro:')) out.push({ kind: 'time', delta: fl.delta, key: k, what: 'retro', planet: k.slice(6), from: fl.from, to: fl.to, alt });
      else out.push({ kind: 'time', delta: fl.delta, key: k, what: k, from: fl.from, to: fl.to, alt, ghostLon: k === 'sun' ? alt.objects.Sun.lon : k === 'moon' ? alt.objects.Moon.lon : undefined });
    }
  }
  return out.filter((w) => confirmed(w, base)).sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
}

/** everything nearby in space: east/west (km), north/south (km) */
export function placeWhatIfs(base) {
  const { ms, lat, lon } = base, out = [];
  const lonOf = (p) => base.objects[p].lon;
  const cosLat = Math.max(0.05, Math.cos(lat * Math.PI / 180));
  const east = (km) => stateOf(housesAt(ms, lat, lon + km / (KM_PER_DEG * cosLat)).cusps, lonOf);
  const north = (km) => { const l2 = Math.max(-66, Math.min(66, lat + km / KM_PER_DEG)); return stateOf(housesAt(ms, l2, lon).cusps, lonOf); };
  for (const [axis, f, max] of [['east', east, 3000], ['north', north, 2500]]) {
    const b0 = f(0);
    for (const dir of [-1, 1]) {
      const flips = firstFlips(f, dir, 2, max, 0.05);
      for (const [k, fl] of Object.entries(flips)) {
        if (b0[k] !== fl.from) continue;
        const alt = axis === 'east'
          ? chartAt(ms, lat, norm(lon + fl.delta / (KM_PER_DEG * cosLat) + 180) - 180)
          : chartAt(ms, Math.max(-66, Math.min(66, lat + fl.delta / KM_PER_DEG)), lon);
        out.push({ ...describe(k, fl, base, alt, 'place'), axis });
      }
    }
  }
  return out.filter((w) => confirmed(w, base)).sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
}

/** both, in a form the commentator can pick from */
export function whatIfs(base) {
  return { time: timeWhatIfs(base), place: placeWhatIfs(base) };
}
