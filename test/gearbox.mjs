// Manual gearbox checks on a flat slab; slopes are made by tilting gravity.
import RAPIER from '@dimforge/rapier3d-compat';
import { Vehicle, LEVER, DT } from '../src/vehicle.js';
await RAPIER.init();
let fail = 0; const check = (n, ok, d) => { console.log(ok ? 'PASS' : 'FAIL', n, '|', d); if (!ok) fail++; };
const at = (id) => LEVER.findIndex((g) => g.id === id), sel = (car, id) => { if (id === 'L') { car.toggleLow(); id = '1'; } return car.shiftTo(at(id)); }, kmh = (v) => +(v * 3.6).toFixed(1);

function rig({ grade = 0, pads = false } = {}) {
  const a = grade * Math.PI / 180, world = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world.timestep = DT;
  const slab = (x, y, z, hx, hy, hz) => world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z));
  slab(0, 4, 0, 50, 1, 3000);
  if (pads) { slab(.82, 5, 20.2, .25, .5, 20); slab(-.82, 5, -20.2, .25, .5, 20); } // only front-left and rear-right are carried
  const car = new Vehicle(RAPIER, world); car.place(0, pads ? 6.1 : 5.6, 0, 0);
  const run = (s, inp) => { for (let i = 0; i < s / DT; i++) { car.input = { throttle: 0, brake: 0, steer: 0, hand: 0, ...inp }; car.step(); world.step(); } };
  run(1.5, { hand: 1, brake: pads ? 1 : 0 }); world.gravity = { x: 0, y: -9.81 * Math.cos(a), z: -9.81 * Math.sin(a) };
  return { car, run, z: () => car.body.translation().z };
}

// each gear has its own speed ceiling
const top = {}; for (const id of ['L', '1', '2', '3']) { const r = rig(); sel(r.car, id); r.run(id === '3' ? 22 : 12, { throttle: 1 }); top[id] = kmh(r.car.speed); }
check('speed ceiling rises with each gear', top.L < top[1] && top[1] < top[2] && top[2] < top[3], JSON.stringify(top));
check('low range is a crawl', top.L > 10 && top.L < 28, `${top.L} km/h`);

// launching in a tall gear bogs
const gone = {}; for (const id of ['1', '3', '5']) { const r = rig(), z = r.z(); sel(r.car, id); r.run(3, { throttle: 1 }); gone[id] = +(r.z() - z).toFixed(1); if (id === '5') check('fifth from rest lugs', r.car.lug > .6, `lug ${r.car.lug.toFixed(2)}, rpm ${r.car.rpm | 0}`); }
check('tall gears launch slower', gone[1] > gone[3] * 1.5 && gone[3] > gone[5], `metres in 3 s ${JSON.stringify(gone)}`);

// hill: low climbs what fourth cannot
const climb = {}; for (const id of ['L', '1', '4']) { const r = rig({ grade: 28 }), z = r.z(); sel(r.car, id); r.run(4, { throttle: 1 }); climb[id] = +(r.z() - z).toFixed(1); }
check('28 degree hill needs a low gear', climb.L > 4 && climb[4] < 1, `metres in 4 s ${JSON.stringify(climb)}`);

// engine braking downhill
const down = {}; for (const id of ['L', '4', 'N']) { const r = rig({ grade: -14 }); sel(r.car, id); r.run(5); down[id] = kmh(r.car.speed); }
check('low range holds you back downhill', down.L < down[4] * .7 && down[4] < down.N, `km/h after 5 s ${JSON.stringify(down)}`);

// neutral, reverse, brake
{ const r = rig(), z = r.z(); r.car.shiftTo(at('N')); r.run(2, { throttle: 1 }); check('neutral revs without moving', Math.abs(r.z() - z) < .1 && r.car.rpm > 4000, `rpm ${r.car.rpm | 0}`); }
{ const r = rig(); r.car.shiftTo(at('R')); r.run(2, { throttle: 1 }); const v = kmh(r.car.speed); r.run(3, { brake: 1 }); check('reverse drives on throttle, brake only brakes', v < -8 && Math.abs(r.car.speed) < .2, `${v} then ${kmh(r.car.speed)} km/h`); }

// refusals and the hand-over from automatic
{ const r = rig(); r.run(6, { throttle: 1 }); const g = r.car.gear, v = kmh(r.car.speed), a = r.car.shiftTo(at('R')), b = r.car.toggleLow(), still = !r.car.manual, c = r.car.shiftBy(0);
  check('refuses reverse and low range at speed', a && b && still, `${v} km/h: "${a}", "${b}"`); check('manual picks up the automatic gear', c === '' && LEVER[r.car.lever].id === String(g + 1), `gear ${g + 1} -> ${LEVER[r.car.lever].id}`); }

// cross-axle: two wheels hanging
const x = {}; for (const lock of [false, true]) { const r = rig({ pads: true, grade: 6 }), z = r.z(); sel(r.car, 'L'); const e = lock ? r.car.toggleLock() : ''; r.run(1.6, { throttle: .45 }); x[lock ? 'locked' : 'open'] = +(r.z() - z).toFixed(2); x.loads = r.car.wheels.map((w) => w.load | 0); if (e) fail++; }
check('diff lock pulls through a cross-axle', x.locked > x.open + .3, JSON.stringify(x));
{ const r = rig(); r.car.shiftTo(at('3')); check('diff lock refused in third', !!r.car.toggleLock() && !r.car.lock, ''); }
{ const r = rig(); sel(r.car, 'L'); r.car.shiftTo(at('3')); const a = r.car.toggleLock(); r.car.toggleLow(); check('low range allows the lock in any gear, high releases it', !a && !r.car.lock, ''); }
process.exit(fail ? 1 : 0);
