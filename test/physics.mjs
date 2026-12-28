// Headless checks: settle, then a full autopilot lap on each suspension setup.
import RAPIER from '@dimforge/rapier3d-compat';
import fs from 'node:fs';
import { buildTerrain, scatter, near, track, sectionAt } from '../src/world.js';
import { Vehicle, buildColliders, autopilot, DT } from '../src/vehicle.js';
import { CARS } from '../src/cars.js';
await RAPIER.init();

// collision hulls straight from the Blender export
const buf = fs.readFileSync(new URL('../public/models/props.glb', import.meta.url)), jl = buf.readUInt32LE(12), js = JSON.parse(buf.subarray(20, 20 + jl)), bin = buf.subarray(28 + jl), hulls = {};
for (const m of js.meshes) {
  const a = js.accessors[m.primitives[0].attributes.POSITION], v = js.bufferViews[a.bufferView], o = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0);
  hulls[m.name] = new Float32Array(bin.buffer.slice(o, o + a.count * 12));
}
const t0 = performance.now(), terrain = buildTerrain(), props = scatter();
console.log(`terrain ${terrain.idx.length / 3} tris, built in ${(performance.now() - t0).toFixed(0)} ms, track ${track.L.toFixed(0)} m`, JSON.stringify(Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v.length]))));
let fail = 0; const check = (n, ok, d) => { console.log(ok ? 'PASS' : 'FAIL', n, '|', d); if (!ok) fail++; };

for (const [kind, set] of Object.values(CARS).flatMap((c) => Object.keys(c.presets).map((k) => [c.id, k]))) { const id = kind === 'truck' ? set : `${kind} ${set}`; if (process.argv[2] && !id.startsWith(process.argv[2])) continue;
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = DT;
  buildColliders(RAPIER, world, terrain, props, hulls);
  const car = new Vehicle(RAPIER, world, kind); car.tune = { ...CARS[kind].presets[set] };
  for (let i = 0; i < 960; i++) { car.step(); world.step(); }
  const v = car.body.linvel(), still = Math.hypot(v.x, v.y, v.z);
  check(`${id}: settles`, still < .06 && car.grounded === 4, `v=${still.toFixed(3)} y=${car.wheels.map((w) => w.y.toFixed(3))} load=${car.wheels.map((w) => w.load | 0)}`);
  let t = 0, prog = 0, resets = 0, air = 0, stuck = 0, maxV = 0, nan = false, minUp = 1; const sec = {}, start = car.body.translation();
  let last = near(start.x, start.z).s; const c0 = performance.now();
  while (prog < track.L && t < 260) {
    autopilot(car); car.step(); world.step(); t += DT;
    const p = car.body.translation(), n = near(p.x, p.z); if (!Number.isFinite(p.x)) { nan = true; break; }
    if (n) {
      let d = n.s - last; if (d < -track.L / 2) d += track.L; if (d > track.L / 2) d -= track.L; prog += d; last = n.s;
      const q = car.body.rotation(), upy = 1 - 2 * (q.x * q.x + q.z * q.z), c = sectionAt(n.s); minUp = Math.min(minUp, upy);
      if (c) {
        const o = sec[c.name] ||= { t: 0, up: 1, lo: 9, hi: -9, thump: 0, air: 0 }; o.t += DT; o.up = Math.min(o.up, upy); o.air = Math.max(o.air, car.air); o.thump = Math.max(o.thump, car.thump);
        for (const w of car.wheels) { o.lo = Math.min(o.lo, w.y); o.hi = Math.max(o.hi, w.y); }
      }
    }
    car.thump = 0; maxV = Math.max(maxV, car.speed); air = Math.max(air, car.air); stuck = Math.abs(car.speed) < .4 ? stuck + DT : 0;
    if (stuck > 4 || !n) { resets++; console.log('   reset at', last.toFixed(0), sectionAt(last)?.name); car.reset(last + 6); stuck = 0; }
  }
  const us = (performance.now() - c0) / (t / DT) * 1000;
  check(`${id}: laps the loop`, !nan && prog >= track.L && resets === 0, `${t.toFixed(0)} s, top ${(maxV * 3.6).toFixed(0)} km/h, air ${air.toFixed(2)} s, min up.y ${minUp.toFixed(2)}, ${resets} resets, ${us.toFixed(0)} us/step`);
  for (const k in sec) { const o = sec[k]; console.log('   ', k.padEnd(16), `${o.t.toFixed(1)}s travel ${o.lo.toFixed(2)}..${o.hi.toFixed(2)} lean ${(Math.acos(o.up) * 57.3).toFixed(0)}deg air ${o.air.toFixed(2)} thump ${o.thump.toFixed(1)}`); }
  world.free();
}
process.exit(fail ? 1 : 0);
