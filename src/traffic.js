// Traffic for the mountain roads: cars, taxis, buses and lorries that keep left, queue, brake and sound the horn.
// One computer drives them (the host in co-op) and sends each one's place on the road; everyone else follows that.
import { MAP, track, at, near, height, sections, sectionAt, clamp, lerp } from './world.js';
import { hash, smooth } from './util.js';
import { CARS } from './cars.js';

// metres, kilograms, m/s. wb: between axles, tw: half the width between wheels, side: how hard it corners
export const TYPES = {
  car: { name: 'a car', L: 3.5, W: 1.58, H: 1.46, wb: 2.36, tw: .66, R: .29, v: 10, side: 2.3, acc: 1.9, mass: 900, sway: 9 },
  taxi: { name: 'a taxi', L: 4.4, W: 1.76, H: 2.2, wb: 2.66, tw: .74, R: .35, v: 9, side: 2.0, acc: 1.6, mass: 1800, sway: 8 },
  bus: { name: 'a bus', L: 8.6, W: 2.34, H: 3.2, wb: 4.5, tw: .95, R: .46, v: 7.6, side: 1.5, acc: 1.0, mass: 9000, sway: 5.5 },
  auto: { name: 'a rickshaw', L: 2.75, W: 1.34, H: 1.75, wb: 2, tw: .56, R: .22, v: 8.4, side: 2.2, acc: 1.7, mass: 450, sway: 9, three: true },
  cab: { name: 'a city taxi', L: 3.95, W: 1.6, H: 1.5, wb: 2.44, tw: .66, R: .29, v: 9.6, side: 2.2, acc: 1.8, mass: 1100, sway: 8 },
  hrtc: { name: 'the HRTC bus', L: 8.6, W: 2.34, H: 3.2, wb: 4.5, tw: .95, R: .46, v: 12.5, side: 3.4, acc: 1.6, mass: 9000, sway: 4.5 }, // the hill bus: knows every bend, takes them at a pace nobody else would
  lorry: { name: 'a lorry', L: 7, W: 2.3, H: 3, wb: 4, tw: .93, R: .46, v: 6.6, side: 1.4, acc: .8, mass: 11000, sway: 5 },
};
export const ramAt = (T) => 4 + T.mass / 1500; // closing speed, m/s, that knocks one off its line: an auto at 15 km/h, a lorry only past 40
const WRECKS = 4; // at most this many wrecks at once, for the whole group; the oldest goes when nobody can see it
const MIX = ['bus', 'car', 'taxi', 'bus', 'car', 'lorry', 'taxi', 'car', 'lorry', 'bus', 'car', 'taxi'];
export const AMOUNTS = { off: 0, some: 16, busy: 26 }, MAGIC = 0x5452, SEND = .1, FULL = 48; // FULL: the most vehicles one message carries; the server has the same limit (server/host.mjs)
const END = 8, SEEN = 150; // where traffic turns round; how near a player must be to notice

// a point on the road between the stored ones
export function on(s, lat) {
  const n = track.length - 1, f = clamp(s / track.L) * n, i = Math.min(n - 1, f | 0), t = f - i, a = track[i], b = track[i + 1], tx = lerp(a.tx, b.tx, t), tz = lerp(a.tz, b.tz, t);
  return { x: lerp(a.x, b.x, t) + tz * lat, z: lerp(a.z, b.z, t) - tx * lat, y: lerp(a.y, b.y, t), tx, tz, w: lerp(a.w, b.w, t) };
}
// keep left: +1 goes up towards the pass, -1 comes down. Narrow places have one shared line.
export const narrow = () => MAP.narrow || [];
export function lane(s, d, k = 0) { // k: which lane, where there is more than one
  if (MAP.lane) return MAP.lane(s, d, k);
  let l = d * (1.75 + .35 * Math.max(0, at(s).w - 3.9)); for (const z of narrow()) l = lerp(l, z.lat(s), smooth(z.a - 16, z.a, s) * (1 - smooth(z.b, z.b + 16, s))); return l;
}
const quat = (yaw, pitch, roll) => { // turn, then tip, then lean
  const [a, b, c] = [yaw / 2, -pitch / 2, roll / 2], [sy, cy, sx, cx, sz, cz] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
  return { x: sx * cy * cz + cx * sy * sz, y: cx * sy * cz - sx * cy * sz, z: cx * cy * sz - sx * sy * cz, w: cx * cy * cz + sx * sy * sz };
};

