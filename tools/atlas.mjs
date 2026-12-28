// Draws the road atlas: the map pages in public/atlas and what is written on them in src/atlas-data.js, from the game's own roads.
// Run `npm run atlas` after changing a road, a rough stretch or a river. `node tools/atlas.mjs --check` only says whether the pages are up to date.
import fs from 'node:fs';
import { MAPS } from '../src/world.js';
const CHECK = process.argv.includes('--check'), ROOT = new URL('../', import.meta.url), files = {};
const INK = '#2b2118', RED = '#b3261e', PEN = '#5a5246', FIT = { desk: [560, 690], side: [372, 322], up: [362, 392] }, TRIP = ['mumbai', 'mumbai2', 'mumbai3', 'mumbai4', 'mumbai5'];
const GROUND = { valley: ['#cbd0a4', '#ddd3a2'], gata: ['#e0bd90', '#dfc9a0'], rohtang: ['#b9c5a0', '#cfd3ae'], blank: ['#ece4cf', '#f2ecdb'] };
const by = (fit, desk, side, up) => ({ desk, side, up })[fit], f1 = (v) => +v.toFixed(1), f0 = (v) => Math.round(v);
let seed = 1; const R = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, ran = (a, b) => a + (b - a) * R(), one = (l) => l[Math.floor(R() * l.length)];
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const line = (P) => 'M' + P.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L');

// --- the roads, seen from above, the start at the bottom
const N = 260, real = (id) => MAPS[id].map || MAPS[id], pick = (id) => { const t = real(id).track; return Array.from({ length: N + 1 }, (_, i) => t[Math.round(i / N * (t.length - 1))]); }, plan = (id) => pick(id).map((p) => [-p.x, -p.z]);
const chain = [[0, 0]]; TRIP.forEach((id, i) => { // the trip's legs end to end, each heading inland
  const P = plan(id), a = Math.atan2(P[N][1] - P[0][1], P[N][0] - P[0][0]), t = [.5, -.35, .25, -.45, .2][i] - a, c = Math.cos(t), s = Math.sin(t), [ox, oy] = chain.at(-1);
  for (let j = 1; j <= N; j += 4) { const x = P[j][0] - P[0][0], y = P[j][1] - P[0][1]; chain.push([ox + x * c - y * s, oy + x * s + y * c]); } });
const span = (l) => [Math.min(...l), Math.max(...l)];
class Road { // a road laid into a box on the page. open: how far the hairpins are spread out, by distance driven instead of height on the page
  constructor(P, cx, cy, w, h, open = 0, L = 1) {
    const [x0, x1] = span(P.map((p) => p[0])), n = P.length - 1, a = P[0][1], b = P[n][1], Q = open ? P.map(([x, y], i) => [x, (1 - open) * y + open * (a + (b - a) * i / n)]) : P, [y0, y1] = span(Q.map((p) => p[1]));
    Object.assign(this, { cx, cy, L, n, square: !open, mx: (x0 + x1) / 2, my: (y0 + y1) / 2, sx: w / (x1 - x0), sy: h / (y1 - y0) });
    this.P = Q.map(([x, y]) => [cx + (x - this.mx) * this.sx, cy + (y - this.my) * this.sy]); this.T = P.map((p, i) => [p[1], this.P[i][1]]).sort((p, q) => p[0] - q[0]);
  }
  at(s) { return this.P[Math.max(0, Math.min(this.n, Math.round(s / this.L * this.n)))]; }
  part(a, b) { const i = Math.floor(a / this.L * this.n); return this.P.slice(i, Math.max(Math.ceil(b / this.L * this.n), i + 1) + 1); }
  land(x, z, k = 1) { // anything else on its land, by the same rule
    const X = this.cx + (-x * k - this.mx) * this.sx, y = -z, T = this.T; if (this.square) return [X, this.cy + (y - this.my) * this.sy];
    const lo = T[0], hi = T.at(-1), f = (hi[1] - lo[1]) / (hi[0] - lo[0]); if (y <= lo[0]) return [X, lo[1] + (y - lo[0]) * f]; if (y >= hi[0]) return [X, hi[1] + (y - hi[0]) * f];
    return [X, [...T].sort((p, q) => Math.abs(p[0] - y) - Math.abs(q[0] - y)).slice(0, 9).reduce((s, q) => s + q[1], 0) / 9];
  }
}

