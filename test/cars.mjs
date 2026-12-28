// The vehicles you can drive: changing from one to another, what the small car cannot do, the mountain climbs, and friends seeing the right one.
import RAPIER from '@dimforge/rapier3d-compat';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { createHost } from '../server/host.mjs';
import { CARS, carOf } from '../src/cars.js';
import { useMap, MAP, buildTerrain, scatter, near } from '../src/world.js';
import { Vehicle, buildColliders, autopilot, DT } from '../src/vehicle.js';
import { Remote, pack } from '../src/coop.js';
import { Tank } from '../src/fuel.js';
await RAPIER.init(); let fail = 0; const check = (n, ok, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, '|', d); if (!ok) fail++; };
const flat = () => { const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); w.timestep = DT; w.createCollider(RAPIER.ColliderDesc.cuboid(400, 1, 400).setTranslation(0, -1, 0)); return w; };
const run = (w, car, s, input) => { car.input = { throttle: 0, brake: 0, steer: 0, hand: 0, ...input }; for (let i = 0; i < s / DT; i++) { car.step(); w.step(); } }, put = (car) => car.place(0, .75, 0, 0);

{ const w = flat(), car = new Vehicle(RAPIER, w), n = car.body.numColliders(); car.fit('chikoo'); put(car); run(w, car, 2); const small = car.wheels.reduce((s, x) => s + x.load, 0) / 9.81, sat = car.grounded; car.fit('truck'); put(car); run(w, car, 2); const big = car.wheels.reduce((s, x) => s + x.load, 0) / 9.81;
  check('changes into the small car and back', sat === 4 && car.grounded === 4 && Math.abs(small - 790) < 130 && Math.abs(big - 1650) < 250 && car.body.numColliders() === n && car.awd, `${small.toFixed(0)} and ${big.toFixed(0)} kg on the wheels`); check('an unknown car is a truck', carOf('x').id === 'truck' && carOf('constructor').id === 'truck'); }
for (const id of ['chikoo', 'jamun']) { const w = flat(), car = new Vehicle(RAPIER, w, id); put(car); run(w, car, 1); check(`${id}: no low range, diff lock or all-wheel drive`, !!car.toggleLow() && !!car.toggleLock() && !!car.toggleAwd() && !car.low && !car.lock && !car.awd);
  let t = 0; while (car.speed < 60 / 3.6 && t < 20) { run(w, car, .1, { throttle: 1 }); t += .1; } check(`${id}: pulls away like a small car`, t > 3 && t < 12, `0 to 60 km/h in ${t.toFixed(1)} s`); const v = car.speed, z = car.body.translation(); for (let i = 0; i < 100 && car.speed > .7; i++) run(w, car, .05, { brake: 1 }); const e = car.body.translation(), d = Math.hypot(e.x - z.x, e.z - z.z); check(`${id}: and stops`, car.speed < .8 && d > 10 && d < 30, `${d.toFixed(0)} m from ${(v * 3.6).toFixed(0)} km/h`);
  put(car); run(w, car, 3, { throttle: .7 }); let up = 1; for (let i = 0; i < 30; i++) { run(w, car, .1, { throttle: .7, steer: i < 15 ? 1 : -1 }); const q = car.body.rotation(); up = Math.min(up, 1 - 2 * (q.x * q.x + q.z * q.z)); } check(`${id}: hard swerves do not roll it over`, up > .8, `least upright ${up.toFixed(2)}`); }
{ const use = (C) => { const t = new Tank(); t.burn(100, { power: 1, rpm: 2500, speed: 14, load: .4, C }); return 1 - t.level; }, k = use(CARS.chikoo) / use(CARS.truck); check('it drinks less', k > .5 && k < .7, `${(k * 100).toFixed(0)}% of the truck`); }
{ const w = flat(), me = new Vehicle(RAPIER, w, 'chikoo'), r = new Remote(RAPIER, w, 3, 'C', 'chikoo'); put(me); let ok = true, n = 0;
  for (const beam of [0, 1, 2]) for (const signal of [0, 1, 2, 3]) for (const fuel of [0, .37, 1]) { Object.assign(me, { beam, signal, fuel, rpm: 6123 }); r.s = null; r.receive(pack(me, ++n, 0), n, 0); ok &&= r.beam === beam && (r.signal || 0) === signal && Math.abs(r.fuel - fuel) < .006 && r.rpm === 6123; }
  check('friends see your headlights and indicators, and fuel and revs still arrive', ok); }
{ const w = flat(), r = new Remote(RAPIER, w, 1, 'A', 'chikoo'), t = new Remote(RAPIER, w, 2, 'B'); check("a friend's car has its own size", r.wheels[0].x === CARS.chikoo.tw && r.kind === 'chikoo' && t.kind === 'truck'); }

