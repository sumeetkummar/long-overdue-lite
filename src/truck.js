// Visual rig for the truck: live axles, coils, dampers and links follow the physics.
import * as THREE from 'three';
import { patch, U, DECL } from './atmosphere.js';
import { stage } from './damage.js';
import { CARS } from './cars.js';
import { beamLight, aim, glow, blinkers } from './lights.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { tw: TW } = CARS.truck, V = (x, y, z) => new THREE.Vector3(x, y, z), Z = V(0, 0, 1), a = V(), b = V(), d = V();

// the bonnet is part of the body model: lift its triangles out so it can open
const HINGE = [0, .885, .63], lid = (x, y, z) => z > .58 && z < 1.98 && y > .77 && y < 1 && Math.abs(x) < .745, scoop = (x, y, z) => Math.abs(x) < .2 && y > .9 && y < .95 && z > .85 && z < 1.2;
const split = (g, test) => {
  const P = g.attributes.position, I = g.index, on = [], off = [], n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map((k) => I ? I.getX(i + k) : i + k); (t.every((v) => test(P.getX(v), P.getY(v), P.getZ(v))) ? on : off).push(...t); }
  return [off, on].map((l) => { const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(l); return o; });
};
let bay = null; export const engine = () => bay ||= mergeGeometries([ // only there to be seen when the bonnet is up
  [1.36, .02, 1.22, 0, .79, 1.29, '#17181a'], [.46, .16, .66, 0, .84, 1.28, '#4a4d50'], [.36, .07, .58, 0, .93, 1.28, '#b8431f'], [.30, .16, .22, .46, .86, .86, '#22262a'], [.26, .03, .18, .46, .95, .86, '#d8b04a'], [.24, .15, .24, -.46, .86, .92, '#d9d2c0'], [1.0, .13, .09, 0, .85, 1.80, '#33373a'], [.10, .10, .40, -.32, .86, 1.36, '#8d9092'], [.07, .07, .50, .31, .87, 1.42, '#1b1c1e'],
].map(([w, h, l, x, y, z, hex]) => { const g = new THREE.BoxGeometry(w, h, l).translate(x, y, z).toNonIndexed(), c = new THREE.Color(hex); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3)); return g; }));

export function materials(tag = '') { // tag: keeps the shaders of one kind of car apart from another's
  const std = (o, k) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), { key: k + tag });
  const lacquer = (k) => patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .42, metalness: .05, clearcoat: 1, clearcoatRoughness: .08 }), { key: k + tag });
  const M = {
    Paint: lacquer('paint'), Roof: std({ roughness: .5 }, 'roof'), Trim: std({ roughness: .72 }, 'trim'), Metal: std({ roughness: .38, metalness: .75 }, 'metal'), Rubber: std({ roughness: .93 }, 'rub'), Canvas: std({ roughness: .9 }, 'canvas'),
    Spring: std({ roughness: .35, metalness: .2 }, 'spring'), Glass: std({ roughness: .04, metalness: .25 }, 'glass'), Amber: std({ roughness: .3, emissive: '#ff8a20', emissiveIntensity: .15 }, 'amber'),
    Headlight: std({ roughness: .1, emissive: '#fff0cf', emissiveIntensity: 1 }, 'head'), Lightbar: std({ roughness: .1, emissive: '#fff0cf', emissiveIntensity: .3 }, 'bar'), Taillight: std({ roughness: .2, emissive: '#ff1a08', emissiveIntensity: .5 }, 'tail'),
  };
  return M;
}
export function recolour(painted, hex) { // paint the panels, keeping the baked shading
  const red = new THREE.Color('#c23a17').r, c = new THREE.Color(hex);
  for (const p of painted) { const src = p.base.attributes.color, out = new Float32Array(src.count * 3); for (let i = 0; i < src.count; i++) { const k = src.getX(i) / red; out.set([c.r * k, c.g * k, c.b * k], i * 3); } p.own?.dispose(); p.own = p.base.clone(); p.own.setAttribute('color', new THREE.BufferAttribute(out, 3)); p.m.geometry = p.own; }
}
// a burst tyre: whatever part of the rubber is at the bottom right now is pressed flat on the road and bulges out; the rim stays round
export const deflate = (o, k, rubber, r = .42, drop = .09) => {
  const m = o.tyre ??= o.s.children.find((c) => c.material === rubber); if (!m) return;
  if (k < .01) { if (o.own) { m.geometry = o.base; o.own.dispose(); o.own = null; } return; }
  if (!o.own) { o.base = m.geometry; m.geometry = o.own = m.geometry.clone(); }
  const src = o.base.attributes.position.array, pos = o.own.attributes.position, out = pos.array, a = o.s.rotation.x, c = Math.cos(a), s = Math.sin(a), F = r - drop * k;
  for (let i = 0; i < src.length; i += 3) { let x = src[i], y = src[i + 1] * c - src[i + 2] * s, z = src[i + 1] * s + src[i + 2] * c; const e = -F - y; if (e > 0) { y = -F; x *= 1 + e * 2.2; z *= 1 + e * 1.4; } out[i] = x; out[i + 1] = y * c + z * s; out[i + 2] = -y * s + z * c; }
  pos.needsUpdate = true;
};
export function puff(fx, body, dt, much, v, wide, y, z, long) { // smoke from the engine bay
  const k = Math.min(1, Math.max(0, (much - .4) / .4)), r = () => Math.random() - .5; for (let n = much * dt * 22 * (1 + 1.6 * k); n > Math.random(); n--) { a.set(r() * wide, y, z + r() * long).applyQuaternion(body.quaternion).add(body.position); fx.emit(a.x, a.y, a.z, v.x * .6 * k + r() * .5, 1.1 + Math.random() * .8, v.z * .6 * k + r() * .5, .30 + .35 * k, .8 + .6 * k, 1.6 + .5 * k + Math.random() * 1.2, (.16 + .30 * much) * (1 - k) + k, 2); } // k: thick once the engine is nearly gone
}

