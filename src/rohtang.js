// Manali to Rohtang: orchards and the Beas, a steel bridge, deodar forest hairpins, a waterfall
// across the road, then open meadows to the pass. Same interface as gata.js; one way, s = 0 to track.L.
import { clamp, lerp, smooth, rng, hash, noise, fbm, resample, nearest, meshTerrain } from './util.js';
import { roadBlocks, holes, oneLane, dress } from './blocks.js';

export const id = 'rohtang', region = 'Himachal Pradesh', title = 'Manali to Rohtang', lede = 'Deodar forest, wet hairpins, green meadows.';
export const star = 'hrtc'; // one HRTC bus, the hill's own: it comes up behind you and does not wait
export const open = true, far = 5200, bound = 1950, start = 40, LOW = 7, LOOPS = 12; // the first LOW hairpins are in the forest
const RAD = 12.5, ZA = -470, GA = 60, ZB = 302.5, GB = 56;

// ---------------------------------------------------------------- road
const spline = (P) => {
  const out = []; for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 60; k++) { const t = k / 60, f = (j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push([f(0), f(1)]); }
  } return out;
};
export const bends = Array.from({ length: LOOPS }, (_, k) => { const left = k < LOW ? k % 2 === 0 : (k - LOW) % 2 === 0, wide = k < LOW ? 128 : 96; return { k, left, x: (left ? -1 : 1) * (wide + 20 * noise(k * 1.7, 3)), z: k < LOW ? ZA + k * GA : ZB + (k - LOW) * GB }; });
const raw = spline([[150, -1230], [146, -1160], [152, -1060], [146, -960], [126, -898], [100, -880.9], [82, -873.4], [64, -866], [46, -858.6], [28, -851.1], [-4, -836], [-52, -790], [-72, -700], [-30, -612], [50, -572], [108, -546], [122, -514], [96, -489], [45, -483], [-30, -482.5], [bends[0].x, -482.5]]);
const arc = (b) => { for (let i = 0; i <= 24; i++) { const a = -Math.PI / 2 + Math.PI * i / 24; raw.push([b.x + (b.left ? -1 : 1) * Math.cos(a) * RAD, b.z + Math.sin(a) * RAD]); } };
const legs = (from, to) => { for (let k = from; k <= to; k++) { arc(bends[k]); if (k === to) break; const a = raw.at(-1), c = bends[k + 1], b = [c.x, c.z - RAD], bow = (k % 3 - 1) * 5 + 8 * noise(k * 2.3, 8); for (let i = 1; i < 40; i++) { const t = i / 40, e = Math.sin(Math.PI * t) ** 2; raw.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) + e * (bow + 7 * Math.sin(Math.PI * 2 * t + k))]); } } };
legs(0, LOW - 1);
raw.push(...spline([[bends[LOW - 1].x, -97.5], [-30, -97], [60, -92], [130, -62], [168, 8], [158, 90], [174, 168], [148, 240], [88, 280], [10, 290], [bends[LOW].x, 290]]).slice(1));
legs(LOW, LOOPS - 1);
raw.push(...spline([[bends[LOOPS - 1].x, 539], [-10, 541], [66, 552], [118, 592], [122, 656], [78, 722], [30, 780], [2, 850], [-16, 920], [-28, 990], [-34, 1070]]).slice(1));
export const track = resample(raw, false, 3);
const L = track.L; export const at = (s) => track[clamp(Math.round(s / L * (track.length - 1)), 0, track.length - 1)];
export const near = nearest(track, 40);
{ let i = 0; for (const b of bends) { const inside = (p) => Math.hypot(p.x - b.x, p.z - b.z) < RAD + 1.5 && (p.x - b.x) * (b.left ? -1 : 1) > -.5; while (!inside(track[i])) i++; b.a = track[i].s; while (inside(track[i])) i++; b.b = track[i].s; b.s = (b.a + b.b) / 2; } }
const closest = (x, z, a = 0, b = L) => track.reduce((m, p) => p.s >= a && p.s <= b && Math.hypot(p.x - x, p.z - z) < Math.hypot(m.x - x, m.z - z) ? p : m, at(a)).s;