// --- the drawing
const page = (W, H, inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none" stroke-linejoin="round" stroke-linecap="round">${inner}</svg>\n`;
function mesh(W, H, step, colour, amp = 7) { // the paper: a quiet low-poly sheet
  const nx = Math.round(W / step), ny = Math.round(H / step), a = W / nx, b = H / ny, G = []; let o = '';
  for (let y = 0; y <= ny; y++) { G.push([]); for (let x = 0; x <= nx; x++) G[y].push([x * a + (x && x < nx ? ran(-.34, .34) * a : 0), y * b + (y && y < ny ? ran(-.34, .34) * b : 0)]); }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const p = G[y][x], q = G[y][x + 1], r = G[y + 1][x], t = G[y + 1][x + 1];
    for (const T of (x + y) % 2 ? [[p, q, r], [q, t, r]] : [[p, q, t], [p, t, r]]) { const k = ran(-amp, amp), c = css(colour((T[0][0] + T[1][0] + T[2][0]) / 3, (T[0][1] + T[1][1] + T[2][1]) / 3).map((v) => v + k)); o += `<path d="M${T.map(([u, v]) => `${f0(u)} ${f0(v)}`).join('L')}Z" fill="${c}" stroke="${c}"/>`; } }
  return o;
}
function peak(x, y, w, h, a, b, snow) {
  [x, y, w, h] = [x, y, w, h].map(f0); const m = f0(x + w * .2);
  return `<path d="M${x - w} ${y}L${x} ${y - h}L${m} ${y}Z" fill="${a}"/><path d="M${x} ${y - h}L${x + w} ${y}L${m} ${y}Z" fill="${b}"/>` + (snow ? `<path d="M${x} ${y - h}L${f0(x - w * .36)} ${f0(y - h * .64)}L${f0(x - w * .1)} ${f0(y - h * .7)}L${f0(x + w * .08)} ${f0(y - h * .58)}L${f0(x + w * .36)} ${f0(y - h * .64)}Z" fill="#fbf8f1"/>` : '');
}
const tree = (x, y, k, c) => `<path d="M${f0(x - 5 * k)} ${f0(y)}L${f0(x)} ${f0(y - 15 * k)}L${f0(x + 5 * k)} ${f0(y)}Z" fill="${c}"/>`;
const house = (x, y, c) => `<path d="M${f0(x - 7)} ${f0(y)}v-8h14v8z" fill="#fbf5e4" stroke="${INK}" stroke-width="1.4"/><path d="M${f0(x - 10)} ${f0(y - 7)}l10 -8l10 8z" fill="${c}" stroke="${INK}" stroke-width="1.4"/>`;
const tent = (x, y) => `<path d="M${f0(x - 9)} ${f0(y)}l9 -14l9 14z" fill="#d9822f" stroke="${INK}" stroke-width="1.4"/><path d="M${f0(x - 2)} ${f0(y)}l2 -7l2 7z" fill="${INK}"/>`;
const rose = (x, y, r) => `<g opacity=".8"><circle cx="${x}" cy="${y}" r="${r}" stroke="${INK}" stroke-width="1.4"/><path d="M${x} ${y - r + 3}L${f1(x + r * .26)} ${y}L${x} ${y + r - 3}L${f1(x - r * .26)} ${y}Z" fill="${INK}"/><path d="M${x} ${y - r + 3}L${f1(x + r * .26)} ${y}L${f1(x - r * .26)} ${y}Z" fill="${RED}"/></g>`;
const grid = (W, H, c, o) => [1, 2, 3].map((i) => `<path d="M${f0(W * i / 4)} 0V${H}" stroke="${c}" stroke-width=".8" opacity="${o}"/>`).join('') + [1, 2, 3, 4].map((i) => `<path d="M0 ${f0(H * i / 5)}H${W}" stroke="${c}" stroke-width=".8" opacity="${o}"/>`).join('');
function strew(n, [x0, y0, x1, y1], draw, gap, clear, w, h, roads, rects, done, bar = () => false) { // things on the land, off the road and clear of the names
  const l = []; for (let i = 0; i < 5000 && l.length < n; i++) { const x = ran(x0, x1), y = ran(y0, y1);
    if (roads.some((P) => P.some((q, j) => !(j % 2) && (x - q[0]) ** 2 + (y - h / 2 - q[1]) ** 2 < clear * clear)) || rects.some(([a, b, c, e]) => x + w > a && x - w < a + c && y > b - 3 && y - h < b + e + 3) || done.some(([a, b]) => (x - a) ** 2 + (y - b) ** 2 < gap * gap) || bar(x, y)) continue;
    done.push([x, y]); l.push([y, draw(x, y)]); }
  return l.sort((a, b) => a[0] - b[0]).map((e) => e[1]).join('');
}

