// The classical natal chart, flat: the Ascendant on the left, the signs running anticlockwise,
// a degree scale, the planets with their degrees and minutes, the houses with their cusps,
// the aspects inside, and an aspect grid. Drawn on a canvas; the same drawing makes the small
// wheel in the chart panel.
import { SIGNS, SIGN_GLYPH, ELEMENT_COLOR, ELEMENT, PLANETS, GLYPH, signOf, norm } from './astro.js';
import { textGlyph } from './textures.js';

const SYM = '"Apple Symbols", "Segoe UI Symbol", "Noto Sans Symbols 2", serif';
const SANS = '"Avenir Next", "Trebuchet MS", system-ui, sans-serif';
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const g = (s) => textGlyph(s);
export const PCOL = { Sun: '#ffc23a', Moon: '#dfe4ff', Mercury: '#e6c49a', Venus: '#ffb3d1', Mars: '#ff7a5c', Jupiter: '#ffb070', Saturn: '#f0d58a', 'North Node': '#b9a2ff', 'South Node': '#7fd8c8', 'Pars Fortuna': '#ffd23f' };
const ASPECT_GLYPH = { conjunction: '☌', sextile: '⚹', square: '□', trine: '△', opposition: '☍' };
const degMin = (lon) => { const d = norm(lon) % 30; let D = Math.floor(d), M = Math.round((d - D) * 60); if (M === 60) { M = 0; D += 1; } return [D, M]; };

/**
 * Draws a chart wheel on a 2D context. o: { cx, cy, R, detail, lit: [names], hover, ghost: { lon, from, label } }
 * Returns the hit targets: [{ name, x, y, r }].
 */