// ---------------------------------------------------------------- the Beas
const RIVER = [[-190, -2100], [-120, -1560], [-10, -1250], [46, -1020], [64, -866], [116, -740], [214, -600], [300, -440], [340, -180], [336, 110], [385, 500], [440, 900], [520, 2100]];
export function river(x, z) { let m = 1e9; for (let i = 0; i < RIVER.length - 1; i++) { const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; }
export const gorge = (z) => { const i = Math.max(1, RIVER.findIndex((p) => p[1] >= z)), a = RIVER[i - 1], b = RIVER[i]; return lerp(a[0], b[0], clamp((z - a[1]) / (b[1] - a[1]))); };
const CROSS = closest(64, -866, 0, 700), SPAN = 21; // bridge centre and half-length
const FALL = closest(163, 48, bends[LOW - 1].b, bends[LOW].a), PASS = closest(-16, 920, bends[LOOPS - 1].b);
export const marks = { BRIDGE: [CROSS - SPAN, CROSS + SPAN], FALL, PASS };
const leg = (k, u = 24, v = 24) => ({ a: bends[k].b + u, b: bends[k + 1].a - v });

// ---------------------------------------------------------------- rough stretches
const PI2 = Math.PI * 2, POOLS = leg(1), RUTS = leg(3), WASH = leg(5), SLUSH = leg(8);
export const pools = []; // potholes full of rain: metres along, metres left, radius
for (let u = 6; u < POOLS.b - POOLS.a - 6; u += 4.4) for (let j = 0; j < 2; j++) if (hash(u * 10 | 0, j) < .62) pools.push({ u: u + 2.6 * hash(j, u | 0), l: (j ? 1 : -1) * (.5 + 2.1 * hash(u | 0, j + 5)), r: .75 + .75 * hash(u | 0, j + 9) });
export const sections = [
  { name: 'Beas Bridge', hint: 'Steel deck. Straight and slow', a: CROSS - SPAN - 12, b: CROSS + SPAN + 6, v: 9, f: () => 0 },
  { name: 'Rain Holes', hint: 'Nobody knows how deep', ...POOLS, v: 8, f: (u, l) => { let y = 0; for (const p of pools) if (Math.abs(p.u - u) < 3) { const r = Math.hypot(u - p.u, l - p.l) / p.r; if (r < 1.5) y = Math.min(y, -.16 * Math.exp(-(r ** 4) * 1.3)); } return y; } },
  { name: 'Monsoon Ruts', hint: 'Let the wheels find their way', ...RUTS, v: 7, f: (u, l) => -.15 * Math.exp(-((Math.abs(l + .5 * Math.sin(u / 11)) - .85) ** 2) / .10) * (.6 + .4 * noise(u / 5, 2)) + .07 * noise(u * .5, l * .6) },
  { name: 'Corrugations', hint: 'Rattle the dampers', ...WASH, v: 11, f: (u) => .06 * Math.sin(PI2 * u / 2.9) },
  { name: 'Rahala Falls', hint: 'The waterfall has the right of way', a: FALL - 26, b: FALL + 26, v: 6, f: (u, l) => .10 * noise(u * .8, l * .8 + 40) - .16 * Math.exp(-((u - 26) ** 2) / 22) },
  { name: 'Marhi Slush', hint: 'Keep the engine pulling', ...SLUSH, v: 7, f: (u, l) => .20 * Math.sin(PI2 * u / 10.5) * clamp(l / 1.6, -1, 1) + .06 * noise(u * .7, l * .7) },
  { name: 'Rohtang La', hint: '3,978 metres. Ladakh is over there', a: PASS - 22, b: PASS + 60, v: 6, f: () => 0 },
];
export const sectionAt = (s) => sections.find((c) => s >= c.a - 4 && s <= c.b);
// fallen deodars in the forest, rockfalls and flooded pits above; a few legs are left clear for overtaking
export const blocks = roadBlocks([[205, 'tree'], [300, 'pits'], [640, 'tree'], [880, 'rocks'], [1050, 'pits'], [1365, 'tree'], [1960, 'weave'], [2660, 'tree'], [3165, 'tree'], [3270, 'pits'], [3560, 'rocks'], [3720, 'weave'], [4045, 'tree'], [4550, 'pits'], [4790, 'weave'], [5060, 'pits'], [5200, 'rocks'], [5350, 'weave']]);
export const pit = holes(blocks);
const TOP = 322;
{
  const knots = [[0, 5.6], [CROSS - 60, 5], [CROSS + 45, 5], [bends[0].a, 15], [bends[LOW - 1].b, 158], [bends[LOW].a, 184], [bends[LOOPS - 1].b, 276], [PASS, TOP], [L + 1, TOP + 1]];
  let y = track.map(({ s }) => { const j = knots.findIndex((k) => k[0] > s), a = knots[j - 1], b = knots[j]; return lerp(a[1], b[1], (s - a[0]) / (b[0] - a[0])); });
  for (let pass = 0; pass < 2; pass++) y = y.map((_, i) => { let t = 0; for (let k = -12; k <= 12; k++) t += y[clamp(i + k, 0, y.length - 1)]; return t / 25; });
  track.forEach((p, i) => { p.y = y[i]; const b = bends.find((c) => p.s > c.a - 16 && p.s < c.b + 16), turn = b ? smooth(b.a - 16, b.a, p.s) * (1 - smooth(b.b, b.b + 16, p.s)) : 0; p.w = 3.9 + 1.1 * turn; p.o = lerp(24, 15, smooth(bends[0].a - 80, bends[0].a, p.s)); });
}

// ---------------------------------------------------------------- white water: lines running down the hill
export const falls = [];
{ // the big one crosses the road; the others are for looking at
  const p = at(FALL), run = (x0, z0, x1, z1, w) => { const P = [], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5); for (let i = 0; i <= n; i++) { const t = i / n; P.push([lerp(x0, x1, t) + 2.2 * noise(i / 9, w) * smooth(0, .2, t), lerp(z0, z1, t) + 3 * noise(i / 8, w + 7) * Math.min(1, Math.abs(lerp(x0, x1, t) - p.x) / 12)]); } falls.push({ P, w }); };
  run(p.x - 96, p.z - 6, p.x + 150, p.z + 10, 5.2);
  run(g0(-700) + 560, -690, g0(-700) + 60, -720, 8); run(g0(-1040) - 540, -1010, g0(-1040) - 70, -1030, 7); run(g0(330) + 330, 300, g0(330) + 10, 330, 9);
}
function g0(z) { return gorge(z); }
const wet = new Map(); for (const f of falls) for (const q of f.P) { const i = q[0] >> 4, j = q[1] >> 4; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = (i + a) * 4096 + j + b; (wet.get(k) || wet.set(k, []).get(k)).push(q[0], q[1], f.w); } }
export const stream = (x, z) => { const l = wet.get((x >> 4) * 4096 + (z >> 4)); let m = 99; if (l) for (let i = 0; i < l.length; i += 3) m = Math.min(m, Math.hypot(l[i] - x, l[i + 1] - z) - l[i + 2] / 2); return m; }; // metres from the edge of the nearest fall

