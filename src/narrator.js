// The narrator (as in ~/git/backgammon): what Celeste says is written next to the orb, and
// spoken if you like – by the browser's own voice (instant), or by Supertonic 3 running in
// this browser (voice-worker.js, the same ~400 MB model the board games use, downloaded
// once and kept). Lines queue up; the newest important one wins when it gets busy.

const VOICES = { F3: 'clear, professional (woman)', F1: 'calm, slightly low (woman)', M2: 'deep, calm (man)', M3: 'polished (man)', M5: 'warm storyteller (man)' };
const STEPS = 6, SPEED = 1.0, GAP_MS = 500, STALE_MS = 16000;
export const IDLE_MS = 16000;

// the bare minimum of sound: a context, a master gain, ducking, and a chime
export class Sound {
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(this.ctx.destination);
  }
  duck() { /* no music to duck */ }
  chime(kind = 'soft') {
    const ac = this.ctx; if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime, notes = kind === 'whatif' ? [880, 1318.5, 1760] : [1046.5, 1568];
    notes.forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.07); g.gain.linearRampToValueAtTime(0.06, t + i * 0.07 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 1.2);
      o.connect(g).connect(this.master); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 1.3);
    });
  }
}

// text as it is said
function speakable(s) {
  return s.replace(/(\d+)°/g, '$1 degrees').replace(/−/g, 'minus ').replace(/–/g, ',').replace(/’/g, "'");
}

export class Narrator {
  /** els: { caption, text, orbBtn }, orb: Orb, sound: Sound, store: { get, set } */
  constructor({ els, orb, sound, store, toast, onState }) {
    Object.assign(this, { els, orb, sound, store, toast, onState });
    const s = store.get('narrator', {}) || {};
    this.mode = ['off', 'text', 'browser', 'studio'].includes(s.mode) ? s.mode : 'text';
    this.talk = ['much', 'some', 'little'].includes(s.talk) ? s.talk : 'some';
    this.voice = VOICES[s.voice] ? s.voice : 'F3';
    this.state = 'off'; this.progress = 0; this.queue = []; this.speaking = false; this.nextId = 1; this.pending = new Map(); this.tail = Promise.resolve();
    this.lastAt = -1e9; this.quiet = performance.now();
    this.listeners = [];
    els.caption.onclick = () => this.hush();
    if ('speechSynthesis' in window) { speechSynthesis.getVoices(); speechSynthesis.addEventListener('voiceschanged', () => speechSynthesis.getVoices()); }
    if (this.mode === 'studio') setTimeout(() => this.start(), 1200);
  }
  static get VOICES() { return VOICES; }
  get on() { return this.mode !== 'off'; }
  get gapFactor() { return { much: 0.55, some: 1, little: 2.2 }[this.talk]; }
  save() { this.store.set('narrator', { mode: this.mode, talk: this.talk, voice: this.voice }); }
  setMode(m) { this.mode = m; this.save(); if (!this.on) this.hush(); if (m === 'studio') this.start(); this.draw(); }
  setTalk(t) { this.talk = t; this.save(); }
  setVoice(v) { this.voice = v; this.save(); if (this.worker && this.state === 'ready') this.say({ text: 'Hello, darling. This is my studio voice.', prio: 9 }, true); }
  draw() { if (this.onState) this.onState(this); }

  // ---- on the screen: written out as it is said

  caption(text, ms) {
    const { caption, text: el } = this.els;
    clearTimeout(this.capTimer); clearInterval(this.typeTimer);
    if (!text) { caption.classList.remove('show'); el.textContent = ''; return; }
    el.textContent = '';
    caption.classList.add('show');
    const chars = [...text], per = Math.max(14, Math.min(45, (ms || text.length * 52) / chars.length));
    let i = 0;
    this.typeTimer = setInterval(() => {
      i += 1; el.textContent = chars.slice(0, i).join('');
      if (this.mode === 'text' && /[aeiouy]/i.test(chars[i - 1] || '')) this.orb.pulse(0.45 + Math.random() * 0.35);
      if (i >= chars.length) { clearInterval(this.typeTimer); if (this.mode === 'text') this.orb.set('idle'); }
    }, per);
    if (this.mode === 'text') this.orb.set('speaking');
    this.capTimer = setTimeout(() => caption.classList.remove('show'), 4200 + text.length * 62);
  }

