// The sky as a snow globe: a little floating island with an astrologer on it, a glass
// dome of sky over it, and the whole celestial sphere turning around them – the zodiac,
// the houses, the stars, the Milky Way, and the seven planets as cartoon characters who
// sleep when they are below the horizon. Everything is placed from the engine's chart.
import * as THREE from '../vendor/three.module.min.js';
import { SIGNS, SIGN_GLYPH, ELEMENT_COLOR, PLANETS, GLYPH, norm, elementOf, signOf } from './astro.js';
import * as T from './textures.js';
import { NOISE } from './orb.js';
import { Post } from './post.js';

export const R = 10;                 // the celestial sphere
const RP = R * 0.86;                 // the planets ride a little inside the glass
const RZ = R * 0.975;                // the zodiac band
const RH = R * 0.93;                 // the house band
const DEG = Math.PI / 180;
const SIZE = { Sun: 0.95, Moon: 0.72, Mercury: 0.46, Venus: 0.6, Mars: 0.56, Jupiter: 0.92, Saturn: 0.78 };
const TINT = { Sun: 0xffc23a, Moon: 0xcfd6ff, Mercury: 0xd9b48a, Venus: 0xffb3d1, Mars: 0xff5a3c, Jupiter: 0xffb070, Saturn: 0xf0d58a, 'North Node': 0x9d7bff, 'South Node': 0x5fd0c0, 'Pars Fortuna': 0xffd23f };
// (a point's size in pixels, for perspective and orthographic cameras alike)
const PSIZE = 'float psz(vec4 mv){ return isOrthographic ? projectionMatrix[1][1] * 14. : projectionMatrix[1][1] * 12.3 / -mv.z; }';
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;

function toonGradient() {
  const d = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}
const GRAD = toonGradient();
const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...extra });
function outline(mesh, s = 1.06, color = 0x140c26) {
  const o = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }));
  o.scale.setScalar(s); mesh.add(o); return o;
}
const eclVec = (lon, lat, r) => { const l = lon * DEG, b = lat * DEG; return new THREE.Vector3(Math.cos(b) * Math.cos(l) * r, Math.cos(b) * Math.sin(l) * r, Math.sin(b) * r); };

