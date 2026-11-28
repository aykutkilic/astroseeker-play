// The chart panel: a classic wheel, and tabs of numbers – planets with their dignities,
// aspects applying or separating, houses and their lords, the balance of the chart,
// the Moon and the planetary hour.
import { SIGNS, SIGN_GLYPH, ELEMENT_COLOR, ELEMENT, PLANETS, GLYPH, signOf, norm, ordinal, HOUSE_SHORT } from './astro.js';
import { SCHEME, MODES } from './stats.js';
import { textGlyph } from './textures.js';
import { drawWheel } from './chart2d.js';

const ASPECT_GLYPH = { conjunction: '☌', sextile: '⚹', square: '□', trine: '△', opposition: '☍' };
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const g = (s) => textGlyph(s);
export const dms = (lon) => { const s = signOf(lon), d = norm(lon) - s * 30; let m = Math.round((d % 1) * 60), D = Math.floor(d); if (m === 60) { m = 0; D += 1; } return `${D}°${String(m).padStart(2, '0')}′`; };
const orbTxt = (o) => `${Math.floor(o)}°${String(Math.round((o % 1) * 60) % 60).padStart(2, '0')}′`;
const signTag = (lon) => `<span class="sg" style="color:${hex(ELEMENT_COLOR[ELEMENT[signOf(lon) % 4]])}">${g(SIGN_GLYPH[signOf(lon)])}</span>`;
const TABS = [['wheel', 'Wheel'], ['planets', 'Planets'], ['aspects', 'Aspects'], ['houses', 'Houses'], ['balance', 'Balance'], ['moon', 'Moon & time']];

