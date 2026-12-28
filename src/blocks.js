// Road blocks: fallen trees, rockfalls and deep pits. Trees and rocks leave one gap, so you slow down and pick
// a side; pits are cut into the ground itself. The same on every computer, so friends always meet the same ones.
import { clamp, lerp, smooth, rng, hash } from './util.js';

export const GAP = 2.35, APART = 28; // middle of the gap from the centre line; metres between the two halves of a double rockfall
const KINDS = {
  tree: { name: 'Fallen Tree', v: 5, n: 0 }, rocks: { name: 'Loose Rocks', v: 5, n: 0 },
  weave: { name: 'Rockfall', v: 4.5, n: APART, hint: 'Weave through' }, pits: { name: 'Deep Pits', v: 4.5, n: 18, hint: 'Pick a line' },
};
// list: [metres along the road, kind, side it blocks (+1 left, -1 right; left out = the hill side)]
export function roadBlocks(list) {
  return list.map(([s, kind, side]) => {
    const K = KINDS[kind], b = { kind, s, side, v: K.v, name: K.name, hint: K.hint, pits: [], at: [] };
    if (kind === 'pits') { for (let i = 0, o = hash(s, 1) < .5 ? 1 : -1; i < 4; i++, o = -o) b.pits.push({ s: s + i * 6, l: o * (.8 + .5 * hash(s, i + 2)), r: 1.05 + .3 * hash(s, i + 9), d: .23 + .06 * hash(s, i + 19) }); b.a = s - 3; b.b = s + K.n + 3; return b; }
    b.at = kind === 'weave' ? [s, s + APART] : [s]; b.a = s - 7; b.b = s + K.n + 7;
    b.lat = (x) => b.side * GAP * (kind === 'weave' ? lerp(-1, 1, smooth(s + 3, s + APART - 3, x)) : -1); // the line through the gap
    return b;
  });
}
export const holes = (blocks) => { // how deep the pits are at a point on the road
  const P = blocks.filter((b) => b.pits.length); return (s, l) => { let y = 0; for (const b of P) if (s > b.a && s < b.b) for (const p of b.pits) { const r = Math.hypot(s - p.s, l - p.l) / p.r; if (r < 1.5) y = Math.max(y, p.d * Math.exp(-(r ** 4) * 1.3)); } return y; };
};
export const oneLane = (blocks) => blocks.filter((b) => b.lat); // where two-way traffic has to take turns
export const dodge = (blocks, s) => { let l = 0; for (const b of blocks) if (b.lat && s > b.a - 14 && s < b.b + 14) l = lerp(l, b.lat(s), smooth(b.a - 14, b.a, s) * (1 - smooth(b.b, b.b + 14, s))); return l; };
export const landing = (blocks, s, way = 1) => { for (const b of blocks) for (const o of b.at) if (Math.abs(s - o) < 7) return o - 8 * way; return s; }; // never put a truck down on top of one
export const keep = (b, dir) => b.hint || (b.lat(b.s) * dir > 0 ? 'Keep left' : 'Keep right');

// Adds the trees, boulders and warning signs to a map's scenery. edge: how far past the road the signs stand
export function dress(out, blocks, { at, height, wall, edge, puddles }) {
  const R = rng(58), put = (t, o) => (out[t] ||= []).push({ rx: 0, rz: 0, s: 1, ...o });
  const side = (s, lat) => { const p = at(s); return { p, x: p.x + p.tz * lat, z: p.z - p.tx * lat, h: Math.atan2(p.tx, p.tz) }; };
  for (const b of blocks) {
    if (b.kind === 'tree') { const p = side(b.s, b.side * 6.4); put('Fallen', { x: p.x, z: p.z, y: p.p.y + .33, ry: p.h - b.side * Math.PI / 2 + (R() - .5) * .3, rx: -.015, block: true }); }
    else b.at.forEach((s, i) => {
      const o = i ? -b.side : b.side; // a wall of boulders from the edge to the middle, then rubble
      [.85, 2.2, 3.5, 4.8].forEach((l, k) => { const q = side(s + (R() - .5) * 2.2, o * l), z = k === 2 ? 1.35 + R() * .3 : .78 + R() * .22; put(['RockA', 'RockC', 'RockB'][(k + i) % 3], { x: q.x, z: q.z, y: height(q.x, q.z) - .12 * z, ry: R() * 6.283, rx: (R() - .5) * .4, rz: (R() - .5) * .4, s: z, block: true }); });
      for (let k = 0; k < 12; k++) { const q = side(s + (R() - .5) * 8, o * (-2.6 + R() * 7)), z = .1 + R() * .12; put(['RockA', 'RockB'][k % 2], { x: q.x, z: q.z, y: height(q.x, q.z) - .1 * z, ry: R() * 6.283, s: z }); }
    });
    if (puddles) for (const p of b.pits) { const q = side(p.s, p.l); put('Puddle', { x: q.x, z: q.z, y: height(q.x, q.z) + p.d * .42, ry: R() * 6.283, s: p.r * .8 }); }
    for (const d of [1, -1]) { const s = d > 0 ? b.a - 36 : b.b + 36, p = side(s, (wall ? wall(s) : -1) * ((p_) => (p_.w ?? 3.9) + edge)(at(s))); put('Sign', { x: p.x, z: p.z, y: height(p.x, p.z) - .05, ry: p.h + (d > 0 ? Math.PI : 0) + (wall ? .25 * wall(s) * d : .3 * d), name: b.name }); }
  }
}
