// What the road can see. The land is a height map, so anything visible from one height is visible from
// every height above it: looking from just over the highest driving camera covers them all. Worked out
// once by tools/sight.mjs and kept in sight-data.js. No rendering imports, so it runs in Node too.
export const TILE = 96, STEP = 32, UP = 7.5, WIDE = 9, MASK = 16, NEAR = 170, FAR = [190, 450]; // NEAR: always drawn, for shadows; FAR: simpler ground beyond these
const HALF = 2064, SIDE = 2 * HALF / MASK;
export const tileOf = (fine, x, z) => { const b = fine(x, z) ? TILE : 512; return `${b}:${Math.floor(x / b)}:${Math.floor(z / b)}`; };
export const cell = (x, z) => Math.floor((z + HALF) / MASK) * SIDE + Math.floor((x + HALF) / MASK);
const pack = (b) => { let s = ''; for (const v of b) s += String.fromCharCode(v); return btoa(s); }, unpack = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const bit = (b, i) => b[i >> 3] >> (i & 7) & 1, set = (b, i) => { b[i >> 3] |= 1 << (i & 7); };
// changes when the land or the road does, so old data is noticed
export function print({ track, height, near }) { let h = track.length; for (let i = 0; i < track.length; i += 40) for (const o of [-60, 0, 60]) h = (Math.imul(h, 31) + Math.round(height(track[i].x + o, track[i].z + o) * 4)) | 0; return h; }

export function bake(map, { pos, idx }) {
  const G = 4, n = 2 * HALF / G, lo = new Float32Array(n * n).fill(1e9), hi = new Float32Array(n * n).fill(-1e9), own = new Int32Array(n * n).fill(-1), more = new Map(), names = new Map(), { track } = map;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ax = pos[a], az = pos[a + 2], bx = pos[b], bz = pos[b + 2], cx = pos[c], cz = pos[c + 2], k = tileOf(map.fine, (ax + bx + cx) / 3, (az + bz + cz) / 3); if (!names.has(k)) names.set(k, names.size); const t = names.get(k);
    const put = (x, z, y) => { const g = Math.floor((z + HALF) / G) * n + Math.floor((x + HALF) / G); if (y < lo[g]) lo[g] = y; if (y > hi[g]) hi[g] = y; if (own[g] < 0) own[g] = t; else if (own[g] !== t) { if (!more.has(g)) more.set(g, new Set()); more.get(g).add(t); } };
    put(ax, az, pos[a + 1]); put(bx, bz, pos[b + 1]); put(cx, cz, pos[c + 1]); const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    for (let x = Math.ceil(Math.min(ax, bx, cx) / 2) * 2; x <= Math.max(ax, bx, cx); x += 2) for (let z = Math.ceil(Math.min(az, bz, cz) / 2) * 2; z <= Math.max(az, bz, cz); z += 2) { const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det; if (u >= 0 && v >= 0 && u + v <= 1) put(x, z, u * pos[a + 1] + v * pos[b + 1] + (1 - u - v) * pos[c + 1]); }
  }
  const T = names.size, W = T + 7 >> 3, R = Math.ceil(track.length / STEP), raw = new Uint8Array(W * R), seen = new Uint8Array(n * n), rays = 4096;
  for (let i = 0; i < track.length; i += 8) { const p = track[i], row = raw.subarray(Math.floor(i / STEP) * W, (Math.floor(i / STEP) + 1) * W); for (const off of [-8, 0, 8]) {
    const x0 = p.x + p.tz * off, z0 = p.z - p.tx * off, y0 = Math.max(map.height(p.x, p.z), map.height(x0, z0)) + UP;
    for (let a = 0; a < rays; a++) { const dx = Math.cos(a / rays * 2 * Math.PI), dz = Math.sin(a / rays * 2 * Math.PI); let edge = -1e9;
      for (let r = G; ; r += G) { const cx = Math.floor((x0 + dx * r + HALF) / G), cz = Math.floor((z0 + dz * r + HALF) / G); if (cx < 0 || cz < 0 || cx >= n || cz >= n) break; const g = cz * n + cx; if (own[g] < 0) continue;
        if ((hi[g] - y0 + 1.5) / r + .004 >= edge) { set(row, own[g]); seen[g] = 1; const m = more.get(g); if (m) for (const t of m) set(row, t); } const t = (lo[g] - y0) / r; if (t > edge) edge = t; } }
  } }
  const rows = raw.slice(); for (let r = 0; r < R; r++) for (const q of [r - 1, r + 1]) if (q >= 0 && q < R) for (let k = 0; k < W; k++) rows[r * W + k] |= raw[q * W + k];
  const ever = new Uint8Array(SIDE * SIDE + 7 >> 3); for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) if (seen[z * n + x]) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = (x * G / MASK | 0) + a, Z = (z * G / MASK | 0) + b; if (X >= 0 && Z >= 0 && X < SIDE && Z < SIDE) set(ever, Z * SIDE + X); }
  return { print: print(map), tiles: [...names.keys()], rows: pack(rows), ever: pack(ever) };
}

export class Sight {
  constructor(map, data) { this.map = map; this.ids = new Map(data.tiles.map((k, i) => [k, i])); this.rows = unpack(data.rows); this.W = data.tiles.length + 7 >> 3; this.mask = unpack(data.ever); }
  ever(pos, a, b, c) { // any part of this face, not just its middle
    const n = Math.ceil(Math.max(Math.hypot(pos[a] - pos[b], pos[a + 2] - pos[b + 2]), Math.hypot(pos[b] - pos[c], pos[b + 2] - pos[c + 2]), Math.hypot(pos[c] - pos[a], pos[c + 2] - pos[a + 2])) / (MASK / 2)) || 1;
    for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const u = i / n, v = j / n, w = 1 - u - v; if (bit(this.mask, cell(pos[a] * u + pos[b] * v + pos[c] * w, pos[a + 2] * u + pos[b + 2] * v + pos[c + 2] * w))) return true; } return false;
  }
  row(x, y, z) { const n = this.map.near(x, z); return !n || n.d > WIDE || y > this.map.height(this.map.track[n.i].x, this.map.track[n.i].z) + UP ? -1 : Math.floor(n.i / STEP); } // -1: off the road or high up, so draw everything
  sees(row, key) { const i = this.ids.get(key); return row < 0 || i === undefined || !!bit(this.rows, row * this.W * 8 + i); }
}
