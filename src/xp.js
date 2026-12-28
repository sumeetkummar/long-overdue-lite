// Driver XP, for driving clean. Kept in this browser, whatever name you play under, so it is there when you come back.
export const PER = 1000, KM = 50, LINE = 100, TRIP = 500, STOP = 50, KEY = 'long-overdue-xp'; // XP to the next level; for a clean kilometre; for a clean rough stretch; for reaching the end of a trip; for stopping at a view with friends
export class Driver {
  constructor(store) { this.store = store; this.xp = Math.max(0, parseInt(store?.get(KEY), 10) || 0); }
  get level() { return Math.floor(this.xp / PER) + 1; }
  get into() { return this.xp % PER; }
  // gives n XP; true when it takes you up a level
  add(n) { const was = this.level; this.xp += n; this.store?.set(KEY, String(this.xp)); return this.level > was; }
  get line() { return `Driver level ${this.level}, ${this.into} of ${PER} XP`; }
}
