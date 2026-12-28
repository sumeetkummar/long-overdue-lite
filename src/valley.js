// The valley: a closed loop of suspension obstacles round a lake.
import { clamp, lerp, smooth, rng, hash, noise, fbm, meshTerrain } from './util.js';
import { roadBlocks, dress } from './blocks.js';

export const id = 'valley', title = 'The Valley', lede = 'A truck, four springs and a bad road.', start = 0, attract = 466, bound = 520, far = 1500;
export const solids = ['RockA', 'RockB', 'RockC', 'Stump', 'Log'];
export const fine = (x, z) => Math.hypot(x, z) <= 330;
export const WATER = 0;
export const CABIN = { x: -82, z: -92, rot: .75 };
const CABIN_Y = 3.4, SUN_GAP = .80;

// ---------------------------------------------------------------- track
const CP = [[0, -150], [70, -158], [130, -125], [165, -70], [150, -10], [175, 45], [150, 110], [95, 140], [45, 125], [0, 150], [-60, 165], [-120, 140], [-150, 85], [-125, 30], [-105, -15], [-140, -60], [-128, -115], [-65, -142]];
export const track = []; // {x,z,tx,tz,s,y}
(() => {
  const n = CP.length, raw = [];
  for (let i = 0; i < n; i++) {
    const a = CP[(i + n - 1) % n], b = CP[i], c = CP[(i + 1) % n], d = CP[(i + 2) % n];
    for (let k = 0; k < 200; k++) {
      const t = k / 200, f = (j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      raw.push([f(0), f(1)]);
    }
  }
  raw.push(raw[0]);
  let len = 0; const cum = [0];
  for (let i = 1; i < raw.length; i++) cum.push(len += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const N = Math.round(len); let j = 0;
  for (let i = 0; i < N; i++) {
    const s = i * len / N; while (cum[j + 1] < s) j++;
    const t = (s - cum[j]) / (cum[j + 1] - cum[j]);
    track.push({ x: lerp(raw[j][0], raw[j + 1][0], t), z: lerp(raw[j][1], raw[j + 1][1], t), s });
  }
  track.L = len;
  track.forEach((p, i) => { const a = track[(i + N - 1) % N], b = track[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z); p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; });
})();
export const at = (s) => { const N = track.length; return track[((Math.round(s / track.L * N) % N) + N) % N]; };

// nearest-track lookup through a bucket grid
const CELL = 16, REACH = 46, grid = new Map();
track.forEach((p, i) => {
  for (let a = Math.floor((p.x - REACH) / CELL); a <= (p.x + REACH) / CELL; a++) for (let b = Math.floor((p.z - REACH) / CELL); b <= (p.z + REACH) / CELL; b++) {
    const k = a * 4096 + b; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i);
  }
});
export function near(x, z) {
  const l = grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); if (!l) return null;
  let best = 1e9, bi = 0;
  for (const i of l) { const p = track[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) best = d, bi = i; }
  const p = track[bi], dx = x - p.x, dz = z - p.z;
  return { i: bi, s: p.s + dx * p.tx + dz * p.tz, lat: dx * p.tz - dz * p.tx, d: Math.sqrt(best), y: p.y };
}

// ---------------------------------------------------------------- obstacle sections
// f(u, lat): height offset, u = metres into the section, lat = metres left of centre
const PI2 = Math.PI * 2;
export const sections = [
  { name: 'Washboard', hint: 'Rattle the dampers', a: 62, b: 118, v: 13, f: (u) => .085 * Math.sin(PI2 * u / 2.9) },
  { name: 'The Twister', hint: 'Opposite bumps, opposite wheels', a: 158, b: 226, v: 7.5, f: (u, l) => .36 * Math.sin(PI2 * u / 9.2) * clamp(l / 1.5, -1, 1) },
  { name: 'Rollers', hint: 'Breathe with the springs', a: 272, b: 350, v: 12, f: (u) => .62 * (.5 - .5 * Math.cos(PI2 * u / 15.6)) },
  { name: 'Timber Crossing', hint: 'Slow. Let each axle climb', a: 396, b: 436, v: 5, f: () => 0 },
  { name: 'Cold Ford', hint: 'Keep it steady', a: 505, b: 565, v: 8, f: () => 0 },
  { name: 'Rock Garden', hint: 'Pick a line', a: 612, b: 664, v: 4.5, f: (u, l) => .10 * noise(u * .8, l * .8 + 40) },
  {
    name: 'Send It', hint: 'Flat out, straight wheel', a: 722, b: 792, v: 17,
    f: (u) => { const x = u - 26; return x < 0 ? 0 : x < 13 ? 1.75 * (x / 13) ** 1.7 : x < 14.5 ? lerp(1.75, .9, (x - 13) / 1.5) : x < 20 ? .9 : .9 * (1 - smooth(20, 34, x)); },
  },
  {
    name: 'Cross Ditches', hint: 'Lift a wheel', a: 850, b: 916, v: 7,
    f: (u, l) => { const p = ((u + l * .95) % 11 + 11) % 11 - 5.5; return -.48 * Math.exp(-p * p / 1.5) + .16 * Math.exp(-((Math.abs(p) - 2.4) ** 2) / .9); },
  },
  {
    name: 'Potholes', hint: 'Dodge them, or do not', a: 962, b: 1022, v: 11,
    f: (u, l) => {
      const cx = Math.floor(u / 4.2), cl = Math.floor((l + 6) / 3), q = hash(cx, cl); if (q > .62) return 0;
      const ox = (hash(cx + 9, cl) * .5 + .25) * 4.2, ol = (hash(cx, cl + 9) * .4 + .3) * 3, r = Math.hypot(u - cx * 4.2 - ox, l + 6 - cl * 3 - ol) / (.75 + q * .6);
      return r < 1.4 ? -.19 * Math.exp(-(r ** 4) * 1.4) : 0;
    },
  },
];
export const sectionAt = (s) => sections.find((c) => s >= c.a - 4 && s <= c.b);
export const blocks = roadBlocks([[249, 'tree', -1], [373, 'tree', 1], [470, 'rocks', -1], [940, 'tree', 1]]); // between the sections
const FORD_S = 535;

