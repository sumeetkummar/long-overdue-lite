// The driving lesson: the first time you drive The Valley, a hand shows every control, one at a time: it taps, holds or turns the button itself
// (on a computer, a drawn key), with a word or three. Each step waits until you have done it: a tick, a soft ding, and the next one.
// Progress is kept in this browser. The tips further down use the same hand.

// a step or tip: say (a few words), key (the keys on a keyboard), at / tapAt (what glows, and where the hand goes on a touch screen; tapAt if different there),
// g: what the hand does: 'tap', 'hold', 'turn' (round the steering wheel) or 'swap' (one after the other); tg: the same on a touch screen, if different
// aim: () => { x, y, dx, dy }, a place in the picture instead of a button (dx, dy: how far to drag from there)
// a step: done(g, m, dt) (true once done; m is the step's own notes), engine (the engine must run for it), still (the truck must stand)
const START = { say: 'Start', key: ['I'], at: ['#ign'], g: 'tap' }, STOP = { say: 'Stop', key: ['Space'], tapAt: ['#handbrake'], g: 'hold', tg: 'tap' }; // the parking brake: held on, the foot brake goes on into reverse
export const STEPS = [
  { ...START, done: (g) => g.engine },
  { say: 'Drive', key: ['W'], tapAt: ['.pedal[data-p=throttle]'], g: 'hold', engine: true, done: (g) => g.kmh >= 10 },
  { say: 'Steer', key: ['A', 'D'], tapAt: ['#wheel'], pads: ['.way'], g: 'turn', engine: true, done: (g, m, dt) => { if (Math.abs(g.steer) > .2) m.t = (m.t || 0) + dt; return m.t > .7; } },
  { ...STOP, done: (g) => g.park && g.kmh < 3 },
  { say: 'Look around', key: ['C'], tapAt: ['#quick [aria-label=Camera]'], g: 'tap', still: true, done: (g, m) => { m.cam ??= g.cam; return g.cam !== m.cam; } },
  { say: 'Let go of the brake', key: ['Space'], tapAt: ['#handbrake'], g: 'tap', done: (g) => !g.park },
  { say: 'One lap opens the next road', last: true, done: (g, m, dt) => (m.t = (m.t || 0) + dt) > 4 },
];

