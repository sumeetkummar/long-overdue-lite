// Gata Loops: riverside camp, a ford, 21 stacked hairpins beside a gorge, a ledge, then the pass.
// Same interface as valley.js. The road runs one way, from s = 0 to track.L.
import { clamp, lerp, smooth, rng, hash, noise, fbm, resample, nearest, meshTerrain } from './util.js';
import { roadBlocks, holes, oneLane, dress } from './blocks.js';

export const models = ['ladakh', 'highroad'];
export const id = 'gata', region = 'Ladakh', title = 'Gata Loops', lede = 'Twenty-one hairpins, one mountain, no barriers.';
export const open = true, far = 5200, bound = 1950, start = 46, LOOPS = 21;
const STEP = 30, RAD = 11, Z0 = -300, RISE = 310 / 600; // hairpin spacing, radius, first hairpin, slope of the loop field

// ---------------------------------------------------------------- road
const spline = (P) => {
  const out = []; for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 60; k++) { const t = k / 60, f = (j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push([f(0), f(1)]); }
  } return out;
};
export const bends = Array.from({ length: LOOPS }, (_, k) => ({ k, left: k % 2 === 0, x: k % 2 ? 80 + 11 * noise(k * 1.7, 3) : -78 + 8 * noise(k * 1.3, 9), z: Z0 + k * STEP }));
const raw = spline([[150, -800], [120, -730], [62, -640], [22, -530], [42, -440], [84, -392], [92, -342], [56, -313], [0, -311], [-55, -311], [bends[0].x, -311]]);
for (const b of bends) for (let i = 0; i <= 24; i++) { const a = -Math.PI / 2 + Math.PI * i / 24; raw.push([b.x + (b.left ? -1 : 1) * Math.cos(a) * RAD, b.z + Math.sin(a) * RAD]); }
raw.push(...spline([[bends[20].x, 311], [0, 313], [66, 321], [108, 352], [130, 420], [110, 505], [138, 590], [122, 680], [80, 755], [45, 830], [10, 900], [-15, 965], [-30, 1040], [-40, 1110]]).slice(1));
export const track = resample(raw, false, 3);
const L = track.L; export const at = (s) => track[clamp(Math.round(s / L * (track.length - 1)), 0, track.length - 1)];
export const near = nearest(track, 40);
{ // where each hairpin begins and ends along the road
  let i = 0; for (const b of bends) { const inside = (p) => Math.hypot(p.x - b.x, p.z - b.z) < RAD + 1.5 && (p.x - b.x) * (b.left ? -1 : 1) > -.5; while (!inside(track[i])) i++; b.a = track[i].s; while (inside(track[i])) i++; b.b = track[i].s; b.s = (b.a + b.b) / 2; }
}
const first = (f) => track.find(f).s, FORD = track.reduce((m, p) => p.s < 500 && Math.hypot(p.x - 22, p.z + 530) < Math.hypot(m.x - 22, m.z + 530) ? p : m).s;
const PASS = track.reduce((m, p) => Math.abs(p.z - 965) < Math.abs(m.z - 965) ? p : m).s, LEDGE = [first((p) => p.s > bends[20].b && p.z > 372), first((p) => p.s > bends[20].b && p.z > 735)];
export const marks = { FORD, PASS, LEDGE };
const leg = (k, u = 22, v = 22) => ({ a: bends[k].b + u, b: bends[k + 1].a - v, out: bends[k].left ? 1 : -1 }); // out: side of the drop