  // a line: { text, prio, focus, ghost } – shown, spoken, and passed to whoever listens (the sky)
  say(item, urgent = false) {
    if (!this.on || !item || !item.text) return;
    this.lastAt = performance.now();
    this.quiet = performance.now() + Math.min(9000, item.text.length * 55);
    if (this.mode === 'text' || (this.mode === 'studio' && this.state !== 'ready')) { this.show(item); return; }
    const q = { ...item, at: performance.now(), urgent };
    if (urgent) this.queue.unshift(q); else this.queue.push(q);
    while (this.queue.length > 2) { const k = this.queue.findIndex((x) => !x.urgent); this.queue.splice(k >= 0 ? k : this.queue.length - 1, 1); }
    if (urgent && this.speaking) this.stopVoice();
    this.pump();
  }
  show(item, ms) {
    this.caption(item.text, ms);
    for (const f of this.listeners) f(item, ms || 4200 + item.text.length * 62);
  }
  onSay(f) { this.listeners.push(f); }

  async pump() {
    if (this.speaking) return;
    let item;
    do { item = this.queue.shift(); } while (item && performance.now() - item.at > STALE_MS);
    if (!item) return;
    this.speaking = true;
    try {
      if (this.mode === 'browser') await this.speakBrowser(item);
      else if (this.mode === 'studio' && this.state === 'ready') {
        const res = await this.synth(speakable(item.text));
        if (res && this.mode === 'studio') { this.show(item, (res.pcm.length / res.sampleRate) * 1000); await this.play(res.pcm, res.sampleRate); } else this.show(item);
      } else this.show(item);
    } catch (e) { console.warn('narrator:', e); }
    this.speaking = false; this.orb.set('idle');
    this.quiet = performance.now();
    setTimeout(() => this.pump(), GAP_MS);
  }

  // ---- the browser's voice