export const HAND = '<i></i><svg viewBox="0 0 48 56" aria-hidden="true"><path d="M18 31V9a4.5 4.5 0 0 1 9 0v15l11 2.6c3.4.8 5.6 3.6 5.2 7.1l-1.3 10.6A9 9 0 0 1 33 52h-9.5a9 9 0 0 1-7-3.3L6 36.2a4.2 4.2 0 0 1 6.2-5.6L18 35z"/><path d="M27 25v7M32.8 26v6.5M38 27.5v5.5"/></svg>';
class Hint { // the small card at the top, and the hand
  constructor(id, touch) {
    this.touch = touch; this.lit = []; this.sel = []; this.g = ''; this.t = 0;
    const c = this.card = document.createElement('div'); c.id = id; c.className = 'teachCard'; c.hidden = true; c.setAttribute('aria-live', 'polite'); c.innerHTML = '<span class="keys"></span><p></p><span class="dots" aria-hidden="true"></span>';
    const h = this.hand = document.createElement('div'); h.className = 'hand'; h.hidden = true; h.innerHTML = HAND; document.body.append(c, h);
  }
  show(x, pads) {
    const c = this.card, keys = this.touch ? [] : x.key || []; c.hidden = false; c.classList.remove('good'); c.querySelector('p').textContent = x.say; c.querySelector('.keys').innerHTML = keys.map((k) => `<kbd>${k}</kbd>`).join('');
    const g = this.touch && x.tg || x.g; this.g = !g ? '' : g === 'turn' && (pads || !this.touch) ? 'swap' : g; this.t = 0; this.aim = x.aim; this.light((this.touch ? pads && x.pads || x.tapAt || x.at : x.at) || []); this.point(0);
  }
  good() { this.card.classList.add('good'); this.card.querySelector('p').textContent = ''; this.card.querySelector('.keys').innerHTML = ''; this.hand.hidden = true; this.g = ''; this.light([]); }
  hide() { this.card.hidden = this.hand.hidden = true; this.g = ''; this.light([]); }
  point(dt) { // the fingertip goes to the button or the key it is about; those can move, or show only later
    if (this.card.hidden) return; this.t += dt; if ((this.tick = (this.tick || 0) + dt) > .4) { this.tick = 0; this.light(this.sel); }
    if (this.aim) { const a = this.aim(), h = this.hand; h.hidden = !a; if (!a) return; if (h.dataset.g !== this.g) h.dataset.g = this.g; h.classList.remove('low'); h.style.left = `${a.x.toFixed(1)}px`; h.style.top = `${a.y.toFixed(1)}px`; h.style.setProperty('--dx', `${(a.dx || 0).toFixed(0)}px`); h.style.setProperty('--dy', `${(a.dy || 0).toFixed(0)}px`); return; }
    const all = !this.g ? [] : this.touch ? this.lit : [...this.card.querySelectorAll('kbd')], n = this.g === 'swap' ? Math.floor(this.t / 1.2) % all.length : 0, e = all[n], r = e?.getBoundingClientRect(), h = this.hand; h.hidden = !r?.width || e.checkVisibility?.({ visibilityProperty: true }) === false; if (h.hidden) return;
    for (const k of all) k.classList.toggle('press', k === e && !this.touch); const how = this.g === 'swap' ? 'tap' : this.g; if (h.dataset.g !== how) h.dataset.g = how;
    h.style.left = `${(r.left + r.width / 2).toFixed(1)}px`; h.style.top = `${(r.top + r.height * (!this.touch ? .92 /* below the letter */ : how === 'turn' ? .5 : .55)).toFixed(1)}px`; h.style.setProperty('--r', `${(r.height * .4).toFixed(0)}px`); h.classList.toggle('low', r.top + r.height / 2 > innerHeight - 70);
  }
  light(sel) { // the buttons it is about glow
    const want = []; for (const q of sel) for (const e of document.querySelectorAll(q)) { const s = e.closest('#sheet'); if (s?.hidden) { if (!e.hidden) want.push(document.querySelector('#quick [aria-label=Menu]')); } else if (e.offsetParent) want.push(e); } // a button in the phone's menu: first the way to the menu
    this.sel = sel; if (want.length === this.lit.length && want.every((e, k) => e === this.lit[k])) return;
    for (const e of this.lit) e.classList.remove('teach'); this.lit = want; for (const e of want) e.classList.add('teach');
  }
}

export class Tutor {
  constructor({ store, touch, sound, peek, hooks }) { Object.assign(this, { store, touch, sound, peek, hooks, on: false, i: 0, m: {}, wait: 0 }); this.hint = new Hint('tutor', touch); this.card = this.hint.card; }
  get done() { return this.store.get('washboard-tutor') === 'done'; }
  begin() { this.on = true; this.i = 0; this.m = {}; this.wait = -.5; this.shown = null; } // it comes a moment after the road's title has gone (main.js holds update back until then). Short enough to start from the top
  stop() { this.on = false; this.hint.hide(); }
  update(dt) {
    if (!this.on) return; const h = this.hint; if (this.hooks.tipping?.()) { if (!this.card.hidden) h.hide(); this.shown = null; return; } // a tip has the place for now
    if (this.wait < 0) { if ((this.wait += dt) < 0) return; this.wait = 0; }
    if (this.wait > 0) { if ((this.wait -= dt) <= 0) { this.wait = 0; this.m = {}; this.i++; this.shown = null; } return; }
    const g = this.peek(), s = STEPS[this.i], x = g.broken ? { say: 'Broken down. Fixing it…' } : (s.engine || s.still) && !g.engine && !g.cranking && this.i ? START : s.still && Math.abs(g.v) > 1.2 ? STOP : s; // first things first
    const key = `${this.i}|${x.say}|${g.pads}`; if (key !== this.shown) { this.shown = key; h.show(x, g.pads); this.card.querySelector('.dots').innerHTML = STEPS.slice(0, -1).map((_, k) => `<i class="${k < this.i ? 'ok' : k === this.i ? 'now' : ''}"></i>`).join(''); }
    h.point(dt); if (h.lit.some((e) => e.closest('#signals'))) this.hooks.unfold?.();
    if (x !== s || !s.done(g, this.m, dt)) return;
    if (s.last) { this.store.set('washboard-tutor', 'done'); this.stop(); this.hooks.finished?.(); return; }
    this.sound?.ding?.(); h.good(); this.wait = .8;
  }
}

