// The friends page: create a lobby or join one with a code, and write your name on your own driving licence.
// main.js talks to the co-op server; this only draws the page and says what the player pressed.
import { CARD, serial, stats } from './lobby.js';
import { fit } from './fit.js';
import { pick } from './names.js'; // lite: names are generated, and rolled again with the button on the line
const $ = (s) => document.querySelector(s);
const ICON = { Edit: 'M4 20l1-5L16 4l4 4L9 19z', Saved: 'M4 13l5 5L20 6', Roll: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4' };

export function door({ make, join, back, clear, save, licence, car }) {
  const title = $('#title'), page = $('#door'), ways = [$('#makeWay'), $('#codeForm')], code = $('#code'), name = $('#name'), line = $('#nameLine'), tag = $('#nameTag'), card = $('#mine .dl'), tiles = [...document.querySelectorAll('#tiles span')];
  let on = false, lit = 0, ask = false, saved = false, now = {};

  card.innerHTML = CARD; card.querySelector('.dl-name').replaceWith(line); // the lobby's card, with the name as a line to write on
  const typed = () => code.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4), who = () => name.value.trim();

  // one size for everything on the page, from the design: wide, a phone on its side, or upright
  const size = () => {
    if (on && /^(name|code)$/.test(document.activeElement?.id)) return; // a phone's keyboard makes the window shorter: keep the page as it was
    fit(page, { desk: [1440, 810, .6, 1.25], side: [800, 330, .7, 1.3], up: [390, 760, .7, 1.6] });
  };
  addEventListener('resize', size); for (const i of [name, code]) i.addEventListener('blur', () => setTimeout(size, 300));

  function paint(state = now) { // state: open (the server is there), busy (asking it), word (what it said), tried ('make' or 'join'), bad (no such code)
    now = state; const { open, busy, word, tried, bad } = now, c = typed(), n = who(), full = c.length === 4, C = car();
    ways.forEach((e, i) => e.classList.toggle('on', i === lit));
    for (const b of page.querySelectorAll('#make, #join')) b.disabled = !!busy || !open; code.disabled = !!busy;
    $('#make').textContent = busy && tried === 'make' ? 'Creating…' : 'Create a lobby'; $('#join').textContent = busy && tried === 'join' ? 'Joining…' : full ? `Join ${c}` : 'Join a friend';
    const say = (e, t, err) => { if (e.textContent !== t) e.textContent = t; e.classList.toggle('err', !!err); }, said = (k) => word && tried === k, off = !open && !word;
    say($('#makeText'), said('make') ? word : off ? 'Connecting to the lobbies…' : 'You get a code to send, and you pick the road', said('make') && !busy);
    say($('#doorText'), said('join') ? word : full ? 'Press Enter, or the button above' : 'Type the 4-character code they sent you', said('join') && !busy);
    tiles.forEach((t, i) => { t.textContent = c[i] || ''; t.className = [c[i] && 'full', bad && 'bad', !c[i] && i === c.length && document.activeElement === code && 'next'].filter(Boolean).join(' '); });
    code.toggleAttribute('aria-invalid', !!bad);
    // your licence
    card.style.setProperty('--c', C.color); card.querySelector('.dl-no').textContent = n ? `LO · ${String(serial(n)).padStart(4, '0')}` : 'LO'; card.querySelector('.dl-who').textContent = C.name; stats(card, licence.card());
    const img = card.querySelector('.dl-photo img'), src = `/menu/car-${C.id}.jpg`; if (img.getAttribute('src') !== src) { img.src = src; img.alt = `Your ${C.name.toLowerCase()}`; } img.hidden = false;
    line.classList.toggle('ask', ask); if (ask) name.setAttribute('aria-invalid', 'true'); else name.removeAttribute('aria-invalid');
    tag.className = 'roll'; tag.querySelector('b').textContent = 'New name'; tag.querySelector('path').setAttribute('d', ICON.Roll);
    say($('#mineText'), 'Your driver name. Friends see this card over your car'); $('#mineText').classList.toggle('ask', ask);
  }
  const light = (i) => { if (now.busy || lit === i) return; lit = i; paint(); };
  const named = () => { if (who()) return true; name.value = ''; ask = true; paint(); name.focus(); return false; }; // friends need to know who is who

  $('#make').onclick = () => { light(0); if (named()) make(); };
  $('#codeForm').onsubmit = (e) => { e.preventDefault(); if (now.busy || !now.open) return; light(1); const c = typed(); if (c.length < 4) { if (c) paint({ ...now, tried: 'join', word: 'The code has 4 letters and numbers' }); code.focus(); return; } if (!named()) return; code.blur(); join(c); };
  $('#undo').onclick = () => back();
  code.oninput = () => { code.value = typed(); lit = 1; clear(); paint({ ...now, bad: false, word: '' }); };
  code.onfocus = () => { lit = 1; paint(); code.setSelectionRange(4, 4); }; code.onblur = () => paint();
  tag.setAttribute('role', 'button'); tag.tabIndex = 0; tag.setAttribute('aria-label', 'Roll a new driver name');
  const roll = (e) => { e.preventDefault(); let v; do v = pick(); while (v === who()); name.value = v; save(v); paint(); };
  tag.addEventListener('click', roll); tag.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') roll(e); });
  name.oninput = () => { ask = false; saved = true; save(who()); paint(); }; name.onblur = () => { saved = false; paint(); };
  line.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); name.blur(); if (who() && typed().length === 4) $('#codeForm').requestSubmit(); } };
  ways.forEach((e, i) => e.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse' && (i || (!code.value && document.activeElement !== code))) light(i); }));
  $('#make').addEventListener('focus', () => light(0)); $('#join').addEventListener('focus', () => light(1));
  page.addEventListener('keydown', (e) => { if (e.code !== 'Escape') e.stopPropagation(); }); // letters, spaces and arrows are for typing here, not for the game
  addEventListener('keydown', (e) => { if (!on || e.code !== 'Escape' || e.repeat) return; e.preventDefault(); e.stopImmediatePropagation(); back(); }, true);

  return {
    show(yes, c = '') { // c: the code from an invite link
      on = yes; page.hidden = !yes; title.classList.toggle('door', yes); if (yes) title.classList.remove('menu'); saved = false; ask = !!c && !who(); code.value = c; lit = c ? 1 : 0; if (!yes) { document.activeElement?.closest?.('#door') && document.activeElement.blur(); return; } size();
    },
    retry() { if (on && !document.documentElement.classList.contains('touch')) code.focus(); }, // a wrong code: straight back to typing
    named, paint
  };
}
