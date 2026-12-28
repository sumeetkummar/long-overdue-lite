// Manali to Rohtang checks: road shape, bridge, forest, then the whole climb on autopilot.
import RAPIER from '@dimforge/rapier3d-compat';
import fs from 'node:fs';
import { useMap, MAP, buildTerrain, scatter, near, height, at, track, sections, sectionAt } from '../src/world.js';
import { Vehicle, buildColliders, autopilot, DT } from '../src/vehicle.js';
useMap('rohtang'); await RAPIER.init(); let fail = 0; const check = (n, ok, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, '|', d); if (!ok) fail++; };
const { bends, marks, LOOPS } = MAP;

let t0 = performance.now(); const terrain = buildTerrain(), tT = performance.now() - t0; t0 = performance.now(); const props = scatter();
console.log(`road ${track.L.toFixed(0)} m, ${terrain.idx.length / 3} triangles in ${tT.toFixed(0)} ms, scatter ${(performance.now() - t0).toFixed(0)} ms`, JSON.stringify(Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v.length]))));
check('terrain has no holes', terrain.pos.every(Number.isFinite));
{ let g = 0, gs = 0; for (let i = 12; i < track.length; i++) { const k = (track[i].y - track[i - 12].y) / (track[i].s - track[i - 12].s); if (Math.abs(k) > g) { g = Math.abs(k); gs = track[i].s; } } check('grades are climbable', g < .16, `steepest ${(g * 100).toFixed(1)}% at ${gs.toFixed(0)} m`); }
{ let r = 1e9; for (let i = 6; i < track.length - 6; i++) { const a = track[i - 6], b = track[i + 6], k = Math.abs(a.tx * b.tz - a.tz * b.tx); r = Math.min(r, (b.s - a.s) / Math.asin(Math.min(1, k) || 1e-9)); } check('tightest bend can be steered', r > 9 && r < 16, `${r.toFixed(1)} m radius`); }
check('12 separate hairpins', bends.length === LOOPS && bends.every((b, i) => b.b - b.a > 28 && b.b - b.a < 50 && (!i || b.a - bends[i - 1].b > 100)), `shortest straight ${Math.min(...bends.slice(1).map((b, i) => b.a - bends[i].b)).toFixed(0)} m`);
{ let worst = 0, ws = 0; for (let s = 2; s < track.L - 2; s += 2) if (s < marks.BRIDGE[0] - 1 || s > marks.BRIDGE[1] + 1) { const p = at(s); for (let l = -3; l <= 3; l += 1.5) { const e = Math.abs(height(p.x + p.tz * l, p.z - p.tx * l) - p.y), c = sectionAt(s); if (c?.name !== 'Marhi Slush' && e > worst) { worst = e; ws = s; } } } check('road surface is clear of the hillside', worst < .4, `worst ${worst.toFixed(2)} m at ${ws}`); }
{ const gap = []; for (let s = marks.BRIDGE[0] + 6; s < marks.BRIDGE[1] - 5; s += 3) gap.push(at(s).y - height(at(s).x, at(s).z)); check('the bridge stands clear of the river', Math.min(...gap) > .9 && Math.max(...gap) > 5, gap.map((x) => x.toFixed(1)).join(' ')); }
check('the road never goes under water', track.every((p) => p.y > 3), `lowest ${Math.min(...track.map((p) => p.y)).toFixed(1)} m`);
{ const bad = Object.entries(props).flatMap(([t, l]) => l.filter((o) => !/Flags|Deck|Puddle/.test(t) && !MAP.blocks.some((b) => Math.abs(near(o.x, o.z)?.s - (b.s + b.b - 7) / 2) < 25) && (near(o.x, o.z)?.d ?? 99) < 3.1).map(() => t)); check('nothing is parked on the road', !bad.length, [...new Set(bad)].join()); }
{ const n = (a, b) => ['Deodar', 'DeodarB', 'Walnut'].reduce((c, t) => c + props[t].filter((o) => { const q = near(o.x, o.z); return q && q.d < 38 && q.s > a && q.s < b; }).length, 0) / (b - a) * 100; const low = n(bends[0].a, bends[6].b), high = n(bends[8].a, marks.PASS); check('forest below, open meadow above', low > 35 && high < 3, `${low.toFixed(0)} and ${high.toFixed(1)} trees per 100 m`); }

