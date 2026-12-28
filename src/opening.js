// The opening: a black screen with the logo while the game loads (index.html draws it before any script runs), then the logo bangs onto the main menu.
// The black stays until the menu's picture is running evenly, so the stutter of loading is never seen.
const el = document.querySelector('#opening'), logo = el?.querySelector('h1'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, HOLD = 1000, FLY = 340, LONGEST = 25000; // HOLD: how long the logo stands alone; LONGEST: then show what there is
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), shut = (e) => { e.stopImmediatePropagation(); if (e.code === 'Enter' || e.code === 'Space') e.preventDefault(); };
let on = !!el, shown = null; if (on) { addEventListener('keydown', shut, true); shown = Promise.all(logo.getAnimations().map((a) => a.finished)).catch(() => {}).then(() => wait(HOLD)); wait(LONGEST).then(() => lift()); }

const even = () => new Promise((done) => { let last = 0, good = 0; const t0 = performance.now(), tick = (t) => { good = last && t - last < 45 ? good + 1 : 0; last = t; if (good > 7 || t - t0 > 1800) done(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); // a few frames in a row without a gap
export async function lift(bang) { // bang: called when the logo lands. Without it (a lobby, a drive, an error) the black only fades
  if (!on) return; if (bang) { await shown; await even(); } if (!on) return; on = false; removeEventListener('keydown', shut, true);
  const real = document.querySelector('#title.menu:not(.gone, .lobby) #brand h1'); 
  if (!bang || !real || calm) { el.classList.add('off'); await wait(500); el.remove(); return; }
  const a = logo.getBoundingClientRect(), b = real.getBoundingClientRect(), brand = real.parentElement; brand.style.visibility = 'hidden'; el.classList.add('fly');
  const k = b.width / a.width, to = `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${k})`; logo.style.transformOrigin = '0 0';
  await logo.animate([{ transform: 'none' }, { transform: `translate(${(a.width - a.width * 1.12) / 2}px, ${(a.height - a.height * 1.12) / 2}px) scale(1.12)`, offset: .38, easing: 'cubic-bezier(.7, 0, .95, .5)' }, { transform: to }], { duration: FLY + 130, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}); // up a little, then down hard
  brand.style.visibility = ''; el.remove(); bang();
  real.animate([{ transform: 'scale(.93)' }, { transform: 'scale(1.025)', offset: .4 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  real.querySelectorAll('.word').forEach((w, i) => { const r = (d) => `rotate(${i ? d : -d}deg)`; w.animate([{ transform: r(0) }, { transform: r(4), offset: .3 }, { transform: r(1.2), offset: .6 }, { transform: r(2) }], { duration: 420, easing: 'ease-out' }); }); // the blow knocks the two words apart; they stay as style.css has them
}
