// Traffic on a mountain road (node test/traffic.mjs gata|rohtang, or both): an hour of driving with nobody about,
// then the autopilot climbing through it, then awkward players.
import RAPIER from '@dimforge/rapier3d-compat';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { useMap, MAP, buildTerrain, near, at, track, clamp } from '../src/world.js';
import { Vehicle, buildColliders, autopilot, DT } from '../src/vehicle.js';
import { Traffic, AMOUNTS } from '../src/traffic.js';
const id = process.argv[2];
if (!id) { // each road in its own process, side by side
  const codes = await Promise.all(['gata', 'rohtang'].map((m) => new Promise((ok) => spawn(process.execPath, [process.argv[1], m], { stdio: 'inherit' }).on('close', ok)))); process.exit(codes.some(Boolean) ? 1 : 0);
}
let fail = 0; const check = (n, ok, d = '') => { console.log(ok ? 'PASS' : 'FAIL', `${id}: ${n}`, '|', d); if (!ok) fail++; };
await RAPIER.init(); useMap(id); const far = { x: 9e3, z: 9e3 };

{ // alone: no overlaps, nobody leaves the tarmac, everybody gets there
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 }), T = new Traffic(RAPIER, world); T.fill(AMOUNTS.busy);
  let worst = 9, where = '', edge = 9, scrape = 9, at_ = '', turns = 0, still = 0, slow = 0, n = 0; const was = T.list.map((v) => v.d), idle = T.list.map(() => 0), t0 = performance.now();
  for (let t = 0; t < 3600; t += 1 / 30) {
    T.think(1 / 30, []); for (const v of T.list) if (!v.off) { v.s = clamp(v.s + v.v * v.d / 30, 2, track.L - 2); v.lat += (v.lv || 0) / 30; }
    T.list.forEach((v, i) => {
      if (v.d !== was[i]) { was[i] = v.d; turns++; } if (v.off) { idle[i] = 0; return; } n++; slow += v.v; edge = Math.min(edge, at(v.s).w + .6 - Math.abs(v.lat) - v.T.W / 2); idle[i] = v.v < .2 ? idle[i] + 1 / 30 : 0; still = Math.max(still, idle[i]);
      for (const b of MAP.blocks) b.at.forEach((s, k) => { if (Math.abs(v.s - s) > v.T.L / 2 + 1.6) return; const g = (b.kind === 'tree' ? -.6 : 0) - v.lat * (k ? -b.side : b.side) - v.T.W / 2; if (g < scrape) { scrape = g; at_ = `${v.type} at ${b.kind} ${b.s}`; } });
      for (const o of T.list) if (o.i > i && !o.off) { const g = Math.max(Math.abs(o.s - v.s) - (o.T.L + v.T.L) / 2, Math.abs(o.lat - v.lat) - (o.T.W + v.T.W) / 2); if (g < worst) { worst = g; where = `${v.type}/${o.type} at ${v.s.toFixed(0)}`; } }
    });
  }
  check('an hour without a collision', worst > .25, `closest ${worst.toFixed(2)} m, ${where}`); check('they stay on the road', edge > 0, `${edge.toFixed(2)} m to spare`);
  check('they fit past the trees and rocks', scrape > .15, `${scrape.toFixed(2)} m to spare, ${at_}`);
  check('nobody gets stuck', still < 90 && turns > 60, `longest wait ${still.toFixed(0)} s, ${turns} trips finished, average ${(slow / n * 3.6).toFixed(0)} km/h, ${((performance.now() - t0) / 3600).toFixed(2)} ms of CPU per second`);
}

const terrain = buildTerrain(), all = MAP.scatter(), props = { Cabin: [], Gate: [], Barrel: [], ...(id === 'rohtang' ? { Deck: all.Deck } : {}), Fallen: all.Fallen, ...Object.fromEntries(['RockA', 'RockB', 'RockC'].map((t) => [t, all[t].filter((o) => o.block)])) }, slab = Float32Array.from([-.12, 0].flatMap((y) => [-3.35, 3.35].flatMap((x) => [x, y, -3.72, x, y, 3.72])));
const buf = fs.readFileSync(new URL('../public/models/props.glb', import.meta.url)), jl = buf.readUInt32LE(12), js = JSON.parse(buf.subarray(20, 20 + jl)), bin = buf.subarray(28 + jl), hulls = { Deck: slab };
for (const m of js.meshes) if (/Rock/.test(m.name)) { const a = js.accessors[m.primitives[0].attributes.POSITION], v = js.bufferViews[a.bufferView], o = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0); hulls[m.name] = new Float32Array(bin.buffer.slice(o, o + a.count * 12)); }
const fresh = (n) => {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = DT; buildColliders(RAPIER, world, terrain, props, hulls);
  const car = new Vehicle(RAPIER, world), log = { over: 0, bump: 0, horn: 0, at: [] }, T = new Traffic(RAPIER, world, { over: () => log.over++, bump: (v, h) => { log.bump++; log.at.push(`${v.type} ${h.toFixed(1)} m/s at ${v.s.toFixed(0)}`); }, horn: () => log.horn++ }); T.fill(n); return { world, car, T, log };
};
const tick = ({ world, car, T }, drive, horn) => { const p = Traffic.watch(car.body); p.horn = horn; T.frame(1 / 60, [p], p); drive(p); for (let i = 0; i < 4; i++) { car.step(); T.step(DT); world.step(); } };
const only = (G, v, o) => { for (const x of G.T.list) if (x !== v) { x.off = true; x.wait = 1e9; } Object.assign(v, { off: false, snap: true, hold: 0, v: 6, pass: 0, stuck: 0 }, o); };
const S0 = MAP.bends[4].b + 30;