// collision hulls straight from the Blender exports
const hulls = {}; for (const f of ['props', ...MAP.models]) { const url = new URL(`../public/models/${f}.glb`, import.meta.url); if (!fs.existsSync(url)) continue; const buf = fs.readFileSync(url), jl = buf.readUInt32LE(12), js = JSON.parse(buf.subarray(20, 20 + jl)), bin = buf.subarray(28 + jl); for (const m of js.meshes) if (MAP.solids.includes(m.name)) { const a = js.accessors[m.primitives[0].attributes.POSITION], v = js.bufferViews[a.bufferView], o = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0); hulls[m.name] = new Float32Array(bin.buffer.slice(o, o + a.count * 12)); } }
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = DT; t0 = performance.now(); buildColliders(RAPIER, world, terrain, props, hulls); console.log(`colliders ${world.colliders.len()} in ${(performance.now() - t0).toFixed(0)} ms`);
const car = new Vehicle(RAPIER, world); car.reset(MAP.start);
let t = 0, off = 0, offS = 0, minUp = 1, stuck = 0, resets = 0, best = MAP.start; const log = []; t0 = performance.now();
while (t < 1500) {
  autopilot(car); car.thin = 1 - MAP.thin * MAP.climb(car.body.translation().y); car.step(); world.step(); t += DT;
  const p = car.body.translation(), n = near(p.x, p.z), q = car.body.rotation(); minUp = Math.min(minUp, 1 - 2 * (q.x * q.x + q.z * q.z)); if (!n || !Number.isFinite(p.x)) { resets++; car.reset(best); continue; }
  if (n.d > off && Math.abs(n.s - best) < 30) { off = n.d; offS = n.s; } if (n.s > best && n.s < best + 30) best = n.s; stuck = Math.abs(car.speed) < .3 ? stuck + DT : 0; if (stuck > 4 || n.d > 14 || n.s < best - 40) { log.push(`${best.toFixed(0)} m (${MAP.place(best)}, d ${n.d.toFixed(1)})`); resets++; stuck = 0; car.reset(best + 3); if (resets > 12) break; }
  if (best > marks.PASS) break;
}
check('autopilot climbs to the pass', best > marks.PASS && resets === 0, `${(t / 60).toFixed(1)} min, ${resets} resets ${log.slice(0, 6).join('; ')}, widest ${off.toFixed(1)} m from centre at ${offS.toFixed(0)}, min up ${minUp.toFixed(2)}, ${((performance.now() - t0) / t).toFixed(1)} ms of CPU per second`);
{ // straight off the road into the forest: trunks are solid
  const tree = props.Deodar.find((o) => { const q = near(o.x, o.z); return q && q.d > 8 && q.d < 11 && q.s > bends[1].b && q.s < bends[5].a && Math.abs(height(o.x, o.z) - at(q.s).y) < 1.5; });
  if (tree) { const q = near(tree.x, tree.z), p = at(q.s), a = Math.atan2(tree.x - p.x, tree.z - p.z); car.place(p.x, p.y + .8, p.z, a); let d = 9; for (let i = 0; i < 4 / DT; i++) { car.input = { throttle: .6, brake: 0, steer: 0, hand: 0 }; car.step(); world.step(); const c = car.body.translation(); d = Math.min(d, Math.hypot(c.x - tree.x, c.z - tree.z)); } check('trees stop the truck', d > .8, `closest ${d.toFixed(1)} m to the trunk`); } else console.log('no level tree to test');
}
console.log(fail ? `${fail} failed` : 'rohtang ok'); process.exit(fail ? 1 : 0);
