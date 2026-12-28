// Keeps the page quiet while you drive. A phone's browser checks its style rules again after every change to the page, even one that
// changes nothing, so the display writes only what is new; and what a rule needs to know about another part of the page ("is a tip
// showing?") is a class on the body, not a :has() that makes the browser search the whole page each time.
const was = new WeakMap(), old = (el) => { let o = was.get(el); if (!o) was.set(el, o = {}); return o; };
export const text = (el, v) => { v = String(v); if (el.textContent !== v) el.textContent = v; };
export const attr = (el, k, v) => { v = String(v); if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
export const cls = (el, v) => { if (el.className !== v) el.className = v; };
export const css = (el, k, v) => { const o = old(el); if (o[k] !== v) { o[k] = v; el.style[k] = v; } };
export const hide = (el, on) => { if (el.hidden !== on) el.hidden = on; };

// class on the body: what it says. The parts may be made later, so they are looked up when something changes
const FLAGS = {
  'f-tips': ['#tutor:not([hidden]), #tip:not([hidden])'], 'f-trip': ['#trip:not([hidden])'], 'f-gone': ['#title.gone'], 'f-lobby': ['#title.lobby:not(.gone)'],
  'f-mend': ['#hud #mend:not([hidden])'], 'f-pump': ['#hud #pump:not([hidden])'], 'f-sheet': ['#hud.alone #settings:not([hidden], [data-fit=desk])'],
  'f-setting': ['#hud.setting'], 'f-menu': ['#hud.menu'], 'f-over': ['#atlas.over:not([hidden])'],
};
const PARTS = new Set(['tutor', 'tip', 'trip', 'title', 'mend', 'pump', 'hud', 'settings', 'atlas']);
export function flags() {
  const body = document.body, title = document.querySelector('#title'); let away = 0;
  const say = () => {
    for (const k in FLAGS) body.classList.toggle(k, !!document.querySelector(FLAGS[k][0]));
    const gone = title.classList.contains('gone'); if (gone && !away) away = setTimeout(() => title.classList.add('away'), 1000); // faded out: the menu is not drawn at all until it comes back
    else if (!gone && away) { clearTimeout(away); away = 0; title.classList.remove('away'); }
  };
  new MutationObserver((list) => { for (const m of list) if (m.type === 'childList' ? [...m.addedNodes].some((n) => PARTS.has(n.id)) : PARTS.has(m.target.id)) { say(); return; } }).observe(body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class', 'data-fit'] }); say();
}
