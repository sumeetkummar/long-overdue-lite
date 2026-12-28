// The driving licence: how far you have driven, on which roads, and the badge that comes of it. Kept in this browser, like the XP,
// and shown to your friends on your card in the lobby.
export const KM_KEY = 'long-overdue-km', ROADS_KEY = 'long-overdue-roads';
export const BADGES = { learner: 'Learner', hauler: 'Long hauler', ghat: 'Ghat specialist', pass: 'Pass climber', highway: 'Highway regular', shortcut: 'Shortcut finder', valley: 'Valley regular' };
const ROAD = { gata: 'ghat', rohtang: 'pass', mumbai: 'highway', home: 'shortcut', valley: 'valley' }; // the badge your favourite road gives
export const LEARNER = 3, HAULER = 1000; // under this level you carry the L plate; past this many km you are a long hauler, whatever the road

export class Licence {
  constructor(store, driver) {
    Object.assign(this, { store, driver, unsaved: 0, journey: null }); // journey: the roads you have finished (journey.js), set by the game
    this.m = Math.max(0, +store?.get(KM_KEY) || 0); // metres
    try { this.roads = JSON.parse(store?.get(ROADS_KEY) || '{}') || {}; } catch { this.roads = {}; }
  }
  add(m, road) { // m metres driven on the map road (its trip, for the legs of a trip)
    if (!(m > 0) || m > 100) return; this.m += m; if (road) this.roads[road] = (this.roads[road] || 0) + m; this.unsaved += m;
    if (this.unsaved > 50) this.save();
  }
  save() { this.unsaved = 0; this.store?.set(KM_KEY, String(Math.round(this.m))); this.store?.set(ROADS_KEY, JSON.stringify(Object.fromEntries(Object.entries(this.roads).map(([k, v]) => [k, Math.round(v)])))); }
  get km() { return Math.floor(this.m / 1000); }
  get fav() { let best = '', most = 0; for (const [k, v] of Object.entries(this.roads)) if (v > most) { best = k; most = v; } return best; }
  get badge() {
    if (this.driver.level < LEARNER || this.km < 1) return 'learner'; if (this.km >= HAULER) return 'hauler';
    const f = this.fav, k = Object.keys(ROAD).find((r) => f.startsWith(r)); return k ? ROAD[k] : 'valley';
  }
  card() { return { lvl: this.driver.level, into: this.driver.into, km: this.km, badge: this.badge, ...this.journey?.card() }; } // what your friends see
}