export function drawWheel(x, c, st, o) {
  const { cx, cy, R, detail } = o, lit = o.lit || [];
  const ang = (lon) => Math.PI + (norm(lon - c.asc) * Math.PI) / 180;
  const P = (lon, r) => [cx + r * Math.cos(ang(lon)), cy - r * Math.sin(ang(lon))];
  const line = (lon1, r1, lon2, r2) => { const [a, b] = P(lon1, r1), [d, e] = P(lon2, r2); x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); };
  const text = (t, lon, r, size, color, font = SYM, weight = '') => { const [a, b] = P(lon, r); x.font = `${weight} ${size}px ${font}`; x.fillStyle = color; x.fillText(t, a, b); };
  const r0 = R, r1 = R * 0.85, r3 = detail ? R * 0.53 : R * 0.6, r4 = detail ? R * 0.46 : R * 0.48;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineCap = 'round';
  const hits = [];

  // the face of the chart
  const bg = x.createRadialGradient(cx, cy, r4 * 0.2, cx, cy, r0);
  bg.addColorStop(0, 'rgba(26,18,58,.92)'); bg.addColorStop(1, 'rgba(10,6,28,.92)');
  x.fillStyle = bg; x.beginPath(); x.arc(cx, cy, r0, 0, 7); x.fill();
  // the signs
  for (let s = 0; s < 12; s++) {
    const col = hex(ELEMENT_COLOR[ELEMENT[s % 4]]);
    x.beginPath(); x.arc(cx, cy, r0, -ang(s * 30), -ang(s * 30 + 30), true); x.arc(cx, cy, r1, -ang(s * 30 + 30), -ang(s * 30), false); x.closePath();
    x.fillStyle = `${col}${s % 2 ? '38' : '26'}`; x.fill();
    const on = o.hover === `sign:${s}`;
    text(g(SIGN_GLYPH[s]), s * 30 + 15, (r0 + r1) / 2, R * (detail ? 0.075 : 0.1) * (on ? 1.2 : 1), col);
    if (detail) hits.push({ name: `sign:${s}`, ...xy(P(s * 30 + 15, (r0 + r1) / 2)), r: R * 0.05 });
    x.strokeStyle = 'rgba(230,220,255,.45)'; x.lineWidth = 1; line(s * 30, r0, s * 30, r1);
  }
  x.strokeStyle = 'rgba(230,220,255,.5)'; x.lineWidth = 1.2;
  for (const r of [r0, r1, r3, r4]) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); }
  // the degree scale
  x.strokeStyle = 'rgba(230,220,255,.55)'; x.lineWidth = 0.8;
  for (let d = 0; d < 360; d += detail ? 1 : 5) line(d, r1, d, r1 - R * (d % 10 === 0 ? 0.035 : d % 5 === 0 ? 0.022 : 0.012));

  // the houses
  c.cusps.forEach((lon, i) => {
    const angle = i % 3 === 0;
    x.strokeStyle = angle ? '#ffd36a' : 'rgba(200,190,255,.5)'; x.lineWidth = angle ? 2 : 0.9;
    line(lon, angle ? r0 * (detail ? 1.06 : 1.02) : r1, lon, r4);
    const mid = lon + norm(c.cusps[(i + 1) % 12] - lon) / 2, on = o.hover === `house:${i + 1}` || lit.includes(`house:${i + 1}`);
    text(String(i + 1), mid, (r3 + r4) / 2, R * (detail ? 0.042 : 0.06) * (on ? 1.25 : 1), on ? '#9ff8ff' : 'rgba(225,215,255,.8)', SANS, '700');
    hits.push({ name: `house:${i + 1}`, ...xy(P(mid, (r3 + r4) / 2)), r: R * 0.04 });
    if (detail && !angle) { const [D, M] = degMin(lon); text(g(`${D}°${SIGN_GLYPH[signOf(lon)]}${String(M).padStart(2, '0')}′`), lon, r0 * 1.075, R * 0.032, 'rgba(225,215,255,.75)'); }
  });
  // the angles, named
  for (const [t, lon, k] of [['ASC', c.asc, 'Asc'], ['MC', c.mc, 'MC'], ['DSC', norm(c.asc + 180), 'Desc'], ['IC', norm(c.mc + 180), 'IC']]) {
    const on = lit.includes(k) || o.hover === k, big = k === 'Asc' || k === 'MC';
    if (detail) {
      const [D, M] = degMin(lon), [a, b] = P(lon, r0 * 1.13);
      x.font = `800 ${R * (big ? 0.042 : 0.032)}px ${SANS}`; x.fillStyle = on ? '#9ff8ff' : '#ffd36a'; x.fillText(t, a, b - R * 0.024);
      x.font = `${R * 0.032}px ${SYM}`; x.fillText(g(`${D}°${SIGN_GLYPH[signOf(lon)]}${String(M).padStart(2, '0')}′`), a, b + R * 0.022);
      hits.push({ name: k, x: a, y: b, r: R * 0.05 });
    } else if (big) text(t === 'ASC' ? 'AC' : 'MC', lon, r0 * 1.0 + 1, R * 0.07, '#ffd36a', SANS, '800');
  }

  // the aspects (applying solid, separating dashed)
  for (const a of st.aspects) {
    if (a.name === 'conjunction') continue;
    const on = lit.includes(a.a) && lit.includes(a.b);
    x.strokeStyle = hex(a.color) + (on ? 'ff' : a.applying ? 'cc' : '80'); x.lineWidth = (on ? 2.6 : a.exact ? 2 : 1.2) * (detail ? 1.2 : 1);
    x.setLineDash(a.applying ? [] : [5, 4]);
    line(c.objects[a.a].lon, r4, c.objects[a.b].lon, r4);
    if (detail && on) { const [p1, q1] = P(c.objects[a.a].lon, r4), [p2, q2] = P(c.objects[a.b].lon, r4); x.setLineDash([]); x.fillStyle = 'rgba(10,6,28,.9)'; x.beginPath(); x.arc((p1 + p2) / 2, (q1 + q2) / 2, R * 0.03, 0, 7); x.fill(); x.font = `${R * 0.04}px ${SYM}`; x.fillStyle = hex(a.color); x.fillText(g(ASPECT_GLYPH[a.name]), (p1 + p2) / 2, (q1 + q2) / 2); }
  }
  x.setLineDash([]);

  // the planets: spread so they don't overlap, each with a tick where it really stands
  const names = detail ? [...PLANETS, 'North Node', 'South Node', 'Pars Fortuna'] : [...PLANETS, 'North Node', 'Pars Fortuna'];
  const pts = names.map((p) => ({ p, lon: norm(c.objects[p].lon), at: norm(c.objects[p].lon) })).sort((a, b) => a.lon - b.lon);
  const gap = detail ? 7 : 9;
  for (let it = 0; it < 40; it++) for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], d = norm(b.at - a.at); if (d < gap) { a.at -= (gap - d) / 2; b.at += (gap - d) / 2; } }
  const rg = detail ? R * 0.77 : (r1 + r3) / 2;
  for (const q of pts) {
    const on = lit.includes(q.p) || o.hover === q.p, col = PCOL[q.p], retro = PLANETS.includes(q.p) && c.objects[q.p].isRetrograde;
    x.strokeStyle = col; x.lineWidth = 1.4; line(q.lon, r1, q.lon, r1 - R * 0.045);
    x.strokeStyle = 'rgba(230,220,255,.25)'; x.lineWidth = 0.8; line(q.lon, r1 - R * 0.045, q.at, rg + R * 0.045);
    if (on) { const [a, b] = P(q.at, rg); const glow = x.createRadialGradient(a, b, 0, a, b, R * 0.07); glow.addColorStop(0, 'rgba(159,248,255,.55)'); glow.addColorStop(1, 'rgba(159,248,255,0)'); x.fillStyle = glow; x.beginPath(); x.arc(a, b, R * 0.07, 0, 7); x.fill(); }
    text(g(GLYPH[q.p]), q.at, rg, R * (detail ? 0.068 : 0.1) * (on ? 1.15 : 1), col);
    if (detail) {
      const [D, M] = degMin(q.lon);
      text(`${D}°`, q.at, R * 0.685, R * 0.036, '#ece6fb', SANS, '700');
      text(g(SIGN_GLYPH[signOf(q.lon)]), q.at, R * 0.635, R * 0.04, hex(ELEMENT_COLOR[ELEMENT[signOf(q.lon) % 4]]));
      text(`${String(M).padStart(2, '0')}′`, q.at, R * 0.588, R * 0.03, 'rgba(225,215,255,.8)', SANS);
      if (retro) text('℞', q.at, R * 0.555, R * 0.03, '#ffb0d0', SANS, '700');
    } else if (retro) { const [a, b] = P(q.at, rg); x.font = `700 ${R * 0.05}px ${SANS}`; x.fillStyle = '#ffb0d0'; x.fillText('℞', a + R * 0.06, b + R * 0.05); }
    hits.push({ name: q.p, ...xy(P(q.at, rg)), r: R * (detail ? 0.05 : 0.07) });
  }

  // what might have been: a ghost on the rim
  if (o.ghost && o.ghost.lon !== undefined) {
    const gh = o.ghost, from = gh.from !== undefined ? gh.from : gh.lon, span = ((((gh.lon - from) % 360) + 540) % 360) - 180;
    x.strokeStyle = '#9ff8ff'; x.lineWidth = 2.5; x.setLineDash([4, 5]);
    x.beginPath(); const steps = 40; for (let i = 0; i <= steps; i++) { const [a, b] = P(from + (span * i) / steps, r1 + R * 0.02); if (i) x.lineTo(a, b); else x.moveTo(a, b); } x.stroke();
    x.setLineDash([]); line(gh.lon, r0 * 1.02, gh.lon, r4);
    const [a, b] = P(gh.lon, r0 * (detail ? 1.2 : 1.06)); x.font = `700 ${R * (detail ? 0.034 : 0.05)}px ${SANS}`; x.fillStyle = '#9ff8ff'; x.fillText(gh.label, a, b);
  }
  return hits;
}
function xy([x, y]) { return { x, y }; }

