// The legs of the Mumbai to Lonavala trip. Each one is only a description; src/trip.js builds the road and the town from it.
// Leg 1: a fuel station in the city, shops and two circles, the creek bridge, then the highway to the first fuel stop.
import { clamp, lerp, smooth, hash, noise, fbm } from './util.js';
import { leg } from './trip.js';

const RUNS = [2978, 2685, 4947, 4639, 1378], DONE = RUNS.map((_, i) => RUNS.slice(0, i).reduce((a, b) => a + b, 0)); // each leg's length in metres, and how far the trip has come before it
const TITLE = 'Mumbai to Lonavala', WHOLE = DONE[4] + RUNS[4]; // the whole trip in metres
const air = [ // monsoon air: warm haze at dawn, heavy cloud, long soft evenings
  { hor: [1.02, .66, .38], fog: .0013, fall: .006, cloud: .58, power: 8.2 }, { fog: .0018, fall: .007, cloud: .66 }, { zen: [.17, .28, .50], hor: [.98, .66, .46], glow: [1.8, .86, .40], sun: [1, .68, .42], power: 6.2, fog: .0017, fall: .008, exp: .92, cloud: .56 },
  { zen: [.10, .24, .56], hor: [.66, .74, .80], fog: .0014, fall: .006, cloud: .64, power: 5.6 }, { fog: .0013, fall: .006 },
];
const ridge = (x, z, k) => { const r = clamp(1 - Math.abs(fbm(x / k + 40, z / k, 3)) * 2.3); return r * r; };
const sky = { air, hour: 6.35, sun: [38, 52, 84, 150, 196, 206], moon: 60 };

// ---------------------------------------------------------------- leg 1
// the creek between the island city and the mainland: metres from its middle line
const creek = (x, z) => Math.abs(z - 78 - 60 * Math.sin((x + 85) / 420)) - 190 - 40 * smooth(300, 1500, x);
const inland = (x, z) => -.6 * (x - 40) + .8 * (z - 480); // how far north-west of the highway
const breakers = [14, 34, 54]; // speed breakers, as painted
const potholes = (u, l) => { const cx = Math.floor(u / 3.4), cl = Math.floor((l + 12) / 2.6), q = hash(cx + 5, cl + 2); if (q > .5) return 0; const r = Math.hypot(u - cx * 3.4 - (hash(cx + 9, cl) * .5 + .25) * 3.4, l + 12 - cl * 2.6 - (hash(cx, cl + 9) * .5 + .25) * 2.6) / (.55 + q * .9); return r < 1.4 ? -.13 * Math.exp(-(r ** 4) * 1.4) : 0; };
const rubble = (u, l) => potholes(u * .8, l) * 1.35 + .035 * fbm(u / 1.6, l / 1.3, 2) - .018 * Math.abs(fbm(u / 5, l / 4 + 9, 2)); // broken road: holes, loose lumps and sunken patches
const city1 = () => leg({
  id: 'mumbai', title: TITLE, trip: 'mumbai', number: 1, seed: 11, togo: WHOLE, ...sky,
  lede: 'Leg 1: city streets at dawn, two circles, the creek bridge and the highway.',
  path: [[-1540, -1730], [-1470, -1560], [-1360, -1410], [-1200, -1310], [-1010, -1290], [-820, -1230], [-715, -1090], [-725, -910], [-640, -745], [-470, -665], [-290, -600], [-175, -470], [-125, -290], [-105, -110], [-85, 80], [-65, 270], [0, 470], [110, 640], [290, 760], [520, 850]],
  plan({ A, B, L, find }) {
    const c1 = find(-1010, -1290), c2 = find(-470, -665), b0 = find(-113, -118), b1 = find(-70, 262), hi = b1 + 150;
    const brk = c1 + 120, holes_ = c1 + 330, creekView = b1 + 150; // a short leg: the old market, the docks, the bridge
    return {
      circles: [c1, c2], bridges: [[b0, b1]], width: [[0, 7], [c2 + 90, 7], [c2 + 190, 8], [b0, 8], [b1, 8], [hi, 8.8]],
      level: [[0, 4.4], [b0 - 190, 4.4], [b0 - 10, 10], [b1 + 10, 10], [b1 + 220, 6.2], [L, 7]],
      base: (x, z) => { const u = inland(x, z), north = smooth(120, 420, z + .2 * x), c = creek(x, z), far = smooth(330, 900, u), low = smooth(-360, -1000, u); let h = 4.1 + .25 * noise(x / 60, z / 60); h += north * (1.2 + 1.6 * noise(x / 90, z / 90) + far * (46 + 190 * ridge(x, z, 520) + 18 * fbm(x / 60, z / 60, 2)) + low * (6 + 40 * ridge(x, z, 480))); return lerp(-3.4, h, smooth(-26, 22, c + 10 * noise(x / 40, z / 40))); },
      city: (s) => s < c2 + 120 ? 1 : s < b0 - 250 ? .55 : 0, divided: (s) => s > c2 + 130 && s < L,
      built: (x, z, r) => z < -140 && creek(x, z) > 60 ? 1 : creek(x, z) > 120 && Math.abs(inland(x, z)) < 360 && r < .30, skyline: 190,
      stations: [{ s: A - 4, side: 1, name: 'SAGAR STORES', brand: 'SAGAR FUELS', ad: ['THE TRIP WE', 'ALWAYS WANTED'] }, { s: creekView, side: -1, name: 'CREEK VIEW', title: 'The creek at dawn', view: true }, { s: B - 40, side: 1, name: 'HIGHWAY STORE', brand: 'SAGAR FUELS', ad: ['TEA. FUEL.', 'ONE MORE SONG.'] }],
      next: 'mumbai2', works: [], pits: [c1 + 560], stops: [A + 170, c1 - 130, c1 + 140, c2 - 170],
      sections: [
        { name: 'Speed Breakers', hint: 'Ease off before each one', a: brk, b: brk + 68, v: 6.5, f: (u) => { let y = 0; for (const b of breakers) { const d = Math.abs(u - b); if (d < 1.1) y = .13 * Math.cos(Math.PI / 2 * d / 1.1) ** 2; } return y; } },
        { name: 'Clock Tower Circle', hint: 'Keep left round the island', a: c1 - 36, b: c1 + 36, v: 8 },
        { name: 'Monsoon Damage', hint: 'The rain got here first', a: holes_, b: holes_ + 90, v: 8, f: potholes, broken: .5 },
        { name: 'Dockyard Circle', hint: 'Straight on for the bridge', a: c2 - 36, b: c2 + 36, v: 8 },
        { name: 'Creek Bridge', hint: 'Out of the city at last', a: b0, b: b1, v: 22, sign: false },
        { name: 'The Creek at Dawn', hint: 'Pull in on the right. Stop a while', a: creekView - 70, b: creekView - 20, v: 12, sign: false },
        { name: 'Fuel Stop', hint: 'Pull in on the left', a: B - 73, b: B - 7, v: 10, sign: false },
      ].sort((p, q) => p.a - q.a),
      gantries: [[c2 + 260, ['PUNE  EXPRESSWAY', 'Lonavala, the long way']], [b0 - 120, ['VIEWPOINT 300 m', 'After the bridge, on the right']], [b1 + 330, ['MUMBAI', 'Creek bridge'], -1]],
      ads: [[A + 330, -1, ['CALL YOUR', 'FRIENDS BACK'], '#b8342a'], [c1 + 210, 1, ['HORN OK PLEASE', 'but not at 6 am'], '#1f5f95'], [c2 + 210, -1, ['LONG OVERDUE?', 'GO THIS WEEKEND'], '#23262a'], [b1 + 260, 1, ['ONE MORE CHAI?', 'Fuel stop ahead'], '#c9572a']],
      place: (s) => s < c1 - 60 ? 'Mumbai' : s < c1 + 60 ? 'Clock Tower Circle' : s < c2 - 60 ? 'Old market road' : s < c2 + 60 ? 'Dockyard Circle' : s < b0 ? 'Dock road' : s < b1 ? 'Creek Bridge' : s < creekView + 60 ? 'The creek' : 'Fuel stop ahead',
      pace: (s) => s < c2 + 100 ? .86 : s < b0 ? 1.15 : 1.7, mix: ['auto', 'cab', 'car', 'auto', 'bus', 'cab', 'auto', 'car', 'lorry', 'cab', 'car', 'bus'],
      more({ beside, build, on, R, land, near, put, over }) { // warehouses along the highway, palms by the creek
        for (let s = c2 + 170; s < b0 - 230; s += 46) for (const d of [1, -1]) if (R() < .8) { const p = on(s, d * (on(s).w + 12)); build('Godown', p.x, p.z, Math.atan2(-p.tz * d, p.tx * d), { c: ['#d7d2c2', '#b9c6c9', '#d8c3a0'][R() * 3 | 0] }); }
        for (let s = hi + 120; s < L - 60; s += 88) for (const d of [1, -1]) if (R() < .45 && Math.abs(s - B + 40) > 80 && Math.abs(s - creekView) > 80) { const p = on(s, d * (on(s).w + 22 + 18 * R())); build('Godown', p.x, p.z, Math.atan2(-p.tz * d, p.tx * d), { c: ['#d7d2c2', '#b9c6c9', '#d8c3a0'][R() * 3 | 0] }); }
        for (let i = 0; i < 620; i++) { const s = R() * L, d = R() < .5 ? 1 : -1, open = s > b0 - 240, l = on(s).w + 6 + 60 * R() ** 1.3; if (!open && R() < .85) continue; const p = on(s, d * l), y = land(p.x, p.z); if (y < 1.2 || over(s, -6) || (Math.abs(s - B + 40) < 46 && d > 0) || (Math.abs(s - creekView) < 46 && d < 0)) continue; const q = [[p.x - 2, p.z - 2], [p.x + 2, p.z - 2], [p.x + 2, p.z + 2], [p.x - 2, p.z + 2]]; void q; if (near(p.x, p.z).d < on(s).w + 5) continue; put(R() < .34 ? 'PalmTree' : R() < .6 ? 'BroadA' : 'BroadB', p.x, p.z, { y: y - .1, s: .7 + .5 * R() }); }
        for (let i = 0; i < 700; i++) { const s = b0 - 260 + R() * (L - b0 + 240), d = R() < .5 ? 1 : -1, p = on(s, d * (on(s).w + 3.4 + 22 * R())), y = land(p.x, p.z); if (y < .6 || over(s, -2) || (Math.abs(s - B + 40) < 46 && d > 0) || (Math.abs(s - creekView) < 46 && d < 0)) continue; put(R() < .5 ? 'BushA' : 'BushB', p.x, p.z, { y: y - .05, s: .6 + .8 * R() }); }
      },
    };
  },
  water: { x: 0, z: 78, s: 4096, n: 384 }, wet: (p) => Math.abs(p.z - 78) < 620,
  grass: { along: 24, n: 230000, ok: (x, z, y) => z > 250 && y > 2 },
  paint: { town: (x, z) => z < -60 ? 1 : .0, silt: (x, z) => creek(x, z) },
});

