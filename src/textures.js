// Canvas-drawn textures: planet skins, cartoon faces, glows, labels.
import * as THREE from '../vendor/three.module.min.js';

const VS15 = '︎'; // (the text form of ♈ and friends, not the emoji)
export const textGlyph = (s) => [...s].map((c) => (/[☀-⛿]/.test(c) ? c + VS15 : c)).join('');
const SYMBOL_FONT = '"Apple Symbols", "Segoe UI Symbol", "Noto Sans Symbols 2", "DejaVu Sans", serif';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

let rngSeed = 7;
const rnd = () => { rngSeed = (rngSeed * 16807) % 2147483647; return rngSeed / 2147483647; };

export function glow(color = 0xffffff, soft = 0.5) {
  const [c, g] = canvas(128, 128), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64), col = new THREE.Color(color);
  const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
  grd.addColorStop(0, `rgba(${rgb},1)`); grd.addColorStop(soft * 0.5, `rgba(${rgb},.45)`); grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return tex(c);
}

export function rays(color = 0xffcc33, n = 14) {
  const [c, g] = canvas(256, 256);
  g.translate(128, 128);
  for (let i = 0; i < n; i++) {
    g.rotate((Math.PI * 2) / n);
    const grd = g.createLinearGradient(0, 30, 0, 126);
    grd.addColorStop(0, css(color)); grd.addColorStop(1, 'rgba(255,200,60,0)');
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(-12, 30); g.quadraticCurveTo(0, 90 + (i % 2) * 30, 0, 126); g.quadraticCurveTo(0, 90, 12, 30); g.fill();
  }
  return tex(c);
}

export function ringTex() {
  const [c, g] = canvas(256, 256);
  g.strokeStyle = '#9ff'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 100, 0, Math.PI * 2); g.stroke();
  g.setLineDash([16, 14]); g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 120, 0, Math.PI * 2); g.stroke();
  return tex(c);
}

export function starTex() {
  const [c, g] = canvas(128, 128);
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.15, 'rgba(255,250,220,.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(255,255,240,.9)';
  for (const [w, h] of [[4, 62], [62, 4]]) { g.beginPath(); g.ellipse(64, 64, w, h, 0, 0, Math.PI * 2); g.fill(); }
  return tex(c);
}

export function label(text, { color = '#fff', bg = null, font = 44, glyphFont = false, border = null, weight = 700 } = {}) {
  const t = textGlyph(text), f = `${weight} ${font}px ${glyphFont ? SYMBOL_FONT : '"Trebuchet MS", "Avenir Next", system-ui, sans-serif'}`;
  const [m, mg] = canvas(8, 8); mg.font = f;
  const w = Math.ceil(mg.measureText(t).width) + font * (bg ? 0.9 : 0.3), h = Math.ceil(font * 1.45);
  const [c, g] = canvas(w, h);
  g.font = f; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, h / 2.2); g.fill(); if (border) { g.strokeStyle = border; g.lineWidth = 3; g.stroke(); } }
  g.lineWidth = font / 7; g.strokeStyle = 'rgba(0,0,20,.75)'; if (!bg) g.strokeText(t, w / 2, h / 2 + 2);
  g.fillStyle = color; g.fillText(t, w / 2, h / 2 + 2);
  const texture = tex(c);
  texture.userData = { aspect: w / h };
  return texture;
}

export function labelSprite(text, opts = {}, height = 0.5) {
  const t = label(text, opts);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: opts.depthTest ?? true }));
  s.scale.set(height * t.userData.aspect, height, 1);
  s.userData.height = height;
  return s;
}
export function setLabel(sprite, text, opts = {}) {
  const t = label(text, opts);
  sprite.material.map.dispose(); sprite.material.map = t; sprite.material.needsUpdate = true;
  sprite.scale.set(sprite.userData.height * t.userData.aspect, sprite.userData.height, 1);
}

// ---- planet skins (equirectangular)

