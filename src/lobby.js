// The lobby: everyone who has joined stands side by side with their truck, you in front. Only looks; nothing here is simulated.
import * as THREE from 'three';
import { MAP, at, height, clamp } from './world.js';
import { carOf } from './cars.js';
import { BADGES } from './licence.js';
import { ROUTE, SHORT, count, nextOf, team } from './journey.js';

const PLACES = [[-1.6, .5], [1.6, .5], [-4.8, -.6], [4.8, -.6]], TURN = .32, SAG = -.03, ROLL = 8; // metres to the side and forward; ROLL: how far back a new truck drives in from
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Vector3();

export const CARD = '<div class="dl-top"><span>Driving licence</span><span class="dl-no"></span></div><div class="dl-body"><div class="dl-photo"><img alt="" hidden></div><div class="dl-fields"><b class="dl-name"></b><div class="dl-stats"><div class="dl-stat xp"><i>XP</i><span class="v lv"></span><span class="dl-bar"><span></span></span><em></em></div><div class="dl-stat"><i>Drove</i><span class="v km"></span></div></div></div></div><div class="dl-road"><div></div><em></em></div><div class="dl-foot"><span class="dl-badge"><svg class="lplate" viewBox="0 0 14 14" aria-hidden="true"><rect x=".75" y=".75" width="12.5" height="12.5" rx="1.5" fill="#fff" stroke="#c8202a" stroke-width="1.5"/><path d="M5 3.5v6.5h4.5" fill="none" stroke="#c8202a" stroke-width="2" stroke-linecap="square"/></svg><span></span></span><span class="dl-who"></span></div><span class="dl-holo" aria-hidden="true"></span><span class="dl-free" aria-hidden="true"><b>a free seat</b><span>send them the code</span></span><span class="dl-flag" hidden></span><span class="pin" aria-hidden="true"></span>';
const I = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
export const STAMPS = [I('<path d="M12 3 6.5 10.5H9L5 17h14l-4-6.5h2.5zM12 17v4"/>'), I('<path d="M5 21h9a3.2 3.2 0 0 0 0-6.4H9.5a3 3 0 0 1 0-6H15a2.8 2.8 0 0 0 0-5.6h-3"/>'), I('<path d="M2.5 20 10 5l4 8 2.2-3.5L21.5 20zM7.4 10.5l2.4 1.8 2.3-2.3"/>'), I('<path d="M9 4 4 20M15 4l5 16M12 4v3M12 11v3M12 18v3"/>'), I('<path d="M4 21V11h5v10M9 21V4h6v17M15 21V9h5v12M2 21h20"/>')]; // one for each road in ROUTE: a pine, hairpins, a mountain, the expressway, the city
export const mark = (c, i) => c.done >> i & 1 ? 'ok' : i === nextOf(c) ? 'now' : ''; // finished, next, or still to come
export const serial = (n) => { let h = 7; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) % 9973; return h; }; // the same number for the same name, every time
export function stats(d, c) { // the level, the distance and the badge on a card; c: from Licence.card(), or nothing from an older game
  const q = (s) => d.querySelector(s), b = c?.badge || 'learner', badge = q('.dl-badge');
  q('.lv').textContent = c ? `Level ${c.lvl}` : 'New driver'; q('.dl-bar span').style.width = `${c ? c.into / 10 : 0}%`; q('.xp em').textContent = c ? `${c.into} / 1000` : '';
  q('.km').textContent = c ? `${c.km.toLocaleString('en-IN')} km` : '—';
  const r = q('.dl-road'), key = c?.of ? `${c.done}/${c.of}` : ''; r.hidden = !key; if (r.dataset.key !== key) { r.dataset.key = key; r.firstChild.innerHTML = key && ROUTE.slice(0, c.of).map((_, i) => `<span class="${mark(c, i)}">${STAMPS[i]}</span>`).join(''); r.lastChild.textContent = key && `${count(c)} of ${c.of}`; }
  badge.className = `dl-badge${b === 'learner' ? ' learner' : ''}`; badge.lastChild.textContent = BADGES[b] || BADGES.learner; return badge;
}