// ---------------------------------------------------------------- mountain
const Z1 = -560, NZ = 1800, line = new Float32Array(NZ), edge = new Float32Array(NZ); // hillside height and cliff line for each metre of z
{
  const n = new Float32Array(NZ); for (const p of track) if (p.s > bends[0].a - 90) { const i = Math.round(p.z - Z1); if (i >= 0 && i < NZ) { line[i] += p.y; n[i]++; } if (p.s > bends[LOW - 1].b + 60 && p.s < bends[LOW].a - 60 && i >= 0) edge[i] = p.x; }
  let last = 12; for (let i = 0; i < NZ; i++) { if (n[i]) last = line[i] / n[i]; else if (i > 1550) last += .06; line[i] = last; } let e = 150; for (let i = 0; i < NZ; i++) e = edge[i] ||= e; for (let i = NZ - 1; i >= 0; i--) if (i + Z1 < -80) edge[i] = edge[i + 1];
  const blur = (A, w) => { const c = A.slice(); for (let i = 0; i < NZ; i++) { let t = 0; for (let k = -w; k <= w; k++) t += c[clamp(i + k, 0, NZ - 1)]; A[i] = t / (2 * w + 1); } }; blur(line, 22); blur(line, 22); blur(edge, 10);
}
const ridge = (x, z, k) => { const r = clamp(1 - Math.abs(fbm(x / k + 40, z / k, 3)) * 2.3); return r * r; };
function base(x, z) {
  const g = gorge(z), floor = 2.8 + 1.5 * noise(x / 40, z / 40) + .25 * noise(x / 7, z / 7), rd = ridge(x, z, 430), up = smooth(-640, -440, z), i = clamp(z - Z1 | 0, 0, NZ - 1), d = Math.abs(x - g - (x > g ? 0 : -20)); let h;
  // lower valley: flat fields by the river, then forested slopes
  const low = floor + 7 * smooth(70, 190, d) + smooth(150, 800, d) * (250 + 300 * rd) + smooth(120, 300, d) * 14 * fbm(x / 45, z / 45, 2);
  if (x < g) {
    const cliff = smooth(-120, -50, z) * (1 - smooth(190, 260, z)), r = lerp(218 + 12 * noise(z / 50, 4), edge[i] + 10, cliff);
    let top = line[i] + 5 * fbm(x / 42, z / 42, 2) + cliff * 48 * smooth(edge[i] - 8, edge[i] - 52, x) + smooth(-190, -640, x) * (160 + 280 * rd) + 12 * smooth(-160, -230, x);
    if (z > 600) top += smooth(600, 960, z) * smooth(40, 320, Math.abs(x + 10)) * (110 + 250 * rd);
    const t = clamp((x - r) / (g - 18 - r)); h = floor + (top - floor) * (1 - t) ** 1.9 + (t > 0 && t < 1 ? 40 * t * (1 - t) * fbm(x / 22, z / 22, 2) : 0);
  } else { const t = clamp((x - g - 18) / 360); h = floor + (240 + 330 * rd + .3 * Math.max(0, z)) * (1 - (1 - t) ** 1.7) + 12 * t * fbm(x / 40, z / 40, 2); }
  h = lerp(low, h, up);
  const R = Math.hypot(x, z - 50), far_ = smooth(900, 1800, R), a = Math.atan2(z - 50, x), gap = smooth(.25, .85, Math.abs(Math.atan2(Math.sin(a + 1.2), Math.cos(a + 1.2)))); // high snow peaks all round, lower to the south
  if (far_) h += far_ * lerp(smooth(230, 640, d), 1, smooth(-800, -420, z)) * (lerp(50, 230, gap) + lerp(100, 460, gap) * rd + 40 * fbm(x / 120, z / 120, 2));
  const st = stream(x, z); if (st < 9) h -= 2.6 * (1 - smooth(-1, 8, st)) * (1 + .5 * noise(x / 4, z / 4));
  return lerp(-2.6, h, smooth(6, 19, river(x, z)));
}
// ---------------------------------------------------------------- the diversion below loop 1
// Shut for road work on the way up. Come back down from the pass and a lorry has turned over across the road below it,
// so the diversion is open: a dirt track into the hillside, and a tunnel through to the next trip (portal.js, main.js).
const DJ = bends[0].a - 46, DW = 3.2, DB = 50, DE = 82; // where it leaves the road, half its width, where the tunnel begins and ends
const DET = (() => {
  const p = at(DJ), up = (l) => base(p.x + p.tz * l, p.z - p.tx * l), g = up(14) > up(-14) ? 1 : -1, knots = [[0, 0], [9, -3], [21, -7], [36, -10], [52, -11.5], [70, -12], [90, -12]];
  const pts = knots.map(([l, b]) => [p.x + p.tz * g * (l + p.w * .4) - p.tx * b, p.z - p.tx * g * (l + p.w * .4) - p.tz * b]), out = []; let u = 0;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < 20; k++) { const t = k / 20, f = (j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t), x = f(0), z = f(1);
      if (out.length) u += Math.hypot(x - out.at(-1).x, z - out.at(-1).z); out.push({ x, z, u }); } }
  out.forEach((q, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; q.tx = (b.x - a.x) / l; q.tz = (b.z - a.z) / l; q.y = p.y + .02 * q.u; q.w = DW; });
  const cx = out.reduce((t, q) => t + q.x, 0) / out.length, cz = out.reduce((t, q) => t + q.z, 0) / out.length; return { pts: out, cx, cz, r: Math.max(...out.map((q) => Math.hypot(q.x - cx, q.z - cz))) + 34, g };
})();
const dnear = (x, z) => { if (Math.hypot(x - DET.cx, z - DET.cz) > DET.r) return null; let m = null, md = 1e9; for (const q of DET.pts) { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < md) { md = d; m = q; } } return { q: m, d: Math.sqrt(md), u: m.u, y: m.y }; };
const dpath = (u) => { const P = DET.pts, i = P.findIndex((q) => q.u >= u); return P[i < 0 ? P.length - 1 : i]; };
export const portal = { a: DB, b: DE, go: DB + 9, path: dpath, where: (x, z) => { const q = dnear(x, z); return q && q.d < DW + 1.2 ? q.u : -1; }, gate: { junction: DJ, block: DJ - 22, top: () => PASS, g: DET.g }, to: 'mumbai', name: ['ATAL TUNNEL', 'NEXT TRIP: MUMBAI'], caption: ['Next trip', null, 'Out through the Atal Tunnel'] };
export const drive = (x, z) => { const q = dnear(x, z); return !!q && q.d < DW + 1 && q.u < DE; }; // the diversion counts as road
export const dirt = (x, z) => { const q = dnear(x, z); if (!q || q.u > DE) return 0; const n = near(x, z); if (n && n.d < at(n.s).w) return 0; return 1 - smooth(DW - .8, DW + 1 + .6 * noise(x / 3, z / 3), q.d); };
export const roofAt = (x, z, y) => { const q = dnear(x, z); return !!q && q.u > DB + 1 && q.u < DE && q.d < DW + 1.4 && y < q.y + 6.4; };
export function height(x, z) {
  const h = road(x, z), q = dnear(x, z); if (!q) return h; const n = near(x, z); if (n && n.d < at(n.s).w + 1.2) return h; // the main road comes first
  if (q.u > DB - 3) return lerp(q.y, Math.max(h, q.y + 9), smooth(DW + 2.6, DW + 4.4, q.d)); // into the hill: straight walls, the tunnel's roof over them
  return lerp(q.y, h, smooth(DW + 1.2, DW + 9, q.d));
}
function road(x, z) {
  const h = base(x, z), n = near(x, z); if (!n || n.d > 26 || (n.s > CROSS - SPAN && n.s < CROSS + SPAN)) return h; // the bridge stands clear of the ground
  const p = track[n.i], q = track[clamp(n.i + (n.s >= p.s ? 1 : -1), 0, track.length - 1)]; let y = lerp(p.y, q.y, clamp(Math.abs(n.s - p.s)));
  const al = Math.abs(n.lat), sec = sections.find((c) => n.s >= c.a && n.s <= c.b);
  if (sec) y += sec.f(n.s - sec.a, n.lat) * smooth(sec.a, sec.a + 5, n.s) * (1 - smooth(sec.b - 5, sec.b, n.s)) * (1 - smooth(p.w + 1, p.w + 3, al));
  y -= pit(n.s, n.lat); y += Math.exp(-((al - .82) ** 2) / .12) * -.03 + .028 * noise(x * .7, z * .7) - .28 * Math.exp(-((al - p.w - 1.5) ** 2) / .4) * (h > y ? 1 : 0); // a drain on the hill side
  return lerp(y, h, smooth(p.w + (h > y ? 1.9 : 1.1), p.o, n.d));
}
{ const up = (s, l) => { const p = at(s); return height(p.x + p.tz * l, p.z - p.tx * l); }; for (const b of blocks) b.side ||= up(b.s, 8) > up(b.s, -8) ? 1 : -1; } // trees and rocks come down from the hill
export function buildTerrain(least = 1) { // least: smallest triangles, in metres
  return meshTerrain(height, (x, z) => {
    const dq = dnear(x, z); if (dq && dq.d < 9) return least; if (dq && dq.d < 18) return Math.max(2, least);
    const n = near(x, z), d = n ? n.d : 99; if (d < 6.5) return least; if (d < 15) return Math.max(2, least); if (d < 30) return 4; if (d < 40) return 8; const st = stream(x, z); if (st < 14) return 4;
    const o = Math.hypot(Math.max(0, Math.abs(x - 60) - 280), Math.max(0, Math.abs(z + 80) - 960)); return river(x, z) < 26 && z < -420 && o < 200 ? 8 : o < 60 ? 16 : o < 620 ? 32 : 64;
  }, -2048, 2048, 64, .13);
}
export const narrow = oneLane(blocks); // one vehicle at a time through the gaps
export const soft = .78;
export const fine = (x, z) => Math.abs(x - 40) < 350 && z > -1280 && z < 1120;