export function skin(name) {
  const [c, g] = canvas(1024, 512);
  g.scale(2, 2);
  const band = (cols, wob = 6) => { const n = cols.length; for (let i = 0; i < n; i++) { g.fillStyle = cols[i]; g.beginPath(); g.moveTo(0, (i * 256) / n); for (let x = 0; x <= 512; x += 16) g.lineTo(x, (i * 256) / n + Math.sin(x / 40 + i) * wob); g.lineTo(512, 256); g.lineTo(0, 256); g.fill(); } };
  const craters = (n, col, rim) => { for (let i = 0; i < n; i++) { const x = rnd() * 512, y = 30 + rnd() * 196, r = 4 + rnd() * 16; g.fillStyle = col; g.beginPath(); g.ellipse(x, y, r * 1.3, r, 0, 0, 7); g.fill(); g.strokeStyle = rim; g.lineWidth = 2; g.stroke(); } };
  switch (name) {
    case 'Sun': { const grd = g.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, '#ffe25a'); grd.addColorStop(0.5, '#ffb627'); grd.addColorStop(1, '#ff8a1f'); g.fillStyle = grd; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,${200 + rnd() * 55},90,.35)`; g.beginPath(); g.arc(rnd() * 512, rnd() * 256, 4 + rnd() * 14, 0, 7); g.fill(); } break; }
    case 'Moon': g.fillStyle = '#e8e6f0'; g.fillRect(0, 0, 512, 256); craters(40, '#c9c6d6', '#f6f5fb'); break;
    case 'Mercury': g.fillStyle = '#c7a98a'; g.fillRect(0, 0, 512, 256); craters(55, '#a88a6d', '#dcc4a8'); break;
    case 'Venus': band(['#fff0c9', '#ffe0a6', '#ffd2b0', '#ffe9c4', '#f9d59a', '#ffeccf'], 14); break;
    case 'Mars': { g.fillStyle = '#e0553a'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(120,30,20,.45)'; g.beginPath(); g.ellipse(rnd() * 512, 50 + rnd() * 156, 10 + rnd() * 40, 6 + rnd() * 16, rnd() * 3, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 16); g.fillRect(0, 242, 512, 14); break; }
    case 'Jupiter': band(['#f3dcb6', '#d9a06b', '#f7e5c8', '#c77d4a', '#efd2a8', '#b86d3e', '#f2dcbc', '#d8a272', '#f5e3c6'], 5); g.fillStyle = '#c4412b'; g.beginPath(); g.ellipse(330, 165, 34, 18, 0, 0, 7); g.fill(); g.strokeStyle = '#f4c7a0'; g.lineWidth = 4; g.stroke(); break;
    case 'Saturn': band(['#f6e6b5', '#e8cf8e', '#f3e1a8', '#d9bb73', '#f2e0ad', '#e5c98a'], 3); break;
    default: g.fillStyle = '#ccc'; g.fillRect(0, 0, 512, 256);
  }
  // fine grain: the surface up close
  for (let i = 0; i < 6000; i++) { const l = rnd() < 0.5; g.fillStyle = l ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.06)'; g.fillRect(rnd() * 512, rnd() * 256, 0.5 + rnd() * 1.5, 0.5 + rnd()); }
  if (name === 'Jupiter' || name === 'Saturn' || name === 'Venus') for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${rnd() < 0.5 ? '255,250,235' : '120,60,30'},${0.08 + rnd() * 0.1})`; g.lineWidth = 0.5 + rnd() * 1.5; const y = rnd() * 256; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 512; x += 8) g.lineTo(x, y + Math.sin(x / (20 + rnd() * 30) + i) * 2.5); g.stroke(); }
  return tex(c);
}

// ---- faces: eyes and mouth only (the planet shows through)

const FACE = {
  Sun: { glasses: 'shades', mouth: 'grin' },
  Moon: { lids: true, mouth: 'o' },
  Mercury: { mouth: 'tongue', look: 1 },
  Venus: { lashes: true, blush: '#ff7aa8', mouth: 'lips' },
  Mars: { brows: 'angry', mouth: 'teeth' },
  Jupiter: { brows: 'bushy', blush: '#ff9b7a', mouth: 'grin' },
  Saturn: { glasses: 'round', brows: 'stern', mouth: 'flat' },
};

