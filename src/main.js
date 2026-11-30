// AstroSeeker 3D: the birth moment, the sky, the time controls, and Celeste.
import { chartAt, SIGNS, signOf, norm } from './astro.js';
import { whatIfs } from './whatif.js';
import { Astrologer, fmtTime } from './commentary.js';
import { Narrator, Sound } from './narrator.js';
import { Orb } from './orb.js';
import { Sky } from './sky.js';
import { CITIES, zoneOffset, wallToUtc, fmtOffset, browserZone } from './places.js';
import { textGlyph } from './textures.js';
import { ChartPanel } from './panel.js';
import { Chart2D } from './chart2d.js';
import { allStats } from './stats.js';
import { VR } from './xr.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(`astro3d.${k}`)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`astro3d.${k}`, JSON.stringify(v)); } catch { /* private mode */ } },
};
let toastTimer;
function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), 3200); }

// ---- the pieces

const sky = new Sky($('sky'));
const orb = new Orb($('orb'));
const sound = new Sound();
const celeste = new Astrologer();
const narrator = new Narrator({ els: { caption: $('caption'), text: $('captionText') }, orb, sound, store, toast, onState: drawSettings });
narrator.onSay((item, ms) => {
  if (item.focus && item.focus.length) sky.focus(item.focus, Math.max(5000, ms));
  if (item.ghost) { sky.setGhost({ ...item.ghost, axis: item.whatIf && item.whatIf.kind === 'place' ? item.whatIf.axis : undefined, delta: item.whatIf ? item.whatIf.delta : 0 }, Math.max(7000, ms + 1500)); sound.chime('whatif'); }
  panel.highlight(item.focus || []); chart2d.highlight(item.focus || []);
  clearTimeout(litTimer); litTimer = setTimeout(() => { panel.highlight([]); chart2d.highlight([]); }, Math.max(6000, ms));
  if (item.ghost) chart2d.setGhost({ ...item.ghost }, Math.max(7000, ms + 1500));
});

// ---- state: the birth moment (cast) and the moment shown (which the time controls move)

const saved = store.get('birth', null);
let birth = saved || defaultBirth();
let shownMs = birth.ms, chart = null, natal = null, wi = null, wiFor = null, prevLive = null;
let playing = false, speed = 600, lastChange = performance.now();

function defaultBirth() {
  const zone = browserZone(), city = CITIES.find((c) => c.zone === zone) || CITIES.find((c) => c.name === 'London');
  return { name: '', ms: Date.now(), lat: city.lat, lon: city.lon, place: city.name, zone: city.zone, offset: zoneOffset(city.zone, Date.now()) ?? 0 };
}

// ---- the form