export class Sky {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.persp = this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 1200);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 400);
    this.post = new Post(r);
    this.clock = new THREE.Clock();
    this.t = 0;
    this.day = 1; this.sunAlt = 30;
    this.D = null;           // what is shown (eased toward the chart)
    this.chart = null;
    this.focusNames = []; this.focusUntil = 0;
    this.ghost = null;
    this.hover = null;
    this.pickables = [];

    this.eq = new THREE.Group(); this.eq.matrixAutoUpdate = false; this.scene.add(this.eq);
    this.ecl = new THREE.Group(); this.eq.add(this.ecl);

    this.buildSpace();
    this.buildLights();
    this.buildDome();
    this.buildGazerSky();
    this.buildIsland();
    this.buildStars();
    this.buildZodiac();
    this.buildHouses();
    this.buildPlanets();
    this.buildAngles();
    this.buildFx();
    this.controls = new Controls(canvas, this);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    if (this.renderer.xr.isPresenting) return; // (three won't resize while the headset has it)
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.renderer.setSize(w, h, false);
    this.persp.aspect = w / h; this.persp.updateProjectionMatrix();
    // (a tall, narrow screen backs off until the whole globe fits across it)
    const A = w / h, H = 13.5 * Math.max(1, 1.08 / A); Object.assign(this.ortho, { left: -H * A, right: H * A, top: H, bottom: -H }); this.ortho.updateProjectionMatrix();
    this.post.resize(w, h);
  }

  // ---- the parts -----------------------------------------------------------------------

  buildSpace() {
    // deep space around the globe: nebulae and dust
    this.spaceU = { uTime: { value: 0 } };
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: this.spaceU,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `uniform float uTime; varying vec3 vP; ${NOISE}
        float fbm(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a * snoise(p); p *= 2.03; a *= .5; } return s; }
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
        void main(){
          vec3 p = vP;
          vec3 col = mix(vec3(.015,.01,.05), vec3(.04,.02,.10), p.y * .5 + .5);
          float n1 = fbm(p * 2.2 + vec3(0., uTime * .004, 0.)), n2 = fbm(p * 3.1 + 7.);
          col += vec3(.45,.12,.55) * smoothstep(.15, .8, n1) * .45;
          col += vec3(.05,.35,.55) * smoothstep(.2, .85, n2) * .38;
          col += vec3(.9,.5,.3) * pow(smoothstep(.45, .95, n1 * n2 * 2.), 2.) * .25;
          vec3 g = floor(p * 420.); float h = hash(g);
          col += vec3(1.) * step(.9975, h) * (.5 + .5 * sin(uTime * 2. + h * 90.));
          gl_FragColor = vec4(pow(col, vec3(2.2)), 1.);
        }`,
    });
    // (drawn once into a cube map: a lot of noise per pixel, and it hardly moves)
    const bg = new THREE.Scene(); bg.add(new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), m));
    const rt = new THREE.WebGLCubeRenderTarget(1024); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const cc = new THREE.CubeCamera(1, 1000, rt);
    this.spaceU.uTime.value = 40; cc.update(this.renderer, bg);
    this.bgCube = this.scene.background = rt.texture;
    this.bg2d = T.nebula();
    m.dispose();
  }

  buildLights() {
    this.ambient = new THREE.AmbientLight(0xffffff, 0.75); this.scene.add(this.ambient);
    this.hemi = new THREE.HemisphereLight(0xbfe3ff, 0x3a2a55, 0.6); this.scene.add(this.hemi);
    this.sunLight = new THREE.PointLight(0xfff1d0, 2.4, 0, 0); this.scene.add(this.sunLight);
    this.moonLight = new THREE.DirectionalLight(0x8fa8ff, 0.5); this.moonLight.position.set(-3, 10, 4); this.scene.add(this.moonLight);
    // the Sun's light on the island, with shadows (only while it is up)
    const sh = (this.sunShadow = new THREE.DirectionalLight(0xfff1d0, 1.1));
    sh.castShadow = true; sh.shadow.mapSize.set(1024, 1024); sh.shadow.bias = -0.0015; sh.shadow.normalBias = 0.02;
    Object.assign(sh.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 40 });
    this.scene.add(sh, sh.target);
  }

  buildDome() {
    this.domeU = { uDay: { value: 1 }, uTwi: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 } };
    const vs = 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = isOrthographic ? vec3(0., 0., 1.) : normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
    const dome = new THREE.ShaderMaterial({
      uniforms: this.domeU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: vs,
      fragmentShader: /* glsl */ `uniform float uDay, uTwi, uTime; uniform vec3 uSun; varying vec3 vP; varying vec3 vN; varying vec3 vV;
        void main(){
          vec3 d = normalize(vP); float h = max(d.y, 0.);
          vec3 zen = mix(vec3(.02,.03,.14), vec3(.16,.45,1.), uDay), hor = mix(vec3(.10,.14,.38), vec3(.70,.88,1.), uDay);
          hor = mix(hor, vec3(1.,.48,.30), uTwi * .9); zen = mix(zen, vec3(.28,.20,.55), uTwi * .5);
          vec3 col = mix(hor, zen, pow(h, .55));
          float sd = max(dot(d, normalize(uSun)), 0.);
          col += vec3(1.,.8,.45) * pow(sd, 18.) * (.6 + uTwi) + vec3(1.,.6,.3) * pow(sd, 4.) * uTwi * .5;
          // the glass: a grid of altitude and azimuth, a bright rim
          float alt = asin(clamp(d.y, -1., 1.)) * 57.2958, az = atan(d.x, -d.z) * 57.2958;
          float g = max(1. - smoothstep(0., .35, abs(fract(alt / 30. + .5) - .5) * 30.), 1. - smoothstep(0., .35, abs(fract(az / 30. + .5) - .5) * 30. * cos(alt * .01745)));
          float fres = pow(1. - abs(dot(vN, vV)), 2.5);
          float a = .10 + .22 * (1. - h) + fres * .5 + g * .10;
          col += vec3(.7,.85,1.) * (fres * .55 + g * .25);
          float glint = pow(max(dot(reflect(-vV, vN), normalize(vec3(-.45, .75, .5))), 0.), 70.) + pow(max(dot(reflect(-vV, vN), normalize(vec3(.6, .35, .7))), 0.), 160.) * .6;
          col += vec3(1.) * glint; a += glint * .6;
          gl_FragColor = vec4(col, a * (gl_FrontFacing ? 1. : .55));
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2), dome);
    this.dome.renderOrder = 20; this.scene.add(this.dome);
    // under the horizon: a dim bowl
    const bowl = new THREE.ShaderMaterial({
      uniforms: this.domeU, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: vs,
      fragmentShader: /* glsl */ `varying vec3 vP; varying vec3 vN; varying vec3 vV;
        void main(){ vec3 d = normalize(vP); float fres = pow(1. - abs(dot(vN, vV)), 2.);
          float alt = asin(clamp(d.y,-1.,1.)) * 57.2958; float g = 1. - smoothstep(0., .4, abs(fract(alt / 30. + .5) - .5) * 30.);
          gl_FragColor = vec4(vec3(.25,.2,.55) * (.5 + fres) + g * .15, .05 + fres * .22 + g * .05); }`,
    });
    const b = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 32, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), bowl);
    b.renderOrder = 19; this.scene.add(b);
    // the horizon: a glassy disc with a compass
    this.horizonU = { uDay: this.domeU.uDay, uTime: this.domeU.uTime };
    const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 128), new THREE.ShaderMaterial({
      uniforms: this.horizonU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: /* glsl */ `uniform float uDay, uTime; varying vec2 vP;
        void main(){ float r = length(vP) / ${R.toFixed(1)}; float a = atan(vP.y, vP.x) * 57.2958;
          float rim = smoothstep(.93, 1., r);
          float tick = (1. - smoothstep(0., .5, abs(fract(a / 10. + .5) - .5) * 10. * r * 6.)) * step(.9, r);
          float ring = 1. - smoothstep(0., .012, abs(fract(r * 4. - uTime * .05) - .5) - .47);
          vec3 col = mix(vec3(.12,.10,.32), vec3(.45,.7,.95), uDay) + rim * vec3(.6,.8,1.) + tick * .6;
          gl_FragColor = vec4(col, .16 + rim * .45 + tick * .5 + ring * .05); }`,
    }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = -0.04; disc.renderOrder = 18; this.scene.add(disc); // just under the grass, so the two never fight
    // a glowing ring where sky meets ground
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.06, 8, 160), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.8 }));
    ring.rotation.x = Math.PI / 2; this.scene.add(ring);
    this.compass = [];
    for (const [t, az] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) {
      const s = T.labelSprite(t, { color: t === 'N' ? '#ff8f8f' : '#e8f4ff', font: 64, weight: 800 }, 0.9);
      s.position.set(Math.sin(az * DEG) * (R + 0.9), 0.35, -Math.cos(az * DEG) * (R + 0.9)); this.scene.add(s); this.compass.push(s);
    }
  }

  /** What the stargazer sees from inside: a real sky (blue by day, a glow towards the Sun at
   *  dusk, dark with the nebula showing through at night), drifting clouds, and two ranges of
   *  hills on the horizon. It sits just beyond the glass and fades in with the view. */
  buildGazerSky() {
    this.gazeU = { uDay: this.domeU.uDay, uTwi: this.domeU.uTwi, uSun: this.domeU.uSun, uTime: this.domeU.uTime, uA: { value: 0 } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.gazeU, side: THREE.BackSide, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `uniform float uDay, uTwi, uTime, uA; uniform vec3 uSun; varying vec3 vD; ${NOISE}
        float fbm(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++){ s += a * snoise(p); p *= 2.1; a *= .5; } return s; }
        void main(){
          vec3 d = normalize(vD), sun = normalize(uSun); float y = d.y, h = max(y, 0.);
          float az = atan(d.x, -d.z);
          vec2 sh = normalize(sun.xz + 1e-4), dh = normalize(d.xz + 1e-4); float toward = dot(sh, dh) * .5 + .5;
          float sd = max(dot(d, sun), 0.);
          // the sky
          vec3 zen = mix(vec3(.010,.015,.055), vec3(.10,.32,.88), uDay), hor = mix(vec3(.05,.07,.20), vec3(.60,.80,.98), uDay);
          vec3 dusk = mix(vec3(.50,.30,.62), vec3(1.,.52,.26), pow(toward, 2.5));
          hor = mix(hor, dusk, uTwi); zen = mix(zen, vec3(.12,.12,.38), uTwi * .6);
          vec3 col = mix(hor, zen, pow(h, .45));
          col += vec3(1.,.85,.6) * (pow(sd, 10.) * .35 * uDay + pow(sd, 3.) * .35 * uTwi);
          float a = mix(.30 * pow(1. - h, 4.), .97, uDay); a = max(a, uTwi * .8 * (1. - h * .7));
          // clouds, drifting
          vec2 cp = d.xz / (h + .12) * .55 + vec2(uTime * .012, uTime * .004);
          float c = smoothstep(.05, .65, fbm(vec3(cp, uTime * .01))) * smoothstep(.0, .18, h) * (1. - smoothstep(.8, 1., h));
          vec3 cc = mix(mix(vec3(.22,.24,.40), vec3(1.), uDay), vec3(1.,.66,.48), uTwi * toward);
          cc *= .82 + .18 * smoothstep(.6, 1., sd);
          col = mix(col, cc, c * (.25 + .7 * max(uDay, uTwi))); a = max(a, c * (.35 + .6 * max(uDay, uTwi)));
          gl_FragColor = vec4(col, a * uA);
        }`,
    });
    this.gazerSky = new THREE.Mesh(new THREE.SphereGeometry(R * 1.01, 96, 64), m);
    this.gazerSky.renderOrder = -10; this.gazerSky.visible = false; this.scene.add(this.gazerSky);
    // the hills: a far, hazy range and a near, darker one. They write depth, so whatever is
    // below them (stars, the band, a setting planet) is hidden, as from a real hilltop.
    const hills = new THREE.ShaderMaterial({
      uniforms: this.gazeU, transparent: true, depthWrite: true, side: THREE.BackSide,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `uniform float uDay, uTwi, uA; uniform vec3 uSun; varying vec3 vD; ${NOISE}
        void main(){
          vec3 d = normalize(vD), sun = normalize(uSun); float y = d.y, az = atan(d.x, -d.z);
          float toward = dot(normalize(sun.xz + 1e-4), normalize(d.xz + 1e-4)) * .5 + .5;
          float far = .035 + .06 * (snoise(vec3(cos(az) * 1.7, sin(az) * 1.7, 3.)) * .5 + .5) + .012 * snoise(vec3(cos(az) * 7., sin(az) * 7., 9.));
          float near = .01 + .04 * (snoise(vec3(cos(az) * 2.6, sin(az) * 2.6, 17.)) * .5 + .5) + .008 * snoise(vec3(cos(az) * 11., sin(az) * 11., 5.));
          if (y > far) discard;
          vec3 farC = mix(vec3(.06,.06,.16), vec3(.50,.64,.84), uDay), nearC = mix(vec3(.02,.02,.06), vec3(.18,.40,.30), uDay);
          farC = mix(farC, mix(vec3(.30,.18,.38), vec3(.55,.30,.30), toward), uTwi * .7); nearC = mix(nearC, vec3(.10,.07,.17), uTwi * .7);
          float rim = smoothstep(.01, 0., far - y) * (uTwi * toward * .8 + .12 * uDay + .05);
          vec3 col = farC * (.9 + .1 * smoothstep(far - .06, far, y)) + rim * vec3(1.,.75,.5);
          if (y < near) col = nearC * (.8 + .2 * smoothstep(near - .1, near, y)) + smoothstep(.006, 0., near - y) * .06 * (1. + uDay);
          gl_FragColor = vec4(col, uA);
        }`,
    });
    this.hills = new THREE.Mesh(new THREE.SphereGeometry(R * 0.8, 192, 24, 0, Math.PI * 2, Math.PI / 2 - 0.13, Math.PI / 2 + 0.13), hills);
    this.hills.renderOrder = -9; this.hills.visible = false; this.scene.add(this.hills);
  }

  buildIsland() {
    const g = (this.island = new THREE.Group()); this.scene.add(g);
    this.pondAt = new THREE.Vector3(Math.cos(0.85) * 1.9, 0, Math.sin(0.85) * 1.9);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.1, 0.5, 48), [toon(0x7a5232), toon(0x67c25a), toon(0x5a3a22)]);
    top.position.y = -0.25; top.receiveShadow = true; g.add(top); outline(top, 1.03);
    const rock = new THREE.Mesh(new THREE.ConeGeometry(3.05, 3.4, 12, 3), toon(0x6b4a3a));
    rock.rotation.x = Math.PI; rock.position.y = -2.2;
    const pos = rock.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < 1.6 && y > -1.6) { pos.setX(i, pos.getX(i) * (0.85 + Math.random() * 0.3)); pos.setZ(i, pos.getZ(i) * (0.85 + Math.random() * 0.3)); } }
    rock.geometry.computeVertexNormals(); g.add(rock); outline(rock, 1.03);
    // trees
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + 0.4, d = 1.8 + (i % 3) * 0.35, tr = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.35, 6), toon(0x6b4423)); trunk.position.y = 0.17;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 8), toon(i % 2 ? 0x2f9e5b : 0x3fbf6a)); crown.position.y = 0.7; outline(crown, 1.08);
      trunk.castShadow = crown.castShadow = true; crown.receiveShadow = true;
      tr.add(trunk, crown); tr.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); tr.scale.setScalar(0.8 + (i % 3) * 0.2); g.add(tr); (this.trees ||= []).push(tr);
    }
    // a cottage with a window that lights up at night
    const house = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.65), toon(0xfff1d6)); walls.position.y = 0.28; outline(walls, 1.05);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.5, 4), toon(0xd9534f)); roof.position.y = 0.8; roof.rotation.y = Math.PI / 4; outline(roof, 1.05);
    this.window = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ color: 0xffd36a }));
    this.window.position.set(0, 0.3, 0.33);
    walls.castShadow = roof.castShadow = true; walls.receiveShadow = true;
    house.add(walls, roof, this.window); house.position.set(-1.6, 0, 1.1); house.rotation.y = 0.6; g.add(house);
    this.buildIslandDetail(g);
    // the astrologer, in a pointy hat, with a telescope
    const me = (this.observer = new THREE.Group());
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.85, 16), toon(0x5b3fb0)); robe.position.y = 0.42; outline(robe, 1.06); robe.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), toon(0xffd7b5)); head.position.y = 0.95; outline(head, 1.08);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 16), toon(0x24206b)); hat.position.y = 1.32; hat.rotation.z = 0.15; outline(hat, 1.06);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 20), toon(0x24206b)); brim.position.y = 1.06;
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffe066 })); const a = i * 1.3; s.position.set(Math.cos(a) * 0.12, 1.2 + i * 0.06, Math.sin(a) * 0.12); me.add(s); }
    this.scope = new THREE.Group(); this.scope.position.set(0.12, 0.78, 0);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.7, 12), toon(0xd4a24a)); tube.rotation.x = Math.PI / 2; tube.position.z = 0.25; outline(tube, 1.1);
    this.scope.add(tube); me.add(robe, head, hat, brim, this.scope); g.add(me);
    // the ghost of the astrologer (for "had you been born 20 km to the east…")
    this.ghostMe = me.clone(true);
    this.ghostMe.traverse((o) => { if (o.material) { o.material = new THREE.MeshBasicMaterial({ color: 0x8ff0ff, transparent: true, opacity: 0.35, depthWrite: false }); } });
    this.ghostMe.visible = false; g.add(this.ghostMe);
    // puffy clouds
    this.clouds = [];
    const cm = toon(0xffffff, { transparent: true, opacity: 0.95, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.4 + Math.random() * 0.3, 14, 10), cm); s.position.set((k - 2) * 0.42, Math.random() * 0.25, Math.random() * 0.3); c.add(s); }
      c.userData = { a: (i / 6) * Math.PI * 2, r: 5 + Math.random() * 2, y: 3 + Math.random() * 2.5, v: 0.02 + Math.random() * 0.03 };
      c.scale.setScalar(0.8 + Math.random() * 0.6);
      this.scene.add(c); this.clouds.push(c);
    }
    this.cloudMat = cm;
  }

  buildIslandDetail(g) {
    // a stone circle round the astrologer
    const stone = toon(0x9a96a8);
    for (let i = 0; i < 10; i++) {
      if (i === 7) continue; // (the way in)
      const a = (i / 10) * Math.PI * 2, s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44 + (i % 3) * 0.05, 0.1), stone);
      s.position.set(Math.cos(a) * 0.82, 0.22, Math.sin(a) * 0.82); s.rotation.y = -a; s.rotation.z = (i % 2 ? 1 : -1) * 0.04;
      s.castShadow = s.receiveShadow = true; outline(s, 1.08); g.add(s);
      if (i % 3 === 0 && i < 9) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.44), stone); const b = a + Math.PI / 10; l.position.set(Math.cos(b) * 0.82, 0.5, Math.sin(b) * 0.82); l.rotation.y = -b; l.castShadow = true; outline(l, 1.1); g.add(l); }
    }
    // boulders on the rim
    for (let i = 0; i < 7; i++) { const a = i * 0.93 + 0.1, r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12 + (i % 3) * 0.06, 0), toon(0x8a8296)); r.position.set(Math.cos(a) * 2.78, 0.06, Math.sin(a) * 2.78); r.rotation.set(i, i * 2, 0); r.castShadow = true; outline(r, 1.1); g.add(r); }
    // flowers
    const F = 140, fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 6, 5), new THREE.MeshToonMaterial({ gradientMap: GRAD }), F), m = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0, k = 0; i < 400 && k < F; i++) {
      const a = Math.random() * Math.PI * 2, d = 1.05 + Math.random() * 1.85, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (Math.hypot(x + 1.6, z - 1.1) < 0.6 || Math.hypot(x - this.pondAt.x, z - this.pondAt.z) < 0.6) continue;
      m.makeTranslation(x, 0.03, z); fl.setMatrixAt(k, m); fl.setColorAt(k, col.setHex([0xff7ab8, 0xffe066, 0xffffff, 0xb48bff, 0xff9a5c][k % 5])); k++;
    }
    g.add(fl);
    // a pond, a brook and a waterfall over the edge
    this.waterU = { uTime: { value: 0 } };
    const water = (alpha = 0.9) => new THREE.ShaderMaterial({ uniforms: this.waterU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform float uTime; varying vec2 vU; void main(){ float w = sin(vU.x * 30. + uTime * 2.) * sin(vU.y * 24. - uTime * 3.); vec3 c = mix(vec3(.15,.55,.9), vec3(.75,.95,1.), smoothstep(.6, 1., w)); gl_FragColor = vec4(c, ${alpha.toFixed(2)}); }` });
    const pa = this.pondAt, pond = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), water());
    pond.rotation.x = -Math.PI / 2; pond.position.set(pa.x, 0.012, pa.z); g.add(pond);
    const edgeA = Math.atan2(pa.z, pa.x), len = 3.02 - Math.hypot(pa.x, pa.z);
    const brook = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.18), water());
    brook.rotation.x = -Math.PI / 2; brook.rotation.z = -edgeA; brook.position.set(Math.cos(edgeA) * (Math.hypot(pa.x, pa.z) + len / 2), 0.014, Math.sin(edgeA) * (Math.hypot(pa.x, pa.z) + len / 2)); g.add(brook);
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 3.4, 1, 1), new THREE.ShaderMaterial({ uniforms: this.waterU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; vec3 p = position; p.z += (1. - uv.y) * (1. - uv.y) * .35; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.); }',
      fragmentShader: 'uniform float uTime; varying vec2 vU; void main(){ float s = fract(vU.x * 3. + sin(vU.x * 20.) * .2 + (vU.y + uTime * 1.4) * 2.); float streak = smoothstep(.0, .2, s) * smoothstep(1., .5, s); vec3 c = mix(vec3(.4,.75,1.), vec3(1.), streak); gl_FragColor = vec4(c, (.55 + .35 * streak) * smoothstep(0., .35, vU.y) * smoothstep(.0, .15, vU.x) * smoothstep(1., .85, vU.x)); }' }));
    fall.position.set(Math.cos(edgeA) * 3.08, -1.7, Math.sin(edgeA) * 3.08); fall.rotation.y = -edgeA + Math.PI / 2; g.add(fall);
    this.fallFoot = new THREE.Vector3(Math.cos(edgeA) * 3.35, -3.3, Math.sin(edgeA) * 3.35);
    // little rocks floating under the island
    this.floaters = [];
    for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + Math.random() * 0.22, 0), toon(0x6b4a3a)); outline(r, 1.08); const top = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.06, 7), toon(0x67c25a)); top.position.y = 0.16; r.add(top); r.userData = { a: (i / 6) * Math.PI * 2, r: 3.6 + Math.random() * 1.2, y: -1 - Math.random() * 1.8, s: 0.05 + Math.random() * 0.08 }; g.add(r); this.floaters.push(r); }
    // lanterns that glow at night
    this.lanterns = [];
    for (const [x, z] of [[-1.05, 0.55], [-0.55, 1.6], [1.25, -0.6], [0.2, -1.5]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.5, 6), toon(0x3a2a20)); post.position.set(x, 0.25, z); post.castShadow = true; g.add(post);
      const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(0xffc86a), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glowS.position.set(x, 0.55, z); glowS.scale.setScalar(0.5); g.add(glowS); this.lanterns.push(glowS);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd98a })); bulb.position.set(x, 0.53, z); g.add(bulb);
    }
  }

  buildStars() {
    // a few thousand background stars on the sphere, and the Milky Way along the galactic plane
    const n = 2600, pos = new Float32Array(n * 3), seed = new Float32Array(n), size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * s * R * 0.995, Math.sin(a) * s * R * 0.995, u * R * 0.995], i * 3);
      seed[i] = Math.random(); size[i] = Math.pow(Math.random(), 6) * 7 + 1.2;
    }
    this.starU = { uTime: { value: 0 }, uNight: { value: 0 }, uPx: { value: this.renderer.getPixelRatio() } };
    const pts = (geo, frag, add = true) => new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.starU, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */ `attribute float aSeed; attribute float aSize; attribute vec3 aColor; uniform float uTime, uPx; varying float vTw; varying vec3 vC; ${PSIZE}
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vTw = .55 + .45 * sin(uTime * (1.5 + aSeed * 3.) + aSeed * 60.); vC = aColor;
          gl_PointSize = aSize * uPx * psz(mv); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: frag,
    }));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1)); geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 2 ? 1 : 0.85 + Math.random() * 0.15)), 3));
    this.eq.add(pts(geo, /* glsl */ `uniform float uNight; varying float vTw; varying vec3 vC; void main(){ vec2 c = gl_PointCoord - .5; float d = length(c);
      float a = smoothstep(.5, 0., d) + max(0., .05 - abs(c.x) * abs(c.y) * 4.) * 6.; gl_FragColor = vec4(vC * a * vTw * (.18 + .82 * uNight), 1.); }`));
    // the Milky Way: galactic pole RA 192.86°, Dec +27.13°; centre RA 266.40°, Dec −28.94°
    const v = (ra, dec) => new THREE.Vector3(Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.cos(dec * DEG) * Math.sin(ra * DEG), Math.sin(dec * DEG));
    const zg = v(192.86, 27.13), xg0 = v(266.4, -28.94), xg = xg0.sub(zg.clone().multiplyScalar(xg0.dot(zg))).normalize(), yg = zg.clone().cross(xg);
    const m = 7000, mp = new Float32Array(m * 3), ms = new Float32Array(m), mz = new Float32Array(m), mc = new Float32Array(m * 3);
    const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
    for (let i = 0; i < m; i++) {
      const l = Math.random() * Math.PI * 2, core = Math.exp(-Math.pow(angDiff(0, l / DEG) / 60, 2));
      const b = gauss() * (5 + 7 * core) * DEG;
      const p = xg.clone().multiplyScalar(Math.cos(b) * Math.cos(l)).add(yg.clone().multiplyScalar(Math.cos(b) * Math.sin(l))).add(zg.clone().multiplyScalar(Math.sin(b))).multiplyScalar(R * 0.99);
      mp.set([p.x, p.y, p.z], i * 3); ms[i] = Math.random(); mz[i] = 3 + Math.random() * 9 * (0.5 + core);
      const c = new THREE.Color().setHSL(0.6 + Math.random() * 0.35, 0.7, 0.55 + core * 0.2); mc.set([c.r, c.g, c.b], i * 3);
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('aSeed', new THREE.BufferAttribute(ms, 1)); mg.setAttribute('aSize', new THREE.BufferAttribute(mz, 1)); mg.setAttribute('aColor', new THREE.BufferAttribute(mc, 3));
    this.eq.add(pts(mg, /* glsl */ `uniform float uNight; varying float vTw; varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vC * smoothstep(.5, 0., d) * .07 * (.15 + .85 * uNight), 1.); }`));
    // the named fixed stars of the chart (placed when there is a chart)
    this.fixedStars = new Map();
    this.starTex = T.starTex();
  }

  setFixedStars(fs) {
    for (const [name, s] of Object.entries(fs)) {
      let o = this.fixedStars.get(name);
      if (!o) {
        const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.starTex, color: 0xfff6d8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        const k = 0.35 + Math.max(0, 2.2 - s.mag) * 0.18; spr.scale.setScalar(k);
        const lab = T.labelSprite(name, { color: '#fff3c4', font: 30, weight: 600 }, 0.26);
        lab.material.opacity = s.mag < 1.3 ? 0.75 : 0.0;
        this.ecl.add(spr, lab); o = { spr, lab, k, seed: Math.random() * 10, mag: s.mag }; this.fixedStars.set(name, o);
      }
      o.spr.position.copy(eclVec(s.lon, s.lat, R * 0.985));
      o.lab.position.copy(eclVec(s.lon, s.lat - 2.2, R * 0.985));
    }
  }

  buildZodiac() {
    // the band of the zodiac: twelve signs coloured by element, a glyph in each
    const S = 12, seg = 20, pos = [], col = [], idx = [];
    for (let s = 0; s < S; s++) {
      const c = new THREE.Color(ELEMENT_COLOR[elementOf(s)]);
      for (let k = 0; k <= seg; k++) {
        const lon = s * 30 + (k / seg) * 30;
        for (const b of [2.2, 8.5]) { const v = eclVec(lon, b, RZ); pos.push(v.x, v.y, v.z); const edge = k === 0 || k === seg ? 1.6 : 1; col.push(c.r * edge, c.g * edge, c.b * edge); }
        if (k < seg) { const i = (s * (seg + 1) + k) * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    this.zodiacBand = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.ecl.add(this.zodiacBand);
    this.signSprites = [];
    for (let s = 0; s < 12; s++) {
      const sp = T.labelSprite(SIGN_GLYPH[s], { color: `#${new THREE.Color(ELEMENT_COLOR[elementOf(s)]).lerp(new THREE.Color(0xffffff), 0.45).getHexString()}`, font: 72, glyphFont: true, weight: 400 }, 0.95);
      sp.position.copy(eclVec(s * 30 + 15, 5.3, RZ * 0.995)); sp.userData.pick = `sign:${s}`; sp.userData.base = 0.95;
      this.ecl.add(sp); this.signSprites.push(sp); this.pickables.push(sp);
    }
    // the ecliptic itself: the Sun's road
    const ep = []; for (let i = 0; i <= 256; i++) { const v = eclVec((i / 256) * 360, 0, RZ); ep.push(v); }
    this.ecl.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ep), new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.7 })));
    const tk = [];
    for (let d = 0; d < 360; d++) { const top = d % 30 === 0 ? 8.5 : d % 10 === 0 ? 3.9 : d % 5 === 0 ? 3.2 : 2.7; tk.push(eclVec(d, 2.2, RZ * 0.999), eclVec(d, top, RZ * 0.999)); }
    this.ecl.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tk), new THREE.LineBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0.55, depthWrite: false })));
    for (const b of [2.2, 8.5]) { const rim = []; for (let i = 0; i <= 256; i++) rim.push(eclVec((i / 256) * 360, b, RZ * 0.999)); this.ecl.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rim), new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.45 }))); }
  }

  buildHouses() {
    // the houses: a ribbon below the ecliptic, cut at the cusps (rebuilt as the sky turns)
    this.HSEG = 16;
    const n = 12 * (this.HSEG + 1) * 2, g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const col = new Float32Array(n * 3);
    for (let h = 0; h < 12; h++) {
      const c = new THREE.Color().setHSL(h / 12, 0.65, [0, 3, 6, 9].includes(h) ? 0.62 : 0.42);
      for (let k = 0; k <= this.HSEG; k++) for (let j = 0; j < 2; j++) col.set([c.r, c.g, c.b], ((h * (this.HSEG + 1) + k) * 2 + j) * 3);
      for (let k = 0; k < this.HSEG; k++) { const i = (h * (this.HSEG + 1) + k) * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    this.houseBand = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }));
    this.ecl.add(this.houseBand);
    this.houseNums = [];
    for (let h = 0; h < 12; h++) {
      const s = T.labelSprite(String(h + 1), { color: '#ffffff', bg: `#${new THREE.Color().setHSL(h / 12, 0.6, 0.35).getHexString()}cc`, font: 40, border: '#ffffff88' }, 0.42);
      s.userData.pick = `house:${h + 1}`; s.userData.base = 0.42; this.ecl.add(s); this.houseNums.push(s); this.pickables.push(s);
    }
    // the Alcabitus cusps lie on hour circles: pole to pole, through each cusp's right ascension
    this.cuspLines = [];
    for (let h = 0; h < 12; h++) {
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(49 * 3), 3));
      const l = new THREE.Line(g2, new THREE.LineBasicMaterial({ color: [0, 9].includes(h) ? 0xffd28a : 0xaecbff, transparent: true, opacity: [0, 3, 6, 9].includes(h) ? 0.35 : 0.14, depthWrite: false }));
      this.eq.add(l); this.cuspLines.push(l);
    }
  }

  updateHouses(D) {
    const p = this.houseBand.geometry.attributes.position, S = this.HSEG;
    for (let h = 0; h < 12; h++) {
      const a = D.cusps[h], size = norm(D.cusps[(h + 1) % 12] - a);
      for (let k = 0; k <= S; k++) {
        const lon = a + (size * k) / S;
        const i = (h * (S + 1) + k) * 2, v1 = eclVec(lon, -2.0, RH), v2 = eclVec(lon, -6.5, RH);
        p.setXYZ(i, v1.x, v1.y, v1.z); p.setXYZ(i + 1, v2.x, v2.y, v2.z);
      }
      this.houseNums[h].position.copy(eclVec(a + size / 2, -4.25, RH * 0.99));
      // the hour circle through the cusp
      const ra = Math.atan2(Math.sin(a * DEG) * Math.cos(D.eps * DEG), Math.cos(a * DEG));
      const lp = this.cuspLines[h].geometry.attributes.position;
      for (let k = 0; k <= 48; k++) { const dec = (-90 + (k * 180) / 48) * DEG; lp.setXYZ(k, Math.cos(dec) * Math.cos(ra) * R * 0.99, Math.cos(dec) * Math.sin(ra) * R * 0.99, Math.sin(dec) * R * 0.99); }
      lp.needsUpdate = true;
    }
    p.needsUpdate = true; this.houseBand.geometry.computeBoundingSphere();
  }

  buildPlanets() {
    this.chars = {};
    const glowT = {};
    for (const p of PLANETS) {
      const r = SIZE[p], g = new THREE.Group();
      const sk = p === 'Sun' ? null : T.skin(p);
      const body = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), p === 'Sun' ? this.sunMaterial() : toon(0xffffff, { map: sk, ...(['Moon', 'Mercury', 'Mars'].includes(p) ? { bumpMap: sk, bumpScale: 3 } : {}) }));
      if (p !== 'Sun') {
        const atm = new THREE.Mesh(new THREE.SphereGeometry(r * 1.1, 48, 32), new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(TINT[p]) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = isOrthographic ? vec3(0.,0.,1.) : normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
          fragmentShader: 'uniform vec3 uC; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1. - max(dot(vN, vV), 0.), 2.6); gl_FragColor = vec4(uC * f * 1.3, 1.); }' }));
        body.add(atm);
      }
      body.userData.pick = p; this.pickables.push(body);
      outline(body, 1.07);
      g.add(body);
      const bb = new THREE.Group(); g.add(bb);
      const faces = Object.fromEntries(['open', 'blink', 'sleep', 'happy', 'dizzy'].map((e) => [e, T.face(p, e)]));
      const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.55, r * 1.55), new THREE.MeshBasicMaterial({ map: faces.open, transparent: true, depthWrite: false }));
      faceMesh.position.z = r * 1.0 + 0.02; faceMesh.renderOrder = 5; bb.add(faceMesh);
      glowT[p] = glowT[p] || T.glow(TINT[p]);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT[p], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: p === 'Sun' ? 1 : 0.55 }));
      halo.scale.setScalar(r * (p === 'Sun' ? 6 : 3.4)); g.add(halo);
      const lab = T.labelSprite(`${GLYPH[p]} ${p}`, { color: '#fff', font: 40, glyphFont: false }, 0.36);
      lab.position.y = -r - 0.32; bb.add(lab);
      const c = { name: p, r, g, body, bb, faceMesh, faces, halo, lab, blinkAt: 1 + Math.random() * 4, expr: 'open', bounce: 0, retro: false, alt: 0, world: new THREE.Vector3() };
      if (p === 'Sun') {
        c.rays = [0, 1].map((k) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.rays(k ? 0xffe066 : 0xff9a2a, k ? 18 : 12), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(r * (k ? 3.6 : 4.4)); g.add(s); return s; });
      }
      if (p === 'Saturn') {
        const ring = new THREE.Mesh(new THREE.RingGeometry(r * 1.35, r * 2.15, 64, 1), new THREE.MeshBasicMaterial({ map: T.satRingTex(), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
        const uv = ring.geometry.attributes.uv, pp = ring.geometry.attributes.position;
        for (let i = 0; i < uv.count; i++) { const d = Math.hypot(pp.getX(i), pp.getY(i)); uv.setXY(i, (d - r * 1.35) / (r * 0.8), 0.5); }
        ring.rotation.x = -Math.PI / 2 + 0.45; ring.rotation.y = 0.2; bb.add(ring); c.ring = ring;
      }
      if (p === 'Mercury') {
        c.wings = [-1, 1].map((sgn) => { const piv = new THREE.Group(); piv.position.set(sgn * r * 0.9, r * 0.25, 0); const w = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.3, r * 1.3), new THREE.MeshBasicMaterial({ map: T.wingTex(), transparent: true, side: THREE.DoubleSide, depthWrite: false })); w.position.x = sgn * r * 0.55; w.scale.x = -sgn; piv.add(w); bb.add(piv); piv.userData.sgn = sgn; return piv; });
      }
      if (p === 'Jupiter') {
        const crown = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.1, r * 0.82), new THREE.MeshBasicMaterial({ map: T.crownTex(), transparent: true, depthWrite: false }));
        crown.position.set(0.1, r * 1.12, r * 0.3); crown.rotation.z = -0.15; bb.add(crown);
      }
      this.scene.add(g); this.chars[p] = c;
    }
    // the dragon's head and tail, and the Part of Fortune: glyphs and a spinning coin
    this.points = {};
    for (const p of ['North Node', 'South Node']) {
      const s = T.labelSprite(GLYPH[p], { color: `#${new THREE.Color(TINT[p]).getHexString()}`, font: 80, glyphFont: true, weight: 400 }, 0.8);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(TINT[p]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 })); halo.scale.setScalar(1.6);
      const g = new THREE.Group(); g.add(halo, s); s.userData.pick = p; this.pickables.push(s);
      this.scene.add(g); this.points[p] = { g, world: new THREE.Vector3() };
    }
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 32), [toon(0xd49a12), new THREE.MeshBasicMaterial({ map: T.coinTex() }), new THREE.MeshBasicMaterial({ map: T.coinTex() })]);
    coin.rotation.x = Math.PI / 2; coin.userData.pick = 'Pars Fortuna'; this.pickables.push(coin);
    const cg = new THREE.Group(), ch = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(0xffd23f), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 })); ch.scale.setScalar(1.4);
    cg.add(ch, coin); this.scene.add(cg); this.points['Pars Fortuna'] = { g: cg, coin, world: new THREE.Vector3() };
  }

  sunMaterial() {
    return new THREE.ShaderMaterial({ uniforms: { uTime: this.domeU.uTime },
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = isOrthographic ? vec3(0.,0.,1.) : normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vV; ${NOISE}
        void main(){ vec3 p = normalize(vP) * 3.;
          float n = snoise(p + vec3(0., uTime * .15, 0.)) * .5 + snoise(p * 2.7 - vec3(uTime * .2)) * .3 + snoise(p * 8. + uTime * .3) * .2;
          float mu = max(dot(vN, vV), 0.);
          vec3 col = mix(vec3(1., .42, .06), vec3(1., .95, .6), smoothstep(-.45, .65, n));
          col *= .62 + .38 * pow(mu, .45); col += vec3(1., .55, .15) * pow(1. - mu, 3.) * .5;
          gl_FragColor = vec4(col * 1.12, 1.); }` });
  }

  buildAngles() {
    this.angles = {};
    const def = { Asc: ['ASC', '#ff9a3c'], MC: ['MC', '#ffd23f'], Desc: ['DSC', '#9fb7ff'], IC: ['IC', '#9fb7ff'] };
    for (const [k, [t, c]] of Object.entries(def)) {
      const s = T.labelSprite(t, { color: '#1a1030', bg: c, font: 44, weight: 800, border: '#ffffff' }, k === 'Asc' || k === 'MC' ? 0.55 : 0.42);
      s.userData.pick = k; s.userData.base = s.userData.height; this.pickables.push(s);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(new THREE.Color(c).getHex()), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 })); halo.scale.setScalar(1.3);
      const g = new THREE.Group(); g.add(halo, s); this.scene.add(g);
      this.angles[k] = { g, s, world: new THREE.Vector3() };
    }
    // the axes of the chart: horizon line Asc–Desc and meridian MC–IC, through the globe
    const axis = (color) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false })); this.scene.add(m); return m; };
    this.axisAsc = axis(0xff9a3c); this.axisMC = axis(0xffd23f);
  }

  buildFx() {
    // sparkles: one pool of points, many emitters
    const N = (this.PN = 900);
    this.pPos = new Float32Array(N * 3); this.pVel = new Float32Array(N * 3); this.pCol = new Float32Array(N * 3); this.pLife = new Float32Array(N); this.pMax = new Float32Array(N); this.pSize = new Float32Array(N);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3)); g.setAttribute('aColor', new THREE.BufferAttribute(this.pCol, 3)); g.setAttribute('aLife', new THREE.BufferAttribute(this.pLife, 1)); g.setAttribute('aSize', new THREE.BufferAttribute(this.pSize, 1));
    this.particles = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { uPx: { value: this.renderer.getPixelRatio() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 aColor; attribute float aLife; attribute float aSize; uniform float uPx; varying vec3 vC; varying float vL; ${PSIZE} void main(){ vC = aColor; vL = aLife; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = aSize * uPx * psz(mv) * 0.94 * (0.4 + aLife); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'varying vec3 vC; varying float vL; void main(){ vec2 c = gl_PointCoord - .5; float d = length(c); float a = smoothstep(.5, .0, d) + max(0., .04 - abs(c.x * c.y) * 3.) * 8.; if (vL <= 0.) discard; gl_FragColor = vec4(vC * a * min(1., vL * 2.), 1.); }',
    }));
    this.particles.frustumCulled = false; this.scene.add(this.particles);
    this.pNext = 0;
    // shooting stars
    this.meteors = [];
    for (let i = 0; i < 3; i++) {
      const n = 28, geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      geo.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(n).map((_, k) => k / (n - 1)), 1));
      const m = new THREE.Points(geo, new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 }, uPx: { value: this.renderer.getPixelRatio() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `attribute float aT; uniform float uPx; varying float vT; ${PSIZE} void main(){ vT = aT; vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = (1. - aT) * 9. * uPx * psz(mv) * 0.94 + 1.; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: 'uniform float uA; varying float vT; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .95, .8) * smoothstep(.5, 0., d) * (1. - vT) * uA, 1.); }',
      }));
      m.frustumCulled = false; m.visible = false; this.scene.add(m);
      this.meteors.push({ m, t: 0, life: 0, a: new THREE.Vector3(), b: new THREE.Vector3() });
    }
    this.nextMeteor = 2;
    // the aurora, on the pole side of the sky, at night
    this.auroraU = { uTime: { value: 0 }, uNight: { value: 0 } };
    const au = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.8, R * 0.8, 3.6, 96, 8, true, Math.PI - 1.1, 2.2), new THREE.ShaderMaterial({
      uniforms: this.auroraU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vU; uniform float uTime; void main(){ vU = uv; vec3 p = position; p.x += sin(uv.x * 18. + uTime * .6) * .35 * uv.y; p.z += cos(uv.x * 14. + uTime * .5) * .35 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.); }',
      fragmentShader: /* glsl */ `uniform float uTime, uNight; varying vec2 vU; ${NOISE}
        void main(){ float n = snoise(vec3(vU.x * 9., vU.y * .6, uTime * .15)) * .5 + .5;
          float curtain = pow(n, 3.) * smoothstep(0., .25, vU.y) * smoothstep(1., .45, vU.y) * smoothstep(0., .12, vU.x) * smoothstep(1., .88, vU.x);
          vec3 col = mix(vec3(.1, 1., .5), vec3(.8, .25, 1.), smoothstep(.35, 1., vU.y));
          gl_FragColor = vec4(col * curtain * uNight * 1.4, 1.); }`,
    }));
    au.position.y = 2.4; this.aurora = au; this.scene.add(au);
    // fireflies over the island at night
    const F = 40, fp = new Float32Array(F * 3);
    this.flies = Array.from({ length: F }, () => ({ a: Math.random() * 7, r: 0.6 + Math.random() * 2.2, y: 0.2 + Math.random() * 1.2, s: 0.2 + Math.random() * 0.6 }));
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    this.fireflies = new THREE.Points(fg, this.softPoints(0xd8ff6a, 4.5)); this.fireflies.frustumCulled = false;
    this.scene.add(this.fireflies);
    // the spotlight from the astrologer to whatever is talked about
    this.beamU = { uTime: { value: 0 }, uA: { value: 0 }, uColor: { value: new THREE.Color(0xfff2b0) } };
    const beamGeo = new THREE.CylinderGeometry(1, 0.06, 1, 32, 1, true); beamGeo.translate(0, -0.5, 0); beamGeo.rotateX(-Math.PI / 2);
    this.beam = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({
      uniforms: this.beamU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform float uTime, uA; uniform vec3 uColor; varying vec2 vU; void main(){ float bands = .6 + .4 * sin(vU.y * 40. - uTime * 6.); float edge = .5 + .5 * sin(vU.x * 6.2832 * 6. + uTime); gl_FragColor = vec4(uColor * uA * (.18 + .12 * edge) * bands * smoothstep(0., .25, vU.y), 1.); }',
    }));
    this.beam.visible = false; this.scene.add(this.beam);
    // aspects: glowing dashed beams between the planets
    this.aspectBeams = [];
    this.aspectGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 6, 1, true);
    // the what-if ghost: a ring on the ecliptic, a label, and a dotted arc from where it is
    this.ghostRing = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.ringTex(), color: 0x9ff8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.ghostLabel = T.labelSprite('', { color: '#0b1a2a', bg: '#9ff8ff', font: 40 }, 0.42);
    this.ghostArc = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3)), this.softPoints(0x9ff8ff, 6));
    this.ghostArc.frustumCulled = false;
    for (const o of [this.ghostRing, this.ghostLabel, this.ghostArc]) { o.visible = false; this.scene.add(o); }
    // Zzz for sleeping planets
    this.zzz = Array.from({ length: 10 }, () => { const s = T.labelSprite('z', { color: '#cfe0ff', font: 48, weight: 800 }, 0.28); s.visible = false; s.userData = { life: 0, height: 0.28 }; this.scene.add(s); return s; });
    this.nextZ = 0.5;
  }

  softPoints(color, size) {
    return new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uA: { value: 1 }, uSize: { value: size }, uPx: { value: this.renderer.getPixelRatio() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uSize, uPx; ${PSIZE} void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); gl_PointSize = uSize * uPx * psz(mv); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'uniform vec3 uColor; uniform float uA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uColor * smoothstep(.5, 0., d) * uA, 1.); }',
    });
  }

  emit(pos, { n = 10, color = 0xffffff, speed = 0.8, life = 1.2, size = 3, spread = 0.2, up = 0 } = {}) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.pNext; this.pNext = (this.pNext + 1) % this.PN;
      this.pPos.set([pos.x + (Math.random() - 0.5) * spread, pos.y + (Math.random() - 0.5) * spread, pos.z + (Math.random() - 0.5) * spread], i * 3);
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u), v = speed * (0.4 + Math.random() * 0.6);
      this.pVel.set([Math.cos(a) * s * v, u * v + up, Math.sin(a) * s * v], i * 3);
      const hsl = {}; c.getHSL(hsl); const cc = new THREE.Color().setHSL(hsl.h + (Math.random() - 0.5) * 0.08, hsl.s, Math.min(0.85, hsl.l + Math.random() * 0.2));
      this.pCol.set([cc.r, cc.g, cc.b], i * 3);
      this.pLife[i] = 1; this.pMax[i] = life * (0.6 + Math.random() * 0.6); this.pSize[i] = size * (0.6 + Math.random() * 0.8);
    }
  }

  // ---- the chart ---------------------------------------------------------------------

  /** a chart from astro.js; instant: no easing (first time) */
  setChart(c, instant = false) {
    const first = !this.chart;
    this.chart = c;
    const target = {
      lst: c.ramc, lat: c.lat, eps: c.eps, cusps: c.cusps.slice(), asc: c.asc, mc: c.mc,
      obj: Object.fromEntries([...PLANETS, 'North Node', 'South Node', 'Pars Fortuna'].map((p) => [p, { lon: c.objects[p].lon, lat: c.objects[p].lat }])),
    };
    this.target = target;
    if (first || instant || !this.D) this.D = structuredClone(target);
    if (first) this.setFixedStars(c.fixedStars);
    for (const p of PLANETS) {
      const ch = this.chars[p], retro = c.objects[p].isRetrograde, lon = c.objects[p].lon, key = `${Math.floor(norm(lon))}${retro}`;
      ch.retro = retro;
      if (ch.labKey !== key) { ch.labKey = key; T.setLabel(ch.lab, `${GLYPH[p]} ${p} ${Math.floor(norm(lon) % 30)}°${SIGN_GLYPH[signOf(lon)]}${retro ? ' ℞' : ''}`, { color: retro ? '#ffb0d0' : '#fff', font: 40 }); }
    }
    this.syncAspects(c.aspects);
  }

  syncAspects(list) {
    const key = list.map((a) => `${a.a}${a.b}${a.name}`).join('|');
    if (key === this.aspectKey) return;
    this.aspectKey = key;
    for (const b of this.aspectBeams) { this.scene.remove(b.m, b.glyph); b.m.material.dispose(); b.glyph.material.dispose(); }
    this.aspectBeams = list.filter((a) => a.name !== 'conjunction').map((a) => {
      const m = new THREE.Mesh(this.aspectGeo, new THREE.ShaderMaterial({
        uniforms: { uTime: this.domeU.uTime, uColor: { value: new THREE.Color(a.color) }, uA: { value: 0.0 }, uLen: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: 'uniform float uTime, uA, uLen; uniform vec3 uColor; varying vec2 vU; void main(){ float dash = step(.45, fract(vU.y * uLen * 1.6 - uTime * 1.2)); gl_FragColor = vec4(uColor * uA * (.35 + .65 * dash), 1.); }',
      }));
      this.scene.add(m);
      const glyph = T.labelSprite({ opposition: '☍', square: '□', trine: '△', sextile: '⚹' }[a.name], { color: `#${new THREE.Color(a.color).getHexString()}`, font: 64, glyphFont: true, weight: 400 }, 0.42);
      glyph.material.blending = THREE.AdditiveBlending; this.scene.add(glyph);
      return { ...a, m, glyph };
    });
  }

  /** the names to light up for a while: planets, points, angles */
  focus(names = [], ms = 6000) { this.focusNames = names.filter((n) => this.worldOf(n)); this.focusUntil = this.t + ms / 1000; for (const n of this.focusNames) { const w = this.worldOf(n); if (w) this.emit(w, { n: 40, color: TINT[n] || 0xfff2b0, speed: 1.4, size: 4 }); } }
  setGhost(g, ms = 9000) {
    this.ghost = g ? { ...g, at: this.t, until: this.t + ms / 1000 } : null;
    if (g) T.setLabel(this.ghostLabel, g.label, { color: '#0b1a2a', bg: '#9ff8ff', font: 40 });
  }

  worldOf(name) {
    if (this.chars[name]) return this.chars[name].world;
    if (this.points[name]) return this.points[name].world;
    if (this.angles[name]) return this.angles[name].world;
    return null;
  }

  pick(x, y) {
    const rc = new THREE.Raycaster(), b = this.canvas.getBoundingClientRect();
    rc.setFromCamera(new THREE.Vector2(((x - b.left) / b.width) * 2 - 1, 1 - ((y - b.top) / b.height) * 2), this.camera);
    const hit = this.firstHit(rc);
    return hit ? hit.object.userData.pick : null;
  }
  /** what a ray in the scene meets (a controller's, in a headset): { name, distance } or null */
  pickRay(origin, dir, camera) {
    const rc = (this.rayRc ||= new THREE.Raycaster());
    rc.set(origin, dir); rc.camera = camera; // (the sprites need it)
    const hit = this.firstHit(rc);
    return hit ? { name: hit.object.userData.pick, distance: hit.distance } : null;
  }
  firstHit(rc) { return rc.intersectObjects(this.pickables, false).find((h) => h.object.visible && h.object.parent.visible) || null; }

  // ---- in a headset (xr.js) ---------------------------------------------------------

  /** lighter while in the headset (it draws twice, 72–120 times a second): no shadows, no glow;
   *  ar: in your own room, with no space round the globe */
  setXR(on, ar = false) {
    this.arOn = on && ar;
    if (on === !!this.xrOn) return;
    this.xrOn = on;
    if (on) { this.shadowsWere = this.renderer.shadowMap.enabled; this.setShadows(false); } else this.setShadows(this.shadowsWere);
    // three culls both eyes with one camera whose near plane grows with the distance between
    // the eyes in the world – which a scaled rig (outside, AR) makes metres: nothing is culled
    if (on) { this.culled = []; this.scene.traverse((o) => { if (o.frustumCulled) { this.culled.push(o); o.frustumCulled = false; } }); }
    else { for (const o of this.culled || []) o.frustumCulled = true; this.culled = null; }
  }
  setShadows(on) {
    if (this.renderer.shadowMap.enabled === on) return;
    this.renderer.shadowMap.enabled = on;
    this.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); // (recompile)
  }
  /** the stars' and sparks' sizes, which are in pixels: the screen's pixel ratio, or the headset's */
  setPointScale(k) {
    this.scene.traverse((o) => { const u = o.material && o.material.uniforms; if (u && u.uPx) u.uPx.value = k; });
  }

  // ---- every frame ---------------------------------------------------------------------

  ease(dt) {
    const D = this.D, Tg = this.target, k = 1 - Math.exp(-dt * 5);
    const ang = (a, b) => norm(a + angDiff(a, b) * k);
    D.lst = ang(D.lst, Tg.lst); D.lat += (Tg.lat - D.lat) * k; D.eps += (Tg.eps - D.eps) * k;
    for (let i = 0; i < 12; i++) D.cusps[i] = ang(D.cusps[i], Tg.cusps[i]);
    D.asc = ang(D.asc, Tg.asc); D.mc = ang(D.mc, Tg.mc);
    for (const [p, o] of Object.entries(Tg.obj)) { D.obj[p].lon = ang(D.obj[p].lon, o.lon); D.obj[p].lat += (o.lat - D.obj[p].lat) * k; }
  }

  frame() {
    const dt = Math.min(0.05, this.clock.getDelta()); this.t += dt;
    const xr = this.renderer.xr.isPresenting && this.xrCam;
    this.controls.update(dt);
    if (this.D) this.place(dt);
    const cam = xr ? this.xrCam : this.camera;
    if (xr) this.renderer.xr.updateCamera(cam); // (this frame's head, for the faces turned to it)
    this.animate(dt, cam);
    this.scene.background = this.arOn ? null : cam.isOrthographicCamera ? this.bg2d : this.bgCube;
    this.renderer.render(this.scene, cam);
    if (!xr) this.post.apply(this.t); // (the glow copies the screen: not in a headset)
  }

  place(dt) {
    this.ease(dt);
    const D = this.D;
    // the celestial sphere, turned for the place and the sidereal time
    const L = D.lst * DEG, f = D.lat * DEG, cL = Math.cos(L), sL = Math.sin(L), cf = Math.cos(f), sf = Math.sin(f);
    this.eq.matrix.set(-sL, cL, 0, 0, cf * cL, cf * sL, sf, 0, sf * cL, sf * sL, -cf, 0, 0, 0, 0, 1);
    this.eq.matrixWorldNeedsUpdate = true;
    this.ecl.rotation.x = D.eps * DEG;
    this.eq.updateMatrixWorld(true);
    const M = this.ecl.matrixWorld;
    const world = (lon, lat, r, out = new THREE.Vector3()) => out.copy(eclVec(lon, lat, r)).applyMatrix4(M);
    this.worldFn = world;
    this.updateHouses(D);
    for (const p of PLANETS) { const ch = this.chars[p], o = D.obj[p]; world(o.lon, o.lat, RP, ch.world); ch.g.position.copy(ch.world); ch.alt = Math.asin(Math.max(-1, Math.min(1, ch.world.y / RP))) / DEG; }
    for (const p of ['North Node', 'South Node', 'Pars Fortuna']) { const o = D.obj[p]; world(o.lon, o.lat, RP * 1.02, this.points[p].world); this.points[p].g.position.copy(this.points[p].world); }
    const ang = { Asc: D.asc, MC: D.mc, Desc: norm(D.asc + 180), IC: norm(D.mc + 180) };
    for (const [k, lon] of Object.entries(ang)) { world(lon, 0, R * 0.9, this.angles[k].world); this.angles[k].g.position.copy(this.angles[k].world); }
    const axis = (m, a, b) => { const mid = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a); m.position.copy(mid); m.scale.set(1, d.length(), 1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
    axis(this.axisAsc, this.angles.Asc.world, this.angles.Desc.world); axis(this.axisMC, this.angles.MC.world, this.angles.IC.world);
    // aspects
    for (const b of this.aspectBeams) {
      const a = this.chars[b.a].world, c = this.chars[b.b].world, d = c.clone().sub(a), len = d.length();
      b.m.position.copy(a).add(c).multiplyScalar(0.5); b.m.scale.set(1, len, 1); b.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      b.m.material.uniforms.uLen.value = len;
      const lit = this.focusNames.includes(b.a) && this.focusNames.includes(b.b) && t0(this) ? 1.6 : 0.55;
      b.m.material.uniforms.uA.value += (lit - b.m.material.uniforms.uA.value) * Math.min(1, dt * 4);
      b.glyph.position.copy(b.m.position); b.glyph.material.opacity = Math.min(1, b.m.material.uniforms.uA.value * 1.1);
    }
    // the light of the day
    const sun = this.chars.Sun.world;
    this.sunLight.position.copy(sun);
    this.sunAlt = this.chars.Sun.alt;
    const day = smooth(-8, 6, this.sunAlt), twi = Math.max(0, 1 - Math.abs(this.sunAlt + 1) / 9);
    this.day += (day - this.day) * Math.min(1, dt * 3);
    this.domeU.uDay.value = this.day; this.domeU.uTwi.value = twi; this.domeU.uSun.value.copy(sun).normalize();
    this.starU.uNight.value = 1 - this.day;
    this.auroraU.uNight.value = Math.max(0, 1 - this.day * 1.6) * 0.9;
    this.aurora.rotation.y = D.lat >= 0 ? 0 : Math.PI;
    this.hemi.intensity = 0.35 + 0.5 * this.day; this.moonLight.intensity = 0.25 + 0.5 * (1 - this.day);
    this.window.material.color.setHex(this.day < 0.5 ? 0xffd36a : 0x6b8bb0);
    // the stargazer's own sky, hills and clouds take over from the globe's as the view changes
    const gz = this.controls ? this.controls.blend : 0;
    this.gazeU.uA.value = gz; this.gazerSky.visible = this.hills.visible = gz > 0.02;
    for (const c of this.clouds) c.visible = gz < 0.5;
    for (const tr of this.trees) tr.visible = gz < 0.6;   // (they would fill the stargazer's view, like the astrologer)
    for (const ax of [this.axisAsc, this.axisMC]) { ax.material.opacity = 0.55 * (1 - gz); ax.visible = gz < 0.95; }
    // compass letters and the angles stay readable over the hills
    for (const sp of [...this.compass, ...Object.values(this.angles).map((a) => a.s)]) sp.material.depthTest = gz < 0.5;
    // added light washes out over a daylit sky: the stargazer's bands are painted on instead
    const bl = gz > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
    if (this.zodiacBand.material.blending !== bl) { this.zodiacBand.material.blending = bl; this.zodiacBand.material.needsUpdate = true; }
    this.zodiacBand.material.opacity = 0.42 + 0.18 * gz * this.day;
    this.cloudMat.opacity = (0.06 + 0.89 * this.day) * (1 - gz); this.cloudMat.color.setHex(this.day > 0.5 ? 0xffffff : 0x8a9ad8);
    this.fireflies.material.uniforms.uA.value = (1 - this.day) * 0.9;
    const sd = sun.clone().normalize();
    this.sunShadow.position.copy(sd.multiplyScalar(18)); this.sunShadow.intensity = smooth(-2, 8, this.sunAlt) * 1.1;
    this.sunShadow.castShadow = this.sunAlt > -2;
    for (const l of this.lanterns) l.material.opacity = 0.15 + 0.85 * (1 - this.day);
    // stars near the planets twinkle a bit harder
    const daylit = 1 - 0.75 * this.day * gz;   // (the stargazer's daytime sky hides them, mostly)
    for (const o of this.fixedStars.values()) { o.spr.scale.setScalar(o.k * (0.8 + 0.25 * Math.sin(this.t * 2 + o.seed)) * (0.5 + 0.5 * (1 - this.day * 0.7)) * daylit); o.lab.material.opacity = (o.mag < 1.3 ? 0.75 : 0) * daylit; }
  }

  animate(dt, cam = this.camera) {
    const t = this.t, camQ = cam.getWorldQuaternion(this.camQ ||= new THREE.Quaternion());
    this.domeU.uTime.value = t; this.starU.uTime.value = t; this.auroraU.uTime.value = t; this.beamU.uTime.value = t;
    const focusing = t < this.focusUntil;
    if (!focusing) this.focusNames = [];
    // the characters
    for (const p of PLANETS) {
      const ch = this.chars[p];
      ch.bb.quaternion.copy(camQ);
      ch.body.rotation.y += dt * (p === 'Jupiter' ? 0.6 : 0.25) * (ch.retro ? -1 : 1);
      const asleep = ch.alt < -2, focused = this.focusNames.includes(p) || this.hover === p;
      // a blink now and then
      ch.blinkAt -= dt;
      let expr = asleep ? 'sleep' : ch.retro ? 'dizzy' : focused ? 'happy' : 'open';
      if (!asleep && !ch.retro && ch.blinkAt < 0) { expr = 'blink'; if (ch.blinkAt < -0.13) ch.blinkAt = 2 + Math.random() * 4; }
      if (expr !== ch.expr) { ch.expr = expr; ch.faceMesh.material.map = ch.faces[expr]; }
      ch.bounce += ((focused ? 1 : 0) - ch.bounce) * Math.min(1, dt * 5);
      const bob = Math.sin(t * (asleep ? 1 : 2.2) + p.length) * (asleep ? 0.03 : 0.08) + ch.bounce * Math.abs(Math.sin(t * 7)) * 0.25;
      ch.g.position.y += bob;
      // (from the middle of the globe they are much closer: smaller, for the stargazer)
      ch.g.scale.setScalar((1 + ch.bounce * 0.3) * (asleep ? 0.92 : 1) * (1 - 0.42 * this.controls.blend));
      if (ch.retro) ch.bb.rotateZ(Math.sin(t * 3) * 0.18);
      ch.halo.material.opacity = (p === 'Sun' ? 1 : 0.45) * (asleep ? 0.45 : 1) * (1 + 0.15 * Math.sin(t * 3 + p.length));
      ch.lab.material.opacity = asleep ? 0.55 : 1;
      if (ch.rays) { ch.rays[0].material.rotation = t * 0.25; ch.rays[1].material.rotation = -t * 0.4; const s = 1 + 0.06 * Math.sin(t * 4); ch.rays[0].scale.setScalar(ch.r * 4.4 * s); }
      if (ch.wings) for (const w of ch.wings) w.rotation.y = w.userData.sgn * (0.3 + Math.sin(t * 14) * 0.6);
      if (focused && Math.random() < dt * 14) this.emit(ch.world, { n: 2, color: TINT[p], speed: 0.9, size: 3.5 });
      if (p === 'Venus' && !asleep && Math.random() < dt * 2) this.emit(ch.world, { n: 1, color: 0xff6fae, speed: 0.4, up: 0.4, size: 4 });
      if (p === 'Mars' && !asleep && Math.random() < dt * 1.5) this.emit(ch.world.clone().add(new THREE.Vector3(0, ch.r, 0)), { n: 3, color: 0xff7040, speed: 0.3, up: 0.6, size: 3 });
    }
    for (const [p, o] of Object.entries(this.points)) {
      o.g.position.y += Math.sin(t * 1.8 + p.length) * 0.06;
      if (o.coin) { o.coin.rotation.z = t * 2; if (Math.random() < dt * 3) this.emit(o.world, { n: 1, color: 0xffd23f, speed: 0.3, size: 3 }); }
    }
    // the Ascendant fizzes, the Midheaven shines
    if (this.D) {
      if (Math.random() < dt * 20) this.emit(this.angles.Asc.world, { n: 1, color: 0xff9a3c, speed: 0.5, up: 0.5, size: 3.2, spread: 0.4 });
      if (Math.random() < dt * 6) this.emit(this.angles.MC.world, { n: 1, color: 0xffd23f, speed: 0.35, size: 3, spread: 0.4 });
      for (const [k, a] of Object.entries(this.angles)) { const f = this.focusNames.includes(k) || this.hover === k ? 1.35 + 0.1 * Math.sin(t * 8) : 1; a.s.scale.set(a.s.userData.height * a.s.material.map.userData.aspect * f, a.s.userData.height * f, 1); }
    }
    for (const s of [...this.signSprites, ...this.houseNums]) { const f = this.hover === s.userData.pick ? 1.3 : 1; s.scale.set(s.userData.base * s.material.map.userData.aspect * f, s.userData.base * f, 1); }
    // Zzz
    this.nextZ -= dt;
    if (this.nextZ < 0) {
      this.nextZ = 0.7;
      const sleepers = PLANETS.filter((p) => this.chars[p].alt < -2);
      if (sleepers.length) { const p = sleepers[Math.floor(Math.random() * sleepers.length)], z = this.zzz.find((s) => s.userData.life <= 0); if (z) { z.userData.life = 1; z.userData.from = this.chars[p].world.clone().add(new THREE.Vector3(this.chars[p].r * 0.7, this.chars[p].r * 0.8, 0)); z.visible = true; } }
    }
    for (const z of this.zzz) { if (z.userData.life <= 0) continue; z.userData.life -= dt * 0.45; const k = 1 - z.userData.life; z.position.copy(z.userData.from).add(new THREE.Vector3(Math.sin(k * 6) * 0.2, k * 1.1, 0)); z.material.opacity = Math.min(1, z.userData.life * 2); z.scale.setScalar(0.2 + k * 0.3); z.scale.x *= z.material.map.userData.aspect; if (z.userData.life <= 0) z.visible = false; }
    // particles
    for (let i = 0; i < this.PN; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pLife[i] -= dt / this.pMax[i];
      const j = i * 3; this.pVel[j + 1] -= dt * 0.15;
      this.pPos[j] += this.pVel[j] * dt; this.pPos[j + 1] += this.pVel[j + 1] * dt; this.pPos[j + 2] += this.pVel[j + 2] * dt;
      this.pVel[j] *= 0.985; this.pVel[j + 2] *= 0.985;
    }
    const pg = this.particles.geometry; pg.attributes.position.needsUpdate = true; pg.attributes.aLife.needsUpdate = true; pg.attributes.aColor.needsUpdate = true; pg.attributes.aSize.needsUpdate = true;
    // shooting stars (more at night)
    this.nextMeteor -= dt * (0.4 + (1 - this.day) * 1.6);
    if (this.nextMeteor < 0) {
      this.nextMeteor = 3 + Math.random() * 5;
      const m = this.meteors.find((x) => x.life <= 0);
      if (m) {
        const az = Math.random() * Math.PI * 2, alt = (25 + Math.random() * 50) * DEG, rr = R * 0.92;
        m.a.set(Math.sin(az) * Math.cos(alt) * rr, Math.sin(alt) * rr, -Math.cos(az) * Math.cos(alt) * rr);
        const az2 = az + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5), alt2 = Math.max(5 * DEG, alt - (10 + Math.random() * 25) * DEG);
        m.b.set(Math.sin(az2) * Math.cos(alt2) * rr, Math.sin(alt2) * rr, -Math.cos(az2) * Math.cos(alt2) * rr);
        m.life = 1; m.t = 0; m.m.visible = true;
      }
    }
    for (const m of this.meteors) {
      if (m.life <= 0) continue;
      m.t += dt * 1.1; m.life = 1 - m.t;
      const pos = m.m.geometry.attributes.position, n = pos.count;
      for (let k = 0; k < n; k++) { const u = Math.max(0, m.t - k * 0.012); const v = m.a.clone().lerp(m.b, u).normalize().multiplyScalar(R * 0.92); pos.setXYZ(k, v.x, v.y, v.z); }
      pos.needsUpdate = true; m.m.material.uniforms.uA.value = Math.sin(Math.min(1, m.t) * Math.PI);
      if (m.life <= 0) { m.m.visible = false; this.emit(m.b, { n: 12, color: 0xfff2c0, speed: 0.6, size: 3 }); }
    }
    this.waterU.uTime.value = t;
    for (const f of this.floaters) { const u = f.userData; u.a += dt * u.s; f.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(t * 0.7 + u.r) * 0.15, Math.sin(u.a) * u.r); f.rotation.y += dt * 0.2; }
    if (Math.random() < dt * 12) this.emit(this.fallFoot, { n: 1, color: 0xcfefff, speed: 0.35, size: 3.2, spread: 0.3 });
    // clouds and fireflies
    for (const c of this.clouds) { const u = c.userData; u.a += dt * u.v; c.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(t * 0.3 + u.r) * 0.15, Math.sin(u.a) * u.r); c.lookAt(0, c.position.y, 0); }
    const fp = this.fireflies.geometry.attributes.position;
    this.flies.forEach((f, i) => { f.a += dt * f.s * 0.5; fp.setXYZ(i, Math.cos(f.a) * f.r + Math.sin(t * f.s * 3 + i) * 0.2, f.y + Math.sin(t * 2 * f.s + i) * 0.25, Math.sin(f.a * 1.3) * f.r); });
    fp.needsUpdate = true;
    // spotlight and telescope: at the first thing being talked about
    const target = focusing && this.focusNames.length ? this.worldOf(this.focusNames[0]) : null;
    const from = new THREE.Vector3(0, 1.25, 0);
    if (target) {
      const d = target.clone().sub(from), len = d.length();
      this.beam.visible = this.controls.blend < 0.4; this.beam.position.copy(target); this.beam.lookAt(from);
      const rr = (this.chars[this.focusNames[0]] ? this.chars[this.focusNames[0]].r : 0.5) * 1.3;
      this.beam.scale.set(rr, rr, len);
      this.beamU.uA.value += (1 - this.beamU.uA.value) * Math.min(1, dt * 3);
      this.beamU.uColor.value.setHex(TINT[this.focusNames[0]] || 0xfff2b0);
      const look = new THREE.Vector3(target.x, 0, target.z);
      if (look.lengthSq() > 0.01) this.observer.rotation.y += angDiff(this.observer.rotation.y / DEG, Math.atan2(target.x, target.z) / DEG) * DEG * Math.min(1, dt * 3);
      const el = Math.atan2(target.y - 0.78, Math.hypot(target.x, target.z));
      this.scope.rotation.x += (-el - this.scope.rotation.x) * Math.min(1, dt * 3);
    } else {
      this.beamU.uA.value *= Math.exp(-dt * 4); if (this.beamU.uA.value < 0.01) this.beam.visible = false;
      this.observer.rotation.y += dt * 0.15; this.scope.rotation.x += (-0.6 - this.scope.rotation.x) * Math.min(1, dt);
    }
    // the ghost of what might have been
    const g = this.ghost;
    const show = g && t < g.until && this.worldFn;
    for (const o of [this.ghostRing, this.ghostLabel, this.ghostArc]) o.visible = !!show && g.lon !== undefined;
    this.ghostMe.visible = !!(show && g.axis);
    if (show && g.lon !== undefined) {
      const w = this.worldFn(g.lon, 0, R * 0.9);
      this.ghostRing.position.copy(w); this.ghostRing.scale.setScalar(1.1 + 0.25 * Math.sin(t * 6)); this.ghostRing.material.rotation = t;
      this.ghostLabel.position.copy(w).add(new THREE.Vector3(0, 0.75, 0));
      const from = g.from !== undefined ? g.from : g.lon, span = angDiff(from, g.lon), pos = this.ghostArc.geometry.attributes.position;
      for (let k = 0; k < 60; k++) { const u = (k / 59 + t * 0.4) % 1; const v = this.worldFn(from + span * u, 0, R * 0.9); pos.setXYZ(k, v.x, v.y, v.z); }
      pos.needsUpdate = true;
      if (Math.random() < dt * 10) this.emit(w, { n: 1, color: 0x9ff8ff, speed: 0.5, size: 3.5 });
    }
    if (show && g.axis) {
      const s = Math.sign(g.delta), k = Math.min(1, Math.max(0, (t - g.at) / 1.5));
      const dir = g.axis === 'east' ? new THREE.Vector3(s, 0, 0) : new THREE.Vector3(0, 0, -s);
      this.ghostMe.position.copy(dir.multiplyScalar(1.6 * k)); this.ghostMe.rotation.y = this.observer.rotation.y;
      if (Math.random() < dt * 8) this.emit(this.ghostMe.position.clone().add(new THREE.Vector3(0, 0.1, 0)), { n: 1, color: 0x9ff8ff, speed: 0.2, size: 2.5 });
    }
  }
}
function t0(sky) { return sky.t < sky.focusUntil; }

