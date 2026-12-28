// Hidden-ground checks: look from driving camera positions with exact sight lines; whatever can be seen must be drawn.
import RAPIER from '@dimforge/rapier3d-compat';
import { useMap, MAP, buildTerrain, height, near, track, rng } from '../src/world.js';
import { Sight, print, tileOf, NEAR } from '../src/sight.js';
import DATA from '../src/sight-data.js';
await RAPIER.init(); let fail = 0; const check = (n, ok, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, '|', d); if (!ok) fail++; };
for (const id of ['gata', 'rohtang']) {
  useMap(id); check(`${id}: data matches the land`, print(MAP) === DATA[id].print, 'if not, run npm run sight'); const { pos, idx } = buildTerrain(), simple = buildTerrain(4), S = new Sight(MAP, DATA[id]), R = rng(5), faces = [], world = new RAPIER.World({ x: 0, y: 0, z: 0 }); world.createCollider(RAPIER.ColliderDesc.trimesh(pos, idx)); world.step();
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], x = (pos[a] + pos[b] + pos[c]) / 3, z = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3, k = tileOf(MAP.fine, x, z); faces.push({ x, y: (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3, z, k, a, b, c }); }
  const far = faces.filter((f) => f.k[0] === '5'), road = faces.filter((f) => f.k[0] !== '5'); let seen = 0, missed = 0, worst = '', covered = 0, looks = 0;
  for (let v = 0; v < 1500; v++) {
    const p = track[Math.floor(R() * track.length)], o = (R() - .5) * 16, x = p.x + p.tz * o, z = p.z - p.tx * o, y = Math.max(height(x, z), height(p.x, p.z) - 1) + .6 + R() * 5.5, row = S.row(x, y, z); looks++; if (row < 0) continue; covered++;
    for (let t = 0; t < 600; t++) { const L = t % 2 ? far : road, f = L[Math.floor(R() * L.length)], dx = f.x - x, dy = f.y - y, dz = f.z - z, d = Math.hypot(dx, dy, dz); if (d < NEAR) continue; const hit = world.castRay(new RAPIER.Ray({ x, y, z }, { x: dx / d, y: dy / d, z: dz / d }), d, true); if (hit && hit.timeOfImpact < d - .5) continue; seen++; if (!S.sees(row, f.k) || (f.k[0] === '5' && !S.ever(pos, f.a, f.b, f.c))) { missed++; worst = `from ${near(x, z).s | 0} m to ${f.x | 0},${f.z | 0} (${d | 0} m)`; } }
  }
  check(`${id}: everything visible is drawn`, seen > 5000 && !missed, `${seen} clear sight lines, ${missed} missed ${worst}`); check(`${id}: driving cameras are covered`, covered / looks > .9, `${covered} of ${looks}`);
  check(`${id}: off the road and high up, everything is drawn`, S.row(1900, 900, 1900) === -1 && S.row(track[900].x, height(track[900].x, track[900].z) + 30, track[900].z) === -1); check(`${id}: distant copy is simpler`, simple.idx.length < idx.length * .3, `${simple.idx.length / 3} of ${idx.length / 3}`);
}
console.log(fail ? `${fail} failed` : 'sight ok'); process.exit(fail ? 1 : 0);