// --- a road's page. The words are kept apart (x, y, words, size, anchor, kind), as pictures cannot use the game's lettering
const FEW = { side: { gata: ['Cold Stream', 'Rockfall', 'The Ledge', 'Nakee La'], rohtang: ['Beas Bridge', 'Rahala Falls', 'Marhi Slush', 'Rohtang La'], valley: ['Washboard', 'Rollers', 'Cold Ford', 'Send It', 'Potholes'] }, up: { valley: MAPS.valley.sections.map((s) => s.name).filter((n) => n !== 'Timber Crossing') } };
const PINS = {};
function roadPage(id, fit) {
  const [W, H] = FIT[fit], big = fit === 'desk', m = MAPS[id], L = m.track.L, fs = by(fit, 17, 14, 15), band = big ? 20 : 0, top = by(fit, 64, 26, 34), loop = id === 'valley'; seed = { valley: 3, gata: 11, rohtang: 5 }[id] * 1000 + W;
  const cx = W / 2 + (loop ? by(fit, 0, 0, 10) : by(fit, 10, 10, id === 'gata' ? -13 : 0)), cy = H / 2 - (fit === 'up' ? 16 : 0), q = by(fit, 330, 196, 204);
  const r = new Road(plan(id), cx, cy, loop ? q : by(fit, 186, 122, 130), loop ? q : H - 2 * top - band, loop ? 0 : id === 'gata' ? .9 : .55, L), rects = [], words = []; let o = '';
  if (big) PINS[id] = Array.from({ length: 241 }, (_, i) => r.at(L * i / 240).map(f0)); // where the diary pins a photo: every 1/240 of the way
  const say = (x, y, t, size = fs, anchor = 0, kind = 0) => words.push([f0(x), f0(y), t, size, anchor, kind]); // anchor: -1 ends here, 0 starts, 1 middle
  const bends = (m.bends || []).map((b) => { let s = 0, d = 1e9; for (const p of m.track) { const e = Math.hypot(p.x - b.x, p.z - b.z); if (e < d) { d = e; s = p.s; } } return [b.k + 1, s]; });
  o += `<path d="${line(r.P)}" stroke="#fdf8ea" stroke-width="${big ? 7.5 : 5}"/>`; for (const s of m.sections) o += `<path d="${line(r.part(s.a, s.b))}" stroke="#f0a640" stroke-width="${big ? 11 : 9}" opacity=".8"/>`; o += `<path d="${line(r.P)}" stroke="${RED}" stroke-width="${big ? 3.4 : 2.6}"/>`;
  if (fit !== 'side') for (const [k, s] of bends) { const [x, y] = r.at(s), d = x > r.cx ? 1 : -1; say(x + d * 9, y + 4, String(k), 12, d > 0 ? 0 : -1, 1); }
  const side = { 1: [], [-1]: [] }, edge = (y, d) => { const l = r.P.filter((p) => Math.abs(p[1] - y) < 9).map((p) => p[0]); return l.length ? d > 0 ? Math.max(...l) : Math.min(...l) : cx; }; let last = 1;
  for (const s of m.sections) {
    const keep = FEW[fit]?.[id]; if (keep && !keep.includes(s.name)) continue; const [x, y] = r.at((s.a + s.b) / 2), w = s.name.length * fs * .44; let lx, ly, an;
    if (loop) { const a = x - r.cx, b = y - r.cy, n = Math.hypot(a, b) || 1; if (Math.abs(a) < .5 * n) { lx = x; ly = y + (b > 0 ? 26 : -16); an = 1; rects.push([lx - w / 2, ly - fs, w, fs + 4]); } else { const d = a > 0 ? 1 : -1; lx = x + d * 15; ly = y + 5; an = d > 0 ? 0 : -1; rects.push([Math.min(lx, lx + d * w), ly - fs, w, fs + 4]); } }
    else { let d = -last; last = d; if (side[d].some((v) => Math.abs(y - v) < fs + 5)) d = -d; side[d].push(y); lx = edge(y, d) + d * by(fit, 34, 16, 25); ly = y + 5; an = d > 0 ? 0 : -1; o += `<path d="M${f0(x)} ${f0(y)}H${f0(lx - d * 5)}" stroke="${INK}" stroke-width="1.1" opacity=".55"/>`; rects.push([Math.min(lx, lx + d * w) - 3, ly - fs, w + 6, fs + 4]); }
    o += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${big ? 5 : 4}" fill="#fbf8f1" stroke="${INK}" stroke-width="2"/>`; say(lx, ly, s.name, fs, an);
  }
  { let [x, y] = r.land(m.CABIN.x, m.CABIN.z); x = Math.max(34, Math.min(W - 60, x)); y = Math.min(H - 30 - band, y); // where you set off from
    if (id === 'rohtang') x = r.P[0][0] - by(fit, 70, 108, 52); if (id === 'gata') { x = r.P[0][0] - by(fit, 56, 66, 67); if (fit === 'up') y += 12; }
    o += id === 'gata' ? tent(x, y) : house(x, y, '#8a4a2c') + (id === 'rohtang' ? house(x - 17, y + 7, '#5f7a4c') + house(x + 15, y + 9, '#a0522d') : ''); rects.push([x - 32, y - 18, 64, 40]); say(x, y + (id === 'rohtang' ? 25 : 17), { valley: 'Cabin', gata: 'Camp', rohtang: 'Manali' }[id], fs - 1, 1); }
  { const x = W - band - by(fit, 34, 44, 24), y = id === 'gata' ? band + (big ? 58 : 40) : H - band - (big ? 38 : 26), k = big ? 20 : 13; rects.push([x - 30, y - 46, 60, 80]); o += rose(x, y, k); say(x, y - k - 4, 'N', Math.max(12, Math.round(k * .8)), 1); }
  if (big) { say(band + 10, H - band - 10, `Orange: rough stretches${bends.length ? ' · Numbers: hairpins' : ''} · Not to scale`, 14, 0, 1); rects.push([band, H - band - 30, 330, 30]); }
  // the water: the river as it runs beside the road, or the lake in the valley
  let water = '', wet = () => false; const [A, B] = GROUND[id].map(hex);
  if (m.river) {
    const [z0, z1] = span(m.track.map((p) => p.z)); let v = []; for (let i = 0; i <= 60; i++) { const z = z0 + (z1 - z0) * i / 60; let bx = 0, bd = 1e9; for (let x = -400; x <= 400; x += 4) { const d = m.river(x, z); if (d < bd) { bd = d; bx = x; } } if (bd < 4) v.push([bx, z]); }
    v = v.filter((_, i) => i % 3 === 0 || i === v.length - 1).map(([x, z]) => r.land(x, z, big ? .62 : .6)).sort((a, b) => a[1] - b[1]); // drawn closer to the road than it is, to fit the page
    if (id === 'gata') { const e = v.reduce((a, b) => b[0] > a[0] ? b : a); v = [[v[0][0] - 14, 0], ...v.filter((p) => p !== e), e, [W, e[1] + 4]]; } else v = [[v[0][0] - 12, 0], ...v, [v.at(-1)[0] + 34, H]];
    const p = line(v); water = `<path d="${p}" stroke="#8fb5b5" stroke-width="${big ? 13 : 8}"/><path d="${p}" stroke="#b4d0cd" stroke-width="${big ? 7 : 4}"/>`;
    const dense = v.slice(1).flatMap((b, i) => Array.from({ length: 8 }, (_, j) => [v[i][0] + (b[0] - v[i][0]) * j / 8, v[i][1] + (b[1] - v[i][1]) * j / 8])), h = big ? 46 : 34; wet = (x, y) => dense.some(([a, b]) => Math.abs(x - a) < (big ? 34 : 26) && b - y + h > -8 && b - y + h < h + 12);
  } else {
    const X = -10, Z = 5, shore = Array.from({ length: 40 }, (_, i) => { const a = i / 20 * Math.PI, c = Math.cos(a), s = Math.sin(a); let d = 0; while (d < 130 && m.height(X + c * d, Z + s * d) < m.WATER) d++; return r.land(X + c * d, Z + s * d); }), [x0, x1] = span(shore.map((p) => p[0])), [y0, y1] = span(shore.map((p) => p[1])), mx = shore.reduce((s, p) => s + p[0], 0) / 40, my = shore.reduce((s, p) => s + p[1], 0) / 40, f = r.at(m.sections.find((s) => s.name === 'Cold Ford').a + 30);
    water = `<path d="${line(shore)}Z" fill="#a9c6c4" stroke="#8fb5b5" stroke-width="${big ? 3 : 2}"/><circle cx="${f0(f[0])}" cy="${f0(f[1])}" r="${big ? 13 : 8}" fill="#a9c6c4" stroke="#8fb5b5" stroke-width="2"/>` + [[-34, -14], [16, -18], [-10, 2], [26, 8], [-40, 14]].map(([a, b]) => `<path d="M${f0(mx + a * (big ? 1 : .6))} ${f0(my + b)}q4 -4 8 0t8 0" stroke="#6f9a9a" stroke-width="1.6"/>`).join('');
    wet = (x, y) => (x > x0 && x < x1 && y > y0 && y < y1) || shore.some(([a, b]) => (x - a) ** 2 + (y - b) ** 2 < 400);
  }
  // the land
  const base = mesh(W, H, big ? 46 : 34, (x, y) => mix(A, B, y / H)), K = big ? 1.35 : 1, box = [band + 30, band + 50, W - band - 26, H - band - 20], roads = [r.P], done = []; let land = '';
  const hills = (n, b, a, c, snow, bar = wet) => strew(n, b, (x, y) => peak(x, y, ran(18, 28) * K, ran(27, 40) * K, a, c, snow(y)), 38 * K, 34 * K, 26 * K, 40 * K, roads, rects, done, bar);
  if (id === 'gata') land += hills(big ? 17 : 11, box, '#cc9868', '#ab774c', (y) => y < H * .42); if (id === 'rohtang') land += hills(big ? 11 : 7, box, '#a2a692', '#83897a', () => true, (x, y) => wet(x, y) || y > H * .62); if (loop) land += hills(big ? 7 : 4, [box[0], box[1], box[2], H * .24], '#a2a692', '#83897a', () => true);
  const leaf = { gata: ['#a9834f'], rohtang: ['#5f7a55', '#6f8a62', '#547050'], valley: ['#6f8a52', '#80955a', '#bb8f48'] }[id]; land += strew({ gata: [8, 5], rohtang: [80, 38], valley: [64, 30] }[id][big ? 0 : 1], box, (x, y) => tree(x, y, K, one(leaf)), 15 * K, 15 * K, 6 * K, 15 * K, roads, rects, done, wet);
  let rim = ''; if (big) { // the grid's letters and numbers round the edge
    rim = `<path d="M0 0H${W}V${H}H0ZM${band} ${band}V${H - band}H${W - band}V${band}Z" fill="#f6eed9" fill-rule="evenodd"/><rect x="${band}" y="${band}" width="${W - 2 * band}" height="${H - 2 * band}" stroke="${INK}" stroke-width="1.4"/>` + [1, 2, 3].map((i) => `<path d="M${f0(W * i / 4)} 0v${band}M${f0(W * i / 4)} ${H}v-${band}" stroke="${INK}"/>`).join('') + [1, 2, 3, 4].map((i) => `<path d="M0 ${f0(H * i / 5)}h${band}M${W} ${f0(H * i / 5)}h-${band}" stroke="${INK}"/>`).join('');
    for (let i = 0; i < 4; i++) say(W * (i + .5) / 4, 15, 'ABCD'[i], 14, 1, 3); for (let i = 0; i < 5; i++) say(10, H * (i + .5) / 5 + 5, String(i + 1), 14, 1, 3); }
  files[`public/atlas/${id}-${fit}.svg`] = page(W, H, base + water + grid(W, H, '#6f5b3e', .3) + land + rim + o); return words;
}

