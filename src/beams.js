// Light after dark that you can see: headlight beams hanging in the air, and tail lamps that throw red on the road behind.
// The beams are worked out in the finished picture, at half its size: along each line of sight, how much lamp light crosses it
// before it meets the ground or a wall. The red light is part of every material (REDLIGHT, added by patch in atmosphere.js).
// Both follow the lamp glass itself, lamp by lamp, so a broken lamp has no beam and a loose wire flickers in all of them.
import * as THREE from 'three';
import { U, DECL } from './atmosphere.js';

export const STRENGTH = { low: .25, high: .15, red: .85, cab: [.6, .3] }; // how strong they look: tuned by eye. cab: how much of your own low and high beam is left from the driver's seat, right above the lamps, where they would hide the road
const CARS = 4, REACH = 150; // the most cars with lights at once, and how far off they still count
const vecs = (n, C = THREE.Vector3) => Array.from({ length: n }, () => new C());

export const RED = { uTail: { value: vecs(CARS * 2, THREE.Vector4) }, uTailF: { value: vecs(CARS) }, uTails: { value: 0 } }; // where each tail lamp is and how bright, which way each car's rear faces, how many lamps
export const REDDECL = `uniform vec4 uTail[${CARS * 2}]; uniform vec3 uTailF[${CARS}]; uniform int uTails;`;
export const REDLIGHT = `
  #ifdef RE_Direct
  for (int i = 0; i < ${CARS * 2}; i++) { if (i >= uTails) break; vec3 L = uTail[i].xyz - vWP; float d2 = dot(L, L); if (d2 > 64.) continue; L /= sqrt(d2);
    float fall = 1. - d2 / 64.; IncidentLight red_; red_.visible = true; red_.direction = normalize((viewMatrix * vec4(L, 0.)).xyz); red_.color = vec3(1., .055, .02) * uTail[i].w * smoothstep(-.25, .55, dot(-L, uTailF[i / 2])) * fall * fall / (d2 + .25);
    RE_Direct(red_, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }
  #endif`;

