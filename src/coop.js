// Co-op: every player simulates their own truck and sends its state 30 times a second.
// A friend's truck here is a rigid body steered towards their latest state, predicted to now.
// The pull is limited, so trucks shove each other instead of acting like walls.
import { height, near, WATER, clamp, hard, MAP } from './world.js';
import { stage } from './damage.js';
import { rotate, DT } from './vehicle.js';
import { carOf } from './cars.js';

export const COLORS = ['#c23a17', '#2f6fb0', '#e0a21b', '#4f8a3c'];
export const FLOATS = 30, RATE = 1 / 30, PULL = 45, TWIST = 60;
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });

export function pack(car, t, lag) {
  const p = car.body.translation(), q = car.body.rotation(), v = car.body.linvel(), w = car.body.angvel(), W = car.wheels;
  const flags = W.reduce((s, x, i) => s | (x.ground ? 1 << i : 0), 0) | (car.brakeLight ? 16 : 0) | (car.jumps & 255) << 5 | (car.horn ? 8192 : 0) | (car.broken ? 1 << 14 : 0) | (car.fixing ? 1 << 15 : 0) | Math.round(clamp((car.broken || car.fixing ? car.done : car.hurt) || 0) * 63) << 16 | stage(car.hurt || 0) << 22; // still exact in a 32-bit float. Six bits do two jobs: the repair so far while broken or being fixed, the damage otherwise
  return Float32Array.of(t, lag, p.x, p.y, p.z, q.x, q.y, q.z, q.w, v.x, v.y, v.z, w.x, w.y, w.z, ...W.map((x) => x.y), ...W.map((x) => x.w), car.steer, ...W.map((x) => x.slip + x.slipLat), flags, Math.round(clamp(car.rpm, 0, 8191)) + 8192 * (Math.round(clamp(car.fuel ?? 1) * 100) + 101 * ((car.signal || 0) + 4 * (car.beam ?? 1)))); // revs, fuel and the lamps share the last number
}

// Friends' trucks touch trucks and barrels only: the ground is already in their own simulation
export function soloGround(fixed) { for (let i = 0; i < fixed.numColliders(); i++) fixed.collider(i).setCollisionGroups(0x0001ffff); }