// --- the pencil pages: the trip in legs, and the last page
function pencil(id, fit) {
  const [W, H] = FIT[fit], f = Math.max(W / 560, .72), words = []; seed = 21000 + W; let o = mesh(W, H, fit === 'desk' ? 46 : 34, (x, y) => mix(hex(GROUND.blank[0]), hex(GROUND.blank[1]), y / H), 3) + grid(W, H, '#8b7a5c', .25);
  const hand = (x, y, t, size, turn = -4, anchor = 1) => words.push([f0(x), f0(y), t, size, anchor, 2, turn]), hill = (x, y, s) => { [x, y] = [x, y].map(f0); o += `<path d="M${f0(x - 24 * s)} ${y}L${x} ${f0(y - 30 * s)}L${f0(x + 24 * s)} ${y}M${f0(x - 7 * s)} ${f0(y - 21 * s)}l7 6l6 -7" stroke="${PEN}" stroke-width="1.8" opacity=".7"/>`; };
  if (id === 'next') { hand(W * .39, H * .47, 'where next?', by(fit, 64, 46, 46)); hill(W * .3, H * .28, 1.3 * f); hill(W * .38, H * .29, .9 * f); hill(W * .72, H * .75, 1.2 * f); const c = (l) => l.map(([x, y]) => `${f0(W * x)} ${f0(H * y)}`).join(' '); o += `<path d="M${c([[.12, .86]])}C${c([[.3, .6], [.45, .9], [.62, .62]])}S${c([[.8, .3], [.9, .16]])}" stroke="${PEN}" stroke-width="2.4" stroke-dasharray="2 9"/>`; }
  else {
    const r = new Road(chain, W * .55, H * .56, W * .66, H * .3); o += `<path d="${line(Array.from({ length: 11 }, (_, i) => [W * .13 + Math.sin(i * .9) * 7 * f, H * (.06 + i * .088)]))}" stroke="${PEN}" stroke-width="2" opacity=".8"/>` + [.2, .34, .48, .7, .84].map((y) => `<path d="M${f0(W * (fit === 'up' ? .065 : .03))} ${f0(H * y)}q5 -5 10 0t10 0" stroke="${PEN}" stroke-width="1.5" opacity=".55"/>`).join('');
    o += `<path d="${line(r.P)}" stroke="${PEN}" stroke-width="${fit === 'desk' ? 3 : 2.4}" stroke-dasharray="1 7"/>`; for (let i = 1; i < 5; i++) { const [x, y] = r.P[Math.floor(r.P.length * i / 5)]; o += `<circle cx="${f0(x)}" cy="${f0(y)}" r="4" fill="#f2ecdb" stroke="${PEN}" stroke-width="2"/>`; }
    const a = r.P[0], b = r.P.at(-1), size = Math.round(30 * f) + 2; for (const [x, y] of [a, b]) o += `<circle cx="${f0(x)}" cy="${f0(y)}" r="6" fill="${PEN}"/>`; hand(a[0] - 6, a[1] - 14, 'Mumbai', size, -3, 0); hand(b[0] + 14, b[1] + 44 * Math.max(f, .8), 'Lonavala', size, -3, -1);
    hand(W * .56, H * .2, 'at last!', by(fit, 72, 46, 50), -6); hill(W * .8, H * .42, 1.2 * f); hill(W * .72, H * .43, .8 * f); hill(W * .64, H * .86, f); hand(W * .07, H * .95, 'sea', Math.round(24 * f) + 2, -8, 0);
  }
  files[`public/atlas/${id === 'next' ? 'next' : 'mumbai'}-${fit}.svg`] = page(W, H, o); return words;
}

