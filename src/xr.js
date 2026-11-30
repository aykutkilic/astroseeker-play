// Looking at the sky in a headset (WebXR, immersive-vr), as billiards does: a rig in
// the scene holds the headset's camera, both controllers and a board that says what the
// page would show on screen (the page's buttons and panels are not there in a headset).
//
// Two places to be, swapped with B / Y:
// - inside: standing on the island where the astrologer stands, the real size (1 unit
//   is a metre, the island's top is the floor), with the sky dome all round you;
// - outside: the snow globe in front of you, about a metre across – the rig is scaled
//   up, so the world looks small – and a turn walks you round it.
// The rig only ever moves in steps (a turn, a swap), never smoothly.
import * as THREE from '../vendor/three.module.min.js';

const FWD = new THREE.Vector3(0, 0, -1), UP = new THREE.Vector3(0, 1, 0);
const GLOBE = { scale: 20, ahead: 1.25, high: 0.9 }; // outside: the R = 10 globe at 1/20, its island top 1.25 m ahead, 0.9 m up
const yawOf = (x, z) => Math.atan2(-x, -z);           // three's: 0 looks down -z

export class VR {
  constructor(sky) {
    this.sky = sky;
    const r = (this.r = sky.renderer);
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local-floor');
    this.rig = new THREE.Group();
    this.cam = new THREE.PerspectiveCamera(70, 1, 0.02, 1500);
    this.rig.add(this.cam);
    sky.scene.add(this.rig);
    sky.xrCam = this.cam;
    this.mode = 'inside';
    this.yaw = { inside: 0, globe: 0 };
    this.hands = [0, 1].map((i) => this.makeHand(i));
    this.board = new Board();
    this.rig.add(this.board.mesh);
    this.session = null; this.starting = false;
    this.fresh = 0; // frames until the head's pose is known (then the rig is placed)
    this.onStart = null; this.onEnd = null;
    this.head = new THREE.Vector3();
    // (the renderer's own end of a session, after it has let go of the headset)
    r.xr.addEventListener('sessionend', () => this.ended());
  }

  get on() { return this.r.xr.isPresenting; }
  get scale() { return this.mode === 'globe' ? GLOBE.scale : 1; }

  async supported() {
    if (!navigator.xr || !navigator.xr.isSessionSupported) return false;
    try { return await navigator.xr.isSessionSupported('immersive-vr'); } catch { return false; }
  }