{ // through a real host: in the lobby, on the road, and nonsense becomes a truck
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cars-')); fs.writeFileSync(path.join(dir, 'index.html'), 'x'); const { server } = createHost(dir); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port, rest = () => new Promise((r) => setTimeout(r, 120));
  const client = async () => { const ws = new WebSocket(`ws://127.0.0.1:${port}/coop`, { origin: `http://127.0.0.1:${port}` }), c = { send: (m) => ws.send(JSON.stringify(m)), ws }; ws.on('message', (d, b) => { if (b) return; const m = JSON.parse(d); if (m.type === 'lobby') c.l = m; }); await new Promise((r) => ws.on('open', r)); return c; };
  const A = await client(), B = await client(); A.send({ type: 'create' }); await rest(); B.send({ type: 'enter', code: A.l.code }); A.send({ type: 'wait', name: 'A', car: 'chikoo', map: 'gata' }); await rest(); B.send({ type: 'wait', name: 'B', car: '<b>' }); await rest(); const lobby = B.l.waiting.map((p) => p.car).join();
  A.send({ type: 'join', name: 'Dusty Mango', car: 'chikoo', map: 'gata' }); await rest(); B.send({ type: 'join', name: 'Turbo Panda', map: 'gata' }); await rest(); const road = B.l.players.map((p) => p.name + p.car).sort().join(); A.send({ type: 'back' }); B.send({ type: 'back' }); await rest(); const back = B.l.waiting.map((p) => p.name + p.car).sort().join();
  check('everyone knows who drives what', lobby === 'chikoo,truck' && road === 'Dusty Mangochikoo,Turbo Pandatruck' && (!back || back === road), [lobby, road, back].join(' ')); A.ws.close(); B.ws.close(); server.close(); }

for (const kind of ['chikoo', 'jamun']) for (const id of ['gata', 'rohtang']) { // the whole climb, front wheels only
  useMap(id); const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); w.timestep = DT; const hulls = {}; for (const f of ['props', ...(MAP.models || [])]) { const buf = fs.readFileSync(new URL(`../public/models/${f}.glb`, import.meta.url)), jl = buf.readUInt32LE(12), js = JSON.parse(buf.subarray(20, 20 + jl)), bin = buf.subarray(28 + jl); for (const m of js.meshes) if (MAP.solids.includes(m.name)) { const a = js.accessors[m.primitives[0].attributes.POSITION], v = js.bufferViews[a.bufferView], o = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0); hulls[m.name] = new Float32Array(bin.buffer.slice(o, o + a.count * 12)); } }
  buildColliders(RAPIER, w, buildTerrain(), scatter(), hulls); const car = new Vehicle(RAPIER, w, kind); car.reset(MAP.start); let t = 0, stuck = 0, resets = 0, s = MAP.start, up = 1; const end = MAP.track.L - 60;
  while (s < end && t < 1500 && resets < 5) { autopilot(car); const p = car.body.translation(); car.thin = 1 - (MAP.thin ?? .32) * MAP.climb(p.y); car.step(); w.step(); t += DT; const n = near(p.x, p.z); if (n) s = n.s; const q = car.body.rotation(); up = Math.min(up, 1 - 2 * (q.x * q.x + q.z * q.z)); stuck = Math.abs(car.speed) < .3 ? stuck + DT : 0; if (stuck > 4 || !n) { resets++; console.log('   reset at', s.toFixed(0)); car.reset(s + 6); stuck = 0; } }
  check(`${id}: the ${kind} climbs to the top`, s >= end && !resets, `${(t / 60).toFixed(1)} min, ${resets} resets, least upright ${up.toFixed(2)}`); w.free();
}
console.log(fail ? 'cars FAILED' : 'cars ok'); process.exit(fail ? 1 : 0);
