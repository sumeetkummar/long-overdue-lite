// The journey: which roads you have finished, and so which are open. They open one by one, in this order.
// With friends, the team drives the earliest road somebody still needs, so nobody is taken past one. The co-op server (server/host.mjs) uses the same rules,
// so this file imports nothing. Kept in this browser, like the XP; load() and save() are the only places that touch the store.
export const ROUTE = ['valley', 'gata', 'rohtang', 'mumbai', 'home1'], SHORT = ['Valley', 'Gata', 'Rohtang', 'Lonavala', 'Mumbai'], KEY = 'long-overdue-journey', GUIDE = 200; // GUIDE: the XP for helping a friend finish a road
export const legOf = (id) => /^mumbai/.test(id) ? 'mumbai' : /^home/.test(id) ? 'home1' : id, stepOf = (id) => ROUTE.indexOf(legOf(id)); // every leg of a trip belongs to one road
export const legId = (road, n) => !(n > 1) ? road : road === 'mumbai' ? `mumbai${n}` : road === 'home1' ? `home${n}` : road; // the nth leg of a trip
const has = (done, i) => !!(done >> i & 1);
export const count = (c) => { let n = 0; for (let i = 0; i < (c?.of || 0); i++) if (has(c.done, i)) n++; return n; };
export const nextOf = (c) => { if (c) for (let i = 0; i < c.of; i++) if (!has(c.done, i)) return i; return -1; }; // the first road not finished; -1: none left, or an older game that does not say

// people: [{ card: { done, of }, skip }]; done has a bit for each road finished, of is how many roads the game has open. skip: they said to go ahead without them
export function team(people) {
  const all = people.filter((p) => p.card && !p.skip), at = all.map((p) => nextOf(p.card)).filter((i) => i >= 0), i = at.length ? Math.min(...at) : -1;
  const need = i < 0 ? [] : all.filter((p) => nextOf(p.card) === i);
  return { i, id: ROUTE[i] ?? null, need, start: legId(ROUTE[i], need.length ? Math.min(...need.map((p) => p.card.leg || 1)) : 1) };
}

const WHOLE = { gata: 5500, rohtang: 5500 }; // metres on a road, before roads had stamps, that count as having been to the top
export class Journey {
  constructor(store, { maps, free = false, driven = {} }) { // maps: the ids this build has; free: everything open (?tutor=0); driven: metres on each road so far
    this.store = store; this.free = free; this.of = ROUTE.filter((id) => maps.includes(id)).length; this.load(driven);
  }
  load(driven) {
    let k = null; try { k = JSON.parse(this.store?.get(KEY) || 'null'); } catch { /* start again */ }
    this.done = 0; this.kept = 0; this.guide = 0; this.legs = {}; // legs: how far into a trip you are, until it is finished
    if (k && typeof k === 'object') { this.done = k.done & 31; this.kept = k.kept & 31; this.guide = Math.max(0, k.guide | 0); for (const id of ['mumbai', 'home1']) if (k.legs?.[id] > 1) this.legs[id] = Math.min(id === 'mumbai' ? 5 : 2, k.legs[id] | 0); return; }
    if (this.store?.get('washboard-lap') !== '1') return; // someone new
    this.kept = (1 << this.of) - 1; this.done = 1; ROUTE.forEach((id, i) => { if (WHOLE[id] && driven[id] >= WHOLE[id]) this.done |= 1 << i; }); this.save(); // from before the roads opened one by one: what was open stays open
  }
  save() { this.store?.set(KEY, JSON.stringify({ done: this.done, kept: this.kept, guide: this.guide, legs: this.legs })); }
  has(id) { return has(this.done, stepOf(id)); }
  open(id) { const i = stepOf(id); return this.free || i === 0 || (i > 0 && (has(this.done, i) || has(this.kept, i) || has(this.done, i - 1))); }
  get next() { return ROUTE[nextOf(this)] ?? null; }
  finish(id) { if (this.has(id) || !this.open(id)) return false; this.done |= 1 << stepOf(id); delete this.legs[legOf(id)]; this.save(); return true; } // true the first time
  reach(id, n) { const road = legOf(id); if (n > (this.legs[road] || 1) && !this.has(id) && this.open(id)) { this.legs[road] = n; this.save(); } } // on to the next leg: the trip goes on from here next time
  from(id) { return legId(id, this.legs[id]); }
  helped() { this.guide++; this.save(); }
  card() { return { done: this.done, of: this.of, leg: this.legs[this.next] || 1 }; }
}