/** the aspect grid: a triangle of the seven planets */
function drawGrid(x, st, left, top, cell, lit) {
  const n = PLANETS.length;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      const X = left + j * cell, Y = top + i * cell;
      x.strokeStyle = 'rgba(190,170,255,.3)'; x.lineWidth = 1; x.strokeRect(X, Y, cell, cell);
      if (i === j) { x.fillStyle = 'rgba(159,248,255,.08)'; x.fillRect(X, Y, cell, cell); x.font = `${cell * 0.6}px ${SYM}`; x.fillStyle = PCOL[PLANETS[i]]; x.fillText(g(GLYPH[PLANETS[i]]), X + cell / 2, Y + cell / 2); continue; }
      const a = st.aspects.find((q) => (q.a === PLANETS[j] && q.b === PLANETS[i]) || (q.a === PLANETS[i] && q.b === PLANETS[j]));
      if (!a) continue;
      const on = lit.includes(a.a) && lit.includes(a.b);
      if (on) { x.fillStyle = 'rgba(159,248,255,.18)'; x.fillRect(X, Y, cell, cell); }
      x.font = `${cell * 0.5}px ${SYM}`; x.fillStyle = hex(a.color); x.fillText(g(ASPECT_GLYPH[a.name]), X + cell / 2, Y + cell * 0.4);
      x.font = `${cell * 0.24}px ${SANS}`; x.fillStyle = 'rgba(225,215,255,.8)'; x.fillText(`${Math.floor(a.off)}°${a.applying ? 'A' : 'S'}`, X + cell / 2, Y + cell * 0.8);
    }
  }
}