{ // the whole climb, keeping left
  const G = fresh(AMOUNTS.busy), seen = new Set(); G.car.reset(MAP.start); let t = 0, resets = 0, stuck = 0, best = MAP.start;
  while (t < 2400 && best < MAP.marks.PASS) {
    tick(G, (p) => autopilot(G.car, G.T.guide(p))); t += 1 / 60; const p = G.car.body.translation(), n = near(p.x, p.z); G.car.thin = 1 - (MAP.thin ?? .32) * MAP.climb(p.y); if (n && n.s > best) best = n.s; stuck = Math.abs(G.car.speed) < .3 ? stuck + 1 / 60 : 0; for (const v of G.T.list) if (!v.off && v.dist < 8) seen.add(v.i + v.d * 100);
    if (!n || n.d > 9 || stuck > 60) { if (++resets > 5) break; G.car.reset(best + 2); stuck = 0; }
  }
  check('the climb through busy traffic', best >= MAP.marks.PASS && !resets && G.log.bump < 2, `${(t / 60).toFixed(1)} min, met ${seen.size}, ${G.log.horn} horns, ${G.log.bump} bumps ${G.log.at.join(', ')}, ${resets} resets`);
}
for (const type of ['bus', 'car']) { // parked dead in the middle of its way
  const G = fresh(AMOUNTS.some), v = G.T.list.find((x) => x.type === type); only(G, v, { d: -1, s: S0 + 45, lat: -1.8 }); G.car.reset(S0); for (let i = 0; i < 40; i++) { G.car.input = { throttle: 0, brake: 1, steer: 0, hand: 1 }; G.car.step(); G.world.step(); }
  const a = G.car.body.translation(); let t = 0, moved = 0; for (; t < 45 && v.s > S0 - 12; t += 1 / 60) { tick(G, () => { G.car.input = { throttle: 0, brake: 0, steer: 0, hand: 1 }; }); const p = G.car.body.translation(); moved = Math.max(moved, Math.hypot(p.x - a.x, p.z - a.z)); }
  check(`a ${type} goes round a parked truck`, v.s < S0 - 8 && !G.log.bump, `${t.toFixed(0)} s, ${G.log.horn} horns, truck moved ${moved.toFixed(2)} m, ${G.log.bump} bumps`);
}
{ // the horn
  const G = fresh(AMOUNTS.some), v = G.T.list.find((x) => x.type === 'bus'); only(G, v, { d: 1, s: S0 + 22, lat: 1.8 }); G.car.reset(S0); let l = 0; for (let t = 0; t < 5; t += 1 / 60) { tick(G, (p) => autopilot(G.car, G.T.guide(p)), t > .5 && t < 1); l = Math.max(l, v.lat); }
  check('a bus pulls over when you sound the horn', l > 2.4 && v.v < 4, `to ${l.toFixed(1)} m left of centre, ${(v.v * 3.6).toFixed(0)} km/h`);
}
for (const type of ['car', 'bus']) { // drive straight into one
  const G = fresh(AMOUNTS.some), v = G.T.list.find((x) => x.type === type); only(G, v, { d: -1, s: S0 + 60, lat: -1.8 }); G.car.reset(S0); let up = 1, high = 0;
  for (let t = 0; t < 12; t += 1 / 60) { tick(G, () => autopilot(G.car, { lane: () => v.lat, v: 12 })); const q = G.car.body.rotation(), b = G.car.body.translation(), n = near(b.x, b.z); up = Math.min(up, 1 - 2 * (q.x * q.x + q.z * q.z)); high = Math.max(high, b.y - at(n?.s ?? S0).y); }
  check(`hitting a ${type} head-on stops you, upright`, G.log.bump >= 1 && up > .6 && high < 2.2, `${G.log.at[0]}, min up ${up.toFixed(2)}, highest ${high.toFixed(1)} m`);
}
{ // what a friend sees
  const w = () => new RAPIER.World({ x: 0, y: 0, z: 0 }), A = new Traffic(RAPIER, w()), B = new Traffic(RAPIER, w()), q = []; A.fill(26); B.lead = false; let e = 0;
  for (let i = 0; i < 1200; i++) { A.frame(1 / 30, [], far); for (let k = 0; k < 8; k++) { A.step(DT); B.step(DT); } if (i % 3 === 0) q.push([i + 2, A.pack().buffer]); while (q[0]?.[0] <= i) B.receive(q.shift()[1], 2 / 30); if (i > 30) A.list.forEach((v, j) => { const o = B.list[j]; if (!v.off && !o.off) e = Math.max(e, Math.abs(v.s - o.s)); }); }
  check('a friend sees the same traffic', B.list.length === 26 && e < 1.2 && A.pack().byteLength <= 388, `at most ${(e * 100).toFixed(0)} cm apart with 67 ms of delay, ${A.pack().byteLength} bytes`);
}
console.log(fail ? `${id}: ${fail} failed` : `${id} traffic ok`); process.exit(fail ? 1 : 0);
