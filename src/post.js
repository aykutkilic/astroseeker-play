// Bloom, a vignette and a little grain – hand-rolled, as the vendored three.js has no
// composer. The scene is drawn to the screen as usual (tone mapped, sRGB, antialiased);
// the frame is then copied, its bright parts blurred at half and quarter size, and
// added back on top. Everything stays in display colours, so turning it off changes
// nothing but the glow.
import * as THREE from '../vendor/three.module.min.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export class Post {
  constructor(renderer) {
    this.r = renderer; this.enabled = true; this.strength = 0.55;
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.half = [rt(), rt()]; this.quarter = [rt(), rt()];
    this.bright = new THREE.ShaderMaterial({ uniforms: { tSrc: { value: null }, uKnee: { value: 0.8 } }, vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: 'uniform sampler2D tSrc; uniform float uKnee; varying vec2 vUv; void main(){ vec3 c = texture2D(tSrc, vUv).rgb; float l = dot(c, vec3(.2126, .7152, .0722)); float k = smoothstep(uKnee, 1.0, l); gl_FragColor = vec4(c * k * k, 1.); }' });
    this.blur = new THREE.ShaderMaterial({ uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
        void main(){ vec3 s = texture2D(tSrc, vUv).rgb * .227027;
          s += (texture2D(tSrc, vUv + uDir * 1.3846).rgb + texture2D(tSrc, vUv - uDir * 1.3846).rgb) * .3162162;
          s += (texture2D(tSrc, vUv + uDir * 3.2308).rgb + texture2D(tSrc, vUv - uDir * 3.2308).rgb) * .0702703;
          gl_FragColor = vec4(s, 1.); }` });
    this.comp = new THREE.ShaderMaterial({ uniforms: { tA: { value: null }, tB: { value: null }, uK: { value: 1 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } }, vertexShader: VS,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      fragmentShader: `uniform sampler2D tA, tB; uniform float uK, uTime; uniform vec2 uRes; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
        void main(){
          vec3 glow = (texture2D(tA, vUv).rgb * .6 + texture2D(tB, vUv).rgb * .9) * uK;
          vec2 q = vUv - .5; q.x *= uRes.x / uRes.y; float v = smoothstep(.35, 1.05, length(q));
          float grain = (h(vUv * uRes) - .5) * .035;
          // added light, then a darkening towards the corners (premultiplied: rgb added, alpha darkens)
          gl_FragColor = vec4(glow + grain, v * .55);
        }` });
    this.copy = null;
  }
  resize(w, h) {
    const dpr = this.r.getPixelRatio(), W = Math.max(1, Math.floor(w * dpr)), H = Math.max(1, Math.floor(h * dpr));
    if (this.copy && this.copy.image.width === W && this.copy.image.height === H) return;
    if (this.copy) this.copy.dispose();
    this.copy = new THREE.FramebufferTexture(W, H);
    for (const t of this.half) t.setSize(Math.ceil(W / 2), Math.ceil(H / 2));
    for (const t of this.quarter) t.setSize(Math.ceil(W / 4), Math.ceil(H / 4));
    this.comp.uniforms.uRes.value.set(W, H);
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  blurInto([a, b], w, h) {
    this.blur.uniforms.tSrc.value = a.texture; this.blur.uniforms.uDir.value.set(1 / w, 0); this.pass(this.blur, b);
    this.blur.uniforms.tSrc.value = b.texture; this.blur.uniforms.uDir.value.set(0, 1 / h); this.pass(this.blur, a);
  }
  /** after the scene has been drawn to the screen */
  apply(t) {
    if (!this.enabled || !this.copy) return;
    const r = this.r, auto = r.autoClear, tm = r.toneMapping;
    r.autoClear = false; r.toneMapping = THREE.NoToneMapping;
    r.copyFramebufferToTexture(this.copy);
    this.bright.uniforms.tSrc.value = this.copy; this.pass(this.bright, this.half[0]);
    const hw = this.half[0].width, hh = this.half[0].height;
    this.blurInto(this.half, hw, hh); this.blurInto(this.half, hw, hh);
    this.blur.uniforms.tSrc.value = this.half[0].texture; this.blur.uniforms.uDir.value.set(0, 0); this.pass(this.blur, this.quarter[0]);
    const qw = this.quarter[0].width, qh = this.quarter[0].height;
    this.blurInto(this.quarter, qw, qh); this.blurInto(this.quarter, qw, qh);
    this.comp.uniforms.tA.value = this.half[0].texture; this.comp.uniforms.tB.value = this.quarter[0].texture;
    this.comp.uniforms.uK.value = this.strength; this.comp.uniforms.uTime.value = t % 100;
    this.pass(this.comp, null);
    r.autoClear = auto; r.toneMapping = tm;
  }
}