export class ChartPanel {
  constructor(root, { onPick, timeFmt }) {
    Object.assign(this, { root, onPick, timeFmt });
    this.tab = localStorage.getItem('astro3d.tab')?.replace(/"/g, '') || 'wheel';
    root.innerHTML = `<div class="ph"><nav>${TABS.map(([k, t]) => `<button data-tab="${k}">${t}</button>`).join('')}</nav><button class="fold link" title="Fold the panel">▾</button></div><div class="pb"></div>`;
    this.body = root.querySelector('.pb');
    root.querySelector('nav').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) this.show(b.dataset.tab); };
    root.querySelector('.fold').onclick = () => { root.classList.toggle('closed'); root.querySelector('.fold').textContent = root.classList.contains('closed') ? '▸' : '▾'; };
    this.body.addEventListener('click', (e) => { const r = e.target.closest('[data-n]'); if (r) this.onPick(r.dataset.n); });
    this.canvas = document.createElement('canvas'); this.canvas.className = 'wheel';
    this.canvas.addEventListener('click', (e) => this.wheelClick(e));
    this.marks();
  }
  marks() { for (const b of this.root.querySelectorAll('nav button')) b.classList.toggle('on', b.dataset.tab === this.tab); }
  show(tab) { this.tab = tab; try { localStorage.setItem('astro3d.tab', JSON.stringify(tab)); } catch { /* */ } this.marks(); this.key = ''; this.render(); }
  update(c, st) { this.c = c; this.st = st; this.render(); }
  highlight(names) { this.lit = names; for (const el of this.body.querySelectorAll('[data-n]')) el.classList.toggle('on', names.includes(el.dataset.n)); if (this.tab === 'wheel') this.drawWheel(); }

  render() {
    const c = this.c, st = this.st; if (!c || !st) return;
    if (this.tab === 'wheel') {
      if (!this.body.contains(this.canvas)) { this.body.replaceChildren(this.canvas, Object.assign(document.createElement('div'), { className: 'wsum' })); }
      this.drawWheel();
      const sum = this.body.querySelector('.wsum'), k = `${c.ms}|${!!st.hour}|${!!st.voc}`;
      if (sum.dataset.k !== k) { sum.dataset.k = k; sum.innerHTML = this.summary(c, st); }
      return;
    }
    const html = this[this.tab](c, st);
    if (html !== this.html) { this.html = html; this.body.innerHTML = html; this.highlight(this.lit || []); }
  }

  summary(c, st) {
    const big3 = `<b>☉</b> ${SIGNS[signOf(c.objects.Sun.lon)]} · <b>☽</b> ${SIGNS[signOf(c.objects.Moon.lon)]} · <b>AC</b> ${SIGNS[signOf(c.asc)]}`;
    const best = [...st.planets].sort((a, b) => b.ess.score - a.ess.score)[0], worst = [...st.planets].sort((a, b) => a.ess.score - b.ess.score)[0];
    return `<p>${g(big3)}</p><p>${st.sect.diurnal ? 'Day' : 'Night'} chart · chart ruler <span data-n="${st.chartRuler}" class="lnk">${g(GLYPH[st.chartRuler])} ${st.chartRuler}</span> in the ${ordinal(c.houseOf[st.chartRuler])}</p>
      <p>Strongest <span class="lnk" data-n="${best.p}">${g(GLYPH[best.p])} ${best.p}</span> (${best.ess.score > 0 ? '+' : ''}${best.ess.score}) · weakest <span class="lnk" data-n="${worst.p}">${g(GLYPH[worst.p])} ${worst.p}</span> (${worst.ess.score})</p>
      <p>${st.moon.phase}, ${Math.round(st.moon.lit * 100)}% lit${st.hour && !st.hour.none ? ` · day of ${st.hour.dayLord}, hour of ${st.hour.hourLord}` : ''}</p>`;
  }

  planets(c, st) {
    const rows = st.planets.map(({ p, lon, ess, acc }) => {
      const sc = ess.score, cls = sc >= 4 ? 'good' : sc <= -4 ? 'bad' : '';
      const motion = [acc.retro ? '<b class="r">℞</b>' : '', acc.pace !== 'average' ? acc.pace : '', acc.solar ? `<i class="warn">${acc.solar}</i>` : '', acc.side || ''].filter(Boolean).join(' · ');
      return `<tr data-n="${p}"><td class="gl">${g(GLYPH[p])}</td><td><b>${p}</b><br><small>${dms(lon)} ${signTag(lon)} · ${ordinal(acc.house)} (${acc.kind})</small></td>
        <td><span class="score ${cls}">${sc > 0 ? '+' : ''}${sc}</span><br><small>${ess.tags.join(', ')}</small></td><td><small>${motion}<br>${acc.speed.toFixed(acc.speed < 1 && acc.speed > -1 ? 3 : 2)}°/day</small></td></tr>`;
    }).join('');
    const pts = ['North Node', 'South Node', 'Pars Fortuna'].map((p) => `<tr data-n="${p}"><td class="gl">${g(GLYPH[p])}</td><td><b>${p}</b><br><small>${dms(c.objects[p].lon)} ${signTag(c.objects[p].lon)} · ${ordinal(c.houseOf[p])}</small></td><td colspan="2"></td></tr>`).join('');
    const ang = [['Asc', c.asc], ['MC', c.mc]].map(([n, lon]) => `<tr data-n="${n}"><td class="gl">${n === 'Asc' ? 'AC' : 'MC'}</td><td><b>${n === 'Asc' ? 'Ascendant' : 'Midheaven'}</b><br><small>${dms(lon)} ${signTag(lon)}</small></td><td colspan="2"></td></tr>`).join('');
    const rulers = st.planets.map(({ p, ess }) => `<tr><td class="gl">${g(GLYPH[p])}</td><td colspan="3"><small>sign ${ess.ruler} · exalt. ${ess.exaltLord || '—'} · trip. ${ess.trip.join('/')} · term ${ess.term} · face ${ess.face}</small></td></tr>`).join('');
    return `<table class="t">${ang}${rows}${pts}</table><h4>Who rules where each planet stands</h4><table class="t mini">${rulers}</table><p class="note">${SCHEME}. Peregrine −5.</p>`;
  }

  aspects(c, st) {
    if (!st.aspects.length) return '<p class="note">No major aspects between the seven planets.</p>';
    return `<table class="t">${st.aspects.map((a) => `<tr data-n="${a.a}" data-m="${a.b}"><td class="gl">${g(GLYPH[a.a])}</td><td class="gl" style="color:${hex(a.color)}">${g(ASPECT_GLYPH[a.name])}</td><td class="gl">${g(GLYPH[a.b])}</td>
      <td><b>${a.a} ${a.name} ${a.b}</b><br><small>orb ${orbTxt(a.off)} · ${a.exact ? '<b class="good">exact</b>' : a.applying ? 'applying' : 'separating'}</small></td></tr>`).join('')}</table>
      <p class="note">Orbs as in the app: 8°, sextile 6°. Applying: getting closer, from the engine's daily motions.</p>`;
  }

  houses(c, st) {
    return `<table class="t">${st.lords.map((h) => {
      const inside = PLANETS.filter((p) => c.houseOf[p] === h.house).map((p) => g(GLYPH[p])).join(' ');
      return `<tr data-n="house:${h.house}"><td class="gl">${h.house}</td><td><b>${HOUSE_SHORT[h.house]}</b><br><small>${dms(h.lon)} ${signTag(h.lon)} · ${Math.round(h.size)}° wide</small></td>
        <td><small>lord ${g(GLYPH[h.lord])} ${h.lord}<br>in the ${ordinal(h.lordIn)}</small></td><td class="gl">${inside}</td></tr>`;
    }).join('')}</table><p class="note">Alcabitus houses. The lord of a house is the ruler of the sign on its cusp.</p>`;
  }

  balance(c, st) {
    const b = st.balance, max = Math.max(...b.el, ...b.md);
    const bar = (name, n, who, col) => `<div class="bar2"><span>${name}</span><i style="width:${(n / max) * 100}%;background:${col}"></i><b>${n}</b><small>${who.join(', ')}</small></div>`;
    const els = ELEMENT.map((e, i) => bar(e, b.el[i], b.who.el[i], hex(ELEMENT_COLOR[e]))).join('');
    const mds = MODES.map((m, i) => bar(m, b.md[i], b.who.md[i], ['#ff9a5c', '#7fb0ff', '#c78bff'][i])).join('');
    const s = st.sect;
    return `<h4>Elements</h4>${els}<h4>Modes</h4>${mds}<p class="note">The Sun, the Moon and the Ascendant count twice.</p>
      <h4>Hemispheres</h4><p>Above the horizon: ${b.above.map((p) => g(GLYPH[p])).join(' ') || '—'} (${b.above.length}) · below: ${b.below.map((p) => g(GLYPH[p])).join(' ') || '—'} (${b.below.length})<br>
      Eastern: ${b.east.length} · western: ${b.west.length}</p>
      <h4>Sect</h4><p>${s.diurnal ? 'A day chart' : 'A night chart'}: light of the sect ${g(GLYPH[s.light])} ${s.light}, benefic ${g(GLYPH[s.benefic])} ${s.benefic}, malefic of the sect ${g(GLYPH[s.malefic])} ${s.malefic} (the milder one), contrary to the sect ${g(GLYPH[s.contrary])} ${s.contrary}.</p>
      <p>Chart ruler: <span class="lnk" data-n="${st.chartRuler}">${g(GLYPH[st.chartRuler])} ${st.chartRuler}</span>, ruler of ${SIGNS[signOf(c.asc)]} rising.</p>`;
  }

  moon(c, st) {
    const m = st.moon, v = st.voc, h = st.hour, t = this.timeFmt;
    const shade = m.waxing ? `linear-gradient(90deg, #1a1530 ${100 - m.lit * 100}%, #f3efe0 ${100 - m.lit * 100}%)` : `linear-gradient(90deg, #f3efe0 ${m.lit * 100}%, #1a1530 ${m.lit * 100}%)`;
    let voc = '<p class="note">Working out the Moon’s course…</p>';
    if (v) {
      voc = v.void
        ? `<p><b class="warn">Void of course</b> – no more aspects before the Moon enters ${SIGNS[v.ingress.sign]} at ${t(v.ingress.ms)}.</p>`
        : `<p>Not void: next the Moon ${v.next.aspect === 'conjunction' ? 'meets' : `makes a ${v.next.aspect} to`} ${g(GLYPH[v.next.planet])} ${v.next.planet} at ${t(v.next.ms)}${v.ingress ? `, then enters ${SIGNS[v.ingress.sign]} at ${t(v.ingress.ms)}` : ''}.</p>`;
    }
    const hour = !st.hour ? '<p class="note">Working out the planetary hour…</p>' : h.none ? '<p class="note">No sunrise or sunset near this moment.</p>'
      : `<p>Day of ${g(GLYPH[h.dayLord])} <b>${h.dayLord}</b>, hour of ${g(GLYPH[h.hourLord])} <b>${h.hourLord}</b> – the ${ordinal(h.hour)} hour (${h.diurnal ? 'day' : 'night'} hours of ${Math.round(h.len / 60000)} minutes, from ${t(h.start)}).</p>`;
    const stars = st.stars.length ? st.stars.map((s) => `<tr data-n="${s.point}"><td class="gl">✦</td><td><b>${s.star}</b> <small>(mag ${s.mag})</small></td><td><small>on ${s.point} · ${orbTxt(s.orb)}</small></td></tr>`).join('') : '<tr><td class="note">No fixed star within 1°30′ of a planet or angle.</td></tr>';
    return `<div class="moonrow"><i class="moonico" style="background:${shade}"></i><div><b>${m.phase}</b><br><small>${Math.round(m.lit * 100)}% lit · ${m.waxing ? 'waxing' : 'waning'} · ${Math.round(m.elongation)}° from the Sun</small></div></div>
      ${voc}<h4>Planetary day and hour</h4>${hour}<h4>Fixed stars</h4><table class="t">${stars}</table>
      <h4>Lots and nodes</h4><p><span class="lnk" data-n="Pars Fortuna">⊗ Fortune</span> ${dms(c.objects['Pars Fortuna'].lon)} ${signTag(c.objects['Pars Fortuna'].lon)} (${ordinal(c.houseOf['Pars Fortuna'])}) · <span class="lnk" data-n="North Node">${g('☊')} Node</span> ${dms(c.objects['North Node'].lon)} ${signTag(c.objects['North Node'].lon)} (${ordinal(c.houseOf['North Node'])})</p>`;
  }

  // ---- the wheel: the same drawing as the 2D view, smaller
  drawWheel() {
    const c = this.c; if (!c) return;
    const cv = this.canvas, css = Math.min(300, this.root.clientWidth - 24 || 300), dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== css * dpr || cv.height !== css * dpr) { cv.width = cv.height = css * dpr; cv.style.width = cv.style.height = `${css}px`; }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, css, css);
    this.hits = drawWheel(x, c, this.st, { cx: css / 2, cy: css / 2, R: css / 2 - 4, detail: false, lit: this.lit || [] }).map((h) => ({ p: h.name, x: h.x, y: h.y }));
  }
  wheelClick(e) {
    const b = this.canvas.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
    const hit = (this.hits || []).map((h) => ({ ...h, d: Math.hypot(h.x - mx, h.y - my) })).sort((a, b2) => a.d - b2.d)[0];
    if (hit && hit.d < 16) this.onPick(hit.p);
  }
}
