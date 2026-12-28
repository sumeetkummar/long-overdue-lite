// The player's photos, kept in this browser (IndexedDB) like the name and the XP: the picture, its two lines, the road and the place on it.
// They stay on this device. In a private window, where nothing can be kept, they last until the page is closed.
export const QUOTES = ['The long way was the right way.', 'We said someday. This was it.', 'Lost the signal. Found the view.', 'Next time, same road.', 'Chai first, then the climb.', 'Five years late. Right on time.', 'Nobody asked for the shortcut.', 'The road was bad. The day was not.',
  'Wet socks. No regrets.', 'Slow is a speed too.', 'Are we there yet? Hope not.', 'Pick a line and trust it.', 'Mud on the doors, sun on the road.', 'One more bend, we said.', 'The map did not mention this.', 'Windows down, volume up.',
  'We stopped for a minute. We stayed an hour.', 'Some plans just need a full tank.', 'The group chat finally went outside.', 'Bad signal, good company.', 'Turn back? Not today.', 'Every pothole has a story.', 'Worth every rattle.', 'The hills waited for us.']; // our own lines
export const TITLE = 20, WORDS = 60; // the most letters on each line
export const fresh = (used = []) => { const left = QUOTES.filter((q) => !used.includes(q)), l = left.length ? left : QUOTES.filter((q) => q !== used.at(-1)); return l[Math.floor(Math.random() * l.length)]; }; // a line you have not used yet, while there are any

const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export class Photos {
  constructor(change = () => {}) {
    Object.assign(this, { list: [], urls: new Map(), change, db: null, kept: true }); // list: oldest first
    this.ready = this.load();
  }
  async load() {
    await null; // whoever made this is still being set up
    try {
      const r = indexedDB.open('long-overdue', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' }); this.db = await ask(r);
      const old = await ask(this.store('readonly').getAll()); this.list = [...old, ...this.list].sort((a, b) => a.id - b.id);
    } catch { this.db = null; this.kept = false; }
    this.change();
  }
  store(mode = 'readwrite') { return this.db.transaction('photos', mode).objectStore('photos'); }
  save(p) { // resolves once it is really on the disk, or says why not
    if (!this.db) return Promise.resolve(false); const s = this.store(), t = s.transaction; s.put(p);
    return new Promise((ok, no) => { t.oncomplete = () => ok(true); t.onabort = t.onerror = () => no(t.error); });
  }
  // { blob, road, u, t, q, view }: u is how far along the road, 0 to 1. Gives the photo, or null when the device has no room left
  async add(o) {
    await this.ready; const p = { ...o, id: Math.max(Date.now(), (this.list.at(-1)?.id || 0) + 1) };
    try { await this.save(p); } catch { return null; }
    this.list.push(p); if (this.list.length === 1 && !/Firefox/.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {}); /* ask the browser not to clear them by itself; Firefox would put up a question */ this.change(); return p;
  }
  edit(id, o) { const p = this.list.find((x) => x.id === id); if (!p) return; Object.assign(p, o); this.save(p).catch(() => {}); }
  remove(id) {
    const i = this.list.findIndex((x) => x.id === id); if (i < 0) return; this.list.splice(i, 1); if (this.db) try { this.store().delete(id); } catch { /* gone from the page all the same */ }
    const u = this.urls.get(id); if (u) { URL.revokeObjectURL(u); this.urls.delete(id); } this.change();
  }
  of(road) { return this.list.filter((p) => p.road === road); }
  get(id) { return this.list.find((p) => p.id === id); }
  url(p) { let u = this.urls.get(p.id); if (!u) this.urls.set(p.id, u = URL.createObjectURL(p.blob)); return u; }
}