  pickVoice() {
    const vs = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
    const pref = ['Samantha', 'Karen', 'Moira', 'Serena', 'Google UK English Female', 'Microsoft Sonia', 'Microsoft Libby', 'Microsoft Aria', 'Daniel'];
    for (const p of pref) { const v = vs.find((x) => x.name.includes(p)); if (v) return v; }
    return vs[0] || null;
  }
  speakBrowser(item) {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) { this.show(item); resolve(); return; }
      const u = new SpeechSynthesisUtterance(speakable(item.text));
      u.lang = 'en-GB';
      const v = this.pickVoice(); if (v) u.voice = v;
      u.rate = 1.0; u.pitch = 1.05;
      let done = false, started = false; const end = () => { if (!done) { done = true; if (!started) this.show(item); resolve(); } };
      u.onstart = () => { started = true; this.orb.set('speaking'); this.show(item, item.text.length * 62); };
      u.onboundary = () => this.orb.pulse(0.55 + Math.random() * 0.4);
      u.onend = end; u.onerror = end;
      this.utter = u;
      speechSynthesis.speak(u);
      // (and the orb keeps moving between the words)
      const t = setInterval(() => { if (done) clearInterval(t); else this.orb.pulse(0.25 + Math.random() * 0.3); }, 120);
      setTimeout(end, 4000 + item.text.length * 110);
    });
  }

  // ---- Supertonic (as in backgammon)

  start() {
    if (this.state === 'ready' || this.state === 'loading') { this.draw(); return; }
    this.state = 'loading'; this.progress = 0;
    const fail = (why) => { this.state = 'error'; this.error = why; if (this.worker) this.worker.terminate(); this.worker = null; this.draw(); };
    try { this.worker = new Worker(new URL('./voice-worker.js', import.meta.url)); } catch (e) { fail(String(e.message || e)); return; }
    this.worker.onmessage = (ev) => this.message(ev.data, fail);
    this.worker.onerror = (e) => fail(e.message || 'it could not be loaded (offline?)');
    this.worker.postMessage({ t: 'load', voice: this.voice });
    this.draw();
  }
  message(m, fail) {
    if (m.t === 'progress') { this.progress = Math.min(1, m.loaded / m.total); const now = performance.now(); if (now - (this.lastDraw || 0) > 400) { this.lastDraw = now; this.draw(); } }
    else if (m.t === 'ready') { this.state = 'ready'; this.backend = m.backend; this.draw(); if (this.mode === 'studio') this.toast('Celeste’s studio voice is ready'); this.pump(); }
    else if (m.t === 'error') fail(m.text);
    else if (m.t === 'audio' || m.t === 'fail') { const p = this.pending.get(m.id); this.pending.delete(m.id); if (p) p(m.t === 'audio' ? m : null); }
  }
  synth(text) {
    const job = this.tail.then(() => new Promise((resolve) => {
      if (this.mode !== 'studio' || this.state !== 'ready') { resolve(null); return; }
      const id = this.nextId++;
      this.pending.set(id, resolve);
      this.orb.set('thinking');
      this.worker.postMessage({ t: 'say', id, text, lang: 'en', voice: this.voice, steps: STEPS, speed: SPEED });
      setTimeout(() => { if (this.pending.delete(id)) resolve(null); }, 30000);
    }));
    this.tail = job.catch(() => {});
    return job;
  }
  async play(pcm, sr) {
    const snd = this.sound; snd.init();
    const ac = snd.ctx; if (!ac) return;
    if (ac.state !== 'running') { await ac.resume().catch(() => {}); if (ac.state !== 'running') return; }
    if (!this.chain) {
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3;
      const warm = ac.createBiquadFilter(); warm.type = 'lowshelf'; warm.frequency.value = 220; warm.gain.value = 2.5;
      const verb = ac.createConvolver(), len = Math.floor(ac.sampleRate * 1.3), ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
      verb.buffer = ir;
      const wet = ac.createGain(), dry = ac.createGain(); wet.gain.value = 0.16; dry.gain.value = 0.95;
      this.analyser = ac.createAnalyser(); this.analyser.fftSize = 512;
      warm.connect(comp); comp.connect(dry).connect(snd.master); comp.connect(verb).connect(wet).connect(snd.master); comp.connect(this.analyser);
      this.chain = warm; this.abuf = new Float32Array(this.analyser.fftSize);
    }
    const buf = ac.createBuffer(1, pcm.length, sr); buf.copyToChannel(pcm, 0);
    const src = (this.src = ac.createBufferSource()), g = (this.srcGain = ac.createGain());
    src.buffer = buf; src.connect(g); g.connect(this.chain);
    this.orb.set('speaking');
    const meter = setInterval(() => { this.analyser.getFloatTimeDomainData(this.abuf); let s = 0; for (const x of this.abuf) s += x * x; this.orb.pulse(Math.min(1, Math.sqrt(s / this.abuf.length) * 6)); }, 33);
    await new Promise((r) => { src.onended = r; src.start(); setTimeout(r, buf.duration * 1000 + 3000); });
    clearInterval(meter);
    this.src = null;
  }
  stopVoice() {
    if (this.mode === 'browser' && 'speechSynthesis' in window) speechSynthesis.cancel();
    if (this.src) { const t = this.sound.ctx.currentTime; try { this.srcGain.gain.setTargetAtTime(0, t, 0.05); this.src.stop(t + 0.25); } catch { /* ended */ } }
  }
  hush() { this.queue = []; this.caption(''); this.stopVoice(); this.orb.set('idle'); }

  // quiet for long enough for another remark?
  idleDue() {
    if (!this.on || this.speaking || this.queue.length || document.hidden) return false;
    return performance.now() - Math.max(this.quiet, this.lastAt) > IDLE_MS * this.gapFactor;
  }
  // a live remark (the sky moving): the lesser, the longer since the last
  wants(prio) {
    const gap = performance.now() - this.lastAt;
    const need = (prio >= 8 ? 0 : prio >= 6 ? 4000 : prio >= 4 ? 10000 : 16000) * this.gapFactor;
    return this.on && gap >= need && !(this.talk === 'little' && prio < 5);
  }
}