// Tips: shown once each, when the thing actually happens (a burst tyre, a breakdown, a friend far away...), with the same hand.
// when(g) says it is time; gone(g) says it is dealt with (or it goes after a while). Each is remembered in this browser once shown.
export const TIPS = [
  { id: 'stuck', when: (g) => g.stuck > .9 && g.engine, gone: (g, m) => g.resets > m.r, keep: 6, say: 'Back on the road', key: ['R'], tapAt: ['#quick [aria-label="Back on the road"]'], g: 'tap' },
  { id: 'broke', when: (g) => g.broken, gone: (g) => !g.broken, say: 'Broken down. Fixing it…' },
  { id: 'fixed', when: (g) => g.mended && !g.engine && !g.cranking, gone: (g) => g.engine, ...START, say: 'Fixed! Start again' },
  { id: 'tyre', when: (g) => g.burst, gone: (g) => !g.burst, say: 'Burst tyre. Stop and fix it', key: ['Enter'], at: ['#mend'], g: 'tap' },
  { id: 'stall', when: (g) => g.stalled, gone: (g) => g.engine, ...START, say: 'Stalled. Start again' },
  { id: 'roll', when: (g) => g.rolling > .8, gone: (g) => g.park, keep: 9, say: 'Rolling? Park it', key: ['Space'], at: ['#park'], tapAt: ['#handbrake'], g: 'hold', tg: 'tap' },
  { id: 'steep', when: (g) => g.steep > 1.2 && !g.low, gone: (g) => g.low, keep: 10, say: 'Low range, for steep ways down', key: ['Z'], at: ['#low'], g: 'tap' },
  { id: 'spin', when: (g) => g.spin > 1.6 && !g.lock, gone: (g) => g.lock, keep: 10, say: 'Wheel spinning? Lock the diff', key: ['X'], at: ['#lock'], g: 'tap' },
  { id: 'hill', when: (g) => g.climb > 2.5 && !g.low && g.offroad, gone: (g) => g.low, keep: 10, say: 'Low range, to climb', key: ['Z'], at: ['#low'], g: 'tap' },
  { id: 'damage', when: (g) => g.hurt > .25, keep: 6, say: 'Easy! Bumps damage the truck', at: ['#dmg'] },
  { id: 'garage', when: (g) => g.atPad && g.hurt > .1 && g.playing, keep: 8, say: 'Damaged? Drive into REPAIRS' },
  { id: 'fuel', when: (g) => g.fuel !== undefined && g.fuel < .2 && g.fuel > 0, keep: 6, say: 'Low fuel. Find a pump', at: ['#fuel'] },
  { id: 'pump', when: (g) => g.pump && g.fuel < .97, gone: (g) => !g.pump || g.fuel >= .97, say: 'Hold to fill up', key: ['U'], at: ['#pump'], g: 'hold' },
  { id: 'dark', when: (g) => g.dark && g.beam === 0 && g.engine, gone: (g) => g.beam > 0, keep: 10, say: 'Lights on', key: ['K'], at: ['#beam'], g: 'tap' },
  { id: 'tune', when: (g) => false && g.tune, /* lite: no radio */ gone: (g) => g.tuned, drop: (g) => g.broken || g.burst || g.stalled || g.stuck > .9 || g.fixing, keep: 12, // the dashboard radio, on the first road after The Valley: sit inside, look over at it, tap it. drop: something more urgent; it comes back later
    step: (g) => !g.inside ? { say: 'Music? Sit inside', key: ['C'], tapAt: ['#quick [aria-label=Camera]'], g: 'tap' } : !g.facing ? { say: 'Look at the radio', g: 'drag', aim: g.toRadio } : { say: 'Tap the radio', g: 'tap', aim: g.onRadio } },
  { id: 'photo', when: (g) => g.photo, gone: (g) => !g.photo, keep: 9, say: 'Nice view? Take a photo', key: ['Y'], at: ['#photo'], g: 'tap' },
  // with friends, one thing at a time, when it happens
  { id: 'lobby', when: (g) => g.lobby, gone: (g) => !g.lobby, keep: 8, say: 'Send this code to your friends', at: ['#share', '#invite b'], g: 'tap' },
  { id: 'mic', when: (g) => g.friends > 0, keep: 8, say: 'Say hi with an emote', at: ['#hudEmotes'], g: 'tap' }, // lite: emotes in place of the microphone
  { id: 'far', when: (g) => g.far, keep: 8, say: 'Jump to your friend', key: ['J'], tapAt: ['#quick [aria-label=Menu]'], g: 'tap' },
  { id: 'help', when: (g) => g.helpable, gone: (g) => g.fixing, keep: 12, say: 'Drive close and help', key: ['Enter'], at: ['#help'], g: 'tap' },
  { id: 'give', when: (g) => g.give, gone: (g) => !g.give, keep: 10, say: 'Share your fuel', key: ['Enter'], at: ['#give'], g: 'tap' },
  { id: 'radio', when: (g) => g.radio, keep: 8, say: 'Mute their radio', key: ['L'], at: ['#hush'], g: 'tap' },
];

