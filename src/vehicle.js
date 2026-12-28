// Quarter-car suspension on each corner of a Rapier rigid body.
// Every wheel has its own mass and vertical velocity: the tyre is a stiff spring
// between ground and hub, the coil and damper sit between hub and chassis.
import { clamp, lerp, near, at, sections, MAP, hard } from './world.js';
import { dodge, landing } from './blocks.js';
import { CARS, carOf } from './cars.js';

export const DT = 1 / 240;
const G = 9.81;
// Lever positions for manual mode; r is only which way it goes, the ratios belong to the car (ratio). Low range is a separate transfer case that multiplies every gear.
export const LEVER = [
  { id: 'R', r: -1, lock: true }, { id: 'N', r: 0 }, { id: '1', r: 1, lock: true },
  { id: '2', r: 1 }, { id: '3', r: 1 }, { id: '4', r: 1 }, { id: '5', r: 1 },
];
const FIRST = 2, REDLINE = 5300, LOW = 2.2;
export const PRESETS = CARS.truck.presets;

const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const add = (a, b, s = 1) => v3(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s);
const mul = (a, s) => v3(a.x * s, a.y * s, a.z * s);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const norm = (a) => mul(a, 1 / (Math.hypot(a.x, a.y, a.z) || 1));
export const rotate = (q, v) => { const t = mul(cross(q, v), 2); return add(add(v, t, q.w), cross(q, t)); };

export function buildColliders(RAPIER, world, terrain, props, hulls, pieces = []) { // pieces: the road, where it is a surface of its own
  const C = RAPIER.ColliderDesc, fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), blocks = new Set(); // blocks: what a clean run must not touch
  world.createCollider(C.trimesh(terrain.pos, terrain.idx).setFriction(.6), fixed); for (const o of pieces.values()) world.createCollider(C.trimesh(Float32Array.from(o.pos), Uint32Array.from(o.idx)).setFriction(.6), fixed);
  const yaw = (o) => { // same order as the drawn props: turn, then tilt
    const [a, b, c] = [o.ry / 2, (o.rx || 0) / 2, (o.rz || 0) / 2], [sy, cy, sx, cx, sz, cz] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
    return { x: sx * cy * cz + cx * sy * sz, y: cx * sy * cz - sx * cy * sz, z: cx * cy * sz - sx * sy * cz, w: cx * cy * cz + sx * sy * sz };
  };
  for (const t of ['PineA', 'PineB', 'PineC', 'BroadA', 'BroadB']) for (const o of props[t] || [])
    if (Math.hypot(o.x, o.z) < 300) world.createCollider(C.cylinder(2, .24 * o.s).setTranslation(o.x, o.y + 1.8, o.z), fixed);
  for (const t of MAP.trunks || []) for (const o of props[t] || []) if ((near(o.x, o.z)?.d ?? 99) < 24) world.createCollider(C.cylinder(2, .3 * o.s).setTranslation(o.x, o.y + 1.8, o.z), fixed);
  for (const t of MAP.solids) if (hulls[t] || MAP.walls?.[t]) for (const o of props[t] || []) {
    if (MAP.open) { const n = near(o.x, o.z); if ((n?.d ?? 99) > 34 && !(n && n.d < 60 && MAP.padAt?.(n.s, n.lat, 3))) continue; } // far from the road nothing is solid, except round a fuel station's forecourt
    const box = MAP.walls?.[t]; if (box) { const [w, h, d] = box.map((v) => v * o.s), c = Math.cos(o.ry), s = Math.sin(o.ry); world.createCollider(C.cuboid(w / 2, h / 2, d / 2).setTranslation(o.x - s * (d / 2 - .25), o.y + h / 2, o.z - c * (d / 2 - .25)).setRotation(yaw(o)).setFriction(.6), fixed); continue; } // buildings: their walls, not out to the tips of the awnings
    const d = C.convexHull(hulls[t].map((v) => v * o.s));
    const c = d && world.createCollider(d.setTranslation(o.x, o.y, o.z).setRotation(yaw(o)).setFriction(.6), fixed); if (c && o.block) blocks.add(c.handle);
  }
  for (const o of props.Fallen || []) { // the trunk, 7 m long and lying on its side
    const q = yaw(o), c = rotate(q, v3(0, 0, 3.5)), h = Math.SQRT1_2; blocks.add(world.createCollider(C.cylinder(3.5, .32).setTranslation(o.x + c.x, o.y + c.y, o.z + c.z).setRotation({ x: (q.w + q.x) * h, y: (q.y + q.z) * h, z: (q.z - q.y) * h, w: (q.w - q.x) * h }).setFriction(.6), fixed).handle);
  }
  for (const o of props.Cabin || []) world.createCollider(C.cuboid(2.9, 2.5, 3.5).setTranslation(o.x, o.y + 2, o.z).setRotation(yaw(o)), fixed);
  for (const o of props.Gate || []) for (const s of [-5.6, 5.6]) world.createCollider(C.cylinder(2.5, .4).setTranslation(o.x + Math.cos(o.ry) * s, o.y + 2.3, o.z - Math.sin(o.ry) * s), fixed);
  const barrels = (props.Barrel || []).map((o) => {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(o.x, o.y, o.z).setAngularDamping(.4));
    world.createCollider(C.cylinder(.44, .3).setMass(22).setFriction(.6).setRestitution(.25), b); return b;
  });
  return { fixed, barrels, blocks };
}

