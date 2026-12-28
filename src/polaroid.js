// A polaroid in the hand: the photo, two lines you can write over, and what to do with it next to it. The camera and the diary both use it.
import { fresh, TITLE, WORDS } from './photos.js';
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const ICON = { quote: svg('M20.5 11a8.7 8.7 0 1 0-2.5 6.5M20.5 4.5V11H14M8 14c1.3-.6 1.8-1.7 1.8-3.2H8.2M13 14c1.3-.6 1.8-1.7 1.8-3.2h-1.6'), drop: svg('M6 6l12 12M18 6L6 18'), diary: svg('M6 3.5h12.5v17H6zM9.5 3.5v17M3.8 8H7M3.8 12H7M3.8 16H7M12 12l1.7 1.7 2.8-3.2'), done: svg('M5 12.5l4.7 4.7L19.5 7'), save: svg('M12 4v11M7 11l5 5 5-5M5 20h14'), tear: svg('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13') };

export class Polaroid {
  constructor(box, { acts, main, used }) { // acts: [[label, icon, what it does], ...] under the main button; main: [label, icon, what it does]. The labels are for the hover hint and screen readers: the buttons show the icon; used: () => lines that are taken already
    this.used = used; this.t = this.q = ''; const e = this.el = document.createElement('div'); e.className = 'print'; e.hidden = true;
    e.innerHTML = `<div class="paper"><i class="tape"></i><div class="shot"><img alt="Your photo" draggable="false"></div><label><input class="pt" maxlength="${TITLE}" aria-label="Title" autocomplete="off" spellcheck="false" enterkeyhint="done">${svg('M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4')}</label><textarea class="pq" maxlength="${WORDS}" rows="2" aria-label="Words under the photo" spellcheck="false" enterkeyhint="done"></textarea></div><div class="does"></div>`;
    this.img = e.querySelector('img'); this.title = e.querySelector('.pt'); this.words = e.querySelector('.pq'); const does = e.querySelector('.does');
    const add = (label, icon, f, cls = '') => { const b = document.createElement('button'); b.innerHTML = icon; b.title = label; b.setAttribute('aria-label', label); b.className = cls; b.onclick = () => { b.blur(); if (!this.el.hidden) f(b); }; does.append(b); return b; };
    this.done = add(...main, 'main'); add('Another quote', ICON.quote, () => { this.q = this.words.value = fresh([...used(), this.q]); this.wrote?.(); }); for (const a of acts) add(...a);
    this.title.oninput = () => { this.t = this.title.value; this.wrote?.(); }; this.words.oninput = () => { const v = this.words.value.replace(/\s*\n\s*/g, ' '); if (v !== this.words.value) this.words.value = v; this.q = v; this.wrote?.(); };
    for (const i of [this.title, this.words]) i.addEventListener('focus', () => i.select());
    box.append(e);
  }
  get on() { return !this.el.hidden; }
  get typing() { return this.el.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName); }
  show(src, t, q, develop) { this.img.src = src; this.t = this.title.value = t; this.q = this.words.value = q; this.el.hidden = false; this.el.classList.toggle('new', !!develop); if (develop) { this.el.classList.remove('new'); void this.el.offsetWidth; this.el.classList.add('new'); } }
  hide() { if (this.typing) document.activeElement.blur(); this.el.hidden = true; }
  key(e, back) { // Enter finishes a line, then the photo; Escape goes back. True when it was one of those
    if (e.isComposing) return true; if (/Enter$/.test(e.code)) { if (e.target.closest?.('.does button')) return true; e.preventDefault(); if (e.repeat) return true; if (this.typing) document.activeElement.blur(); else this.done.click(); return true; }
    if (e.code === 'Escape') { e.preventDefault(); if (e.repeat) return true; if (this.typing) document.activeElement.blur(); else back(); return true; } return false;
  }
}

export async function picture(p) { // the whole polaroid as one picture, to keep or to send
  const W = 1000, B = 56, cv = Object.assign(document.createElement('canvas'), { width: W, height: 1216 }), g = cv.getContext('2d'), im = await createImageBitmap(p.blob); await document.fonts.load('700 60px Caveat');
  g.fillStyle = '#fdfbf5'; g.fillRect(0, 0, W, cv.height); g.drawImage(im, B, B, W - 2 * B, W - 2 * B); g.textBaseline = 'alphabetic';
  g.font = '700 92px Caveat'; g.fillStyle = '#b3261e'; g.fillText(p.t, B, 1044, W - 2 * B); g.font = '700 56px Caveat'; g.fillStyle = '#4a4030';
  let line = '', y = p.t ? 1112 : 1040; for (const w of p.q.split(' ')) { if (line && g.measureText(`${line} ${w}`).width > W - 2 * B) { g.fillText(line, B, y, W - 2 * B); y += 58; line = w; } else line = line ? `${line} ${w}` : w; } g.fillText(line, B, y, W - 2 * B);
  return new Promise((ok) => cv.toBlob(ok, 'image/jpeg', .92));
}
export async function give(p, touch) { // a phone opens its own share sheet; a computer downloads the file
  const blob = await picture(p), name = `long-overdue-${p.t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'photo'}.jpg`, file = new File([blob], name, { type: 'image/jpeg' });
  if (touch && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