export class Tips {
  constructor({ store, touch, sound, peek, hooks }) {
    Object.assign(this, { store, touch, sound, peek, hooks, now: null, t: 0, m: {} });
    try { this.seen = new Set(JSON.parse(store.get('washboard-tips') || '[]')); } catch { this.seen = new Set(); }
    this.hint = new Hint('tip', touch); this.card = this.hint.card;
  }
  get on() { return this.store.get('washboard-tips-off') !== '1'; }
  set on(v) { this.store.set('washboard-tips-off', v ? '' : '1'); if (!v) this.close(); }
  get showing() { return !!this.now; }
  close() { this.now = null; this.hint.hide(); }
  update(dt, still) { // still: the screen where tips may show at all (the start screen only for the lobby tip)
    if (!this.on) return; const g = this.peek();
    if (this.now?.drop?.(g)) { this.seen.delete(this.now.id); this.store.set('washboard-tips', JSON.stringify([...this.seen])); this.close(); return; }
    if (this.now?.step && !this.now.gone(g)) { const s = this.now.step(g); this.m.all = (this.m.all || 0) + dt; if (s.say !== this.m.say) { this.m.say = s.say; this.t = 0; this.hint.show(s); } if (this.m.all > 45) { this.close(); return; } } // a tip in steps: each has its own time, all together 45 s
    if (this.now) { const x = this.now, over = x.gone ? x.gone(g, this.m) : false; this.t += dt; this.hint.point(dt); if (over || this.t > (x.keep || 30) || (x.id !== 'lobby' && !g.playing)) { if (over) this.sound?.ding?.(); this.close(); } return; }
    for (const x of TIPS) {
      if (this.seen.has(x.id) || !x.when(g, this.m)) continue;
      if (x.id !== 'lobby' && !g.playing) continue; if (still === false && x.id !== 'stuck' && x.id !== 'broke' && x.id !== 'tyre') continue; // during the lesson only the tips that cannot wait
      this.now = x; this.t = 0; this.m = { r: g.resets }; this.seen.add(x.id); this.store.set('washboard-tips', JSON.stringify([...this.seen])); if (x.step) { const s = x.step(g); this.m.say = s.say; this.hint.show(s); } else this.hint.show(x); this.hooks?.unfold?.(); return;
    }
  }
}