export class Lobby {
  constructor({ rig, kind, make, tags, colors }) { // rig: your own truck or car, and which kind; make: another one for a friend
    Object.assign(this, { rig, kind, make, tags, colors, on: false, people: new Map() }); this.move();
    this.labels = PLACES.map(() => { const d = document.createElement('div'); d.innerHTML = CARD; tags.append(d); return d; }); // a driving licence over each place, or a free seat
    this.snap = null; // set by the game: renders a photo of a car for its licence
  }
  move() { const { s, l, a } = MAP.lobby, p = at(s); Object.assign(this, { x: p.x + p.tz * l, z: p.z - p.tx * l, a }); this.y = height(this.x, this.z); } // each map has its own place
  swap(rig, kind) { this.rig = rig; this.kind = kind; for (const [id, o] of this.people) if (o.mine) { o.rig = rig; o.C = carOf(kind); rig.paint(this.colors[id]); } } // you picked another car
  spot(u, v) { const s = Math.sin(this.a), c = Math.cos(this.a); return [this.x + c * u + s * v, this.z - s * u + c * v]; }
  sync(list) { // list: in the order they joined, so the first is the host
    this.list = list;
    const me = list.find((w) => w.you); this.on = !!me; for (const [id, o] of this.people) { const w = list.find((q) => q.id === id); if (!w || w.name !== o.name || !!w.you !== o.mine || (!o.mine && carOf(w.car) !== o.C)) { this.people.delete(id); if (!o.mine) o.rig.dispose(); } }
    if (me) for (const w of [me, ...list.filter((q) => q !== me)]) {
      let o = this.people.get(w.id); if (!o) {
        const taken = [...this.people.values()].map((q) => q.place), place = w.you ? 0 : [1, 2, 3].find((i) => !taken.includes(i)); if (place === undefined) continue;
        o = { place, name: w.name, t: 0, lamps: 0, mine: !!w.you, C: carOf(w.you ? this.kind : w.car), rig: w.you ? this.rig : this.make(this.colors[w.id], w.car), car: { wheels: [0, 1, 2, 3].map(() => ({ y: SAG, py: SAG, steer: 0, spin: 0, pspin: 0 })), pp: null, pq: null, body: { translation: () => o.car.pp, rotation: () => o.car.pq } } }; if (w.you) this.rig.paint(this.colors[w.id]); this.people.set(w.id, o);
      }
      o.lit = w === list[0] || w.ready;
    }
    const { id: aim, need } = list.length > 1 ? team(list) : { id: null, need: [] }; // who still needs the road the team should drive
    this.labels.forEach((d, i) => { // the licences, and where a friend could still stand
      const [id, o] = [...this.people].find(([, q]) => q.place === i) || [], w = list.find((q) => q.id === id), host = w === list[0], needs = need.includes(w), q = (s) => d.querySelector(s);
      const keep = ['mic', 'talk'].filter((k) => w && d.dataset.id === String(w.id) && d.classList.contains(k)); d.className = [!w ? 'empty' : 'dl', host && 'host', w?.ready && 'ready', w?.you && 'you', ...keep].filter(Boolean).join(' '); d.style.setProperty('--tilt', `${[-1.5, 1.5, -1, 1.5][i]}deg`);
      const flag = q('.dl-flag'); flag.hidden = !needs; if (needs) flag.textContent = `Needs ${SHORT[ROUTE.indexOf(aim)]}`; if (!w) { delete d.dataset.id; for (const k of ['aria-label', 'role', 'tabindex']) d.removeAttribute(k); return; } if (w.card?.of) { d.setAttribute('role', 'button'); d.tabIndex = 0; }
      const C = carOf(w.you ? this.kind : w.car), no = `LO-0${w.id + 1} · ${String(serial(w.name)).padStart(4, '0')}`;
      d.dataset.id = w.id; d.style.setProperty('--c', this.colors[w.id]); q('.dl-no').textContent = no; q('.dl-name').textContent = w.name;
      const badge = stats(d, w.card);
      q('.dl-who').textContent = [C.name, w.you ? 'you' : '', host ? 'host' : '', host ? '' : w.ready ? '\u2713 ready' : 'not ready'].filter(Boolean).join(' · ');
      const img = q('.dl-photo img'); if (o?.photo && o.photo !== 'none') { if (img.src !== o.photo) img.src = o.photo; img.hidden = false; } else img.hidden = true; img.alt = `${w.name}'s ${C.name.toLowerCase()}`;
      d.setAttribute('aria-label', `${w.name}: ${q('.lv').textContent}, drove ${q('.km').textContent}, ${badge.textContent}${w.card?.of ? `, finished ${count(w.card)} of ${w.card.of} roads` : ''}. ${q('.dl-who').textContent}`);
    });
  }
  clear() { this.sync([]); }
  refresh() { this.sync(this.list || []); }
  pose(o) { // stand on the ground: one height per wheel
    const [u, v] = PLACES[o.place], a = this.a + TURN, back = ROLL * (1 - o.t) ** 3, [cx, cz] = this.spot(u, v), x = cx - Math.sin(a) * back, z = cz - Math.cos(a) * back, s = Math.sin(a), c = Math.cos(a);
    const { r: R, tw: TW, wb: WB } = o.C, h = [0, 1, 2, 3].map((i) => { const r = i % 2 ? -TW : TW, f = i < 2 ? WB : -WB; return height(x + c * r + s * f, z - s * r + c * f); }), mid = (h[0] + h[1] + h[2] + h[3]) / 4;
    Z.set(s * 2 * WB, (h[0] + h[1] - h[2] - h[3]) / 2, c * 2 * WB).normalize(); X.set(c * 2 * TW, (h[0] + h[2] - h[1] - h[3]) / 2, -s * 2 * TW); Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z); Q.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    o.car.pp = { x, y: mid + R - SAG, z }; o.car.pq = { x: Q.x, y: Q.y, z: Q.z, w: Q.w }; for (const w of o.car.wheels) w.spin = w.pspin = -back / R;
  }
  update(dt, night) { // headlights come on when somebody is ready
    for (const o of this.people.values()) { o.t = Math.min(1, o.t + dt / 1.5); o.lamps += ((o.lit ? 1 : night * .3) - o.lamps) * (1 - Math.exp(-dt * 7)); this.pose(o); o.rig.update(o.car, 1, o.lamps); o.rig.lamp.intensity = 0; }
    const o = this.snap && [...this.people.values()].find((q) => !q.photo && q.t >= 1 && (q.wait = (q.wait || 0) + dt) > .35); if (o) this.shoot(o); // one photo a frame at most, once the car has stopped
  }
  shoot(o) { // the licence photo: the car from in front and a little to one side, at its own place in the lobby
    const { x, y, z } = o.car.pp, a = this.a + TURN, s = Math.sin(a), c = Math.cos(a), d = 12.6 * o.C.size.W / 1.96, side = d * (o.place % 2 ? -.3 : .3); // far off and narrow, like a portrait lens
    o.photo = this.snap({ x: x + s * d + c * side, y: y + 1.2, z: z + c * d - s * side }, { x, y: y + .32, z }) || 'none';
    this.refresh();
  }
  camera(C, aspect) { // far enough back to fit four trucks across, whatever the screen
    const base = aspect < 1 ? 45 : 30, fov = aspect < 1 ? Math.min(88, base * (1 + (1 - aspect) * .7)) : base, half = Math.tan(fov * Math.PI / 360), d = clamp(7.4 / (half * aspect), 11, 26), [x, z] = this.spot(0, d);
    C.pos.set(x, Math.max(this.y + 1.7 + d * .045, height(x, z) + .6), z); C.look.set(this.x, this.y + 1.5 - half * d * (aspect < 1 ? .05 : .06), this.z); C.fov = base; return base;
  }
  plates(camera) { const up = innerWidth < 700 && innerHeight > innerWidth; if (up !== this.up || up && this.wide !== innerWidth) { this.up = up; this.wide = innerWidth; if (up) this.tags.style.setProperty('--k', ((innerWidth - 42) / 472).toFixed(3)); else this.tags.style.removeProperty('--k'); this.tags.classList.toggle('grid', up); } /* a phone held upright: the licences side by side in two rows, so that no stamps are hidden */ PLACES.forEach(([u, v], i) => { const [x, z] = this.spot(u, v); T.set(x, height(x, z) + 2.15, z).project(camera); this.labels[i].style.transform = `translate(${((T.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - T.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%) translateY(calc(-26px * var(--k, 1))) rotate(var(--tilt, 0deg))`; }); }
}