export class Vehicle {
  constructor(RAPIER, world, kind = 'truck') {
    this.world = world; this.RAPIER = RAPIER;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setCcdEnabled(true).setAngularDamping(.15));
    this.wheels = [0, 1, 2, 3].map((i) => ({
      i, x: 0, z: 0, front: i < 2, y: 0, v: 0, w: 0, spin: 0, steer: 0, load: 0, pen: 0,
      slip: 0, slipLat: 0, ground: false, hit: v3(), n: v3(0, 1, 0), force: 0, py: 0, pspin: 0, surf: 'air',
    }));
    this.input = { throttle: 0, brake: 0, steer: 0, hand: 0 };
    Object.assign(this, { steer: 0, gear: 0, rpm: 900, shift: 0, rev: false, thump: 0, air: 0, lastAir: 0, landed: 0, water: 0, grounded: 0, manual: false, lever: FIRST, awd: true, lock: false, low: false, lug: 0, thin: 1, power: 1, knock: 0 }); // power: what damage has left of the engine; knock: m/s lost to crashes since last asked; thin: engine strength left at this altitude
    this.ray = new RAPIER.Ray(v3(), v3(0, -1, 0));
    this.fit(kind); this.reset(0);
  }
  fit(kind) { // become another vehicle: size, weight, engine and gearbox. Put it down again afterwards
    const C = this.C = carOf(kind), b = this.body, { ColliderDesc } = this.RAPIER; while (b.numColliders()) this.world.removeCollider(b.collider(0), false);
    b.setAdditionalMassProperties(C.mass, v3(...C.com), v3(...C.inertia), { x: 0, y: 0, z: 0, w: 1 }, true);
    for (const [hx, hy, hz, y, z] of C.boxes) this.world.createCollider(ColliderDesc.cuboid(hx, hy, hz).setDensity(0).setTranslation(0, y, z).setFriction(.35).setRestitution(.12), b);
    this.wheels.forEach((w, i) => { w.x = i % 2 ? -C.tw : C.tw; w.z = i < 2 ? C.wb : -C.wb; }); this.tune = { ...C.presets.comfort }; this.awd = C.awd; this.low = this.lock = false; this.setAuto(); this.shift = 0;
  }
  ratio(i) { return i === 1 ? 0 : i ? this.C.gears[i - FIRST] : this.C.back; } // of a lever position, before the final drive
  reset(s = null, way = 1) { // way: 1 along the road, -1 back the way it came
    if (s === null) { const t = this.body.translation(), n = near(t.x, t.z); s = n ? n.s : 0; }
    const p = at(landing(MAP.blocks, s, way)); const l = MAP.lane ? MAP.lane(p.s, way, .3) : 0; this.place(p.x + p.tz * l, p.y + .75, p.z - p.tx * l, Math.atan2(p.tx * way, p.tz * way)); // where there are lanes, into your own
  }
  place(x, y, z, a) {
    const b = this.body;
    b.setTranslation(v3(x, y, z), true); b.setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }, true); b.setLinvel(v3(), true); b.setAngvel(v3(), true);
    for (const w of this.wheels) { w.y = -.1; w.v = w.w = w.pen = 0; }
    this.input = { throttle: 0, brake: 0, steer: 0, hand: 0 };
    this.v0 = null; this.load ??= 0; this.gear = 0; this.rev = false; this.lever = FIRST; this.steer = 0; this.teleported = true; this.jumps = (this.jumps || 0) + 1; this.save();
  }
  // '' when the lever may go in, otherwise the reason it will not.
  refuses(i) {
    const g = LEVER[i], v = this.speed; if (!g) return 'end';
    if (g.r < 0 && v > 1.5) return 'Stop before selecting reverse';
    if (g.r > 0 && v < -1.5) return 'Stop before selecting a forward gear';
    if (g.r > 0 && v / this.C.r * this.ratio(i) * this.range * this.C.final * 9.55 > REDLINE * 1.12) return `Too fast for gear ${g.id}`;
    return '';
  }
  shiftTo(i) {
    if (this.manual && i === this.lever) return '';
    const e = this.refuses(i), g = LEVER[i]; if (e) return e;
    this.manual = true; this.lever = i; this.rev = g.r < 0; this.shift = g.r ? .24 : 0; if (!g.lock && g.r && !this.low) this.lock = false; return '';
  }
  shiftBy(d) { // stepping out of automatic starts from the gear it was using
    const from = this.manual ? this.lever : this.rev ? 0 : FIRST + this.gear; if (from + d < 0 || from + d >= LEVER.length) return 'end'; return this.shiftTo(from + d);
  }
  setAuto() { this.manual = false; this.lock = false; this.rev = false; this.gear = 0; const g = Math.abs(this.speed) * 9.55 * this.C.final * this.range / this.C.r; while (this.gear < 4 && g * this.C.gears[this.gear + 1] > 2000) this.gear++; this.shift = .15; }
  knockOut() { const lock = this.lock; this.manual = true; this.lever = 1; this.rev = false; this.lock = lock; } // lever pulled out of its slot
  get range() { return this.low ? LOW : 1; }
  toggleLow() {
    if (!this.C.low) return 'This car has no low range';
    if (!this.low && Math.abs(this.speed) > 4.2) return 'Slow down for low range';
    this.low = !this.low; this.shift = .2; if (!this.low && !(this.manual && LEVER[this.lever].lock)) this.lock = false; return '';
  }
  toggleAwd() { if (!this.C.awd) return 'This car drives its front wheels only'; this.awd = !this.awd; return ''; }
  toggleLock() { if (!this.C.lock) return 'This car has no diff lock'; if (!this.lock && !(this.manual && (this.low || LEVER[this.lever].lock))) return 'Diff lock needs manual R, 1 or low range'; this.lock = !this.lock; return ''; }
  save() { this.pp = this.body.translation(); this.pq = this.body.rotation(); for (const w of this.wheels) { w.py = w.y; w.pspin = w.spin; } }
  get speed() { return dot(this.body.linvel(), rotate(this.body.rotation(), v3(0, 0, 1))); }

  step(dt = DT) {
    const b = this.body, q = b.rotation(), p = b.translation(), up = rotate(q, v3(0, 1, 0)), fwd = rotate(q, v3(0, 0, 1)), left = rotate(q, v3(1, 0, 0));
    const vel = b.linvel(), av = b.angvel(), com = b.worldCom(), inp = this.input, T = this.tune, W = this.wheels, { C, C: { r: R, wb: WB, gears: GEARS, final: FINAL, mass: MASS, force: K1, droop: DROOP, bump: BUMP } } = this;
    const speed = dot(vel, fwd), sp = Math.abs(speed), vAt = (pt) => add(vel, cross(av, add(pt, com, -1)));
    if (this.v0) { const dx = vel.x - this.v0.x, dz = vel.z - this.v0.z, dy = this.grounded ? 0 : vel.y - this.v0.y; this.knock += Math.max(0, Math.hypot(dx, dy, dz) - 100 * dt); } this.v0 = vel; // harder than any tyre can pull: a crash
    this.save(); b.resetForces(true); b.resetTorques(true);

    // --- driver: the brake pedal doubles as reverse
    let thr = inp.throttle, brk = inp.brake;
    if (this.manual) this.rev = LEVER[this.lever].r < 0;
    else if (!this.rev && brk > .1 && speed < .6 && thr < .1) this.rev = true;
    else if (this.rev && thr > .1 && speed > -.8) this.rev = false;
    if (this.rev && !this.manual) [thr, brk] = [brk, thr]; // in manual the throttle always drives the selected gear
    const drift = speed > 4 ? clamp(Math.atan2(dot(vel, left), sp), -.5, .5) : 0;
    const maxA = lerp(.62, .17, clamp(sp / 27)), want = clamp(inp.steer * maxA + drift * .45, -.64, .64);
    this.steer += clamp(want - this.steer, -2.6 * dt, 2.6 * dt);

    // --- engine and automatic gearbox
    const driven = this.awd ? W : C.front ? W.slice(0, 2) : W.slice(2), wAvg = driven.reduce((s, w) => s + w.w, 0) / driven.length; this.shift = Math.max(0, this.shift - dt);
    const ratio = (this.manual ? this.ratio(this.lever) : this.rev ? C.back : GEARS[this.gear]) * FINAL * this.range, wheelRpm = Math.abs(wAvg * ratio) * 9.55;
    // Too tall a gear at low speed drags the engine below its torque: it bogs instead of pulling
    const tall = this.manual && Math.abs(ratio) < GEARS[0] * FINAL * .99 && ratio, pull = tall ? lerp(.22, 1, clamp((wheelRpm - 350) / 1000)) : 1;
    this.lug += ((thr > .3 && pull < .75 ? 1 : 0) - this.lug) * Math.min(1, dt * 5);
    const free = !ratio || this.shift > .08 ? 850 + thr * 4100 : lerp(850, 2300, thr * pull) - (1 - pull) * thr * 250;
    this.rpm += (Math.max(ratio ? free : 850 + thr * 4100, wheelRpm) - this.rpm) * Math.min(1, dt * (ratio ? 14 : 6));
    if (!this.manual && !this.rev && !this.shift) {
      const g = sp * 9.55 * FINAL * this.range / R;
      if (wheelRpm > 4300 && this.gear < 4 && g * GEARS[this.gear] > 3400) { this.gear++; this.shift = .28; }
      else if (this.gear > 0 && g * GEARS[this.gear] < 1700) { this.gear--; this.shift = .2; }
    }
    if (!this.power) this.rpm = this.rpm0 = (this.rpm0 ?? this.rpm) * Math.exp(-dt * 3); else this.rpm0 = undefined;
    const rp = this.rpm / 1000, curve = clamp(.62 + .30 * rp - .058 * rp * rp) * clamp((5.3 - rp) * 2);
    const Te = this.shift > .08 || !ratio ? 0 : C.torque * this.thin * this.power * curve * thr * pull - (thr < .05 ? C.torque / 345 * (this.manual ? 24 + wheelRpm * .011 : 26) * Math.min(1, wheelRpm / 1500) * Math.sign(wAvg * ratio) : 0);
    const Td = Te * ratio / driven.length, couple = C.drive * (!this.manual ? 130 : this.lock ? 420 : 14); // automatic has traction help, manual leaves it to you

    let grounded = 0; this.water = 0;
    for (const w of W) {
      w.flat = (w.flat || 0) + ((this.flat === this.wheels.indexOf(w) ? 1 : 0) - (w.flat || 0)) * Math.min(1, dt * 6); const r = R - C.flat * w.flat * (1 + .3 * Math.max(0, Math.sin(w.spin || 0))); // it thumps once a turn // a burst tyre: the wheel sits lower, grips less and drags
      w.steer = 0; // Ackermann
      if (w.front && Math.abs(this.steer) > 1e-3) w.steer = Math.atan(2 * WB / (2 * WB / Math.tan(this.steer) - w.x));
      const wf = add(mul(fwd, Math.cos(w.steer)), left, Math.sin(w.steer)), hub = add(add(add(p, left, w.x), up, w.y), fwd, w.z);

      // --- tyre envelope: seven feelers around the lower half of the wheel
      let pen = 0, hit = null, N = v3();
      for (let k = -3; k <= 3; k++) {
        const dx = k * .29 * r, dz = Math.sqrt(r * r - dx * dx), o = add(add(hub, wf, dx), up, .45);
        this.ray.origin = o; this.ray.dir = mul(up, -1);
        const h = this.world.castRayAndGetNormal(this.ray, .45 + dz, true, undefined, 0xffff0007, undefined, b); if (!h) continue; // group 8, friends' trucks, is not ground
        const toi = h.timeOfImpact, d = .45 + dz - toi, pt = add(o, up, -toi), radial = norm(add(hub, pt, -1));
        N = add(N, add(radial, toi > 0 && dot(h.normal, up) > .1 ? h.normal : up), d);
        if (d > pen) { pen = d; hit = pt; }
      }
      pen = Math.min(pen, .16); w.ground = !!hit; w.load = 0; w.slip = w.slipLat = 0; w.surf = 'air';
      const vbu = dot(vAt(hub), up); let Cu = 0;
      if (hit) {
        grounded++; N = norm(N);
        const Fn = clamp(C.kt * pen + C.ct * clamp((pen - w.pen) / dt, -4, 4), 0, 45000 * K1), nr = near(hit.x, hit.z), wet = hit.y < -.02, road = hard(nr);
        w.load = Fn; w.hit = hit; w.n = N; w.surf = wet ? 'water' : MAP.surf?.(hit.x, hit.z) || (road ? MAP.hard ? 'tar' : 'dirt' : 'grass'); if (wet) this.water += clamp(-hit.y) / 4;
        // --- combined-slip friction, solved implicitly so it stays stable at a standstill
        const mu = (wet ? .72 : road ? .95 : .86) * (1 - .3 * w.flat), lo = norm(add(wf, N, -dot(wf, N))), la = cross(N, lo), vc = vAt(hit), vl = dot(vc, lo), vt = dot(vc, la), vs = w.w * R - vl;
        const den = Math.max(Math.abs(vl), .5 * Math.abs(w.w * R), 1.1), ax = 1 / (den * .17), ay = 1 / (den * .16), s = Math.hypot(vs * ax, vt * ay) + 1e-6;
        const f = s < 1 ? 2 * s / (1 + s * s) : .84 + .16 / (1 + (s - 1) ** 2 * .5), g = mu * Fn * f / s, K = g * ax, Ky = g * ay;
        this.spinWheel(w, Td, brk, inp.hand, wAvg, K, vl, dt, couple);
        let Fx = clamp(K * (w.w * R - vl), -mu * Fn, mu * Fn); const Fy = -Ky * vt / (1 + Ky * dt / (320 * K1));
        Fx -= vl * 300 * K1 * w.flat; /* the flat tyre drags, and pulls the truck to its side */ Fx += K1 * clamp(-vl * (road ? 7 : 14) - (sp < .25 && thr < .05 ? vl * 4000 : 0), -400, 400);
        w.slip = Math.abs(w.w * R - vl); w.slipLat = Math.abs(vt);
        const P = add(add(mul(N, Fn), lo, Fx), la, Fy); Cu = dot(P, up);
        b.addForceAtPoint(add(P, up, -Cu), add(hit, up, .17), true); // sideways part goes through the links
      } else this.spinWheel(w, Td, brk, inp.hand, wAvg, 0, 0, dt, couple);
      w.pen = pen;

      // --- coil, damper, anti-roll bar, bump and droop stops
      const rate = w.v - vbu, other = W[w.i ^ 1];
      let Fs = MASS * G / 4 + T.k * (w.y + T.lift) + T.arb * (w.y - other.y) + rate * (rate > 0 ? T.bump : T.rebound);
      const bs = w.y - (BUMP - .06), ds = DROOP + .03 - w.y;
      if (bs > 0) { Fs += K1 * 2.2e6 * bs * bs + K1 * 2600 * Math.max(0, rate) * bs / .06; if (rate > .7) this.thump = Math.max(this.thump, rate); }
      if (ds > 0) Fs -= K1 * (90000 * ds - Math.min(0, rate) * 1200); else Fs = Math.max(Fs, -3000 * K1);
      w.force = Fs;
      w.v = vbu + clamp(rate + ((Cu - Fs) / C.mw - G * up.y) * dt, -9, 9); w.y += (w.v - vbu) * dt;
      if (w.y > BUMP + .03) { w.y = BUMP + .03; w.v = Math.min(w.v, vbu); }
      if (w.y < DROOP) { w.y = DROOP; w.v = Math.max(w.v, vbu); }
      b.addForceAtPoint(mul(up, Fs), hub, true);
      w.spin += w.w * dt;
    }

    // --- air and water drag, a little authority in the air
    const V = Math.hypot(vel.x, vel.y, vel.z), cd = C.drag * V + this.water * 620 * K1 * Math.min(V, 8);
    b.addForce(v3(-vel.x * cd, -vel.y * cd * .3, -vel.z * cd), true);
    if (!grounded) { this.air += dt; b.addTorque(add(mul(left, ((thr - brk) * 500 - dot(av, left) * 900) * C.brake), fwd, -dot(av, fwd) * 700 * C.brake), true); }
    else { if (this.air > .12) { this.lastAir = this.air; this.landed = -vel.y; } this.air = 0; }
    this.grounded = grounded; this.brakeLight = brk > .05 || inp.hand > .1; this.load = thr;
  }
  spinWheel(w, Td, brk, hand, avg, K, vl, dt, couple) {
    const { r: R, iw: IW, brake: K2 } = this.C, T = this.awd || w.front === this.C.front ? Td + (avg - w.w) * couple : 0; // coupling between the driven wheels
    w.w = (w.w + dt / IW * (T + R * K * vl)) / (1 + dt * R * R * K / IW);
    const abs = Math.abs(vl) > 1.5 ? w.load * R * (w.front ? .92 : .72) : 9999; // foot brake only; the handbrake still locks
    const B = (Math.min(K2 * brk * (w.front ? 2600 : 1700), abs) + K2 * ((w.front ? 0 : hand * 4200) + 3)) * dt / (IW + K * R * R * dt);
    w.w = Math.abs(w.w) < B ? 0 : w.w - Math.sign(w.w) * B;
  }
}

