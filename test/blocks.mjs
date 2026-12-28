// Road blocks on every map: room to pass, no nasty surprises, a fair penalty for driving flat out.
import RAPIER from '@dimforge/rapier3d-compat';
import fs from 'node:fs';
import { useMap, MAP, buildTerrain, scatter, near, at, height, track, sections } from '../src/world.js';
import { Vehicle, buildColliders, autopilot, DT } from '../src/vehicle.js';
import { landing } from '../src/blocks.js';
await RAPIER.init(); let fail = 0;
for (const id of ['valley', 'gata', 'rohtang']) {
  useMap(id); const check = (n, ok, d = '') => { console.log(ok ? 'PASS' : 'FAIL', `${id}: ${n}`, '|', d); if (!ok) fail++; }, B = MAP.blocks, props = scatter(), point = (s, l) => { const p = at(s); return [p.x + p.tz * l, p.z - p.tx * l]; };
  const hulls = {}; for (const f of ['props', ...(MAP.models || [])]) { const buf = fs.readFileSync(new URL(`../public/models/${f}.glb`, import.meta.url)), jl = buf.readUInt32LE(12), js = JSON.parse(buf.subarray(20, 20 + jl)), bin = buf.subarray(28 + jl); for (const m of js.meshes) if (MAP.solids?.includes(m.name)) { const a = js.accessors[m.primitives[0].attributes.POSITION], v = js.bufferViews[a.bufferView], o = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0); hulls[m.name] = new Float32Array(bin.buffer.slice(o, o + a.count * 12)); } }
  const clash = B.filter((b) => sections.some((c) => c.a < b.b + 3 && c.b > b.a - 3) || (MAP.bends || []).some((c) => c.a < b.b + 10 && c.b > b.a - 10) || B.some((c) => c !== b && c.a - 18 < b.b + 18 && c.b + 18 > b.a - 18)); check('clear of bends, sections and each other', !clash.length, clash.map((b) => b.s).join() || `${B.length} blocks: ${['tree', 'rocks', 'weave', 'pits'].map((k) => `${B.filter((b) => b.kind === k).length} ${k}`).join(', ')}`);
  check('the same every time', JSON.stringify(scatter()) === JSON.stringify(props));
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = DT; const { blocks: solid } = buildColliders(RAPIER, world, buildTerrain(), props, hulls); world.step();
  { // slide a box the size of a bus along the line through each gap
    const bad = [], bus = new RAPIER.Cuboid(1.17, .5, 1.2); for (const b of B) if (b.lat) for (let s = b.a; s <= b.b; s += .5) { const p = at(s), [x, z] = point(s, b.lat(s)), a = Math.atan2(p.tx, p.tz) / 2; if (world.intersectionWithShape({ x, y: p.y + .85, z }, { x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }, bus)) { bad.push(`${b.kind} ${b.s}`); break; } } check('a bus fits through every gap', !bad.length, bad.join());
    const open = B.flatMap((b) => b.at.map((s, i) => { const o = i ? -b.side : b.side, p = at(s), a = Math.atan2(p.tx, p.tz) / 2, [x, z] = point(s, o * 2.1); return world.intersectionWithShape({ x, y: p.y + .6, z }, { x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }, new RAPIER.Cuboid(1, .2, 2)) ? 0 : b.s; })).filter(Boolean); check('the other side really is blocked', !open.length, open.join());
  }
  check('nobody is put down on top of one', B.every((b) => b.at.every((o) => { for (let s = o - 9; s < o + 9; s++) if (Math.abs(landing(B, s) - o) < 7) return false; return true; })));
  const car = new Vehicle(RAPIER, world); let worst = { up: 1, off: 0 }; const hit = () => { let h = false; for (let i = 0; i < car.body.numColliders(); i++) { const c = car.body.collider(i); world.contactPairsWith(c, (o) => { if (solid.has(o.handle)) world.contactPair(c, o, (m) => { if (m.numContacts()) h = true; }); }); } return h; };
  const run = (b, from, drive, secs) => { car.reset(from); const o = { hit: false, thump: 0, up: 1, t: 0, vmax: 0 }; for (; o.t < secs; o.t += DT) { drive(); car.step(); world.step(); const p = car.body.translation(), q = car.body.rotation(), n = near(p.x, p.z); o.hit ||= hit(); if (near(p.x, p.z)?.s > b.a) o.thump = Math.max(o.thump, car.thump); car.thump = 0; o.up = Math.min(o.up, 1 - 2 * (q.x * q.x + q.z * q.z)); if (n) { o.s = n.s; o.d = n.d; o.vmax = Math.max(o.vmax, car.speed); if (n.s > b.b + 4) { o.through = true; break; } } } return o; };
  { // the careful driver gets through clean; the one who never lifts does not
    const slow = [], fast = []; for (const b of B) { const s = Math.max(1, b.a - 45); const c = run(b, s, () => autopilot(car), 45); if (!c.through || c.up < .8 || (b.lat && c.hit)) slow.push(`${b.kind} ${b.s} ${c.through ? 'hit' : 'stuck at ' + c.s?.toFixed(0)}`);
      if (b.kind !== 'pits') { const f = run(b, s, () => { autopilot(car, { lane: () => b.side * 2 }); const v = car.speed; car.input.throttle = v < 14 ? 1 : 0; car.input.brake = 0; }, 8); if (!f.hit) fast.push(`${b.kind} ${b.s}`); } }
    check('slow and on line is clean', !slow.length, slow.join('; ')); check('flat out on the wrong side is not', !fast.length, fast.join('; '));
  }
  { const P = B.filter((b) => b.kind === 'pits').map((b) => { const go = (v) => run(b, b.a - 50, () => { autopilot(car, { lane: () => 0 }); car.input.throttle = Math.max(0, Math.min(1, v - car.speed)); car.input.brake = 0; }, 35); return [b.s, go(4), go(14)]; }); if (P.length) check('pits punish speed, not patience', P.every(([, a, c]) => a.through && a.up > .85 && a.thump < 1 && c.thump > 1), P.map(([s, a, c]) => `${s}: ${a.thump.toFixed(1)}/${c.thump.toFixed(1)}`).join(' ')); }
  world.free();
}
console.log(fail ? `${fail} failed` : 'road blocks ok'); process.exit(fail ? 1 : 0);
