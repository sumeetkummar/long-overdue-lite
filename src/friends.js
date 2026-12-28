// The list of friends: their distance, a thin line for health, and how loud you hear each of them.
// Muting and volume are yours alone, are kept by name in this browser, and touch voices only, not radios.
// On a computer the volume opens inside the list. On a phone, and in the lobby, it is a panel with bigger buttons.
const KEY = 'long-overdue-voices', IDLE = 3000, FULL = 100, KEEP = 40;
const cone = 'M4 9.5V14.5H7.5L12 18.5V5.5L7.5 9.5Z', speaker = (v) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${cone}${!v ? 'M16 9.5L21 14.5M21 9.5L16 14.5' : v < 60 ? 'M15.5 9.5Q17 12 15.5 14.5' : 'M15.5 9.5Q17 12 15.5 14.5M18 7Q21.2 12 18 17'}"/></svg>`;
const make = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild; };

export class Levels { // per name: v is the volume in % (100 is normal, 200 the loudest), m is muted
  constructor(store) { this.store = store; let all; try { all = JSON.parse(store.get(KEY)); } catch { /* start afresh */ } this.all = new Map(Array.isArray(all) ? all.filter((x) => Array.isArray(x) && typeof x[0] === 'string' && Number.isFinite(x[1])).map(([n, v, m]) => [n, { v: Math.max(0, Math.min(200, v)), m: !!m }]) : []); }
  of(name) { const l = this.all.get(name); return !l ? FULL : l.m ? 0 : l.v; }
  put(name, v, m) { this.all.delete(name); if (v !== FULL || m) this.all.set(name, { v, m }); while (this.all.size > KEEP) this.all.delete(this.all.keys().next().value); this.store.set(KEY, JSON.stringify([...this.all].map(([n, l]) => [n, l.v, l.m ? 1 : 0]))); }
  set(name, v) { this.put(name, Math.abs(v - FULL) < 6 ? FULL : v, v <= 0); } // the slider holds on to normal
  mute(name) { const l = this.all.get(name) || { v: FULL, m: false }; this.put(name, l.v || FULL, !l.m); } // unmuting brings back the volume from before
}

// closes something 3 seconds after you last touched it, and never while a finger or the mouse holds on to it
function idle(box, shut) {
  let t, held = false; const go = () => { clearTimeout(t); if (!held) t = setTimeout(shut, IDLE); }, free = () => { if (held) { held = false; go(); } };
  for (const e of ['click', 'input', 'pointermove', 'keydown']) box.addEventListener(e, go); box.addEventListener('pointerdown', () => { held = true; clearTimeout(t); });
  for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, free, true); return go;
}