  async start() {
    if (this.session || this.starting) return;
    this.starting = true;
    try {
      const s = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] });
      if (this.r.xr.setFoveation) this.r.xr.setFoveation(1);
      await this.r.xr.setSession(s);
      this.session = s;
      this.fresh = 3;
      this.mode = 'inside';
      if (this.onStart) this.onStart();
    } finally { this.starting = false; }
  }
  stop() { if (this.session) this.session.end(); }
  ended() {
    if (!this.session) return;
    this.session = null;
    this.board.mesh.visible = false;
    this.rig.position.set(0, 0, 0); this.rig.rotation.set(0, 0, 0); this.rig.scale.setScalar(1);
    if (this.onEnd) this.onEnd();
  }
  // the eye's height in pixels, for the size of the stars (0 if not known)
  eyePixels() {
    const l = this.r.xr.getBaseLayer && this.r.xr.getBaseLayer();
    return (l && (l.textureHeight || l.framebufferHeight)) || 0;
  }

  // ---- the hands -------------------------------------------------------------

  makeHand(i) {
    const grip = this.r.xr.getControllerGrip(i), ray = this.r.xr.getController(i);
    const h = { i, grip, ray, src: null, live: false, origin: new THREE.Vector3(), dir: new THREE.Vector3(), held: {}, down: {}, flick: [0, 0], was: [0, 0], at: null };
    grip.addEventListener('connected', (e) => { h.src = e.data; });
    grip.addEventListener('disconnected', () => { h.src = null; h.live = false; });
    // a little wand in the hand, and a pointer out of it
    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.12, 10), new THREE.MeshBasicMaterial({ color: 0x5b3fb0 }));
    wand.rotation.x = Math.PI / 2; wand.position.z = -0.02;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
    tip.position.z = -0.085;
    grip.add(wand, tip);
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
    h.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x9ff8ff, transparent: true, opacity: 0.55, depthTest: false }));
    h.line.renderOrder = 99;
    ray.add(h.line);
    this.rig.add(grip, ray);
    return h;
  }

  // the hands this frame: where they point, which buttons (held, just down), and
  // the stick's flicks (-1, 0, 1 once per push)
  poll() {
    for (const h of this.hands) {
      const gp = h.src && h.src.gamepad;
      h.live = !!gp; h.down = {};
      h.line.visible = h.live;
      if (!gp) continue;
      h.ray.getWorldPosition(h.origin);
      h.dir.copy(FWD).applyQuaternion(h.ray.getWorldQuaternion(tmpQ)).normalize();
      const b = gp.buttons, btn = (k) => !!(b[k] && (b[k].pressed || b[k].value > 0.6));
      const now = { trigger: btn(0), squeeze: btn(1), stick: btn(3), a: btn(4), b: btn(5) };
      for (const k in now) { if (now[k] && !h.held[k]) h.down[k] = true; h.held[k] = now[k]; }
      // (xr-standard: the thumbstick on axes 2 and 3; some have only 0 and 1)
      const ax = gp.axes.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp.axes[0] || 0, gp.axes[1] || 0];
      h.flick = [0, 1].map((k) => {
        const v = ax[k] || 0;
        if (Math.abs(v) < 0.3) h.was[k] = 0;
        if (Math.abs(v) > 0.7 && !h.was[k]) { h.was[k] = 1; return Math.sign(v); }
        return 0;
      });
    }
  }
  // what a hand points at (sky.pickRay's), with its pointer drawn up to it
  aim(h) {
    h.at = this.sky.pickRay(h.origin, h.dir, this.cam);
    h.line.scale.z = h.at ? Math.max(0.05, h.at.distance / this.scale) : 3;
    h.line.material.color.setHex(h.at ? 0xffd36a : 0x9ff8ff);
    h.line.material.opacity = h.at ? 0.95 : 0.45;
    return h.at;
  }
  pulse(h, k = 0.4, ms = 25) {
    const act = h && h.src && h.src.gamepad && h.src.gamepad.hapticActuators && h.src.gamepad.hapticActuators[0];
    if (!act || !act.pulse) return;
    try { const p = act.pulse(k, ms); if (p && p.catch) p.catch(() => {}); } catch { /* no rumble here */ }
  }

  // ---- where you are ---------------------------------------------------------

  headYaw() { const f = FWD.clone().applyQuaternion(this.cam.quaternion); return yawOf(f.x, f.z); }
  headWorld() { return this.cam.getWorldPosition(this.head); }
  // the head to world x, z, looking along yaw, with the room's floor at world y = floor
  put(x, z, yaw, floor, s) {
    const h = this.cam.position, rot = yaw - this.headYaw();
    const off = new THREE.Vector3(h.x, 0, h.z).applyAxisAngle(UP, rot).multiplyScalar(s);
    this.rig.position.set(x - off.x, floor, z - off.z);
    this.rig.rotation.set(0, rot, 0);
    this.rig.scale.setScalar(s);
    this.rig.updateMatrixWorld(true);
  }
  // inside or outside, facing yaw (inside: the yaw to look along; outside: from where you look at the globe)
  place(mode = this.mode, yaw = this.yaw[mode]) {
    this.mode = mode; this.yaw[mode] = yaw;
    if (mode === 'inside') {
      // (where you stand in the room is where the astrologer stands)
      this.put(0, 0, yaw, 0, 1);
      this.putBoard(1.3, 0.95, 0.5);
    } else {
      const s = GLOBE.scale, d = GLOBE.ahead * s;
      this.put(Math.sin(yaw) * d, Math.cos(yaw) * d, yaw, -GLOBE.high * s, s);
      this.putBoard(0.7, 0.55, 0.8);
    }
  }
  // a snap turn: inside, about yourself; outside, round the globe
  turn(by) { this.place(this.mode, this.yaw[this.mode] + by); }

  // the board, in the room's metres (the rig's own space), ahead of the head and tilted up to it
  putBoard(ahead, y, tilt) {
    const m = this.board.mesh, h = this.cam.position, yaw = this.headYaw();
    m.position.set(h.x - Math.sin(yaw) * ahead, y, h.z - Math.cos(yaw) * ahead);
    m.rotation.set(-tilt, yaw, 0, 'YXZ');
    m.visible = true;
  }
}
const tmpQ = new THREE.Quaternion();

// What the screen tells, written on a board: lines of { text, color, size, bold }
class Board {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024; this.canvas.height = 512;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    this.mesh.renderOrder = 100; // (over everything)
    this.mesh.visible = false;
    this.key = '';
  }
  show(lines) {
    const key = JSON.stringify(lines);
    if (key === this.key) return;
    this.key = key;
    const g = this.canvas.getContext('2d'), W = this.canvas.width, H = this.canvas.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(16, 10, 38, 0.8)';
    roundRect(g, 4, 4, W - 8, H - 8, 28); g.fill();
    g.strokeStyle = 'rgba(190, 170, 255, 0.4)'; g.lineWidth = 3; g.stroke();
    let y = 28;
    for (const l of lines) {
      const size = l.size || 36;
      g.font = `${l.bold ? '700 ' : ''}${size}px "Avenir Next", "Segoe UI", Roboto, Arial, sans-serif`;
      g.fillStyle = l.color || '#f4ecff';
      g.textBaseline = 'top'; g.textAlign = 'center';
      for (const row of wrap(g, l.text || '', W - 80)) {
        if (y + size > H - 16) break;
        g.fillText(row, W / 2, y);
        y += size * 1.22;
      }
      y += 8;
    }
    this.tex.needsUpdate = true;
  }
}
function wrap(g, text, w) {
  const out = [];
  let row = '';
  for (const word of text.split(/\s+/)) {
    const t = row ? row + ' ' + word : word;
    if (row && g.measureText(t).width > w) { out.push(row); row = word; } else row = t;
  }
  if (row) out.push(row);
  return out;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
