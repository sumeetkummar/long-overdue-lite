// The main menu: the tyre-track logo, a short list (one item lit at a time) and the maps as a stack of polaroids.
// The old title elements stay where they were for the co-op lobby; this only dresses the first screen.
// Picking a map reloads the page, so dragging the stack (desktop) or swiping it (phone) only brings a polaroid to the front;
// a click on it, or Drive, loads that map, and Drive then starts on its own after the reload.
import { Atlas, ORDER, SOMEDAY } from './atlas.js';
import { ROADS_KEY } from './licence.js';
import { HAND } from './tutor.js';
const $ = (s) => document.querySelector(s);
const GO = 'lo-drive';

export function menu({ guides, prep, drive, friends, settings, shut, coop, cars, current, store, photos, licence, touch }) {
  const title = $('#title'), nav = $('#menu'), maps = $('#maps'), rows = [...nav.querySelectorAll('.row')];
  let sel = 0, front = -1, ready = false, hold = null, dragged = false, back = 0, count = 0, tock = 0;

  // which screen: the menu, or the old layout for the lobby and the code door
  const mode = () => { const lob = title.classList.contains('lobby'); title.classList.toggle('menu', !lob && !title.classList.contains('door')); if (lob !== inLobby) { inLobby = lob; front = -1; queueMicrotask(lay); } }; // in the lobby the same polaroids show the host's pick
  let inLobby = false;
  new MutationObserver(mode).observe(title, { attributes: true, attributeFilter: ['class'] }); mode();

  // one size for everything, from the design's 1440 x 810
  const size = () => { const w = innerWidth, h = innerHeight; title.style.setProperty('--u', Math.max(.42, Math.min(w / 1440, h / 810, 1.25)).toFixed(3)); };
  addEventListener('resize', size); size();

  // the polaroids: a photo on each map button, its name in bold
  const cards = () => [...maps.children].filter((b) => b.tagName === 'BUTTON');
  for (const b of cards()) {
    if (b.querySelector('img')) continue; const img = new Image(); img.src = `/menu/${b.dataset.id}.jpg`; img.alt = ''; img.decoding = 'async'; img.draggable = false;
    const name = document.createElement('b'); for (const n of [...b.childNodes]) if (n.nodeType === 3) name.append(n); b.prepend(img, name);
  }
  const lock = (b) => b.classList.contains('locked');
  const mine = () => Math.max(0, cards().findIndex((b) => b.getAttribute('aria-pressed') === 'true'));

  // the polaroids: one big in front; drag or swipe the stack to bring the next or the one before forward.
  function lay() { // the maps in a line, no loop: the ones before the front card peek out low on the left, the ones after stack up to the right
    if (inLobby && !hold && front === mine()) front = -1; /* the lobby took the swipe: follow its pick again */ const all = cards(), f = front < 0 ? mine() : front; if (all[f] && title.dataset.front !== all[f].dataset.id) title.dataset.front = all[f].dataset.id; /* phones: the picture behind (main.js) */
    all.forEach((b, j) => {
      const d = j - f, on = d === 0;
      const [x, y, r] = on ? [0, 74, -4] : d < 0 ? [-44 + (d + 1) * 38, 150 - (d + 1) * 16, -3 + (d + 1) * 3] : [206 + (d - 1) * 46, 104 - (d - 1) * 33, -7 + (d - 1) * 5.3];
      b.classList.toggle('front', on); b.classList.toggle('big', on);
      b.style.setProperty('--x', x); b.style.setProperty('--y', y); b.style.setProperty('--r', r + 'deg'); b.style.setProperty('--s', 1); b.style.zIndex = on ? 20 : 10 - Math.abs(d);
      const note = b.querySelector('small'); b.dataset.note = inLobby ? note?.textContent || (coop.waiting?.[0]?.you ? 'you pick the road' : 'the host picks the road') : note?.textContent || (j === mine() ? 'picked for this drive' : 'press Drive to go here');
    });
    subs();
  }

  // a book page turning as a card comes forward (public/sfx/swipe.mp3), its pitch nudged a hair each time so no two sound quite alike.
  // Browsers allow sound only after the first click or key, so the sounds load then.
  let ac = null, takes = [], last = -1;
  const wake = () => {
    try { ac = ac || new AudioContext(); if (ac.state !== 'running') ac.resume(); } catch { ac = null; return; }
    if (!takes.length) Promise.all(['swipe'].map((n) => fetch(`/sfx/${n}.mp3`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b)))).then((l) => { takes = l; }).catch(() => {});
  };
  addEventListener('pointerdown', wake, { capture: true, once: true }); addEventListener('keydown', wake, { capture: true, once: true });
  function flick(dir = 1) { // dir 1: the next card, from the right; -1: back, from the left
    if (!ac || ac.state !== 'running' || !takes.length || globalThis.game?.sound?.on === false) return;
    let i = Math.floor(Math.random() * takes.length); if (takes.length > 1 && i === last) i = (i + 1) % takes.length; last = i;
    const src = ac.createBufferSource(), pan = ac.createStereoPanner(), g = ac.createGain(); src.buffer = takes[i];
    src.playbackRate.value = (dir > 0 ? 1.02 : .99) * (.98 + Math.random() * .05); pan.pan.value = dir * .3; g.gain.value = .8;
    src.connect(g).connect(pan).connect(ac.destination); src.start();
  }

  // the line under the lit item
  function subs() {
    if (count) { rows.find((r) => r.dataset.act === 'drive').querySelector('.sub').textContent = touch ? 'Tap again to cancel' : 'Press again to cancel'; return; }
    const all = cards(), f = all[front < 0 ? mine() : front], here = all[mine()], car = cars();
    const open = ORDER.filter((id) => !SOMEDAY.includes(id) && all.some((b) => b.dataset.id === id && !lock(b))).length;
    const say = {
      drive: f && f !== here ? (lock(f) ? `${name(f)} is locked · ${f.dataset.note || 'not open yet'}` : `${name(f)} · ${car}`) : `${here ? name(here) : ''} · ${car}`,
      friends: coop.open ? 'Up to 4 friends · share a code' : 'Friends can\u2019t connect right now',
      diary: `${ORDER.length} roads · ${photos.list.length ? `${photos.list.length} photo${photos.list.length === 1 ? '' : 's'}` : `${open} open`}`,
      settings: 'Graphics, driving, controls, sound'
    };
    for (const r of rows) r.querySelector('.sub').textContent = say[r.dataset.act] || '';
    rows.find((r) => r.dataset.act === 'friends')?.querySelector('button').toggleAttribute('aria-disabled', !coop.open);
  }
  const name = (b) => b.querySelector('b')?.textContent || b.dataset.id;

  // the diary, with the road atlas and the photos: Diary opens it, and "Drive this road" there does what picking the polaroid and pressing Drive does here
  const atlas = new Atlas(title, { flick, photos, touch, me: () => ({ name: $('#name').value.trim(), km: licence.km, guides: guides() }), call(name) { const i = $('#name'); i.value = name; store.set('washboard-name', name.trim()); i.dispatchEvent(new Event('input', { bubbles: true })); },
    roads() { const all = cards(), now = all[mine()]?.dataset.id; let been = {}; try { been = JSON.parse(store.get(ROADS_KEY) || '{}') || {}; } catch { /* nothing driven yet */ } return Object.fromEntries(ORDER.map((id) => { const b = all.find((c) => c.dataset.id === id); return [id, { locked: !b || lock(b), how: b?.querySelector('small')?.textContent, from: ORDER[ORDER.indexOf(id) - 1], here: id === now, driven: been[id] > 200 }]; })); },
    drive(id) { const j = cards().findIndex((b) => b.dataset.id === id); if (!ready || j < 0 || lock(cards()[j])) return; atlas.open(false); front = j; dragged = false; lay(); act('drive'); } });

  function light(i) { if (count) return; sel = Math.max(0, Math.min(rows.length - 1, i)); rows.forEach((r, j) => r.classList.toggle('on', j === sel)); subs(); }

  // Drive counts 3, 2, 1 and then goes; pressing it again, Esc or anything else on the menu calls it off
  const driveRow = rows.find((r) => r.dataset.act === 'drive'), driveBtn = driveRow.querySelector('button'), word = driveBtn.textContent;
  const onMenu = () => title.classList.contains('menu') && !title.classList.contains('gone');
  function halt() { if (!count) return; clearTimeout(tock); count = 0; driveRow.classList.remove('count'); driveBtn.textContent = word; driveBtn.removeAttribute('aria-label'); driveBtn.style.minWidth = ''; subs(); }
  function go() { // the road in front: a reload if it is another one, then Drive on its own
    const all = cards(), f = all[front < 0 ? mine() : front];
    if (f && f !== all[mine()]) { store.set(GO, '1', sessionStorage); f.click(); return; } drive();
  }
  function launch() {
    if (count) { halt(); return; } if (!ready || !onMenu()) return;
    const all = cards(), f = all[front < 0 ? mine() : front]; if (f && f !== all[mine()] && lock(f)) { front = -1; lay(); return; }
    light(rows.indexOf(driveRow)); driveBtn.style.minWidth = `${driveBtn.offsetWidth}px`; prep(!f || f === all[mine()]); count = 3; driveRow.classList.add('count');
    const show = () => { const n = document.createElement('span'); n.textContent = count; driveBtn.replaceChildren(n); driveBtn.setAttribute('aria-label', `Starting in ${count}. Press again to cancel`); subs();
      tock = setTimeout(() => { if (!onMenu()) { halt(); return; } if (count > 1) { count -= 1; show(); } else { halt(); go(); } }, 1000); };
    show();
  }

  function act(what) {
    if (what !== 'drive') halt();
    if (what !== 'settings') shut(); // the settings sheet, if it is open
    if (what === 'drive') {
      launch();
    } else if (what === 'friends') { if (coop.open && ready) friends(); }
    else if (what === 'diary') atlas.open(true);
    else if (what === 'settings') settings();
  }

  rows.forEach((r, i) => {
    const b = r.querySelector('button');
    r.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') light(i); });
    b.addEventListener('focus', () => light(i));
    b.addEventListener('click', () => { if (r.dataset.act !== 'drive') halt(); light(i); act(r.dataset.act); b.blur(); });
  });
  nav.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); rows[sel + (e.code === 'ArrowDown' ? 1 : -1)]?.querySelector('button').focus(); }
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); flip(e.code === 'ArrowRight' ? 1 : -1); }
  });

  // drag the stack sideways with the mouse, or swipe it on a phone: left brings the next card forward, right brings back the one before.
  // A long drag keeps flicking through, one card every STEP pixels, and stops at the first and last map; the front card follows the hand a little while held.
  const STEP = 150, GAP = 300; // pixels of drag per card, and the shortest time between two flicks (ms)
  let calm = 0; const slide = () => { calm = performance.now() + 450; }; // a photo is on its way: the world behind waits until it has landed (main.js)
  const flip = (d) => { const j = (front < 0 ? mine() : front) + d; if (j >= 0 && j < cards().length) to(j); }; // at either end it stops: no loop
  const to = (j) => { const f = front < 0 ? mine() : front; if (j === f || j < 0) return; halt(); front = j; slide(); lay(); flick(j < f ? -1 : 1); settle(); };
  // in the lobby a swipe picks the road for everyone, so only the host can. A road the team cannot drive yet slides back, and the plan says why.
  const leads = () => inLobby && !title.classList.contains('gone') && !!coop.waiting?.[0]?.you && !maps.hidden;
  const settle = () => { clearTimeout(back); if (inLobby) back = setTimeout(() => { if (inLobby && !hold && front >= 0) { front = -1; lay(); } }, 1200); };
  // once there is a second road to pick, a hand swipes over the photos to show that they move: a few times each visit, until you have moved them yourself
  const SWIPED = 'lo-swiped', hand = Object.assign(document.createElement('div'), { className: 'hand', innerHTML: HAND, hidden: true }); hand.dataset.g = 'swipe'; hand.setAttribute('aria-hidden', 'true'); title.append(hand);
  let left = 8.4; const learned = () => { hand.hidden = true; left = 0; clearInterval(shows); store.set(SWIPED, '1'); }, shows = setInterval(() => {
    if (store.get(SWIPED) === '1') { hand.hidden = true; clearInterval(shows); return; }
    const big = maps.querySelector('.big'), on = left > 0 && ready && big && (title.classList.contains('menu') || leads()) && !title.classList.contains('gone') && !document.querySelector('#opening') && cards().filter((b) => !lock(b)).length > 1; hand.hidden = !on; if (!on) return;
    left -= .3; const r = big.getBoundingClientRect(); hand.style.left = `${r.left + r.width * .55}px`; hand.style.top = `${r.top + r.height * .5}px`; hand.style.setProperty('--r', `${r.width * .3}px`);
  }, 300);
  const inside = (e) => { const r = maps.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
  addEventListener('pointerdown', (e) => { // on the window, as locked maps are disabled buttons that get no pointer events of their own
    if (e.button || atlas.on || !(title.classList.contains('menu') || leads()) || title.classList.contains('gone') || !inside(e)) return;
    hold = { id: e.pointerId, x: e.clientX, from: e.clientX }; dragged = false; if (inLobby) return; /* a tap there still reaches the photo */ maps.classList.add('held'); try { maps.setPointerCapture(e.pointerId); } catch { /* fine without */ }
  }, true);
  addEventListener('pointermove', (e) => {
    if (!hold || e.pointerId !== hold.id) return; const dx = e.clientX - hold.from;
    if (Math.abs(e.clientX - hold.x) > 10) { if (!dragged && inLobby) { maps.classList.add('held'); try { maps.setPointerCapture(e.pointerId); } catch { /* fine without */ } } dragged = true; learned(); } if (dragged) slide();
    if (Math.abs(dx) >= STEP && performance.now() - (hold.t || 0) > GAP) { flip(dx < 0 ? 1 : -1); hold.from = e.clientX; hold.t = performance.now(); hold.turned = true; } // flick, and start counting again from here
    maps.style.setProperty('--dx', Math.max(-1, Math.min(1, (e.clientX - hold.from) / STEP)).toFixed(3));
  }, true);
  const let_go = (e) => {
    if (!hold || e.pointerId !== hold.id) return; const { from, turned } = hold, dx = e.clientX - from; hold = null; maps.classList.remove('held'); maps.style.setProperty('--dx', 0); if (dragged) slide();
    if (!inLobby || !dragged) return; if (e.type === 'pointerup' && !turned && Math.abs(dx) > 30) flip(dx < 0 ? 1 : -1); // a short flick is enough
    const b = cards()[front]; if (b && front !== mine() && e.type === 'pointerup' && leads()) { dragged = false; b.click(); dragged = true; } settle(); lay();
  };
  addEventListener('pointerup', let_go, true); addEventListener('pointercancel', let_go, true);
  maps.addEventListener('pointerleave', () => { maps.style.setProperty('--px', 0); maps.style.setProperty('--py', 0); });
  maps.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = maps.getBoundingClientRect(); maps.style.setProperty('--px', ((e.clientX - r.left) / r.width - .5).toFixed(3)); maps.style.setProperty('--py', ((e.clientY - r.top) / r.height - .5).toFixed(3)); }); // the stack leans a little towards the hand
  maps.addEventListener('focusin', (e) => { const j = cards().indexOf(e.target); if (j >= 0) to(j); });
  maps.addEventListener('click', (e) => { // after a drag, no click; a click on a card behind brings it forward; a click on the one in front loads it
    if (!title.classList.contains('menu') && !inLobby) return; const b = e.target.closest('#maps > button');
    if (dragged) { dragged = false; e.preventDefault(); e.stopImmediatePropagation(); return; } if (inLobby) return;
    if (b && !b.classList.contains('big')) { e.preventDefault(); e.stopImmediatePropagation(); to(cards().indexOf(b)); }
  }, true);

  // Esc opens the settings from the menu
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && title.classList.contains('menu') && !title.classList.contains('gone') && !e.repeat) { e.preventDefault(); if (count) halt(); else settings(); } });

  new MutationObserver(lay).observe(maps, { subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'class'], characterData: true, childList: true });
  setInterval(subs, 2000); // the co-op server comes and goes
  light(0); lay(); photos.ready.then(subs);

  return {
    ready() { ready = true; nav.classList.add('ready'); if (store.get(GO, sessionStorage)) { store.set(GO, '', sessionStorage); if (current()) drive(); } },
    refresh: lay, atlas, launch, counting: () => count > 0, moving: () => performance.now() < calm
  };
}