export function face(name, expr = 'open') {
  const [c, g] = canvas(256, 256), f = FACE[name] || {}, L = 84, R = 172, Y = 104;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const ink = '#1d1030';
  // eyes
  const eye = (x) => {
    if (expr === 'sleep') { g.strokeStyle = ink; g.lineWidth = 8; g.beginPath(); g.arc(x, Y - 4, 18, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); return; }
    if (expr === 'blink') { g.strokeStyle = ink; g.lineWidth = 8; g.beginPath(); g.moveTo(x - 20, Y); g.lineTo(x + 20, Y); g.stroke(); return; }
    if (expr === 'happy') { g.strokeStyle = ink; g.lineWidth = 9; g.beginPath(); g.arc(x, Y + 10, 20, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke(); return; }
    if (expr === 'dizzy') { g.strokeStyle = ink; g.lineWidth = 5; g.beginPath(); for (let a = 0; a < 14; a += 0.2) { const r = a * 1.6; g.lineTo(x + Math.cos(a) * r, Y + Math.sin(a) * r); } g.stroke(); return; }
    g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 6; g.beginPath(); g.ellipse(x, Y, 24, 29, 0, 0, 7); g.fill(); g.stroke();
    const lx = (f.look || 0) * 7;
    g.fillStyle = ink; g.beginPath(); g.arc(x + 3 + lx, Y + 6, 12, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 7 + lx, Y + 1, 4.5, 0, 7); g.fill();
    if (f.lids) { g.fillStyle = '#d6d3e4'; g.beginPath(); g.ellipse(x, Y - 10, 27, 22, 0, Math.PI, 2 * Math.PI); g.fill(); g.strokeStyle = ink; g.lineWidth = 6; g.beginPath(); g.moveTo(x - 25, Y - 8); g.lineTo(x + 25, Y - 8); g.stroke(); }
    if (f.lashes) { g.strokeStyle = ink; g.lineWidth = 5; for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(x + k * 13, Y - 27); g.lineTo(x + k * 19, Y - 42); g.stroke(); } }
  };
  eye(L); eye(R);
  if (f.blush) { g.fillStyle = f.blush; g.globalAlpha = 0.55; for (const x of [L - 16, R + 16]) { g.beginPath(); g.ellipse(x, Y + 46, 20, 11, 0, 0, 7); g.fill(); } g.globalAlpha = 1; }
  if (f.glasses === 'shades' && expr !== 'sleep') {
    g.fillStyle = '#16121f'; for (const x of [L, R]) { g.beginPath(); g.roundRect(x - 34, Y - 22, 68, 46, 16); g.fill(); }
    g.strokeStyle = '#16121f'; g.lineWidth = 9; g.beginPath(); g.moveTo(L + 30, Y - 8); g.lineTo(R - 30, Y - 8); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.55)'; for (const x of [L, R]) { g.beginPath(); g.ellipse(x - 12, Y - 8, 10, 5, -0.5, 0, 7); g.fill(); }
  }
  if (f.glasses === 'round') { g.strokeStyle = '#3b2a18'; g.lineWidth = 7; for (const x of [L, R]) { g.beginPath(); g.arc(x, Y, 34, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(L + 34, Y); g.lineTo(R - 34, Y); g.stroke(); }
  if (f.brows && expr !== 'sleep') {
    g.strokeStyle = ink; g.lineWidth = f.brows === 'bushy' ? 14 : 10;
    const b = f.brows === 'angry' ? [[L - 26, Y - 48, L + 22, Y - 30], [R + 26, Y - 48, R - 22, Y - 30]] : f.brows === 'stern' ? [[L - 26, Y - 46, L + 24, Y - 44], [R - 24, Y - 54, R + 26, Y - 44]] : [[L - 26, Y - 42, L + 22, Y - 50], [R - 22, Y - 50, R + 26, Y - 42]];
    for (const [a, b1, c1, d] of b) { g.beginPath(); g.moveTo(a, b1); g.lineTo(c1, d); g.stroke(); }
  }
  // mouth
  const M = 182; g.strokeStyle = ink; g.lineWidth = 8;
  const mouth = expr === 'sleep' ? 'o' : expr === 'dizzy' ? 'wavy' : expr === 'happy' ? 'open' : f.mouth;
  switch (mouth) {
    case 'o': g.fillStyle = '#5a1530'; g.beginPath(); g.ellipse(128, M, 11, 14, 0, 0, 7); g.fill(); g.stroke(); break;
    case 'wavy': g.beginPath(); for (let x = -36; x <= 36; x += 4) g.lineTo(128 + x, M + Math.sin(x / 6) * 6); g.stroke(); break;
    case 'flat': g.beginPath(); g.moveTo(100, M); g.lineTo(156, M - 3); g.stroke(); break;
    case 'teeth': g.fillStyle = '#fff'; g.beginPath(); g.roundRect(94, M - 14, 68, 28, 8); g.fill(); g.stroke(); g.lineWidth = 4; for (const x of [111, 128, 145]) { g.beginPath(); g.moveTo(x, M - 14); g.lineTo(x, M + 14); g.stroke(); } g.beginPath(); g.moveTo(94, M); g.lineTo(162, M); g.stroke(); break;
    case 'tongue': g.beginPath(); g.arc(128, M - 18, 34, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); g.fillStyle = '#ff6b8a'; g.beginPath(); g.ellipse(140, M + 16, 11, 12, 0, 0, 7); g.fill(); g.lineWidth = 5; g.stroke(); break;
    case 'lips': g.fillStyle = '#e8336b'; g.beginPath(); g.moveTo(102, M - 4); g.quadraticCurveTo(128, M + 22, 154, M - 4); g.quadraticCurveTo(128, M + 4, 102, M - 4); g.fill(); break;
    case 'open': g.fillStyle = '#5a1530'; g.beginPath(); g.moveTo(94, M - 14); g.quadraticCurveTo(128, M + 44, 162, M - 14); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#ff7a9a'; g.beginPath(); g.ellipse(128, M + 10, 14, 7, 0, 0, 7); g.fill(); break;
    default: { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(90, M - 16); g.quadraticCurveTo(128, M + 38, 166, M - 16); g.closePath(); g.fill(); g.stroke(); }
  }
  return tex(c);
}

export function wingTex() {
  const [c, g] = canvas(128, 128);
  g.fillStyle = '#fff'; g.strokeStyle = '#7a8fb5'; g.lineWidth = 4;
  for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(40 + i * 14, 70 - i * 10, 46 - i * 6, 13, -0.6 - i * 0.12, 0, 7); g.fill(); g.stroke(); }
  return tex(c);
}

