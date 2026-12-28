// Fruit carts on the trips: drive into one and it comes apart, planks, wheels, the awning and the fruit all loose.
// Every screen breaks the carts that any truck runs into, its own or a friend's, so everyone sees the same mess.
// The pieces fall on the ground and the road and bump into your truck, but they are not ground for the tyres,
// and friends' trucks and traffic pass through them.
import * as THREE from 'three';
import { patch } from './atmosphere.js';

const GROUP = 0x00200021, LIFE = 45, KEEP = 3; // pieces touch the ground, your truck and each other; seconds they stay; carts in pieces at once
const BOXES = [ // what a cart is made of, from blender/build_city.py: centre, size, colour. The front of the cart faces +z
  ...[-.42, -.14, .14, .42].map((z) => [[0, .78, z], [1.9, .06, .27], '#8a5d3b']), [[0, .9, .56], [1.9, .18, .05], '#3c7a4c'],
  ...[1, -1].map((x) => [[x * .85, 1.45, -.5], [.05, 1.3, .05], '#6b4a31']), ...[1, -1].map((x) => [[x * .55, 2.08, 0], [1.1, .05, 1.4], '#1f5f95']),
];
const WHEELS = [1, -1].flatMap((x) => [.42, -.42].map((z) => [x * .62, .34, z])), FRUIT = ['#d8a53a', '#c9572a', '#6f9a3a', '#b8342a'];
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });

export class Carts {
  constructor(RAPIER, world, scene, things, list = [], lite = false) {
    Object.assign(this, { RAPIER, world, scene, list: list.map((o) => ({ ...o, parts: [] })), broken: [], fruit: lite ? 10 : 26 });
    for (const m of things.children) if (m.isInstancedMesh && m.userData.type === 'Cart') { const M = new THREE.Matrix4(), p = new THREE.Vector3(); for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); p.setFromMatrixPosition(M); const c = this.list.find((o) => Math.abs(o.x - p.x) < .01 && Math.abs(o.z - p.z) < .01); c?.parts.push([m, i]); } }
    const mat = patch(new THREE.MeshStandardMaterial({ roughness: .85 }), { key: 'debris' }), make = (geo, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.castShadow = !lite; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
    this.mesh = { box: make(new THREE.BoxGeometry(1, 1, 1), KEEP * BOXES.length), wheel: make(new THREE.CylinderGeometry(.34, .34, .08, 12).rotateZ(Math.PI / 2), KEEP * 4), fruit: make(new THREE.IcosahedronGeometry(.12, 0), KEEP * this.fruit) };
  }
  // trucks: bodies of the trucks on this leg, your own first. Returns the cart your own truck broke, if any
  frame(trucks) {
    let mine = null;
    for (const c of this.list) {
      if (c.gone) continue;
      for (const [k, b] of trucks.entries()) {
        const p = b.translation(); if (Math.abs(p.x - c.x) > 5 || Math.abs(p.z - c.z) > 5 || Math.abs(p.y - c.y) > 2.5) continue;
        const v = b.linvel(), q = b.rotation(), fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y), cs = Math.cos(c.ry), sn = Math.sin(c.ry);
        const touch = [-1.9, -.6, .6, 1.9].some((t) => { const dx = p.x + fx * t - c.x, dz = p.z + fz * t - c.z, u = dx * cs - dz * sn, w = dx * sn + dz * cs; return Math.abs(u) < 1.95 && Math.abs(w) < 1.55; }); // the truck as four discs along its length, the cart as its box
        if (touch && Math.hypot(v.x, v.z) > .35) { this.smash(c, v); if (!k) mine = c; break; }
      }
    }
    for (const c of this.broken) if ((c.life -= 1 / 60) < 0) this.clear(c);
    this.draw(); return mine;
  }
  smash(c, hit) {
    c.gone = true; const Z = new THREE.Matrix4().makeScale(0, 0, 0); for (const [m, i] of c.parts) { m.setMatrixAt(i, Z); m.instanceMatrix.needsUpdate = true; }
    if (this.broken.length >= KEEP) this.clear(this.broken[0]);
    const { RAPIER: R, world } = this, cs = Math.cos(c.ry), sn = Math.sin(c.ry), at = ([x, y, z]) => v3(c.x + x * cs + z * sn, c.y + y, c.z - x * sn + z * cs), q = { x: 0, y: Math.sin(c.ry / 2), z: 0, w: Math.cos(c.ry / 2) }, sp = Math.hypot(hit.x, hit.z), r = () => Math.random() - .5;
    const piece = (pos, shape, mass, kind, size, col) => {
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(q).setLinearDamping(.15).setAngularDamping(.3).setCcdEnabled(sp > 8));
      world.createCollider(shape.setMass(mass).setFriction(.7).setRestitution(.25).setCollisionGroups(GROUP), b); const k = .55 + .5 * Math.random();
      b.setLinvel(v3(hit.x * k + r() * 2.5, 1.2 + Math.random() * Math.min(4, 1 + sp * .25), hit.z * k + r() * 2.5), true); b.setAngvel(v3(r() * 9, r() * 9, r() * 9), true); return { b, kind, size, col: new THREE.Color(col) };
    };
    const bits = [...BOXES.map(([p, s, col]) => piece(at(p), R.ColliderDesc.cuboid(s[0] / 2, s[1] / 2, s[2] / 2), Math.max(.5, s[0] * s[1] * s[2] * 500), 'box', s, col)), ...WHEELS.map((p) => piece(at(p), R.ColliderDesc.cylinder(.04, .34).setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }), 6, 'wheel', null, '#2b2d2f')),
      ...Array.from({ length: this.fruit }, (_, i) => piece(at([-.8 + (i % 7) * .26, 1 + .05 * (i % 3), -.4 + (i / 7 | 0) * .26]), R.ColliderDesc.ball(.12), .3, 'fruit', null, FRUIT[(i / 7 | 0) % 4]))];
    this.broken.push({ c, bits, life: LIFE });
  }
  clear(w) { for (const { b } of w.bits) this.world.removeRigidBody(b); this.broken.splice(this.broken.indexOf(w), 1); }
  draw() {
    const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), n = { box: 0, wheel: 0, fruit: 0 };
    for (const w of this.broken) for (const { b, kind, size, col } of w.bits) { const m = this.mesh[kind], t = b.translation(), r = b.rotation(); if (size) S.set(...size); else S.set(1, 1, 1); m.setMatrixAt(n[kind], M.compose(P.set(t.x, t.y, t.z), Q.set(r.x, r.y, r.z, r.w), S)); m.setColorAt(n[kind]++, col); }
    for (const k in n) { const m = this.mesh[k]; m.count = n[k]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  dispose() { while (this.broken.length) this.clear(this.broken[0]); for (const m of Object.values(this.mesh)) { this.scene.remove(m); m.geometry.dispose(); m.dispose(); } }
}