export class Remote {
  constructor(RAPIER, world, id, name, kind) {
    const C = this.C = carOf(kind); this.kind = C.id;
    this.world = world; this.id = id; this.name = name; this.live = false; this.offset = Infinity; this.jumps = -1; this.teleported = true;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -60 - id * 10, 0).setCanSleep(false).setGravityScale(0).setAdditionalMassProperties(C.mass, v3(...C.com), v3(...C.inertia), { x: 0, y: 0, z: 0, w: 1 }));
    const box = (hx, hy, hz, y, z) => world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setDensity(0).setTranslation(0, y, z).setFriction(.3).setRestitution(.12).setCollisionGroups(0x00080006), this.body);
    for (const b of C.ghost) box(...b); // wide enough to keep tyres apart
    this.wheels = [0, 1, 2, 3].map((i) => ({ y: 0, py: 0, w: 0, spin: 0, pspin: 0, steer: 0, slip: 0, slipLat: 0, load: 4000, ground: false, surf: 'air', hit: v3(), x: i % 2 ? -C.tw : C.tw, z: i < 2 ? C.wb : -C.wb }));
    this.steer = 0; this.speed = 0; this.hurt = 0; this.save();
  }
  save() { this.pp = this.body.translation(); this.pq = this.body.rotation(); for (const w of this.wheels) { w.py = w.y; w.pspin = w.spin; } }
  // now: local clock; lag: this player's one-way delay to the host
  receive(f, now, lag) {
    if (f.length !== FLOATS || !f.every(Number.isFinite) || Math.hypot(f[2], f[3], f[4]) > 3000 || Math.hypot(f[9], f[10], f[11]) > 120 || (this.s && f[0] <= this.s[0] && f[0] > this.s[0] - 5)) return;
    const n = Math.hypot(f[5], f[6], f[7], f[8]); if (n < .5) return; for (let i = 5; i < 9; i++) f[i] /= n;
    const d = now - f[0]; if (this.s && f[0] < this.s[0]) this.offset = Infinity; this.offset = Math.min(d, this.offset + .0005); // fastest delivery seen, forgetting slowly
    this.s = f; this.delay = clamp(f[1], 0, .25) + lag; this.heard = now; const j = f[28] >> 5 & 255; this.horn = !!(f[28] & 8192); this.broken = !!(f[28] >> 14 & 1); this.fixing = !!(f[28] >> 15 & 1); { const six = (f[28] >> 16 & 63) / 63, mend = this.broken || this.fixing; this.done = mend ? six : 0; if (this.broken) this.hurt = 1; else if (!mend) this.hurt = six; } this.stage = f[28] >> 22 & 3; const q = Math.floor(f[29] / 8192), L = Math.floor(q / 101), sg = L % 4; this.fuel = q % 101 / 100; this.rpm = f[29] % 8192; this.beam = Math.min(2, L >> 2); if (sg !== (this.signal || 0)) { this.signal = sg; this.signalAt = performance.now() / 1000; } if (j !== this.jumps) { this.jumps = j; this.snap = true; }
  }
  target(now) { // dead reckoning; a truck that has gone quiet stops where it was
    const s = this.s, age = now - s[0] - this.offset + this.delay, t = clamp(age, 0, .3), quiet = now - this.heard > .5 ? 0 : 1;
    const h = t / 2, w = [s[12] * h, s[13] * h, s[14] * h], q = [s[5], s[6], s[7], s[8]], r = { x: q[0] + w[0] * q[3] + w[1] * q[2] - w[2] * q[1], y: q[1] + w[1] * q[3] + w[2] * q[0] - w[0] * q[2], z: q[2] + w[2] * q[3] + w[0] * q[1] - w[1] * q[0], w: q[3] - w[0] * q[0] - w[1] * q[1] - w[2] * q[2] }, l = Math.hypot(r.x, r.y, r.z, r.w);
    for (const k in r) r[k] /= l;
    return { p: v3(s[2] + s[9] * t, s[3] + s[10] * Math.min(t, .06), s[4] + s[11] * t), q: r, v: v3(s[9] * quiet, s[10] * quiet, s[11] * quiet), w: v3(s[12] * quiet, s[13] * quiet, s[14] * quiet) };
  }
  away() { this.s = null; this.live = false; this.offset = Infinity; this.jumps = -1; this.heard = -9; this.broken = this.fixing = this.horn = false; this.hurt = 0; this.body.setTranslation(v3(0, -60 - this.id * 10, 0), true); this.body.setLinvel(v3(), true); this.body.setAngvel(v3(), true); this.teleported = true; } // on another leg of the trip
  step(now) {
    this.save(); if (!this.s) return; const b = this.body, T = this.target(now), p = b.translation(), q = b.rotation(), s = this.s, e = v3(T.p.x - p.x, T.p.y - p.y, T.p.z - p.z);
    if (this.snap || !this.live || Math.hypot(e.x, e.y, e.z) > 6) { b.setTranslation(T.p, true); b.setRotation(T.q, true); b.setLinvel(T.v, true); b.setAngvel(T.w, true); this.wheels.forEach((w, i) => { w.y = s[15 + i]; }); this.snap = false; this.live = this.teleported = true; this.save(); return; }
    const chase = (v, want, max) => { const d = v3(want.x - v.x, want.y - v.y, want.z - v.z), l = Math.hypot(d.x, d.y, d.z), k = l > max ? max / l : 1; return v3(v.x + d.x * k, v.y + d.y * k, v.z + d.z * k); };
    b.setLinvel(chase(b.linvel(), v3(T.v.x + e.x * 10, T.v.y + e.y * 14, T.v.z + e.z * 10), PULL * DT), true);
    const c = { x: -q.x, y: -q.y, z: -q.z, w: q.w }, a = T.q, g = 2 * Math.sign(a.w * c.w - a.x * c.x - a.y * c.y - a.z * c.z || 1) * 12; // shortest turn from q to the target
    b.setAngvel(chase(b.angvel(), v3(T.w.x + (a.w * c.x + a.x * c.w + a.y * c.z - a.z * c.y) * g, T.w.y + (a.w * c.y - a.x * c.z + a.y * c.w + a.z * c.x) * g, T.w.z + (a.w * c.z + a.x * c.y - a.y * c.x + a.z * c.w) * g), TWIST * DT), true);
    this.steer += (s[23] - this.steer) * .06; const quiet = now - this.heard > .5;
    this.wheels.forEach((w, i) => { w.y += (s[15 + i] - w.y) * .09; w.w = quiet ? 0 : s[19 + i]; w.spin += w.w * DT; w.steer = i < 2 && Math.abs(this.steer) > 1e-3 ? Math.atan(2 * this.C.wb / (2 * this.C.wb / Math.tan(this.steer) - w.x)) : 0; });
  }
  ground() { // where the tyres touch, for dust and tracks
    if (!this.live) return; const p = this.body.translation(), q = this.body.rotation(), s = this.s, v = this.body.linvel(), f = rotate(q, v3(0, 0, 1)); this.speed = v.x * f.x + v.y * f.y + v.z * f.z; this.brakeLight = !!(s[28] & 16);
    this.wheels.forEach((w, i) => { const o = rotate(q, v3(w.x, w.y, w.z)), x = p.x + o.x, z = p.z + o.z, y = height(x, z), n = near(x, z), R = this.C.r; w.ground = !!(s[28] >> i & 1) && p.y + o.y - y < R + .35; w.hit = v3(x, Math.max(y, p.y + o.y - R), z); w.slip = clamp(s[24 + i], 0, 30); w.surf = !w.ground ? 'air' : y < WATER - .02 ? 'water' : hard(n) ? MAP.hard ? 'tar' : 'dirt' : 'grass'; });
  }
  remove() { this.world.removeRigidBody(this.body); }
}

