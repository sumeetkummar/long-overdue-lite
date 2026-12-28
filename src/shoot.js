// The camera: Y on a keyboard, the photo button on the screen. Pick one of the game's own views, turn it, zoom, and shoot: the photo
// comes out as a polaroid and goes into the diary. Alone, the world stands still meanwhile; with friends it goes on, and your car brakes.
import { fit } from './fit.js';
import { Polaroid, ICON } from './polaroid.js';
import { fresh, TITLE } from './photos.js';
const RING = 'M8 22C12 8 38 3 62 5C86 7 98 17 94 30C90 42 64 47 42 46C19 44 3 35 7 20C10 11 23 6 41 5', MAX = 3; // MAX: the most it zooms
export const NAMES = [[0, 'Chase'], [5, 'Cockpit'], [1, 'Suspension'], [2, 'Bonnet'], [3, 'Roadside'], [4, 'Drone']];

export class Shoot {
  constructor(canvas, { photos, touch, can, alone, view, grab, where, diary, click, left }) { // can(): may it come out now; alone(): the world may stand still; view(i): look from there (nothing: go back to your own view); grab(rect): what is in that part of the screen, as a canvas; where(): { road, u, title, name }; diary(id): open it; click(): the sound; left(): it is put away
    Object.assign(this, { photos, can, alone, view, grab, where, diary, left, on: false, cam: 0, zoom: 1, shot: null, frame: { x: 0, y: 0, part: 1 }, fingers: new Map() });
    const e = this.el = document.createElement('div'); e.id = 'shoot'; e.hidden = true; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', 'Camera');
    e.innerHTML = `<div class="aim"><div class="finder"><i></i><i></i><i></i><i></i><b></b></div><h2>Camera</h2><button class="shut">Put away</button><div class="views" role="group" aria-label="View">${NAMES.map(([i, n]) => `<button data-cam="${i}"><svg viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true"><path d="${RING}"/></svg><span>${n}</span></button>`).join('')}</div>
      <div class="one"><button class="arrow" data-by="-1" aria-label="View before"></button><b></b><button class="arrow on" data-by="1" aria-label="Next view"></button></div><button class="shutter" aria-label="Take the photo"><i></i></button><span class="cap">Space</span><p class="hint">C for the next view · Drag to look around · Scroll to zoom</p>
      <button class="album" aria-label="Open the diary"><span class="thumb"><img alt=""></span><span>Diary<b></b></span></button><p class="told" aria-live="polite"></p></div><i class="flash"></i>`;
    document.body.append(e); this.finder = e.querySelector('.finder'); this.told = e.querySelector('.told');
    this.print = new Polaroid(e, { main: ['Keep in diary', ICON.diary, () => this.keep()], acts: [['Throw it away and take another', ICON.drop, () => this.again()]], used: () => photos.list.map((p) => p.q) });
    e.addEventListener('click', (ev) => { const b = ev.target.closest('.aim button'); if (!b || !this.on) return; if (ev.detail) b.blur(); if (b.dataset.cam) this.pick(+b.dataset.cam); else if (b.dataset.by) this.step(+b.dataset.by); else if (b.classList.contains('shut')) this.open(false); else if (b.classList.contains('shutter')) this.shoot(); else if (b.classList.contains('album')) this.diary(photos.list.at(-1)?.id); });
    this.click = click; addEventListener('keydown', (ev) => this.key(ev), true); addEventListener('resize', () => { if (this.on) this.size(); });
    addEventListener('wheel', (ev) => { if (this.on && !this.print.on && !document.querySelector('#atlas:not([hidden])')) this.near(this.zoom * Math.exp(-Math.max(-120, Math.min(120, ev.deltaY)) * .0016)); }, { passive: true });
    // two fingers on the view: closer or further
    canvas.addEventListener('pointerdown', (ev) => { if (this.on && ev.pointerType === 'touch') { this.fingers.set(ev.pointerId, ev); if (this.fingers.size === 2) this.pinch = { d: this.apart(), z: this.zoom }; } });
    canvas.addEventListener('pointermove', (ev) => { if (!this.fingers.has(ev.pointerId)) return; this.fingers.set(ev.pointerId, ev); if (this.pinch) this.near(this.pinch.z * this.apart() / this.pinch.d); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, (ev) => { if (this.fingers.delete(ev.pointerId) && this.fingers.size < 2) this.pinch = null; });
  }
  apart() { const [a, b] = [...this.fingers.values()]; return Math.max(20, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)); }
  near(z) { this.zoom = Math.max(1, Math.min(MAX, z)); }
  get still() { return this.on && this.alone(); }
  open(on) {
    if (on === this.on || (on && !this.can())) return; if (!on && this.shot && this.print.on) this.keep(); // called away with a photo in the hand: it goes into the diary
    this.on = on; this.el.hidden = !on; document.body.classList.toggle('shooting', on); this.zoom = 1; this.fingers.clear(); this.pinch = null; this.say(''); this.print.hide();
    if (on) { this.size(); this.view(this.cam); this.mark(); this.count(); document.activeElement?.blur(); } else { if (this.el.contains(document.activeElement)) document.activeElement.blur(); this.view(); this.left(); }
  }
  size() {
    if (this.print.typing) return; fit(this.el, { desk: [1440, 810, .5, 1.6], side: [844, 390, .6, 1.4], up: [390, 844, .6, 1.6] });
    const r = this.finder.getBoundingClientRect(); this.frame = { x: r.left + r.width / 2 - innerWidth / 2, y: r.top + r.height / 2 - innerHeight / 2, part: r.width / Math.min(innerWidth, innerHeight) }; // where the finder is, from the middle of the screen, and how much of it
  } // a phone's keyboard makes the window shorter: keep the page as it was
  pick(i) { this.cam = i; this.zoom = 1; this.say(''); this.view(i); this.mark(); }
  step(d) { const at = NAMES.findIndex(([i]) => i === this.cam); this.pick(NAMES[(at + d + NAMES.length) % NAMES.length][0]); }
  mark() { for (const b of this.el.querySelectorAll('[data-cam]')) b.setAttribute('aria-pressed', +b.dataset.cam === this.cam); this.el.querySelector('.one b').textContent = NAMES.find(([i]) => i === this.cam)[1]; }
  count() { const n = this.photos.list.length, last = this.photos.list.at(-1), im = this.el.querySelector('.thumb img'); this.el.querySelector('.album b').textContent = `${n} photo${n === 1 ? '' : 's'}`; this.el.classList.toggle('none', !n); if (last) { const u = this.photos.url(last); if (im.src !== u) im.src = u; } else im.removeAttribute('src'); }
  say(t) { this.told.textContent = t; this.told.classList.toggle('on', !!t); clearTimeout(this.sayT); if (t) this.sayT = setTimeout(() => this.told.classList.remove('on'), 5000); }
  shoot() {
    if (!this.on || this.print.on) return; const cv = this.grab(this.finder.getBoundingClientRect()), at = this.where(); if (!cv) return; this.click(); this.say('');
    const f = this.el.querySelector('.flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
    this.shot = { ...at, view: this.cam, blob: new Promise((ok) => cv.toBlob(ok, 'image/jpeg', .88)) }; this.print.show(cv.toDataURL('image/jpeg', .88), at.title.slice(0, TITLE), fresh(this.photos.list.map((p) => p.q)), true);
  }
  again() { this.shot = null; this.print.hide(); }
  async keep() {
    const s = this.shot; if (!s) return; const t = this.print.t.trim(), q = this.print.q.trim(); this.shot = null; this.print.hide(); const kept = this.photos.kept;
    const p = await this.photos.add({ blob: await s.blob, road: s.road, u: s.u, view: s.view, t, q }); if (!this.on) return; this.count(); this.say(!p ? 'No room left on this device. Tear out an old photo first' : kept ? `In your diary, on the ${s.name} page` : 'In your diary, until you close the game');
  }
  key(e) {
    if (!this.on || e.ctrlKey || e.metaKey || e.altKey || e.code === 'Tab' || document.querySelector('#atlas:not([hidden])')) return; e.stopImmediatePropagation(); // the game must not hear these keys
    if (this.print.on) { if (this.print.key(e, () => this.again()) || this.print.typing) return; if (e.code === 'Space' && !e.target.closest?.('button')) e.preventDefault(); return; }
    const at = e.target.closest?.('#shoot button'); if (/^(Space|Enter|NumpadEnter)$/.test(e.code)) { if (at) return; e.preventDefault(); if (!e.repeat) this.shoot(); return; }
    if (e.repeat) return; if (e.code === 'KeyY' || e.code === 'Escape') { e.preventDefault(); this.open(false); } else if (e.code === 'KeyC' || e.code === 'ArrowRight') this.step(1); else if (e.code === 'ArrowLeft') this.step(-1);
  }
}