// ---------------------------------------------------------------- rough stretches
const PI2 = Math.PI * 2, A = leg(3), W = leg(7), K = leg(11), E = leg(15);
export const sections = [
  { name: 'Cold Stream', hint: 'Snowmelt. Keep it steady', a: FORD - 34, b: FORD + 34, v: 7, f: () => 0 },
  { name: 'Broken Tarmac', hint: 'Dodge the holes', ...A, v: 8, f: (u, l) => { const cx = Math.floor(u / 4.2), cl = Math.floor((l + 6) / 3), q = hash(cx, cl); if (q > .55) return 0; const r = Math.hypot(u - cx * 4.2 - (hash(cx + 9, cl) * .5 + .25) * 4.2, l + 6 - cl * 3 - (hash(cx, cl + 9) * .4 + .3) * 3) / (.75 + q * .6); return r < 1.4 ? -.17 * Math.exp(-(r ** 4) * 1.4) : 0; } },
  { name: 'Corrugations', hint: 'Rattle the dampers', ...W, v: 11, f: (u) => .07 * Math.sin(PI2 * u / 2.9) },
  { name: 'Rockfall', hint: 'Pick a line', ...K, v: 4.5, f: (u, l) => .09 * noise(u * .8, l * .8 + 40) },
  { name: 'Crumbling Edge', hint: 'Stay close to the wall', ...E, v: 6, f: (u, l) => -1.7 * smooth(1.5, 3.3, l * E.out) * smooth(-.15, .25, noise(u / 8, 3)) },
  { name: 'The Ledge', hint: 'Do not look down', a: LEDGE[0], b: LEDGE[1], v: 8, f: (u, l) => .07 * noise(u * .55, l * .5) },
  { name: 'Nakee La', hint: '4,739 metres. You made it', a: PASS - 22, b: PASS + 60, v: 6, f: () => 0 },
];
export const sectionAt = (s) => sections.find((c) => s >= c.a - 4 && s <= c.b);
// fallen trees, rockfalls and pits between the named stretches; a few legs are left clear for overtaking
export const blocks = roadBlocks([[175, 'tree'], [420, 'pits'], [560, 'rocks'], [1000, 'rocks'], [1195, 'pits'], [1785, 'weave'], [1995, 'pits'], [2400, 'rocks'], [2600, 'pits'], [2785, 'weave'], [3180, 'pits'], [3385, 'rocks'], [3575, 'pits'], [3950, 'weave'], [4160, 'pits'], [4355, 'rocks'], [4540, 'pits'], [4755, 'rocks'], [5350, 'weave']]);
export const pit = holes(blocks);
{ // steady climb, half-widths, and how far the cut and fill reach
  const knots = [[0, 5], [FORD - 70, 3.4], [FORD - 13, -.34], [FORD + 13, -.34], [FORD + 70, 4.5], [bends[0].a, 24], [bends[20].b, 338], [first((p) => p.s > bends[20].b && p.z > 345), 354], [PASS, 425], [L + 1, 427]];
  let y = track.map(({ s }) => { const j = knots.findIndex((k) => k[0] > s), a = knots[j - 1], b = knots[j]; return lerp(a[1], b[1], (s - a[0]) / (b[0] - a[0])); });
  for (let pass = 0; pass < 2; pass++) y = y.map((_, i) => { let t = 0; for (let k = -9; k <= 9; k++) t += y[clamp(i + k, 0, y.length - 1)]; return t / 19; });
  track.forEach((p, i) => {
    p.y = y[i]; const b = bends.find((c) => p.s > c.a - 14 && p.s < c.b + 14), turn = b ? smooth(b.a - 14, b.a, p.s) * (1 - smooth(b.b, b.b + 14, p.s)) : 0, ledge = smooth(LEDGE[0] - 30, LEDGE[0], p.s) * (1 - smooth(LEDGE[1], LEDGE[1] + 40, p.s));
    p.w = 4.1 + .9 * turn - .6 * ledge; p.o = lerp(lerp(26, 10.6, smooth(bends[0].a - 60, bends[0].a - 15, p.s)), 20, smooth(LEDGE[1] + 10, LEDGE[1] + 70, p.s));
  });
}

