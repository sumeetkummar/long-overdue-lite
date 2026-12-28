// Moving the touch controls about: drag one to move it, tap it and use Smaller or Bigger for its size.
// Places are kept as shares of the screen in this browser, separately for a phone held sideways and upright.
import { clamp } from './util.js';
const KEY = 'washboard-layout', LEAST = .7, MOST = 1.6, STEP = .1;

export class Layout {
  constructor(hud, parts, done = () => {}) { // parts: { name: [element, label] }
    Object.assign(this, { hud, parts, done, on: false, pick: null }); try { this.all = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { this.all = {}; } if (typeof this.all !== 'object') this.all = {};
    const bar = this.bar = document.createElement('div'); bar.id = 'arrange'; bar.hidden = true; bar.innerHTML = '<b></b><div><button>Smaller</button><button>Bigger</button><button>Reset</button><button class="ok">Done</button></div>'; hud.append(bar);
    const [less, more, reset, ok] = bar.querySelectorAll('button'); less.onclick = () => this.size(-STEP); more.onclick = () => this.size(STEP); reset.onclick = () => { this.all[this.way] = {}; this.save(); this.apply(); }; ok.onclick = () => this.open(false);
    // while arranging, a touch moves a control and never reaches it
    let drag = null; const mine = (e) => this.on && !bar.contains(e.target), stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    hud.addEventListener('pointerdown', (e) => {
      if (!mine(e)) return; stop(e); if (drag) return; const name = Object.keys(parts).find((n) => parts[n][0].contains(e.target)); if (!name) return;
      this.choose(name); const p = this.at(name); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, px: p.x, py: p.y };
    }, true);
    addEventListener('pointermove', (e) => { if (!this.on || drag?.id !== e.pointerId) return; e.stopImmediatePropagation(); const p = this.at(this.pick); p.x = drag.px + (e.clientX - drag.x) / innerWidth; p.y = drag.py + (e.clientY - drag.y) / innerHeight; this.place(this.pick); }, true);
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (drag?.id !== e.pointerId) return; drag = null; if (this.on) this.save(); }, true);
    hud.addEventListener('click', (e) => { if (mine(e)) stop(e); }, true); addEventListener('resize', () => this.apply());
  }
  get way() { return innerWidth >= innerHeight ? 'wide' : 'tall'; }
  at(name) { const l = this.all[this.way] ||= {}, p = l[name] ||= {}; for (const [k, d] of [['x', 0], ['y', 0], ['s', 1]]) if (!Number.isFinite(p[k])) p[k] = d; return p; }
  place(name) { // and never off the edge of the screen
    const p = this.at(name), e = this.parts[name][0]; p.s = clamp(p.s, LEAST, MOST); const put = () => { e.style.translate = p.x || p.y ? `${(p.x * innerWidth).toFixed(1)}px ${(p.y * innerHeight).toFixed(1)}px` : ''; e.style.scale = p.s === 1 ? '' : p.s.toFixed(2); }; put();
    const r = e.getBoundingClientRect(); if (!r.width) return; const dx = r.left < 4 ? 4 - r.left : Math.min(0, innerWidth - 4 - r.right), dy = r.top < 4 ? 4 - r.top : Math.min(0, innerHeight - 4 - r.bottom); if (dx || dy) { p.x += dx / innerWidth; p.y += dy / innerHeight; put(); }
  }
  apply() { for (const n in this.parts) this.place(n); }
  size(d) { if (!this.pick) return; this.at(this.pick).s += d; this.place(this.pick); this.save(); }
  choose(name) { this.pick = name; for (const n in this.parts) this.parts[n][0].classList.toggle('picked', n === name); this.bar.firstElementChild.textContent = name ? this.parts[name][1] : 'Drag a control to move it'; const [a, b] = this.bar.querySelectorAll('button'); a.disabled = b.disabled = !name; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.all)); } catch { /* private window */ } }
  open(on) { if (this.on === on) return; this.on = on; this.bar.hidden = !on; this.hud.classList.toggle('arrange', on); this.choose(null); if (on) this.apply(); else { this.save(); this.done(); } }
}