// ---------------------------------------------------------------- scatter
export const CABIN = { x: 196, z: -1112, rot: -1.5 }; // first house of the village
export const models = ['ladakh', 'himachal', 'highroad'];
export const solids = ['RockA', 'RockB', 'RockC', 'Parapet', 'Milestone', 'House', 'Deck', 'Truss', 'Dhaba', 'Suits', 'Yak'], trunks = ['Deodar', 'DeodarB', 'Apple', 'Walnut'], canopy = 24;
export function scatter() {
  const R = rng(33), out = {};
  const put = (t, x, z, o = {}) => (out[t] ||= []).push({ x, z, y: o.y ?? height(x, z) - (o.sink || 0), ry: o.ry ?? R() * 6.283, s: o.s ?? 1, rx: o.rx || 0, rz: o.rz || 0, name: o.name });
  const side = (s, lat) => { const i = clamp(Math.floor(s / L * (track.length - 1)), 0, track.length - 2), t = clamp(s / L * (track.length - 1) - i), q0 = track[i], q1 = track[i + 1], p = { ...q0 }; for (const k of ['x', 'z', 'y', 'tx', 'tz']) p[k] = lerp(q0[k], q1[k], t); return { p, x: p.x + p.tz * lat, z: p.z - p.tx * lat, h: Math.atan2(p.tx, p.tz) }; }, dist = (x, z) => Math.min(near(x, z)?.d ?? 99, (dnear(x, z)?.d ?? 99) - 1.5); // keep clear of the diversion too
  const wall = (s) => { const a = side(s, 8), b = side(s, -8); return height(a.x, a.z) > height(b.x, b.z) ? 1 : -1; };
  const homes = [[0, 0, 0], [26, 34, .3], [-2, 62, -.25], [34, -30, .5], [22, 96, .1], [-104, 24, 2.9], [-118, 74, 3.3]].map(([x, z, r]) => ({ x: CABIN.x + x, z: CABIN.z + z, ry: CABIN.rot + r })).filter((h) => dist(h.x, h.z) > 11 && river(h.x, h.z) > 26);
  const free = (x, z, r) => homes.every((h) => Math.hypot(h.x - x, h.z - z) > r) && !falls.some((f) => f.P.some((q, i) => i % 4 === 0 && Math.hypot(q[0] - x, q[1] - z) < f.w + 2));
  for (const h of homes) put('House', h.x, h.z, { ry: h.ry, sink: .1 });
  for (let i = 0; i < 30000; i++) { // forest, thickest beside the road, thinning out into meadow
    const close = i < 17000; let x, z; if (close) { const p = side(R() * L, (R() < .5 ? -1 : 1) * (7 + 105 * R() ** 1.15)); x = p.x; z = p.z; } else { x = -760 + R() * 1640; z = -1500 + R() * 2300; }
    const d = dist(x, z); if (d < 7.4 || river(x, z) < 25) continue; const y = height(x, z), line_ = y + 26 * noise(x / 45, z / 45); if (y < 1.5 || line_ > 176 + (close ? 0 : 20)) continue;
    const field = y < 16 && z < -560 && x > gorge(z) - 190 && x < gorge(z) + 210; if (fbm(x / 48 + 9, z / 48, 3) < (field ? .16 : -.30) + R() * .34 + .5 * smooth(120, 176, line_)) continue;
    if (Math.abs(height(x + 3, z) - y) + Math.abs(height(x, z + 3) - y) > 7 || !free(x, z, 12)) continue; const q = R();
    put(field ? (q < .5 ? 'Walnut' : 'Deodar') : q < .06 && y < 90 ? 'Walnut' : q < .62 ? 'Deodar' : 'DeodarB', x, z, { s: .7 + R() ** 1.6 * .75, sink: .2, rx: (R() - .5) * .07, rz: (R() - .5) * .07 });
  }
  for (const [x0, z0] of [[188, -1010], [10 - 80, -1120]]) for (let a = 0; a < 9; a++) for (let b = 0; b < 8; b++) { const x = x0 + a * 7 + (R() - .5) * 1.6, z = z0 + b * 7.5 + (R() - .5) * 1.6; if (dist(x, z) > 7.5 && river(x, z) > 25 && free(x, z, 9) && height(x, z) < 26) put('Apple', x, z, { s: .85 + R() * .35, sink: .05 }); }
  for (let i = 0; i < 5200; i++) { // boulders, ferns, flowers
    const p = side(R() * L, (R() < .5 ? -1 : 1) * (5.6 + 46 * R() ** 1.3)), { x, z } = p, d = dist(x, z); if (d < 5.6 || !free(x, z, 8)) continue; const y = height(x, z), q = R(), high = smooth(150, 190, y); if (y < -.8) continue;
    if (y < .9 || q < .16 + .10 * high) put(['RockA', 'RockB', 'RockC'][i % 3], x, z, { s: .2 + R() ** 3 * (d > 11 ? 2.4 : .7), sink: .12, rx: (R() - .5) * .5, rz: (R() - .5) * .5 });
    else if (q < .62 - .38 * high) put(R() < .75 ? 'Fern' : 'BushA', x, z, { s: .6 + R() * .8, sink: .03 });
    else if (high > .1 || R() < .25) for (let k = 0; k < 5; k++) { const fx = x + (R() - .5) * 5, fz = z + (R() - .5) * 5; if (dist(fx, fz) > 5.3) put(['FlowerA', 'FlowerB', 'Lupin'][i % 3], fx, fz, { s: .8 + R() * .7 }); }
  }
  for (let i = 0; i < 900; i++) { const x = gorge(0) - 420 + R() * 560, z = 560 + R() * 560, d = dist(x, z); if (d > 6 && height(x, z) > 150) put(['RockA', 'RockB', 'RockC'][i % 3], x, z, { s: .25 + R() ** 3 * 2.2, sink: .2, rx: (R() - .5) * .6, rz: (R() - .5) * .6 }); }
  for (const f of falls) f.P.forEach((q, i) => { if (i % 2) return; for (const o of [-1, 1]) { const x = q[0] + (R() - .5) * 4, z = q[1] + o * (f.w / 2 + R() * 3.4); if (dist(x, z) > 5.5 && R() < .75) put(['RockA', 'RockB', 'RockC'][i / 2 % 3], x, z, { s: .5 + R() ** 2 * f.w * .28, sink: .35, rx: (R() - .5) * .8, rz: (R() - .5) * .8 }); } });
  for (let i = 0; i < 26; i++) { const p = side(FALL + (R() - .5) * 22, (R() < .5 ? -1 : 1) * (5.2 + R() * 4)); put(['RockA', 'RockB'][i % 2], p.x, p.z, { s: .4 + R() * 1.1, sink: .2 }); }
  { // the bridge is dead straight, from bank to bank
    const A = at(CROSS - SPAN), B = at(CROSS + SPAN), l = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / l, uz = (B.z - A.z) / l, mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, ry = Math.atan2(ux, uz);
    for (let i = 0; i < 6; i++) { const t = (i - 2.5) * 7.4, x = mx + ux * t, z = mz + uz * t; put('Deck', x, z, { ry, y: 5.03 }); for (const o of [3.3, -3.3]) put('Truss', x + uz * o, z - ux * o, { ry, y: 5.03 }); }
  }
  for (const p of pools) { const q = side(POOLS.a + p.u, p.l); put('Puddle', q.x, q.z, { s: p.r * 1.02, y: q.p.y - .075 }); }
  for (let i = 0; i < 16; i++) { const q = side(RUTS.a + 10 + R() * (RUTS.b - RUTS.a - 20), (R() < .5 ? -1 : 1) * .85); put('Puddle', q.x, q.z, { s: .45 + R() * .35, y: q.p.y - .10 }); }
  for (let s = 250; s < PASS - 60; s += 250) { if (sections.some((c) => s > c.a - 5 && s < c.b + 5)) continue; const w = wall(s), p = side(s, w * (at(s).w + 2.4)); put('Milestone', p.x, p.z, { ry: p.h + Math.PI, sink: .05 }); }
  for (const b of bends) {
    const o = b.left ? -1 : 1; for (let i = 0; i < 14; i++) { if (hash(b.k * 7 + 3, i) < .12) continue; const a = -1.4 + i * .215, r = RAD + 5.6, x = b.x + o * Math.cos(a) * r, z = b.z + Math.sin(a) * r; put('Parapet', x, z, { y: at(near(x, z).s).y - .06, ry: Math.atan2(-o * Math.sin(a), Math.cos(a)) }); }
    const s = b.a - 17, p = side(s, wall(s) * (at(s).w + 2.6)); put('Sign', p.x, p.z, { ry: p.h + Math.PI + .25 * wall(s), name: `Loop ${b.k + 1} of ${LOOPS}`, sink: .05 });
  }
  for (let s = bends[LOW - 1].b + 130; s < bends[LOW].a - 110; s += 3.1) if (Math.abs(s - FALL) > 7 && hash(s | 0, 3) > .18) { const p = side(s, -wall(s) * (at(s).w + .75)); put('Parapet', p.x, p.z, { ry: p.h, y: at(s).y - .06 }); }
  for (const c of sections) if (c.name !== 'Rohtang La') { const s = c.a - 5, w = wall(s), p = side(s, w * (at(s).w + 2.6)); put('Sign', p.x, p.z, { ry: p.h + Math.PI + .25 * w, name: c.name, sink: .05 }); }
  const gate = (s, name, lat) => { const p = side(s, lat); put('Board', p.x, p.z, { ry: p.h + Math.PI - .22 * Math.sign(lat), name, sink: .05 }); };
  gate(92, ['MANALI', 'Rohtang La 51 km'], -6.6); gate(bends[LOW].a - 60, ['MARHI', 'Last tea before the pass'], 6.8); gate(PASS - 4, ['ROHTANG LA', '3978 m   13050 ft'], 7.2);
  for (const s of [PASS - 16, PASS + 6, PASS + 26]) { const p = side(s, 0); put('Flags', p.x, p.z, { ry: p.h, y: p.p.y }); }
  { const p = side(PASS + 16, -11); put('Stupa', p.x, p.z, { ry: p.h, sink: .1 }); }
  { // people's places: Marhi's Maggi points and snow suits for hire, yaks for a photo at the top, cairns, and the Border Roads' signs
    const face = (s, lat) => { const p = side(s, lat), g = Math.sign(lat); return { ...p, ry: Math.atan2(-p.p.tz * g, p.p.tx * g) }; };
    const M = bends[LOW].a - 60; for (const [u, t] of [[-26, 'Dhaba'], [-12, 'Dhaba'], [2, 'Suits'], [14, 'Dhaba'], [26, 'Suits']]) { const s = M + u, w = wall(s), p = face(s, w * (at(s).w + (t === 'Suits' ? 3.2 : 5.4))); put(t, p.x, p.z, { ry: p.ry, y: p.p.y - .05 }); }
    for (const [u, l] of [[-50, 1], [-38, -1]]) { const s = PASS + u, w = wall(s) * l, p = face(s, w * (at(s).w + 3.4)); put('Suits', p.x, p.z, { ry: p.ry, y: p.p.y - .05 }); }
    for (const [u, l, r] of [[-30, 9, .4], [-24, 12, 2.2], [34, -10, 1.1], [40, -14, 4]]) { const p = side(PASS + u, l); put('Yak', p.x, p.z, { ry: p.h + r, sink: .03 }); }
    for (let i = 0; i < 12; i++) { const s = PASS - 10 + i * 4, l = (i % 2 ? 1 : -1) * (at(s).w + 4 + 7 * R()), p = side(s, l); put('Cairn', p.x, p.z, { s: .7 + .6 * R(), sink: .05 }); }
    const SAY = [['DARLING I LIKE YOU', 'BUT NOT SO FAST'], ['SAFETY ON ROAD', 'SAFE TEA AT HOME'], ['MOUNTAINS ARE PLEASURE', 'ONLY WHEN YOU DRIVE WITH LEISURE'], ['PROJECT DEEPAK', 'BORDER ROADS']];
    SAY.forEach((name, i) => { const s = bends[1 + i * 3].b + 14, w = wall(s), p = side(s, w * (at(s).w + 2.4)); put('Board', p.x, p.z, { ry: p.h + Math.PI - .22 * w, name, sink: .05 }); });
  }
  dress(out, blocks, { at, height, wall, edge: 2.6, puddles: true });
  return out;
}

