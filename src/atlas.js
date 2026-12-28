// The diary: Diary on the main menu opens it, or the book button (Tab) and the camera while you drive. A spiral-bound book with two pages to a road, its map and
// its notes, and after them the photos you took there, four to a spread. The pages turn like paper: drag or swipe them, press the arrows
// or the arrow keys, or jump with the tabs. tools/atlas.mjs draws the maps from the game's own roads.
// Mumbai to Lonavala is a pencil sketch: a trip in five legs, drawn end to end. A phone held upright shows one page at a time, the map above the notes.
import { ROADS, PAGES, PINS } from './atlas-data.js';
import { fit } from './fit.js';
import { Polaroid, ICON, give } from './polaroid.js';
export const ORDER = ['valley', 'gata', 'rohtang', 'mumbai']; // the pages; a new road goes in here, in TAB and REGION, and in tools/atlas.mjs
export const SOMEDAY = []; // roads that are drawn, but not open yet
const PARTS = ['all', ...ORDER, 'next'], RED = '#b3261e', PER = 4; // PER: photos to a spread
const TAB = { all: ['Diary', '#f1e4c3'], valley: ['The Valley', '#b9c68c'], gata: ['Gata Loops', '#dfa66e'], rohtang: ['Rohtang', '#93ab86'], mumbai: ['Lonavala', '#a9b8b4'], next: ['Next', '#e6dcc6'] };
const REGION = { valley: 'Practice ground', gata: 'Ladakh', rohtang: 'Himachal', mumbai: 'Sahyadri' }, SPOT = { rohtang: [0, 0], gata: [1, 0], mumbai: [.1, 1], valley: [1, 1] }; // where each road is on the sheet of all roads
const RING = 'M8 22C12 8 38 3 62 5C86 7 98 17 94 30C90 42 64 47 42 46C19 44 3 35 7 20C10 11 23 6 41 5';
const CLIP = '<svg class="clip" viewBox="0 0 20 46" aria-hidden="true"><path d="M15 12V33a5.5 5.5 0 0 1-11 0V9a4 4 0 0 1 8 0V30"/></svg>', BEND = .2, STRIPS = 12, INK = new Map(); // INK: the maps as plain pictures, see ink(); BEND: how far a page curls halfway through its turn, as a part of the half circle; it lies flat at both ends

// a photo on a page, [left, top, turn] for each of the four, in the design's pixels: the first two on the left page, the others on the right
const PUT = { desk: [[32, 38, -2.4], [284, 346, 2], [284, 36, 2], [42, 346, -2]], side: [[14, 24, -3], [186, 62, 2.4], [32, 58, 2.2], [202, 22, -2.4]], up: [[34, 82, -3], [196, 112, 2.2], [38, 372, 2.4], [196, 404, -2.4]] };
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), count = (n) => `${n} photo${n === 1 ? '' : 's'}`;