/** the full-screen 2D view */
export class Chart2D {
  constructor(canvas, { onPick }) {
    Object.assign(this, { canvas, onPick });
    this.lit = []; this.hover = null; this.ghost = null; this.hits = [];
    canvas.addEventListener('pointermove', (e) => { const h = this.hitAt(e); const n = h ? h.name : null; if (n !== this.hover) { this.hover = n; canvas.style.cursor = n ? 'pointer' : 'default'; this.draw(); } });
    canvas.addEventListener('click', (e) => { const h = this.hitAt(e); if (h) this.onPick(h.name); });
    addEventListener('resize', () => this.draw());
  }
  hitAt(e) {
    const b = this.canvas.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
    const h = this.hits.map((q) => ({ ...q, d: Math.hypot(q.x - mx, q.y - my) })).filter((q) => q.d < q.r).sort((a, b2) => a.d - b2.d)[0];
    return h || null;
  }
  set(c, st, header) { this.c = c; this.st = st; this.header = header; this.draw(); }
  highlight(names) { this.lit = names; this.draw(); }
  setGhost(gh, ms) { this.ghost = gh; clearTimeout(this.gt); if (gh) this.gt = setTimeout(() => { this.ghost = null; this.draw(); }, ms); this.draw(); }
  draw() {
    if (!this.on || !this.c) return;
    const cv = this.canvas, W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    // the room the panel leaves
    const panel = document.getElementById('panel'), pr = panel && !panel.classList.contains('closed') && W > 900 ? panel.getBoundingClientRect().width + 24 : 0;
    const top = 64, bottom = W > 760 ? 112 : 170, availW = W - pr, availH = H - top - bottom;
    const R = Math.max(80, Math.min(availW / 2 - 70, availH / 2 - 44)), cx = availW / 2, cy = top + availH / 2;
    this.hits = drawWheel(x, this.c, this.st, { cx, cy, R, detail: true, lit: this.lit, hover: this.hover, ghost: this.ghost });
    // a box beside the circle: is it clear of the chart and its labels?
    const clear = (l, t, w, h) => { const nx = Math.max(l, Math.min(cx, l + w)), ny = Math.max(t, Math.min(cy, t + h)); return l >= 8 && t >= 60 && l + w <= availW - 8 && t + h <= H - bottom && Math.hypot(nx - cx, ny - cy) > R * 1.24; };
    // the header: who, when, where, how – in the top left corner
    let gy = top + 16;
    if (this.header) {
      const lines = this.header.split(' · ').reduce((acc, part) => { const last = acc[acc.length - 1]; if (last && (last + ' · ' + part).length < 34) acc[acc.length - 1] = `${last} · ${part}`; else acc.push(part); return acc; }, []);
      x.font = `600 12px ${SANS}`; const w = Math.max(...lines.map((l) => x.measureText(l).width)), h = lines.length * 16;
      if (clear(18, gy, w, h)) { x.textAlign = 'left'; x.fillStyle = 'rgba(225,215,255,.78)'; lines.forEach((l, i) => x.fillText(l, 18, gy + 8 + i * 16)); gy += h + 14; }
    }
    // the aspect grid, in whichever corner has room
    const cell = 22, gw = cell * 7;
    for (const [l, t] of [[18, gy], [availW - gw - 18, top + 16], [18, H - bottom - gw - 130], [availW - gw - 18, H - bottom - gw - 10]]) {
      if (clear(l, t, gw, gw)) { drawGrid(x, this.st, l, t, cell, this.lit); break; }
    }
  }
  show(on) { this.on = on; this.canvas.hidden = !on; if (on) this.draw(); }
}
export { SIGNS };
