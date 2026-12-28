// Visual rig for the cars that are not the truck (the Chikoo, the Jamun). The same interface as truckRig in src/truck.js, so the game does not care which one it has.
// Bonnet, bumpers and lamps are models of their own (blender/build_cars.py, build_jamun.py): they open, hang loose and go out. Where each sits is in the car's rig settings in src/cars.js.
import * as THREE from 'three';
import { stage } from './damage.js';
import { CARS } from './cars.js';
import { truckRig, materials, recolour, deflate, puff } from './truck.js';
import { beamLight, aim, glow, blinkers } from './lights.js';

const a = new THREE.Vector3(), q1 = new THREE.Quaternion();
const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // still casts a shadow

export const carRig = (kind, bodies, scene, o) => kind !== 'truck' && bodies[kind] ? smallRig(kind, bodies, scene, o) : truckRig(bodies.truck, scene, o);

export function smallRig(kind, bodies, scene, { color = CARS[kind].color, beam = true } = {}) {
  const C = CARS[kind], models = bodies[kind], { hinge, pivot, lamp: beamAt, smoke, motor: borrowed } = C.rig;
  const M = materials('-s'), lamps_ = [M.Headlight, M.HeadRight = materials('-s').Headlight];
  const make = (n, head, from = models) => { const g = new THREE.Group(); for (const p of from[n]) { const m = new THREE.Mesh(p.geometry, p.material.name === 'Headlight' && head ? head : M[p.material.name] || M.Trim); m.castShadow = m.receiveShadow = true; g.add(m); } return g; };
  const hung = (n, [x, y, z]) => { const g = new THREE.Group(), o = make(n); g.position.set(x, y, z); o.position.set(-x, -y, -z); g.add(o); return g; }; // turns about a point of its own
  const body = new THREE.Group(), shell = make('Body'), hood = hung('Bonnet', hinge), front = hung('Front', pivot.Front), rear = hung('Rear', pivot.Rear), lampL = make('LampL', lamps_[0]), lampR = make('LampR', lamps_[1]), motor = borrowed ? make('Engine', null, bodies[borrowed[0]]) : make('Engine'); if (borrowed) motor.position.set(...borrowed[1]);
  const nose = models.Nose ? make('Nose') : new THREE.Group(); // the front of the car, kept in sight from the driver's seat so the bonnet does not float
  scene.add(body); body.add(shell, nose, hood, front, rear, lampL, lampR, motor); motor.visible = false;
  const painted = [shell, nose, hood, front, rear].flatMap((g) => { const l = []; g.traverse((m) => { if (m.material === M.Paint) l.push({ m, base: m.geometry, own: null }); }); return l; }), paint = (hex) => recolour(painted, hex); paint(color);
  const hidden = []; for (const g of [shell, front, rear, lampL, lampR]) g.traverse((m) => { if (m.isMesh) hidden.push({ m, own: m.material }); }); // all but the bonnet and the nose: unseen from the driver's seat
  const wheels = [0, 1, 2, 3].map(() => { const p = new THREE.Group(), s = make('Wheel'); p.rotation.order = 'ZYX'; p.add(s); body.add(p); return { p, s }; });
  const eyes = { head: C.rig.head, tail: C.rig.tail, l: 1, r: 1, on: 0, red: 0 }; // as on the truck
  const lamp = beamLight(beamAt), blink = blinkers(M); if (beam) body.add(lamp, lamp.target);
  const ears = new THREE.Group(); ears.visible = false; body.add(ears); // the housings round the cockpit's door mirrors, only there when you sit inside
  for (const s of [1, -1]) for (const [w, h, l, x, y, z] of [[.15, .19, .07, .97, .95, .50], [.24, .03, .03, .82, .86, .50]]) { const g = new THREE.BoxGeometry(w, h, l).translate(s * x + C.seat[0], y + C.seat[1], z + C.seat[2]); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(.012), 3)); ears.add(new THREE.Mesh(g, M.Trim)); }
  let lift = 0, rest = 0;

  return {
    body, M, lamp, wheels, paint, eyes,
    bonnet(open, dt) { lift += ((open ? 1 : 0) - lift) * (1 - Math.exp(-dt * (open ? 5 : 9))); if (lift < .002) lift = 0; hood.rotation.x = -1.05 * lift - .05 * Math.sin(lift * Math.PI * 3) * (1 - lift); motor.visible = lift > .04; },
    smoke(fx, dt, much, v) { puff(fx, body, dt, much, v, ...smoke); },
    inside(on) { ears.visible = on; for (const { m, own } of hidden) { const glass = own === M.Glass || lamps_.includes(own); if (glass) m.visible = !on; else m.material = on ? unseen : own; } },
    dispose() { scene.remove(body); for (const m of ears.children) m.geometry.dispose(); for (const o of wheels) o.own?.dispose(); for (const p of painted) p.own?.dispose(); for (const k in M) M[k].dispose(); lamp.dispose(); },
    update(car, t, lamps) {
      const p = car.body.translation(), q = car.body.rotation(); body.position.set(car.pp.x, car.pp.y, car.pp.z).lerp(a.set(p.x, p.y, p.z), t); body.quaternion.set(car.pq.x, car.pq.y, car.pq.z, car.pq.w).slerp(q1.set(q.x, q.y, q.z, q.w), t);
      car.wheels.forEach((w, i) => { const o = wheels[i], y = w.py + (w.y - w.py) * t, s = i % 2 ? -1 : 1; o.p.position.set(s * C.tw, y, i < 2 ? C.wb : -C.wb); o.p.rotation.set(0, w.steer, s * y * .16); /* struts: the wheel leans in a little as it comes up */ o.s.rotation.x = w.pspin + (w.spin - w.pspin) * t; deflate(o, w.flat || 0, M.Rubber, C.r, C.flat); });
      // damage: the right lamp goes first, then the left one flickers on a loose wire, and the bumpers come away at one end
      const bad = car.stage ?? stage(car.hurt || 0), n = performance.now() / 1000, w = Math.sin(n * 31) + Math.sin(n * 17.3) + Math.sin(n * 5.1), last = bad < 3 ? 1 : w > 1.1 ? .06 : w > .6 ? .45 : 1, hb = car.beam ?? 1, on = glow(hb, lamps);
      lamps_[0].emissiveIntensity = on * last; lamps_[1].emissiveIntensity = bad > 1 ? 0 : on; blink.set(car); lamps_[0].color.setScalar(.22 + .78 * last); lamps_[1].color.setScalar(bad > 1 ? .22 : 1); M.Taillight.emissiveIntensity = (car.brakeLight ? 6 : hb ? .5 + lamps * 1.2 : .12) * (bad > 2 ? .25 + .75 * last : 1); eyes.on = hb; eyes.l = last; eyes.r = bad > 1 ? 0 : 1; eyes.red = M.Taillight.emissiveIntensity;
      lamp.position.x = bad > 1 ? .4 : 0; aim(lamp, hb, lamps, (bad > 2 ? .45 : bad > 1 ? .6 : 1) * last);
      const droop = bad > 2 ? .15 : bad > 1 ? .08 : 0, jig = droop ? (Math.sin(n * 7.3) * .6 + Math.sin(n * 13.1) * .4) * .012 * (1 + Math.min(Math.abs(car.speed || 0) / 8, 2.5)) : 0; rest += (droop - rest) * .08; front.rotation.z = -(rest + jig); rear.rotation.z = (rest + jig) * .85;
    },
  };
}