// ---------------------------------------------------------------- mountain
const RIVER = [[420, 2100], [370, 1400], [320, 700], [250, 0], [232, -300], [120, -440], [22, -530], [-120, -590], [-400, -640], [-1000, -700], [-2100, -780]];
export function river(x, z) { let m = 1e9; for (let i = 0; i < RIVER.length - 1; i++) { const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; }
const gorge = (z) => { if (z < -300) return 232; const i = RIVER.findIndex((p, j) => z <= p[1] && z >= RIVER[j + 1][1]), a = RIVER[i], b = RIVER[i + 1]; return lerp(b[0], a[0], (z - b[1]) / (a[1] - b[1])); };
const ledgeX = new Float32Array(480); for (const p of track) if (p.s > bends[20].b && p.z > 330 && p.z < 809) ledgeX[p.z - 330 | 0] = p.x; for (let i = 1; i < 480; i++) ledgeX[i] ||= ledgeX[i - 1];
const rim = (z) => { const free = 113 + 7 * noise(z / 38, 4); if (z < 345) return free; const l = ledgeX[clamp(z - 330 | 0, 0, 479)] + 6.2; return z < 375 ? lerp(free, l, (z - 345) / 30) : z < 730 ? l : lerp(l, 165, smooth(730, 860, z)); };
const slope = (z) => z < -300 ? lerp(3.4, 26, smooth(-490, -300, z)) : z < 330 ? 26 + (z - Z0) * RISE : 351.5 + 73.5 * clamp((z - 330) / 630);
const ridge = (x, z, k) => { const r = clamp(1 - Math.abs(fbm(x / k + 40, z / k, 3)) * 2.3); return r * r; };
function base(x, z) {
  const g = gorge(z), floor = 2.6 + 1.6 * noise(x / 40, z / 40), rd = ridge(x, z, 430); let h;
  if (x < g) {
    const r = rim(z), up = smooth(-480, -240, z); let top = slope(z) + 3.2 * fbm(x / 30, z / 30, 2) * up;
    top += up * (26 * smooth(-104, -145, x) + smooth(-125, -520, x) * (150 + 260 * rd)); // west wall
    if (z > 320) top += smooth(325, 400, z) * (1 - smooth(770, 900, z)) * 62 * smooth(r - 9, r - 74, x); // rock above the ledge
    if (z > 640) top += smooth(640, 1000, z) * smooth(34, 300, Math.abs(x + 10)) * (120 + 260 * rd); // shoulders of the pass
    const t = clamp((x - r) / (g - 16 - r)); h = floor + (top - floor) * (1 - t) ** 2.2 + (t > 0 && t < 1 ? 14 * t * (1 - t) * fbm(x / 18, z / 18, 2) * up * 4 : 0);
  } else { const t = clamp((x - g - 16) / 300); h = floor + smooth(-380, 60, z) * (230 + 330 * rd + .35 * Math.max(0, z)) * (1 - (1 - t) ** 1.8) + 10 * t * fbm(x / 40, z / 40, 2); }
  // distant ranges, kept low to the south-east where the sun comes from
  const R = Math.hypot(x, z - 150), far_ = smooth(900, 1800, R), a = Math.atan2(z - 150, x), gap = smooth(.25, .85, Math.abs(Math.atan2(Math.sin(a + .86), Math.cos(a + .86))));
  if (far_) h += far_ * (lerp(60, 250, gap) + lerp(90, 420, gap) * rd + 40 * fbm(x / 120, z / 120, 2));
  h += smooth(-860, -1250, z) * lerp(25, 90, gap) * (.5 + rd);
  return lerp(-2.6, h, smooth(6, 19, river(x, z)));
}
export function height(x, z) {
  const h = base(x, z), n = near(x, z); if (!n || n.d > 26) return h;
  const p = track[n.i], q = track[clamp(n.i + (n.s >= p.s ? 1 : -1), 0, track.length - 1)]; let y = lerp(p.y, q.y, clamp(Math.abs(n.s - p.s)));
  const al = Math.abs(n.lat), sec = sections.find((c) => n.s >= c.a && n.s <= c.b);
  if (sec) y += sec.f(n.s - sec.a, n.lat) * smooth(sec.a, sec.a + 5, n.s) * (1 - smooth(sec.b - 5, sec.b, n.s)) * (1 - smooth(p.w + 1, p.w + 3, al));
  y -= pit(n.s, n.lat); y += Math.exp(-((al - .82) ** 2) / .12) * -.04 + .035 * noise(x * .7, z * .7);
  return lerp(y, h, smooth(p.w + .7, p.o, n.d));
}

{ const up = (s, l) => { const p = at(s); return height(p.x + p.tz * l, p.z - p.tx * l); }; for (const b of blocks) b.side ||= up(b.s, 8) > up(b.s, -8) ? 1 : -1; } // trees and rocks come down from the hill
export function buildTerrain(least = 1) { // least: smallest triangles, in metres
  return meshTerrain(height, (x, z) => {
    const n = near(x, z), d = n ? n.d : 99; if (d < 6) return least; if (d < 15) return Math.max(2, least); if (d < 30) return 4; if (d < 40) return 8;
    const dx = Math.max(0, Math.abs(x - 60) - 260), dz = Math.max(0, Math.abs(z - 60) - 800), o = Math.hypot(dx, dz); return river(x, z) < 26 && z < 0 && o < 200 ? 8 : o < 60 ? 16 : o < 620 ? 32 : 64;
  }, -2048, 2048, 64, .13);
}
// one vehicle wide: everyone hugs the wall, or takes turns through the gap
export const narrow = [{ a: E.a, b: E.b, lat: () => -E.out * 1.35 }, ...oneLane(blocks)];
export const soft = .72; // 0 = hard facets, 1 = fully smooth shading
export const fine = (x, z) => Math.abs(x - 20) < 330 && z > -860 && z < 1160; // small render chunks near the road

// ---------------------------------------------------------------- scatter
export const CABIN = { x: 92, z: -742, rot: 2.2 }; // the camp
export const solids = ['RockA', 'RockB', 'RockC', 'Parapet', 'Milestone', 'Stupa', 'Tent', 'Mani', 'Bottles', 'Yak'];
export function scatter() {
  const R = rng(21), out = {};
  const put = (t, x, z, o = {}) => (out[t] ||= []).push({ x, z, y: o.y ?? height(x, z) - (o.sink || 0), ry: o.ry ?? R() * 6.283, s: o.s ?? 1, rx: o.rx || 0, rz: o.rz || 0, name: o.name, size: o.size });
  const side = (s, lat) => { const p = at(s); return { p, x: p.x + p.tz * lat, z: p.z - p.tx * lat, h: Math.atan2(p.tx, p.tz) }; }, dist = (x, z) => near(x, z)?.d ?? 99;
  const wall = (s) => { const a = side(s, 8), b = side(s, -8); return height(a.x, a.z) > height(b.x, b.z) ? 1 : -1; }; // which side the hill is on
  for (let i = 0; i < 5200; i++) { // scree, mostly resting on the slopes between the loops
    const near_ = i < 3600, x = near_ ? -150 + R() * 300 : -420 + R() * 840, z = near_ ? -340 + R() * 1250 : -900 + R() * 2000, n = near(x, z), d = n ? n.d : 99, w = n ? track[n.i].w : 4; if (d < w + 1.1 || Math.hypot(x - CABIN.x, z - CABIN.z) < 13) continue;
    const s = R() ** 4; if (fbm(x / 26, z / 26, 2) < -.12 + R() * .3 - (d < 9 ? .15 : 0)) continue; const k = .2 + s * (d > 13 ? 2.6 : .75); put(['RockA', 'RockB', 'RockC'][i % 3], x, z, { s: k, sink: .1 + k * .22, rx: (R() - .5) * .7, rz: (R() - .5) * .7 });
  }
  for (let i = 0; i < 900; i++) { const x = -260 + R() * 560, z = -860 + R() * 520, y = height(x, z), r = river(x, z); if (dist(x, z) < 6 || y < .5 || r > 85 || y > 16) continue; if (R() < .55) put(R() < .5 ? 'BushA' : 'BushB', x, z, { s: .5 + R() * .7 }); else put('RockB', x, z, { s: .15 + R() ** 3 * .9, sink: .06 }); }
  for (let i = 0; i < 70; i++) { const p = side(lerp(K.a + 3, K.b - 3, R()), (R() - .5) * 7.4), k = .2 + R() * .26; put(['RockA', 'RockB'][i % 2], p.x, p.z, { s: k, sink: k * .12 }); }
  for (let s = 250; s < PASS - 60; s += 250) { if (sections.some((c) => s > c.a - 5 && s < c.b + 5)) continue; const w = wall(s), p = side(s, w * (at(s).w + .25)); put('Milestone', p.x, p.z, { ry: p.h + Math.PI, sink: .05 }); }
  for (const b of bends) { // whitewashed stones round the outside, with gaps, and a number board on the way in
    const o = b.left ? -1 : 1; for (let i = 0; i < 13; i++) { if (hash(b.k * 7, i) < (b.left ? .5 : .22)) continue; const a = -1.35 + i * .225, r = RAD + 5.35, x = b.x + o * Math.cos(a) * r, z = b.z + Math.sin(a) * r; put('Parapet', x, z, { y: at(near(x, z).s).y - .06, ry: Math.atan2(-o * Math.sin(a), Math.cos(a)) }); }
    const s = b.a - 17, p = side(s, wall(s) * (at(s).w + .5)); put('Sign', p.x, p.z, { ry: p.h + Math.PI + .25 * wall(s), name: `Loop ${b.k + 1} of ${LOOPS}`, sink: .05 });
  }
  for (const c of sections) if (c.name !== 'Nakee La' && c.name !== 'Cold Stream') { const s = c.a - 5, w = wall(s), p = side(s, w * (at(s).w + .45)); put('Sign', p.x, p.z, { ry: p.h + Math.PI + .25 * w, name: c.name, sink: .05 }); }
  const gate = (s, name, lat) => { const p = side(s, lat); put('Board', p.x, p.z, { ry: p.h + Math.PI - .22 * Math.sign(lat), name, sink: .05 }); };
  gate(96, ['GATA LOOPS', '21 hairpins ahead'], -6.4); gate(PASS - 4, ['NAKEE LA', '4739 m   15547 ft'], 7.2);
  for (const s of [PASS - 16, PASS + 6, PASS + 26]) { const p = side(s, 0); put('Flags', p.x, p.z, { ry: p.h, y: p.p.y }); }
  { const p = side(PASS + 16, -11); put('Stupa', p.x, p.z, { ry: p.h, sink: .1 }); }
  { // what travellers leave on this road: the bottles at the first loop, mani walls, cairns, flags over the loops, and Himank's signs
    const face = (s, lat) => { const p = side(s, lat), g = Math.sign(lat); return { ...p, ry: Math.atan2(-p.p.tz * g, p.p.tx * g) }; };
    { const s = bends[0].a - 34, w = wall(s), p = face(s, w * (at(s).w + 3.2)); put('Bottles', p.x, p.z, { ry: p.ry, sink: .08 }); const q = side(s - 9, w * (at(s).w + 6)); put('Stupa', q.x, q.z, { ry: q.h, sink: .1, s: .7 }); }
    for (const [s, l] of [[150, -9], [300, 8.5], [PASS - 70, -8]]) { const p = side(s, l); put('Mani', p.x, p.z, { ry: p.h, sink: .12 }); }
    for (const [x, z] of [[14, -8], [-9, 11]]) { const q = { x: CABIN.x + x, z: CABIN.z + z }; put('Stupa', q.x, q.z, { ry: CABIN.rot, sink: .1, s: .55 }); }
    for (const [x, z, r] of [[22, 6, .8], [27, 1, 2.6]]) put('Yak', CABIN.x + x, CABIN.z + z, { ry: r, sink: .03 }); // grazing by the camp
    for (let i = 0; i < 14; i++) { const s = PASS - 40 + i * 6, l = (i % 2 ? 1 : -1) * (at(s).w + 2 + 5 * R()), p = side(s, l); put('Cairn', p.x, p.z, { s: .7 + .6 * R(), sink: .05 }); }
    for (const k of [3, 8, 13, 18]) { const b = bends[k], o = b.left ? -1 : 1, x = b.x + o * (RAD + 7.5), z = b.z; put('Cairn', x, z, { s: 1.1, sink: .05 }); }
    for (const k of [0, 5, 10, 15, 20]) { const s = bends[k].a - 9, p = side(s, 0); put('Flags', p.x, p.z, { ry: p.h, y: p.p.y }); }
    const SAY = [['BE GENTLE', 'ON MY CURVES'], ['AFTER WHISKY', 'DRIVING RISKY'], ['PEEP PEEP', "DON'T SLEEP"], ['HIGH ALTITUDE', 'GO SLOW'], ['PROJECT HIMANK', 'ROADS OF THE ROOF'], ['I AM CURVACEOUS', 'BE SLOW']];
    SAY.forEach((name, i) => { const s = bends[2 + i * 3].b + 14, w = wall(s), p = side(s, w * (at(s).w + 1.2)); put('Board', p.x, p.z, { ry: p.h + Math.PI - .22 * w, name, sink: .05 }); });
  }
  dress(out, blocks, { at, height, wall, edge: .45 });
  for (const [x, z, r] of [[0, 0, 0], [7.5, -3, .5], [-6, 5, -.6]]) put('Tent', CABIN.x + x, CABIN.z + z, { ry: CABIN.rot + r, sink: .05 });
  return out;
}

// ---------------------------------------------------------------- hooks for the rest of the game
export const water = { x: 60, z: -60, s: 1800, n: 512 };
export const grass = { x: 60, z: -620, s: 460, n: 330000, ok: (x, z, y) => y > .5 && y < 13 && river(x, z) < 70 + 20 * noise(x / 20, z / 20) && fbm(x / 17 + 5, z / 17, 2) > -.05 };
export const air = [ // thinner, bluer air; the sun swings round to light the face you climb
  { zen: [.04, .14, .50], fog: .0005, fall: .003, sun: [1, .74, .48], hor: [.96, .68, .42], power: 9, env: .75 }, { zen: [.03, .055, .20], fog: .0009, fall: .004, power: 3.2 },
  { zen: [.10, .24, .56], hor: [.80, .70, .62], fog: .0009, fall: .005, power: 5.4 }, { zen: [.025, .12, .52], hor: [.40, .62, .94], fog: .00042, fall: .003, power: 7.4, env: .62, exp: .74 },
  { zen: [.005, .010, .034], hor: [.022, .036, .078], fog: .0007, fall: .003, cloud: .20 }, // the clearest stars
];
export const grade = { sat: 1.16, con: .2, lo: [.93, .98, 1.1], hi: [1.06, 1, .92] }; // Ladakh light: hard sun, rust and ochre, cobalt in the shadows
export const hour = 6.7, sun = [-148, -122, -92, -58, -40, -30], moon = -70; // set off at dawn, reach the pass towards evening
export const metres = (y) => Math.round(4190 + y * 549 / 425);
export const climb = (y) => clamp(y / 425); // 0 at the river, 1 at the pass
export const place = (s) => { const b = bends.findLast((c) => s > c.a - 20); return !b ? 'River camp' : s > bends[20].b + 60 ? s > PASS - 30 ? 'Nakee La' : 'To the pass' : `Loop ${b.k + 1} of ${LOOPS}`; };
export const progress = (s) => clamp(s / PASS);
export const attract = bends[6].b + 10;
export const lobby = { s: 214, l: -26, a: 3.665 }; // a flat place, wide enough for four trucks: along the road, to the side, which way they face
