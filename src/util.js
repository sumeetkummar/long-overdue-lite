// Shared maths and terrain building. No rendering imports, so the tests can run it in Node.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = (s) => () => {
  s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const hash = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, y) { // value noise, -1..1
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return 2 * lerp(lerp(hash(ix, iy), hash(ix + 1, iy), u), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v) - 1;
}
export const fbm = (x, y, o = 4) => {
  let s = 0, a = .5;
  for (let i = 0; i < o; i++) { s += a * noise(x, y); [x, y] = [x * 1.6 - y * 1.2 + 17, x * 1.2 + y * 1.6 - 9]; a *= .5; }
  return s;
};

// Even 1 m points with tangents along a polyline; blur rounds off joints
export function resample(raw, closed, blur = 0) {
  for (let pass = 0; pass < 2; pass++) {
    let len = 0; const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(len += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const N = Math.round(len), out = []; let j = 0;
    for (let i = 0; i <= N; i++) { const s = i * len / N; while (j < raw.length - 2 && cum[j + 1] < s) j++; const t = clamp((s - cum[j]) / (cum[j + 1] - cum[j] || 1)); out.push([lerp(raw[j][0], raw[j + 1][0], t), lerp(raw[j][1], raw[j + 1][1], t)]); }
    raw = pass || !blur ? out : out.map((_, i) => { let x = 0, z = 0, n = 0; for (let k = -blur; k <= blur; k++) { const p = out[i + k]; if (p) { x += p[0]; z += p[1]; n++; } } return [x / n, z / n]; }); raw.len = len;
  }
  const t = raw.map(([x, z], i) => ({ x, z, s: i * raw.len / (raw.length - 1) })); t.L = raw.len;
  t.forEach((p, i) => { const a = t[Math.max(0, i - 1)], b = t[Math.min(t.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; }); return t;
}
// Nearest road point through a bucket grid; null beyond reach
export function nearest(track, reach, cell = 16) {
  const grid = new Map(); track.forEach((p, i) => { for (let a = Math.floor((p.x - reach) / cell); a <= (p.x + reach) / cell; a++) for (let b = Math.floor((p.z - reach) / cell); b <= (p.z + reach) / cell; b++) { const k = a * 4096 + b; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
  return (x, z) => {
    const l = grid.get(Math.floor(x / cell) * 4096 + Math.floor(z / cell)); if (!l) return null; let best = 1e9, bi = 0; for (const i of l) { const p = track[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) best = d, bi = i; }
    const p = track[bi], dx = x - p.x, dz = z - p.z; return { i: bi, s: p.s + dx * p.tx + dz * p.tz, lat: dx * p.tz - dz * p.tx, d: Math.sqrt(best), y: p.y };
  };
}

// Adaptive terrain: fine triangles where you drive, big facets elsewhere. Every leaf is a fan that
// picks up its neighbours' corners, so there are no cracks. Drawing and physics share the triangles.
export function meshTerrain(height, target, lo, hi, root, jitter = .2, hole = null) { // hole(x, z): leave out the patch there
  const leaves = [], corners = new Set(), key = (x, z) => (x + 2048) * 8192 + (z + 2048);
  const split = (x, z, s) => {
    let t = s;
    if (s > 1) { const k = Math.min(4, s); for (let a = 0; a <= k; a++) for (let b = 0; b <= k; b++) t = Math.min(t, target(x + a * s / k, z + b * s / k)); }
    if (t < s) { const h = s / 2; split(x, z, h); split(x + h, z, h); split(x, z + h, h); split(x + h, z + h, h); }
    else { leaves.push([x, z, s]); corners.add(key(x, z)).add(key(x + s, z)).add(key(x, z + s)).add(key(x + s, z + s)); }
  };
  for (let x = lo; x < hi; x += root) for (let z = lo; z < hi; z += root) split(x, z, root);
  const pos = [], idx = [], ids = new Map();
  const vert = (x, z) => {
    const k = (x + 2048) * 2 * 16384 + (z + 2048) * 2; let id = ids.get(k); if (id !== undefined) return id;
    const j = jitter * target(x, z), px = x + (hash(x * 2, z * 2 + 7) - .5) * 2 * j, pz = z + (hash(x * 2 + 31, z * 2) - .5) * 2 * j;
    id = pos.length / 3; pos.push(px, height(px, pz), pz); ids.set(k, id); return id;
  };
  for (const [x, z, s] of leaves) {
    if (hole?.(x + s / 2, z + s / 2, s)) continue; const ring = [];
    for (let k = 0; k < s; k++) if (!k || corners.has(key(x + k, z))) ring.push(vert(x + k, z));
    for (let k = 0; k < s; k++) if (!k || corners.has(key(x + s, z + k))) ring.push(vert(x + s, z + k));
    for (let k = 0; k < s; k++) if (!k || corners.has(key(x + s - k, z + s))) ring.push(vert(x + s - k, z + s));
    for (let k = 0; k < s; k++) if (!k || corners.has(key(x, z + s - k))) ring.push(vert(x, z + s - k));
    const c = vert(x + s / 2, z + s / 2);
    for (let i = 0; i < ring.length; i++) idx.push(c, ring[(i + 1) % ring.length], ring[i]);
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}
