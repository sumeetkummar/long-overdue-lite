// Phones and tablets: a steering wheel or two arrows for the left thumb, pedals for the right, a menu for the rest.
// `?touch=1` or `?touch=0` forces the controls, `?quality=low` or `?quality=high` the graphics.
import { Layout } from './layout.js';
const q = new URLSearchParams(location.search), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const TOUCH = q.has('touch') ? q.get('touch') !== '0' : matchMedia('(pointer: coarse)').matches;
const APPLE = /iP(ad|hone|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // iPads often say they are a Mac
const HOME = !!navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement; // opened from the Home Screen
import { LITE } from './quality.js'; export { LITE }; // Low quality is the light mode; phones start there

const LOCK = 120, HUB = .3; // degrees of wheel to full steer; share of the radius that is the horn
const el = (tag, id, html = '', label) => { const e = document.createElement(tag); if (id) e.id = id; e.innerHTML = html; if (label) e.setAttribute('aria-label', label); return e; };
const WHEEL = `<svg viewBox="-100 -100 200 200" aria-hidden="true"><circle r="84" fill="none" stroke="#1b110a" stroke-opacity=".5" stroke-width="22"/><circle r="84" fill="none" stroke="#f6ead0" stroke-opacity=".85" stroke-width="2.5" stroke-dasharray="88 44" stroke-dashoffset="44"/>
  <path d="M-73-9H73V11H15L9 73H-9L-15 11H-73Z" fill="#1b110a" fill-opacity=".42"/><path d="M-6-97H6V-71H-6Z" fill="#ff6a2b"/><circle r="27" fill="#2b1d13" fill-opacity=".6" stroke="#f6ead0" stroke-opacity=".6" stroke-width="2"/><path d="M-13-5H-6L5-12V12L-6 5H-13ZM10-7Q16 0 10 7" fill="#f6ead0" stroke="#f6ead0" stroke-width="2" stroke-linejoin="round"/></svg>`;
const PIC = { // the symbols in the menu
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11',
  mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
  sun: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  dusk: 'M7 15a5 5 0 0 1 10 0M2.5 15h2M19.5 15h2M12 5v2.5M5 8l1.5 1.5M19 8l-1.5 1.5M4 19h16',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10',
  slow: 'M12 4a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M12 8v4.5l3 2M10 1.5h4',
  pilot: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4M3.8 11l6.2.5M20.2 11l-6.2.5M12 14v6.5',
  friend: 'M9 5a3.2 3.2 0 1 0 0 6.4A3.2 3.2 0 0 0 9 5M3 19c0-3.5 2.5-5.5 6-5.5 1.5 0 2.8.4 3.8 1M14 17h7M18 14l3 3-3 3',
  invite: 'M9 5a3.2 3.2 0 1 0 0 6.4A3.2 3.2 0 0 0 9 5M3 19c0-3.5 2.5-5.5 6-5.5 1.5 0 2.8.4 3.8 1M18 13.5v7M14.5 17h7',
  home: 'M4 11.5 12 4.5l8 7M6 10v9.5h12V10M10 19.5V14h4v5.5',
  set: 'M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h9M17 17h3M15 15v4',
  low: 'M3 19h18L15 6zM8 13.5l3 0M6 16.3h5',
  awd: 'M6 4.5v4M18 4.5v4M6 15.5v4M18 15.5v4M6 6.5h12M6 17.5h12M12 6.5v11',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
};
const TIME = { Dawn: ['Dawn', 'dusk'], Day: ['Day', 'sun'], 'Golden hour': ['Golden', 'sun'], Dusk: ['Dusk', 'dusk'], Night: ['Night', 'moon'] }; // the time of day it is now, on its button
const ARROW = (d) => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${d}"/></svg>`;

export class Touch {
  constructor(hud, { act, note, shifter, car }) {
    Object.assign(this, { hud, act, note, shifter, car }); this.open = 0; this.throttle = this.brake = this.steer = this.hand = 0; this.rot = 0; this.grip = null; this.feet = new Map(); this.thumbs = new Map(); this.way = 0;
    document.documentElement.classList.add('touch');
    this.wheel = el('div', 'wheel', WHEEL, 'Steering wheel'); this.rim = this.wheel.firstElementChild;
    this.pedals = el('div', 'pedals', '<div class="pedal" data-p="brake"><i></i><span>Brake</span></div><div class="pedal" data-p="throttle"><i></i><span>Gas</span></div>');
    this.side = el('div', 'side', '<button id="handbrake" aria-label="Handbrake">P</button><button id="gearBtn" aria-label="Gear lever"><b></b><span></span></button>'); this.hb = this.side.firstElementChild;
    this.bar = el('div', 'quick'); this.sheet = el('div', 'sheet', '<div id="sheetGrid"></div>'); this.sheet.hidden = true; this.pads2 = el('div', 'pads', `<div class="way" data-d="1">${ARROW('M31 8 13 24 31 40')}</div><div class="way" data-d="-1">${ARROW('M17 8 35 24 17 40')}</div><button id="toot" aria-label="Horn"><svg viewBox="-18 -15 34 30" aria-hidden="true"><path d="M-13-5H-6L5-12V12L-6 5H-13ZM10-7Q16 0 10 7"/></svg></button>`);
    this.side.prepend(document.querySelector('#ign')); // the engine button sits above the handbrake
    { const eco = document.querySelector('#eco'); if (eco) this.pedals.prepend(eco); } { const pump = document.querySelector('#pump'); if (pump) this.pedals.append(pump); } // the fuel nozzle sits above the accelerator // eco sits over the brake
    hud.append(this.wheel, this.pads2, this.pedals, this.side, this.bar, this.sheet);
    this.steering(); this.arrows(); this.feetOn(); this.gears(); this.menu(); this.noZoom(); this.fullscreen(); this.layout = new Layout(hud, { wheel: [this.wheel, 'Steering wheel'], pads: [this.pads2, 'Left and right'], pedals: [this.pedals, 'Pedals'], brake: [this.hb, 'Handbrake'], gear: [this.gearBtn, 'Gear button'], gate: [this.box, 'Gearbox'], lights: [document.querySelector('#signals'), 'Lights'], ign: [document.querySelector('#ign'), 'Engine button'] }, () => { this.wasOpen = null; document.querySelector('#signals').classList.remove('open'); }); this.turning(); addEventListener('blur', () => this.release()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); });
  }
  // 'wheel' or 'pads'; arrows are all or nothing, so the game eases them in like the keys on a computer
  style(mode) { this.mode = mode === 'pads' ? 'pads' : 'wheel'; this.release(); this.rot = 0; this.wheel.hidden = this.mode === 'pads'; this.pads2.hidden = this.mode !== 'pads'; this.layout.apply(); }
  arrange() { this.release(); this.open = 0; document.querySelector('#signals').classList.add('open'); this.layout.open(true); } // the lights bar opens up, to be moved whole
  get arranging() { return this.layout.on; }
  release() { this.thumbs.clear(); this.lean(); this.grip = null; this.feet.clear(); this.hand = 0; this.press(); this.wheel.classList.remove('held'); }

  noZoom() { // iPhones ignore the viewport's zoom limit, so stop the gestures themselves
    const stop = (e) => { if (e.cancelable) e.preventDefault(); }, hard = { passive: false };
    for (const e of [this.wheel, this.pads2, this.pedals, this.side, document.querySelector('#gate'), document.querySelector('#view')]) e.addEventListener('touchstart', stop, hard); // these use pointer events; buttons elsewhere still need their click
    for (const n of ['dblclick', 'gesturestart', 'gesturechange']) document.addEventListener(n, stop, hard);
    document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('#sheet, #title, #settings')) stop(e); }, hard);
  }
  steering() {
    const w = this.wheel, polar = (e) => { const r = w.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; return { a: Math.atan2(y, x) * 180 / Math.PI, d: Math.hypot(x, y) / (r.width / 2) }; };
    w.onpointerdown = (e) => { e.preventDefault(); const p = polar(e); if (p.d < HUB) { this.act.KeyB(); return; } if (this.grip) return; this.grip = { id: e.pointerId, a: p.a }; w.setPointerCapture(e.pointerId); w.classList.add('held'); };
    // follow the thumb round the rim; near the hub the angle means nothing, so wait there
    w.onpointermove = (e) => { const g = this.grip; if (g?.id !== e.pointerId) return; const p = polar(e); if (p.d < HUB * .8) { g.a = null; return; } if (g.a !== null) this.rot = clamp(this.rot + ((p.a - g.a + 540) % 360 - 180), -LOCK, LOCK); g.a = p.a; };
    w.onpointerup = w.onpointercancel = w.onlostpointercapture = (e) => { if (this.grip?.id !== e.pointerId) return; this.grip = null; w.classList.remove('held'); };
  }
  arrows() { // slide from one to the other without lifting
    const two = this.ways = [...this.pads2.querySelectorAll('.way')], set = (e) => { const a = two[0].getBoundingClientRect(), b = two[1].getBoundingClientRect(); this.thumbs.set(e.pointerId, e.clientX < (a.right + b.left) / 2 ? 1 : -1); this.lean(); }, off = (e) => { if (this.thumbs.delete(e.pointerId)) this.lean(); };
    for (const p of two) { p.onpointerdown = (e) => { e.preventDefault(); p.setPointerCapture(e.pointerId); set(e); }; p.onpointermove = (e) => { if (this.thumbs.has(e.pointerId)) set(e); }; p.onpointerup = p.onpointercancel = p.onlostpointercapture = off; }
    this.pads2.lastElementChild.onpointerdown = (e) => { e.preventDefault(); this.act.KeyB(); };
  }
  lean() { const l = [...this.thumbs.values()]; this.way = Math.sign(l.reduce((a, b) => a + b, 0)); for (const p of this.ways) p.classList.toggle('held', l.includes(+p.dataset.d)); }
  feetOn() { // slide between the pedals without lifting; the gas follows the thumb from bottom to top, the brake bites at once
    const box = this.pedals, P = this.pads = [...box.querySelectorAll('.pedal')], hb = this.hb;
    const set = (e) => { const r = P.map((p) => p.getBoundingClientRect()), i = e.clientX < (r[0].right + r[1].left) / 2 ? 0 : 1; const up = (r[i].bottom - e.clientY) / r[i].height; this.feet.set(e.pointerId, { p: P[i].dataset.p, v: i ? clamp(up < .88 ? up : 1, .12) : clamp(.35 + up * 1.1, .35) }); this.press(); };
    const off = (e) => { if (this.feet.delete(e.pointerId)) this.press(); };
    for (const p of P) { p.onpointerdown = (e) => { e.preventDefault(); p.setPointerCapture(e.pointerId); set(e); }; p.onpointermove = (e) => { if (this.feet.has(e.pointerId)) set(e); }; p.onpointerup = p.onpointercancel = p.onlostpointercapture = off; }
    hb.onpointerdown = (e) => { e.preventDefault(); hb.setPointerCapture(e.pointerId); this.hand = 1; hb.classList.add('held'); }; hb.onpointerup = hb.onpointercancel = hb.onlostpointercapture = () => { this.hand = 0; hb.classList.remove('held'); };
  }
  gears() { // hold the button and pull to change gear, or tap it to open the gate; in manual the gate stays
    const b = this.gearBtn = this.side.lastElementChild, box = this.box = document.querySelector('#box'); let at = null;
    b.onpointerdown = (e) => { e.preventDefault(); at = { id: e.pointerId, x: e.clientX, y: e.clientY, was: this.open > 0 }; this.open = 3.5; box.classList.add('open'); this.shifter.grab(e); };
    addEventListener('pointerup', (e) => { if (at?.id === e.pointerId) { const tap = Math.hypot(e.clientX - at.x, e.clientY - at.y) < 8; this.open = !tap ? .9 : at.was ? 0 : 3.5; at = null; } else if (box.contains(e.target)) this.open = Math.min(this.open, .9); }, true);
  }
  press() {
    this.throttle = this.brake = 0; for (const f of this.feet.values()) this[f.p] = Math.max(this[f.p], f.v);
    for (const p of this.pads) { const v = this[p.dataset.p]; p.firstElementChild.style.clipPath = `inset(${(100 - v * 100).toFixed(1)}% 0 0)`; p.classList.toggle('held', v > 0); } if (!this.hand) this.hb.classList.remove('held');
  }
  menu() {
    const { act, sheet } = this, icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, open = (on) => { sheet.hidden = !on; more.setAttribute('aria-expanded', on); this.hud.classList.toggle('menu', on); };
    const button = (text, code, close) => { const b = el('button', '', text); b.onclick = () => { act[code](); b.blur(); if (close) open(false); }; return b; };
    const more = el('button', '', icon('M4 7H20M4 12H20M4 17H20'), 'Menu'); more.setAttribute('aria-expanded', false); more.onclick = () => { open(sheet.hidden); more.blur(); };
    const cam = button(icon('M3 8H7L9 5H15L17 8H21V19H3ZM12 10A3 3 0 1 0 12 16A3 3 0 1 0 12 10'), 'KeyC'), back = button(icon('M5 12A7 7 0 1 0 7.5 6.6M8 2.5V7H12.5'), 'KeyR'); cam.ariaLabel = 'Camera'; back.ariaLabel = 'Back on the road'; this.bar.append(document.querySelector('#mic'), document.querySelector('#book'), document.querySelector('#photo'), cam, back, more);
    // symbols with one word; a button that is on is cream (paint). Main menu and Settings stand apart at the foot
    const $ = (s) => document.querySelector(s), grid = sheet.firstElementChild, face = (b, pic, word) => { b.innerHTML = `${icon(PIC[pic])}<span>${word}</span>`; return b; }, tile = (pic, word, code, close, id) => { const b = face(button('', code, close), pic, word); if (id) b.id = id; grid.append(b); return b; };
    this.face = face; this.tiles = { sound: tile('sound', 'Sound', 'KeyM'), time: tile('sun', 'Day', 'KeyT'), slow: tile('slow', 'Slow', 'KeyV'), pilot: tile('pilot', 'Auto drive', 'KeyP', true, 'pilot'), friend: tile('friend', 'Find', 'KeyJ', true), invite: tile('invite', 'Invite', 'invite', true, 'invites') };
    for (const [id, word, name] of [['low', 'Low gear', 'Low range'], ['awd', '4x4', 'All-wheel drive'], ['lock', 'Lock', 'Diff lock']]) { const b = face($(`#${id}`), id, word); b.setAttribute('aria-label', name); grid.append(b); } // only on roads built for them
    const foot = el('div', 'sheetFoot'), home = face(button('', 'lobby'), 'home', ''), set = face(button('', 'Escape', true), 'set', 'Settings'); set.className = 'go'; set.id = 'sheetSet'; foot.append(home, set); this.home = home.lastElementChild; this.shut = () => open(false); sheet.append($('#sus'), foot);
  }

  paint({ sound, stage, leads, slow, pilot, team }) { // what is on, and what there is: slow motion and autopilot do not work in a team, and there is no one to find when alone
    const t = this.tiles, key = [sound, stage, leads, slow, pilot, team].join(); if (key === this.painted) return; this.painted = key;
    this.face(t.sound, sound ? 'sound' : 'mute', 'Sound').setAttribute('aria-pressed', sound); const [word, pic] = TIME[stage] || TIME.Day; this.face(t.time, pic, word).setAttribute('aria-label', `Time of day: ${stage}`); t.time.classList.toggle('off', !leads);
    t.slow.setAttribute('aria-pressed', !!slow); t.pilot.setAttribute('aria-pressed', !!pilot); t.slow.hidden = t.pilot.hidden = team; t.friend.hidden = t.invite.hidden = !team;
  }
  update(dt, pilot, steer) { // the wheel springs back by itself, and turns on its own under the autopilot
    if (pilot) this.rot += (-steer * LOCK - this.rot) * (1 - Math.exp(-dt * 10)); else if (!this.grip) { this.rot *= Math.exp(-dt * 11); if (Math.abs(this.rot) < .3) this.rot = 0; }
    if (this.shifter.drag) this.open = Math.max(this.open, .9); else this.open = Math.max(0, this.open - dt); this.showGear();
    if (this.mode === 'pads') { this.steer = this.way; return; } const r = -this.rot / LOCK; this.steer = Math.sign(r) * Math.abs(r) ** 1.2; const a = this.rot.toFixed(1); if (a !== this.shown) this.rim.style.transform = `rotate(${this.shown = a}deg)`;
  }
  showGear() {
    const c = this.car, s = this.shifter, hint = document.querySelector('#shiftHint').textContent, t = (s.home ?? '·') + (c.low ? 'L' : ''), m = hint ? (hint.endsWith('up') ? 'Up' : 'Down') : c.manual ? 'Manual' : 'Auto', key = t + m, b = this.gearBtn;
    if (key !== this.wasGear) { this.wasGear = key; b.firstElementChild.textContent = t; b.lastElementChild.textContent = m; b.classList.toggle('hint', !!hint); }
    const on = c.manual || this.open > 0 || this.arranging; if (on !== this.wasOpen) this.box.classList.toggle('open', this.wasOpen = on);
  }
  // On iPads and iPhones every browser closes full screen on a quick swipe down, which is what steering
  // and braking are, and a page cannot switch that off. So there the game never asks for it: opened
  // from the Home Screen it has no address bar and nothing to swipe away. The button explains how.
  fullscreen() {
    const root = document.documentElement; if (HOME || (!APPLE && !root.requestFullscreen)) return;
    const big = el('button', 'fs', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15"/></svg>', 'Full screen'); this.bar.prepend(big); // after that it is in the settings (this.full: [is it on, switch it])
    if (APPLE) {
      const tip = el('div', 'home', '<b>Full screen that stays</b><span>1. Tap the Share button of your browser.</span><span>2. Choose Add to Home Screen.</span><span>3. Open Long Overdue from its new icon.</span><p>To join friends there, type their lobby code.</p><button>Got it</button>'); tip.hidden = true; this.hud.append(tip);
      let seen = false; try { seen = !!localStorage.getItem('washboard-home'); } catch { /* private window */ } big.hidden = seen;
      const show = () => { big.blur(); tip.hidden = false; }; big.onclick = show; this.full = [() => false, (on) => { if (on) show(); }]; tip.lastElementChild.onclick = () => { tip.hidden = big.hidden = true; try { localStorage.setItem('washboard-home', '1'); } catch { /* private window */ } }; return;
    }
    document.addEventListener('fullscreenchange', () => { const on = !!document.fullscreenElement; root.classList.toggle('full', on); });
    this.full = [() => !!document.fullscreenElement, (on) => { if (on) this.immerse(); else if (document.fullscreenElement) document.exitFullscreen(); }]; big.onclick = () => { big.blur(); this.immerse(); }; // gone once it is full screen; leave from the settings
  }
  turning() { // only seen while held upright
    const html = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="16" y="8" width="16" height="30" rx="3"/><path d="M38 14A19 19 0 0 1 38 34M34.500 31.500 38 34.500 41 31"/></svg><span>' + `Turn your ${Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet'} sideways for the best view</span>`;
    const t = el('div', '', html); t.className = 'turn'; document.querySelector('#go').before(t); const h = this.hint = el('div', 'turn', html); h.className = 'turn'; h.onclick = () => h.classList.remove('on'); this.hud.append(h);
    matchMedia('(orientation: portrait)').addEventListener('change', (e) => { if (e.matches) this.sideways(); });
  }
  sideways() { this.hint.classList.add('on'); clearTimeout(this.hintT); this.hintT = setTimeout(() => this.hint.classList.remove('on'), 7000); }
  async immerse() {
    if (APPLE || HOME || this.asking || document.fullscreenElement || !document.documentElement.requestFullscreen) return; this.asking = true;
    try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch { /* not offered here */ } finally { this.asking = false; }
  }
}
