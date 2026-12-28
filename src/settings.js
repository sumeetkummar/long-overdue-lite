// The settings: a paper sheet from the glovebox, with what you picked circled in red pen. On the main menu, and while driving
// (Esc or the round button on a computer, the menu on a phone). The Graphics tab has the quality and a switch for every effect;
// on a computer a third tab says which key does what.
import { fit } from './fit.js';
const RING = ['M12 27C9 11 34 4 58 5C84 6 97 14 95 27C93 41 70 47 46 46C22 45 5 38 7 23C8 13 20 7 37 4', 'M8 22C12 8 38 3 62 5C86 7 98 17 94 30C90 42 64 47 42 46C19 44 3 35 7 20C10 11 23 6 41 5']; // two hand-drawn circles, so no two neighbours look stamped
const KEYS = [
  [['Driving', [['W A S D', 'Drive and steer'], ['Space', 'Handbrake, hold it to park'], ['Q E', 'Shift down, up'], ['G', 'Manual or automatic'], ['Shift + mouse', 'Pull the gear lever'], ['I', 'Engine start, stop'], ['O', 'Eco or Sport'], ['R', 'Back on the road']]],
    ['Looking after it', [['U', 'Hold at a pump to fill up'], ['Enter', 'Fix, help a friend, share fuel'], ['1 2 3', 'Suspension setup']]]],
  [['Lights and horn', [['K', 'Headlights: off, low, high'], [', . /', 'Indicators, hazard lights'], ['B', 'Horn']]],
    ['View', [['C', 'Change the view'], ['Y', 'Take a photo'], ['Tab', 'Your diary'], ['V', 'Slow motion'], ['T', 'Skip ahead in the day'], ['H', 'Hide the display']]],
    ['With friends', [['J', 'Jump to a friend'], ['Esc', 'Settings, back to lobby']]]]
];

export class Settings {
  constructor(hud, { rows, graphics, more, home, arrange, keys }) { // rows: [label, hint, [[value, text, name], ...], get, set]; hint: words, or a function of the choice under the mouse (or picked); keys: show the Controls tab
    const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
    const box = this.box = el('div'); box.id = 'settings'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Settings'); this.hud = hud; this.draws = []; this.tabs = [];
    const top = el('div', '', 'top'), shut = el('button', 'Close', 'shut'), sheet = this.sheet = el('div', '', 'sheet'), page = el('div', '', 'page rows'), looks = this.looks = el('div', '', 'page rows looks'); shut.onclick = () => this.open(false);
    const tab = (text, p) => { const b = el('button', text, 'tab'); b.setAttribute('role', 'tab'); p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-label', text); b.onclick = () => { b.blur(); this.show(p); }; this.tabs.push([b, p]); return b; };
    const l = el('div', '', 'tabs'); l.setAttribute('role', 'tablist'); l.append(tab('Settings', page), tab('Graphics', looks)); top.append(l); if (keys) { const p = el('div', '', 'page keys'); l.append(tab('Controls', p)); this.list(p, el); sheet.append(p); }
    top.append(shut); sheet.prepend(page, looks); this.rows = {};
    const fillPage = (page, rows) => { const many = el('div', '', 'col'), few = el('div', '', 'col'); page.append(many, few); for (const [label, hint, options, get, set] of rows) {
      const row = el('div', '', typeof hint === 'function' || options.some(([, t]) => t.length > 9) ? 'set many' : 'set'), words = el('span', '', 'hint'), pick = el('div', '', 'two'); row.append(el('b', label), words, pick); pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', label);
      const say = (v) => { const t = typeof hint === 'function' ? hint(v) : hint; if (words.textContent !== t) words.textContent = t; };
      let all = []; const fill = (options) => { pick.replaceChildren(); all = options.map(([v, text, name], i) => { const b = el('button', text); b.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true"><path d="${RING[i % 2]}"/></svg>`); if (name) b.setAttribute('aria-label', name); b.onclick = () => { b.blur(); set(v); this.draw(); }; b.onpointerenter = (e) => { if (e.pointerType === 'mouse') say(v); }; b.onfocus = () => say(v); b.onpointerleave = b.onblur = () => say(get()); pick.append(b); return [v, b]; }); }; fill(options);
      this.draws.push(() => { const now = get(); say(now); for (const [v, b] of all) b.setAttribute('aria-pressed', v === now); }); (row.classList.contains('many') ? many : few).append(row); this.rows[label] = { fill };
    } return few; }; const few = fillPage(page, [...rows, ...more]); fillPage(looks, graphics);
    const foot = el('div', '', 'foot'); if (arrange) { const b = el('button', 'Move the controls'); b.onclick = () => { this.open(false); arrange(); }; foot.append(b); }
    this.home = el('button', '', 'home'); this.home.onclick = () => { this.home.blur(); home(); }; foot.append(this.home, el('i', 'saved as you pick')); few.append(foot); box.append(top, sheet); hud.append(box);
    this.show(page); const size = () => fit(box, { desk: [1440, 810, .8, 1.25], side: [800, 364, .72, 1.3], up: [390, 740, .8, 1.5] }); addEventListener('resize', size); size();
  }
  list(page, el) { // the keys, drawn as keycaps, in groups
    for (const col of KEYS) { const c = el('div', '', 'col'); for (const [title, keys] of col) { const dl = el('dl'); for (const [k, does] of keys) { const d = el('div'), dt = el('dt'); for (const cap of k.includes('+') ? [k] : k.split(' ')) dt.append(el('kbd', cap)); d.append(dt, el('dd', does)); dl.append(d); } c.append(el('h3', title), dl); } page.append(c); }
  }
  show(page) { for (const [b, p] of this.tabs) { p.hidden = p !== page; b.setAttribute('aria-selected', p === page); } this.sheet.scrollTop = 0; }
  choices(label, options) { this.rows[label]?.fill(options); this.draw(); } // new choices for a row, such as the frame rates once the screen is measured
  get on() { return !this.box.hidden; }
  draw() { for (const d of this.draws) d(); }
  open(on) { this.box.hidden = !on; this.hud.classList.toggle('setting', on); if (on) this.draw(); else { if (this.looks.hidden) this.show(this.tabs[0][1]); /* Graphics stays open: change something, look, come back */ if (this.box.contains(document.activeElement)) document.activeElement.blur(); } }
}