export class Traffic {
  constructor(RAPIER, world, on = {}) { Object.assign(this, { R: RAPIER, world, on, list: [], acc: 0, sent: 0, t: 0, lead: true, over: 0, bumps: 0 }); }
  limits() { // how fast each kind may go at every point: bends and rough stretches, with room to brake before them
    const N = track.length, ds = track.L / (N - 1), K = track.map((_, i) => { const a = track[Math.max(0, i - 6)], b = track[Math.min(N - 1, i + 6)]; /* over a dozen metres: one kink in the line is not a hairpin */ return Math.abs(Math.asin(clamp(a.tx * b.tz - a.tz * b.tx, -1, 1))) / Math.max(.1, b.s - a.s); });
    this.cap = {}; for (const t in TYPES) { const T = TYPES[t], c = track.map((p, i) => { const sec = sectionAt(p.s) || MAP.blocks.find((b) => p.s > b.a && p.s < b.b); return Math.max(3.4, Math.min(T.v * (MAP.pace?.(p.s) || 1), Math.sqrt(T.side * 1.3 / (K[i] + 1e-4)), /* round bends at a steady pace, never a crawl */ sec ? sec.v * (T.mass > 5000 ? .72 : .85) : 99)); }), up = c.slice(), down = c.slice(); for (let i = N - 2; i >= 0; i--) up[i] = Math.min(up[i], Math.sqrt(up[i + 1] ** 2 + 2.4 * ds)); for (let i = 1; i < N; i++) down[i] = Math.min(down[i], Math.sqrt(down[i - 1] ** 2 + 2.4 * ds)); this.cap[t] = { 1: up, '-1': down }; }
  }
  fill(n) {
    const MIX_ = MAP.mix || MIX;
    for (const v of this.list) this.world.removeRigidBody(v.body); this.list = []; this.zones = narrow().map((z) => ({ a: z.a - 18, b: z.b + 18, dir: 0 })); if (!MAP.open || !n) return; if (!this.cap) this.limits();
    this.stones ||= []; const each = Math.ceil(n / 2), C = this.R.ColliderDesc;
    for (let i = 0; i < n; i++) {
      const star = i === 0 && MAP.star, type = star || MIX_[(i * 5 + (i >> 1)) % MIX_.length], T = TYPES[type], d = i % 2 ? -1 : 1; let s = star ? Math.max(14, (MAP.start || 40) - 26) : clamp(170 + (track.L - 260) * ((i >> 1) + .15 + .6 * hash(i, 3)) / each, 20, track.L - 20); const z = this.zones.find((q) => s > q.a - 12 && s < q.b + 12); if (z) s = d > 0 ? z.a - 30 : z.b + 30;
      const body = this.world.createRigidBody(this.R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -200 - i * 20, 0));
      const box = (w, h, l, y, z) => this.world.createCollider(C.cuboid(w / 2, h / 2, l / 2).setTranslation(0, y, z).setFriction(.25).setRestitution(.05).setCollisionGroups(0x00100006), body);
      const k = T.mass > 5000 || T.three ? 1 : hash(i, 15) < .45 ? 1 : 0; if (type === 'car' || type === 'cab' || type === 'auto') { box(T.W, .62, T.L, .53, 0); box(1.3, .6, 2, 1.12, -.35); } else if (type === 'taxi') { box(T.W, .75, T.L, .68, 0); box(1.5, 1, 3, 1.5, -.5); } else box(T.W, T.H - .45, T.L, .45 + (T.H - .45) / 2, 0);
      body.setEnabled(false);
      this.list.push({ star: !!star, held: !!star, i, type, T, body, lv: 0, d, s, k, v: 4, lat: lane(s, d, k), hue: hash(i, 7), off: false, honk: 0, quiet: hash(i, 11) * 4, stuck: 0, hold: 0, wait: 0, brake: false, flash: 0, near: false, spin: 0, steer: 0, b: { y: 0, p: 0, r: 0, vy: 0, vp: 0, vr: 0 }, pose: null, old: null });
    }
  }
  // what the drivers need to know about a truck
  static watch(body, T = CARS.truck.size) { // T: how big it is
    const p = body.translation(), n = near(p.x, p.z); if (!n || n.d > (MAP.lane ? track[n.i].w + 2.2 : 7)) return { off: true, T, x: p.x, y: p.y, z: p.z };
    const v = body.linvel(), q = body.rotation(), o = on(n.s, 0), fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    return { T, off: Math.abs(p.y - o.y) > 4, s: n.s, lat: n.lat, vs: v.x * o.tx + v.z * o.tz, vl: v.x * o.tz - v.z * o.tx, face: fx * o.tx + fz * o.tz < 0 ? -1 : 1, x: p.x, y: p.y, z: p.z };
  }
  gap(v) { return this.zones.some((z) => v.s > z.a - 6 && v.s < z.b + 6); } // squeezing past something: single file, whatever side of the road they are on
  beep(v, gap = 3.5) { if (v.quiet > 0) return; v.honk = (v.honk + 1) & 7; v.quiet = gap + 2.5 * hash(v.i, this.t * 7 | 0); v.flash = .7; }

  think(dt, players) { // 30 times a second on the computer in charge
    const P = players.filter((p) => !p.off), L = track.L, gap = (v) => this.gap(v); this.t += dt; this.wary = Math.max(0, (this.wary || 0) - dt);
    const W = []; for (const v of this.list) if (v.wreck) { this.settle(v, dt, players); if (v.wreck) W.push({ s: v.s, lat: v.lat, T: v.T, face: v.d, vs: 0, vl: 0, wreck: true }); } // wrecks: parked obstacles to go round, cleared once nobody can see them
    for (const z of this.zones) { // one direction at a time
      const In = this.list.filter((v) => !v.off && v.s > z.a + .3 - v.T.L / 2 && v.s < z.b - .3 + v.T.L / 2), wants = this.list.filter((v) => !v.off && (v.d > 0 ? z.a - v.s : v.s - z.b) > 0 && (v.d > 0 ? z.a - v.s : v.s - z.b) < 18 + v.T.L / 2);
      z.t = (z.t || 0) + dt; const turn = z.t > 20 && wants.some((v) => v.d !== z.dir); // long enough: let the other side through
      if (z.dir && !In.some((v) => v.d === z.dir) && (turn || !wants.some((v) => v.d === z.dir && v.v > 1))) { z.last = z.dir; z.dir = 0; } if (!z.dir) { z.dir = In[0]?.d || (wants.find((v) => v.d !== z.last) || wants[0])?.d || 0; z.t = 0; }
      z.shut = (d) => (z.dir && z.dir !== d) || (turn && z.dir === d) || P.some((p) => p.s > z.a - 4 && p.s < z.b + 4 && p.face !== d);
    }
    for (const v of this.list) {
      const { T, d } = v; v.quiet -= dt; v.flash -= dt; v.hold -= dt;
      if (v.wreck) { v.v = 0; v.hazard = true; continue; } // knocked off its line: hazards on, nobody driving
      if (v.held) { if (P.some((p) => p.s > v.s + 120)) v.held = false; else { v.v = 0; v.brake = true; continue; } } // the hill bus waits at the stand until you have set off
      if (v.star) { v.horn = Math.max(0, (v.horn || 0) - dt); const sharp = (u) => this.cap.hrtc[d][Math.round(clamp(u, 0, L) / L * (track.length - 1))] < 7; if (!v.horn && sharp(v.s + d * 30) && !sharp(v.s + d * 8)) { v.quiet = -1; this.beep(v, 1); v.horn = 7; } if (v.again && (v.again -= dt) <= 0) { v.again = 0; v.quiet = -1; this.beep(v, 1); } } // a long blast into every hairpin; the second of two
      if (MAP.crowd && this.gather(v, P)) continue;
      if (v.off) { // waiting out of sight at the end of the road to come back the other way
        if ((v.wait -= dt) > 0) continue; const e = v.s < L / 2 ? END : L - END, nd = v.s < L / 2 ? 1 : -1;
        if (P.some((p) => Math.abs(p.s - e) < SEEN) || this.list.some((o) => o !== v && !o.off && Math.abs(o.s - e) < 45 && o.d === nd)) { v.wait = 2; continue; }
        Object.assign(v, { off: false, d: nd, s: e, v: 4, lat: lane(e, nd), lv: 0, stuck: 0, pass: 0, snap: true }); continue;
      }
      const left = d > 0 ? L - END - v.s : v.s - END; v.hazard = false;
      if (left < 3) { if (MAP.crowd) { v.off = true; v.wait = 2; continue; } if (!P.some((p) => Math.abs(p.s - v.s) < SEEN) || this.list.some((o) => o !== v && !o.off && o.d === d && Math.abs(o.s - v.s) < 26)) { v.off = true; v.wait = 3 + 9 * hash(v.i, this.t | 0); continue; } v.hazard = !MAP.crowd; }
      const road = on(v.s, 0), room = road.w - T.W / 2 - .05, home = lane(v.s, d, v.k), v0 = Math.max(1, this.cap[v.type][d][Math.round(v.s / L * (track.length - 1))]); let want = home, a = T.acc * (1 - (v.v / v0) ** 4);
      const ring = (u) => MAP.circles?.some((c) => Math.abs(c - u) < 60); /* round a roundabout the lanes squeeze together: keep clear of the next lane's car too */
      const follow = (gap, dv, T_ = 1.1, s0 = 2.6) => { const q = s0 + Math.max(0, v.v * T_ + v.v * dv / (2 * Math.sqrt(T.acc * 3))); a = Math.min(a, T.acc * (1 - (v.v / v0) ** 4 - (q / Math.max(gap, .25)) ** 2)); };
      if (left < 60) follow(left + 2.2, v.v, .6, 2);
      for (const o of this.list) { // others ahead in the same line
        if (o === v || o.off) continue; const D = (o.s - v.s) * d; if (D <= 0 || D > 70) continue; if (o.d === d && (gap(o) || gap(v) || MAP.merge?.(v.s, d) && MAP.merge(o.s, d)) || Math.abs(o.lat - v.lat) < (T.W + o.T.W) / 2 + (ring(v.s) ? .7 : .1) && (o.d === d || o.pass || v.pass)) follow(D - (T.L + o.T.L) / 2, v.v - o.v * o.d * d);
      }
      for (const z of this.zones) { const D = d > 0 ? z.a - v.s : v.s - z.b; if (D - T.L / 2 > -.3 && D < 60 && z.shut(d)) { follow(D - T.L / 2 + 1, v.v, .5, 2); if (D < 14 && P.some((p) => p.s > z.a - 4 && p.s < z.b + 4)) this.beep(v, 5); } }
      let block = null; v.yield = Math.max(0, (v.yield || 0) - dt); if (v.dodge) v.dodge.t -= dt;
      const wary = this.wary > 0; // someone has been ramming: everyone keeps further off
      for (const p of P.concat(W)) {
        const D = (p.s - v.s) * d, gap = D - (T.L + p.T.L) / 2, side = Math.abs(p.lat - v.lat), touch = (T.W + p.T.W) / 2;
        if (!p.wreck && p !== players[0] && this.coming(v, p, false)) { this.knock(v, p); break; }
        if (v.star && !v.pass && !p.wreck && p.face === d && D > 0 && gap < 28 && p.vs * d < v.v + 1.5 && p.vs * d < 9) { // you are in its way, going slower than it would like
          const bend = [10, 25, 40, 60].some((o) => this.cap.hrtc[d][Math.round(clamp(v.s + d * o, 0, L) / L * (track.length - 1))] < 6.5), coming = this.list.some((o) => o !== v && !o.off && o.d !== d && (o.s - v.s) * d > -5 && (o.s - v.s) * d < 120) || P.some((o) => o.face !== d && (o.s - v.s) * d > 0 && (o.s - v.s) * d < 120);
          if (!bend && !coming) { const sg = -(Math.sign(home) || d), lat = clamp(p.lat + sg * ((T.W + p.T.W) / 2 + .55), -room - .3, room + .3); v.pass = { lat, p, t: 12, star: true }; v.quiet = -1; this.beep(v, .3); v.again = .45; } // two blasts, and round you on the outside
        } // a friend's truck about to hit hard: off its line it goes
        if (D > 0 && gap < 60 && (side < touch + .28 || p.face === d && MAP.merge?.(v.s, d) && MAP.merge(p.s, d))) { follow(gap, v.v - p.vs * d, wary && !p.wreck ? 1.8 : 1.1, wary && !p.wreck ? 6 : 2.6); if (gap < 12 + v.v * 1.6) block = { p, gap }; }
        if (D > -T.L / 2 && gap < (wary && !p.wreck ? 42 : 26) && side < touch + (wary && !p.wreck ? 2.2 : .9) && !v.pass && (p.face !== d || D < 0)) { if (!v.dodge || v.dodge.t <= 0) v.dodge = { side: p.lat < home ? 1 : -1, t: 3 }; v.dodge.t = Math.max(v.dodge.t, 1.5); /* pick a side and keep it: no dithering as you drift */ const dl = v.dodge.side > 0 ? Math.min(room, p.lat + touch + .45) : Math.max(-room, p.lat - touch - .45); v.dodge.w = v.dodge.w === undefined ? dl : v.dodge.side > 0 ? Math.max(v.dodge.w, dl) : Math.min(v.dodge.w, dl); want = v.dodge.side > 0 ? Math.max(want, v.dodge.w) : Math.min(want, v.dodge.w); if (side < touch + .5 && p.vs * d < -1) a = Math.min(a, (v0 * .55 - v.v) * 1.5); } // squeeze over for someone coming the other way
        if (p.wreck) continue;
        if (p.face !== d && gap > 4 && gap < 85 && T.mass > 5000 && !v.warned && Math.abs(on(v.s + d * 22, 0).tx * road.tz - on(v.s + d * 22, 0).tz * road.tx) > .7) { v.warned = 8; this.beep(v); } // blind bend ahead
        if (p.horn && p.face === d && D < 0 && D > -48) v.yield = Math.max(v.yield, 6.5 + 2 * hash(v.i, 5)); // someone behind wants to pass
        this.touch(v, p, D, side, touch);
      }
      if (v.yield > 0 && !v.pass && !this.zones.some((z) => v.s > z.a - 22 && v.s < z.b + 22)) { want = d * Math.max(0, room); a = Math.min(a, (3 - v.v) * 1.4); }
      if (v.warned) v.warned = Math.max(0, v.warned - dt);
      if (block) { if (a < -2 || v.v < .6) this.beep(v); v.stuck = Math.abs(block.p.vs) < 1.2 && block.gap < 25 ? v.stuck + dt : 0; } else if (!v.pass) v.stuck = 0; /* stuck behind someone slow or parked: counting, whether we have stopped or not */
      const one = MAP.divided?.(v.s) && MAP.lane && Math.abs(lane(v.s, d, 0) - lane(v.s, d, 1)) < 1.2; /* a divided road down to one lane our way: round by the outside edge only */ if (v.stuck > 1.2 && block && !v.pass && (!MAP.divided?.(v.s) || one)) { // somebody has parked in the road: go round if there is space and nothing is coming
        const p = block.p, up = road.w + .5 - p.lat - p.T.W / 2, dn = road.w + .5 + p.lat - p.T.W / 2, go = (one ? ((Math.sign(home) || d) > 0 ? up : dn) : Math.max(up, dn)) > T.W + .3 && (v.stuck > 6 || ![0, 25, 50, 75].some((o) => MAP.sectionAt?.(v.s + d * o)?.broken > .5)), /* on a broken track only once they have waited a while */ /* nobody overtakes on a broken track, or just before one */ sg = one ? Math.sign(home) || d : up > dn ? 1 : -1;
        if (go && !this.list.some((o) => o !== v && !o.off && ((o.d !== d && !one) || o.pass) && (o.s - v.s) * d > -8 && (o.s - v.s) * d < 70)) v.pass = { lat: clamp(p.lat + sg * ((T.W + p.T.W) / 2 + .35), -road.w - .4 + T.W / 2, road.w + .4 - T.W / 2), p, t: 14 };
      }
      if (v.stuck > 1.2 && block && !v.pass && MAP.divided?.(v.s) && MAP.lane) { // two lanes our way: just move over, if the other one is clear
        const k2 = v.k ? 0 : 1, l2 = lane(v.s, d, k2); if (Math.abs(l2 - home) > 1.2 && !this.list.some((o) => o !== v && !o.off && o.d === d && Math.abs(o.s - v.s) < 18 && Math.abs(o.lat - l2) < 2.2) && !P.some((p) => Math.abs(p.s - v.s) < 14 && Math.abs(p.lat - l2) < 2.2)) { v.k = k2; v.stuck = 0; }
      }
      if (v.pass) { const D = (v.pass.p.s - v.s) * d; v.pass.t -= dt; want = v.pass.lat; const clear = Math.abs(v.lat - want) < .12; if (!clear && v.v < 1.4 && v.hold < 0 && (!block || block.gap > 1.6)) a = Math.max(a, .8); /* keep rolling while moving across: following keeps the gap */ if (D < -(T.L + v.pass.p.T.L) / 2 - 2 || v.pass.t < 0 || (!v.pass.star && Math.abs(v.pass.p.vs) > 2)) { if (v.pass.star && D < 0 && v.pass.p === players[0]) this.on.passed?.(v); v.pass = 0; v.stuck = 0; } }
      if (v.hold > 0) a = -6 * Math.sign(v.v) * Math.min(1, Math.abs(v.v));
      // a blocked driver can still edge sideways off the mark; everyone steers harder at a gap
      const sp = Math.abs(v.v), top = v.pass ? 1.4 : gap(v) ? .12 + sp * .42 : Math.min(1.1, .12 + sp * .22), err = want - v.lat, A = 2.2; /* as quick across as ever, but it eases in and out: no sideways jumps */
      const aim = sp > .15 || v.pass ? Math.sign(err) * Math.min(top, Math.sqrt(2 * A * Math.max(0, Math.abs(err) - .02)) * .95) : 0; /* the fastest it can go and still ease off right on its line */
      v.lv = (v.lv || 0) + clamp(aim - (v.lv || 0), -A * dt, A * dt); if (!this.lead) v.lv = 0;
      a = clamp(a, -7.5, T.acc); v.brake = a < -.6 || Math.abs(v.v) < .1; const nv = v.v + a * dt; v.v = v.hold > 0 ? (v.v * nv < 0 ? 0 : nv) : Math.max(0, nv);
    }
  }
  // long roads: traffic that everyone has left behind joins in again some way ahead, so the road around you stays busy
  gather(v, P) {
    if (!P.length) return v.off; if (!v.off && P.every((p) => { const d = (v.s - p.s) * (p.face || 1); return d > 0 ? d > MAP.crowd + 230 : -d > MAP.crowd; })) { /* left behind: gone; ahead, only once it is out past the haze */ v.off = true; v.wait = .2 + hash(v.i, this.t | 0); } if (!v.off) return false; if ((v.wait -= 1 / 30) > 0) return true; v.wait = .6;
    const q = (n) => hash(v.i * 7 + n, this.t * 30 | 0), p = P[q(1) * P.length | 0], behind = q(2) < .22, dir = p.face * (behind ? -1 : 1), s = p.s + dir * (behind ? MAP.crowd - 190 + 150 * q(3) : MAP.crowd + 120 + 70 * q(3)) /* ahead: past where anyone can see, so it drives into view instead of appearing in it */, d = behind ? p.face : q(4) < .5 ? 1 : -1; if (s < 16 || s > track.L - 16 || P.some((o) => Math.abs(o.s - s) < 190) || MAP.circles?.some((c) => Math.abs(c - s) < 90)) return true; /* not in the middle of a roundabout either */
    const k = v.k, lat = lane(s, d, k); if (this.list.some((o) => o !== v && !o.off && Math.abs(o.s - s) < 14 && Math.abs(o.lat - lat) < 2.6)) return true;
    Object.assign(v, { off: false, lv: 0, d, s, v: this.cap[v.type][d][Math.round(s / track.L * (track.length - 1))] * .8, lat, stuck: 0, pass: 0, snap: true, fix: null, hazard: false }); return false;
  }
  touch(v, p, D, side, touch) { // a knock: share the momentum, stop, complain
    const long = (v.T.L + p.T.L) / 2 + .14 - Math.abs(D), wide = touch + .1 - side; if (long < 0 || wide < 0) return; const { T, d } = v, pv = p.vs * d, ahead = D > 0, close = ahead ? v.v - pv : pv - v.v;
    if (wide < .3 && long > .5) { if (v.quiet < 0 && Math.abs(v.v - pv) > 1) this.beep(v); v.v = Math.min(v.v, v.v * .97 + .02); if (p.vl * Math.sign(v.lat - p.lat) > .4) v.l0 = v.lat = clamp(v.lat + Math.sign(v.lat - p.lat) * .04, -4, 4); return; }
    if (close < .3) return; v.v = clamp(v.v + (pv - v.v) * (p.T.mass / (p.T.mass + T.mass)) * 1.1, -6, 9); v.hold = 2.2; v.quiet = Math.min(v.quiet, 0); this.beep(v);
  }
  // --- knocked off its line: a hard enough hit turns a scripted vehicle into a real body, as heavy as it should be
  coming(v, p, solid = true, look = .08) { // is this truck about to hit it, hard? Checked just before the physics step, so the hit itself is shared out by the physics
    if (v.wreck || v.off || p.off || (solid && (!v.near || !v.solid))) return false; const T = v.T, ds = p.s - v.s, dl = p.lat - v.lat, dvs = p.vs - v.v * v.d, dvl = p.vl || 0;
    const fs = ds + dvs * look, fl = dl + dvl * look, hit = Math.hypot(dvs, dvl); if (hit < ramAt(T) || (ds * dvs + dl * dvl) >= 0) return false; // too gentle, or moving apart
    return Math.abs(fs) < (T.L + p.T.L) / 2 + .15 && Math.abs(fl) < (T.W + p.T.W) / 2 + .15;
  }
  knock(v, by) {
    if (v.wreck || v.off) return; if (!v.pose) v.pose = v.old = this.where(v); const live = this.list.filter((o) => o.wreck); if (live.length >= WRECKS + 2) return; // a hard limit, whatever happens
    const { T, body } = v, R = this.R, o = on(v.s, 0), { p, cq } = v.pose; if (!body.isEnabled()) body.setEnabled(true); body.setTranslation(p, true); body.setRotation(cq, true);
    body.setBodyType(R.RigidBodyType.Dynamic, true); body.enableCcd(true);
    for (let i = 0; i < body.numColliders(); i++) { const c = body.collider(i); c.setDensity(0); c.setFriction(.7); c.setCollisionGroups(0x00100007); } // now it meets the ground too (group 1), not just the trucks
    let lo = 9; for (let i = 0; i < body.numColliders(); i++) { const c = body.collider(i); lo = Math.min(lo, c.translationWrtParent?.().y - c.halfExtents().y); } if (lo > .02 && lo < 1) v.feet = this.world.createCollider(R.ColliderDesc.cuboid(T.W * .46, lo / 2, T.wb / 2 + T.R).setTranslation(0, lo / 2, 0).setDensity(0).setFriction(.7).setCollisionGroups(0x00100007), body); // it stands on its wheels, not its sills
    body.setAdditionalMassProperties(T.mass, { x: 0, y: T.H * .36, z: 0 }, { x: T.mass * (T.H ** 2 + T.L ** 2) / 12, y: T.mass * (T.W ** 2 + T.L ** 2) / 12, z: T.mass * (T.W ** 2 + T.H ** 2) / 12 }, { w: 1, x: 0, y: 0, z: 0 }, true);
    body.setLinearDamping(.25); body.setAngularDamping(.5); body.setLinvel({ x: o.tx * v.v * v.d, y: 0, z: o.tz * v.v * v.d }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    v.wreck = { t: 0, still: 0, local: !this.lead, by }; Object.assign(v, { v: 0, pass: 0, stuck: 0, hazard: true, brake: true }); this.rams = (this.rams || 0) + 1;
    if (this.lead) { (this.ramT ||= []).push(this.t); this.ramT = this.ramT.filter((t) => this.t - t < 90); if (this.ramT.length >= 2) this.wary = 60; } // two in a minute and a half: the road gets wary
    if (by === 'me') this.on.ram?.(v);
  }
  unwreck(v) { // back on its line, out of sight: the next time anyone sees it, it is just traffic again
    const b = v.body; b.setBodyType(this.R.RigidBodyType.KinematicPositionBased, true); b.enableCcd(false); if (v.feet) { this.world.removeCollider(v.feet, false); v.feet = null; } for (let i = 0; i < b.numColliders(); i++) { b.collider(i).setFriction(.25); b.collider(i).setCollisionGroups(0x00100006); } b.setEnabled(false);
    Object.assign(v, { wreck: null, lv: 0, snap: true, hazard: false, pose: null, old: null, solid: false, near: false, v: 0 });
  }
  settle(v, dt, players) { // on the computer in charge: where the wreck lies, and whether it can go yet
    const w = v.wreck; w.t += dt; const b = v.body, p = b.translation(), n = near(p.x, p.z); if (n) { v.s = n.s; v.lat = clamp(n.lat, -30, 30); }
    const q = b.rotation(), f = { x: 2 * (q.x * q.z + q.w * q.y), z: 1 - 2 * (q.x * q.x + q.y * q.y) }, yaw = Math.atan2(f.x, f.z), up = { x: 2 * (q.x * q.y - q.w * q.z), y: 1 - 2 * (q.x * q.x + q.z * q.z), z: 2 * (q.y * q.z + q.w * q.x) };
    w.yaw = yaw; w.roll = Math.atan2(-(up.x * Math.cos(yaw) - up.z * Math.sin(yaw)), up.y); w.y = p.y;
    const seen = players.some((o) => !o.off && Math.hypot(o.x - p.x, o.z - p.z) < 160), all = this.list.filter((o) => o.wreck).sort((a, c) => c.wreck.t - a.wreck.t), extra = all.indexOf(v) >= WRECKS;
    if ((!seen && w.t > 6) || (extra && players.every((o) => o.off || Math.hypot(o.x - p.x, o.z - p.z) > 60)) || p.y < -150) { this.unwreck(v); v.off = true; v.wait = 4 + 6 * hash(v.i, this.t | 0); }
  }
  wreckPose(v) { // what a wreck looks like from what the computer in charge sends: lying on the ground at its tilt
    const w = v.wreck, o = on(v.s, v.lat), T = v.T, roll = w.roll || 0, x = o.x, z = o.z, g = height(x, z), y = g + T.W / 2 * Math.abs(Math.sin(roll)) - Math.min(0, T.H * Math.cos(roll));
    const cy = Math.cos(w.yaw / 2), sy = Math.sin(w.yaw / 2), cr = Math.cos(roll / 2), sr = Math.sin(roll / 2), q = { w: cy * cr, x: sy * sr, y: sy * cr, z: cy * sr }; // turned, then rolled about its own length
    return { p: { x, y, z }, q, c: { x, y, z }, cq: q, yaw: w.yaw };
  }
  // called before every physics step
  step(dt) {
    for (const v of this.list) {
      if (v.off) { if (v.near) { v.near = false; v.body.setEnabled(false); } continue; }
      if (v.wreck) { if (v.wreck.follow && v.wreck.yaw !== undefined) { const { p, q } = this.wreckPose(v); if (!v.body.isEnabled()) v.body.setEnabled(true); v.body.setNextKinematicTranslation(p); v.body.setNextKinematicRotation(q); } continue; } // a wreck: the physics moves it, or the computer in charge says where it lies
      const s0 = v.s; v.s = clamp(v.s + v.v * v.d * dt, 2, track.L - 2); if (MAP.lane) { const dl = lane(v.s, v.d, v.k) - lane(s0, v.d, v.k); v.lat += dl; if (v.l0 !== undefined) v.l0 += dl; } /* the lanes bend round the circles; that is not the driver steering */ if (v.fix) { const k = Math.min(1, dt * 5); v.s += v.fix.s * k; v.lat += v.fix.lat * k; if (v.l0 !== undefined) v.l0 += v.fix.lat * k; /* a shove is not steering either */ v.fix.s -= v.fix.s * k; v.fix.lat -= v.fix.lat * k; }
      if (v.snap) { v.drift = 0; v.l0 = v.lat; } v.drift = (v.drift || 0) + ((v.lat - (v.l0 ?? v.lat)) / dt - (v.drift || 0)) * Math.min(1, dt * 7); /* any move across the road, so the nose turns into it instead of sliding */ v.l0 = v.lat; if (this.lead && v.lv) { v.lat += v.lv * dt; v.drift = v.lv; v.l0 = v.lat; } v.spin += v.v / v.T.R * dt; if (!v.near) continue; v.old = v.pose; v.pose = this.where(v); const { c: p, cq: q } = v.pose;
      if (v.snap || !v.old) { v.body.setTranslation(p, true); v.body.setRotation(q, true); v.old = v.pose; v.snap = false; } v.body.setNextKinematicTranslation(p); v.body.setNextKinematicRotation(q);
    }
  }
  where(v) { // both axles follow the lane, so long buses cut the corner like real ones; moving across, the nose leads (k)
    const { T, d, b } = v, h = d * T.wb / 2, kl = MAP.lane ? lane(v.s + h, d, v.k) - lane(v.s, d, v.k) : 0, k = kl + clamp((v.drift || 0) / Math.max(3, Math.abs(v.v)), -.3, .3) * T.wb / 2, f = on(v.s + h, v.lat + k), r = on(v.s - h, v.lat - k), dx = f.x - r.x, dz = f.z - r.z, l = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz), slope = Math.atan2(f.y - r.y, l);
    const e = on(v.s + d * T.wb, v.lat + 2 * k), st = Math.atan2(e.x - f.x, e.z - f.z) - yaw; v.steer = clamp(Math.atan2(Math.sin(st), Math.cos(st)), -.6, .6); v.slope = slope;
    const c = { x: (f.x + r.x) / 2, y: (f.y + r.y) / 2, z: (f.z + r.z) / 2 }, f0 = k === kl ? f : on(v.s + h, v.lat + kl), r0 = k === kl ? r : on(v.s - h, v.lat - kl);
    return { p: { x: c.x, y: c.y + b.y, z: c.z }, q: quat(yaw, slope + b.p, b.r), c, cq: quat(Math.atan2(f0.x - r0.x, f0.z - r0.z), slope, 0), yaw }; // the body bounces, leans and turns its nose; what you can hit stays square to the lane
  }
  // once a frame: who is near enough to matter, and how the road shakes them
  frame(dt, players, me, reach = 340) {
    if (!this.list.length) return; const was = this.acc; if (this.lead) { this.acc += dt; let n = 0; while (this.acc >= 1 / 30 && n++ < 3) { this.think(1 / 30, players); this.acc -= 1 / 30; } if (n > 2) this.acc = 0; }
    const own = players[0], bridge = MAP.marks.BRIDGE; h = Math.min(dt, .033);
    for (const v of this.list) {
      if (v.wreck) { // a wreck: drawn where its body lies
        const w = v.wreck; w.t += this.lead ? 0 : dt; if (w.local && w.t > 1.4 && w.yaw !== undefined && !w.follow) { v.body.setBodyType(this.R.RigidBodyType.KinematicPositionBased, true); w.follow = true; } // your own hit, played out here; then as the computer in charge has it
        let pose; if (w.follow || (!this.lead && !w.local)) { if (w.yaw === undefined) continue; pose = this.wreckPose(v); w.follow = true; if (v.body.bodyType() !== this.R.RigidBodyType.KinematicPositionBased) v.body.setBodyType(this.R.RigidBodyType.KinematicPositionBased, true); } else { const b = v.body.translation(), q = v.body.rotation(); pose = { p: { x: b.x, y: b.y, z: b.z }, q: { x: q.x, y: q.y, z: q.z, w: q.w }, c: b, cq: q, yaw: 0 }; }
        v.pose = v.old = pose; v.dist = Math.hypot(pose.p.x - me.x, pose.p.z - me.z); v.near = v.dist < reach; v.solid = true; v.b.y = v.b.p = v.b.r = 0; v.hazard = true; if (!this.lead) v.flash -= dt; continue;
      }
      const o = on(v.s, v.lat), D = Math.hypot(o.x - me.x, o.z - me.z), close = !v.off && D < reach; v.dist = D; if (close !== v.near) { v.near = close; v.snap = true; v.pose = v.old = null; } const solid = close && D < 75; if (close && !v.pose) v.pose = v.old = this.where(v); if (solid !== v.solid || (solid && !v.body.isEnabled())) { if (solid) { const { p, q } = v.pose; v.body.setTranslation(p, false); v.body.setRotation(q, false); v.body.setNextKinematicTranslation(p); v.body.setNextKinematicRotation(q); } v.solid = solid; v.body.setEnabled(solid); } // put it where it is now before it can touch anything: not where it was when last seen
      if (!close) { v.rel = null; continue; } if (!v.pose) v.pose = v.old = this.where(v);
      const { T, b } = v; let G = [0, 0, 0, 0]; if (D < 110 && !MAP.hard && !(bridge && v.s > bridge[0] - 6 && v.s < bridge[1] + 6)) { const c = Math.cos(v.pose.yaw), s = Math.sin(v.pose.yaw), P = v.pose.p; G = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => { const lx = x * T.tw, lz = z * T.wb / 2, g = height(P.x + lx * c + lz * s, P.z - lx * s + lz * c) - (P.y - b.y + lz * Math.tan(v.slope || 0)); let up = 0; for (const q of this.stones || []) if (Math.abs(q.s - v.s) < 6) { const X = P.x + lx * c + lz * s - q.x, Z = P.z - lx * s + lz * c - q.z; up = Math.max(up, q.r * .9 * (1 - (X * X + Z * Z) / (q.r * q.r * 2))); } return Math.abs(g) > .6 ? 0 : g + up; }); }
      else if (D < 110 && MAP.hard) { const f = (u) => { const q = sectionAt(u); return q?.f ? q.f(u - q.a) : 0; }, mid = f(v.s); G = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => { const u = v.s + v.d * z * T.wb / 2; return f(u) - mid + (.035 * Math.sin(u * .9 + x * 1.7) * Math.sin(u * .31 + x * 2.9) + .03 * Math.sin(u * 1.15) * Math.sin(u * .23 + 1)) * Math.min(1, Math.abs(v.v) / 6); }); } // paved roads: each wheel rides over the speed breakers in turn, and a little road texture
      v.ground = G; const w = T.sway, lean = -(v.steer || 0) * v.v * v.v * .006 * T.H, /* taller ones lean more */ tY = (G[0] + G[1] + G[2] + G[3]) / 4, tP = (G[0] + G[1] - G[2] - G[3]) / 2 / T.wb - (v.v - (v.pv ?? v.v)) / Math.max(dt, .004) * .006, tR = (G[0] + G[2] - G[1] - G[3]) / 4 / T.tw + lean; v.pv = v.v;
      for (const [k, t] of [['y', tY], ['p', clamp(tP, -.12, .12)], ['r', clamp(tR, -.14, .14)]]) { const u = 'v' + k; b[u] += (w * w * (t - b[k]) - 2 * .24 * w * b[u]) * h; /* springy enough to bob once after a bump */ b[k] = clamp(b[k] + b[u] * h, -.4, .4); }
      if (v.honk !== v.heard) { if (v.heard !== undefined && D < 220) { this.on.horn?.(v, D); if (!this.lead) v.flash = .7; } v.heard = v.honk; } if (!this.lead) v.flash -= dt;
      if (own && !own.off && this.coming(v, own)) { this.knock(v, 'me'); continue; } // your truck is about to hit it hard: let the physics share the blow
      if (own && !own.off) { // your own record: overtakes and knocks
        const rel = (own.s - v.s) * v.d; if (v.d === own.face && v.rel !== null && v.rel !== undefined && v.rel < 0 && rel >= 0 && rel < 4 && own.vs * v.d > v.v) { this.over++; this.on.over?.(v); } v.rel = rel;
        const long = (T.L + own.T.L) / 2 + .2 - Math.abs(rel), wide = (T.W + own.T.W) / 2 + .05 - Math.abs(own.lat - v.lat), hit = Math.hypot(own.vs - v.v * v.d, own.vl); v.cool = (v.cool || 0) - dt; if (long > 0 && wide > 0 && v.cool < 0 && hit > .8) { v.cool = 3; this.bumps++; this.on.bump?.(v, hit); }
      } else v.rel = null;
    }
  }
  clear(x, z, r = 15) { return !this.list.some((v) => { if (v.off) return false; const o = on(v.s, v.lat); return Math.hypot(o.x - x, o.z - z) < r; }); }
  guide(p) { // for the autopilot: keep to the lane and behind whatever is in front
    if (!this.list.length || p.off) return {}; let v = 99; for (const o of this.list) { if (o.off) continue; const D = (o.s - p.s) * p.face; if (D > 0 && D < 45 && Math.abs(o.lat - lane(o.s, p.face)) < 1.4 && (o.d === p.face || o.pass)) v = Math.min(v, Math.max(0, o.v * o.d * p.face + (D - (o.T.L + p.T.L) / 2 - 5) * .6)); }
    for (const z of this.zones) { const D = p.face > 0 ? z.a - p.s : p.s - z.b; if (D > 0 && D < 40 && this.list.some((o) => !o.off && o.d !== p.face && o.s > z.a - 8 && o.s < z.b + 8)) v = Math.min(v, Math.max(0, (D - 6) * .5)); } return { lane: (s) => lane(s, p.face), v };
  }
  // --- co-op: eight bytes per vehicle, ten times a second
  pack() {
    const a = new Uint16Array(2 + this.list.length * 4), s = new Int16Array(a.buffer); a[0] = MAGIC; a[1] = this.list.length;
    this.list.forEach((v, i) => { const k = 2 + i * 4, w = v.wreck; a[k] = v.s * 11; s[k + 1] = w ? Math.round((w.yaw || 0) * 10000) : v.v * 200; s[k + 2] = clamp(v.lat, -32, 32) * 1000; a[k + 3] = (v.d > 0 ? 1 : 0) | (v.off ? 2 : 0) | (v.brake ? 4 : 0) | (v.hazard ? 8 : 0) | v.honk << 4 | (w ? 128 : 0) | (w ? Math.round(((w.roll || 0) + Math.PI) / (2 * Math.PI) * 255) << 8 : 0); }); return a; // a wreck sends its heading and its tilt instead of a speed
  }
  receive(buf, delay = 0) {
    const a = new Uint16Array(buf), s = new Int16Array(buf), n = a[1]; if (a[0] !== MAGIC || a.length !== 2 + n * 4 || n > FULL) return; if (n !== this.list.length) this.fill(n);
    this.list.forEach((v, i) => {
      const k = 2 + i * 4, f = a[k + 3], d = f & 1 ? 1 : -1, off = !!(f & 2), lat = s[k + 2] / 1000;
      if (f & 128) { if (!v.wreck) { v.wreck = { t: 0, local: false }; v.hazard = true; } Object.assign(v.wreck, { yaw: s[k + 1] / 10000, roll: (f >> 8) / 255 * 2 * Math.PI - Math.PI }); v.s = a[k] / 11; v.lat = lat; v.off = off; v.d = d; return; } // a wreck, as the computer in charge has it
      if (v.wreck) { if (v.wreck.local && v.wreck.t < 2.5) return; this.unwreck(v); } // cleared away, or the computer in charge never saw it go over
      const V = s[k + 1] / 200, S = a[k] / 11 + V * d * delay;
      if (d !== v.d || off !== v.off || Math.abs(S - v.s) > 7) { v.s = S; v.lat = lat; v.fix = null; v.snap = true; v.rel = null; } else v.fix = { s: S - v.s, lat: lat - v.lat }; Object.assign(v, { d, off, v: V, brake: !!(f & 4), hazard: !!(f & 8), honk: f >> 4 & 7 });
    });
  }
}
let h = 0;
