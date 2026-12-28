// Lonavala to Mumbai, a trip of its own: two legs back to Mumbai the way the locals go. Off the tar near Lonavala, through
// the jungle at night, up through the cloud to Rajmachi at sunrise, down past the Kondane caves; then under the waterfalls,
// across the paddy and the Ulhas river, back onto the road at Karjat and into Mumbai as the lights come on along Marine Drive. src/trip.js builds them;
// src/magic.js adds the moments along the way.
import { clamp, lerp, smooth, hash, noise, fbm } from './util.js';
import { leg } from './trip.js';

const TITLE = 'Lonavala to Mumbai';
const line = (P) => { const seg = []; let t = 0; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], l = Math.hypot(bx - ax, bz - az); seg.push({ ax, az, dx: bx - ax, dz: bz - az, l, t }); t += l; }
  return (x, z) => { let best = 1e18, at = 0, side = 1; for (const g of seg) { const k = clamp(((x - g.ax) * g.dx + (z - g.az) * g.dz) / (g.l * g.l)), ex = g.ax + g.dx * k - x, ez = g.az + g.dz * k - z, d = ex * ex + ez * ez; if (d < best) { best = d; at = g.t + k * g.l; side = Math.sign(g.dx * (z - g.az) - g.dz * (x - g.ax)) || 1; } } return [Math.sqrt(best), at / t, -side]; }; }; // distance, how far along (0..1), and which side: +1 is the left of the road (the side lat > 0 means)