export class Friends {
  constructor({ list, panel, button, levels, colors, touch, change }) {
    Object.assign(this, { list, panel, button, levels, colors, touch, change }); this.rows = new Map(); this.lines = panel.querySelector('.lines'); this.lined = new Map();
    this.wake = idle(panel, () => this.show(false)); idle(list, () => this.open(null)); panel.querySelector('.shut').onclick = (e) => { e.currentTarget.blur(); this.show(false); };
    button.onclick = () => { button.blur(); this.show(panel.hidden, button); }; addEventListener('resize', () => this.show(false));
  }
  quiet(name) { return !this.levels.of(name); }
  controls(box, name) { // a speaker button and a slider, the same in the list and in the panel
    const b = box.querySelector('.spk'), r = box.querySelector('input'); b.onclick = () => { b.blur(); this.levels.mute(name); this.paint(); this.change(); };
    if (r) { r.oninput = () => { this.levels.set(name, +r.value); this.paint(); this.change(); }; r.onpointerup = () => r.blur(); /* so that the arrow keys drive again */ }
  }
  slider() { return '<input type="range" min="0" max="200" step="5"><output></output>'; }
  row(p, mine) {
    const e = make(`<div class="row"><div class="top"><button class="pal"><b></b><span class="far"></span><i class="ping"></i></button>${mine ? '' : '<button class="spk"></button>'}</div>${mine ? '' : `${this.touch ? '' : `<div class="vol"><div><label>${this.slider()}</label></div></div>`}<div class="dm none"><i></i></div>`}</div>`), pal = e.querySelector('.pal');
    e.dataset.id = p.id; e.style.setProperty('--c', this.colors[p.id]); e.querySelector('b').textContent = p.name; if (mine) e.querySelector('.far').textContent = 'you'; else this.controls(e, p.name);
    if (this.touch) pal.onclick = () => { pal.blur(); this.show(true); }; else if (mine) pal.disabled = true; else { pal.setAttribute('aria-expanded', 'false'); pal.onclick = () => { pal.blur(); this.open(e.classList.contains('open') ? null : e); }; } return e;
  }
  open(row) { for (const e of this.rows.values()) { const on = e === row; e.classList.toggle('open', on); if (e.querySelector('.vol')) e.querySelector('.pal').setAttribute('aria-expanded', on); } }
  crew(players, me) { // the rows, in order; a row that is still right is kept, so an open slider stays under your finger
    const old = this.rows; this.rows = new Map(players.map((p) => { const k = `${p.id} ${p.name} ${p.id === me}`; return [k, old.get(k) || this.row(p, p.id === me)]; })); return [...this.rows.values()];
  }
  people(others) { // whose voices the panel shows: those in the lobby, or those driving
    const k = others.map((p) => `${p.id} ${p.name}`).join('|'); this.button.hidden = !others.length || !this.lobby; if (k !== this.key) {
      this.key = k; this.lined = new Map(others.map((p) => { const e = make(`<div class="line"><b></b><button class="spk"></button>${this.slider()}<div class="dm none"><i></i></div></div>`); e.dataset.id = p.id; e.style.setProperty('--c', this.colors[p.id]); e.querySelector('b').textContent = p.name; this.controls(e, p.name); return [p.name, e]; })); this.lines.replaceChildren(...this.lined.values());
    } if (this.lobby) for (const e of this.lined.values()) { const d = e.querySelector('.dm'); d.className = 'dm none'; delete d.dataset.pc; } /* no health to show before the drive */ if (!others.length) this.show(false); this.paint();
  }
  show(on, from) {
    on = !!on && this.lined.size > 0; if (on === !this.panel.hidden) return; this.panel.hidden = !on; this.button.setAttribute('aria-expanded', on); document.body.classList.toggle('voicing', on); this.panel.style.cssText = ''; if (!on) return;
    if (from) { const r = from.getBoundingClientRect(), w = this.panel.offsetWidth; this.panel.style.cssText = `left: ${Math.max(10, Math.min(r.left, innerWidth - w - 10))}px; ${r.top < innerHeight / 2 ? `top: ${r.bottom + 10}px` : `top: auto; bottom: ${innerHeight - r.top + 10}px`};`; } this.wake();
  }
  paint() {
    const put = (e, name) => { const b = e.querySelector('.spk'), r = e.querySelector('input'), v = this.levels.of(name); if (!b) return; e.classList.toggle('muted', !v); if (b.dataset.v !== String(v)) { b.dataset.v = v; b.innerHTML = speaker(v); b.title = `${v ? 'Mute' : 'Unmute'} ${name}`; b.setAttribute('aria-label', b.title); }
      if (r) { const word = v ? `${v}%` : 'Muted'; if (+r.value !== v) r.value = v; r.style.setProperty('--p', `${v / 2}%`); r.setAttribute('aria-label', `${name}'s volume`); r.setAttribute('aria-valuetext', word); e.querySelector('output').textContent = word; } };
    for (const e of this.rows.values()) put(e, e.querySelector('b').textContent); for (const [n, e] of this.lined) put(e, n);
  }
  of(id) { return [...this.rows.values(), ...this.lined.values()].filter((e) => e.dataset.id === String(id)); }
  hurt(r, tag) { // the thin line is a health bar: full when the car is fine, empty when it breaks down, red once the damage is past 60% like your own bar
    const pc = r.live ? 100 - Math.round((r.hurt || 0) * 100) : -1; // -1: not here yet, so no line
    for (const e of [...this.of(r.id), tag]) { const d = e?.querySelector('.dm'); if (!d || d.dataset.pc === String(pc)) continue; d.dataset.pc = pc; d.className = `dm${pc < 0 ? ' none' : pc < 40 ? ' bad' : ''}`; d.firstElementChild.style.width = `${Math.max(0, pc)}%`; }
  }
}