function baseHeight(x, z) {
  const r = Math.hypot(x, z), ang = Math.atan2(z, x);
  let h = 6.5 + 13 * fbm(x / 150 + 3, z / 150 + 8, 3) + 2.4 * fbm(x / 34, z / 34, 2) + .22 * noise(x / 4.5, z / 4.5);
  h = h > 2.6 ? h : 2.6 - (2.6 - h) * .22; h = Math.max(h, .9);
  const lr = 74 + 13 * noise(Math.cos(ang) * 1.6 + 5, Math.sin(ang) * 1.6) + 5 * noise(x / 16, z / 16);
  h = lerp(-5.5, h, smooth(lr - 26, lr + 17, r));
  const m = smooth(215, 900, r);
  if (m > 0) { // ridged peaks, with the valley left open towards the low sun
    const da = Math.abs(Math.atan2(Math.sin(ang - SUN_GAP), Math.cos(ang - SUN_GAP))), open = lerp(.10, 1, smooth(.35, 1.15, da));
    const rd = clamp(1 - Math.abs(fbm(x / 520 + 40, z / 520, 3)) * 2.3);
    h += open * (m * (70 + 330 * rd * rd + 46 * fbm(x / 130, z / 130, 3)) + smooth(205, 320, r) * 10 * (1 + noise(x / 50, z / 50)));
  }
  const c = Math.hypot(x - CABIN.x, z - CABIN.z); if (c < 20) h = lerp(CABIN_Y, h, smooth(7, 20, c));
  return h;
}
(() => { // graded road profile: heavily smoothed natural ground, dipping into the ford
  const N = track.length; let y = track.map((p) => Math.max(1.5, baseHeight(p.x, p.z)));
  for (let pass = 0; pass < 4; pass++) {
    const W = 17, o = new Array(N); let sum = 0; for (let k = -W; k <= W; k++) sum += y[(k + N) % N];
    for (let i = 0; i < N; i++) { o[i] = sum / (2 * W + 1); sum += y[(i + W + 1) % N] - y[(i - W + N) % N]; } y = o;
  }
  track.forEach((p, i) => { p.y = lerp(-.34, y[i], smooth(9, 52, Math.abs(p.s - FORD_S))); });
})();
export const ROAD = 3.9;
export function height(x, z) {
  const h = baseHeight(x, z), n = near(x, z); if (!n || n.d > 30) return h;
  const N = track.length, i1 = track[n.i], i2 = track[(n.i + 1) % N], i0 = track[(n.i + N - 1) % N], ds = n.s - i1.s;
  let y = ds >= 0 ? lerp(i1.y, i2.y, Math.min(1, ds)) : lerp(i1.y, i0.y, Math.min(1, -ds));
  const sec = sections.find((c) => n.s >= c.a && n.s <= c.b), al = Math.abs(n.lat);
  if (sec) y += sec.f(n.s - sec.a, n.lat) * smooth(sec.a, sec.a + 4, n.s) * (1 - smooth(sec.b - 4, sec.b, n.s)) * (1 - smooth(ROAD + .6, ROAD + 4, al));
  const rut = Math.exp(-((al - .82) ** 2) / .12) * -.045 + .03 * noise(x * .9, z * .9);
  const berm = .26 * Math.exp(-((al - 5) ** 2) / .9) * smooth(20, 32, Math.abs(n.s - FORD_S));
  return lerp(y + rut + berm, h, smooth(ROAD + 1.2, 19, n.d));
}

// ---------------------------------------------------------------- adaptive terrain mesh
// Fine triangles where you drive, big facets elsewhere. Every leaf is a fan that
// picks up its neighbours' corners, so there are no cracks. The same triangles are
// used for drawing and for physics.
const target = (x, z) => {
  const r = Math.hypot(x, z), n = r < 260 ? near(x, z) : null, d = n ? n.d : 99;
  return d < 6.5 ? 1 : d < 14 ? 2 : d < 34 || Math.abs(r - 76) < 22 ? 4 : r < 330 ? 8 : r < 620 ? 16 : 32;
};
export const buildTerrain = () => meshTerrain(height, target, -1024, 1024, 32);