export function truckRig(models, scene, { color = null, beam = true } = {}) {
  const M = materials();
  const make = (n, only) => { const g = new THREE.Group(); for (const p of models[n]) { const m = new THREE.Mesh(p.geometry, M[only || p.material.name] || M.Trim); m.castShadow = m.receiveShadow = true; g.add(m); } return g; };
  // from the driver's seat the solid body is hollowed out where the cabin is
  const cab = { value: 0 }; for (const k of ['Paint', 'Roof', 'Trim', 'Metal', 'Canvas']) { const base = M[k].onBeforeCompile; M[k].onBeforeCompile = (s, r) => {
    base(s, r); s.uniforms.uCab = cab; s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position; if (uCab > .5 && position.y > .55) transformed.y -= .21 * smoothstep(.58, .68, position.z); // the bonnet sits below the dash line').replace('#include <common>', '#include <common>\nvarying vec3 vLoc; uniform float uCab;');
    s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `if (uCab > .5) { float u = max(vLoc.y - .76, 0.); if (vLoc.y > .30 && vLoc.y < 1.388 && vLoc.z > -1.91 && vLoc.z < .60 - u * .66 && abs(vLoc.x) < .735 - u * .155) discard;${k === 'Trim' ? ' float q = .90 + (.62 - vLoc.z) * 1.588; if (vLoc.z > .58 && vLoc.y > .95 || vLoc.x < -.66 && vLoc.x > -.86 && vLoc.z > .2 && (abs(vLoc.y - q) < .11 || vLoc.z > .55 && vLoc.y > .76 || vLoc.y > 1.4) || abs(vLoc.x) < .72 && vLoc.z > .5 && vLoc.z < .72 && vLoc.y > .77) discard;' : ''} }\n#include <clipping_planes_fragment>`).replace('#include <common>', '#include <common>\nvarying vec3 vLoc; uniform float uCab;');
  }; }
  // a hard knock leaves the front bumper hanging off its left end and the rear one off its right end: it turns about the right-hand bolt and jiggles as you drive
  const hang = { value: 0 }; { const base = M.Trim.onBeforeCompile; M.Trim.onBeforeCompile = (s, r) => {
    base(s, r); s.uniforms.uHang = hang; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uHang;').replace('#include <begin_vertex>', `#include <begin_vertex>
      if (uHang > .001 && position.z > 1.93 && position.y < .30 && !(abs(abs(position.x) - .5) < .07 && position.y > .19)) { vec2 d = transformed.xy - vec2(.86, .18); float c = cos(uHang), n = sin(uHang); transformed.xy = vec2(.86, .18) + vec2(d.x * c - d.y * n, d.x * n + d.y * c); transformed.z += .25 * uHang * smoothstep(.86, -.86, position.x); }
      if (uHang > .001 && position.z < -2.0 && position.y < .30) { float h = -.85 * uHang; vec2 d = transformed.xy - vec2(-.85, .17); float c = cos(h), n = sin(h); transformed.xy = vec2(-.85, .17) + vec2(d.x * c - d.y * n, d.x * n + d.y * c); transformed.z -= .2 * uHang * smoothstep(-.85, .85, position.x); } // the rear one hangs from the other side`); }; }
  // headlights and the two round bumper lights share one material; each can go out by itself
  const lit = { value: new THREE.Vector4(1, 1, 1, 1) }; { const base = M.Headlight.onBeforeCompile; M.Headlight.onBeforeCompile = (s, r) => { // x < 0 headlight, x > 0 headlight, x < 0 bumper, x > 0 bumper
    base(s, r); s.uniforms.uLit = lit; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uLit; varying float vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = abs(position.x) > .42 ? (position.x < 0. ? uLit.x : uLit.y) : (position.x < 0. ? uLit.z : uLit.w);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vLit; diffuseColor.rgb *= mix(.22, 1., vLit);'); }; }
  const body = new THREE.Group(); scene.add(body); body.add(make('Body'));
  const hood = new THREE.Group(), motor = new THREE.Mesh(engine(), M.Metal), cut = []; hood.position.set(...HINGE); hood.rotation.order = 'XYZ'; motor.visible = false; motor.receiveShadow = true; let lift = 0;
  for (const m of [...body.children[0].children]) { const test = m.material === M.Paint ? lid : m.material === M.Trim ? scoop : null; if (!test) continue; const [rest, top] = split(m.geometry, test); cut.push(rest, top); m.geometry = rest; const o = new THREE.Mesh(top, m.material); o.castShadow = o.receiveShadow = true; o.position.set(-HINGE[0], -HINGE[1], -HINGE[2]); hood.add(o); }
  body.children[0].add(hood, motor); const glass = body.children[0].children.filter((m) => m.material === M.Glass || m.material === M.Headlight); // glass and lamp lenses: unseen from the driver's seat
  const painted = [...body.children[0].children, ...hood.children].filter((m) => m.material === M.Paint).map((m) => ({ m, base: m.geometry, own: null }));
  const paint = (hex) => recolour(painted, hex);
  if (color) paint(color);
  const wheels = [0, 1, 2, 3].map(() => { const p = new THREE.Group(), s = make('Wheel'); p.rotation.order = 'ZYX'; p.add(s); body.add(p); return { p, s }; });
  const ends = [0, 1].map((e) => {
    const z = e ? -1.35 : 1.35, dir = e ? -1 : 1, axle = make('Axle'); axle.rotation.y = e ? Math.PI : 0; body.add(axle);
    const parts = []; for (const s of [1, -1]) {
      const spring = make('Spring'), low = make('Rod'), hi = make('Rod'), link = make('Rod'), top = make('Rod', 'Trim'); body.add(spring, low, hi, link, top);
      parts.push({ spring, low, hi, link, top, s });
    }
    return { z, dir, axle, parts };
  });
  const span = (o, from, to, r) => { o.position.copy(from); d.subVectors(to, from); const l = d.length(); o.scale.set(r, r, l); o.quaternion.setFromUnitVectors(Z, d.divideScalar(l)); };
  const eyes = { head: [.64, .50, 2.06], tail: [.735, .54, -2.08], l: 1, r: 1, on: 0, red: 0 }; // the lamps on the left (the right mirrors them), what each headlight still gives, the beam switch, the tail lamps: for the light in the air and on the road
  const lamp = beamLight([0, .62, 2.12]), blink = blinkers(M); if (beam) body.add(lamp, lamp.target); // friends' lamps glow but cast no light, to keep frames cheap

  return {
    body, M, lamp, wheels, paint, eyes,
    bonnet(open, dt) { // swings up, and settles with a little bounce
      lift += ((open ? 1 : 0) - lift) * (1 - Math.exp(-dt * (open ? 5 : 9))); if (lift < .002) lift = 0; hood.rotation.x = -1.05 * lift - .05 * Math.sin(lift * Math.PI * 3) * (1 - lift); motor.visible = lift > .04;
    },
    smoke(fx, dt, much, v) { // out of the engine bay
      puff(fx, body, dt, much, v, .8, .95, 1.3, .7);
    },
    inside(on) { cab.value = on ? 1 : 0; for (const g of glass) g.visible = !on; },
    dispose() { scene.remove(body); for (const o of wheels) o.own?.dispose(); for (const p of painted) p.own?.dispose(); for (const g of cut) g.dispose(); for (const k in M) M[k].dispose(); lamp.dispose(); },
    update(car, t, lamps) {
      const p = car.body.translation(), q = car.body.rotation();
      body.position.set(car.pp.x, car.pp.y, car.pp.z).lerp(a.set(p.x, p.y, p.z), t);
      body.quaternion.set(car.pq.x, car.pq.y, car.pq.z, car.pq.w).slerp(new THREE.Quaternion(q.x, q.y, q.z, q.w), t);
      const ys = car.wheels.map((w) => w.py + (w.y - w.py) * t);
      ends.forEach((e, k) => {
        const yl = ys[k * 2], yr = ys[k * 2 + 1], tilt = Math.atan2(yl - yr, 2 * TW), mid = (yl + yr) / 2, c = Math.cos(tilt), s = Math.sin(tilt);
        e.axle.position.set(0, mid, e.z); e.axle.rotation.z = e.dir > 0 ? tilt : -tilt;
        const on = (x, y, z, o) => o.set(x * c - y * s, mid + x * s + y * c, e.z + z);
        for (const P of e.parts) {
          on(P.s * .50, .06, 0, a); b.set(P.s * .50, .46, e.z); P.spring.position.copy(a); d.subVectors(b, a); P.spring.scale.set(1, d.length(), 1); P.spring.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
          on(P.s * .60, -.04, -.14 * e.dir, a); b.set(P.s * .52, .56, e.z - .24 * e.dir); span(P.top, b, d.copy(a).lerp(b, .42).clone(), .034); span(P.low, a, b.clone(), .015); P.hi.visible = false;
          on(P.s * .42, -.07, 0, a); b.set(P.s * .40, .02, e.z - .95 * e.dir); span(P.link, a, b.clone(), .024);
        }
        for (const i of [k * 2, k * 2 + 1]) { const w = car.wheels[i], o = wheels[i]; on(i % 2 ? -TW : TW, 0, 0, o.p.position); o.p.rotation.set(0, w.steer, tilt); o.s.rotation.x = w.pspin + (w.spin - w.pspin) * t; deflate(o, w.flat || 0, M.Rubber); }
      });
      const hb = car.beam ?? 1; M.Taillight.emissiveIntensity = car.brakeLight ? 6 : hb ? .5 + lamps * 1.2 : .12; M.Headlight.emissiveIntensity = glow(hb, lamps); blink.set(car); const bad = car.stage ?? stage(car.hurt || 0), n = performance.now() / 1000, w = Math.sin(n * 31) + Math.sin(n * 17.3) + Math.sin(n * 5.1), last = bad < 3 ? 1 : w > 1.1 ? .06 : w > .6 ? .45 : 1; // a loose wire: mostly on, with short dips
      lit.value.set(bad > 1 ? 0 : 1, last, bad > 1 ? 0 : 1, bad > 2 ? 0 : 1); M.Lightbar.emissiveIntensity = bad > 2 || hb < 2 ? .04 : .3 + lamps * 8; /* the roof bar comes on with the high beam */ M.Lightbar.color.setScalar(bad > 2 ? .22 : 1); lamp.position.x = bad > 1 ? .5 : 0; aim(lamp, hb, lamps, (bad > 2 ? .45 : bad > 1 ? .6 : 1) * last); if (bad > 2) M.Taillight.emissiveIntensity *= .25 + .75 * last; /* the same loose wire */ eyes.on = hb; eyes.l = last; eyes.r = bad > 1 ? 0 : 1; eyes.red = M.Taillight.emissiveIntensity;
      const droop = bad > 2 ? .26 : bad > 1 ? .12 : 0, jig = droop ? (Math.sin(n * 7.3) * .6 + Math.sin(n * 13.1) * .4) * .018 * (1 + Math.min(Math.abs(car.speed || 0) / 8, 2.5)) : 0; hang.rest = (hang.rest || 0) + (droop - (hang.rest || 0)) * .08; hang.value = hang.rest + jig; // it drops after the knock, and shakes more the faster you go
    },
  };
}

// ---------------------------------------------------------------- dust, spray, motes, tyre tracks
export class Effects {
  constructor(scene) {
    const N = this.N = 900; this.i = 0; this.p = Array.from({ length: N }, () => ({ life: 0 }));
    const geo = this.geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(N * 4), 4));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...U, uH: { value: 800 } }, vertexShader: 'attribute vec4 aD; uniform float uH; varying vec3 vWP; varying vec4 vA; void main(){ vA = aD; vWP = position; vec4 p = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = aD.y > 0. ? min(aD.x * uH / -p.z, 420.) : 0.; }',
      fragmentShader: `varying vec3 vWP; varying vec4 vA; ${DECL} float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; float a = (1. - r) * (1. - r); a *= mix(1., smoothstep(.1, .75, n(q * 2.2 + vA.w * 40.) * .65 + n(q * 5. + vA.w * 90.) * .35), vA.z < .5 ? .85 : 1.);
          vec3 base = vA.z < .5 ? vec3(.52, .37, .24) : vA.z > 1.5 ? vec3(.16, .155, .15) : vec3(.80, .88, .90); float mu = max(dot(normalize(vWP - uCam), uSun), 0.); vec3 L = mix(uZen, uHor, .5) * .95 + uSunCol * (.13 + .34 * pow(mu, 4.)) * (.75 - .35 * q.y * -1.);
          gl_FragColor = vec4(applyFog(base * L, vWP), a * vA.y); }`,
    });
    this.u = m.uniforms; this.pts = new THREE.Points(geo, m); this.pts.frustumCulled = false; this.pts.renderOrder = 20; scene.add(this.pts);

    // sunlit motes drifting around the camera
    const mp = new Float32Array(700 * 3).map(() => Math.random()); const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    this.motes = new THREE.Points(mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: `${DECL} varying float vK; void main(){ vec3 S = vec3(34., 9., 34.), p = position * S + vec3(sin(uTime * .3 + position.x * 40.), sin(uTime * .22 + position.z * 60.) * .6, uTime * .35); p = mod(p - uCam, S) - S * .5 + uCam; vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; float mu = max(dot(normalize(p - uCam), uSun), 0.); vK = (.10 + 1.3 * pow(mu, 5.)) * smoothstep(17., 9., length(p - uCam)) * (.6 + .4 * sin(uTime * 2. + position.y * 90.)); gl_PointSize = clamp(26. / -q.z, 1., 5.); }`, fragmentShader: `${DECL} varying float vK; void main(){ vec2 q = gl_PointCoord * 2. - 1.; gl_FragColor = vec4(uSunCol * vK * .32 * max(0., 1. - dot(q, q)), 1.); }` }));
    this.motes.frustumCulled = false; this.motes.renderOrder = 21; scene.add(this.motes);

    this.K = 520; this.scene = scene; this.tracks = new Map();
    this.tm = patch(new THREE.MeshStandardMaterial({ color: '#33241a', vertexColors: true, transparent: true, depthWrite: false, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { key: 'trk' });
  }
  ruts(car) { // each truck leaves its own tyre tracks
    let o = this.tracks.get(car); if (o) return o; const K = this.K, tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(K * 4 * 4 * 3), 3)); tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(K * 4 * 4 * 4), 4)); tg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(K * 4 * 4 * 3).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    const ix = []; for (let i = 0; i < K * 4; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); tg.setIndex(ix);
    const mesh = new THREE.Mesh(tg, this.tm); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 1; this.scene.add(mesh);
    o = { tg, mesh, seg: [0, 1, 2, 3].map(() => ({ k: 0, last: null, la: null, lb: null })) }; this.tracks.set(car, o); return o;
  }
  drop(car) { const o = this.tracks.get(car); if (o) { this.scene.remove(o.mesh); o.tg.dispose(); this.tracks.delete(car); } }
  emit(x, y, z, vx, vy, vz, size, grow, life, alpha, kind) { const o = this.p[this.i = (this.i + 1) % this.N]; Object.assign(o, { x, y, z, vx, vy, vz, size, grow, life, max: life, alpha, kind, seed: Math.random() }); }
  trail(dt, car) {
    const T = this.ruts(car), R = () => Math.random() - .5, v = car.body.linvel(), sp = Math.hypot(v.x, v.z), q = car.body.rotation(), fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    car.wheels.forEach((w, i) => {
      const s = T.seg[i]; if (!w.ground || car.teleported) { s.last = null; return; }
      const sl = w.slip + w.slipLat, h = w.hit;
      if (w.surf === 'water') { const n = Math.min(3, sp * dt * 9); for (let k = 0; k < n; k++) if (Math.random() < n) this.emit(h.x + R() * .4, .04, h.z + R() * .4, v.x * .35 + R() * 2.4, 1 + Math.random() * sp * .34, v.z * .35 + R() * 2.4, .16, .9, .5 + Math.random() * .4, .55, 1); }
      else {
        const rate = (w.surf === 'dirt' ? 1 : w.surf === 'tar' ? Math.min(.35, .02 + sl * .05) : .35) * Math.min(1.4, sp * .035 + sl * .22) * Math.min(1, w.load / 2500);
        if (Math.random() < rate * dt * 60) this.emit(h.x + R() * .3, h.y + .12, h.z + R() * .3, v.x * .12 - fx * w.slip * .22 + R(), .35 + Math.random() * .7 + sl * .06, v.z * .12 - fz * w.slip * .22 + R(), .55, 1.5 + sp * .05, 1.1 + Math.random() * 1.5, Math.min(.42, .07 + rate * .24), 0);
      }
      if (w.surf === 'water') { s.last = null; return; }
      if (s.last && Math.hypot(h.x - s.last.x, h.z - s.last.z) < .28) return;
      if (s.last) {
        const dx = h.x - s.last.x, dz = h.z - s.last.z, l = Math.hypot(dx, dz), sx = dz / l * .125, sz = -dx / l * .125, A = [h.x + sx, h.y + .018, h.z + sz], B = [h.x - sx, h.y + .018, h.z - sz], al = Math.min(.5, (w.surf === 'tar' ? .02 : .13) + sl * .05);
        if (s.la && l < 1.2) { const o = (i * this.K + s.k) * 4, P = T.tg.attributes.position, Cc = T.tg.attributes.color; [s.la, s.lb, A, B].forEach((c, j) => { P.setXYZ(o + j, ...c); Cc.setXYZW(o + j, 1, 1, 1, j < 2 ? s.al : al); }); for (let f = 1; f < 24; f++) { const z = (i * this.K + (s.k + f) % this.K) * 4; for (let j = 0; j < 4; j++) Cc.setW(z + j, Cc.getW(z + j) * .9); } s.k = (s.k + 1) % this.K; P.needsUpdate = Cc.needsUpdate = true; }
        s.la = A; s.lb = B; s.al = al;
      } else s.la = null;
      s.last = { x: h.x, z: h.z };
    });
    car.teleported = false;
  }
  step(dt, cars) {
    for (const c of cars) this.trail(dt, c);
    const P = this.geo.attributes.position, D = this.geo.attributes.aD;
    this.p.forEach((o, i) => {
      if (o.life <= 0) { D.setXYZW(i, 0, 0, 0, 0); return; } o.life -= dt; const wet = o.kind === 1, k = 1 - Math.exp(-dt * (wet ? .6 : 1.8)); o.vx += ((wet ? 0 : .5) - o.vx) * k; o.vz += ((wet ? 0 : .3) - o.vz) * k; o.vy += wet ? -9.8 * dt : ((o.kind ? .9 : .14) - o.vy) * k; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.size += o.grow * dt; const t = o.life / o.max;
      P.setXYZ(i, o.x, o.y, o.z); D.setXYZW(i, o.size, o.alpha * Math.min(1, (1 - t) * 8) * t * t, o.kind, o.seed);
    });
    P.needsUpdate = D.needsUpdate = true;
  }
}