export function crownTex() {
  const [c, g] = canvas(128, 96);
  g.fillStyle = '#ffd23f'; g.strokeStyle = '#8a5a00'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(10, 86); g.lineTo(14, 26); g.lineTo(40, 56); g.lineTo(64, 12); g.lineTo(88, 56); g.lineTo(114, 26); g.lineTo(118, 86); g.closePath(); g.fill(); g.stroke();
  for (const [x, y, col] of [[64, 66, '#e8336b'], [34, 72, '#4aa8ff'], [94, 72, '#6fcf6a']]) { g.fillStyle = col; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
  return tex(c);
}

export function satRingTex() {
  const [c, g] = canvas(512, 8);
  for (let x = 0; x < 512; x++) { const v = 0.55 + 0.45 * Math.sin(x / 9) * Math.sin(x / 31); g.fillStyle = `rgba(${230},${200 + v * 40},${140 + v * 60},${x < 40 || (x > 300 && x < 320) ? 0.1 : 0.85})`; g.fillRect(x, 0, 1, 8); }
  return tex(c);
}

export function coinTex() {
  const [c, g] = canvas(128, 128);
  const grd = g.createRadialGradient(50, 44, 10, 64, 64, 64); grd.addColorStop(0, '#fff2a8'); grd.addColorStop(1, '#d49a12');
  g.fillStyle = grd; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
  g.strokeStyle = '#8a5a00'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.stroke();
  g.lineWidth = 8; g.beginPath(); g.moveTo(30, 30); g.lineTo(98, 98); g.moveTo(98, 30); g.lineTo(30, 98); g.stroke();
  return tex(c);
}

// a flat painting of deep space, for the isometric view (a cube map shows one colour to parallel rays)
export function nebula() {
  const W = 1600, H = 1000, [c, g] = canvas(W, H);
  const bg = g.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, W * 0.7);
  bg.addColorStop(0, '#120a2e'); bg.addColorStop(1, '#03020a'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W, y = rnd() * H, r = 120 + rnd() * 320, col = ['92,30,140', '20,90,140', '140,60,40', '60,30,120'][i % 4];
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${col},.16)`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < 1400; i++) { const a = rnd(); g.fillStyle = `rgba(255,${235 + a * 20},${220 + a * 35},${0.25 + a * 0.6})`; const s = a > 0.97 ? 2.2 : a > 0.85 ? 1.4 : 0.8; g.fillRect(rnd() * W, rnd() * H, s, s); }
  g.globalCompositeOperation = 'source-over';
  return tex(c);
}