const fOff = $('fOff');
for (let m = -720; m <= 840; m += 15) { const o = document.createElement('option'); o.value = m; o.textContent = fmtOffset(m); fOff.append(o); }
$('cities').innerHTML = CITIES.map((c) => `<option value="${c.name}">`).join('');
const pad = (n) => String(n).padStart(2, '0');
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function wallOf(ms, offset) { const d = new Date(ms + offset * 60000); return { date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` }; }
function fillForm(b) {
  const w = wallOf(b.ms, b.offset);
  $('fName').value = b.name || ''; $('fDate').value = w.date; $('fTime').value = w.time;
  $('fPlace').value = b.place || ''; $('fLat').value = (+b.lat).toFixed(4); $('fLon').value = (+b.lon).toFixed(4);
  fOff.value = String(Math.round(b.offset / 15) * 15);
  $('fZone').textContent = b.zone ? `${b.zone} (${fmtOffset(b.offset)}, daylight saving included)` : 'Custom offset';
}
function readForm() {
  const [y, mo, d] = $('fDate').value.split('-').map(Number), [h, mi] = $('fTime').value.split(':').map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const zone = formZone;
  let ms, offset;
  if (zone) ({ ms, offset } = wallToUtc(wall, zone)); else { offset = Number(fOff.value); ms = wall - offset * 60000; }
  return { name: $('fName').value.trim(), ms, offset, zone, place: $('fPlace').value.trim(), lat: Math.max(-66, Math.min(66, Number($('fLat').value))), lon: norm(Number($('fLon').value) + 180) - 180 };
}
let formZone = birth.zone || null;
function refreshZone() {
  if (!formZone) { $('fZone').textContent = 'Custom offset'; return; }
  const [y, mo, d] = ($('fDate').value || '2000-01-01').split('-').map(Number), [h, mi] = ($('fTime').value || '12:00').split(':').map(Number);
  const { offset } = wallToUtc(Date.UTC(y, mo - 1, d, h, mi), formZone);
  fOff.value = String(Math.round(offset / 15) * 15);
  $('fZone').textContent = `${formZone} (${fmtOffset(offset)}, daylight saving included)`;
}
$('fPlace').addEventListener('input', () => {
  const c = CITIES.find((x) => x.name.toLowerCase() === $('fPlace').value.trim().toLowerCase());
  if (c) { $('fLat').value = c.lat.toFixed(4); $('fLon').value = c.lon.toFixed(4); formZone = c.zone; refreshZone(); }
});
for (const id of ['fDate', 'fTime']) $(id).addEventListener('change', refreshZone);
fOff.addEventListener('change', () => { formZone = null; refreshZone(); });
for (const id of ['fLat', 'fLon']) $(id).addEventListener('input', () => { if (!CITIES.some((c) => c.name === $('fPlace').value)) return; $('fPlace').value = ''; });
$('fNow').onclick = () => { formZone = formZone || browserZone(); const off = zoneOffset(formZone, Date.now()) ?? 0; const w = wallOf(Date.now(), off); $('fDate').value = w.date; $('fTime').value = w.time; refreshZone(); };
$('fHere').onclick = () => {
  if (!navigator.geolocation) { toast('No location in this browser'); return; }
  navigator.geolocation.getCurrentPosition((p) => { $('fLat').value = p.coords.latitude.toFixed(4); $('fLon').value = p.coords.longitude.toFixed(4); $('fPlace').value = 'Here'; formZone = browserZone(); refreshZone(); }, () => toast('The location could not be read'));
};
$('birth').addEventListener('submit', (e) => {
  e.preventDefault();
  sound.init();
  const b = readForm();
  if (!Number.isFinite(b.ms) || !Number.isFinite(b.lat) || !Number.isFinite(b.lon)) { toast('Please check the date, time and place'); return; }
  cast(b);
});
$('chip').onclick = () => { fillForm(birth); formZone = birth.zone || null; refreshZone(); $('birth').classList.remove('docked'); $('chip').hidden = true; };

// ---- casting a chart

function cast(b, quiet = false) {
  birth = b; store.set('birth', b);
  shownMs = b.ms; playing = false; drawPlay();
  $('birth').classList.add('docked'); $('chip').hidden = false;
  celeste.reset(); wi = null; wiFor = null;
  show(true);
  natal = chart;
  $('chipText').textContent = textGlyph(`${b.name ? `${b.name} · ` : ''}☉ ${SIGNS[signOf(chart.objects.Sun.lon)]}  ☽ ${SIGNS[signOf(chart.objects.Moon.lon)]}  AC ${SIGNS[signOf(chart.asc)]}`);
  narrator.hush();
  if (!quiet) narrator.say(celeste.intro(chart, b.name), true);
  // (the what-ifs take a moment: Celeste thinks)
  setTimeout(computeWhatIfs, 60);
}
function computeWhatIfs() {
  if (wiFor === chart.ms + chart.lat + chart.lon) return;
  const t0 = performance.now();
  wi = whatIfs(chart); wiFor = chart.ms + chart.lat + chart.lon;
  console.info(`what-ifs: ${wi.time.length} in time, ${wi.place.length} in space (${Math.round(performance.now() - t0)} ms)`);
}

function show(instant = false) {
  chart = chartAt(shownMs, birth.lat, birth.lon);
  sky.setChart(chart, instant);
  drawMoment(); refreshStats();
}

// ---- the time controls

function drawMoment() {
  const off = birth.zone ? zoneOffset(birth.zone, shownMs) ?? birth.offset : birth.offset, w = wallOf(shownMs, off);
  const d = (shownMs - birth.ms) / 60000;
  $('moment').innerHTML = `${w.date} <span>${w.time}</span> ${fmtOffset(off)} · ${esc(birth.place || `${birth.lat.toFixed(2)}, ${birth.lon.toFixed(2)}`)}${Math.abs(d) >= 1 ? ` · <span>${d < 0 ? '−' : '+'}${fmtTime(d)}</span> from birth` : ' · birth'}`;
  $('back').hidden = Math.abs(d) < 1;
}
function drawPlay() { $('play').textContent = playing ? '❚❚' : '▶'; $('play').title = playing ? 'Pause' : 'Play'; }
function moveTo(ms) {
  shownMs = ms; lastChange = performance.now();
  show();
  const ev = celeste.live(prevLive, chart);
  prevLive = chart;
  if (ev && narrator.wants(ev.prio)) narrator.say(ev);
}
for (const b of document.querySelectorAll('#time [data-step]')) b.onclick = () => { sound.init(); moveTo(shownMs + Number(b.dataset.step) * 60000); };
$('play').onclick = () => { sound.init(); playing = !playing; drawPlay(); prevLive = chart; if (!playing) refreshStats(); };
$('speed').onchange = () => { speed = Number($('speed').value); };
$('back').onclick = () => { playing = false; drawPlay(); shownMs = birth.ms; show(); prevLive = chart; toast('Back to the moment of birth'); };

// ---- the tools

$('whatIf').onclick = () => {
  sound.init();
  if (Math.abs(shownMs - birth.ms) > 30000) { shownMs = birth.ms; playing = false; drawPlay(); show(); }
  computeWhatIfs();
  const it = celeste.nextWhatIf(chart, wi) || celeste.nextWhatIf(chart, wi, 'time') || celeste.nextWhatIf(chart, wi, 'place');
  if (it) narrator.say({ ...it, prio: 9 }, true); else { celeste.told.clear(); toast('Celeste has told you every what-if. Starting over…'); }
};
// the three views
let view = 'globe', litTimer = 0;
const chart2d = new Chart2D($('chart2d'), { onPick: (n) => sky.controls.onPick(n) });
function setView(m) {
  view = m; store.set('view', m);
  const flat = m === 'chart';
  $('sky').hidden = flat; chart2d.show(flat);
  if (!flat) sky.controls.setMode(m); else if (chart) drawChart2d();
  for (const b of document.querySelectorAll('#views [data-view]')) b.classList.toggle('on', b.dataset.view === m);
  $('isoTurn').hidden = m !== 'iso';
}
for (const b of document.querySelectorAll('#views [data-view]')) b.onclick = () => setView(b.dataset.view);
$('isoL').onclick = () => sky.controls.turn(-1); $('isoR').onclick = () => sky.controls.turn(1);
addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea')) return;
  if (e.key === 'q' || e.key === 'Q') sky.controls.turn(-1);
  else if (e.key === 'e' || e.key === 'E') sky.controls.turn(1);
  else if (e.key === '1') setView('globe'); else if (e.key === '2') setView('iso'); else if (e.key === '3') setView('gazer'); else if (e.key === '4') setView('chart');
});
setView(['globe', 'iso', 'gazer', 'chart'].includes(store.get('view')) ? store.get('view') : 'globe');
// how much the graphics card is asked to do
function setQuality(q) {
  store.set('quality', q); $('quality').value = q;
  sky.post.enabled = q === 'high';
  if (sky.xrOn) { sky.shadowsWere = q !== 'low'; return; } // (the rest once out of the headset)
  sky.setShadows(q !== 'low');
  sky.renderer.setPixelRatio(Math.min(q === 'low' ? 1 : 2, devicePixelRatio || 1)); sky.resize();
}
$('quality').onchange = () => setQuality($('quality').value);
setQuality(['high', 'medium', 'low'].includes(store.get('quality')) ? store.get('quality') : (matchMedia('(pointer: coarse)').matches ? 'medium' : 'high'));
$('gear').onclick = () => { const s = $('settings'); s.hidden = !s.hidden; $('gear').setAttribute('aria-expanded', String(!s.hidden)); };
$('nMode').value = narrator.mode; $('nTalk').value = narrator.talk;
$('nVoice').innerHTML = Object.entries(Narrator.VOICES).map(([k, d]) => `<option value="${k}">${k} – ${d}</option>`).join('');
$('nVoice').value = narrator.voice;
$('nMode').onchange = () => { sound.init(); narrator.setMode($('nMode').value); if (narrator.mode === 'browser') narrator.say({ text: 'Hello, darling. Celeste here, out loud.', prio: 9 }, true); };
$('nTalk').onchange = () => narrator.setTalk($('nTalk').value);
$('nVoice').onchange = () => narrator.setVoice($('nVoice').value);
function drawSettings(n) {
  const studio = n.mode === 'studio', pct = Math.round(n.progress * 100);
  $('nVoiceRow').hidden = !studio;
  $('nBar').hidden = !(studio && n.state === 'loading'); $('nBar').firstElementChild.style.width = `${pct}%`;
  $('nState').textContent = n.mode === 'off' ? 'Celeste keeps her thoughts to herself.' : n.mode === 'text' ? 'Written next to the orb. Tap the orb for another remark.'
    : n.mode === 'browser' ? 'Spoken by your browser’s own voice – nothing to download.'
    : n.state === 'loading' ? `Getting the voice… ${pct}% (about 400 MB, once; shared with the board games)` : n.state === 'error' ? `The studio voice could not start: ${n.error || ''}` : n.state === 'ready' ? `Studio voice ready (${n.backend === 'webgpu' ? 'WebGPU' : 'WebAssembly'}).` : '';
}
drawSettings(narrator);
$('orbBtn').onclick = () => {
  sound.init();
  if (!narrator.on) { narrator.setMode('text'); $('nMode').value = 'text'; }
  const it = celeste.idle(chart, Math.abs(shownMs - birth.ms) < 30000 ? wi : null, stats);
  if (it) narrator.say({ ...it, prio: 9 }, true);
};
sky.controls.onPick = (name) => {
  if (!name || !chart) return;
  sound.init();
  const it = celeste.explain(chart, name);
  if (it) { if (!narrator.on) { narrator.setMode('text'); $('nMode').value = 'text'; } narrator.say(it, true); }
};

// ---- the chart panel and its numbers

const panel = new ChartPanel($('panel'), {
  onPick: (n) => sky.controls.onPick(n),
  timeFmt: (ms) => { const off = birth.zone ? zoneOffset(birth.zone, ms) ?? birth.offset : birth.offset, w = wallOf(ms, off), today = wallOf(shownMs, off).date === w.date; return today ? w.time : `${w.date.slice(5).replace('-', '/')} ${w.time}`; },
});
if (matchMedia('(max-width: 760px)').matches) $('panel').classList.add('closed');
// the light numbers at once; the void-of-course Moon and the planetary hour once the sky stands still
let stats = null, heavyKey = '', heavy = null, heavyTimer = 0;
function refreshStats() {
  const key = `${chart.ms}|${chart.lat}|${chart.lon}`;
  stats = allStats(chart, 0, false);
  if (heavyKey === key && heavy) Object.assign(stats, heavy);
  else {
    clearTimeout(heavyTimer);
    heavyTimer = setTimeout(() => {
      if (playing || `${chart.ms}|${chart.lat}|${chart.lon}` !== key) return;
      const off = birth.zone ? zoneOffset(birth.zone, chart.ms) ?? birth.offset : birth.offset, full = allStats(chart, off, true);
      heavy = { voc: full.voc, hour: full.hour }; heavyKey = key; Object.assign(stats, heavy); panel.update(chart, stats);
    }, 350);
  }
  panel.update(chart, stats);
  drawChart2d();
}
function drawChart2d() {
  if (view !== 'chart' || !stats) return;
  const off = birth.zone ? zoneOffset(birth.zone, chart.ms) ?? birth.offset : birth.offset, w = wallOf(chart.ms, off);
  const ll = `${Math.abs(birth.lat).toFixed(2)}°${birth.lat >= 0 ? 'N' : 'S'} ${Math.abs(birth.lon).toFixed(2)}°${birth.lon >= 0 ? 'E' : 'W'}`;
  chart2d.set(chart, stats, `${birth.name ? `${birth.name} · ` : ''}${w.date} ${w.time} ${fmtOffset(off)} · ${birth.place || ''} ${ll} · Alcabitus houses · tropical zodiac`);
}
$('panel').addEventListener('click', (e) => { if (e.target.closest('.fold')) setTimeout(drawChart2d); });

// ---- go

fillForm(birth);
show(true); natal = chart; prevLive = chart;
if (saved) {
  $('birth').classList.add('docked'); $('chip').hidden = false;
  $('chipText').textContent = textGlyph(`${birth.name ? `${birth.name} · ` : ''}☉ ${SIGNS[signOf(chart.objects.Sun.lon)]}  ☽ ${SIGNS[signOf(chart.objects.Moon.lon)]}  AC ${SIGNS[signOf(chart.asc)]}`);
  setTimeout(() => { narrator.say(celeste.intro(chart, birth.name), true); computeWhatIfs(); }, 1200);
}

// ---- in a headset (xr.js) -----------------------------------------------------------
// VR: inside the sky, standing where the astrologer stands, or outside it with the snow
// globe in front of you. The trigger asks Celeste about what it points at; A / X plays or
// pauses; B / Y goes inside or outside; the stick turns (left, right) and moves the time
// an hour (up, down: a day with the grip held); a stick click goes back to the birth.
// AR: the globe on a table in your room. The trigger puts it down (and then asks
// Celeste); B / Y picks it up again; the stick left / right makes it smaller / bigger.
// On a phone: a tap puts it down, a tap on something asks Celeste, a tap elsewhere moves it.

const vr = new VR(sky);
let viewBeforeVR = null, vrBoardAt = 0;
vr.supported('vr').then((ok) => { $('vrBtn').hidden = !ok; });
vr.supported('ar').then((ok) => { $('arBtn').hidden = !ok; });
for (const [id, kind] of [['vrBtn', 'vr'], ['arBtn', 'ar']]) $(id).onclick = () => {
  sound.init();
  vr.start(kind).catch((e) => toast(`The headset could not start: ${(e && e.message) || e}`));
};
vr.onStart = () => {
  viewBeforeVR = view;
  if (view === 'chart' || view === 'iso') setView('gazer'); // (the sky has to be drawn, in perspective)
  const ar = vr.kind === 'ar';
  sky.setXR(true, ar);
  sky.controls.vr = ar ? 'globe' : 'inside';
  $('settings').hidden = true;
};
vr.onTap = (e) => {
  const o = new sky.camera.position.constructor(), d = o.clone();
  if (vr.ar.placing) { if (vr.putDown(null)) vrPoints(); return; }
  const at = vr.rayOf(e, o, d) && sky.pickRay(o, d, vr.cam);
  if (at) sky.controls.onPick(at.name); else if (vr.ar.hits.has('viewer')) vr.putDown(null);
  vrBoardAt = 0;
};
vr.onEnd = () => {
  sky.controls.vr = null;
  sky.setXR(false);
  sky.setPointScale(sky.renderer.getPixelRatio());
  sky.hover = null;
  if (viewBeforeVR && viewBeforeVR !== view) setView(viewBeforeVR);
  sky.resize();
};
function vrPlace(mode, yaw) {
  vr.place(mode, yaw);
  sky.controls.vr = mode;
  vrPoints();
  vrBoardAt = 0;
}
// (the stars are drawn in pixels: as big in the headset as on a screen about 900 pixels high,
// and smaller again outside, where the world is shrunk)
function vrPoints() { sky.setPointScale(Math.max(1, (vr.eyePixels() || 1800) / 900) / vr.scale); }
// which way to face: inside, the Midheaven; outside, from where the screen's camera was
function vrYaw(mode) {
  if (mode === 'globe') return sky.controls.theta;
  const mc = sky.angles.MC.world;
  return Math.atan2(-mc.x, -mc.z);
}
function vrBoard() {
  const lines = [{ text: $('moment').textContent, size: 30, color: '#b8acd6' }];
  if (!$('chip').hidden) lines.unshift({ text: $('chipText').textContent, size: 34, bold: true, color: '#ffd36a' });
  if ($('caption').classList.contains('show')) lines.push({ text: `Celeste: ${$('captionText').textContent}`, size: 34 });
  else lines.push({ text: playing ? `▶ ${$('speed').selectedOptions[0].textContent}` : 'Point at a planet, a sign, a house or an angle and pull the trigger to ask Celeste about it.', size: 30 });
  if (vr.mode === 'ar') {
    if (vr.ar.placing) return [{ text: 'Point at a table or the floor, and pull the trigger (or tap) to put the globe there.', size: 38, bold: true }];
    lines.push({ text: `A / X ${playing ? 'pause' : 'play'} · B / Y pick it up · stick ↔ smaller / bigger, ↕ an hour (grip: a day) · stick click: birth`, size: 24, color: '#9ff8ff' });
  } else lines.push({ text: `A / X ${playing ? 'pause' : 'play'} · B / Y ${vr.mode === 'inside' ? 'outside the globe' : 'inside the sky'} · stick ↔ turn, ↕ an hour (grip: a day) · stick click: birth`, size: 24, color: '#9ff8ff' });
  return lines;
}
function vrFrame(now) {
  vr.poll();
  const ar = vr.mode === 'ar';
  if (vr.fresh > 0 && --vr.fresh === 0) { if (ar) vrPoints(); else vrPlace('inside', vrYaw('inside')); } // (the head's pose is known now)
  if (ar) vr.arFrame();
  let hover = null;
  for (const h of vr.hands) {
    if (!h.live) continue;
    const placing = ar && vr.ar.placing, at = placing ? null : vr.aim(h);
    if (placing) h.line.scale.z = 3;
    if (at) hover = at.name;
    if (h.down.trigger && placing) { if (vr.putDown(h)) { vrPoints(); vr.pulse(h, 0.5, 40); vrBoardAt = 0; } }
    else if (h.down.trigger && at) { sky.controls.onPick(at.name); vr.pulse(h); vrBoardAt = 0; }
    if (h.down.a) { $('play').click(); vr.pulse(h, 0.2, 15); vrBoardAt = 0; }
    if (h.down.b) {
      if (ar) vr.pickUp(); else { const m = vr.mode === 'inside' ? 'globe' : 'inside'; vrPlace(m, vrYaw(m)); }
      vr.pulse(h, 0.3, 20); vrBoardAt = 0;
    }
    if (h.down.stick && !$('back').hidden) { $('back').click(); vrBoardAt = 0; }
    if (h.flick[0]) { if (ar) { vr.grow(h.flick[0]); vrPoints(); } else vr.turn(-h.flick[0] * (Math.PI / 6)); }
    if (h.flick[1]) { moveTo(shownMs - h.flick[1] * (h.held.squeeze ? 1440 : 60) * 60000); vrBoardAt = 0; }
  }
  sky.hover = hover;
  if (now - vrBoardAt > 250) { vrBoardAt = now; vr.board.show(vrBoard()); }
}

let last = performance.now(), lastDraw = 0;
function loop() {
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (playing) {
    shownMs += dt * speed * 1000;
    chart = chartAt(shownMs, birth.lat, birth.lon); sky.setChart(chart);
    // the text and the panel four times a second; the flat chart every frame, so the wheel turns smoothly
    if (now - lastDraw > 250) { lastDraw = now; drawMoment(); refreshStats(); }
    else if (view === 'chart') { stats = allStats(chart, 0, false); drawChart2d(); }
    const ev = celeste.live(prevLive, chart); prevLive = chart;
    if (ev && narrator.wants(ev.prio)) narrator.say(ev);
  } else if (narrator.idleDue() && $('birth').classList.contains('docked')) {
    const atBirth = Math.abs(shownMs - birth.ms) < 30000;
    if (atBirth && performance.now() - lastChange > 600) computeWhatIfs();
    const it = celeste.idle(chart, atBirth ? wi : null, stats);
    if (it) narrator.say(it); else narrator.quiet = performance.now();
  }
  if (vr.on) {
    // (one throw here and the headset freezes: it goes on the board instead)
    try { vrFrame(now); } catch (e) { console.error(e); vr.board.show([{ text: `Something went wrong: ${(e && e.message) || e}`, color: '#ff8a8a' }]); }
  }
  if (view !== 'chart' || vr.on) sky.frame(); orb.frame();
}
// (three's loop, not the window's: in a headset only the session's frames reach the screen)
sky.renderer.setAnimationLoop(loop);
addEventListener('resize', () => orb.resize());
Object.assign(window, { astro3d: { sky, chart: () => chart, wi: () => wi, stats: () => stats, celeste, narrator, setView, panel, vr } });