// ---------------------------------------------------------------- scatter
export function scatter() {
  const R = rng(77), out = {};
  const put = (t, x, z, o = {}) => (out[t] ||= []).push({ x, z, y: o.y ?? height(x, z) - (o.sink || 0), ry: o.ry ?? R() * 6.283, s: o.s ?? 1, rx: o.rx || 0, rz: o.rz || 0, name: o.name });
  const clear = (x, z) => Math.hypot(x - CABIN.x, z - CABIN.z) > 12, dist = (x, z) => near(x, z)?.d ?? 99;
  for (let i = 0; i < 15000; i++) {
    const a = R() * 6.283, r = 78 + Math.sqrt(R()) * 330, x = Math.cos(a) * r, z = Math.sin(a) * r, d = dist(x, z);
    if (d < 8.5 || !clear(x, z)) continue;
    const y = height(x, z); if (y < .7 || y > 105) continue;
    const dens = fbm(x / 46 + 9, z / 46, 3) + (r > 215 ? .22 : 0) - (d < 14 ? .10 : 0);
    if (dens < .04 + R() * .28) continue;
    const gold = fbm(x / 60 - 30, z / 60, 2) > .17 && r < 260, q = R();
    put(gold && q < .75 ? (q < .5 ? 'BroadA' : 'BroadB') : q < .42 ? 'PineA' : q < .78 ? 'PineB' : 'PineC', x, z, { s: .75 + R() * .6, sink: .1, rx: (R() - .5) * .08, rz: (R() - .5) * .08 });
  }
  for (let i = 0; i < 1500; i++) {
    const a = R() * 6.283, r = 66 + R() * 260, x = Math.cos(a) * r, z = Math.sin(a) * r, d = dist(x, z);
    if (d < 6.2 || !clear(x, z)) continue;
    const y = height(x, z), q = R(), s = R() ** 3; if (y < -.8) continue;
    if (q < .33 || y < .8) put(['RockA', 'RockB', 'RockC'][i % 3], x, z, { s: .22 + s * (d > 12 ? 2.1 : .8), sink: .08 });
    else if (q < .66) put(R() < .6 ? 'BushA' : 'BushB', x, z, { s: .7 + R() * .9 });
    else if (q < .70) put('Stump', x, z, { s: .8 + R() * .5 });
    else if (d < 30) for (let k = 0; k < 5; k++) { const fx = x + (R() - .5) * 4, fz = z + (R() - .5) * 4; if (dist(fx, fz) > 5) put(i % 2 ? 'FlowerA' : 'FlowerB', fx, fz, { s: .8 + R() * .6 }); }
  }
  const side = (s, lat) => { const p = at(s); return { x: p.x + p.tz * lat, z: p.z - p.tx * lat, h: Math.atan2(p.tx, p.tz) }; };
  for (let i = 0; i < 6; i++) {
    const s = 401 + i * 5.6, p = side(s, i % 2 ? .5 : -.5);
    put('Log', p.x, p.z, { ry: p.h + (i % 2 ? .16 : -.16), y: at(s).y + [-.04, 0, .03, -.02, .05, .02][i] });
  }
  for (let i = 0; i < 105; i++) { const p = side(614 + R() * 48, (R() - .5) * 8.4), k = .24 + R() * .30; put(['RockA', 'RockB'][i % 2], p.x, p.z, { s: k, sink: k * .12 }); }
  for (const c of sections) { const p = side(c.a - 9, -6); put('Sign', p.x, p.z, { ry: p.h + Math.PI + .3, name: c.name }); }
  { const p = at(8); put('Gate', p.x, p.z, { ry: Math.atan2(p.tx, p.tz) + Math.PI, y: p.y }); }
  put('Cabin', CABIN.x, CABIN.z, { ry: CABIN.rot, y: CABIN_Y + .1 });
  for (const [a, b, l] of [[18, 56, 6.4], [-60, -6, 6.4], [-60, -6, -6.4], [232, 266, 6.6], [920, 956, -6.6]]) for (let s = a; s < b; s += 3) {
    const p = side(s, l), q = side(s + 3, l), hp = height(p.x, p.z), hq = height(q.x, q.z);
    put('Fence', (p.x + q.x) / 2, (p.z + q.z) / 2, { ry: Math.atan2(q.x - p.x, q.z - p.z), y: (hp + hq) / 2, rx: -Math.atan2(hq - hp, 3) });
  }
  for (const [s, l] of [[742, 5.2], [742, -5.2], [748, 5.2], [748, -5.2], [768, 5.6], [768, -5.6], [30, -5.6], [31, -6.3], [30.4, -5.1], [498, 5], [498, -5]]) { const p = side(s, l); put('Barrel', p.x, p.z, { y: height(p.x, p.z) + .5 }); }
  dress(out, blocks, { at, height, edge: 2.1 });
  return out;
}
export const lobby = { s: 58, l: -16, a: .524 }; // a flat place, wide enough for four trucks: along the road, to the side, which way they face
