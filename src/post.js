// HDR pipeline: MSAA scene -> half-res ambient occlusion -> headlight beams -> light shafts -> bloom chain -> grade.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U } from './atmosphere.js';
import { Beams } from './beams.js';

const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const mat = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 v;\n${fs}`, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, x]) => [k, { value: x }])), depthTest: false, depthWrite: false, ...extra });
const rt = (type = THREE.HalfFloatType, format = THREE.RGBAFormat) => new THREE.WebGLRenderTarget(4, 4, { type, format, depthBuffer: false });

export class Post {
  constructor(renderer, lite = false) { // lite, for phones: no ambient occlusion pass (the models have it baked in), fewer samples, shorter bloom
    this.lite = lite; this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true; this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true; this.glow = this.rays = true; this.blur = !lite; /* the switches in Settings, with occlude */ this.r = renderer; this.q = new FullScreenQuad();
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: lite ? 2 : 4 }); this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.ao = rt(THREE.UnsignedByteType); this.aoB = rt(THREE.UnsignedByteType); this.ray = rt(); this.rayB = rt(); this.mips = Array.from({ length: lite ? 5 : 6 }, () => [rt(), rt()]);
    const D = this.scene.depthTexture, T = this.scene.texture, px = () => new THREE.Vector2();
    this.mAO = mat(`uniform sampler2D tD; uniform mat4 ip; uniform vec2 px; uniform float ps;
      vec3 P(vec2 u){ vec4 p = ip * vec4(vec3(u, texture2D(tD, u).x) * 2. - 1., 1.); return p.xyz / p.w; }
      void main(){ vec3 p = P(v); float z = -p.z; if (z > 150.) { gl_FragColor = vec4(1.); return; }
        vec3 r = P(v + vec2(px.x, 0.)), l = P(v - vec2(px.x, 0.)), t = P(v + vec2(0., px.y)), b = P(v - vec2(0., px.y));
        vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l, dy = abs(t.z - p.z) < abs(p.z - b.z) ? t - p : p - b, n = normalize(cross(dx, dy));
        float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.283, R = mix(.75, 2.2, clamp(z / 60., 0., 1.)), s = 0., rad = min(R * ps / z, .16);
        for (int i = 0; i < 14; i++) { float f = (float(i) + .5) / 14., g = float(i) * 2.39996 + a; vec3 d = P(v + vec2(cos(g) * px.x / px.y, sin(g)) * rad * sqrt(f)) - p; float q = dot(d, d); s += max(dot(d, n) - .0015 * z, 0.) / (q + .02) * max(0., 1. - q / (R * R)) * sqrt(q); }
        gl_FragColor = vec4(vec3(mix(clamp(1. - s / 14. * 2.1, 0., 1.), 1., smoothstep(70., 150., z))), 1.); }`, { tD: D, ip: new THREE.Matrix4(), px: px(), ps: 1 });
    this.mAOB = mat(`uniform sampler2D tA, tD; uniform vec2 px, dir; uniform vec2 nf; float L(float d){ return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
      void main(){ float z = L(texture2D(tD, v).x), s = 0., w = 0.; for (int i = -3; i <= 3; i++) { vec2 u = v + dir * px * float(i); float k = exp(-float(i * i) * .12) * max(.001, 1. - abs(L(texture2D(tD, u).x) - z) / (.04 * z + .1)); s += texture2D(tA, u).x * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.); }`, { tA: null, tD: D, px: px(), dir: new THREE.Vector2(), nf: new THREE.Vector2() });
    this.mMask = mat(`uniform sampler2D tC, tD; uniform vec2 sun; uniform float asp; void main(){ float sky = step(.99999, texture2D(tD, v).x); vec2 d = (v - sun) * vec2(asp, 1.); gl_FragColor = vec4(min(texture2D(tC, v).rgb, vec3(6.)) * sky * exp(-dot(d, d) * 7.), 1.); }`, { tC: T, tD: D, sun: px(), asp: 1 });
    this.mRay = mat(`uniform sampler2D tA; uniform vec2 sun; uniform float len; void main(){ vec2 d = (sun - v) * len / 20.; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 s = vec3(0.); for (int i = 0; i < 20; i++) s += texture2D(tA, v + d * (float(i) + j)).rgb; gl_FragColor = vec4(s / 20., 1.); }`, { tA: null, sun: px(), len: 1 });
    this.mDown = mat(`uniform sampler2D tA; uniform vec2 px; uniform float th; vec3 g(vec2 u){ return min(max(texture2D(tA, u).rgb, vec3(0.)), vec3(500.)); } /* one broken pixel must not spread over the whole screen */ void main(){ vec3 c = g(v) * 4.; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., (i == 0 || i == 2) ? -1. : 1.); c += g(v + o * px) * 2.; } for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(2, 0) : i == 1 ? vec2(-2, 0) : i == 2 ? vec2(0, 2) : vec2(0, -2); c += g(v + o * px); } c /= 16.; if (th > 0.) { c = min(c, vec3(14.)); float l = max(c.r, max(c.g, c.b)); c *= .05 + smoothstep(th, th * 2.6, l); } gl_FragColor = vec4(c, 1.); }`, { tA: null, px: px(), th: 0 });
    this.mUp = mat(`uniform sampler2D tA, tB; uniform vec2 px; void main(){ vec3 c = texture2D(tB, v).rgb * 4.; c += (texture2D(tB, v + px * vec2(1, 0)).rgb + texture2D(tB, v - px * vec2(1, 0)).rgb + texture2D(tB, v + px * vec2(0, 1)).rgb + texture2D(tB, v - px * vec2(0, 1)).rgb) * 2.; c += texture2D(tB, v + px).rgb + texture2D(tB, v - px).rgb + texture2D(tB, v + px * vec2(1, -1)).rgb + texture2D(tB, v - px * vec2(1, -1)).rgb; gl_FragColor = vec4(texture2D(tA, v).rgb + c / 16. * .85, 1.); }`, { tA: null, tB: null, px: px() });
    this.mOut = mat(`uniform sampler2D tC, tA, tB, tR; uniform float exposure, time, rays, speed, fade, sat, con; uniform vec3 lo, hi; uniform vec2 px;
      vec3 aces(vec3 x){ x = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * x, 0., 1.); }
      void main(){ vec2 d = v - .5; float e = dot(d, d); vec3 c = texture2D(tC, v).rgb;${lite ? `
        { vec3 n = texture2D(tC, v + vec2(0., px.y)).rgb, s = texture2D(tC, v - vec2(0., px.y)).rgb, r = texture2D(tC, v + vec2(px.x, 0.)).rgb, l = texture2D(tC, v - vec2(px.x, 0.)).rgb; // sharpen, never past the neighbours
          c = clamp(c + (c - (n + s + r + l) * .25) * .6, min(c, min(min(n, s), min(r, l))), max(c, max(max(n, s), max(r, l)))); }` : ''}
        if (speed > .01) { for (int i = 1; i < 6; i++) c += texture2D(tC, v - d * e * speed * float(i) * .011).rgb; c /= 6.; }
        c *= mix(1., texture2D(tA, v).x, .85); c += texture2D(tB, v).rgb * .085 + texture2D(tR, v).rgb * rays;
        c *= exposure * (1. - e * .62); c = aces(c * 1.25);
        float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, sat); c = mix(c * lo, c * hi, smoothstep(.05, .6, l)); c = mix(c, c * c * (3. - 2. * c), con); // each map's grade: saturation, shadow and highlight tints, an S-curve
        c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
        c += (fract(sin(dot(gl_FragCoord.xy + time * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .014; gl_FragColor = vec4(c * fade, 1.); }`,
    { tC: T, tA: null, tB: null, tR: null, px: px(), exposure: 1, time: 0, rays: 0, speed: 0, fade: 1, sat: 1.1, con: 0, lo: new THREE.Vector3(.965, 1, 1.05), hi: new THREE.Vector3(1.03, 1, .965) });
    this.s = new THREE.Vector3(); this.beams = new Beams(this);
  }
  smooth(on) { const n = on ? this.lite ? 2 : 4 : 0; if (this.scene.samples === n) return; this.scene.samples = n; this.scene.dispose(); } // smooth edges
  size(w, h) {
    this.w = w; this.h = h; this.beams.size(w, h); this.scene.setSize(w, h); const f = (k) => [Math.max(1, w / k | 0), Math.max(1, h / k | 0)];
    if (this.occlude !== false) for (const t of [this.ao, this.aoB]) t.setSize(...f(2)); for (const t of [this.ray, this.rayB]) t.setSize(...f(4)); this.mips.forEach((m, i) => m.forEach((t) => t.setSize(...f(2 ** (i + 1)))));
  }
  pass(m, target) { this.q.material = m; this.r.setRenderTarget(target); this.q.render(this.r); }
  render(scene, cam, o) {
    const r = this.r; r.setRenderTarget(this.scene); r.clear(); r.render(scene, cam);
    let u; if (this.occlude !== false) { u = this.mAO.uniforms; u.ip.value.copy(cam.projectionMatrixInverse); u.px.value.set(2 / this.w, 2 / this.h); u.ps.value = .5 * cam.projectionMatrix.elements[5]; this.pass(this.mAO, this.ao);
    u = this.mAOB.uniforms; u.nf.value.set(cam.near, cam.far); u.px.value.set(2 / this.w, 2 / this.h); u.tA.value = this.ao.texture; u.dir.value.set(1, 0); this.pass(this.mAOB, this.aoB); u.tA.value = this.aoB.texture; u.dir.value.set(0, 1); this.pass(this.mAOB, this.ao); }
    const pic = this.beams.run(cam) || this.scene.texture; this.mMask.uniforms.tC.value = this.mOut.uniforms.tC.value = pic; // with the headlight beams in it
    // light shafts
    const s = this.s.copy(U.uSun.value).multiplyScalar(500).add(cam.position).project(cam), front = this.s.z < 1 && Math.abs(s.x) < 1.7 && Math.abs(s.y) < 1.9, k = front && this.rays ? Math.min(1, Math.max(0, 1.7 - Math.max(Math.abs(s.x), Math.abs(s.y))) * 2) : 0;
    if (k > 0) {
      this.mMask.uniforms.sun.value.set(s.x * .5 + .5, s.y * .5 + .5); this.mMask.uniforms.asp.value = this.w / this.h; this.pass(this.mMask, this.ray); u = this.mRay.uniforms; u.sun.value.copy(this.mMask.uniforms.sun.value);
      u.tA.value = this.ray.texture; u.len.value = .85; this.pass(this.mRay, this.rayB); u.tA.value = this.rayB.texture; u.len.value = .85 / 20; this.pass(this.mRay, this.ray);
    }
    // bloom
    let src = pic, w = this.w, h = this.h; u = this.mDown.uniforms;
    if (this.glow) this.mips.forEach((m, i) => { u.tA.value = src; u.px.value.set(1 / w, 1 / h); u.th.value = i ? 0 : 1.15; this.pass(this.mDown, m[0]); src = m[0].texture; w = m[0].width; h = m[0].height; });
    u = this.mUp.uniforms; let up = this.glow ? src : this.black; if (this.glow) for (let i = this.mips.length - 2; i >= 0; i--) { u.tA.value = this.mips[i][0].texture; u.tB.value = up; u.px.value.set(1 / this.mips[i + 1][0].width, 1 / this.mips[i + 1][0].height); this.pass(this.mUp, this.mips[i][1]); up = this.mips[i][1].texture; }
    u = this.mOut.uniforms; u.px.value.set(1 / this.w, 1 / this.h); u.tA.value = this.occlude === false ? this.white : this.ao.texture; u.tB.value = up; u.tR.value = this.ray.texture; u.rays.value = k * .32; u.exposure.value = o.exposure; u.time.value = o.time % 10; u.speed.value = this.blur ? o.speed : 0; u.fade.value = o.fade; const g = o.grade || {}; u.sat.value = g.sat ?? 1.1; u.con.value = g.con ?? 0; u.lo.value.fromArray(g.lo || [.965, 1, 1.05]); u.hi.value.fromArray(g.hi || [1.03, 1, .965]); this.pass(this.mOut, null);
  }
}