// ---------------------------------------------------------------- leg 2: the fast road to the hills, over the river, to the food mall
// the road's line, for shaping the land far from it: how far a point is from the line and how far along it lies, 0..1
const line = (P) => { const seg = []; let t = 0; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], l = Math.hypot(bx - ax, bz - az); seg.push({ ax, az, dx: bx - ax, dz: bz - az, l, t }); t += l; }
  return (x, z) => { let best = 1e18, at = 0; for (const g of seg) { const k = clamp(((x - g.ax) * g.dx + (z - g.az) * g.dz) / (g.l * g.l)), ex = g.ax + g.dx * k - x, ez = g.az + g.dz * k - z, d = ex * ex + ez * ez; if (d < best) { best = d; at = g.t + k * g.l; } } return [Math.sqrt(best), at / t]; }; };
const roll = (x, z, d) => smooth(26, 150, d + 14 * noise(x / 70, z / 70)) * (5 + 24 * ridge(x + 90, z - 40, 230) + 8 * fbm(x / 55, z / 55, 3)); // low rolling hills close to the road, so the land is never one flat sheet out to the mountains
const curve = (K, s) => { if (s <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (s < K[i][0]) return lerp(K[i - 1][1], K[i][1], smooth(K[i - 1][0], K[i][0], s)); return K.at(-1)[1]; };
const PATH2 = [[-210, -900], [-110, -650], [-25, -420], [0, -250], [0, 0], [12, 80], [55, 150], [130, 200], [220, 225], [300, 260], [360, 330], [385, 420], [370, 510], [310, 590], [220, 640], [120, 680], [45, 730], [8, 800], [0, 880], [0, 1000], [-20, 1200], [-80, 1400], [-180, 1600], [-300, 1780], [-420, 1950]];
const near2 = line(PATH2), river = (x, z) => z - 1250 - 20 * Math.sin(x / 150) - 12 * Math.sin(x / 47); // the Patalganga, running east to west across the road
const VILLAGE = [300, 262];
const bump = (u) => { let y = 0; for (const b of breakers) { const d = Math.abs(u - b); if (d < 1.1) y = .13 * Math.cos(Math.PI / 2 * d / 1.1) ** 2; } return y; };
const hills = () => leg({
  id: 'mumbai2', title: TITLE, trip: 'mumbai', number: 2, seed: 23, togo: WHOLE - DONE[1], done: DONE[1], ...sky, hour: 9.4,
  lede: 'Leg 2: an oil tanker blocks the highway. Down through the village and the jungle, then over the river.',
  path: PATH2,
  plan({ A, B, L, find }) {
    const E = find(0, 0), R = find(0, 880), r = find(-35, 1245), b0 = r - 150, b1 = r + 150; // where the track leaves the highway and comes back; the river bridge
    const level = [[0, 9], [A + 100, 9], [E - 250, 17], [E + 40, 17], [E + 330, 6], [E + 700, 6], [R - 80, 17], [R + 60, 17], [b0 - 10, 12], [b1 + 10, 12], [B - 120, 18], [L, 18]];
    const V = [E + 340, E + 640], J = [E + 660, R - 120]; // the village, the jungle
    return {
      width: [[0, 8.8], [E - 10, 8.8], [E + 80, 4.4], [R - 80, 4.4], [R + 10, 8.8], [L, 8.8]], level, bridges: [[b0, b1]], single: (s) => smooth(E - 30, E + 70, s) * (1 - smooth(R - 70, R + 30, s)), narrow: E, widen: R,
      spur: { s: E, to: R }, // the highway, shut where the tanker lies
      base: (x, z) => { const [d, t] = near2(x, z), s = t * L, far = smooth(160, 800, d), rv = Math.abs(river(x, z));
        const h = curve(level, s) - .4 + 1.6 * noise(x / 80, z / 80) + roll(x, z, d) + far * (40 + 230 * ridge(x, z, 520) + 20 * fbm(x / 70, z / 70, 2)); return lerp(-3, h, smooth(36, 170, rv + 12 * noise(x / 50, z / 50))); },
      divided: (s) => s < E || s > R, next: 'mumbai3',
      stations: [{ s: A - 4, side: 1, name: 'HIGHWAY STORE', brand: 'SAGAR FUELS', ad: ['TEA. FUEL.', 'ONE MORE SONG.'] }, { s: (b1 + B) / 2 - 60, side: -1, name: 'RIVER VIEW', title: 'The Patalganga', view: true }, { s: B - 40, side: 1, name: 'FOOD MALL', brand: 'SAGAR FUELS', ad: ['MISAL. CHAI.', 'MORE CHAI.'] }],
      sections: [{ name: 'Speed Breakers', hint: 'Ease off before each one', a: A + 120, b: A + 188, v: 6.5, f: bump },
        { name: 'Broken Road', hint: 'Slow down, the tarmac is gone', a: A + 260, b: A + 360, v: 7, f: rubble, broken: 1 },
        { name: 'Tanker Down', hint: 'Oil on the road. Take the village track', a: E - 150, b: E - 70, v: 9, sign: false },
        { name: 'Down to the Village', hint: 'Off the tarmac. Take it slow', a: E + 90, b: V[0] - 10, v: 7.5, f: (u, l) => rubble(u, l) * .45, broken: 1 },
        { name: 'Village', hint: 'Children and chickens. Walking pace', a: V[0], b: V[0] + 68, v: 5.5, f: bump, broken: 1 },
        { name: 'Village Lane', hint: 'Mind the carts', a: V[0] + 72, b: V[1], v: 6.5, f: (u, l) => potholes(u, l) * .7, broken: 1 },
        { name: 'Into the Jungle', hint: 'Mud and roots. Keep it rolling', a: J[0], b: J[0] + 330, v: 7, f: ruts, broken: 1 },
        { name: 'Back Up to the Highway', hint: 'Low gear for the climb', a: J[0] + 340, b: R - 40, v: 7, f: (u, l) => rubble(u, l) * .5, broken: 1 },
        { name: 'Highway Again', hint: 'Back on the tarmac', a: R + 60, b: R + 120, v: 20, sign: false },
        { name: 'Patalganga Bridge', hint: 'The river is full after the rain', a: b0, b: b1, v: 20, sign: false },
        { name: 'Food Mall', hint: 'Pull in on the left', a: B - 73, b: B - 7, v: 10, sign: false }].sort((p, q) => p.a - q.a),
      gantries: [[E - 520, ['ACCIDENT AHEAD', 'Oil tanker on its side']], [E - 230, ['ROAD CLOSED', 'Village track on the right']], [R + 260, ['PATALGANGA', 'River bridge ahead']]],
      ads: [[A + 60, 1, ['ALMOST', 'OUT OF OFFICE'], '#1f5f95'], [b1 + 60, 1, ['MISAL PAV', 'Food mall ahead'], '#c9572a']],
      place: (s) => s < A + 60 ? 'Fuel stop' : s < E - 40 ? 'Pune expressway' : s < V[0] - 20 ? 'Village track' : s < V[1] + 20 ? 'Village' : s < R - 60 ? 'Jungle' : s < b0 ? 'Pune expressway' : s < b1 + 60 ? 'Patalganga' : 'Food mall ahead',
      pace: (s) => s > E && s < R ? .75 : 1.6, mix: ['car', 'bus', 'car', 'lorry', 'taxi', 'car', 'auto', 'car', 'cab'], attract: E - 120,
      more({ on, R: rnd, land, near, put, build, beside, over, spur }) {
        const S = spur, at = (u, l) => { const q = S.at(u, l); return [q.x, q.z]; }, face = Math.atan2(S.tx, S.tz), y = S.y, R_ = rnd;
        for (const [u0, turn] of [[S.from + 3, 0], [S.len - 3, Math.PI]]) { for (let l = -S.w + .7; l < S.w; l += 1.55) { const [x, z] = at(u0, l); put('Barricade', x, z, { y, ry: face + Math.PI / 2 + turn + (R_() - .5) * .15 }); } const [x, z] = at(u0 + (turn ? 1.5 : -1.5), (turn ? 1 : -1) * (S.w + 1.2)); put('Sign', x, z, { y, ry: face + Math.PI + turn, name: 'Road closed' }); } // shut at both ends
        const mid = (S.from + S.len) / 2; for (let u = S.from + 12; u < S.len - 14; u += 3) if (Math.abs(u - mid) > 16) { const [x, z] = at(u, 0); put('Jersey', x, z, { y, ry: face }); }
        for (const [t, u, l, r, rz] of [['Tanker', 0, .5, .55, 1.48], ['PCar', -22, 4.2, 2.6, 0], ['Barricade', -14, -5.5, .4, 1.4], ['Barricade', 15, 6.4, 1.2, 0], ['Barricade', 18, -6, .2, 0], ['RockB', 9, -6.4, 0, 0]]) { const [x, z] = at(mid + u, l); put(t, x, z, { y: y + (t === 'Tanker' ? 1.3 : rz ? .6 : .02), ry: face + r, rz, c: '#9a2d24', s: t === 'RockB' ? .7 : 1 }); } // the tanker on its side, across both lanes
        // the village: houses close to the lane, stalls, carts, parked rickshaws
        for (let s = V[0] + 8; s < V[1]; s += 24) for (const d of [1, -1]) if (R_() < .8) { const p = on(s, d * (on(s).w + 7 + 4 * R_())); build('ChawlC', p.x, p.z, Math.atan2(-p.tz * d, p.tx * d), { c: ['#d7d2c2', '#c9b79a', '#e2c79a', '#b9c6c9', '#d9a08a'][R_() * 5 | 0], gap: .1 }); }
        for (const [k, t] of [[.15, 'StallA'], [.4, 'StallB'], [.62, 'StallA'], [.85, 'Shelter']]) { const s = lerp(V[0], V[1], k), d = k > .5 ? -1 : 1; beside(t, s, d * (on(s).w + 2.6), { y: on(s).y + .02 }); }
        for (const k of [.25, .5, .75]) { const s = lerp(V[0], V[1], k), d = k === .5 ? -1 : 1; beside('Cart', s, d * (on(s).w + 1.3), { along: true, turn: d > 0 ? 0 : Math.PI, y: on(s).y + .02 }); }
        for (const k of [.32, .7]) { const s = lerp(V[0], V[1], k); beside('PAuto', s, (on(s).w + 1.6), { along: true, y: on(s).y + .02, c: '#e2b21c' }); }
        // the jungle: trees right up to the track, close enough to roof it over
        for (let i = 0; i < 1500; i++) { const s = J[0] - 40 + R_() * (J[1] - J[0] + 80), d = R_() < .5 ? 1 : -1, l = on(s).w + 2.4 + 46 * R_() ** 1.6, p = on(s, d * l), n = near(p.x, p.z), y_ = land(p.x, p.z); if (n && n.d < on(n.s).w + 2.2) continue; const [u, sl] = S.local(p.x, p.z); if (u > S.from - 30 && u < S.len + 30 && Math.abs(sl) < S.w + 10) continue; put(R_() < .1 ? 'PalmTree' : R_() < .55 ? 'BroadA' : 'BroadB', p.x, p.z, { y: y_ - .1, s: .9 + .7 * R_() }); }
        for (let i = 0; i < 900; i++) { const s = J[0] + R_() * (J[1] - J[0]), d = R_() < .5 ? 1 : -1, p = on(s, d * (on(s).w + 1.4 + 14 * R_())), n = near(p.x, p.z); if (n && n.d < on(n.s).w + 1.2) continue; put(R_() < .5 ? 'BushA' : 'BushB', p.x, p.z, { y: land(p.x, p.z) - .05, s: .8 + .9 * R_() }); }
        // everywhere else: open country
        const clear = (s, d) => ([A, B - 40].some((q) => Math.abs(s - q) < 46) && d > 0) || (Math.abs(s - (b1 + B) / 2 + 60) < 46 && d < 0);
        for (let i = 0; i < 1300; i++) { const s = R_() * L, d = R_() < .5 ? 1 : -1, l = on(s).w + 7 + 110 * R_() ** 1.3, p = on(s, d * l), n = near(p.x, p.z), y_ = land(p.x, p.z); if ((n && n.d < on(n.s).w + 6) || (clear(s, d) && l < 64) || y_ < 1 || over(s, -6) || (s > V[0] - 30 && s < V[1] + 30 && l < 40)) continue; const [u, sl] = S.local(p.x, p.z); if (u > S.from - 30 && u < S.len + 30 && Math.abs(sl) < S.w + 12) continue; put(R_() < .12 ? 'PalmTree' : R_() < .6 ? 'BroadA' : 'BroadB', p.x, p.z, { y: y_ - .1, s: .7 + .6 * R_() }); }
        for (let i = 0; i < 900; i++) { const s = R_() * L, d = R_() < .5 ? 1 : -1, p = on(s, d * (on(s).w + 3.4 + 26 * R_())), y_ = land(p.x, p.z); if (clear(s, d) || y_ < .6 || over(s, -2)) continue; const [u, sl] = S.local(p.x, p.z); if (u > S.from - 30 && u < S.len + 30 && Math.abs(sl) < S.w + 6) continue; put(R_() < .5 ? 'BushA' : 'BushB', p.x, p.z, { y: y_ - .05, s: .6 + .8 * R_() }); }
      },
    };
  },
  water: { x: 0, z: 0, s: 4096, n: 384 }, wet: (p) => Math.abs(river(p.x, p.z)) < 520,
  grass: { along: 34, n: 300000, ok: (x, z, y) => y > 1 },
  paint: { town: (x, z) => smooth(130, 70, Math.hypot(x - VILLAGE[0], z - VILLAGE[1])) * .75, silt: (x, z) => Math.abs(river(x, z)) - 40 },
});

// ---------------------------------------------------------------- leg 3: two tunnels, the rain, the crash that shuts the expressway, the old road to Khopoli
const PATH3 = [[-1800, -1760], [-1610, -1520], [-1420, -1270], [-1180, -1060], [-930, -860], [-680, -660], [-430, -430], [-180, -210], [70, 0], [300, 230], [490, 470], [640, 730], [760, 980], [700, 1170], [760, 1380], [820, 1560], [1000, 1640], [1180, 1560], [1380, 1520], [1560, 1640], [1700, 1820], [1880, 1900]];
const near3 = line(PATH3);
const ghats = () => leg({
  id: 'mumbai3', title: TITLE, trip: 'mumbai', number: 3, seed: 37, togo: WHOLE - DONE[2], done: DONE[2], ...sky, hour: 13.2,
  lede: 'Leg 3: two tunnels, the rain, and the old road when the expressway shuts.',
  path: PATH3,
  plan({ A, B, L, find }) {
    const J = find(760, 980), T1 = [A + 700, A + 960], T2 = [A + 1900, A + 2320]; // where the trip leaves the expressway; the tunnels
    const level = [[0, 31], [A + 200, 32], [T1[0] - 150, 42], [T1[1] + 100, 46], [T2[0] - 150, 52], [T2[1] + 150, 56], [J - 90, 60], [J + 130, 60], [J + 700, 66], [B, 70], [L, 70]];
    const hill = (s) => [T1, T2].reduce((m, [a, b]) => Math.max(m, smooth(a - 110, a + 12, s) * (1 - smooth(b - 12, b + 110, s))), 0); // a ridge over each tunnel
    return {
      width: [[0, 8.8], [J - 10, 8.8], [J + 80, 4], [L, 4]], level, tunnels: [T1, T2], single: (s) => smooth(J - 30, J + 70, s), narrow: J,
      spur: { s: J, len: 210 },
      base: (x, z) => { const [d, t] = near3(x, z), s = t * L, far = smooth(120, 800, d), side = x - z > 0 ? 1.35 : .8, ghat = 1 + .9 * smooth(.5, 1, t);
        return curve(level, s) - .4 + 1.6 * noise(x / 80, z / 80) + roll(x, z, d) + 34 * hill(s) * (1 - smooth(260, 700, d)) * (.85 + .3 * noise(x / 60, z / 60)) + far * ghat * side * (50 + 260 * ridge(x, z, 480) + 24 * fbm(x / 70, z / 70, 2)); },
      divided: (s) => s < J, next: 'mumbai4',
      stations: [{ s: A - 4, side: 1, name: 'FOOD MALL', brand: 'SAGAR FUELS', ad: ['MISAL. CHAI.', 'MORE CHAI.'] }, { s: B - 40, side: 1, name: 'KHOPOLI STORES', brand: 'SAGAR FUELS', ad: ['HOT BHUTTA', 'IN THE RAIN'] }],
      sections: [{ name: 'Bhatan Tunnel', hint: 'Lights on', a: T1[0], b: T1[1], v: 20, sign: false },
        { name: 'Here Comes the Rain', hint: 'Ease off, the road is wet', a: A + 1250, b: A + 1330, v: 18, sign: false },
        { name: 'Khandala Tunnel', hint: 'Keep your lane', a: T2[0], b: T2[1], v: 20, sign: false },
        { name: 'Expressway Closed', hint: 'A crash ahead. Keep left for the old road', a: J - 120, b: J + 40, v: 9, sign: false },
        { name: 'Old Ghat Road', hint: 'One lane each way. Mind the oncoming trucks', a: J + 120, b: J + 200, v: 11 },
        { name: 'Khopoli Stores', hint: 'Pull in on the left', a: B - 73, b: B - 7, v: 10, sign: false }].sort((p, q) => p.a - q.a),
      gantries: [[A + 230, ['LONAVALA', 'Tunnels ahead, lights on']], [T2[0] - 260, ['KHANDALA TUNNEL', 'Keep your lane']], [J - 560, ['ACCIDENT AHEAD', 'Expressway closed']], [J - 190, ['ROAD CLOSED', 'Keep left for the old road']]],
      ads: [[A + 520, -1, ['CHIKKI', 'Two more stops'], '#7a3b2a'], [T1[1] + 380, 1, ['WIPERS ON?', 'Monsoon is here'], '#1f5f95'], [J + 900, -1, ['BHUTTA', 'Hot, with lime'], '#c9572a']],
      place: (s) => s < A + 60 ? 'Food mall' : s > T1[0] && s < T1[1] ? 'Bhatan Tunnel' : s > T2[0] && s < T2[1] ? 'Khandala Tunnel' : s < J - 300 ? 'Pune expressway' : s < J + 60 ? 'Expressway closed' : s > B - 600 ? 'Khopoli' : 'Old ghat road',
      pace: (s) => s < J ? 1.75 : 1.05, mix: ['car', 'lorry', 'car', 'bus', 'taxi', 'car', 'lorry', 'car', 'bus', 'auto', 'taxi', 'cab'], attract: A + 300,
      rain: (s) => .35 * smooth(A + 950, A + 1250, s) + .65 * smooth(A + 2500, A + 3100, s),
      more({ on, R, land, near, put, build, over, spur, cave, beside }) {
        const S = spur, at = (u, l) => { const q = S.at(u, l); return [q.x, q.z]; }, face = Math.atan2(S.tx, S.tz), y = S.y;
        for (let l = -S.w + .7; l < S.w; l += 1.55) { const [x, z] = at(S.from + 3, l); put('Barricade', x, z, { y, ry: face + Math.PI / 2 + (R() - .5) * .15 }); } // shut
        { const [x, z] = at(S.from + 1.5, -S.w - 1.2); put('Sign', x, z, { y, ry: face + Math.PI, name: 'Road closed' }); }
        for (let u = S.from + 12; u < S.len - 2; u += 3) { const [x, z] = at(u, 0); put('Jersey', x, z, { y, ry: face }); }
        for (const [t, u, l, r, rz] of [['PCar', 62, 3.2, .9, 1.45], ['PCab', 70, -2.4, -.6, 0], ['PAuto', 66, 5.6, 2.2, -1.5], ['PCar', 84, 1.4, 2.9, 0], ['RockB', 58, -5, 0, 0], ['Barricade', 54, 6.8, .4, 1.4], ['Barricade', 78, -6, 1.2, 0]]) { const [x, z] = at(S.from + u, l); put(t, x, z, { y: y + (rz ? .6 : .02), ry: face + r, rz, c: '#9a2d24', s: t === 'RockB' ? .9 : 1 }); } // the crash
        for (const [s, d] of [[A + 300, -1], [J + 500, 1], [B - 220, -1], [B - 300, 1], [B - 150, 1]]) { const p = on(s, d * (on(s).w + 18)); build(s > J ? 'ChawlC' : 'Godown', p.x, p.z, Math.atan2(-p.tz * d, p.tx * d), { c: ['#d7d2c2', '#c9b79a', '#b9c6c9'][R() * 3 | 0] }); } // sheds, then Khopoli's first houses
        const clear = (s, d) => [A, B - 40].some((q) => Math.abs(s - q) < 46) && d > 0;
        for (let i = 0; i < 1700; i++) { const s = R() * L, d = R() < .5 ? 1 : -1, l = on(s).w + 7 + 110 * R() ** 1.3, p = on(s, d * l), n = near(p.x, p.z), y_ = land(p.x, p.z); if ((n && n.d < on(s).w + 6) || (clear(s, d) && l < 64) || y_ < 1 || over(s, -6)) continue; const [u, sl] = S.local(p.x, p.z); if (u > S.from - 30 && u < S.len + 40 && Math.abs(sl) < S.w + 12) continue; put(R() < .08 ? 'PalmTree' : R() < .6 ? 'BroadA' : 'BroadB', p.x, p.z, { y: y_ - .1, s: .7 + .6 * R() }); }
        for (let i = 0; i < 1200; i++) { const s = R() * L, d = R() < .5 ? 1 : -1, p = on(s, d * (on(s).w + 3.4 + 26 * R())), y_ = land(p.x, p.z); if (clear(s, d) || y_ < .6 || over(s, -2) || cave(s, 30)) continue; const [u, sl] = S.local(p.x, p.z); if (u > S.from - 30 && u < S.len + 40 && Math.abs(sl) < S.w + 6) continue; put(R() < .5 ? 'BushA' : 'BushB', p.x, p.z, { y: y_ - .05, s: .6 + .8 * R() }); }
      },
    };
  },
  water: { x: 0, z: 0, s: 64, n: 4 }, wet: () => false,
  grass: { along: 34, n: 300000, ok: (x, z, y) => y > 1 },
  paint: { town: () => 0, silt: () => 999 },
});

// ---------------------------------------------------------------- leg 4: the ghat. Five stretches across the hillside, four hairpins, mud, then the clouds and Lonavala
const GHAT = (() => { // the road, with how high it should be at each point
  const R = 55, X = 250, Z0 = -900, DZ = 2 * R, P = [], up = [], pin = []; let y = 70, at = null;
  const go = (x, z, grade) => { if (at) y += Math.hypot(x - at[0], z - at[1]) * grade; at = [x, z]; P.push([x, z]); up.push(y); };
  for (const [x, z] of [[-1150, -1560], [-950, -1330], [-720, -1140], [-470, -990], [-310, -908]]) go(x, z, .0035);
  for (let k = 0; k < 5; k++) { const d = k % 2 ? -1 : 1, z = Z0 + k * DZ; for (let i = 0; i <= 4; i++) go(-d * X + d * 2 * X * i / 4, z, i ? .042 : .02);
    if (k < 4) { const cx = d * X, cz = z + R, a0 = P.length; for (let a = 1; a < 12; a++) { const t = -Math.PI / 2 + Math.PI * a / 12; go(cx + d * R * Math.cos(t), cz + R * Math.sin(t), .07); } pin.push([P[a0], P.at(-1)]); } }
  const [lx, lz] = at; for (const [dx, dz, g] of [[90, 40, .03], [170, 140, .025], [220, 300, .02], [300, 470, .012], [420, 640, .005], [600, 780, 0]]) go(lx + dx, lz + dz, g);
  return { P, up, pin, face: (z) => 95.5 + 33 * clamp((z - Z0) / DZ, 0, 4) };
})();
const near4 = line(GHAT.P), ruts = (u, l) => -.075 * Math.exp(-((Math.abs(l) - 2.1) ** 2) / .18) * (.7 + .3 * noise(u / 3, l)) + .05 * fbm(u / 2.2, l / 1.4, 2); // mud: two deep wheel tracks and lumps between
const climb = () => leg({
  id: 'mumbai4', title: TITLE, trip: 'mumbai', number: 4, seed: 41, togo: WHOLE - DONE[3], done: DONE[3], ...sky, hour: 15.6,
  lede: 'Leg 4: the ghat. Hairpins, mud and the clouds, up to Lonavala.',
  path: GHAT.P,
  plan({ A, B, L, find }) {
    const level = GHAT.P.map((p, i) => [find(...p), GHAT.up[i]]).sort((a, b) => a[0] - b[0]), pins = GHAT.pin.map(([a, b]) => [find(...a), find(...b)]), foot = pins[0][0] - 520, top = pins.at(-1)[1] + 500;
    return {
      width: [[0, 4.2]], level, single: () => 1, divided: () => false, next: 'mumbai5',
      base: (x, z) => { const [d, t] = near4(x, z), side = smooth(380, 900, Math.abs(x)) * (60 + 200 * ridge(x, z, 420)), valley = 72 + 22 * smooth(-1700, -900, z);
        const h = z < -900 ? valley : z < -460 ? GHAT.face(z) : 227.5 + 16 * smooth(-460, 400, z); return h + 2.2 * noise(x / 60, z / 60) + 4 * fbm(x / 40, z / 40, 2) * smooth(20, 80, d) + side * smooth(60, 300, d) + smooth(500, 1200, d) * 140 * ridge(x + 300, z, 500); },
      stations: [{ s: A - 4, side: 1, name: 'KHOPOLI STORES', brand: 'SAGAR FUELS', ad: ['HOT BHUTTA', 'IN THE RAIN'] }, { s: B - 40, side: 1, name: 'CHIKKI CORNER', brand: 'SAGAR FUELS', ad: ['CHIKKI. FUDGE.', 'ONE MORE STOP'] }],
      sections: [{ name: 'Khandala Ghat', hint: 'Low gear. No overtaking', a: foot, b: foot + 70, v: 12 },
        ...pins.map(([a, b], i) => ({ name: `Hairpin ${i + 1}`, hint: ['Slow in, look through the bend', 'Lorries swing wide here', 'Steeper than it looks', 'Last one. Nearly at the top'][i], a, b, v: 6.5, sign: false })),
        { name: 'Mud Slide', hint: 'The hill came down on the road', a: (pins[1][1] + pins[2][0]) / 2 - 60, b: (pins[1][1] + pins[2][0]) / 2 + 60, v: 6, f: ruts, broken: 1 },
        { name: 'Into the Clouds', hint: 'Lights on. Keep to your side', a: pins[2][1] + 120, b: pins[2][1] + 200, v: 9, sign: false },
        { name: 'Amrutanjan Point', hint: 'Look back at the valley', a: top - 140, b: top - 60, v: 10 },
        { name: 'Chikki Corner', hint: 'Pull in on the left', a: B - 73, b: B - 7, v: 10, sign: false }].sort((p, q) => p.a - q.a),
      gantries: [], ads: [[A + 260, -1, ['KHANDALA GHAT', 'Low gear, both hands'], '#12633f'], [top + 120, 1, ['LONAVALA', 'Welcome. Mind the monkeys'], '#7a3b2a'], [B - 420, -1, ['CHIKKI', 'Since forever'], '#c9572a']],
      place: (s) => s < A + 60 ? 'Khopoli' : s < foot ? 'Old Mumbai road' : s < top ? 'Khandala ghat' : s > B - 600 ? 'Lonavala' : 'Khandala',
      pace: () => .9, mix: ['lorry', 'car', 'bus', 'car', 'taxi', 'lorry', 'car', 'auto'], attract: A + 300,
      rain: (s) => .25 + .25 * smooth(foot, top, s), mist: (s) => .15 + .7 * smooth(pins[1][1], pins[2][1] + 200, s) * (1 - .55 * smooth(top - 100, top + 400, s)),
      more({ on, R, land, near, put, build, over, beside }) {
        const bend = (s) => pins.some(([a, b]) => s > a - 15 && s < b + 15);
        for (let s = foot - 100; s < top + 200; s += 10) for (const d of [1, -1]) { const p = on(s), q = on(s, d * (p.w + 20)), down = (q.z - p.z) / 20; // the hill rises to the north
          if (down < -.3 || (bend(s) && d * ((q.x - p.x) * p.tz - (q.z - p.z) * p.tx) > 0 && Math.abs(q.x) > Math.abs(p.x))) { const r = on(s, d * (p.w + 1.35)); put('Rail', r.x, r.z, { ry: p.h, y: p.y }); } // a crash barrier above the drop and round the outside of each hairpin
          else if (down > .3 && R() < .35) { const r = on(s, d * (p.w + 3.5 + 3 * R())); put(['RockA', 'RockB', 'RockC'][R() * 3 | 0], r.x, r.z, { y: land(r.x, r.z) - .3, s: .6 + .7 * R(), ry: R() * 6 }); } } // the cut face: fallen rock
        for (const [s, d] of [[B - 160, 1], [B - 230, -1], [B - 300, 1], [B - 120, -1], [A + 130, -1]]) { const p = on(s, d * (on(s).w + 14)); build('ChawlC', p.x, p.z, Math.atan2(-p.tz * d, p.tx * d), { c: ['#d7d2c2', '#c9b79a', '#e2c79a'][R() * 3 | 0] }); }
        for (const s of [B - 200, B - 260]) beside('StallA', s, -(on(s).w + 3), { y: on(s).y + .02 });
        const clear = (s, d) => [A, B - 40].some((q) => Math.abs(s - q) < 46) && d > 0;
        for (let i = 0; i < 2600; i++) { const s = R() * L, d = R() < .5 ? 1 : -1, l = on(s).w + 6 + 120 * R() ** 1.3, p = on(s, d * l), n = near(p.x, p.z), y_ = land(p.x, p.z); if ((n && n.d < on(n.s).w + 5) || (clear(s, d) && l < 64) || y_ < 1) continue; put(R() < .06 ? 'PalmTree' : R() < .6 ? 'BroadA' : 'BroadB', p.x, p.z, { y: y_ - .1, s: .7 + .6 * R() }); }
        for (let i = 0; i < 1400; i++) { const s = R() * L, d = R() < .5 ? 1 : -1, p = on(s, d * (on(s).w + 3 + 24 * R())), n = near(p.x, p.z), y_ = land(p.x, p.z); if (clear(s, d) || (n && n.d < on(n.s).w + 2.5)) continue; put(R() < .5 ? 'BushA' : 'BushB', p.x, p.z, { y: y_ - .05, s: .6 + .8 * R() }); }
      },
    };
  },
  water: { x: 0, z: 0, s: 64, n: 4 }, wet: () => false,
  grass: { along: 34, n: 300000, ok: (x, z, y) => y > 1 },
  paint: { town: () => 0, silt: () => 999 },
});

// ---------------------------------------------------------------- leg 5: out of Lonavala, across the water spilling over Bhushi Dam, along the edge, to the sunset from Tiger's Point
const PATH5 = [[300, -1100], [300, -1000], [300, -900], [292, -760], [270, -610], [240, -470], [205, -330], [185, -200], [170, -80], [140, 50], [90, 170], [30, 270], [-30, 380], [-70, 510], [-85, 650], [-80, 790], [-60, 920]];
const roadX = (z) => { const P = PATH5; if (z <= P[0][1]) return P[0][0]; for (let i = 1; i < P.length; i++) if (z <= P[i][1]) return lerp(P[i - 1][0], P[i][0], (z - P[i - 1][1]) / (P[i][1] - P[i - 1][1])); return P.at(-1)[0]; };
const LAKE = [40, -236], BHUSHI = (() => { const P = [], K = [[292, -178], [240, -190], [205, -197], [185, -201], [150, -207], [112, -216], [80, -226]]; for (let i = 1; i < K.length; i++) { const [a, b] = [K[i - 1], K[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5); for (let j = i > 1 ? 1 : 0; j <= n; j++) { const t = j / n; P.push([lerp(a[0], b[0], t) + 1.6 * noise(P.length / 9, 3), lerp(a[1], b[1], t) + 1.2 * noise(P.length / 7, 8)]); } } return [{ P, w: 11 }]; })();
const near5 = line(PATH5);
const points = () => leg({
  id: 'mumbai5', title: TITLE, trip: 'mumbai', number: 5, seed: 53, togo: WHOLE - DONE[4], done: DONE[4], ...sky, hour: 17.55, models: ['sahyadri'],
  air: [ /* the rain has just stopped: washed air, a deep sky, the sun low and gold over the valley, then a long red dusk */
    { zen: [.08, .20, .54], hor: [1.18, .62, .28], glow: [2.4, .92, .26], sun: [1, .60, .27], power: 9.6, fog: .00062, fall: .004, exp: .9, cloud: .44 },
    { zen: [.05, .07, .22], hor: [.86, .30, .22], glow: [1.9, .46, .15], sun: [1, .38, .16], power: 3.2, fog: .0016, fall: .008, exp: 1.2, cloud: .5 }, ...air.slice(2)],
  grade: { sat: 1.2, con: .16, lo: [.92, .99, 1.09], hi: [1.07, .99, .9] }, /* teal in the shade, gold in the light */ wild: true, also: { id: 'home1', label: 'Drive home to Mumbai' }, // the lookout at the end is wild ground with a campfire; from there, the shortcut home
  lede: 'Leg 5: Bhushi Dam, along the edge, and the sunset from Tiger\u2019s Point.',
  path: PATH5,
  plan({ A, B, L, find }) {
    const dam = find(185, -201), tiger = find(-30, 380), level = [[0, 22], [A + 150, 22], [dam - 40, 3], [dam + 40, 3], [dam + 400, 21], [B - 20, 40], [L, 40]]; // never below the water: the truck would wade
    return {
      width: [[0, 4.2], [A + 200, 4.2], [dam - 30, 5], [dam + 30, 5], [dam + 80, 4.2], [L, 4.2]], level, single: () => 1, divided: () => false, next: null, falls: BHUSHI,
      base: (x, z) => { const [d, t] = near5(x, z), y = curve(level, t * L), w = roadX(z) - x, edge = z > 150 ? 1 : smooth(-120, 150, z); // the valley is to the west; north of the dam it is a cliff
        let h = y - .6 + 1.4 * noise(x / 50, z / 50) + 2.5 * fbm(x / 30, z / 30, 2) * smooth(15, 60, d);
        h -= edge * (240 + 40 * fbm(x / 90, z / 90, 2)) * smooth(38, 70, w + 6 * noise(z / 40, 2)) + (1 - edge) * 36 * smooth(15, 220, w); // over the edge
        h += edge * smooth(500, 1100, w) * (30 + 50 * fbm(x / 160, z / 160, 2)); // low foothills on the valley floor; the mountains beyond are in backdrop.js
        h += smooth(25, 200, -w) * (14 + 60 * ridge(x, z, 300) + 10 * fbm(x / 50, z / 50, 2)); // hills to the east
        h += 16 * Math.exp(-((x - 270) ** 2 + ((z + 185) * 1.6) ** 2) / 4200) * smooth(12, 30, -w); // the dam's stepped rocks the water spills down
        const r = Math.hypot(x - LAKE[0], (z - LAKE[1]) * 1.25); return lerp(h, Math.min(h, -4 - 2 * noise(x / 30, z / 30)), smooth(95, 60, r)); }, // and the pool it fills, below the road
      stations: [{ s: A - 4, side: 1, name: 'CHIKKI CORNER', brand: 'SAGAR FUELS', ad: ['CHIKKI. FUDGE.', 'ONE MORE STOP'] }, { s: B - 40, side: -1, name: "TIGER'S POINT", title: "Tiger's Point", view: true }],
      sections: [{ name: 'Lonavala', hint: 'Slow through town', a: A + 40, b: A + 120, v: 8, sign: false },
        { name: 'Bhushi Dam', hint: 'Water over the road. Gently', a: dam - 45, b: dam + 45, v: 7 },
        { name: 'Along the Edge', hint: 'Mind the drop', a: tiger - 40, b: tiger + 40, v: 9 },
        { name: "Tiger's Point", hint: 'Pull in on the right. You made it', a: B - 73, b: B - 7, v: 8, sign: false }].sort((p, q) => p.a - q.a),
      gantries: [], ads: [[A + 230, -1, ['BHUSHI DAM', '1 km. Mind the water'], '#1f5f95'], [dam + 260, 1, ["TIGER'S POINT", 'Sunset, 1 km'], '#c9572a']],
      place: (s) => s < A + 260 ? 'Lonavala' : s < dam + 90 ? 'Bhushi Dam' : s < tiger + 120 ? 'Along the Edge' : "Tiger's Point",
      pace: () => .8, mix: ['car', 'taxi', 'car', 'auto', 'bus', 'car'], attract: dam - 120,
      rain: (s) => .06 * (1 - smooth(A + 200, dam, s)), mist: (s) => .12 * (1 - smooth(A, dam, s)) - .04 * smooth(B - 400, B - 60, s), // and clear air at the end, to see across the valley
      dusk: (s) => 17.55 + .8 * smooth(A, B, s), // the sun sets as you arrive, however long the day took
      more({ on, R, land, near, put, build, beside }) {
        const edge = (s) => on(s).z > 150; // the cliff side: a parapet all along
        for (let s = A + 300; s < B + 60; s += 10) { const p = on(s); if (edge(s) && !(s > B - 75 && s < B - 5)) { const r = on(s, -(p.w + 1.35)); put('Rail', r.x, r.z, { ry: p.h, y: p.y }); } }
        for (const f of BHUSHI) f.P.forEach((q, i) => { if (i % 3) return; for (const o of [-1, 1]) { const x = q[0] + (R() - .5) * 4, z = q[1] + o * (f.w / 2 + R() * 3), n = near(x, z); if (n && n.d < on(n.s).w + 2) continue; put(['RockA', 'RockB', 'RockC'][i % 3], x, z, { s: .5 + R() ** 2 * 2, ry: R() * 6, sink: .3 }); } }); // the rocks the water spills over
        for (const [s, d] of [[A + 70, 1], [A + 130, -1], [A + 200, 1], [A + 260, -1], [A + 160, 1]]) { const p = on(s, d * (on(s).w + 14)); build(['ChawlC', 'ChawlA', 'ChawlB'][R() * 3 | 0], p.x, p.z, Math.atan2(-p.tz * d, p.tx * d), {}); } // Lonavala
        for (const [s, l, t] of [[B - 60, 4, 'StallA'], [B - 22, 4, 'StallB'], [tiger, 3.4, 'StallA'], [dam + 30, 4.5, 'StallB'], [dam - 35, 4, 'StallA']]) beside(t, s, on(s).w + l, { y: on(s).y + .02 }); // bhutta and chai
        /* the little things that say where you are: milestones, painted kerbs at the dam and the bends, the corn men, a shrine under a banyan, and the monkeys */
        for (let s = A + 120; s < B - 90; s += 380) beside('Mile', s, on(s).w + 1.6, { y: land(on(s, on(s).w + 1.6).x, on(s, on(s).w + 1.6).z) });
        for (const [a, b] of [[dam - 70, dam + 70], [tiger - 60, tiger + 60]]) for (let s = a; s < b; s += 2) for (const d of [1, -1]) { if (d < 0 && edge(s)) continue; const p = on(s), r = on(s, d * (p.w + .25)); put('Kerb', r.x, r.z, { ry: p.h, y: p.y - .02 }); }
        for (const [s, l] of [[dam + 34, 7.2], [B - 64, 7.4], [tiger + 4, 6.4]]) beside('Bhutta', s, on(s).w + l, { y: on(s).y + .02, turn: .4 });
        { const s = dam + 150, l = on(s).w + 9, p = on(s, l); beside('Shrine', s, l, { y: land(p.x, p.z) - .05 }); const q = on(s - 6, l + 9); put('Banyan', q.x, q.z, { y: land(q.x, q.z) - .2, s: 1.1 }); }
        for (const [s, l, k] of [[A + 330, 24, 1], [tiger + 140, 20, .9], [B - 120, 26, 1.2]]) { const q = on(s, l); put('Banyan', q.x, q.z, { y: land(q.x, q.z) - .2, s: k }); }
        for (const [s, l, o] of [[B - 50, 2.6, 0], [B - 47, 2.9, .5], [B - 30, -(on(B - 30).w + .9), 2.9], [tiger + 12, -(on(tiger).w + .95), 0], [tiger + 13.2, -(on(tiger).w + .95), .4], [dam + 36, 3.6, -.3]]) { const w = on(s).w, l_ = l > 0 ? w + l : l, p = on(s, l_); beside('Monkey', s, l_, { y: on(s).y + .02, turn: o, s: .9 + .25 * R() }); }
                /* (the crag of loose rocks out over the drop is gone: it floated) */
        const tree = (x, z, sc) => { const p = { x, z }, n = near(x, z), y_ = land(x, z), s = n ? n.s : 0, d = n ? Math.sign(n.lat) || 1 : 1, l = n ? Math.abs(n.lat) : 999; if ((n && n.d < on(n.s).w + 5) || (d > 0 && Math.abs(s - A) < 50 && l < 64) || (d < 0 && Math.abs(s - B + 40) < 50 && l < 64) || BHUSHI[0].P.some((q, j) => j % 6 === 0 && Math.hypot(q[0] - x, q[1] - z) < 10) || Math.hypot(x - LAKE[0], z - LAKE[1]) < 100 || (edge(s) && d < 0 && l > 34)) return; put(R() < .05 ? 'PalmTree' : R() < .6 ? 'BroadA' : 'BroadB', x, z, { y: y_ - .1, s: sc }); };
        for (let g = 0; g < 95; g++) { const s = R() * L, d = R() < .5 ? 1 : -1, c = on(s, d * (on(s).w + 14 + 120 * R() ** 1.2)), r = 8 + 20 * R(), k = 6 + (R() * 22 | 0); for (let i = 0; i < k; i++) { const a = R() * 6.283, m = r * Math.sqrt(-Math.log(1 - R() * .95)) * .55; tree(c.x + Math.cos(a) * m, c.z + Math.sin(a) * m, (.75 + .55 * R()) * (1 - .25 * m / r)); } } // trees in groves, with open meadow between: the way the hills really look, and how a painter would place them
        for (let i = 0; i < 160; i++) { const s = R() * L, d = R() < .5 ? 1 : -1, p = on(s, d * (on(s).w + 8 + 110 * R())); tree(p.x, p.z, R() < .12 ? 1.6 + .5 * R() : .7 + .5 * R()); } // a few on their own, and now and then a big old one
        for (let i = 0; i < 420; i++) { const s = R() * L, d = R() < .5 ? 1 : -1, p = on(s, d * (on(s).w + 3 + 22 * R())), n = near(p.x, p.z), y_ = land(p.x, p.z); if ((n && n.d < on(n.s).w + 2.5) || (d < 0 && Math.abs(s - B + 40) < 46) || (d > 0 && Math.abs(s - A) < 46) || (edge(s) && d < 0 && p.y - y_ > 3)) continue; put(R() < .5 ? 'BushA' : 'BushB', p.x, p.z, { y: y_ - .05, s: .6 + .8 * R() }); }
      },
    };
  },
  water: { x: LAKE[0], z: LAKE[1], s: 220, n: 40 }, wet: (x, z) => Math.hypot(x - LAKE[0], z - LAKE[1]) < 120,
  grass: { along: 34, n: 260000, ok: (x, z, y) => y > .4 },
  paint: { town: (x, z) => smooth(-560, -640, z) * .8, silt: () => 999, green: (x, z) => .85 * smooth(-560, -480, z), bloom: (x, z) => smooth(.2, .5, fbm(x / 46 + 7, z / 46, 2)) * smooth(-560, -420, z) * (.6 + .4 * smooth(-.1, .3, noise(x / 9, z / 9))) }, /* meadows of yellow sonki and purple karvi after the rain */
});

// built when they are first needed: the other maps should not pay for them
const lazy = (id, number, build) => { let m; return { id, number, trip: 'mumbai', title: TITLE, open: true, get map() { return m ||= build(); } }; };
export const mumbai = lazy('mumbai', 1, city1), mumbai2 = lazy('mumbai2', 2, hills), mumbai3 = lazy('mumbai3', 3, ghats), mumbai4 = lazy('mumbai4', 4, climb), mumbai5 = lazy('mumbai5', 5, points);
