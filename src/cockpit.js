// The view from the driver's seat: right-hand drive, live dials, and two arms that steer and shift.
// Everything hangs off the truck body group: x left, y up, z forward.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { patch } from './atmosphere.js';
import { MAP, track } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const EYE = V(-.36, 1.135, -.37), SCREEN = V(0, .787, .2695), LEAN = V(-.14, 1.16, -.08); // LEAN: where your head goes to see the screen past the gear knob
const HUB = V(-.36, .845, .172), TILT = .30, RIM = .187, GRIP = .30; // steering wheel: centre, rake, radius, how far above level the hands sit
const STICK = V(.0, .49, .15), KNOB = .36, UPPER = .285, FORE = .262, Z = V(0, 0, 1);
const HAND = V(-.128, .752, .222), DIAL = V(-.045, .757, .264), GW = V(.056, -.022, -.104), // on the radio's touch strip, by the next-station button; the wrist on the gripping hand
  POKE = V(.022, .004, .022), at2 = V(), at3 = V(), IC = new THREE.Matrix4(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion(), at4 = new THREE.Quaternion(); // where the left hand waits by the radio, and which way it presses
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, step = (a, b, x) => smooth((x - a) / (b - a));
const TWIST = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-.2, .25, 0)); // each hand rolled forward over the rim (a softer wrist bend) and turned in, bringing the wrists toward the hub
const RATIO = 3.8, HIGH = .72, LOW = -.72, TOP = 1.05, BOTTOM = -1.2; // wheel turn per road-wheel turn; how far up or down the rim a hand works before it re-grips, and can be dragged
// a second shape for the gripping hand with its fingers and thumb let go, blended in while it moves
const turn = (x, z, cx, cz, a) => { const c = Math.cos(a), s = Math.sin(a); x -= cx; z -= cz; return [cx + x * c + z * s, cz - x * s + z * c]; };
// a third shape, for the radio: the index finger out straight, the other three curled into the palm, the thumb eased out
const FIST = [1.05, .5], POINT = [.72, .8, .1]; // the curl at the middle joint and the knuckle; the index straightening at its end joint, middle joint and knuckle
function point(x, y, z) {
  let X = x, Y = y, Q = z; const thumb = y > .03 && z < -.012;
  if (thumb) { const w = -.5 * step(.034, .064, y); /* the thumb tucked in against the curled fingers */ if (w) { const c = Math.cos(w), s = Math.sin(w), v = Y - .028, u = Q + .051; Y = .028 + v * c + u * s; Q = -.051 + u * c - v * s; } }
  else if (y > .022) { [X, Q] = turn(X, Q, .012, .0365, POINT[0] * step(.02, .006, x) * (z > .015 ? 1 : 0)); [X, Q] = turn(X, Q, .0415, .0145, POINT[1] * step(.008, .026, z + Math.max(0, .030 - x) * .5)); [X, Q] = turn(X, Q, .0445, -.021, POINT[2] * step(-.024, -.004, z)); Q = -.021 + (Q + .021) * (1 - .25 * step(-.024, -.004, z)); } /* the pointing finger a quarter shorter, in step with the curled ones */
  else { [X, Q] = turn(X, Q, .0415, .0145, -FIST[0] * step(.008, .026, z + Math.max(0, .030 - x) * .5)); [X, Q] = turn(X, Q, .0445, -.021, -FIST[1] * step(-.024, -.004, z)); }
  return [X, Y, Q];
}
const TIP = (() => { const a = point(.012, .0318, .0365), b = point(-.016, .0318, .0255), d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); return V(...b).addScaledVector(d, .008); })(); // the pointing fingertip, on the gripping hand
const FLIP = (() => { const k = point(.0445, .0318, -.021); return new THREE.Quaternion().setFromAxisAngle(TIP.clone().sub(V(...k)).normalize(), -Math.PI - Math.PI / 6); })(); // the hand turned half round about its pointing finger, so its back faces you, and 30 degrees more anticlockwise as you see it
const SPIN = new THREE.Quaternion().setFromAxisAngle(LEAN.clone().sub(DIAL).normalize(), Math.PI / 9); // and 20 degrees anticlockwise as you see it, about the fingertip, so the hand lines up with the forearm
function letGo(mesh) {
  const P = mesh.geometry.attributes.position, d = new Float32Array(P.count * 3), f = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let X = x, Y = y, Q = z; [X, Q] = turn(X, Q, .0415, .0145, .75 * step(.008, .026, z + Math.max(0, .030 - x) * .5)); [X, Q] = turn(X, Q, .0445, -.021, .55 * step(-.024, -.004, z));
    const w = .5 * step(.038, .064, y) * (z < -.012 ? 1 : 0); if (w) { const c = Math.cos(w), s = Math.sin(w), v = Y - .028, u = Q + .051; Y = .028 + v * c + u * s; Q = -.051 + u * c - v * s; }
    d.set([X - x, Y - y, Q - z], i * 3);
    [X, Y, Q] = point(x, y, z); f.set([X - x, Y - y, Q - z], i * 3);
  }
  mesh.geometry.morphAttributes.position = [new THREE.BufferAttribute(d, 3), new THREE.BufferAttribute(f, 3)]; mesh.geometry.morphTargetsRelative = true; mesh.updateMorphTargets(); mesh.frustumCulled = false;
}
// After dark: a small warm lamp in the roof and the spill of the dials. Only the cabin's own materials know about them, so the road outside stays as dark as it was, and the mirrors and the windscreen too.
export const CABIN = { roof: .5, dash: .035 }; // how bright each one is
const LAMP = { jeep: [V(0, 1.337, .147), V(0, -.58, -.81)], saloon: [V(0, 1.342, .088), V(0, -.86, -.51)] }, /* the lamp between the sun visors: where, and which way it looks, in each kind of cab */ DASH = V(-.36, .90, .20), LIGHT = { uRoof: { value: new THREE.Vector4() }, uDash: { value: new THREE.Vector4() } }; // the place in the world, and the strength
const glow = (mat, name) => { const base = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { base(s, r); Object.assign(s.uniforms, LIGHT); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uRoof, uDash;')
  .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { vec3 r_ = uRoof.xyz - vWP, d_ = uDash.xyz - vWP; float a_ = dot(r_, r_), b_ = dot(d_, d_); // soft all round: a lamp behind a frosted cover. Black plastic shines a little, and the arms and flags are held back, so it all stays dim
    float ra_ = max(0., dot(normal, normalize((viewMatrix * vec4(r_, 0.)).xyz)) * .7 + .3), da_ = max(0., dot(normal, normalize((viewMatrix * vec4(d_, 0.)).xyz)) * .8 + .2);
    reflectedLight.indirectDiffuse += (diffuseColor.rgb * .3 + .028) * (vec3(1., .72, .42) * uRoof.w * ra_ / (a_ + .12) + vec3(1., .5, .2) * uDash.w * da_ / (b_ + .02)); }`); }; mat.customProgramCacheKey = () => `cab-${name}`; return mat; };
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

export class Cockpit {
  constructor(models, rig) {
    this.rig = rig; const root = this.root = new THREE.Group(); root.visible = false; rig.body.add(root);
    const std = (o, k) => glow(patch(new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: .95, ...o }), { key: k }), k);
    const M = { Cabin: std({ roughness: .72 }, 'cabin'), Leather: std({ roughness: .58 }, 'leather'), Skin: std({ roughness: .6 }, 'skin'), Sleeve: std({ roughness: .95 }, 'sleeve'), Chrome: std({ roughness: .22, metalness: .85, envMapIntensity: 1 }, 'chrome'), Mirror: std({ roughness: .05, metalness: 1, envMapIntensity: 1 }, 'mirror'), Gloss: std({ roughness: .25 }, 'gloss') };
    const make = (n, to = root) => { const g = new THREE.Group(); for (const p of models[n]) { const m = new THREE.Mesh(toCreasedNormals(p.geometry, n.startsWith('Cab') ? .62 : 1.15), M[p.material.name] || M.Cabin); m.castShadow = false; m.receiveShadow = !['Sleeve', 'Chrome', 'Mirror'].includes(p.material.name) || n !== 'Cab' && p.material.name === 'Sleeve'; g.add(m); } to.add(g); return g; };
    this.M = M; this.cabs = { jeep: make('Cab'), saloon: models.CabSaloon ? make('CabSaloon') : null }; if (this.cabs.saloon) this.cabs.saloon.visible = false; /* the truck's and the Chikoo's jeep-like cab, or a saloon's */ this.col = new THREE.Group(); this.col.position.copy(HUB); this.col.rotation.x = TILT; root.add(this.col); this.wheel = make('SWheel', this.col);
    this.stick = make('Stick'); this.stick.position.copy(STICK); this.charm = make('Charm'); this.charm.position.set(-.085, 1.205, .142); this.swing = { x: 0, z: 0, vx: 0, vz: 0 };
    this.twist = TWIST; this.tip = new THREE.Euler(-.2, .4, -1.4); // how the hand turns on its way to the radio: back of the hand to you, the index finger pointing up to the knob
 // shared with every grip, so it can be tuned live
    this.arms = [1, -1].map((s) => ({ s, grip: make('Grip', this.col), cup: s > 0 ? make('Cup') : null, up: make('Upper'), fore: make('Fore'), shoulder: V(EYE.x + s * .19, .915, -.335), wrist: V(), elbow: V(), reach: 0 }));
    for (const a of this.arms) { a.grip.matrixAutoUpdate = false; a.home = a.s > 0 ? GRIP : Math.PI - GRIP; a.phi = a.base = a.home; a.t = 1; a.idle = 0; a.grip.traverse((o) => o.isMesh && letGo(o)); if (a.cup) a.cup.visible = false; } make('Watch', this.arms[0].fore).position.z = FORE - .030;
    this.turn = this.tv = this.dash = 0; this.head = { y: 0, vy: 0, x: 0, z: 0, pitch: 0, roll: 0 }; this.last = null;

    // --- the lamp between the visors: tap it to switch it. Left alone, it comes on by itself after dark
    { const g = this.lamp = new THREE.Group(), box = new THREE.Mesh(new RoundedBoxGeometry(.118, .046, .022, 3, .009), std({ roughness: .6, vertexColors: false, color: '#4a443b' }, 'lampbox')), lens = new THREE.Mesh(new RoundedBoxGeometry(.092, .030, .010, 3, .0048), new THREE.MeshStandardMaterial({ color: '#d8cdb8', emissive: '#ffc887', emissiveIntensity: 0, roughness: .35, envMapIntensity: .5 })), pad = new THREE.Mesh(new THREE.PlaneGeometry(.16, .085), new THREE.MeshBasicMaterial({ visible: false }));
      lens.position.z = .0095; pad.position.z = .02; g.add(box, lens, pad); root.add(g); this.lens = lens.material; this.tap = pad; this.want = null; this.shine = 0; this.fix('jeep'); } // want: what you picked, or null; tap: a little bigger than the lamp, for thumbs

    // --- dials
    const face = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.translate(256, 256); g.fillStyle = '#0c0d0e'; g.beginPath(); g.arc(0, 0, 254, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#efe6d0'; g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const A0 = -225, SPAN = 270, rad = Math.PI / 180, font = (n) => `600 ${n}px "Barlow Condensed", sans-serif`;
    const scale = (max, step, minor, name, red = 1e9, size = 54) => face((g) => {
      for (let v = 0; v <= max + 1e-6; v += minor) { const a = (A0 + v / max * SPAN) * rad, big = Math.abs(v / step - Math.round(v / step)) < 1e-6; g.lineWidth = big ? 9 : 4; g.strokeStyle = v >= red ? '#ff5a2a' : '#efe6d0'; g.beginPath(); g.moveTo(Math.cos(a) * 236, Math.sin(a) * 236); g.lineTo(Math.cos(a) * (big ? 200 : 216), Math.sin(a) * (big ? 200 : 216)); g.stroke(); if (big) { g.fillStyle = v >= red ? '#ff5a2a' : '#efe6d0'; g.font = font(size); g.fillText(String(Math.round(v)), Math.cos(a) * 160, Math.sin(a) * 160 + 3); } }
      g.fillStyle = '#b9ad93'; g.font = font(34); g.fillText(name, 0, -70);
    });
    const tilt = face((g) => { for (let d = -40; d <= 40; d += 10) for (const s of [0, 180]) { const a = (d + s) * rad; g.lineWidth = d % 20 ? 5 : 9; g.strokeStyle = Math.abs(d) > 25 ? '#ff5a2a' : '#efe6d0'; g.beginPath(); g.moveTo(Math.cos(a) * 236, Math.sin(a) * 236); g.lineTo(Math.cos(a) * 198, Math.sin(a) * 198); g.stroke(); } g.font = font(38); g.fillStyle = '#b9ad93'; g.fillText('TILT', 0, 150); });
    this.lit = []; const ring = std({ roughness: .3, metalness: .8, vertexColors: false, color: '#8b8e8f' }, 'ring'), hand = new THREE.MeshStandardMaterial({ color: '#ff5a22', emissive: '#ff5a22', emissiveIntensity: .35, roughness: .5 });
    const dial = (to, x, y, r, map) => {
      const g = new THREE.Group(); g.position.set(x, y, -.004); g.rotation.y = Math.PI; to.add(g); const m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffd9a0', emissiveIntensity: .2, roughness: .55, envMapIntensity: .4 }); this.lit.push(m);
      const f = new THREE.Mesh(new THREE.CircleGeometry(r, 40), m), o = new THREE.Mesh(new THREE.TorusGeometry(r, r * .065, 6, 36), ring), n = new THREE.Group(), p = new THREE.Mesh(new THREE.BoxGeometry(r * .95, r * .055, .002), hand), cap = new THREE.Mesh(new THREE.CylinderGeometry(r * .12, r * .14, .006, 12).rotateX(Math.PI / 2), ring); p.position.set(r * .33, 0, .004); n.add(p); cap.position.z = .005; f.receiveShadow = true; g.add(f, o, n, cap); return n;
    };
    const mini = (name, lo, hi) => face((g) => { for (let i = 0; i <= 4; i++) { const a = (-160 + i * 35) * rad; g.lineWidth = i % 2 ? 9 : 16; g.strokeStyle = (hi === 'H' ? i === 4 : i === 0) ? '#ff5a2a' : '#efe6d0'; g.beginPath(); g.moveTo(Math.cos(a) * 225, Math.sin(a) * 225); g.lineTo(Math.cos(a) * 165, Math.sin(a) * 165); g.stroke(); } g.font = font(100); g.fillText(lo, -165, 45); g.fillText(hi, 165, 45); g.font = font(64); g.fillStyle = '#b9ad93'; g.fillText(name, 0, 150); });
    const pod = new THREE.Group(); pod.position.set(-.36, .922, .280); pod.rotation.x = .40; root.add(pod); const side = new THREE.Group(); side.position.set(-.640, .966, .385); side.rotation.order = 'YXZ'; side.rotation.set(.22, -.40, 0); root.add(side);
    this.needles = { kmh: dial(pod, .061, .012, .050, scale(140, 20, 10, 'km/h')), rpm: dial(pod, -.061, .012, .050, scale(6, 1, .5, 'rpm x1000', 5, 64)), fuel: dial(pod, .136, -.020, .021, mini('FUEL', 'E', 'F')), temp: dial(pod, -.136, -.020, .021, mini('TEMP', 'C', 'H')), roll: dial(side, 0, 0, .028, tilt) };
    this.needles.roll.children[0].scale.set(1.9, 1.4, 1); this.needles.roll.children[0].position.x = 0; this.heat = .12;
    // green digits inside the big dials: altitude and the time of day
    this.digits = [.061, -.061].map((x) => { const cv = document.createElement('canvas'); cv.width = 192; cv.height = 56; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(.039, .0114), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.rotation.y = Math.PI; m.position.set(x, -.0205, -.0068); pod.add(m); return { cv, t, m, s: '' }; });
    // the screen: the whole road, and where you are on it
    { const W = 512, H = 336, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      this.road = () => { const g = cv.getContext('2d'); g.fillStyle = '#0d1a20'; g.fillRect(0, 0, W, H); const xs = track.map((p) => p.x), zs = track.map((p) => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), turn = z1 - z0 > x1 - x0, w = turn ? z1 - z0 : x1 - x0, h = turn ? x1 - x0 : z1 - z0, k = Math.min((W - 50) / w, (H - 190) / h);
      this.map = (p) => { const a = turn ? p.z - (z0 + z1) / 2 : -(p.x - (x0 + x1) / 2), b = turn ? -(p.x - (x0 + x1) / 2) : -(p.z - (z0 + z1) / 2); return [W / 2 + a * k, 130 + b * k]; };
      g.lineJoin = 'round'; for (const [lw, col] of [[13, '#1f3b45'], [5, '#ffb24a']]) { g.lineWidth = lw; g.strokeStyle = col; g.beginPath(); track.forEach((p, i) => { const q = this.map(p); i ? g.lineTo(...q) : g.moveTo(...q); }); if (!MAP.open) g.closePath(); g.stroke(); }
      g.fillStyle = '#14272f'; g.fillRect(0, 0, W, 44); g.fillStyle = '#dfeaea'; g.font = '600 30px "Barlow Condensed", sans-serif'; g.textBaseline = 'middle'; g.fillText(MAP.number ? `${MAP.title}, leg ${MAP.number}` : MAP.title, 16, 23, W - 32); t.needsUpdate = true; }; this.road();
      const scr = this.screen = new THREE.Mesh(new THREE.PlaneGeometry(.128, .084), new THREE.MeshBasicMaterial({ map: t })); scr.rotation.y = Math.PI; scr.position.set(0, .787, .2695); root.add(scr); this.dot = new THREE.Mesh(new THREE.CircleGeometry(.0028, 14), new THREE.MeshBasicMaterial({ color: '#ff3b1e' })); this.dot.position.z = .0006; scr.add(this.dot); this.size = [W, H]; }
    // the radio: a strip along the bottom of that screen. Tap the left end for off, anywhere else to play or change station
    { const cv = document.createElement('canvas'); cv.width = 768; cv.height = 180; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const face = new THREE.Mesh(new THREE.PlaneGeometry(.128, .030), new THREE.MeshBasicMaterial({ map: t })); face.position.set(0, -.027, .0008); this.screen.add(face);
      const pad = this.pad = new THREE.Mesh(new THREE.PlaneGeometry(.150, .044), new THREE.MeshBasicMaterial({ visible: false })); pad.position.set(0, -.031, .001); this.screen.add(pad); this.radio = { cv, t, m: face.material, s: '' }; this.focus = this.lean = 0; } // the pad is a little bigger than the strip, for thumbs
    // each mirror has its own view of what is behind, side by side in one picture. The one inside looks back down the road; the door mirrors look back along your own car
    const W = 1072, H = 280; this.rear = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }); this.rear.scissorTest = true; this.mirrors = true; this.drawn = 0; const glass = this.glass = new THREE.MeshBasicMaterial({ map: this.rear.texture, color: '#d6dadc' });
    const mirror = (x, y, z, w, h, turnY, e, box, eye, to, fov) => { const s = new THREE.Shape(), n = 40; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, f = (v) => Math.sign(v) * Math.abs(v) ** e; s[i ? 'lineTo' : 'moveTo'](f(Math.cos(a)) * w / 2, f(Math.sin(a)) * h / 2); } const g = new THREE.ShapeGeometry(s), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (box[0] + (.5 - p.getX(i) / w) * box[2]) / W, (box[1] + (.5 + p.getY(i) / h) * box[3]) / H); const m = new THREE.Mesh(g, glass); m.position.set(x, y, z); m.rotation.y = Math.PI + turnY; root.add(m);
      return { m, box, eye, to, cam: new THREE.PerspectiveCamera(fov, w / h, .15, 6000), door: Math.abs(x) > .5, at: 0 }; }; // box: its part of the picture; eye, to: where it looks from and towards
    this.views = [mirror(-.0877, 1.236, .1262, .240, .056, .20, .72, [2, 2, 636, 148], V(0, 1.24, -.4), V(0, -.01, -1), 15), ...[-1, 1].map((s) => mirror(s * .970, .95, .4600, .122, .158, 0, .45, [s < 0 ? 642 : 860, 2, 210, 272], V(s * .98, 1.0, .34), V(s * .105, -.10, -1), 34))];
    this.lamps = ['#ffb03a', '#7fd06a', '#ff5a2a'].map((c, i) => { const m = new THREE.MeshStandardMaterial({ color: '#241c14', emissive: c, emissiveIntensity: 0 }), o = new THREE.Mesh(new THREE.CircleGeometry(.0065, 10), m); o.rotation.y = Math.PI; o.position.set(0, .040 - i * .020, -.005); pod.add(o); return m; });
    this.ang = (v, max) => -(A0 + clamp(v / max, 0, 1.02) * SPAN) * rad;
  }
  wear(rig, C) { this.rig = rig; rig.body.add(this.root); this.root.position.set(...C.seat); const saloon = C.cab === 'saloon' && this.cabs.saloon; this.cabs.jeep.visible = !saloon; if (this.cabs.saloon) this.cabs.saloon.visible = !!saloon; this.fix(saloon ? 'saloon' : 'jeep'); this.show(false); } // move into another car, and into its kind of cab
  show(on) { if (this.root.visible === on) return; this.root.visible = on; this.rig.inside(on); this.last = null; }

  fix(cab) { const [at, n] = this.spot = LAMP[cab]; this.lamp.position.copy(at); this.lamp.quaternion.setFromUnitVectors(Z, at2.copy(n).normalize()); }
  get lamplit() { return this.want ?? !!this.dark; }
  flick() { const on = !this.lamplit; this.want = on === !!this.dark ? null : on; return on; } // back to what it would do by itself: it looks after itself again
  // without mirrors the glass is plain grey, and the road behind is never drawn
  mirror(on) { if (this.mirrors === on) return; this.mirrors = on; this.glass.map = on ? this.rear.texture : null; this.glass.color.set(on ? '#d6dadc' : '#5d686c'); this.glass.needsUpdate = true; this.drawn = 0; if (!on) this.rear.dispose(); }
  // one mirror at a time, the one that has waited longest, and only those you can see
  reflect(r, scene, lake, eye) {
    if (!this.root.visible || !this.mirrors) return; const now = performance.now(); if (now - this.drawn < (this.lite ? 80 : 14)) return; this.root.updateWorldMatrix(true, true);
    let o = null; for (const v of this.views) { const p = at2.setFromMatrixPosition(v.m.matrixWorld).project(eye); if (p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.25 && (!o || v.at < o.at)) o = v; } if (!o) return; this.drawn = o.at = now;
    const k = this.lite ? .6 : 1; if (this.rear.width !== Math.round(1072 * k)) this.rear.setSize(Math.round(1072 * k), Math.round(280 * k)); const b = this.rig.body, m = this.root.matrixWorld, c = o.cam, auto = r.shadowMap.autoUpdate, to = r.getRenderTarget(), box = o.box.map((x) => x * k);
    c.position.copy(o.eye).applyMatrix4(m); c.up.set(0, 1, 0).applyQuaternion(b.quaternion); c.lookAt(at2.copy(o.eye).addScaledVector(o.to, 10).applyMatrix4(m));
    if (o.door) { this.rig.inside(false); this.root.visible = false; } else b.visible = false; // the door mirrors see your car from outside; the one inside looks past it
    lake.userData.skip = true; r.shadowMap.autoUpdate = false; this.rear.viewport.set(...box); this.rear.scissor.set(...box); r.setRenderTarget(this.rear); r.clear(); r.render(scene, c); r.setRenderTarget(to); r.shadowMap.autoUpdate = auto; lake.userData.skip = false;
    if (o.door) { this.rig.inside(true); this.root.visible = true; } else b.visible = true;
  }
  write(d, s) { if (d.s === s) return; d.s = s; const g = d.cv.getContext('2d'); g.clearRect(0, 0, 192, 56); g.fillStyle = '#7dffb0'; g.font = '600 50px "Barlow Condensed", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 96, 30); d.t.needsUpdate = true; }

  update(dt, car, shifter, lamps, metres, hour) {
    if (!this.root.visible) return; const q = this.rig.body.quaternion, inv = q.clone().invert(), v = car.body.linvel(), L = this.last || v, k = Math.max(dt, .004), h = this.head;
    const acc = V(clamp((v.x - L.x) / k, -30, 30), clamp((v.y - L.y) / k, -30, 30), clamp((v.z - L.z) / k, -30, 30)).applyQuaternion(inv); this.last = { x: v.x, y: v.y, z: v.z };
    this.dark = this.dark ? lamps > .35 : lamps > .5; this.shine += (this.lamplit - this.shine) * ease(9, dt); this.lens.emissiveIntensity = this.shine * 1.5; const [lampAt, lampTo] = this.spot; this.root.updateWorldMatrix(true, false); /* where the cab is now: the last frame's place would lag behind at speed, and flicker */
    for (const [u, at, k] of [[LIGHT.uRoof, at3.copy(lampAt).addScaledVector(lampTo, .07), CABIN.roof * this.shine], [LIGHT.uDash, DASH, CABIN.dash * lamps * lamps]]) { const p = at2.copy(at).applyMatrix4(this.root.matrixWorld); u.value.set(p.x, p.y, p.z, k); }
    // --- the driver's neck: the body moves first, the head follows
    const n = Math.max(1, Math.ceil(dt / .008)); for (let i = 0; i < n; i++) { const t = dt / n; h.vy += (-h.y * 210 - h.vy * 17 - acc.y * .55) * t; h.y = clamp(h.y + h.vy * t, -.045, .035); const s = this.swing; s.vx += (-s.x * 75 - s.vx * 1.6 + acc.z * 5) * t; s.vz += (-s.z * 75 - s.vz * 1.6 - acc.x * 5) * t; s.x = clamp(s.x + s.vx * t, -.9, .9); s.z = clamp(s.z + s.vz * t, -.9, .9); }
    h.x += (clamp(-acc.x * .0042, -.035, .035) - h.x) * ease(5, dt); h.z += (clamp(-acc.z * .0042, -.035, .035) - h.z) * ease(5, dt);
    const up = V(0, 1, 0).applyQuaternion(inv), f = V(0, 0, 1).applyQuaternion(q), pitch = Math.asin(clamp(f.y, -1, 1)), roll = Math.atan2(up.x, up.y); h.roll += (roll * .35 - h.roll) * ease(4, dt); this.charm.rotation.set(this.swing.x - Math.atan2(-up.z, up.y), 0, this.swing.z + clamp(-roll, -.6, .6));

    // --- wheel
    const shake = Math.sin(shifter.t * 61) * clamp(Math.abs(car.speed) / 25) * (car.grounded ? .012 : 0) + h.vy * .02; for (let i = 0; i < n; i++) { const t = dt / n; this.tv = clamp(this.tv + ((car.steer * RATIO - this.turn) * 169 - this.tv * 26) * t, -5.6, 5.6); this.turn += this.tv * t; } this.wheel.rotation.z = -this.turn + shake;

    // --- stick, mirroring the gate's lever, and the left hand reaching for it
    this.stick.rotation.set(-shifter.lever.rotation.x * 1.15, 0, -shifter.lever.rotation.z * 1.15); const busy = shifter.drag || (car.manual && shifter.goal) || (car.manual && shifter.home === null); this.rest = busy ? .75 : Math.max(0, (this.rest || 0) - dt);
    const knob = V(0, KNOB, 0).applyEuler(this.stick.rotation).add(STICK), O = V(), T = V(), m = new THREE.Matrix4();
    for (const a of this.arms) {
      // hand over hand: each hand holds its spot on the rim and turns with it. Near the end of its reach it lets go,
      // swings to a fresh hold and pulls again, but only while the other hand has the wheel.
      const dash = a.cup && this.focus && !(this.rest > 0) ? 1 : 0, want = dash || a.cup && this.rest > 0 ? 1 : 0, b = this.arms[a.s > 0 ? 1 : 0]; const busyHand = a.reach > .08; a.reach += (want - a.reach) * ease(want ? 17 : 9, dt); if (a.reach < .004) a.reach = 0; if (a.cup) { if (want && !busyHand) this.dash = dash; else if (want) this.dash += (dash - this.dash) * ease(8, dt); this.press = Math.max(0, (this.press || 0) - dt * 4); } /* the left hand goes to the gear lever, or to the radio while you look at it */ const r = a.reach, onStick = r > .5, uv = -this.tv * a.s;
      if (r > 0) { if (r > .9) a.base += (a.home - a.base) * ease(10, dt); a.phi = a.base + this.turn; a.t = 1; a.idle = 0; }
      else {
        const u = a.s * (a.phi - this.turn - a.home), soon = u + uv * .15, free = b.t >= 1 && b.reach < .05; a.idle = Math.abs(this.tv) < .35 ? a.idle + dt : 0;
        const go = (to, dur) => { a.from = a.phi - this.turn; a.goal = a.home + a.s * to; a.t = 0; a.dur = dur; a.idle = 0; };
        if (a.t >= 1) {
          if (free && uv > .2 && soon > HIGH) go(-.45, clamp(.36 - uv * .03, .2, .36)); else if (free && uv < -.2 && soon < LOW) go(.55, clamp(.36 + uv * .03, .2, .36)); else if (free && a.idle > .3 && Math.abs(u) > .3) go(0, .42);
          else if (u > TOP) a.phi = a.home + a.s * TOP + this.turn; else if (u < BOTTOM) a.phi = a.home + a.s * BOTTOM + this.turn; // the rim slips through the glove
        } else { // as the hand closes it picks up the speed of the rim, so it lands without a jerk
          a.t = Math.min(1, a.t + dt / a.dur); a.goal = a.home + a.s * clamp(a.s * (a.goal - this.tv * dt * smooth(a.t) - a.home), BOTTOM, TOP); a.phi = a.from + (a.goal - a.from) * smooth(a.t) + this.turn;
        }
      }
      const moving = a.t < 1, e = smooth(a.t), at = a.phi - this.turn, lift = moving ? Math.sin(Math.PI * e) : 0, ang = at + shake; if (r === 0) a.base = at; a.ang = at;
      const open = Math.max(moving ? smooth(Math.min(a.t, 1 - a.t) * 4) : 0, r > 0 && r < .5 ? smooth(r * 5) : 0); const fist = a.cup && this.dash ? smooth(r) : 0; a.grip.traverse((o) => { if (o.isMesh) { o.morphTargetInfluences[0] = open * (1 - fist); o.morphTargetInfluences[1] = fist; } });
      O.set(Math.cos(ang), Math.sin(ang), 0); T.set(-Math.sin(ang) * a.s, Math.cos(ang) * a.s, 0); const rim = O.clone().multiplyScalar(RIM + lift * .026); rim.z = -lift * .042 - r * .10; m.makeBasis(O, T, Z).multiply(TWIST); m.setPosition(rim); /* the hand turned on the rim, so the wrist comes in toward the hub */ a.grip.matrix.copy(m); a.grip.visible = !onStick;
      const onRim = V(.056, -.022, -.104).applyMatrix4(m).applyEuler(this.col.rotation).add(HUB), onKnob = a.cup ? V(-.026, .034, -.088).add(knob).lerp(this.thumbOn(m, at2).addScaledVector(POKE, Math.sin(Math.PI * (this.press || 0))), this.dash || 0) : onRim;
      a.wrist.lerpVectors(onRim, onKnob, r); a.wrist.y += r * (1 - r) * .10; if (a.cup) { a.cup.visible = onStick; a.cup.position.copy(a.wrist).sub(V(-.026, .034, -.088)); }
      if (!onStick && r > 0) a.grip.matrix.setPosition(rim.add(a.wrist.clone().sub(onRim).applyAxisAngle(V(1, 0, 0), -TILT)));
      if (a.cup && this.dash && r > 0) { // to the radio the hand keeps its wheel grip and presses with the thumb, turning a little on the way
        const k = smooth(Math.min(1, r * 1.3)); this.col.updateMatrix(); IC.copy(this.col.matrix).invert(); QA.setFromRotationMatrix(m); QB.copy(this.col.quaternion).multiply(QA).multiply(FLIP).premultiply(QC.setFromEuler(this.tip)).premultiply(SPIN).premultiply(at4.copy(this.col.quaternion).invert()); QA.slerp(QB, k);
        a.grip.matrix.makeRotationFromQuaternion(QA).setPosition(a.wrist.clone().applyMatrix4(IC).sub(V(.056, -.022, -.104).applyQuaternion(QA))); a.grip.visible = true; a.cup.visible = false;
      }
      // two-bone arm, elbow hanging down and out
      const S = a.cup && this.dash ? at3.copy(a.shoulder).add(V(.02, 0, .06).multiplyScalar(r * this.dash)) /* leaning forward */ : a.shoulder, d = a.wrist.clone().sub(S), l = Math.min(d.length(), UPPER + FORE - .004), dir = d.clone().normalize(), x = (UPPER ** 2 - FORE ** 2 + l * l) / (2 * l), y = Math.sqrt(Math.max(0, UPPER ** 2 - x * x)), pole = V(a.s * .55, -1, -.1); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      a.elbow.copy(S).addScaledVector(dir, x).addScaledVector(pole, y); a.up.position.copy(S); a.up.quaternion.setFromUnitVectors(Z, a.elbow.clone().sub(S).normalize()); const fd = a.wrist.clone().sub(a.elbow), fl = fd.length(); a.fore.position.copy(a.elbow); a.fore.scale.z = fl / FORE; a.fore.quaternion.setFromUnitVectors(Z, fd.normalize());
    }

    // --- dials
    const N = this.needles, e = ease(12, dt); this.k = (this.k || 0) + (Math.abs(car.speed) * 3.6 - (this.k || 0)) * e; this.r = (this.r || 0) + (car.rpm / 1000 - (this.r || 0)) * e; this.tl = (this.tl || 0) + (clamp(roll, -.75, .75) - (this.tl || 0)) * ease(6, dt);
    N.kmh.rotation.z = this.ang(this.k, 140); N.rpm.rotation.z = this.ang(this.r + Math.sin(shifter.t * 90) * .008, 6); 
    this.heat += (.5 + clamp(car.rpm / 5200) * .22 * (car.low ? 1.25 : 1) - this.heat) * ease(.02, dt); this.tank = car.fuel ?? Math.max(.2, (this.tank ?? .86) - dt * car.rpm * 1e-7); const small = (v) => (160 - clamp(v) * 140) * Math.PI / 180; N.temp.rotation.z = small(this.heat); N.fuel.rotation.z = small(this.tank);
    const mins = Math.floor(hour * 60 / 5) * 5; this.write(this.digits[0], `${Math.round(metres)} m`); this.write(this.digits[1], `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`); const gl = 1.15 - lamps * .75; for (const d of this.digits) d.m.material.color.setScalar(gl); this.screen.material.color.setScalar(gl * .8); this.radio.m.color.setScalar(.6 + gl * .35); this.lean += (this.focus - this.lean) * ease(6, dt);
    const o = this.map(car.body.translation()); this.dot.position.x = clamp(o[0] / this.size[0] - .5, -.49, .49) * .128; this.dot.position.y = clamp(.5 - o[1] / this.size[1], -.49, .49) * .084; N.roll.rotation.z = this.tl; for (const x of this.lit) x.emissiveIntensity = .10 + lamps * .55; for (const k of ['Cabin', 'Leather', 'Skin', 'Sleeve', 'Gloss']) this.M[k].envMapIntensity = .95 + lamps * 1.6; // dash glow after dark
    [car.low, car.awd, car.lock].forEach((on, i) => { this.lamps[i].emissiveIntensity += ((on ? 2.2 : 0) - this.lamps[i].emissiveIntensity) * ease(20, dt); }); this.pitch = pitch;
  }
  // --- the radio's face and its buttons
  tune(radio) {
    const s = `${radio.state}${radio.n}${radio.vol}`, d = this.radio; if (d.s === s) return; d.s = s; d.on = radio.on; const g = d.cv.getContext('2d'), on = radio.on, f = (n) => `600 ${n}px "Barlow Condensed", sans-serif`; g.fillStyle = on ? '#2a1606' : '#14110d'; g.fillRect(0, 0, 768, 180); g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillStyle = on ? '#ff8a2a' : '#4a3f30'; g.fillRect(12, 12, 128, 156); g.strokeStyle = g.fillStyle = on ? '#2a1606' : '#d8c8a4'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.arc(76, 94, 36, -.95, Math.PI + .95); g.moveTo(76, 44); g.lineTo(76, 88); g.stroke();
    if (on) { g.fillStyle = '#5a3210'; g.fillRect(628, 12, 128, 156); g.fillStyle = '#ffc27a'; for (const x of [660, 694]) { g.beginPath(); g.moveTo(x, 54); g.lineTo(x + 34, 90); g.lineTo(x, 126); g.fill(); }
      [.25, .5, .75].forEach((v, i) => { const x = 470 + i * 50, h = 46 + i * 38; g.fillStyle = radio.vol >= v - .01 ? '#ffc27a' : '#6a3c14'; g.fillRect(x, 160 - h, 42, h); }); g.font = f(32); g.fillStyle = '#ffc27a'; g.globalAlpha = .85; g.fillText(`${Math.round(radio.vol * 100)}%`, 491, 40); g.globalAlpha = 1; } // the volume: three bars, tap one
    g.fillStyle = on ? '#ffc27a' : '#b9a67f'; const mid = on ? 305 : 448, big = on ? radio.name : radio.state === 'lost' ? 'No signal' : 'Radio'; let n = 68; g.font = f(n); while (g.measureText(big).width > (on ? 300 : 580)) g.font = f(n -= 3); g.fillText(big, mid, 68); const sub = radio.state === 'playing' ? radio.kind : radio.state === 'tuning' ? 'Tuning' : radio.state === 'lost' ? 'Tap to try again' : 'Tap to play'; n = 42; g.font = f(n); while (g.measureText(sub).width > (on ? 300 : 580)) g.font = f(n -= 2); g.globalAlpha = .8; g.fillText(sub, mid, 130); g.globalAlpha = 1; d.t.needsUpdate = true;
  }
  touched(ray) { // which part of the radio this ray hits
    if (!this.root.visible) return null; if (ray.intersectObject(this.tap, false)[0]) return 'lamp'; const h = ray.intersectObject(this.pad, false)[0]; if (!h) return null; const px = (h.uv.x * .150 - .011) / .128 * 768; if (px < 160) return 'power'; if (this.radio.on && px > 462 && px < 616) return ['vol.25', 'vol.5', 'vol.75'][Math.min(2, Math.floor((px - 462) / 51))]; return 'next'; // power on the left, three volume bars, next station on the right
  }
  // for the hand that shows the radio (tutor.js): how far to drag the picture, in pixels, to look at the screen; and where the radio is in the picture
  toRadio(orbit) { return { dx: (orbit.x - Math.atan2(SCREEN.x - EYE.x, SCREEN.z - EYE.z)) / .006, dy: ((-.095 - Math.atan2(SCREEN.y - EYE.y, .734)) / .8 - orbit.y) / .004 }; } // .006 and .004: main.js, where a drag turns the view
  radioAt(cam) { const p = this.pad.getWorldPosition(new THREE.Vector3()).project(cam); return p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1 ? null : { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight }; }
  // where the wrist goes so the pointing finger rests on the radio knob
  thumbOn(m, out) { QA.setFromRotationMatrix(m); QB.copy(this.col.quaternion).multiply(QA).multiply(FLIP).premultiply(QC.setFromEuler(this.tip)).premultiply(SPIN); return out.copy(TIP).sub(GW).applyQuaternion(QB).negate().add(DIAL); }
  // eye position and gaze; drag looks round the cabin
  camera(cam, body, orbit, steer) {
    const h = this.head,
      p = EYE.clone().add(V(h.x, h.y, h.z)), side = clamp(-orbit.x, -1.75, 1.75); /* out of the side windows, never round into the back, which the cabin doesn't have */ p.x += Math.sin(clamp(side, -1, 1)) * -.05; const yaw = -side + steer * .18, pitch = clamp(-.095 - orbit.y * .8, -1.1, .7);
    const off = Math.hypot(Math.atan2(SCREEN.x - EYE.x, SCREEN.z - EYE.z) + side, Math.atan2(SCREEN.y - EYE.y, .734) - pitch); this.focus = off < (this.focus ? .34 : .24) ? 1 : 0; // looking at the screen: lean over to it
    const look = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); if (this.lean > .001) { look.lerp(SCREEN.clone().sub(LEAN).normalize(), this.lean).normalize(); p.lerp(LEAN.clone().add(V(h.x, h.y, h.z)), this.lean); } p.add(this.root.position); look.multiplyScalar(5).add(p); const up = V(Math.sin(h.roll), Math.cos(h.roll), 0).applyQuaternion(body.quaternion);
    cam.pos.copy(p.applyQuaternion(body.quaternion)).add(body.position); cam.look.copy(look.applyQuaternion(body.quaternion)).add(body.position); return up;
  }
}