// --- all the roads on one sheet: the land is the picture; the game draws the roads, as it knows which you may drive
const thin = (P, e = .3) => { if (P.length < 3) return P; const [a, b] = [P[0], P.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy); let k = 0, far = 0; P.forEach((p, i) => { const d = n < 1e-6 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / n; if (d > far) { far = d; k = i; } }); return far > e ? [...thin(P.slice(0, k + 1), e).slice(0, -1), ...thin(P.slice(k), e)] : [a, b]; };
function sheet(fit) {
  const [W, H] = FIT[fit], w = W / 2, h = H / 2, fs = by(fit, 21, 15, 17), K = by(fit, 1.05, .62, .7), tall = h * by(fit, .62, .6, .62), wide = w * .36, y = h * by(fit, .57, .6, .59), q = Math.min(w * .56, h * .5); seed = 40000 + W;
  const r = { rohtang: new Road(plan('rohtang'), w * .5, y, wide, tall, .55), gata: new Road(plan('gata'), w * 1.5, y, wide, tall, .9), valley: new Road(plan('valley'), w * 1.5, h + y, q, q), mumbai: new Road(chain, w * .57, h + y, w * .62, h * .22) };
  const coast = (v) => w * .17 + w * .045 * Math.sin(v / 23 * 690 / H) - Math.max(0, h * 1.12 - v) * .9, T = (id, i) => hex(GROUND[id][i]), clamp = (v) => Math.max(0, Math.min(1, v));
  const base = mesh(W, H, fit === 'desk' ? 46 : 26, (x, v) => { if (v > h * .95 && x < coast(v)) return hex('#a9c6c4'); const a = clamp((x / W - .5) * 2.6 + .5); return mix(mix(T('rohtang', 0), T('gata', 0), a), mix(hex('#d3d5ac'), T('valley', 1), a), clamp((v / H - .5) * 2.6 + .5)); });
  const rects = [[0, 0], [w, 0], [w * .1, h], [w, h]].map(([a, b]) => [a, b, w * .95, fs * 2.6]), roads = Object.values(r).map((o) => o.P), done = [], n = by(fit, 9, 6, 6), hills = (n, b, a, c, snow, m = 30 * K) => strew(n, b, (x, v) => peak(x, v, ran(17, 25) * K, ran(26, 38) * K, a, c, snow), 36 * K, m, 24 * K, 36 * K, roads, rects, done), wood = (b, l) => strew(24, b, (x, v) => tree(x, v, .8 * K, one(l)), 13 * K, 12 * K, 5, 12 * K, roads, rects, done);
  const land = hills(n, [24 * K, 60 * K, w - 20 * K, h - 8], '#a2a692', '#83897a', true) + hills(n + 1, [w + 22 * K, 60 * K, W - 24 * K, h - 8], '#cc9868', '#ab774c', false) + hills(4, [w * .45, h * 1.3, w - 14, H - 14], '#aeb98a', '#929f70', false, Math.max(20 * K, 22)) + wood([10, 50 * K, w - 6, h - 6], ['#6f8562', '#7f9470']) + wood([w + 8, h * 1.15, W - 10, H - 10], ['#8a9a62', '#b98f4a']);
  files[`public/atlas/all-${fit}.svg`] = page(W, H, `${base}${land}<path d="M${w} 0V${H}M0 ${h}H${W}" stroke="#fffaf0" stroke-width="1.6" opacity=".6"/><rect y="${h}" width="${W}" height="18" fill="#4a3216" opacity=".07"/><rect x="${w - 16}" width="16" height="${H}" fill="#4a3216" opacity=".07"/>`);
  return Object.fromEntries(Object.entries(r).map(([id, o]) => [id, line(thin(o.P))]));
}