export class Coop {
  constructor({ RAPIER, world, car, on }) {
    Object.assign(this, { RAPIER, world, car, on, id: -1, code: null, want: null, been: false, making: false, waiting: [], level: null, players: [], max: 4, host: false, urls: [], open: false, remotes: new Map(), lag: 0, trips: [], pings: [], acc: 0, t0: performance.now() });
  }
  get now() { return (performance.now() - this.t0) / 1000; }
  get trip() { const l = [...this.trips].sort((a, b) => a - b); return l[l.length >> 1]; } // there and back to the host in ms; the middle of the last five, so one slow frame does not show
  get playing() { return this.id >= 0; }
  connect() { // resolves false when this page is not served by a co-op host
    return new Promise((done) => {
      let ws; try { ws = this.ws = new WebSocket(new URL('./coop', location.href).href.replace(/^http/, 'ws').split('?')[0]); } catch { done(false); return; } ws.binaryType = 'arraybuffer';
      ws.onmessage = (e) => {
        if (typeof e.data !== 'string') { const id = new Uint32Array(e.data, 0, 1)[0], r = this.remotes.get(id); if (e.data.byteLength === 648) { this.on.voice?.(id, new Uint8Array(e.data, 4)); return; } const on = this.players.find((p) => p.id === id)?.on; if (on && on !== MAP.id) return; /* still on the leg before, or already on the next */ if (e.data.byteLength !== FLOATS * 4 + 4) { this.on.traffic?.(e.data.slice(4)); return; } r?.receive(new Float32Array(e.data, 4), this.now, this.lag); return; }
        const m = JSON.parse(e.data);
        if (m.type === 'hello') { this.max = m.max; this.open = true; if (this.want) this.send({ type: 'enter', code: this.want, back: this.been }); else { this.on.lobby(); done(true); } }
        else if (m.type === 'no') { this.forget(); this.on.no?.(m.why); done(true); }
        else if (m.type === 'lobby') { if (!this.making && m.code !== this.want) return; /* one we have just left */ this.making = false; this.been = true; Object.assign(this, { code: m.code, want: m.code, players: m.players, max: m.max, host: m.host, map: m.map, parked: !!m.parked, urls: m.urls || [], waiting: m.waiting || [], level: m.traffic, open: true }); for (const r of this.remotes.values()) if (r.live && (m.players.find((p) => p.id === r.id)?.on || MAP.id) !== MAP.id) r.away(); this.sync(); this.on.lobby(); done(true); }
        else if (m.type === 'welcome') { this.id = m.id; this.sync(); this.on.welcome(m.time); this.joined?.(true); this.joined = null; }
        else if (m.type === 'go') this.on.go(m.map);
        else if (m.type === 'full') { this.on.full?.(); this.joined?.(false); this.joined = null; }
        else if (m.type === 'time') this.on.time(m.h);
        else if (m.type === 'back') { this.on.back?.(); this.id = -1; this.pings = []; this.sync(); } // the host took everyone back to the lobby
        else if (m.type === 'ask') this.on.ask?.(m.from);
        else if (m.type === 'finish') this.on.finish?.(m.from, m.map); // a friend drove a road to its end for the first time
        else if (m.type === 'fuel') this.on.fuel?.(m.from); // a friend shared their fuel
        else if (m.type === 'gather') this.on.gather?.(); // the host wants everyone at the fuel stop
        else if (m.type === 'rtc') this.on.rtc?.(m.from, m.d);
        else if (m.type === 'help') this.on.help?.(m.from, m.hit === true);
        else if (m.type === 'emote') this.on.emote?.(m.from, m.e); // lite: a friend's emote
        else if (m.type === 'pings') { this.pings = Array.isArray(m.ms) ? m.ms : []; this.on.pings?.(); }
        else if (m.type === 'pong') { const one = (this.now - m.t) / 2; this.trips.push(one * 2000); if (this.trips.length > 5) this.trips.shift(); this.lag = this.lag ? this.lag + (Math.min(one, .25) - this.lag) * .2 : Math.min(one, .25); }
      };
      ws.onopen = () => { clearInterval(this.beat); this.trips = []; this.pings = []; const ping = () => this.send({ type: 'ping', t: this.now, ms: this.trip }); ping(); this.beat = setInterval(ping, 2000); };
      ws.onclose = () => { const was = this.playing, had = this.open; clearInterval(this.beat); this.id = -1; this.code = null; this.making = this.open = false; this.players = []; this.sync(); this.joined?.(false); this.joined = null; done(false); if (had || this.known) { this.known = true; this.on.lost(was); setTimeout(() => this.connect(), 2000); } };
    });
  }
  // a private lobby: a new one, one you have the code for, or none
  make() { this.forget(); this.making = true; this.send({ type: 'create' }); }
  enter(code) { this.forget(); this.want = code; this.send({ type: 'enter', code }); }
  leave() { if (this.want || this.making) this.send({ type: 'leave' }); this.forget(); }
  forget() { this.code = this.want = null; this.been = this.making = false; this.id = -1; this.players = []; this.waiting = []; this.level = null; this.joined?.(false); this.joined = null; this.sync(); }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  join(name, map, seat) { this.name = name; return new Promise((ok) => { if (!this.code) { ok(false); return; } this.joined = ok; this.send({ type: 'join', name, map, seat, car: this.car?.C.id, card: this.on.card?.() }); setTimeout(() => ok(false), 5000); }); }
  sync() { // trucks in the valley match the player list
    const want = new Map(this.playing ? this.players.filter((p) => p.id !== this.id).map((p) => [p.id, p]) : []);
    for (const [id, r] of this.remotes) if (want.get(id)?.name !== r.name || carOf(want.get(id).car).id !== r.kind) { this.remotes.delete(id); this.on.leave(r); r.remove(); }
    for (const [id, p] of want) if (!this.remotes.has(id)) { const r = new Remote(this.RAPIER, this.world, id, p.name, p.car); this.remotes.set(id, r); this.on.arrive(r); }
    this.on.people?.();
  }
  step(now) { for (const r of this.remotes.values()) r.step(now); }
  frame(dt) {
    for (const r of this.remotes.values()) r.ground();
    if (!this.playing || (this.acc += dt) < RATE) return; this.acc = Math.min(this.acc - RATE, RATE); if (this.remotes.size && this.ws.readyState === 1 && this.ws.bufferedAmount < 4096) this.ws.send(pack(this.car, this.now, this.lag));
  }
  get leads() { return !this.playing || this.id === Math.min(...this.players.map((p) => p.id)); } // the first player: sets the time of day and takes everyone back to the lobby
  get drives() { if (!this.playing) return true; const l = this.players.filter((p) => !p.on || p.on === MAP.id), up = l.filter((p) => !p.doze); return this.id === Math.min(...(up.length ? up : l).map((p) => p.id)); } // whose computer drives the traffic on this road (`wheel` in server/host.mjs)
  traffic(a) { if (this.remotes.size && this.ws.readyState === 1 && this.ws.bufferedAmount < 4096) this.ws.send(a); }
  clear(x, z, r = 5) { for (const o of this.remotes.values()) { if (!o.live) continue; const p = o.body.translation(); if (Math.hypot(p.x - x, p.z - z) < r) return false; } return true; }
}