// ---- the camera: round the globe, isometric, or standing on the island looking up -------

const ISO_EL = Math.atan(1 / Math.SQRT2); // 35.26°: the true isometric angle
const EYE = 1.6;                           // the stargazer's eye, just over the treetops
class Controls {
  constructor(el, sky) {
    Object.assign(this, { el, sky });
    this.mode = 'globe';
    this.theta = 0.55; this.phi = 0.42; this.dist = 30;          // the globe (theta from the south)
    this.yaw = Math.PI; this.pitch = 0.5; this.fov = 70;           // the stargazer (yaw from the north)
    this.isoStep = 0; this.isoAz = Math.PI / 4; this.isoDrag = 0; this.zoom_ = 1; // isometric: 45° + 90° steps
    this.vx = 0; this.vy = 0; this.idle = 0; this.blend = 0;
    this.ptrs = new Map();
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); this.idle = 0; });
    el.addEventListener('pointermove', (e) => {
      const p = this.ptrs.get(e.pointerId);
      if (!p) { this.hoverAt(e.clientX, e.clientY); return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (this.ptrs.size === 2) {
        const [a, b] = [...this.ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.zoom(this.pinch / d);
        this.pinch = d; return;
      }
      if (this.mode === 'iso') { this.isoDrag += dx * 0.006; return; }
      this.vx = dx; this.vy = dy; this.drag(dx, dy); this.idle = 0;
    });
    const up = (e) => {
      const p = this.ptrs.get(e.pointerId); this.ptrs.delete(e.pointerId); this.pinch = 0;
      if (this.mode === 'iso' && Math.abs(this.isoDrag) > 0.001) { this.isoStep += Math.round(this.isoDrag / (Math.PI / 2)); this.isoAz -= this.isoDrag; this.isoDrag = 0; }
      if (p && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 6 && this.onPick) this.onPick(this.sky.pick(e.clientX, e.clientY));
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0012)); this.idle = 0; }, { passive: false });
  }
  hoverAt(x, y) {
    const now = performance.now(); if (now - (this.lastHover || 0) < 60) return; this.lastHover = now;
    const h = this.sky.pick(x, y); this.sky.hover = h; this.el.style.cursor = h ? 'pointer' : 'grab';
  }
  drag(dx, dy) {
    if (this.mode === 'globe') { this.theta -= dx * 0.006; this.phi = Math.max(-0.5, Math.min(1.45, this.phi + dy * 0.005)); }
    else if (this.mode === 'gazer') { this.yaw -= dx * 0.004 * (this.fov / 70); this.pitch = Math.max(-0.2, Math.min(1.5, this.pitch + dy * 0.004 * (this.fov / 70))); }
  }
  zoom(f) {
    if (this.mode === 'globe') this.dist = Math.max(13, Math.min(80, this.dist * f));
    else if (this.mode === 'iso') this.zoom_ = Math.max(0.6, Math.min(4, this.zoom_ / f));
    else this.fov = Math.max(25, Math.min(100, this.fov * f));
  }
  /** turn the isometric view by quarter turns */
  turn(k) { this.isoStep += k; this.idle = 0; }
  setMode(m) {
    if (m === 'gazer' && this.mode !== 'gazer') this.aim();
    this.mode = m; this.vx = this.vy = 0; this.sky.camera = m === 'iso' ? this.sky.ortho : this.sky.persp;
  }
  /** the stargazer starts facing the Midheaven, with the zodiac arching across the view */
  aim() {
    const mc = this.sky.angles && this.sky.angles.MC.world;
    if (!mc || mc.lengthSq() < 1) return;
    this.yaw = Math.atan2(mc.x, -mc.z);
    const alt = Math.atan2(mc.y - EYE, Math.hypot(mc.x, mc.z));
    // fit both the hills (about 8° down) and the MC in view
    const lo = -8 * DEG, hi = alt + 6 * DEG;
    this.pitch = Math.max(0.22, Math.min(0.8, (lo + hi) / 2));
    this.fov = Math.max(72, Math.min(96, (hi - lo) / DEG + 10));
  }
  update(dt) {
    this.idle += dt;
    const sky = this.sky;
    // in a headset the head is the camera: inside the sky is the stargazer's, outside the globe's
    if (this.vr) { this.blend = this.vr === 'inside' ? 1 : 0; sky.observer.visible = this.vr !== 'inside'; return; }
    if (this.mode === 'iso') {
      const want = Math.PI / 4 - this.isoStep * (Math.PI / 2);
      this.isoAz += (want - this.isoAz) * Math.min(1, dt * 6);
      const az = this.isoAz - this.isoDrag, c = sky.ortho, D = 60, tgt = new THREE.Vector3(0, 1.2, 0);
      c.position.set(Math.sin(az) * Math.cos(ISO_EL) * D, Math.sin(ISO_EL) * D + tgt.y, Math.cos(az) * Math.cos(ISO_EL) * D);
      c.lookAt(tgt);
      if (Math.abs(c.zoom - this.zoom_) > 1e-4) { c.zoom += (this.zoom_ - c.zoom) * Math.min(1, dt * 8); c.updateProjectionMatrix(); }
      sky.observer.visible = true;
      return;
    }
    if (!this.ptrs.size) { this.drag(this.vx, this.vy); this.vx *= 0.9; this.vy *= 0.9; if (Math.abs(this.vx) < 0.01) this.vx = 0; if (Math.abs(this.vy) < 0.01) this.vy = 0; }
    if (this.mode === 'globe' && this.idle > 8 && !this.ptrs.size) this.theta += dt * 0.05;
    this.blend += ((this.mode === 'gazer' ? 1 : 0) - this.blend) * Math.min(1, dt * 3.5);
    const c = sky.persp;
    const dist = this.dist * Math.max(1, 1.08 / c.aspect);
    const gp = new THREE.Vector3(Math.sin(this.theta) * Math.cos(this.phi) * dist, Math.sin(this.phi) * dist + 1, Math.cos(this.theta) * Math.cos(this.phi) * dist);
    const gt = new THREE.Vector3(0, 0.5, 0);
    const sp = new THREE.Vector3(0, EYE, 0);
    const st = sp.clone().add(new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)));
    c.position.lerpVectors(gp, sp, this.blend);
    c.lookAt(gt.lerp(st, this.blend));
    const fov = 42 + (this.fov - 42) * this.blend;
    if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); }
    sky.observer.visible = this.blend < 0.6;
  }
}