export class Atlas {
  constructor(title, { roads, drive, flick, photos, me, call, touch }) { // roads: () => ({ id: { locked, here, driven, how, from } }), how and from: what opens it, and the road before it; drive(id): go there; flick(1 or -1): the sound of a page; photos: Photos; me: () => ({ name, km, guides }); call(name): the player wrote a name
    Object.assign(this, { title, roads, drive, flick, photos, me, call, touch, p: 0, hold: null, over: false, big: null }); this.bind();
    const box = this.box = document.createElement('div'); box.id = 'atlas'; box.hidden = true; box.tabIndex = -1; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Diary');
    box.innerHTML = `<div class="top"><h2>Diary</h2><button class="shut">Close</button></div><div class="book"><i class="cover"></i><div class="tabs">${PARTS.map((k) => `<button data-to="${k}" style="--c: ${TAB[k][1]}"><span>${TAB[k][0]}</span></button>`).join('')}</div><div class="leaves"></div><i class="wire"></i></div>
      <button class="flip back" aria-label="Turn back"></button><div class="dots"></div><button class="flip on" aria-label="Turn the page"></button><p class="said" aria-live="polite"></p>`;
    title.append(box); this.leaves = box.querySelector('.leaves'); let sure = 0;
    this.print = new Polaroid(box, { main: ['Done', ICON.done, () => this.show(null)], used: () => photos.list.map((p) => p.q), acts: [['Save picture', ICON.save, () => { this.write(); give(this.big, touch).catch(() => {}); }], ['Tear it out', ICON.tear, (b) => { const ask = (on) => { b.innerHTML = on ? 'Sure?' : ICON.tear; b.classList.toggle('sure', on); b.setAttribute('aria-label', on ? 'Sure? Press again to tear it out' : 'Tear it out'); }; clearTimeout(this.sureT); if (performance.now() - sure < 4000) { sure = 0; ask(false); this.tear(); return; } sure = performance.now(); ask(true); this.sureT = setTimeout(() => ask(false), 4000); }]] });
    this.print.wrote = () => { clearTimeout(this.writeT); this.writeT = setTimeout(() => this.write(), 400); }; box.addEventListener('input', (e) => { if (e.target.classList.contains('own')) this.call(e.target.value); });
    box.addEventListener('click', (e) => {
      if (this.dragged) { this.dragged = false; e.preventDefault(); e.stopPropagation(); return; } if (this.print.on) { if (e.target === this.print.el) this.show(null); return; } const b = e.target.closest('button'); if (!b) { if (e.target === box) this.open(false); return; } if (e.detail) b.blur();
      if (b.classList.contains('shut')) this.open(false); else if (b.classList.contains('flip')) this.go(this.p + (b.classList.contains('on') ? 1 : -1)); else if (b.dataset.photo) this.show(+b.dataset.photo); else if (b.dataset.to) this.go(this.at(b.dataset.to)); else if (b.dataset.go) this.go(+b.dataset.go); else if (b.dataset.drive) this.drive(b.dataset.drive);
    });
    addEventListener('keydown', (e) => this.key(e), true);
    photos.ready.then(() => { const at = this.book[this.p]; this.bind(); if (this.on) { this.p = this.at(at.k, at.n); this.draw(); } }); // opened before the photos were read
    const book = box.querySelector('.book'); book.addEventListener('pointerdown', (e) => this.grab(e)); addEventListener('pointermove', (e) => this.drag(e)); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => this.drop(e, t === 'pointercancel'));
    addEventListener('resize', () => { if (this.on) this.size(); });
    new MutationObserver(() => { if (this.on && !this.over && (!title.classList.contains('menu') || title.classList.contains('gone'))) this.open(false); }).observe(title, { attributes: true, attributeFilter: ['class'] }); // a drive or a lobby starts
  }
  get on() { return !this.box.hidden; }
  open(on, photo, road) { // photo: over the drive; the photo to open at, or 0 for none. road: the one being driven, to open at
    if (on === this.on) return; if (this.hold) this.drop(null, true); this.finish(); if (this.big) this.show(null); if (!on && this.box.contains(document.activeElement)) document.activeElement.blur();
    if (on) { this.over = photo !== undefined; (this.over ? document.body : this.title).append(this.box); this.box.classList.toggle('over', this.over); } this.box.hidden = !on; this.title.classList.toggle('atlas', on && !this.over); if (!on) { this.over = false; return; }
    const R = this.now = this.roads(), here = ORDER.find((id) => R[id]?.here), p = photo && this.photos.get(photo); this.bind(); // at the photo you just took, or the road you drove last; at the first page for someone new
    this.p = p ? this.at(p.road, Math.floor(this.photos.of(p.road).indexOf(p) / PER)) : road ? this.at(road) : here && R[here].driven ? this.at(here) : 0;
    this.fit = null; this.size(); this.box.focus({ preventScroll: true });
  }
  bind() { this.book = PARTS.flatMap((k) => [{ k }, ...(ORDER.includes(k) ? Array.from({ length: Math.ceil(this.photos.of(k).length / PER) }, (_, n) => ({ k, n })) : [])]); this.last = this.book.length - 1; } // the pages there are now
  at(k, n) { return Math.max(0, this.book.findIndex((b) => b.k === k && b.n === n)); }
  size() { if (this.print.typing || document.activeElement?.classList.contains('own')) return; /* a phone's keyboard makes the window shorter */ fit(this.box, { desk: [1440, 810, .5, 1.3], side: [844, 390, .6, 1.4], up: [390, 844, .6, 1.6] }); if (this.box.dataset.fit !== this.fit) { this.fit = this.box.dataset.fit; this.draw(); } else this.ink(); }

  // --- a photo in the hand
  show(id) {
    if (this.big) this.write(); const was = this.big, p = this.big = id ? this.photos.get(id) : null; if (p) { this.print.show(this.photos.url(p), p.t, p.q); return; }
    this.print.hide(); if (was && this.on) { this.draw(); this.box.focus({ preventScroll: true }); }
  }
  write() { clearTimeout(this.writeT); const p = this.big, t = this.print.t.trim(), q = this.print.q.trim(); if (p && (p.t !== t || p.q !== q)) this.photos.edit(p.id, { t, q }); }
  tear() { const p = this.big; if (!p) return; this.big = null; clearTimeout(this.writeT); const { k, n } = this.book[this.p]; this.photos.remove(p.id); this.bind(); const left = this.book.filter((b) => b.k === k).length - 1; this.p = n === undefined || !left ? this.at(k) : this.at(k, Math.min(n, left - 1)); this.print.hide(); this.draw(); this.box.focus({ preventScroll: true }); }

  // --- turning
  go(p) {
    p = Math.max(0, Math.min(this.last, p)); if (p === this.p) return; const way = p > this.p ? 1 : -1, t = this.sheet; if (t && (t.running || t.to !== p)) this.finish();
    if (!this.sheet) this.lift(p); this.p = p; this.set(); this.fall(way > 0 ? 1 : 0); this.flick(way);
  }
  lift(to) { // the turning page: the old page on its front, the new one on its back, cut into upright strips so that it can curl
    this.fetch(this.p); this.fetch(to);
    const { p } = this, up = this.fit === 'up', lo = Math.min(p, to), hi = Math.max(p, to), w = this.leaves.clientWidth / (up ? 1 : 2) / STRIPS, el = document.createElement('div'), strips = [], right = [...this.leaves.querySelectorAll('.face.right')].find((f) => +f.dataset.p === lo), left = up ? null : [...this.leaves.querySelectorAll('.face.left')].find((f) => +f.dataset.p === hi);
    el.className = 'bend'; el.inert = true; el.setAttribute('aria-hidden', 'true'); let at = el;
    for (let i = 0; i < STRIPS; i++) {
      const strip = document.createElement('div'); strip.className = 'strip'; strip.style.width = `${w}px`;
      for (const [face, back] of [[right, false], [left, true]]) { if (!face) continue; const piece = document.createElement('div'), copy = face.cloneNode(true), shade = document.createElement('i'); piece.className = back ? 'piece back' : 'piece'; piece.style.width = `${w + (i < STRIPS - 1 ? .7 : 0)}px`; copy.style.left = `${back ? -(STRIPS - 1 - i) * w + (i < STRIPS - 1 ? .7 : 0) : -i * w}px`; piece.append(copy, shade); if (!i) { const ring = document.createElement('i'); ring.className = 'wire'; piece.append(ring); } /* its own half of the rings, so they turn with it */ strip.append(piece); }
      at.append(strip); strips.push(strip); at = strip;
    }
    this.sheet = { el, strips, w, lo, hi, to, k: lo === p ? 0 : 1, running: 0 }; this.pose(this.sheet.k); this.leaves.after(el); this.set();
  }
  pose(k) { // k: 0 lies on the right, 1 on the left. The spine goes first and the loose edge trails behind
    const t = this.sheet, way = t.to === t.hi ? 1 : -1, curl = BEND * 180 * Math.sin(Math.PI * k) * way, first = k * 180 + curl / 2, step = curl / (STRIPS - 1); t.k = k;
    t.strips.forEach((e, i) => { e.style.transform = i ? `translateX(${t.w}px) rotateY(${step}deg)` : `perspective(${this.fit === 'up' ? 1800 : 2600}px) rotateY(${-first}deg)`; e.style.setProperty('--shade', (.17 * Math.sin(Math.PI * Math.max(0, Math.min(1, (first - i * step) / 180)))).toFixed(3)); });
  }
  fall(end) { // let go: it runs to one side
    const t = this.sheet, from = t.k, far = Math.abs(end - from), time = Math.max(180, (this.fit === 'up' ? 600 : 720) * far), t0 = performance.now(), fresh = far > .99; if (!far || matchMedia('(prefers-reduced-motion: reduce)').matches) { this.finish(); return; }
    const run = (now) => { if (this.sheet !== t) return; const x = Math.max(0, Math.min(1, (now - t0) / time)); if (x === 1) { this.finish(); return; } this.pose(from + (end - from) * (fresh ? (x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2) : 1 - (1 - x) ** 2)); t.running = requestAnimationFrame(run); }; t.running = requestAnimationFrame(run);
  }
  finish() { const t = this.sheet; if (!t) return; cancelAnimationFrame(t.running); this.sheet = null; this.set(); t.el.remove(); }
  set() { // lay every leaf left or right, and let only the open pages be pressed
    const { p, sheet: t } = this, { k, n } = this.book[p]; for (const i of [p, p - 1, p + 1]) this.fetch(i);
    this.leaf.forEach((e, i) => { e.style.transform = i < p ? 'rotateY(-180deg)' : 'none'; e.style.zIndex = Math.max(1, 20 - Math.abs(i < p ? p - 1 - i : i - p)); e.style.visibility = t && i >= t.lo && i < t.hi ? 'hidden' : ''; }); // the leaves being turned are the bent one for now
    for (const f of this.leaves.querySelectorAll('.face')) f.inert = +f.dataset.p !== p;
    for (const b of this.box.querySelectorAll('.tabs button, .dots button')) { if (b.dataset.to ? b.dataset.to === k : +b.dataset.go === p) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    this.box.querySelector('.back').disabled = !p; this.box.querySelector('.on').disabled = p === this.last; this.box.querySelector('.said').textContent = `${ROADS[k]?.title || TAB[k][0]}${n === undefined ? '' : ', photos'}`; const pages = this.box.querySelector('.dots span'); if (pages) pages.textContent = `${p + 1} of ${this.last + 1}`;
  }
  fetch(p) { for (const i of this.leaves.querySelectorAll(`.face[data-p="${p}"] img[data-photo]`)) { const o = this.photos.get(+i.dataset.photo); i.removeAttribute('data-photo'); if (o) i.src = this.photos.url(o); } } // photos are only loaded for the pages around the open one
  key(e) {
    if (!this.on || e.ctrlKey || e.metaKey || e.altKey || (e.code === 'Tab' && (!this.over || this.print.on || e.shiftKey))) return; e.stopImmediatePropagation(); const at = document.activeElement?.closest?.('#atlas button'); // the game must not hear these keys
    if (this.print.on) { this.print.key(e, () => this.show(null)); return; } if (e.target.classList?.contains('own')) { if (/^(Enter|NumpadEnter|Escape)$/.test(e.code) && !e.isComposing) { e.preventDefault(); e.target.blur(); this.box.focus({ preventScroll: true }); this.size(); } return; }
    if (e.code === 'Escape' || e.code === 'Tab') { e.preventDefault(); if (!e.repeat) this.open(false); return; } // Tab opened it over the drive, and closes it
    const to = { ArrowRight: this.p + 1, ArrowLeft: this.p - 1, PageDown: this.p + 1, PageUp: this.p - 1, Home: 0, End: this.last }[e.code]; if (to !== undefined) { e.preventDefault(); this.go(to); return; }
    if (/^(Enter|NumpadEnter)$/.test(e.code) && !at && !e.repeat) { e.preventDefault(); this.leaves.querySelector('.face:not([inert]) .drive')?.click(); }
  }
  // a page follows the finger or the mouse, and falls to the side it is let go on
  grab(e) { this.dragged = false; if (e.button || this.hold || !e.isPrimary || e.target.classList.contains('own')) return; this.hold = { id: e.pointerId, x: e.clientX, y: e.clientY, way: 0, t: performance.now() }; }
  drag(e) {
    const h = this.hold; if (!h || e.pointerId !== h.id) return; const dx = e.clientX - h.x, dy = e.clientY - h.y;
    if (!h.way) { if (Math.hypot(dx, dy) < 10) return; if (Math.abs(dy) > Math.abs(dx)) { this.hold = null; return; } this.dragged = true; h.way = dx < 0 ? 1 : -1; const to = this.p + h.way; if (to < 0 || to > this.last) { this.hold = null; return; } this.finish(); this.lift(to); h.wide = this.leaves.clientWidth * (this.fit === 'up' ? .9 : .7); this.box.classList.add('held'); }
    if (!this.sheet) return; h.k = Math.max(0, Math.min(1, -dx * h.way / h.wide)); this.pose(h.way > 0 ? h.k : 1 - h.k);
  }
  drop(e, off) {
    const h = this.hold; if (!h || (e && e.pointerId !== h.id)) return; this.hold = null; if (!h.way) return; this.box.classList.remove('held');
    if (!off && (h.k > .35 || (h.k > .06 && performance.now() - h.t < 300))) this.go(this.p + h.way); else if (this.sheet) this.fall(h.way > 0 ? 0 : 1);
    setTimeout(() => { this.dragged = false; }, 0); // no click comes after some drags
  }

  // --- the pages
  draw() {
    this.finish(); const LAST = this.last, BOOK = this.book, dots = this.box.querySelector('.dots'), few = LAST < 9; dots.innerHTML = few ? BOOK.map((b, i) => `<button data-go="${i}" aria-label="${TAB[b.k][0]}${b.n === undefined ? '' : ', photos'}"></button>`).join('') : '<span></span>'; // more pages than dots fit: say which page it is
    const up = this.fit === 'up', face = (p, inner, cls) => `<div class="face ${cls}" data-p="${p}">${inner}</div>`, L = BOOK.map(({ k, n }) => n !== undefined ? this.prints(k, n, up ? [0, 1, 2, 3] : [0, 1], true) : this.map(k)), N = BOOK.map(({ k, n }, i) => n !== undefined ? up ? '' : this.prints(k, n, [2, 3]) : `<div class="notes ${k}">${this.notes(k, i)}</div>`);
    this.leaves.innerHTML = up ? face(LAST, L[LAST] + N[LAST], 'right') + BOOK.slice(0, -1).map((_, i) => `<div class="leaf">${face(i, L[i] + N[i], 'right')}</div>`).join('')
      : face(0, L[0], 'left') + face(LAST, N[LAST], 'right') + BOOK.slice(0, -1).map((_, i) => `<div class="leaf">${face(i, N[i], 'right')}${face(i + 1, L[i + 1], 'left under')}</div>`).join('');
    this.leaf = [...this.leaves.querySelectorAll('.leaf')]; for (const i of this.leaves.querySelectorAll('img')) i.draggable = false; this.set(); this.ink();
  }
  async ink() { // the maps are detailed drawings, and a turning page shows twelve slices of one: each is drawn once into a plain picture, as sharp as the screen, and the slices share that. One at a time, never while a page turns
    const run = this.inking = {}, rest = (ms) => new Promise((ok) => setTimeout(ok, ms)), here = (i) => Math.abs(+i.closest('.face').dataset.p - this.p);
    for (const i of [...this.leaves.querySelectorAll('.map > img')].sort((a, b) => here(a) - here(b))) {
      do await rest(60); while (this.on && this.inking === run && (this.sheet || this.hold)); if (!this.on || this.inking !== run || !i.isConnected) return;
      const src = i.dataset.art ||= i.getAttribute('src'), dpr = Math.min(3, devicePixelRatio || 1), w = Math.round(i.clientWidth * dpr), h = Math.round(i.clientHeight * dpr), key = `${src} ${w} ${h}`; if (!w || !h || i.dataset.ink === key) continue;
      try {
        let url = INK.get(src); if (url?.key !== key) { const art = new Image(); art.src = src; await art.decode(); const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }); cv.getContext('2d').drawImage(art, 0, 0, w, h); const blob = await new Promise((ok) => cv.toBlob(ok)); if (!blob) continue; if (url) URL.revokeObjectURL(url.url); url = { key, url: URL.createObjectURL(blob) }; INK.set(src, url); }
        const ready = new Image(); ready.src = url.url; await ready.decode(); if (this.inking !== run) return; i.decoding = 'sync'; i.src = url.url; i.dataset.ink = key;
      } catch { /* the drawing itself stays */ }
    }
  }
  prints(k, n, slots, head) { // photos taped to a page
    const all = this.photos.of(k), l = all.slice(n * PER, n * PER + PER), put = PUT[this.fit], room = l.length;
    return `${head ? `<div class="heads"><p class="cap">${REGION[k]}</p><h4>${ROADS[k].title}</h4><small>${count(all.length)}</small></div>` : ''}${slots.map((i) => { const p = l[i], [x, y, r] = put[i], at = `style="--x: ${x}; --y: ${y}; --r: ${r}deg"`; return p ? `<button class="photo" data-photo="${p.id}" ${at} aria-label="Photo: ${esc(p.t) || 'no title'}"><i class="tape"></i><img data-photo="${p.id}" alt="" draggable="false"><b>${esc(p.t)}</b><span>${esc(p.q)}</span></button>` : i === room ? `<div class="photo room" ${at}>room for<br>one more</div>` : ''; }).join('')}`;
  }
  pins(k, words) { // small prints on the map, each beside the place it was taken: the newest five, clear of the names, the road and each other
    const road = PINS[k]; if (this.fit !== 'desk' || !road) return ''; const [W, H] = PAGES.desk.size, box = words.map(([x, y, t, size, a]) => { const w = t.length * size * .45; return [x - (a < 0 ? w : a ? w / 2 : 0), y - size, w, size + 5]; }), hit = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])); let lines = '', out = '';
    this.photos.of(k).filter((p) => p.u !== null).slice(-5).forEach((p, i) => {
      const [x, y] = road[Math.round(p.u * 240)] || road[0]; let best = null; for (const d of [52, 72, 96, 124]) for (let j = 0; j < 16; j++) { const a = j * Math.PI / 8, b = [x + Math.cos(a) * d - 24, y + Math.sin(a) * d - 27, 48, 54], wide = [b[0] - 5, b[1] - 5, 58, 64]; if (b[0] < 30 || b[1] < 30 || b[0] > W - 80 || b[1] > H - 90) continue; const cost = box.reduce((s, w) => s + hit(wide, w), 0) * 1.5 + road.reduce((s, q) => s + (q[0] > wide[0] && q[0] < wide[0] + 58 && q[1] > wide[1] && q[1] < wide[1] + 64 ? 90 : 0), 0) + d * 2; if (!best || cost < best.cost) best = { cost, b }; }
      if (!best) return; const [l, t] = best.b; box.push([l - 3, t - 3, 54, 60]); lines += `<path d="M${x} ${y}L${(l + 24).toFixed()} ${(t + 27).toFixed()}"/>`; out += `<button class="pin" data-photo="${p.id}" style="left: ${(l / W * 100).toFixed(2)}%; top: ${(t / H * 100).toFixed(2)}%; --r: ${i % 2 ? 4 : -4}deg" aria-label="Photo: ${esc(p.t) || 'no title'}"><img data-photo="${p.id}" alt="" draggable="false"></button>`;
    });
    return `<svg class="ties" viewBox="0 0 ${W} ${H}" aria-hidden="true">${lines}</svg>${out}`;
  }
  map(k) { // the picture, and on it the words, or the roads you can press
    const P = PAGES[this.fit], [W, H] = P.size, at = { [-1]: 'end', 0: 'start', 1: 'middle' }, say = ([x, y, t, size, a, kind, turn]) => `<text x="${x}" y="${y}" text-anchor="${at[a]}" font-size="${size}" class="k${kind}"${turn ? ` transform="rotate(${turn} ${x} ${y})"` : ''}>${t}</text>`;
    const pic = `<img src="/atlas/${k}-${this.fit}.svg" alt="">`, label = k === 'all' ? 'All the roads on one map' : k === 'next' ? 'A blank page for the next road' : `${ROADS[k].title}, the whole road`, lay = (inner) => `<div class="map">${pic}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${inner}</svg>`;
    if (k !== 'all') return `${lay(P[k].map(say).join(''))}${this.pins(k, P[k])}</div>`;
    const wide = { desk: 1, side: .75, up: .8 }[this.fit], road = (id) => { const { here, locked } = this.now[id] || {}, some = SOMEDAY.includes(id), d = P.all[id]; return some ? `<path d="${d}" stroke="#f6eed9" stroke-width="5" opacity=".7"/><path d="${d}" stroke="#5a5246" stroke-width="2" stroke-dasharray="1 5.500"/>` : `<path d="${d}" stroke="#fbf5e4" stroke-width="${5 * wide}"/><path d="${d}" stroke="${here ? RED : locked ? '#8d8068' : '#6b5236'}" stroke-width="${(here ? 2.5 : 1.9) * wide}"/>`; };
    return `${lay(ORDER.map(road).join(''))}${ORDER.map((id) => { const { here, locked } = this.now[id] || {}, [X, y] = SPOT[id], x = this.fit !== 'desk' && X === .1 ? .07 : X, note = SOMEDAY.includes(id) ? 'someday' : locked ? 'locked' : ''; return `<button class="spot" data-to="${id}" style="left: ${x * 50}%; top: ${y * 50}%; width: ${50 - (x % 1) * 50}%"><span>${here ? `<svg viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true"><path d="${RING}"/></svg>` : ''}<b>${ROADS[id].title}</b>${note ? `<i>${note}</i>` : ''}</span></button>`; }).join('')}</div>`;
  }
  album(k) { // over the drive: where the photos are, from this road's page. None here: the page of the newest one
    const n = this.photos.of(k).length, last = this.photos.list.at(-1), page = n ? this.at(k, 0) : last ? this.at(last.road, Math.floor((this.photos.of(last.road).length - 1) / PER)) : -1;
    return page < 0 ? '<p class="not">No photos yet</p>' : `<button class="drive pics" data-go="${page}">Your photos (${n || this.photos.list.length})</button>`;
  }
  notes(k, i) {
    const no = `<span class="no">${i * 2 + 2}</span>`, side = this.fit !== 'desk';
    if (k === 'next') return `${no}<div class="blank">?</div><div class="lines"></div>`;
    const { name, km, guides } = this.me(), all = this.photos.list.length; if (k === 'all') return `<p class="cap">This diary belongs to</p>${no}<div class="mine"><input class="own" value="${esc(name)}" maxlength="10" placeholder="your name" aria-label="Your name" autocomplete="off" spellcheck="false" enterkeyhint="done"><span>${km} km · ${all ? count(all) : 'no photos yet'}</span>${guides ? `<em class="guide" title="Friends you helped to finish a road">Guide${guides > 1 ? ` ×${guides}` : ''}</em>` : ''}</div>${ORDER.map((id) => { const { here, locked, driven } = this.now[id] || {}, some = SOMEDAY.includes(id), f = ROADS[id].facts, shots = this.photos.of(id).length, more = shots ? count(shots) : some ? 'not open yet' : locked ? 'locked for now' : id === 'rohtang' ? 'up to the pass' : `${f[1][1]} ${f[1][0].toLowerCase()}`; return `<button class="row${some || locked ? ' dim' : ''}" data-to="${id}"><img src="/menu/${id}.jpg" alt=""><span><b>${ROADS[id].title}</b><small>${f[0][1]} · ${more}</small></span>${here && driven ? '<i>last drive</i>' : ''}</button>`; }).join('')}<p class="more">${all || this.touch ? 'more pages to come' : 'press Y on the road to take a photo'}</p>`;
    const r = ROADS[k], { locked, how, from } = this.now[k] || {}, some = SOMEDAY.includes(k);
    return `<p class="cap">${REGION[k]}</p>${no}<h3 class="${r.title.length > 13 ? 'long' : ''}">${r.title}</h3><p class="lede">${r.lede}</p><div class="card"><figure class="${some || locked ? 'dim' : ''}"><img src="/menu/${k}.jpg" alt=""><figcaption>${r.title}</figcaption>${CLIP}</figure><div class="facts"><dl>${r.facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><svg class="rise" viewBox="0 0 200 64" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,64 ${r.rise} 200,64" fill="#e3d3ae"/><polyline points="${r.rise}" fill="none" stroke="${RED}" stroke-width="2.2" stroke-linejoin="round"/></svg><small>How it climbs</small></div></div>
      ${some ? '<p class="plan">still to plan</p><div class="lines"></div>' : `<p class="cap watch">Watch for</p><ul>${r.watch.map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join('')}</ul>`}<div class="act">${this.over ? this.album(k) : some ? '<p class="not">Not open yet</p>' : locked ? `<button class="not" data-to="${from || 'valley'}">${how || 'Not open yet'}</button>` : `<button class="drive" data-drive="${k}">Drive this road</button>`}</div>`;
  }
}
