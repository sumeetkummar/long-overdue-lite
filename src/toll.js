import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Fuel stops on a trip: a repair shop beside the pumps of every station, and a toll plaza just past the last one of a leg.
// The toll is the gate to the next leg: its booms are down across the whole road, walls and fences stop you going round,
// and paying (in main.js) is what moves you on. Built with each leg and taken down with it; the colliders go on the leg's fixed body.
const tex = (lines, w = 512, h = 128, bg = '#1d3b66', ink = '#ffffff') => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = lines.length;
  lines.forEach((t, i) => { g.font = `700 ${i ? h * .26 : h * (n > 1 ? .4 : .6)}px "Barlow Condensed", sans-serif`; g.fillText(t, w / 2, h * (n > 1 ? (i ? .76 : .38) : .52)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });

// boxes that never move against each other: one shape for each colour
function weld(parent) {
  const by = new Map(); for (const o of parent.children) if (o.isMesh && o.geometry.type === 'BoxGeometry') by.set(o.material, [...(by.get(o.material) || []), o]);
  for (const [m, list] of by) { if (list.length < 2) continue; const one = new THREE.Mesh(mergeGeometries(list.map((o) => { o.updateMatrix(); return o.geometry.applyMatrix4(o.matrix); })), m); one.castShadow = one.receiveShadow = true; for (const o of list) { parent.remove(o); o.geometry.dispose(); } parent.add(one); }
}
export function buildStops({ MAP, RAPIER, phys, fixed }) {
  const group = new THREE.Group(); group.name = 'stops'; const bodies = [], booms = [];
  if (!MAP.trip || !MAP.on) return { group, toll: null, booms, shops: [], lift() {}, update() {}, shopAt() { return null; }, dispose() {} };
  const M = { con: mat('#cfc8ba'), white: mat('#f2eee6'), red: mat('#c8352a'), dark: mat('#2f3236'), roof: mat('#2f5d8c'), glass: mat('#8fc3e0', { roughness: .25, metalness: .1 }), steel: mat('#a4aaae', { metalness: .35, roughness: .5 }), yellow: mat('#f2c230'), floor: mat('#7a756c') };
  const yaw = (p) => Math.atan2(p.tx, p.tz), quat = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
  // a box: w across, h up, d along; at (x, y, z) turned by a; solid unless told not to
  const box = (w, h, d, m, x, y, z, a, solid = true, parent = group) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = a; o.castShadow = o.receiveShadow = true; parent.add(o);
    if (solid) bodies.push(phys.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setRotation(quat(a)).setFriction(.6), fixed));
    return o;
  };
  const sign = (lines, w, h, x, y, z, a, bg, ink) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex(lines, 512, Math.round(512 * h / w), bg, ink) })); o.position.set(x, y, z); o.rotation.y = a; group.add(o); return o; };

  // --- the repair shop at each station with pumps: a lean-to garage on the right of the forecourt, open to the pumps
  const shops = [];
  for (const q of MAP.shops || []) {
    const at = (u, l) => q.spot(u, l), c = at(22, 28.5), a = yaw(c), y = q.y;
    const put = (along, h, across, m, u, l, up, solid = true) => { const p = at(u, l); return box(across, h, along, m, p.x, y + up, p.z, a, solid); }; // along the road (u), up, in from it (l)
    put(10.6, 4.4, .3, M.con, 22, 35.2, 2.2); put(.3, 4.4, 13, M.con, 16.9, 28.8, 2.2); put(.3, 4.4, 13, M.con, 27.1, 28.8, 2.2); // back and sides
    put(11.4, .25, 13.8, M.roof, 22, 28.6, 4.5, false); put(10.6, .05, 12.6, M.floor, 22, 28.8, .03, false); // roof and the oily floor
    put(.5, .5, .5, M.yellow, 17.5, 23, .25); put(.5, .5, .5, M.yellow, 26.5, 23, .25); // bollards at the door
    const s = at(22, 22.2), r = at(22, 0); sign(['REPAIRS', 'TYRES · PUNCTURE · SERVICE'], 8, 1.3, s.x, y + 3.6, s.z, Math.atan2(r.x - s.x, r.z - s.z), '#c8352a', '#ffffff'); // facing the road
    const t = at(16.2, 33); box(1.2, 1.1, .6, M.red, t.x, y + .55, t.z, a); // a tool chest
    shops.push({ s: q.s, side: q.side, w: q.w, inside: (u, l) => u > 18 && u < 26 && l > 23.5 && l < 34 }); // u along the road from the pumps, l in from the road's edge
  }

  // --- the toll plaza: just past the last station of a leg, unless the trip ends there
  const toll = MAP.tollAt ?? null;
  if (toll !== null) {
    const p0 = MAP.on(toll), a = yaw(p0), w = p0.w, y = p0.y, side = (lat, u = 0) => { const p = MAP.on(toll + u, lat); return p; };
    const P = (lat, u, up) => { const p = side(lat, u); return [p.x, y + up, p.z]; };
    // the canopy on four tall posts, with its sign facing you
    box(2 * w + 9, .6, 9, M.roof, ...P(0, 0, 6.6), a, false); for (const l of [-(w + 3.5), w + 3.5]) for (const u of [-3.5, 3.5]) box(.6, 6.4, .6, M.white, ...P(l, u, 3.2), a);
    { const [x, yy, z] = P(0, -4.6, 6.6); sign(['TOLL PLAZA', 'PAY TOLL HERE'], 2 * w + 6, 1.4, x, yy, z, a + Math.PI, '#1d3b66', '#ffffff'); }
    // booths: at both edges and on the middle, white with a red band and a window
    for (const l of [-(w + 1.6), 0, w + 1.6]) { box(2.2, 2.7, 3.2, M.white, ...P(l, .4, 1.35), a); box(2.25, .35, 3.25, M.red, ...P(l, .4, 2.55), a, false); box(2.26, .9, 1.6, M.glass, ...P(l, .4, 1.7), a, false); box(2.6, .2, 4, M.con, ...P(l, .4, .1), a); }
    // a boom across each half of the road, from the edge booth to the middle one; it swings up at its pivot
    const lx = MAP.on(toll, 1).x - p0.x, lz = MAP.on(toll, 1).z - p0.z, k = Math.sign(lx * Math.cos(a) - lz * Math.sin(a)) || 1; // which way the boom's own x runs across the road
    const mine = MAP.tollSide || 1; // your side of the road; oncoming traffic keeps its boom up
    for (const s of [-1, 1]) {
      const len = w - 1.2, pv = side(s * (w + .5), -1.4), pivot = new THREE.Group(); pivot.position.set(pv.x, y + 1.05, pv.z); pivot.rotation.y = a; group.add(pivot);
      const arm = new THREE.Group(); pivot.add(arm); arm.userData.dir = -s * k; // it reaches in towards the middle
      for (let i = 0; i < 6; i++) { const seg = new THREE.Mesh(new THREE.BoxGeometry(len / 6, .14, .14), i % 2 ? M.red : M.white); seg.position.x = -s * k * (len / 6) * (i + .5); seg.castShadow = true; arm.add(seg); }
      weld(arm); booms.push({ arm, up: s === mine ? 0 : 1, want: s === mine ? 0 : 1, mine: s === mine });
    }
    bodies.push(phys.createCollider(RAPIER.ColliderDesc.cuboid((w + 1) / 2, .7, .2).setTranslation(...P(mine * (w + 1) / 2, -1.4, .8)).setRotation(quat(a)), fixed)); // your boom, as a bar you cannot pass
    // walls along both edges before and after, and fences out into the fields, so there is no way round
    for (const l of [0, mine * (w + 1.1)]) for (let u = l ? -24 : -40, e = 14; u <= e; u += 3.2) { if (!l && Math.abs(u - .4) < 2.2) continue; const p = side(l, u); box(.6, .9, 3.1, M.con, p.x, p.y + .45, p.z, yaw(p)); } // walls on your edge and down the middle, so you stay on your side
    for (const s of [mine]) for (let k = 0; k < 8; k++) { const l = s * (w + 3.5 + k * 4.4), p = side(l, -1.4), gy = MAP.height ? MAP.height(p.x, p.z) : y; box(4.4, 1.5, .25, M.dark, p.x, gy + .75, p.z, a); }
  }
  weld(group);
  return {
    group, toll, booms, shops,
    lift(on = true) { for (const b of booms) if (b.mine) b.want = on ? 1 : 0; },
    update(dt) { for (const b of booms) { b.up += Math.sign(b.want - b.up) * Math.min(Math.abs(b.want - b.up), dt * .9); const e = b.up * b.up * (3 - 2 * b.up); b.arm.rotation.z = b.arm.userData.dir * e * 1.35; } },
    shopAt(n) { if (!n) return null; for (const s of shops) { const u = n.s - s.s, l = n.lat * s.side - s.w; if (s.inside(u, l)) return s; } return null; },
    dispose() { group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); } }); },
  };
}