// Pure-pursuit driver for the attract mode and the automated test
export function autopilot(car, { lane, v: limit = 99 } = {}) { // lane and limit come from the traffic
  const p = car.body.translation(), q = car.body.rotation(), f = rotate(q, v3(0, 0, 1)), l = rotate(q, v3(1, 0, 0)), n = near(p.x, p.z); if (!n) return;
  const sp = car.speed, look = 4.5 + Math.max(0, sp) * .55, t = at(n.s + look), side = lane ? lane(n.s + look) : MAP.lane ? MAP.lane(n.s + look, 1) : dodge(MAP.blocks, n.s + look), dx = t.x + t.tz * side - p.x, dz = t.z - t.tx * side - p.z, e = Math.atan2(dx * l.x + dz * l.z, dx * f.x + dz * f.z);
  let v = MAP.top ?? 14;
  for (let k = 4; k < 34; k += 6) { const a = at(n.s + k), b = at(n.s + k + 8); v = Math.min(v, 5.5 + (MAP.top ? 1.5 : .85) / (Math.abs(a.tx * b.tz - a.tz * b.tx) + .06)); }
  for (const c of sections) if (n.s > c.a - 14 && n.s < c.b) v = c.name === 'Send It' ? c.v : Math.min(v, c.v);
  for (const c of MAP.blocks) if (n.s > c.a - 16 && n.s < c.b) v = Math.min(v, c.v);
  if (limit < v) v = limit - (limit < .5 ? 1 : 0);
  const maxA = lerp(.62, .17, clamp(Math.abs(sp) / 27));
  car.input = { steer: clamp(Math.atan(4 * car.C.wb * Math.sin(e) / look) / maxA, -1, 1), throttle: clamp((v - sp) * .5), brake: sp > v + 1.5 ? clamp((sp - v - 1) * .2) : 0, hand: 0 };
}