// --- what the notes page says
const km = (m) => `${m < 9950 ? (m / 1000).toFixed(1) : Math.round(m / 1000)} km`, climb = (id) => { const [a, b] = span(pick(id).map((p) => p.y)); return `${Math.round(b - a)} m`; };
const rise = (ids) => { const y = ids.flatMap((id) => pick(id).filter((_, i) => !(i % (ids.length * 4))).map((p) => p.y)), lo = Math.min(...y); return y.map((v, i) => `${f1(i / (y.length - 1) * 200)},${f1(61 - (v - lo) / 430 * 56)}`).join(' '); };
const facts = { valley: [['Long', km(MAPS.valley.track.L)], ['Rough stretches', String(MAPS.valley.sections.length)], ['Climbs', climb('valley')]], gata: [['Long', km(MAPS.gata.track.L)], ['Hairpins', String(MAPS.gata.bends.length)], ['Climbs', climb('gata')]], rohtang: [['Long', km(MAPS.rohtang.track.L)], ['Top', 'Rohtang La'], ['Climbs', climb('rohtang')]], mumbai: [['Long', km(TRIP.reduce((s, id) => s + real(id).track.L, 0))], ['Parts', String(TRIP.length)], ['Ends at', 'Lonavala']] };
const roads = Object.fromEntries(Object.keys(facts).map((id) => [id, { title: MAPS[id].title, lede: id === 'mumbai' ? 'The trip we always wanted.' : MAPS[id].lede, facts: facts[id], rise: rise(id === 'mumbai' ? TRIP : [id]), watch: id === 'mumbai' ? TRIP.map((leg, i) => { const s = real(leg).sections.find((o) => o.name === ['Creek Bridge', 'Tanker Down', 'Expressway Closed', 'Mud Slide', 'Bhushi Dam'][i]); return [s.name, s.hint]; }) /* one from each leg */ : MAPS[id].sections.map((s) => [s.name, s.hint]) }]));
const pages = Object.fromEntries(Object.keys(FIT).map((fit) => [fit, { size: FIT[fit], all: sheet(fit), valley: roadPage('valley', fit), gata: roadPage('gata', fit), rohtang: roadPage('rohtang', fit), mumbai: pencil('mumbai', fit), next: pencil('next', fit) }]));
files['src/atlas-data.js'] = `// Made by tools/atlas.mjs (npm run atlas); do not edit.\nexport const ROADS = ${JSON.stringify(roads)};\nexport const PAGES = ${JSON.stringify(pages)};\nexport const PINS = ${JSON.stringify(PINS)};\n`;

if (CHECK) { const old = Object.keys(files).filter((f) => { try { return fs.readFileSync(new URL(f, ROOT), 'utf8').replace(/\r\n/g, '\n') !== files[f]; } catch { return true; } }); console.log(old.length ? 'FAIL' : 'PASS', 'the road atlas matches the roads', '|', old.length ? `run npm run atlas: ${old.join(', ')}` : `${Object.keys(files).length} files`); process.exit(old.length ? 1 : 0); }
fs.mkdirSync(new URL('public/atlas/', ROOT), { recursive: true }); for (const [f, t] of Object.entries(files)) fs.writeFileSync(new URL(f, ROOT), t);
console.log(`${Object.keys(files).length} files, ${Math.round(Object.values(files).reduce((s, t) => s + t.length, 0) / 1024)} KB, words and lines ${Math.round(files['src/atlas-data.js'].length / 1024)} KB`);