// ---------------------------------------------------------------- hooks for the rest of the game
export const water = { x: 130, z: -700, s: 1800, n: 512 };
export const grass = { along: 34, n: 400000, ok: (x, z, y) => y > .9 && y < 300 && river(x, z) > 20 && (y > 150 || fbm(x / 13 + 5, z / 13, 2) > -.12) };
export const air = [ // damp mountain air: soft blue haze between the ridges
  { hor: [.86, .74, .56], fog: .0012, fall: .0045, power: 7.4 }, { fog: .0016, fall: .005 }, { hor: [.62, .66, .70], fog: .0022, fall: .0075 }, { zen: [.07, .20, .50], hor: [.50, .66, .80], fog: .0010, fall: .004, cloud: .55 }, { fog: .0012, fall: .004 },
];
export const grade = { sat: 1.02, con: .16, lo: [.93, .99, 1.08], hi: [1.05, 1, .93] }; // deodar dark, meadows soft, warm sun through cool mist
export const hour = 7.6, sun = [-148, -122, -92, -58, -40, -30], moon = -70;
export const metres = (y) => Math.round(2050 + Math.max(0, y - 5) * 1928 / (TOP - 5));
export const climb = (y) => clamp(y / TOP), thin = .14, loft = (k) => smooth(.55, 1, k); // engines lose less, and birds sing, until the trees end
export const place = (s) => { const b = bends.findLast((c) => s > c.a - 20); return !b ? (s < CROSS ? 'Manali' : 'Beas valley') : b.k === LOW - 1 && s > b.b + 60 ? 'Rahala Falls' : s > bends[LOOPS - 1].b + 60 ? s > PASS - 30 ? 'Rohtang La' : 'To the pass' : `Loop ${b.k + 1} of ${LOOPS}`; };
export const progress = (s) => clamp(s / PASS);
export const attract = CROSS - 4;
export const lobby = { s: 436, l: 0, a: 4.712 }; // a flat place, wide enough for four trucks: along the road, to the side, which way they face
