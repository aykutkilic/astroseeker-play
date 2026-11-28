// Celeste: a glassy, Siri-like orb with ribbons of colour swirling inside it. It breathes
// when idle, swirls faster while thinking, and swells with the voice when speaking
// (the level comes from the narrator: an analyser on the voice, or the words as written).
import * as THREE from '../vendor/three.module.min.js';

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;
export { NOISE };

export class Orb {
  constructor(canvas) {
    this.canvas = canvas;
    this.level = 0; this.target = 0; this.mode = 'idle'; this.spin = 0;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }));
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); r.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 10);
    this.camera.position.set(0, 0, 4.4);
    this.uniforms = { uTime: { value: 0 }, uLevel: { value: 0 }, uSpin: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, premultipliedAlpha: true,
      vertexShader: /* glsl */ `
        uniform float uTime, uLevel; varying vec3 vN, vP, vV; ${NOISE}
        void main(){
          vec3 p = position;
          float n = snoise(normal * 1.6 + vec3(0., 0., uTime * .7));
          p += normal * n * (.03 + uLevel * .16);
          vN = normalize(normalMatrix * normal); vP = position;
          vec4 mv = modelViewMatrix * vec4(p, 1.); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uLevel, uSpin; varying vec3 vN, vP, vV; ${NOISE}
        void main(){
          float fres = pow(1. - max(dot(vN, vV), 0.), 2.2);
          float t = uTime * (.35 + uSpin) ;
          vec3 q = vP * 1.3;
          float a = snoise(q + vec3(t, 0., 0.));
          float b = snoise(q * 1.4 + vec3(0., t * 1.2, 3.));
          float c = snoise(q * 0.9 + vec3(5., 0., t * .8));
          vec3 col = vec3(0.02, 0.02, 0.08);
          col += vec3(0.10, 0.85, 1.00) * smoothstep(.15, .9, a) * (.8 + uLevel);
          col += vec3(1.00, 0.25, 0.75) * smoothstep(.2, .95, b) * (.75 + uLevel);
          col += vec3(0.55, 0.35, 1.00) * smoothstep(.1, .9, c) * .9;
          col += vec3(1.0, .85, .45) * pow(max(0., a * b), 1.5) * (.5 + 2. * uLevel);
          col += vec3(.6, .8, 1.) * fres * (1.1 + uLevel);
          // a glassy highlight
          vec3 h = normalize(vec3(-.4, .6, 1.));
          col += pow(max(dot(reflect(-vV, vN), h), 0.), 40.) * .9;
          float alpha = clamp(.55 + fres * .6 + length(col) * .25, 0., 1.);
          gl_FragColor = vec4(col * alpha, alpha);
        }`,
    });
    this.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 48), mat);
    this.scene.add(this.ball);
    // the halo
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `uniform float uTime, uLevel; varying vec2 vU;
        void main(){ float d = length(vU); float g = smoothstep(1., .45, d) * (.18 + uLevel * .55);
          vec3 col = mix(vec3(.2,.7,1.), vec3(1.,.3,.8), .5 + .5 * sin(uTime * .8 + atan(vU.y, vU.x) * 2.));
          gl_FragColor = vec4(col * g, g); }`, premultipliedAlpha: true,
    }));
    halo.position.z = -0.6;
    this.scene.add(halo);
    this.clock = new THREE.Clock();
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || 96, h = this.canvas.clientHeight || 96;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  /** idle | thinking | speaking */
  set(mode) { this.mode = mode; }
  pulse(x) { this.target = Math.max(this.target, x); }
  frame() {
    const dt = Math.min(0.05, this.clock.getDelta()), t = this.clock.elapsedTime;
    const breathe = this.mode === 'idle' ? 0.06 + 0.04 * Math.sin(t * 1.6) : 0;
    const want = this.mode === 'speaking' ? this.target : this.mode === 'thinking' ? 0.35 + 0.15 * Math.sin(t * 9) : breathe;
    this.level += (want - this.level) * Math.min(1, dt * (want > this.level ? 18 : 5));
    this.target *= Math.exp(-dt * 6);
    this.spin += ((this.mode === 'thinking' ? 1.6 : this.mode === 'speaking' ? 0.6 : 0) - this.spin) * Math.min(1, dt * 3);
    this.uniforms.uTime.value = t; this.uniforms.uLevel.value = this.level; this.uniforms.uSpin.value = this.spin;
    this.ball.rotation.y += dt * (0.2 + this.spin);
    this.ball.scale.setScalar(1 + this.level * 0.08);
    this.renderer.render(this.scene, this.camera);
  }
}