const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const mat = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 v;\n${fs}`, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, x]) => [k, { value: x }])), depthTest: false, depthWrite: false });
const rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
const COM = 'uniform sampler2D tD; uniform mat4 ip; vec3 P(vec2 u){ vec4 p = ip * vec4(vec3(u, texture2D(tD, u).x) * 2. - 1., 1.); return p.xyz / p.w; }';

export class Beams {
  constructor(post) {
    const tD = post.scene.depthTexture, base = () => ({ tD, ip: new THREE.Matrix4() }); this.post = post; this.air = rt(); this.airB = rt(); this.out = rt(); this.beams = this.red = true; /* the switches in Settings */ this.n = 0; this.ball = new THREE.Sphere(); this.view = new THREE.Frustum(); this.m = new THREE.Matrix4();
    // head, tail: each lamp and how bright; fwd, up, side: which way each car faces; hi: 1 on high beam
    this.mAir = mat(`${COM} ${DECL} uniform mat4 cw; uniform vec4 head[${CARS * 2}], tail[${CARS * 2}]; uniform vec3 fwd[${CARS}], up[${CARS}], side[${CARS}]; uniform float hi[${CARS}]; uniform float thick; uniform int n;
      float hh(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x), mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x), f.y); }
      float shape(vec3 w, int c){ float z = dot(w, fwd[c]); if (z <= .05) return 0.; vec2 a = vec2(dot(w, side[c]), dot(w, up[c])) / z; // how much light a headlight throws that way: a low beam is flat, with a sharp top edge that steps up on the kerb side
        float low = exp(-a.x * a.x * 9.) * smoothstep(.035, -.035, a.y - max(a.x, 0.) * .16) * exp(-pow(min(a.y + .03, 0.) * 5.5, 2.)), core = exp(-dot(a, a) * 26.) * .34, far = exp(-dot(a * vec2(1., 1.25), a) * 24.) * 1.25; return low * mix(1., .45, hi[c]) + core + far * hi[c]; }
      float lamp(vec3 L, int c, vec3 r, float end, float j, bool red){ // samples are spread by angle as seen from the lamp, so few are enough
        vec3 o = L - uCam; float m = dot(o, r), D = max(length(o - r * m), .07), a = atan(-m / D), b = atan((end - m) / D), s = 0.; if (D > (red ? 3.2 : 62.)) return 0.; const int N = 16;
        for (int i = 0; i < N; i++) { vec3 p = uCam + r * (m + D * tan(mix(a, b, (float(i) + j) / float(N)))), w = p - L; float d = length(w); w /= d; float g = red ? smoothstep(0., .8, dot(w, -fwd[c])) * smoothstep(3.2, .2, d) : shape(w, c) * smoothstep(mix(34., 62., hi[c]), 6., d) * smoothstep(0., .5, d);
          float k = dot(w, -r), ph = .55 + .8 * pow(max(k, 0.), 5.) + (red ? 0. : 2.6 * pow(max(-k, 0.), 2.)); s += g * ph * (.62 + .76 * vn(p.xz * .7 + vec2(p.y * .9 - uTime * .22, uTime * .3))); } // brighter looking into the lamps and along with them; uneven, like dust and mist
        return s * (b - a) / D / float(N) * thick; }
      void main(){ vec3 r = (cw * vec4(P(v), 1.)).xyz - uCam; float D = length(r); r /= D; D = min(D, ${REACH + 40}.); ivec2 g = ivec2(gl_FragCoord.xy) & 3; int e = g.x ^ g.y; float j = (float(((e & 1) << 3) | ((g.y & 1) << 2) | (e & 2) | ((g.y & 2) >> 1)) + .5) / 16.; vec3 s = vec3(0.);
        for (int i = 0; i < ${CARS * 2}; i++) { if (i >= n) break; if (head[i].w > .0005) s += vec3(1., .87, .66) * head[i].w * lamp(head[i].xyz, i / 2, r, D, j, false); if (tail[i].w > .0005) s += vec3(1., .055, .02) * tail[i].w * lamp(tail[i].xyz, i / 2, r, D, j, true); }
        gl_FragColor = vec4(min(s, vec3(6.)), 1.); }`, { ...base(), cw: new THREE.Matrix4(), head: vecs(CARS * 2, THREE.Vector4), tail: vecs(CARS * 2, THREE.Vector4), fwd: vecs(CARS), up: vecs(CARS), side: vecs(CARS), hi: new Array(CARS).fill(0), thick: 1, n: 0 }); Object.assign(this.mAir.uniforms, U);
    // sixteen neighbouring dots each look a little further along; the mean of exactly those sixteen has no grain. Near and far things stay apart
    this.mSoft = mat(`${COM} uniform sampler2D tM; uniform vec2 hp; uniform float wide; void main(){ float z = -P(v).z, w = 0.; vec3 s = vec3(0.); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec2 u = v + (vec2(x, y) - mix(2., 1.5, wide)) * mix(1., 1.35, wide) * hp; float k = 1. / (.08 + max(abs(-P(u).z - z) / z - .06, 0.)); s += texture2D(tM, u).rgb * k; w += k; } gl_FragColor = vec4(s / w, 1.); }`, { ...base(), tM: null, hp: new THREE.Vector2(), wide: 0 });
    this.mMix = mat(`${COM} uniform sampler2D tC, tM; uniform vec2 hp; void main(){ float z = -P(v).z, w = 0.; vec3 s = vec3(0.); vec2 b = floor(v / hp - .5);
      for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) { vec2 u = (b + vec2(x, y) + .5) * hp, d = (v - u) / hp; float k = exp(-dot(d, d) * .8) / (.03 + abs(-P(u).z - z) / z); s += texture2D(tM, u).rgb * k; w += k; } gl_FragColor = vec4(texture2D(tC, v).rgb + s / w, 1.); }`, { ...base(), tC: post.scene.texture, tM: this.air.texture, hp: new THREE.Vector2() });
  }
  size(w, h) { this.w = w; this.h = h; this.fit = false; }
  // before the world is drawn: rigs: the cars to light, yours first; dark: 0 by day, 1 at night; thick: more in mist and rain
  aim(rigs, cam, dark, thick, inside = false) { // rigs: yours first; inside: you sit in it
    const u = this.mAir.uniforms; let n = 0; this.n = 0; u.thick.value = thick; this.view.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let any = false;
    for (const rig of rigs) {
      if (n >= CARS) break; const e = rig.eyes, B = rig.body; if (!B.visible || B.position.distanceTo(cam.position) > REACH) continue; B.updateMatrixWorld(); const f = u.fwd.value[n], m = B.matrixWorld; m.extractBasis(u.side.value[n], u.up.value[n], f); RED.uTailF.value[n].copy(f).negate();
      const hi = e.on === 2, k = this.beams && e.on ? .85 * dark * (hi ? 1.7 * STRENGTH.high : STRENGTH.low) * (inside && rig === rigs[0] ? STRENGTH.cab[hi ? 1 : 0] : 1) : 0, red = this.red ? e.red / 6 * STRENGTH.red : 0;
      this.ball.center.copy(B.position).addScaledVector(f, 24); this.ball.radius = 34; const seen = this.view.intersectsSphere(this.ball); u.hi.value[n] = hi ? 1 : 0;
      for (const [i, s, lit] of [[0, 1, e.l], [1, -1, e.r]]) { const at = (o, p) => { const x = s * p[0], y = p[1], z = p[2], a = m.elements; o.x = a[0] * x + a[4] * y + a[8] * z + a[12]; o.y = a[1] * x + a[5] * y + a[9] * z + a[13]; o.z = a[2] * x + a[6] * y + a[10] * z + a[14]; }, H = u.head.value[n * 2 + i], T = u.tail.value[n * 2 + i], R = RED.uTail.value[n * 2 + i];
        at(H, e.head); at(T, e.tail); H.w = seen ? k * lit : 0; T.w = seen ? red * dark * .033 : 0; R.copy(T); R.w = red * 1.7 * (.25 + .75 * dark); any ||= H.w > .0005 || T.w > .0005; }
      f.addScaledVector(u.up.value[n], hi ? -.012 : -.04).normalize(); n++; // low beams dip
    }
    u.n.value = n * 2; RED.uTails.value = this.red ? n * 2 : 0; this.n = any ? n : 0;
  }
  run(cam) { // after it: the picture with the beams in it, or nothing when no lamp shows
    if (!this.n) return null; const p = this.post, hp = this.mMix.uniforms.hp.value; if (!this.fit) { this.fit = true; this.out.setSize(this.w, this.h); for (const t of [this.air, this.airB]) t.setSize(Math.max(1, this.w >> 1), Math.max(1, this.h >> 1)); } // no memory taken until the first lamp comes on
    for (const m of [this.mAir, this.mSoft, this.mMix]) m.uniforms.ip.value.copy(cam.projectionMatrixInverse); this.mAir.uniforms.cw.value.copy(cam.matrixWorld); hp.set(1 / this.air.width, 1 / this.air.height); p.pass(this.mAir, this.air);
    const f = this.mSoft.uniforms; f.hp.value.copy(hp); f.tM.value = this.air.texture; f.wide.value = 0; p.pass(this.mSoft, this.airB); f.tM.value = this.airB.texture; f.wide.value = 1; p.pass(this.mSoft, this.air); p.pass(this.mMix, this.out); return this.out.texture;
  }
}