const curve = (K, s) => { if (s <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (s < K[i][0]) return lerp(K[i - 1][1], K[i][1], smooth(K[i - 1][0], K[i][0], s)); return K.at(-1)[1]; };
const ridge = (x, z, k) => { const r = clamp(1 - Math.abs(fbm(x / k + 40, z / k, 3)) * 2.3); return r * r; };
const ruts = (u, l) => -.13 * Math.exp(-((Math.abs(l) - 1.5) ** 2) / .2) * (.65 + .35 * noise(u / 3, l)) + .09 * fbm(u / 2.2, l / 1.5, 2) + .07 * noise(u / 8, l / 4) + .05 * Math.max(0, noise(u / 1.1 + 7, l / 1.1) - .3) + .06 * smooth(.3, 1, Math.abs(l) / 3) * noise(u / 2, l + 3); // an earth track you can see: deep wheel ruts, a raised crown between, lumps, stones, a rougher edge // an earth track: two wheel ruts and lumps between
const rocky = (u, l) => ruts(u, l) * 1.1 + .16 * Math.max(0, noise(u / 1.3, l / 1.1) - .2) + .07 * fbm(u / .9, l / .9, 2); // and a rougher one, with slabs of rock showing // and a rougher one, with rock showing
const air = [ // monsoon morning air: a clear night, a pink dawn, a washed green morning
  { hor: [1.1, .62, .4], glow: [2.2, .9, .35], sun: [1, .62, .32], power: 8.6, fog: .0012, fall: .006, cloud: .5 }, { fog: .0016, fall: .007, cloud: .6 }, { zen: [.16, .3, .58], hor: [1.08, .7, .52], glow: [2.3, 1.0, .5], sun: [1, .72, .48], power: 7.2, fog: .0014, fall: .007, exp: .95, cloud: .5 },
  { zen: [.1, .27, .6], hor: [.7, .8, .86], fog: .0011, fall: .005, cloud: .55, power: 6.4 }, { fog: .0009, fall: .005, exp: 1.25 },
];
const sky = { air, sun: [12, 30, 70, 130, 200, 210], moon: 40 };

// ---------------------------------------------------------------- leg 1: Rajmachi
const P1 = [[-1880, -1500], [-1780, -1500], [-1680, -1500], [-1580, -1497], [-1480, -1490], [-1380, -1475], [-1280, -1445], [-1180, -1395], [-1090, -1320], [-1020, -1230], [-975, -1130], [-930, -1035], [-865, -960], [-780, -915], [-690, -890], [-600, -870], [-525, -825], [-470, -750], [-430, -660],
  [-385, -580], [-320, -520], [-240, -485], [-170, -430], [-120, -350], [-60, -280], [20, -240], [110, -215], [200, -180], [290, -130], [360, -60], [420, 20], [470, 110],
  [560, 125], [640, 165], [700, 225], [720, 300], [670, 335], [630, 380], [655, 432], [725, 462], [725, 530], [700, 620], [730, 740], [765, 860], [800, 980], [835, 1100], [865, 1220], [890, 1340]];
const FORD1 = [-690, -890], STREAM1 = (x) => -890 + 70 * Math.sin((x + 690) / 160) + (x + 690) * -.25; // a monsoon stream crossing the track, running roughly north and south
const SPUR = [585, 365], near1 = line(P1), GORGE = { x: -497, z: -788, dx: .81, dz: -.59 }; // a ravine with a river at the bottom, and an old stone bridge over it
const CAVE1 = [[470, 110], [520, 220], [585, 365], [645, 500], [700, 620]]; // straight through the spur, where the track goes round it in hairpins
const rajmachi = () => leg({
  id: 'home1', title: TITLE, trip: 'home1', number: 1, seed: 71, togo: 9200, ...sky, hour: 3.9, fresh: true, offroad: true, few: 0, tollName: 'CHECK POST',
  lede: 'Leg 1: before dawn from Lonavala. The jungle, the fireflies, the cloud, Rajmachi at sunrise.',
  path: P1,
  plan({ A, B, L, find }) {
    const span = find(GORGE.x, GORGE.z), ford = find(...FORD1), glade = find(-1000, -1200), climb0 = find(-525, -825), cloudA = find(-385, -580), crest = find(20, -240), plateau = find(290, -130), down = find(420, 20), pin0 = find(470, 110), pin1 = find(700, 620), kondane = find(765, 860);
    const level = [[0, 26], [A, 26], [A + 160, 25], [glade, 19], [ford - 140, 11], [ford - 26, -.35], [ford + 26, -.35], [ford + 150, 8], [span - 40, 10.5], [span + 40, 13.5], [crest, 104], [plateau, 110], [down, 100], [pin0, 94], [pin1, 46], [kondane, 40], [L, 38]].sort((a, b) => a[0] - b[0]);
    const lay = level.filter(([s]) => Math.abs(s - ford) > 60), yAt = (t) => curve(lay, t * L); // the lie of the land: the track dips into the stream, the land does not
    return {
      width: [[0, 3.3], [A + 160, 3.1], [span - 60, 3.1], [span - 44, 3.4], [span + 44, 3.4], [span + 60, 3.1], [L, 3.1]], level, single: () => 1, divided: () => false, next: 'home2', bridges: [[span - 40, span + 40]], stone: true,
      dirt: (s) => s > A + 150, soil: ruts,
      base: (x, z) => { const [d, t, side] = near1(x, z), y = yAt(t), s = t * L;
        let h = y - .4 + 1.6 * noise(x / 45, z / 45) + 3 * fbm(x / 28, z / 28, 2) * smooth(14, 60, d); // the jungle floor rolls a little
        h += smooth(30, 260, d) * (8 + 30 * ridge(x, z, 260) + 8 * fbm(x / 60, z / 60, 2)) * (1 - smooth(crest - 300, crest - 100, s) * smooth(down + 200, down, s) * (side > 0 ? 1 : 0)); // wooded hills either side
        const ridgeK = smooth(cloudA, crest - 80, s) * smooth(pin1 + 100, down, s); if (side > 0) h -= ridgeK * (smooth(26, 90, d + 12 * noise(x / 40, z / 40)) * 70 + smooth(90, 420, d) * (60 + 30 * fbm(x / 90, z / 90, 2))); // north of the ridge it drops away, a rocky edge and then the valley under the cloud // north of the ridge the hill falls away into the cloud
        h += 46 * Math.exp(-((x - SPUR[0]) ** 2 + (z - SPUR[1]) ** 2) / 9000) * smooth(9, 26, d); // the spur the hairpins go round, and the cave goes through
        const sd = Math.abs(z - STREAM1(x)), ch = smooth(15, 4, sd) * smooth(250, 160, Math.hypot(x - FORD1[0], z - FORD1[1])); h = lerp(h, Math.min(h, -1.6 + .5 * noise(x / 8, z / 8)), ch); // the stream's bed
        { const across = Math.abs((x - GORGE.x) * GORGE.dz - (z - GORGE.z) * GORGE.dx), along = Math.abs((x - GORGE.x) * GORGE.dx + (z - GORGE.z) * GORGE.dz), g = smooth(30, 9, across + 4 * noise(x / 25, z / 25)) * smooth(320, 200, along); h = lerp(h, Math.min(h, -3.5 + .8 * noise(x / 10, z / 10)), g); }
        for (const [fx, fz, r, up] of FORTS) h += up * smooth(r * 2.6, r * .7, Math.hypot(x - fx, z - fz)) * smooth(16, 40, d); // the two hilltops of Rajmachi
        return h; },
      stations: [{ s: A - 4, side: 1, name: 'RAJMACHI ROAD', brand: 'SAGAR FUELS', ad: ['RAJMACHI 14 KM', 'JEEPS ONLY'] }, { s: kondane, side: -1, name: 'KONDANE', brand: 'SAGAR FUELS', ad: ['KONDANE CAVES', '2000 YEARS OLD'] }],
      sections: [{ name: 'Off the tar', hint: 'Earth track. Take it slow', a: A + 140, b: A + 210, v: 7 },
        { name: 'The jungle', hint: 'Lights on. Or off...', a: glade - 260, b: glade - 200, v: 7, sign: false },
        { name: 'Stream', hint: 'Steady through the water', a: ford - 40, b: ford + 40, v: 4 },
        { name: 'Into the cloud', hint: 'Low range if it is steep', a: cloudA - 80, b: cloudA, v: 6 },
        { name: 'Rajmachi', hint: 'The forts at sunrise', a: crest - 20, b: crest + 60, v: 8, sign: false },
        { name: 'Steep way down', hint: 'Low range holds you back', a: pin0 - 30, b: pin0 + 20, v: 5 }].sort((p, q) => p.a - q.a),
      gantries: [], ads: [[A + 100, -1, ['RAJMACHI', 'Earth track. 4x4 only'], '#6a3d1e'], [down - 60, 1, ['KONDANE', 'Caves. The short way down'], '#5a4a2a']],
      place: (s) => s < A + 160 ? 'Lonavala' : s < ford - 60 ? 'The jungle' : s < cloudA ? 'The jungle' : s < crest - 40 ? 'Into the cloud' : s < down ? 'Rajmachi' : s < kondane - 100 ? 'The way down' : 'Kondane',
      pace: () => .6, mix: ['car'], attract: A + 300,
      rain: (s) => .22 * smooth(span - 160, span - 60, s) * smooth(span + 160, span + 60, s), // a drizzle on the bridge mist: (s) => .05 + .95 * smooth(cloudA - 60, cloudA + 40, s) * (1 - smooth(crest - 50, crest + 10, s)), // in the cloud, then out above it
      dusk: (s) => s < span + 90 ? 3.9 + .9 * smooth(A, span + 90, s) : s < crest ? 4.8 + 1.95 * smooth(span + 90, crest, s) : 6.75 + .9 * smooth(crest, B, s), // the night lasts through the jungle and over the bridge; the sun comes up as you reach the top
      alts: [{ path: CAVE1, w: 2.7, soil: rocky, tunnelsF: [[.41, .6]], level: (f, y0, y1) => lerp(y0, y1, smooth(0, 1, f) * .3 + f * .7) }],
      paint: { town: () => 0, silt: () => 999, bloom: (x, z) => { const [d, t, side] = near1(x, z), s = t * L; return smooth(crest - 60, crest + 60, s) * smooth(down + 40, down - 120, s) * smooth(4, 12, d) * (1 - smooth(220, 320, d)); } },
      magic: { bridge: { a: span - 40, b: span + 40 }, fireflies: { a: glade - 420, b: ford - 30, glade }, mushrooms: [A + 220, ford + 200], cloud: { a: cloudA - 30, b: crest - 30, top: crest + 40, sea: { side: 1, below: 52 } }, fort: [{ x: FORTS[0][0], z: FORTS[0][1], r: 30, gate: 15 }, { x: FORTS[1][0], z: FORTS[1][1], r: 22, gate: 4, squash: .8 }],
        flowers: { a: crest - 30, b: down + 30, wide: 70 }, shafts: { alt: 0 }, facade: { s: kondane + 60, side: 1, l: 34 }, squirrel: [down + 120, pin1 + 80], butterflies: [[crest + 40, L]] },
      more({ on, R, land, near, put, build, beside, height, alts, aOn }) {
        for (const a of alts || []) for (const [u0, u1] of a.tunnels) for (const [s_, f] of [[u0, -1], [u1, 1]]) { // the cave mouths: fallen boulders and creepers round the cut, so the rock face reads as a hillside, not a sheet
          const p = aOn(a, s_), r = a.w + 1.2, at = (ds, l) => aOn(a, s_ + f * ds, l), rock = (q, y, sz) => put(R() < .55 ? 'RockB' : R() < .5 ? 'RockA' : 'RockC', q.x, q.z, { y, s: sz, ry: R() * 6.3, keep: true });
          for (const side of [1, -1]) for (let k = 0; k < 6; k++) { const q = at(.8 + R() * 3, side * (r + .9 + k * 2.2 + R())); rock(q, Math.max(land(q.x, q.z), p.y) - .5, 2.8 - k * .25 + R() * .9); } // a heap either side, biggest at the edge of the opening
          for (let k = 0; k < 7; k++) { const l = (k / 6 - .5) * 2 * (r + 4), q = at(.4 + R() * 1.4, l); rock(q, Math.max(land(q.x, q.z), p.y + 7.4 + Math.abs(l) * .35 + R() * 2), 1.7 + R() * 1.2); } // an overhang of loose rock along the top of the arch
          for (let k = 0; k < 26; k++) { const l = (R() * 2 - 1) * (r + 11), q = at(R() * 2.2, l), y = Math.max(land(q.x, q.z), p.y + (Math.abs(l) < r + 1 ? 7 + R() * 7 : R() * 13)); put(R() < .5 ? 'BushA' : 'BushB', q.x, q.z, { y: y - .2, s: .9 + R() * 1.1, keep: true }); } // green clinging to the face and spilling over the top
        }
        for (let i = 0; i < 4200; i++) { const s = R() * L, d = R() < .5 ? 1 : -1, l = on(s).w + 3.5 + 120 * R() ** 1.4, p = on(s, d * l), n = near(p.x, p.z), y_ = land(p.x, p.z), open = s > crest - 120 && s < down + 40; // jungle: thick to the track's edge, then open grass on the ridge
          if ((n && n.d < on(n.s).w + 3) || (Math.abs(s - A) < 50 && l < 64 && d > 0) || (Math.abs(s - kondane) < 50 && l < 64 && d < 0) || (open && R() < .93) || y_ < .3) continue; put(R() < .04 ? 'PalmTree' : R() < .55 ? 'BroadA' : 'BroadB', p.x, p.z, { y: y_ - .1, s: .8 + .7 * R() }); }
        for (let i = 0; i < 2200; i++) { const s = R() * L, d = R() < .5 ? 1 : -1, p = on(s, d * (on(s).w + 2 + 20 * R())), n = near(p.x, p.z), y_ = land(p.x, p.z); if ((n && n.d < on(n.s).w + 1.6) || y_ < .2) continue; put(R() < .5 ? 'BushA' : 'BushB', p.x, p.z, { y: y_ - .05, s: .6 + .9 * R() }); }
        for (let i = 0; i < 400; i++) { const s = crest - 100 + R() * (down - crest + 300), d = R() < .5 ? 1 : -1, p = on(s, d * (on(s).w + 4 + 90 * R())), y_ = land(p.x, p.z); put(['RockA', 'RockB', 'RockC'][R() * 3 | 0], p.x, p.z, { y: y_ - .3, s: .5 + R() ** 2 * 2.2, ry: R() * 6 }); } // basalt breaking through on the ridge
        for (const s of [ford - 6, ford + 6]) for (let k = 0; k < 7; k++) { const d = k % 2 ? 1 : -1, p = on(s + (R() - .5) * 10, d * (on(s).w + 1 + R() * 6)); put('RockA', p.x, p.z, { y: land(p.x, p.z) - .2, s: .5 + R(), ry: R() * 6 }); } // stones in the stream
        for (const [s, l, t] of [[A + 60, 4, 'StallA'], [crest + 30, 5, 'StallB']]) beside(t, s, on(s).w + l, { y: on(s).y + .02 }); // the last chai before the jungle; a stall for the sunrise crowd
      },
    };
  },
  water: { x: FORD1[0], z: FORD1[1], s: 520, n: 160, mirror: false }, /* the stream and the river under the bridge reflect only the sky: cheaper, and no lamps in the water */ wet: (x, z) => Math.hypot(x - FORD1[0], z - FORD1[1]) < 200,
  grass: { along: 34, n: 280000, ok: (x, z, y) => y > .2 },
});
const FORTS = [[120, -100, 40, 30], [240, -25, 30, 22]]; // x, z, radius, height: the two hilltops of Rajmachi, on the side away from the cloud

// ---------------------------------------------------------------- leg 2: Kondane to Mumbai
const P2 = [[-1880, -1300], [-1780, -1300], [-1680, -1297], [-1580, -1290], [-1480, -1278], [-1380, -1255], [-1280, -1220], [-1180, -1175], [-1080, -1120], [-980, -1060], [-880, -990], [-790, -910], [-710, -820], [-640, -730],
  [-600, -640], [-560, -520], [-470, -420], [-340, -370], [-200, -380], [-90, -420], [0, -430], [70, -330], [170, -240], [280, -150], [330, -50], [335, 50], [305, 150], [270, 250], [330, 360], [440, 450], [570, 520],
  [710, 580], [850, 640], [980, 695], [1075, 755], [1135, 835]];
const BAY = [1800, 1000, 640]; // Marine Drive bends round a bay: its middle, and how far from there the road runs
for (let a = -4; a <= 86; a += 6) P2.push([BAY[0] - BAY[2] * Math.cos(a * Math.PI / 180), BAY[1] + BAY[2] * Math.sin(a * Math.PI / 180)]); P2.push([1845, 1644], [1950, 1650]);
const RIVER = (x) => 0 + 26 * Math.sin(x / 240 + .6); // the Ulhas, running east to west across the map: its middle line, z for x
const near2 = line(P2), PADDY = [[-640, -730], [-600, -640], [-450, -660], [-300, -620], [-150, -540], [0, -430]], FORD2 = [[70, -330], [80, -190], [95, -70], [110, 40], [150, 150], [215, 225], [270, 250]];
const SEA = (z) => 1335 + 25 * Math.sin(z / 170), sea = (x, z) => Math.max(z < BAY[1] ? smooth(-30, 40, x - SEA(z)) : 0, smooth(16, 30, x > BAY[0] ? BAY[1] + BAY[2] - z : BAY[2] - Math.hypot(x - BAY[0], z - BAY[1]))); // 0 on land, 1 out at sea: east of the shore, and in the bay
const home = () => leg({
  id: 'home2', title: TITLE, trip: 'home1', number: 2, seed: 83, again: 'Drive it again from Lonavala', also: { id: 'mumbai', label: 'Mumbai to Lonavala' }, togo: 4350, ...sky, air: [air[0], { zen: [.07, .10, .27], hor: [.66, .34, .30], glow: [1.5, .5, .2], fog: .0011, fall: .007, cloud: .55 }, ...air.slice(2)], /* a clearer, bluer dusk over the bay */ sun: [255, 262, 290, 330, 365, 383], hour: 8, /* the morning sun behind you as you head for the river, so the rainbow is ahead; it sets over the bay */ offroad: true, few: .7,
  made: ['Home', 'Mumbai, the long way round'], ending: { say: 'Home, and the lights are coming on. Stay as long as you like.', hold: 21.4 },
  lede: 'Leg 2: the waterfalls, the paddy, the Ulhas, and Marine Drive as the lights come on.',
  path: P2,
  plan({ A, B, L, find }) {
    const wall0 = find(-1330, -1240), wall1 = find(-800, -920), curtain = find(-1080, -1120), pad0 = find(-640, -730), pad1 = find(0, -430), b0 = find(332, -45), b1 = find(322, 95), karjat = find(330, 360), city = find(990, 700), end = find(1150, 880), bay = find(1254, 1337), shower = find(170, -240);
    const level = [[0, 44], [A, 44], [wall0, 40], [wall1, 18], [pad0, 6], [pad1, 5], [b0 - 120, 6], [b0, 7], [b1, 7], [b1 + 120, 6.5], [karjat, 7], [city, 5], [end, 4.5], [L, 4.5]].sort((a, b) => a[0] - b[0]);
    const yAt = (t) => curve(level, t * L), inPaddy = (x, z) => smooth(-700, -620, x) * smooth(60, -20, x) * smooth(-800, -720, z) * smooth(-290, -360, z) * smooth(60, 120, Math.hypot(x + 330, z + 470));
    return {
      width: [[0, 3.4], [A + 100, 3.4], [b0 - 140, 3.6], [b0 - 40, 4.2], [karjat, 5], [city, 7], [end - 40, 7], [end + 40, 9.5], [L, 9.5]], level, single: (s) => s < city ? 1 : 0, divided: (s) => s > city + 100, next: null, roam: B - 30, turns: [B - 90], prom: { a: end, b: L - 40, w: (s) => 10 + 12 * smooth(bay - 62, bay - 35, s) * (1 - smooth(bay + 35, bay + 62, s)) }, models: ['marine'],
      dirt: (s) => s > A + 80 && s < b0 - 160, soil: ruts,
      base: (x, z) => { const [d, t, side] = near2(x, z), y = yAt(t), s = t * L;
        let h = y - .4 + 1.2 * noise(x / 45, z / 45) + 2 * fbm(x / 28, z / 28, 2) * smooth(14, 60, d);
        const wall = smooth(wall0 - 120, wall0, s) * smooth(wall1 + 120, wall1, s); if (side < 0) h += wall * smooth(12, 46, d) * (70 + 25 * fbm(x / 70, z / 70, 2)) + (1 - wall) * smooth(40, 300, d) * (10 + 40 * ridge(x, z, 300)); else h += smooth(40, 300, d) * (6 + 22 * ridge(x, z, 260)) * smooth(city, karjat, s); // the cliff of waterfalls on the right; low hills elsewhere
        const pd = inPaddy(x, z); h = lerp(h, 4.2 + .5 * Math.round(noise(x / 120, z / 120) * 2) / 2, pd * smooth(6, 14, d)); // flat paddy in terraces
        const rd = Math.abs(z - RIVER(x)), rk = smooth(44, 22, rd) * smooth(-260, -150, x) * smooth(1700, 1500, x); h = lerp(h, Math.min(h, -2.4 + .6 * noise(x / 20, z / 20)), rk); // the river's bed
        h += smooth(BAY[1] + BAY[2] + 60, 2000, z) * smooth(1350, 1750, x) * (34 + 14 * noise(x / 90, z / 90)); // Malabar Hill, at the far end of the bay
        h = lerp(h, Math.min(h, -6), sea(x, z)); return h; },
      stations: [{ s: A - 4, side: 1, name: 'KONDANE', brand: 'SAGAR FUELS', ad: ['KONDANE CAVES', '2000 YEARS OLD'] }, { s: bay, side: 1, name: 'MARINE DRIVE', title: 'Marine Drive', view: true, deep: 21, to: bay + 330 }],
      bridges: [[b0, b1]], circles: [],
      sections: [{ name: 'Waterfalls', hint: 'Wipers on', a: wall0 + 40, b: wall0 + 100, v: 7 },
        { name: 'Paddy fields', hint: 'Mind the egrets', a: pad0 - 20, b: pad0 + 40, v: 8 },
        { name: 'Ulhas river', hint: 'Bridge, or the ford on the left', a: b0 - 300, b: b0 - 240, v: 9 },
        { name: 'Karjat', hint: 'Back on the road', a: karjat - 40, b: karjat + 40, v: 10, sign: false },
        { name: 'Marine Drive', hint: "The Queen's Necklace. Pull in by the sea", a: bay - 90, b: bay - 24, v: 10, sign: false }].sort((p, q) => p.a - q.a),
      gantries: [[city + 140, ['MUMBAI', 'Marine Drive 1 km']], [end + 24, ['MARINE DRIVE', "The Queen's Necklace"]]], ads: [[pad0 - 80, 1, ['SHORT CUT', 'across the fields'], '#3b6a1e'], [b0 - 340, -1, ['ULHAS', 'Ford: 4x4 only'], '#1f5f95'], [karjat + 120, 1, ['KARJAT', 'Vada pav. Since 1962'], '#c9572a']],
      place: (s) => s < A + 80 ? 'Kondane' : s < wall1 ? 'The waterfalls' : s < pad1 + 60 ? 'The paddy' : s < b1 + 100 ? 'Ulhas river' : s < city - 100 ? 'Karjat' : s < end - 40 ? 'Mumbai' : 'Marine Drive',
      city: (s) => smooth(karjat - 160, karjat - 40, s) * (1 - smooth(karjat + 260, karjat + 420, s)) * .7 + smooth(city - 100, city + 150, s) * .95 * (1 - smooth(end - 60, end - 20, s)),
      built: (x, z) => x > 700 && x < SEA(z) - 60 && z < 860, skyline: 50,
      pace: (s) => s < b0 ? .6 : 1, mix: ['lorry', 'car', 'auto', 'bus', 'taxi', 'lorry', 'car', 'auto'], attract: A + 300,
      rain: (s) => .85 * smooth(shower - 260, shower - 120, s) * (1 - smooth(shower + 20, shower + 120, s)) + .12 * smooth(wall0, wall0 + 60, s) * smooth(wall1, wall1 - 60, s), // spray from the falls, then a passing shower before the river
      mist: (s) => .04 * (1 - smooth(city, end - 40, s)), dusk: (s) => s < karjat + 100 ? 8 + 1.8 * smooth(A, B, s) : curve([[karjat + 100, 9.5], [end - 60, 18.2], [bay, 19.1], [B, 21]], s), // the day goes by on the way into the city, and the sun sets over the bay
      falls: (() => { const out = []; for (let k = 0; k < 13; k++) { const t = (k + .5) / 13, x0 = lerp(-1330, -820, t) + 18 * Math.sin(k * 2.3), z0 = lerp(-1240, -950, t), P = []; for (let j = 0; j <= 14; j++) { const u = j / 14; P.push([x0 - 75 * (1 - u) * .45 + 4 * Math.sin(j + k), z0 + 75 * (1 - u) * .9]); } out.push({ P, w: 2 + (k % 4) * 1.2 }); } return out; })(), // a dozen falls down the cliff
      alts: [{ path: PADDY, w: 2.2, soil: ruts, level: (f, y0, y1) => lerp(y0, y1, f) - .1 }, { path: FORD2, w: 3, soil: rocky, level: (f, y0, y1, x, z) => lerp(lerp(y0, y1, f), -.55, smooth(46, 16, Math.abs(z - RIVER(x)))) }],
      paint: { town: (x, z) => smooth(500, 700, x), silt: () => 999, paddy: (x, z) => inPaddy(x, z) * smooth(6, 12, near2(x, z)[0]) },
      magic: { necklace: true, curtain: { s: curtain, h: 20 }, paddy: { x0: -700, x1: 60, z0: -800, z1: -290 }, egrets: { a: pad0 - 50, b: pad1 + 50 }, rainbow: { s: (b0 + b1) / 2, a: shower + 40, b: karjat }, butterflies: [[A, karjat - 100]], squirrel: [wall1 + 60] },
      more({ on, R, land, near, put, build, beside, prom }) {
        // Marine Drive: Art Deco flats wall to wall facing the sea, palms in front, taller blocks behind and up the hill; people on the sea wall, tetrapods below it
        const DECO = ['DecoA', 'DecoB', 'DecoC'], TINTS = ['#f0e2c0', '#e9cba8', '#cfdcc9', '#eac3ad', '#dfe3e2', '#f3e6b8', '#c9d6de']; for (let s = end + 26, i = 0; s < L - 20; i++) { const t = DECO[(i * 2 + (i / 3 | 0)) % 3], w = { DecoA: 24.6, DecoB: 27.6, DecoC: 21.6 }[t], p = on(s, -(on(s).w + WALKISH + 7)); build(t, p.x, p.z, Math.atan2(p.tz, -p.tx), { c: TINTS[i * 3 % 7], y: on(s).y - .1 }); s += w + (i % 6 === 5 ? 12 : 0); }
        for (let s = end + 14; s < L - 20; s += 19) beside('PalmTree', s, -(on(s).w + WALKISH + 1.6), { y: on(s).y - .2, s: .8 + .3 * R() });
        for (let i = 0; i < 230; i++) { const s = end + R() * (L - end), p = on(s, -(50 + 260 * R() ** 1.3)), q = R(), up = smooth(1500, 1750, p.x), t = q < .02 + .07 * up ? 'TowerA' : q < .05 + .13 * up ? 'TowerB' : q < .6 ? 'BlockA' : 'BlockB'; if (Math.max(p.x, p.z) < 2025) build(t, p.x, p.z, Math.atan2(p.tz, -p.tx) + .3 * (R() - .5), { gap: 3, ...(t[0] === 'T' ? { c: '#ffffff' } : {}) }); }
        const wall = (s) => on(s).w + prom(s) + .3; for (let s = end + 5; s < L - 46; s += 5.4) { const p = on(s, wall(s) + .45); put('Tetra', p.x, p.z, { y: p.y, ry: Math.atan2(p.tz, -p.tx) }); }
        for (let s = end + 20; s < L - 60; s += 6 + 16 * R()) { const p = on(s, wall(s)); put(R() < .6 ? 'Couple' : 'Friends', p.x, p.z, { y: p.y + .16, ry: Math.atan2(p.tz, -p.tx) + .1 * (R() - .5) }); }
        for (let i = 0; i < 46; i++) { const s = end + 20 + R() * (L - end - 90); if (Math.abs(s - bay) < 40) continue; const p = on(s, on(s).w + 3 + 5.5 * R()); put('Stroller', p.x, p.z, { y: p.y + .16, ry: p.h + (R() < .5 ? 0 : Math.PI) + .3 * (R() - .5) }); }
        for (let i = 0; i < 2600; i++) { const s = R() * L, d = R() < .5 ? 1 : -1, l = on(s).w + 5 + 110 * R() ** 1.3, p = on(s, d * l), n = near(p.x, p.z), y_ = land(p.x, p.z); if ((n && n.d < on(n.s).w + 4) || inPaddy(p.x, p.z) > .2 || y_ < .5 || (s > city - 200) || (Math.abs(s - A) < 50 && l < 64 && d > 0)) continue; put(R() < .12 ? 'PalmTree' : R() < .55 ? 'BroadA' : 'BroadB', p.x, p.z, { y: y_ - .1, s: .7 + .6 * R() }); }
        for (let i = 0; i < 900; i++) { const s = R() * L, d = R() < .5 ? 1 : -1, p = on(s, d * (on(s).w + 2.5 + 18 * R())), n = near(p.x, p.z), y_ = land(p.x, p.z); if ((n && n.d < on(n.s).w + 2) || inPaddy(p.x, p.z) > .2 || y_ < .3 || s > city - 200) continue; put(R() < .5 ? 'BushA' : 'BushB', p.x, p.z, { y: y_ - .05, s: .6 + .8 * R() }); }
        for (let i = 0; i < 120; i++) { const x = -330 + (R() - .5) * 110, z = -470 + (R() - .5) * 90; build(['ChawlA', 'ChawlB', 'ChawlC'][R() * 3 | 0], x, z, Math.round(R() * 4) * Math.PI / 2, { gap: 2 }); } // the village the road goes round
        for (let i = 0; i < 30; i++) { const x = -330 + (R() - .5) * 140, z = -470 + (R() - .5) * 120; put('PalmTree', x, z, { y: land(x, z) - .1, s: .8 + .4 * R() }); }
        for (const [s, l, t] of [[karjat + 30, 4, 'StallA'], [karjat + 70, 4.5, 'StallB'], [b1 + 60, 4, 'StallA']]) beside(t, s, on(s).w + WALKISH + l, { y: on(s).y + .02 }); // vada pav and chai at Karjat
      },
    };
  },
  water: { x: 1100, z: 820, s: 3000, n: 512 }, wet: () => true,
  grass: { along: 34, n: 260000, ok: (x, z, y) => y > .4 && x < 900 },
});
const WALKISH = 2.6;

const lazy = (id, number, build) => { let m; return { id, number, trip: 'home1', title: TITLE, open: true, get map() { return m ||= build(); } }; };
export const home1 = lazy('home1', 1, rajmachi), home2 = lazy('home2', 2, home);
