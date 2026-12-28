// Mumbai to Lonavala. The trip is too long for one map, so every leg is a map of its own with a fuel stop at the end,
// where the next one takes over. This file turns the short description of a leg (src/mumbai.js) into a map with the
// same interface as gata.js and rohtang.js.
// Here the road is its own surface, used for drawing and for the physics: slabs() makes it. The land lies just below.
// s: metres along the road. lat: metres to the left of its middle. Both directions share one road and keep left.
import { clamp, lerp, smooth, rng, hash, noise, fbm, resample, nearest, meshTerrain } from './util.js';
import { holes } from './blocks.js';

export const TAIL = 350, WALK = 2.6, KERB = .16, UNDER = .28, DEEP = 46, ISLE = 8, PARK = 20; // PARK: how deep the flat earth of the end viewpoint is; past it, grass and gentle humps up to the fence // road beyond each end, where traffic comes and goes; footpath; how far the land lies under the road; depth of a forecourt; radius of a circle's island
export const ROAD = 0, PATH = 1, PAD = 2, PLAIN = 3, EDGE = 4, ZEBRA = 5, VERGE = 6, TUBE = 7, DIRT = 8, ROCK = 9, CAVE = 10; // ROCK: the walls and roof of a cave cut through a hill // what a piece of surface is made of; CAVE is added inside a tunnel
export const ARCH = [[0, -.3], [0, 4.3], [.15, 5.6], [.32, 6.5], [.5, 6.85], [.68, 6.5], [.85, 5.6], [1, 4.3], [1, -.3]]; // a tunnel, across: 0..1 from wall to wall, metres up
const spline = (P) => { const out = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < 80; k++) { const t = k / 80, f = (j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push([f(0), f(1)]); } } out.push(P.at(-1)); return out; };
const knot = (K, s) => { if (s <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (s < K[i][0]) return lerp(K[i - 1][1], K[i][1], smooth(K[i - 1][0], K[i][0], s)); return K.at(-1)[1]; };

export function leg(make) {
  const raw = resample(spline(make.path), false, 8), track = raw, L = track.L, A = TAIL, B = L - TAIL; // A to B is the part you drive
  const C = { ...make, ...make.plan({ A, B, L, find: (x, z) => track.reduce((m, p) => Math.hypot(p.x - x, p.z - z) < Math.hypot(m.x - x, m.z - z) ? p : m).s }) }, { base, circles = [], bridges = [], stations, city = () => 0, divided = () => false } = C;
  const at = (s) => track[clamp(Math.round(s / L * (track.length - 1)), 0, track.length - 1)], near = nearest(track, 84, 32);
  const on = (s, lat = 0) => { const f = clamp(s / L) * (track.length - 1), i = Math.min(track.length - 2, f | 0), t = f - i, a = track[i], b = track[i + 1], tx = lerp(a.tx, b.tx, t), tz = lerp(a.tz, b.tz, t); return { x: lerp(a.x, b.x, t) + tz * lat, z: lerp(a.z, b.z, t) - tx * lat, y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), tx, tz, h: Math.atan2(tx, tz) }; };
  // --- widths: the road swells round the circles, so both directions pass the island on their own left
  const bulge = (s, r) => { let k = 0; for (const c of circles) { const d = Math.abs(s - c); if (d < r) k = Math.max(k, Math.cos(Math.PI / 2 * d / r) ** 2); } return k; };
  const plain = (s) => knot(C.width, s); track.forEach((p) => { p.y = knot(C.level, p.s); p.w = lerp(plain(p.s), ISLE + 9.6, bulge(p.s, 34)); });
  for (let pass = 0; pass < 2; pass++) { const y = track.map((p) => p.y); track.forEach((p, i) => { let t = 0; for (let k = -15; k <= 15; k++) t += y[clamp(i + k, 0, y.length - 1)]; p.y = t / 31; }); }
  // --- side tracks: a rough way that leaves the road and comes back to it further on (a short cut through a river, a cave, the fields)
  const alts = (C.alts || []).map((a, ai) => {
    const t = resample(spline(a.path), false, 3), nearM = near, y0 = nearM(t[0].x, t[0].z)?.y ?? 0, y1 = nearM(t.at(-1).x, t.at(-1).z)?.y ?? 0;
    t.forEach((p) => { const f = p.s / t.L; p.y = a.level ? a.level(f, y0, y1, p.x, p.z) : lerp(y0, y1, smooth(0, 1, f)); p.w = a.w; });
    for (let pass = 0; pass < 2; pass++) { const y = t.map((p) => p.y); t.forEach((p, i) => { let q = 0, n = 0; for (let k = -10; k <= 10; k++) { const j = i + k; if (j < 0 || j >= y.length) continue; q += y[j]; n++; } p.y = q / n; }); }
    t[0].y = y0; t.at(-1).y = y1; // it meets the road at the road's height
    const free = t.map((p) => { const n = nearM(p.x, p.z); return !n || n.d > plain(n.s) + .4; }), from = Math.max(0, free.indexOf(true)), to = Math.max(from, free.lastIndexOf(true)); // where it is clear of the road
    return { ...a, i: ai, t, L: t.L, near: nearest(t, 44, 16), a: t[from].s, b: t[to].s, tunnels: a.tunnels || (a.tunnelsF || []).map(([p, q]) => [p * t.L, q * t.L]), soil: a.soil || (() => 0) };
  });
  const altAt = (x, z) => { let best = null; for (const a of alts) { const n = a.near(x, z); if (n && n.s > a.a - 3 && n.s < a.b + 3 && (!best || n.d < best.d)) best = { ...n, alt: a }; } return best; };
  const aOn = (a, s, lat = 0) => { const t = a.t, f = clamp(s / a.L) * (t.length - 1), i = Math.min(t.length - 2, f | 0), k = f - i, p = t[i], q = t[i + 1], tx = lerp(p.tx, q.tx, k), tz = lerp(p.tz, q.tz, k); return { x: lerp(p.x, q.x, k) + tz * lat, z: lerp(p.z, q.z, k) - tx * lat, y: lerp(p.y, q.y, k), w: a.w, tx, tz, h: Math.atan2(tx, tz) }; };
  const aTube = (a, s, e = 0) => a.tunnels.some(([u, v]) => s > u - e && s < v + e);
  const offRoad = (x, z) => { const n = near(x, z); return !n || n.d > plain(n.s) + .3; }, offRoadS = (a, u) => { const p = aOn(a, u); return offRoad(p.x, p.z); };
  const dirt = C.dirt || (() => false), soil = C.soil || (() => 0); // stretches of the road that are an earth track, and their ruts and lumps
  const works = C.works || []; // [s, side]: the outer lane is shut for a while
  const lane = (s, d, k = 0) => { // k: 0 the inner lane, 1 the outer one
    for (const [q, side] of works) if (side === d) k *= 1 - smooth(q - 46, q - 14, s) * (1 - smooth(q + 34, q + 52, s)); // lanes squeeze into one
    if (C.narrow !== undefined) k *= 1 - smooth(C.narrow - 160, C.narrow - 70, s); // the road narrows: the outer lane ends first
    if (C.widen !== undefined) k *= smooth(C.widen + 70, C.widen + 160, s); // and widens again: the outer lane starts once it is wide
    const w = plain(s), i = w * .28, o = w * .72, c = bulge(s, 27), one = +single(s); return d * lerp(lerp(lerp(i, o, k), ISLE + 2.6 + 3.3 * k, c), w * .5, one);
  };
  // gaps in the divider every 2 km of the trip, to turn round when you have gone the wrong way
  const cuts = []; for (let d = 2000; d < 40000; d += 2000) { const s = A + d - (C.done || 0); if (s > A + 60 && s < B - 60 && divided(s) && !bulge(s, 70) && !bridges.some(([a, b]) => s > a - 40 && s < b + 40) && !works.some(([q]) => Math.abs(s - q) < 90) && !(C.pits || []).some((q) => s > q - 60 && s < q + 90) && !stations.some((q) => Math.abs(s - q.s) < 90) && !(C.tunnels || []).some(([a, b]) => s > a - 80 && s < b + 80) && !C.sections.some((c) => c.f && s > c.a - 40 && s < c.b + 40)) cuts.push(s); }
  cuts.push(...(C.turns || [])); // and wherever the leg asks for one
  const open = (s, e = 0) => cuts.some((c) => Math.abs(s - c) < 9 + e);
  const merge = (s, d) => works.some(([q, side]) => side === d && (d > 0 ? s > q - 120 && s < q + 52 : s < q + 126 && s > q - 46)) || (C.narrow !== undefined && s > C.narrow - 200 && s < C.narrow + 90) || (C.widen !== undefined && s > C.widen - 90 && s < C.widen + 200); // two lanes are becoming one: fall in behind each other
  // --- rough stretches and things in the way
  const sections = C.sections, sectionAt = (s) => sections.find((c) => s >= c.a - 4 && s <= c.b);
  const blocks = [...(C.pits || []).map((s) => ({ kind: 'pits', s, name: 'Deep Potholes', hint: 'Weave between them', v: 6, a: s - 3, b: s + 27, at: [], pits: Array.from({ length: 9 }, (_, i) => ({ s: s + i * 2.9, l: (hash(s | 0, i) - .5) * 12, r: 1 + .5 * hash(s | 0, i + 20), d: .17 + .08 * hash(s | 0, i + 40) })) })),
    ...works.map(([s, side]) => ({ kind: 'works', s, side, name: 'Road Works', hint: side > 0 ? 'Left lane closed' : 'Their lane is closed', v: 7, a: s - 12, b: s + 34, at: [], pits: [] }))].sort((a, b) => a.s - b.s), pit = holes(blocks);
  const bump = (s, lat, w) => { const c = sections.find((q) => s >= q.a && s <= q.b); return (dirt(s) ? soil(s, lat) * (1 - smooth(w - .9, w - .1, Math.abs(lat))) : 0) + (c?.f ? c.f(s - c.a, lat) * smooth(c.a, c.a + 4, s) * (1 - smooth(c.b - 4, c.b, s)) * (1 - smooth(w - .9, w - .2, Math.abs(lat))) : 0) - pit(s, lat); };
  const rough = (s) => sections.some((c) => c.f && s > c.a - .5 && s < c.b + .5) || blocks.some((b) => b.pits.length && s > b.a - 1 && s < b.b + 1);
  const over = (s, e = 0) => bridges.some(([a, b]) => s > a + e && s < b - e);
  const tunnels = C.tunnels || [], cave = (s, e = 0) => tunnels.some(([a, b]) => s > a - e && s < b + e); // the road under a hill
  const single = C.single || (() => false); // a narrow old road: one lane each way
  // a closed road leaving the one you drive, straight on where the trip turns off: { s, len }
  const spur = C.spur && (() => { const p = on(C.spur.s - 30), q = on(C.spur.s), e = C.spur.to && on(C.spur.to), k = e ? Math.hypot(e.x - q.x, e.z - q.z) : 1, tx = e ? (e.x - q.x) / k : q.tx, tz = e ? (e.z - q.z) / k : q.tz; const S_ = { ...C.spur, ...(e ? { len: k } : {}), // straight on, or straight across to where the road comes back
    x: q.x, z: q.z, y: q.y, tx, tz, w: p.w, at: (u, l) => ({ x: q.x + tx * u + tz * l, z: q.z + tz * u - tx * l }), local: (x, z) => { const dx = x - q.x, dz = z - q.z; return [dx * tx + dz * tz, dx * tz - dz * tx]; } };
    for (let u = 0; u < S_.len; u += 2) { const c = S_.at(u, 0), n = near(c.x, c.z); if (!n || n.d > S_.w + track[n.i].w + 3) { S_.from = Math.max(S_.from || 0, u); break; } }
    for (let u = S_.len; u > S_.from; u -= 2) { const c = S_.at(u, 0), n = near(c.x, c.z); if (!n || n.d > S_.w + track[n.i].w + 3) { S_.len = u; break; } } return S_; })(); // it starts where it has left the road you drive, and stops short of where the road comes back to it
  // --- forecourts, side roads
  const pads = stations.map(({ s, side = 1, view, title, name, deep = DEEP, to }, i) => ({ s, side, to /* where along the road the lookout shot looks, else straight out */, a: s - 33, b: s + 33, view: !!view, deep, name: title || name, wild: !!view && i === stations.length - 1 && !!C.wild })), padAt = (s, lat, e = 0) => pads.find((p) => s > p.a - e && s < p.b + e && lat * p.side > 0 && Math.abs(lat) < on(s).w + p.deep + e);
  // a seafront, on the left of the road: a wide promenade with a sea wall. C.prom: { a, b, w(s) }, w: how wide it is. A stop on it is a flush, paved bay
  const prom = (s) => C.prom && s > C.prom.a && s < C.prom.b ? C.prom.w(s) : 0, flush = (s) => KERB - (KERB - .02) * pads.reduce((k, p) => Math.max(k, smooth(p.a - 3, p.a, s) * (1 - smooth(p.b, p.b + 3, s))), 0), WALL = .75;
  const gaps = [...circles.flatMap((c) => [1, -1].map((side) => ({ side, a: c - 7.5, b: c + 7.5 }))), ...pads.map((p) => ({ side: p.side, a: p.a, b: p.b }))];
  const walk = (s) => (city(s) || prom(s)) && !over(s);
  // --- the land
  const flat = (s) => Math.max(WALK + 3, ...pads.map((p) => (p.deep + 5) * smooth(p.a - 40, p.a - 8, s) * (1 - smooth(p.b + 8, p.b + 40, s)))); // how far it stays level beside the road
  const PULL = [-9, 17], off = (u, l) => Math.hypot(Math.max(PULL[0] - u, 0, u - PULL[1]), Math.max(l - PARK, 0)); // the earth pull-off at the end viewpoint, along the road (u) and in from it (l); off: how far you are from it
  const CALM = [[6, 37, 6], [26, 38, 5], [-26, 38, 5], [29, 30, 4], [-29, 31, 4]]; // where it stays level: the campfire, the two stalls, the parked car and auto
  const wild = (x, z, n) => { // how much the ground of the end viewpoint rises above the land under the road
    for (const p of pads) {
      if (!p.wild || n.s < p.a - 8 || n.s > p.b + 8) continue; const u = n.s - p.s, l = n.lat * p.side - on(n.s).w; if (l < PARK - 1.5 || l > DEEP + 7) continue;
      const keep = (1 - smooth(DEEP + 3, DEEP + 7, l)) * smooth(-40, -34, u) * (1 - smooth(34, 40, u)), lift = (UNDER + .02) * smooth(0, 1.5, off(u, l)) * keep; // up to the road's level, so you drive straight on
      const rise = 1.3 * smooth(PARK - 4, DEEP - 3, l) * keep; // the grass climbs gently to the edge, and the view opens as you crest it
      let k = smooth(3, 9, off(u, l)) * smooth(4, 9, l) * (1 - smooth(DEEP - 6, DEEP - 1.5, l)) * smooth(-31, -25, u) * (1 - smooth(25, 31, u)); for (const [cu, cl, r] of CALM) k *= smooth(r * .6, r, Math.hypot(u - cu, l - cl));
      return lift + rise + k * .9 * (.62 * noise(x / 8.5 + 3.1, z / 8.5 - 1.7) + .38 * noise(x / 4.2 - 5.3, z / 4.2 + 2.9) + .25); // gentle humps, a little more up than down
    }
    return 0;
  };
  function land(x, z) {
    const n = near(x, z); let h = base(x, z); if (!n) return alted(x, z, h); if (spur) { const [u, l] = spur.local(x, z), d = Math.max(Math.abs(l) - spur.w, u < spur.from ? spur.from - u : u > spur.len ? u - spur.len : 0, 0); h = lerp(spur.y - UNDER, h, smooth(4, 34, d)); } const p = on(n.s), pr = n.lat > 0 ? prom(n.s) : 0, e = p.w + (pr ? pr + .5 : flat(n.s)), o = pr ? e + 9 : Math.min(82, e + 30); let k = smooth(e, o, n.d); for (const [a, b] of bridges) k = Math.max(k, smooth(a + 1, a + 14, n.s) * (1 - smooth(b - 14, b - 1, n.s)));
    for (const [a, b] of tunnels) k = Math.max(k, smooth(a - 4, a + 8, n.s) * (1 - smooth(b - 8, b + 4, n.s))); // the hill stays over a tunnel
    return alted(x, z, lerp(p.y - UNDER, h, k) + (1 - k) * wild(x, z, n));
  }
  function alted(x, z, h) { // the land comes down to a side track as it does to the road, except over a cave
    const m = altAt(x, z); if (!m) return h; const a = m.alt, p = aOn(a, m.s), e = p.w + 1.2; let k = smooth(e, e + (aTube(a, m.s, 60) ? 26 : 15), m.d); /* a wider, gentler cutting in front of a cave */ for (const [u, v] of a.tunnels) k = Math.max(k, smooth(u - 1, u + 6, m.s) * (1 - smooth(v - 6, v + 1, m.s))); return lerp(p.y - UNDER, h, k); // the hill rises over a cave only inside it: outside each mouth the ground is down at the track
  }
  function height(x, z) { // what you stand on
    if (alts.length) { const m = altAt(x, z); if (m && Math.abs(m.lat) < m.alt.w + 1 && offRoad(x, z)) { const p = aOn(m.alt, m.s), al = Math.abs(m.lat); return al <= p.w ? p.y + m.alt.soil(m.s, m.lat) * (1 - smooth(p.w - .9, p.w - .1, al)) : lerp(p.y, p.y - UNDER, al - p.w); } }
    if (spur) { const [u, l] = spur.local(x, z); if (u > spur.from && u < spur.len && Math.abs(l) < spur.w) return spur.y; }
    const n = near(x, z); if (!n) return base(x, z); const p = on(n.s), al = Math.abs(n.lat); if (n.s > 0 && n.s < L) {
      if (al <= p.w) return p.y + bump(n.s, n.lat, p.w); { const pd = padAt(n.s, n.lat); if (pd && !(pd.wild && off(n.s - pd.s, al - p.w) > 0)) return p.y + .02; } /* off the pull-off at the end viewpoint: the grass, its rise and its humps */ if (n.lat > 0 && al < p.w + prom(n.s)) return p.y + flush(n.s); if (over(n.s)) { if (al < p.w + 1.6) return p.y; } else if (walk(n.s) && al < p.w + WALK) return p.y + (gaps.some((g) => g.side * n.lat > 0 && n.s > g.a && n.s < g.b) ? 0 : KERB); else if (al < p.w + 2.4) return lerp(p.y, p.y - UNDER, (al - p.w) / 2.4);
    } return land(x, z);
  }
  const hard = (n) => { if (!n) return false; if (spur) { const [u, l] = spur.local(...((q) => [q.x + q.tz * n.lat, q.z - q.tx * n.lat])(on(n.s))); if (u > spur.from && u < spur.len && Math.abs(l) < spur.w + .2) return true; } // the closed road
    const w = track[n.i].w, al = Math.abs(n.lat); return al < w + .2 || (n.lat > 0 && al < w + prom(n.s)) || (al < w + WALK && !!walk(n.s)) || !!padAt(n.s, n.lat); }; // tarmac or paving under the wheels

  // --- the road surface, in pieces about 120 m long. road: lat, s, half-width, kind. mark: lane line, divided, how much paint
  function slabs() {
    const out = new Map(), put = (key) => { if (!out.has(key)) out.set(key, { pos: [], road: [], mark: [], idx: [] }); return out.get(key); };
    const paint = (s) => { const c = sections.find((q) => q.broken && s > q.a && s < q.b); return [single(s) > .5 ? 99 : plain(s) * .5, divided(s) ? open(s, 1) ? 2 : 1 : 0, c ? -c.broken : 1 - bulge(s, 46)]; }; // y 2: a gap in the divider; z below 0: broken tarmac
    function strip(kind, a, b, step, cols, y, side = 0, O = on, tag = '') { // cols(s): where the points lie across the road; y(s, lat, place, which column). O, tag: another way than the road
      for (let s0 = a; s0 < b - .01;) {
        const s1 = Math.min(b, (Math.floor(s0 / 120 + 1e-6) + 1) * 120), o = put(`${tag}${Math.floor((s0 + .01) / 120)}`), n = Math.max(1, Math.ceil((s1 - s0) / step)); let k = o.pos.length / 3;
        for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n), c = cols(s), m = O === on ? paint(s) : [99, 0, 1]; for (let j = 0; j < c.length; j++) { const l = c[j], q = O(s, l); o.pos.push(q.x, y(s, l, q, j), q.z); o.road.push(l, s, q.w, typeof kind === 'function' ? kind(s, j) : kind); o.mark.push(...m); } if (i) for (let j = 0; j < c.length - 1; j++) { const u = k + (i - 1) * c.length + j, v = u + c.length, up = c[j + 1] === c[j] ? side < 0 : c[j + 1] > c[j]; up ? o.idx.push(u, v, u + 1, u + 1, v, v + 1) : o.idx.push(u, u + 1, v, u + 1, v + 1, v); } }
        s0 = s1;
      }
    }
    for (let s = 0; s < L;) { // the carriageway: fine where it is rough, coarse where it is smooth
      const r = rough(s + .05), cv = cave(s + .05), stn = !!C.stone && over(s + .05), dt = !!dirt(s + .05) && !stn; let e = s; while (e < L && rough(e + .05) === r && cave(e + .05) === cv && (!!dirt(e + .05) && !(!!C.stone && over(e + .05))) === dt && (!!C.stone && over(e + .05)) === stn) e += .5; e = Math.max(e, s + .5); e = Math.min(e, L); const c = r ? 26 : dt ? 12 : 6;
      const swell = bulge((s + e) / 2, 40) || circles.some((q) => q > s && q < e); strip((stn ? PAD : dt ? DIRT : ROAD) + (cv ? CAVE : 0), s, e, r ? .34 : dt ? .9 : swell ? 2.5 : 3.5, (u) => { const w = on(u).w; return Array.from({ length: c + 1 }, (_, i) => -w + 2 * w * i / c + (dt && i > 0 && i < c ? (hash(Math.round(u * 7), i) - .5) * .5 * w / c : 0)); }, /* earth: uneven triangles, so it reads as ground, not a picture */ (u, l, q) => q.y + (r || dt ? bump(u, l, q.w) : 0)); s = e;
    }
    for (const side of [1, -1]) { // beside it: footpath with a painted kerb, flush where you can drive in, a rail on bridges, earth elsewhere
      const what = (s) => cave(s) ? 'tube' : side > 0 && prom(s) ? 'prom' : pads.some((p) => p.wild && p.side === side && s > p.a && s < p.b && (s < p.s + PULL[0] || s > p.s + PULL[1])) ? 'gap' : pads.some((p) => p.side === side && s > p.a && s < p.b) ? (pads.some((p) => p.view && p.side === side && s > p.a && s < p.b) ? 'dirt' : 'pad') : over(s) ? 'deck' : gaps.some((g) => g.side === side && s > g.a && s < g.b) ? 'gap' : walk(s) ? 'walk' : 'verge';
      for (let s = 0; s < L;) {
        const w = what(s + .05); let e = s; while (e < L && what(e + .05) === w) e += .5; e = Math.min(e, L); const W = (u) => on(u).w;
        if (w === 'walk') { strip(EDGE, s, e, 3, (u) => [W(u) * side, W(u) * side], (u, l, q, j) => q.y + j * KERB, side); strip(PATH, s, e, 3, (u) => [W(u) * side, (W(u) + WALK) * side], (u, l, q) => q.y + KERB); strip(VERGE, s, e, 6, (u) => [(W(u) + WALK) * side, (W(u) + WALK) * side], (u, l, q, j) => q.y + (j ? -UNDER - .1 : KERB), -side); }
        else if (w === 'prom') { const P = (u) => W(u) + C.prom.w(u); strip(EDGE, s, e, 3, (u) => [W(u), W(u)], (u, l, q, j) => q.y + j * flush(u)); strip(PATH, s, e, 3, (u) => [0, .5, 1].map((k) => lerp(W(u), P(u), k)), (u, l, q) => q.y + flush(u)); strip(PAD, s, e, 3, (u) => [P(u), P(u) + .02, P(u) + .72, P(u) + .74], (u, l, q, j) => q.y + [0, WALL + KERB, WALL + KERB, -7][j]); /* the sea wall: wide enough to sit on */ for (const [u, f] of [[C.prom.a, 1], [C.prom.b, -1]]) if (Math.abs(u - s) < 1 || Math.abs(u - e) < 1) { const o = put(`${Math.floor((u + f * .05) / 120)}`), k = o.pos.length / 3; for (const [l, y] of [[W(u + f), 0], [W(u + f), KERB], [P(u + f), KERB], [P(u + f), WALL + KERB], [P(u + f) + .74, WALL + KERB], [P(u + f) + .74, -7], [W(u + f), -1]]) { const q = on(u + f * .05, l); o.pos.push(q.x, q.y + y, q.z); o.road.push(l, u, q.w, PAD); o.mark.push(0, 0, 0); } o.idx.push(k, k + 1, k + 6, k + 1, k + 2, k + 6, k + 6, k + 2, k + 5, k + 2, k + 3, k + 5, k + 3, k + 4, k + 5); } } // and its two ends
        else if (w === 'gap') strip(PLAIN, s, e, 3, (u) => [W(u) * side, (W(u) + WALK + .4) * side], (u, l, q) => q.y);
        else if (w === 'tube') strip(PATH + CAVE, s, e, 4, (u) => [W(u) * side, (W(u) + 1) * side], (u, l, q, j) => q.y + j * .22);
        else if (w === 'deck') { strip(C.stone ? PAD : PATH, s, e, 5, (u) => [W(u) * side, (W(u) + 1.6) * side], (u, l, q) => q.y); }
        else if (w === 'verge') strip(VERGE, s, e, 4, (u) => [W(u) * side, (W(u) + 2.4) * side], (u, l, q, j) => q.y - j * (UNDER + .06));
        else strip(w === 'dirt' ? DIRT : PAD, s, e, 6, (u) => [0, .25, .5, .75, 1].map((k) => (W(u) + (w === 'dirt' && pads.some((p) => p.wild && p.side === side && u > p.a && u < p.b) ? PARK : DEEP) * k) * side), (u, l, q, j) => q.y + (j ? .02 : 0));
        s = e;
      }
    }
    for (const c of circles) for (const side of [1, -1]) { // side roads, and zebra crossings before the circle
      const p = on(c), o = put(`${Math.floor(c / 120)}`), k = o.pos.length / 3; for (let i = 0; i <= 12; i++) for (const u of [-7, 7]) { const l = (p.w + WALK + .3 + i * 7) * side, x = p.x + p.tz * l + p.tx * u, z = p.z - p.tx * l + p.tz * u; o.pos.push(x, p.y + .01, z); o.road.push(u, i * 7 + c, 7, PLAIN); o.mark.push(0, 0, 0); if (i && u > 0) { const b = k + i * 2, a = b - 2; side > 0 ? o.idx.push(a, a + 1, b, a + 1, b + 1, b) : o.idx.push(a, b, a + 1, a + 1, b, b + 1); } }
      const q = c + side * 41; strip(ZEBRA, q - 1.6, q + 1.6, 1.6, (u) => [-on(u).w + .4, 0, on(u).w - .4], (u, l, r) => r.y + .012);
    }
    for (const [a, b] of tunnels) { // the tube: walls and an arched roof over the road and its ledges, then a face round each mouth
      const R = (u) => on(u).w + 1; strip(TUBE, a, b, 4, (u) => ARCH.map(([f]) => -R(u) + 2 * R(u) * f), (u, l, q, j) => q.y + ARCH[j][1]);
      for (const [s, f] of [[a, -1], [b, 1]]) { const p = on(s), o = put(`${Math.floor(s / 120)}`), k = o.pos.length / 3, r = p.w + 1, W = r + 9, H = 13, inner = ARCH.map(([u, y]) => [-r + 2 * r * u, y]), outer = [[-W, -1], [-W, 4.3], [-W, H * .6], [-W * .6, H], [0, H], [W * .6, H], [W, H * .6], [W, 4.3], [W, -1]];
        for (const [l, y] of [...inner, ...outer]) { const q = on(s, l); o.pos.push(q.x, p.y + y, q.z); o.road.push(l, s + f * .02, p.w, TUBE + .5); o.mark.push(0, 0, 0); } // .5: the face of the mouth
        for (let i = 0; i < inner.length - 1; i++) { const A_ = k + i, B_ = k + i + 1, C_ = k + inner.length + i, D_ = C_ + 1; o.idx.push(A_, C_, B_, B_, C_, D_); } }
    }
    for (const a of alts) { // a side track: earth between grassy edges, and where it goes through a hill, a cave of rough rock
      const O = (u, l) => aOn(a, u, l), tag = `a${a.i}:`, W = () => a.w, y = (u, l, q) => q.y + a.soil(u, l) * (1 - smooth(a.w - .9, a.w - .1, Math.abs(l))) - (offRoadS(a, u) ? 0 : .03);
      for (let u = a.a; u < a.b;) { const tb = aTube(a, u + .05); let e = u; while (e < a.b && aTube(a, e + .05) === tb) e += .5; e = Math.min(e, a.b);
        { const W_ = tb ? a.w + 1.25 : a.w; strip(DIRT + (tb ? CAVE : 0), u, e, .9, (v) => Array.from({ length: 11 }, (_, i) => -W_ + 2 * W_ * i / 10 + (i > 0 && i < 10 ? (hash(Math.round(v * 7), i + 30) - .5) * .5 * W_ / 10 : 0)), y, 0, O, tag); } // in a cave the floor runs to the walls
        if (!tb) for (const side of [1, -1]) strip(VERGE, u, e, 3, () => [a.w * side, (a.w + 1.4) * side], (v, l, q, j) => q.y - j * (UNDER + .1), side, O, tag);
        else { const R = a.w + 1.2; strip(ROCK, u, e, 2, () => ARCH.map(([f]) => -R + 2 * R * f), (v, l, q, j) => q.y + ARCH[j][1] * 1.1 + (j > 1 && j < ARCH.length - 2 ? .5 * noise(v / 3, j) : 0), 0, O, tag); }
        u = e; }
      for (const [u0, u1] of a.tunnels) for (const [s_, f] of [[u0, -1], [u1, 1]]) { const p = aOn(a, s_), o = put(`${tag}m${s_ | 0}`), k = o.pos.length / 3, r = a.w + 1.2, Wd = r + 10, H = 15, j = (i) => 1.6 * noise(s_ / 7 + i * 1.7, i), inner = ARCH.map(([v, yy]) => [-r + 2 * r * v, yy * 1.1]), outer = [[-Wd, -1.5], [-Wd - j(1), 5 + j(2)], [-Wd * .85 + j(3), H * .62 + j(4)], [-Wd * .45 + j(5), H + j(6)], [j(7), H + 1.5 + j(8)], [Wd * .45 + j(9), H + j(10)], [Wd * .85 + j(11), H * .62 + j(12)], [Wd + j(13), 5 + j(14)], [Wd, -1.5]]; /* a ragged face of rock, big enough to hide where the hill is cut for the opening */
        for (const [l, yy] of [...inner, ...outer]) { const q = aOn(a, s_, l); o.pos.push(q.x, p.y + yy, q.z); o.road.push(l, s_ + f * .02, a.w, ROCK + .4); o.mark.push(0, 0, 0); } // the rock round the mouth
        for (let i = 0; i < inner.length - 1; i++) { const A_ = k + i, B_ = k + i + 1, C_ = k + inner.length + i, D_ = C_ + 1; o.idx.push(A_, C_, B_, B_, C_, D_); } }
    }
    if (spur) { // the closed road straight on: tarmac with a divider line, flat at the height of the junction
      const o = put(`${Math.floor(spur.s / 120)}`), n = 14, cols = [-1, -.5, 0, .5, 1], k = o.pos.length / 3;
      for (let i = 0; i <= n; i++) { const u = lerp(spur.from, spur.len, i / n); for (const c of cols) { const l = c * spur.w, q = spur.at(u, l); o.pos.push(q.x, spur.y + .015, q.z); o.road.push(l, spur.s + u, spur.w, ROAD); o.mark.push(spur.w * .5, 1, 1); } if (i) for (let j = 0; j < cols.length - 1; j++) { const u_ = k + (i - 1) * cols.length + j, v_ = u_ + cols.length; o.idx.push(u_, v_, u_ + 1, u_ + 1, v_, v_ + 1); } }
    }
    for (const p of pads) { // the edges of a forecourt go down into the ground
      if (prom(p.s) && p.side > 0) continue;
      const o = put(`${Math.floor(p.s / 120)}`), w = on(p.s).w, D = p.wild ? PARK : DEEP, a = p.wild ? p.s + PULL[0] : p.a, b = p.wild ? p.s + PULL[1] : p.b, P = [[a, 0], [a, D], [b, D], [b, 0]]; for (let i = 0; i < 3; i++) { const k = o.pos.length / 3; for (const [u, l] of [P[i], P[i + 1]]) for (const d of [.02, -UNDER - .1]) { const q = on(u, p.side * (w + l)); o.pos.push(q.x, q.y + d, q.z); o.road.push(l, u + l, w, p.view ? DIRT : PAD); o.mark.push(0, 0, 0); } o.idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
    return out;
  }

  function buildTerrain(least = 1) {
    return meshTerrain(land, (x, z) => {
      const m = alts.length && altAt(x, z); if (m && m.d < m.alt.w + 30) { if (m.d < m.alt.w + 12 && m.alt.tunnels.some(([u, v]) => (m.s > u - 6 && m.s < u + 18) || (m.s > v - 18 && m.s < v + 6))) return Math.max(least, 2); const d = m.d - m.alt.w; return Math.max(least, d < 10 ? 4 : 8); }
      const n = near(x, z); if (n && n.d < track[n.i].w + 12 && tunnels.some(([a, b]) => (n.s > a - 12 && n.s < a + 20) || (n.s > b - 20 && n.s < b + 12))) return Math.max(least, 2); /* fine ground round a tunnel's mouth, so the cut for the opening is a neat one */ if (n) { const d = n.d - track[n.i].w; return Math.max(least, over(n.s, -24) && d < 22 ? 4 : d < 14 ? 8 : d < 44 ? 8 : 16); } return C.fineness?.(x, z) ?? (base(x, z) < 1 ? 16 : far(x, z) < 500 ? 32 : 64);
    }, -2048, 2048, 64, .12, tunnels.length || alts.some((a) => a.tunnels.length) ? mouth : null);
  }
  function mouth(x, z, size) { // no ground across a tunnel's mouth: only the ground low enough to block the opening goes, the hill above it stays
    const low = (y, top) => { const h = land(x, z); return h < y + top; };
    const m = alts.length && altAt(x, z); if (m && m.alt.tunnels.some(([u, v]) => (m.s > u - 2 && m.s < u + 16) || (m.s > v - 16 && m.s < v + 2)) && Math.abs(m.lat) < m.alt.w + 2 + size * .5) return low(aOn(m.alt, m.s).y, 8.2);
    const n = near(x, z); if (!n) return false; const r = on(n.s).w + 1.5 + size * .5; return Math.abs(n.lat) < r && tunnels.some(([a, b]) => (n.s > a - 9 && n.s < a + 18) || (n.s > b - 18 && n.s < b + 9)) && low(on(n.s).y, 7.6); }
  const posts = track.filter((_, i) => i % 60 === 0), far = (x, z) => { let m = 1e9; for (const p of posts) m = Math.min(m, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(m); }; // rough distance to the road

  // --- everything that stands around
  const st = stations.map((q) => { const p = on(q.s), side = q.side || 1; return { ...q, side, w: p.w, y: p.y, spot: (u, l) => on(q.s + u, side * (p.w + l)) }; }), fuel = st[0], last = st.at(-1);
  let fire = null; // where the campfire burns at the end of the trip: worked out here from the road, so a leg prepared ahead of time (ahead.js) has it too
  { const v = st.at(-1); if (v?.view && C.wild) { const f = v.spot(6, 37); fire = { x: f.x, y: height(f.x, f.z) - .02, z: f.z }; } }
  function scatter() {
    const R = rng(C.seed || 7), out = {}, boxes = [];
    const put = (t, x, z, o = {}) => { const e = { x, z, y: o.y ?? height(x, z) - (o.sink || 0), ry: o.ry ?? R() * 6.283, s: o.s ?? 1, rx: o.rx || 0, rz: o.rz || 0 }; for (const k of ['name', 'c', 'block', 'lines', 'ink', 'keep']) if (o[k] !== undefined) e[k] = o[k]; (out[t] ||= []).push(e); return e; };
    const beside = (t, s, lat, o = {}) => { const p = on(s, lat), face = lat > 0 ? Math.atan2(-p.tz, p.tx) : Math.atan2(p.tz, -p.tx); return put(t, p.x, p.z, { ...o, ry: (o.along ? p.h : face) + (o.turn || 0) }); }; // facing the road, or along it
    // a building needs its whole footprint: off the road, off the forecourts, off the other buildings. The front is at z = 0
    const corners = (x, z, a, w, d) => { const c = Math.cos(a), s = Math.sin(a); return [[-w / 2, 0], [w / 2, 0], [w / 2, -d], [-w / 2, -d]].map(([u, v]) => [x + c * u + s * v, z - s * u + c * v]); };
    const clash = (P, Q) => { for (const [M] of [[P], [Q]]) for (let i = 0; i < 2; i++) { const nx = M[i + 1][1] - M[i][1], nz = M[i][0] - M[i + 1][0], a = P.map((p) => p[0] * nx + p[1] * nz), b = Q.map((p) => p[0] * nx + p[1] * nz); if (Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a)) return false; } return true; };
    const free = (P, gap = .3) => { const mx = (P[0][0] + P[2][0]) / 2, mz = (P[0][1] + P[2][1]) / 2; for (const [x, z] of [...P, [mx, mz], ...P.map((p, i) => [(p[0] + P[(i + 1) % 4][0]) / 2, (p[1] + P[(i + 1) % 4][1]) / 2])]) { const n = near(x, z); if (n && (n.d < track[n.i].w + (walk(n.s) ? WALK : 2) + gap || padAt(n.s, n.lat, 1))) return false; if (base(x, z) < 1.5) return false; if (alts.length) { const m = altAt(x, z); if (m && Math.abs(m.lat) < m.alt.w + 4 + gap) return false; } } /* and off the side tracks */ return !boxes.some((b) => Math.hypot(b.x - mx, b.z - mz) < 46 && clash(P, b.P)); };
    const book = (P) => boxes.push({ P, x: (P[0][0] + P[2][0]) / 2, z: (P[0][1] + P[2][1]) / 2 }), build = (t, x, z, a, o = {}) => { const [w, d] = SIZE[t], P = corners(x, z, a, w, d); if (!free(P, o.gap)) return false; book(P); put(t, x, z, { y: (near(x, z) ? land(x, z) + (o.up ?? .12) : base(x, z)) - .1, ry: a, c: TINT[R() * TINT.length | 0], ...o }); return true; };
    for (const c of circles) { // side roads first, so nothing is built on them
      const p = on(c); put('Isle', p.x, p.z, { y: p.y, ry: p.h }); put(c === circles[0] ? 'Clock' : 'Anchor', p.x, p.z, { y: p.y + .35, ry: p.h });
      for (const side of [1, -1]) { const a = on(c - 8, side * (p.w + 1)), b = on(c + 8, side * (p.w + 1)), e = (q) => [q.x + p.tz * side * 86, q.z - p.tx * side * 86]; book([[a.x, a.z], [b.x, b.z], e(b), e(a)]); boxes.at(-1).side = true;
        const spot = (u, l) => [p.x + p.tz * side * (p.w + l) + p.tx * u, p.z - p.tx * side * (p.w + l) + p.tz * u], ry = Math.atan2(p.tz * side, -p.tx * side);
        for (const u of [-5.4, -3.2, -1, 1.2, 3.4, 5.6]) { const [x, z] = spot(u, 11 + R()); put('Barricade', x, z, { ry: ry + (R() - .5) * .2, y: p.y }); } for (const [t, u, l] of [['PAuto', -5, 18], ['PCab', 4.8, 22], ['PAuto', -5, 23], ['PCar', 5, 31], ['PCab', -4.8, 36]]) { const [x, z] = spot(u, l); put(t, x, z, { y: p.y + .01, ry: ry + (u > 0 ? 0 : Math.PI), c: CARS[R() * CARS.length | 0] }); }
        for (const u of [1, -1]) for (let l = WALK + 14, k = 0; l < 84 && k < 9; k++) { const t = ['ChawlA', 'ChawlB', 'ChawlC'][R() * 3 | 0], W = SIZE[t][0], [x, z] = spot(u * 9.4, l + W / 2); build(t, x, z, Math.atan2(-p.tx * u, -p.tz * u)); l += W + .5; }
        const [x, z] = spot(0, 88); put('FlatsA', x, z, { ry: Math.atan2(-p.tz * side, p.tx * side), y: p.y - .1, c: TINT[2] }); }
    }
    for (const q of st) { // the fuel station: pumps under a roof, a lit shop behind, and the price board by the road
      const { side } = q, ground = q.view && q === st.at(-1) && !!C.wild, put_ = (t, u, l, o = {}) => { const p = q.spot(u, l); return put(t, p.x, p.z, { y: ground ? undefined : q.y + .02, /* at the end viewpoint the land rises: everything stands on it */ ry: Math.atan2(-p.tz * side, p.tx * side) + (o.turn || 0), ...o }); };
      if (q.view && prom(q.s)) { put_('Sign', -38, 2, { turn: Math.PI, name: q.name, y: q.y + KERB }); for (const [t, u, l, r] of [['StallA', 27, 17.5, 0], ['StallB', -28, 17.5, 0], ['Cart', 20.5, 18.5, 0], ['PCab', -21, 14, Math.PI / 2], ['PCab', 22, 5.5, Math.PI / 2]]) put_(t, u, l, { turn: r, c: CARS[0] }); continue; } // on the seafront: a paved bay by the wall, bhel puri, kulfi and a cab or two
      if (q.view) { for (let u = -30; u <= 30; u += 10) put_('Fence', u, 44, { turn: Math.PI / 2 }); for (const l of [8, 22, 38]) put_('Fence', -33.5, l, { turn: 0, s: l === 38 ? .7 : 1 }), put_('Fence', 33.5, l, { turn: 0, s: l === 38 ? .7 : 1 }); if (q === st.at(-1) && C.wild) {
          const R2 = rng(97), lump = (cu, cl, big) => { put_('RockB', cu, cl, { s: big, sink: big * .55, turn: R2() * 6.3 }); for (let i = 0; i < 3; i++) { const a = R2() * 6.3, d = big * (1.1 + R2() * .7); put_(['RockA', 'RockC', 'RockA'][i], cu + Math.cos(a) * d, cl + Math.sin(a) * d, { s: .45 + R2() * .5, sink: .12, turn: R2() * 6.3 }); } };
          for (const [cu, cl, big] of [[-15, 27, 2.2], [13, 25, 1.9], [-19, 34, 1.6], [-4, 23.5, 1.4], [19, 33, 1.5]]) lump(cu, cl, big); // rock breaking through the grass in clusters: a low dark sheet and a few stones round it
          for (let u = -29; u <= 29; u += 4.5 + R2() * 2.5) { const big = R2() < .35; put_(big ? 'RockB' : R2() < .5 ? 'RockC' : 'RockA', u, 46.5 + R2() * 2.5, { s: big ? 1.6 + R2() * .8 : .8 + R2() * .7, sink: big ? .45 : .15, turn: R2() * 6.3 }); } // the broken rocky lip, just past the fence
          put_('Campfire', 6, 37, { turn: .4 }); const f = q.spot(6, 37); fire = { x: f.x, y: height(f.x, f.z) - .02, z: f.z }; } put_('Sign', -24, 3, { turn: Math.PI, name: q.name }); for (const [t, u, l, r] of [['StallA', 26, 38, 0], ['StallB', -26, 38, 0], ['PCar', 29, 30, 1.5], ['PAuto', -29, 31, .3]]) put_(t, u, l, { turn: r, c: CARS[(u + 40) % CARS.length | 0], ...(t[0] === 'P' ? { y: undefined } : {}) }) /* parked cars sit on the ground where they are, not at the forecourt's height */; continue; } // a lookout: just a railing at the edge of the world
      put_('Canopy', 0, 23); for (const u of [-7, 7]) for (const l of [20, 26.5]) put_('Pump', u, l); put_('Store', 0, 35, { c: '#f4efe2', lines: [q.name] }); put_('Totem', 27, 4.5, { turn: side * Math.PI / 2, lines: [q.brand, 'PETROL  104.2', 'DIESEL   92.1', 'CNG      77.0'] }); put_('AirPoint', -24, 31);
      put_('Hoarding', -20, 41, { lines: q.ad, ink: '#1f3f6a' }); for (const [t, u, l, r] of [['PAuto', -15, 32, .4], ['PCar', -29, 23, .1], ['Cart', -13.5, 9, 0]]) put_(t, u, l, { turn: r, c: CARS[(u + 40) % CARS.length | 0] });
      for (const u of [-31, 31]) for (const l of [14, 38]) put_('LampOne', u, l, { turn: u < 0 ? Math.PI / 2 : -Math.PI / 2 }); for (const u of [-28, -20, 12, 29]) put_('PalmTree', u, 44.5, { s: .8 + .3 * R() });
      for (let u = -30; u <= 30; u += 10) put_('Fence', u, 46.5, { turn: Math.PI / 2 }); for (const l of [8, 22, 38]) put_('Fence', -33.5, l, { turn: 0, s: l === 38 ? .7 : 1 }), put_('Fence', 33.5, l, { turn: 0, s: l === 38 ? .7 : 1 }); // the forecourt fenced round the back and sides
      for (let u = -13.5; u <= 13.6; u += 3) put_('Jersey', u, 1.3, { turn: Math.PI / 2 }); // and barriers along the road, with a way in at one end and out at the other
    }
    if (!C.stone) for (const [a, b] of bridges) { const n = Math.round((b - a) / 20); /* an old stone bridge brings its own railings: src/magic.js */ for (let i = 0; i < n; i++) { const s = a + (i + .5) * (b - a) / n, p = on(s); put('Span', p.x, p.z, { ry: p.h, y: p.y - .012 }); put('Pier', p.x, p.z, { ry: p.h, y: p.y - .012 }); } for (let s = a + 5; s < b; s += 10) for (const side of [1, -1]) { const p = on(s, side * (on(s).w + 1.35)); put('Rail', p.x, p.z, { ry: p.h, y: p.y }); } }
    for (let s = 12; s < L - 10; s += 3) if (divided(s) && bulge(s, 60) === 0 && !open(s) && !cave(s, 2)) { const p = on(s); put(prom(s) ? 'Median' : 'Jersey', p.x, p.z, { ry: p.h, y: p.y }); }
    for (let s = 20, i = 0; s < L - 10; s += 34, i++) { if (bulge(s, 50) || cave(s, 4)) continue; const p = on(s); if (divided(s)) { if ((i % 2 === 0 || prom(s)) && !open(s, 6)) put('LampTwo', p.x, p.z, { ry: p.h, y: p.y }); } else if (city(s)) { const side = i % 2 ? 1 : -1; if (!gaps.some((g) => g.side === side && s > g.a - 2 && s < g.b + 2)) beside('LampOne', s, side * (p.w + .5), { y: p.y + KERB }); } }
    for (const [s, side] of works) { for (let i = 0; i < 8; i++) beside('Barricade', s - 10 + i * 5.4, side * (i < 3 ? lerp(p_(s).w - .6, p_(s).w * .52, i / 2) : p_(s).w * .52), { along: true, turn: i < 3 ? side * .5 : Math.PI / 2, y: p_(s).y, block: true }); beside('RockB', s + 14, side * p_(s).w * .78, { s: 1.1, sink: .2, block: true }); beside('RockA', s + 19, side * p_(s).w * .8, { s: .8, block: true }); beside('Sign', s - 46, side * (p_(s).w + .8), { along: true, turn: side > 0 ? Math.PI : 0, name: 'Road works' }); }
    function p_(s) { return on(s); }
    for (const c of C.sections) if (c.sign !== false) beside('Sign', c.a - 14, p_(c.a).w + .8, { along: true, turn: Math.PI + .2, name: c.name });
    for (const c of cuts) { beside('Sign', c - 80, on(c - 80).w + .8, { along: true, turn: Math.PI + .2, name: 'U-turn ahead' }); beside('Sign', c + 80, -(on(c + 80).w + .8), { along: true, turn: .2, name: 'U-turn ahead' }); }
    for (const [s, lines, d = 1] of C.gantries || []) { const p = on(s); put('Gantry', p.x, p.z, { ry: p.h + (d > 0 ? Math.PI : 0), y: p.y - .2, lines, ink: '#f2f6ee' }); }
    for (const [s, side, lines, ink] of C.ads || []) { const p = on(s, side * (p_(s).w + (city(s) ? 6 : 9))); boxes.push({ x: p.x, z: p.z, P: corners(p.x, p.z, p.h, 4, 4) }); put('Hoarding', p.x, p.z, { ry: p.h + Math.PI - side * .35, y: p.y - .2, lines, ink, s: 1 }); }
    // shops wall to wall along the city streets, flats behind them, towers on the skyline
    for (const side of [1, -1]) for (let s = 8; s < L - 8;) { const k = city(s); if (!k || over(s)) { s += 10; continue; } const q = R(), t = q < .22 * k ? 'ChawlA' : q < .46 * k ? 'ChawlB' : q < .74 * k ? 'ChawlC' : q < .86 ? 'StallA' : q < .93 ? 'FlatsA' : 'gap', W = t === 'gap' ? 7 : SIZE[t][0]; const c = s + W / 2, p = on(c, side * (on(c).w + WALK + (t === 'FlatsA' ? 2.4 : .7)));
      if (t !== 'gap' && build(t, p.x, p.z, Math.atan2(-p.tz * side, p.tx * side))) s += W + (R() < .25 ? 2.5 : .25); else { if (t === 'gap' && free(corners(p.x, p.z, 0, 2, 2))) beside(R() < .5 ? 'BroadA' : 'PalmTree', c, side * (on(c).w + WALK + 3), { s: .6 + .3 * R(), sink: .1 }); s += t === 'gap' ? 7 : 4; } }
    for (let i = 0; i < 900; i++) { const s = R() * L, side = R() < .5 ? 1 : -1, l = 30 + 46 * R(); if (R() > city(s)) continue; const p = on(s, side * l); build(R() < .6 ? 'FlatsA' : 'FlatsB', p.x, p.z, Math.atan2(-p.tz * side, p.tx * side), { gap: 4 }); }
    let n = 0; for (let i = 0; i < 2600 && n < (C.skyline || 0); i++) { const s = R() * L, l = (R() < .5 ? 1 : -1) * (80 + 620 * R() ** 1.4), p = on(s, l), q = R(); if (near(p.x, p.z) || Math.max(Math.abs(p.x), Math.abs(p.z)) > 1990 || !C.built?.(p.x, p.z, R())) continue; const t = q < .16 ? 'TowerA' : q < .32 ? 'TowerB' : q < .7 ? 'BlockA' : 'BlockB'; if (build(t, p.x, p.z, Math.round(R() * 4) * Math.PI / 2 + .3 * noise(p.x / 400, p.z / 400), t[0] === 'T' ? { c: '#ffffff' } : {})) n++; }
    // street life: parked rickshaws and taxis, stalls, carts, bus stops
    for (let i = 0; i < 260; i++) { const s = 20 + R() * (L - 40), side = R() < .5 ? 1 : -1, k = city(s), p = on(s); if (!k || bulge(s, 44) || over(s, -20) || gaps.some((g) => g.side === side && s > g.a - 6 && s < g.b + 6) || works.some(([q]) => Math.abs(s - q) < 60)) continue; const q = R(), t = q < .42 ? 'PAuto' : q < .62 ? 'PCab' : q < .74 ? 'PCar' : q < .86 ? 'Cart' : 'Barrier'; if (boxes.some((b) => b.park && Math.hypot(b.x - on(s, side * p.w).x, b.z - on(s, side * p.w).z) < 6)) continue;
      if (t === 'Barrier') continue; const onPath = t === 'Cart' ? p.w + 1.2 : p.w + .55, e = beside(t, s, side * onPath, { along: true, turn: (side > 0 ? 0 : Math.PI) + (R() - .5) * .16, y: p.y + (t === 'Cart' ? KERB : .09), rz: t === 'Cart' ? 0 : -side * 0, c: CARS[R() * CARS.length | 0] }); boxes.push({ x: e.x, z: e.z, P: corners(e.x, e.z, 0, .1, .1), park: true }); }
    for (const s of C.stops || []) beside('Shelter', s, on(s).w + WALK - .3, { y: on(s).y + KERB });
    C.more?.({ put, beside, build, on, R, height, land, base, near, L, over, free, corners, prom, pads, track, spur, cave, book, alts, aOn, altAt, A, B });
    if (alts.length) for (const t in out) { if (!NATURE.test(t)) continue; out[t] = out[t].filter((e) => { const m = altAt(e.x, e.z); return !m || e.keep || Math.abs(m.lat) > m.alt.w + (/Tree|Broad|Palm/.test(t) ? 2.6 : 1.2) || (aTube(m.alt, m.s, 6) && false); }); } // nothing grows on a side track
    const houses = Object.entries(out).flatMap(([t, l]) => /^(Chawl|Flats|Block|Tower|Godown|Deco)/.test(t) ? l.map((o) => ({ x: o.x, z: o.z, c: Math.cos(o.ry), s: Math.sin(o.ry), w: SIZE[t][0] / 2, d: SIZE[t][1] })) : []); // no tree grows through a wall
    for (const t of ['PalmTree', 'BroadA', 'BroadB', 'BushA', 'BushB']) if (out[t]) out[t] = out[t].filter((e) => { const r = /Bush/.test(t) ? .8 : 1.9 * e.s; return !houses.some((h) => { const x = e.x - h.x, z = e.z - h.z; if (Math.abs(x) + Math.abs(z) > 70) return false; const u = x * h.c - z * h.s, v = x * h.s + z * h.c; return Math.abs(u) < h.w + r && v < r && v > -h.d - r; }); });
    return out;
  }
  const NATURE = /^(PalmTree|Broad|Bush|Rock|Fern|Flower)/;
  const SIZE = { ChawlA: [13.2, 10.6], ChawlB: [10.7, 10.6], ChawlC: [16.2, 11.6], FlatsA: [18, 14], FlatsB: [22.4, 15], TowerA: [25, 24], TowerB: [31, 22], BlockA: [18.4, 13.5], BlockB: [15.4, 15.5], Godown: [27, 37], DecoA: [23.8, 17], DecoB: [26.8, 17], DecoC: [20.8, 17], StallA: [4, 3.4], StallB: [4, 3.4] };
  const TINT = ['#e8d9b8', '#d9b48c', '#c9d2c4', '#e6c7b4', '#b9cdd3', '#efe6d0', '#d8c3a0', '#c8b7c4', '#e3cf9e', '#cdd8d6'], CARS = ['#e9e7e0', '#b8342a', '#4a78a8', '#a9adb0', '#6f7f4a', '#d8a53a'];

  // --- hooks for the rest of the game
  const face = (q) => { const p = on(q.s); return Math.atan2(-p.tz * q.side, p.tx * q.side); }, start = A + 24;
  const stop = C.next === undefined || last === fuel ? null : /* no stop built at the far end yet */ { s: last.s, next: C.next ?? (last.view ? C.trip : null), roam: C.roam, also: C.also, end: !!last.view, name: last.name, title: last.title || last.name, ready: !!C.next || !!last.view, in: (n) => !!n && !!padAt(n.s, n.lat, -2) && padAt(n.s, n.lat)?.s === last.s, bay: (i) => { const p = last.spot(-3 + i * 5, 13.4); return { x: p.x, z: p.z, y: last.y + .02, a: p.h }; } };
  const shops = st.filter((q) => !q.view), tollAt = stop && !stop.end ? last.s + 62 : null, tollSide = last.side || 1; // the toll's booms close your side of the road (the station's side) // a repair shop at every station with pumps; a toll just past a leg's last one
  const arrive = (i) => { const p = fuel.spot(-12 + i * 7, 13.4); return { x: p.x, z: p.z, y: fuel.y + .02, a: p.h }; }; // where you stand when a leg begins
  return { get fire() { return fire; }, id: C.id, title: C.title, lede: C.lede, trip: C.trip, number: C.number, open: true, far: 5200, bound: 2900, start, bends: [], track, sections, sectionAt, blocks, pit, at, near, height, land, on, lane, merge, cuts, open, tunnels, cave, single, spur, rain: C.rain, mist: C.mist, dusk: C.dusk, falls: C.falls, plain, hard, slabs, buildTerrain, scatter, divided, circles, bridges, pads, padAt, over, city, works,
    marks: { BRIDGE: bridges[0] }, narrow: [], soft: .8, run: [A, B], span: L, stop, arrive, shops, tollAt, tollSide, fine: (x, z) => !!near(x, z), river: () => 999, wet: C.wet, paint: C.paint, pace: C.pace, mix: C.mix, top: 19, day: .5, crowd: 430,
    walls: { ChawlA: [13, 9.6, 9.25], ChawlB: [10.5, 12.6, 9.25], ChawlC: [16, 6.6, 10.25], FlatsA: [17.6, 25, 12.25], FlatsB: [22, 37.5, 13.25], DecoA: [22, 18, 14], DecoB: [25, 21, 14], DecoC: [19, 18, 14] }, models: ['mumbai', ...(C.models || [])], trunks: ['BroadA', 'BroadB'], solids: ['Tanker', 'Median', 'DecoA', 'DecoB', 'DecoC', 'Fence', 'RockA', 'RockB', 'RockC', 'ChawlA', 'ChawlB', 'ChawlC', 'FlatsA', 'FlatsB', 'Godown', 'StallA', 'StallB', 'Pump', 'Store', 'Totem', 'AirPoint', 'LampOne', 'LampTwo', 'Jersey', 'Isle', 'Clock', 'Anchor', 'Rail', 'Shelter', 'Barricade', 'PAuto', 'PCab', 'PCar'],
    reach: { Tanker: 400, Barricade: 160, Cart: 150, StallA: 260, StallB: 260, PAuto: 220, PCab: 220, PCar: 220, LampOne: 260, LampTwo: 420, Jersey: 300, Rail: 520, PalmTree: 420, Pump: 260, AirPoint: 120, Sign: 170, ChawlA: 620, ChawlB: 620, ChawlC: 620, FlatsA: 900, FlatsB: 900, DecoA: 900, DecoB: 900, DecoC: 900, Median: 260, Tetra: 240, Couple: 130, Friends: 130, Stroller: 130 },
    CABIN: { x: fuel.spot(0, 23).x - 3, z: fuel.spot(0, 23).z - 3.4, y: fuel.y + 4.6 }, water: C.water, grass: C.grass && alts.length ? { ...C.grass, ok: (x, z, y) => C.grass.ok(x, z, y) && !(((m) => m && Math.abs(m.lat) < m.alt.w + .6)(altAt(x, z))) } : C.grass, air: C.air, grade: C.grade, hour: C.hour, sun: C.sun, moon: C.moon,
    alts, altAt, aOn, label: C.label, again: C.again, offroad: !!C.offroad, few: C.few, fresh: !!C.fresh, tollName: C.tollName, prom, ending: C.ending, made: C.made, magic: C.magic, gorge: C.gorge, sea: C.sea,
    surf: (x, z) => { if (alts.length) { const m = altAt(x, z); if (m && Math.abs(m.lat) < m.alt.w + .3 && offRoad(x, z)) return 'dirt'; } const n = near(x, z); return n && dirt(n.s) && Math.abs(n.lat) < on(n.s).w + .2 ? 'dirt' : null; },
    drive: (x, z) => { if (!alts.length) return false; const m = altAt(x, z); return !!m && Math.abs(m.lat) < m.alt.w + .5; }, // on a side track: as good as the road
    roofAt: (x, z, y) => { const m = alts.length && altAt(x, z); if (m && aTube(m.alt, m.s) && Math.abs(m.lat) < m.alt.w + 1.2) { const p = aOn(m.alt, m.s); return y < p.y + 7.4; } const n = near(x, z); if (!n || !cave(n.s)) return false; const r = on(n.s); return Math.abs(n.lat) < r.w + 1 && y < r.y + 6.6; },
    metres: (y) => Math.max(0, Math.round(y)), climb: () => 0, place: C.place, progress: (s) => clamp((s - A) / ((stop ? last.s : B) - A)), left: (s) => Math.max(0, C.togo - (clamp(s, A, B) - A)) / 1000, attract: C.attract ?? A + 260, lobby: { s: fuel.s, l: fuel.side * (fuel.w + 11.5), a: face(fuel) } };
}
