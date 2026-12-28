// Fuel, on trips. How you drive decides how far a tank goes: a heavy foot at high revs drinks it, and so does a
// damaged truck. It is filled at the fuel stations; friends can share theirs, and when it runs dry the fuel van comes.
import { clamp } from './util.js';

export const SHARE = .1, KEEP = .1, VAN = [15, 40], RESCUE = .25; // one pour from a friend; what the one giving keeps at least; seconds the van takes alone and with friends; what it brings
export const ROUGH = .7; // off the road the truck drinks this much more
export const IDLE = .00011, ROLL = .000042, BURN = .00133, THIRST = .9; // tank per second ticking over; per metre driven; at full throttle per 1000 rpm; extra drink from a fully damaged engine
export class Tank {
  constructor() { this.fill(); }
  fill() { this.level = 1; this.use = 0; this.per = 0; this.ran = 0; }
  // dt: seconds; car: its pedal (load), revs and speed; hurt: damage 0..1. True at the moment it runs dry
  burn(dt, car, hurt = 0, rough = 0) { // rough: how much of the truck is off the tarmac, 0..1
    if (this.level <= 0 || !car.power) { this.use = 0; return false; }
    const r = car.rpm / 1000, sp = Math.abs(car.speed), rate = (IDLE + ROLL * sp + BURN * car.load ** 1.5 * r ** 1.25) * (1 + THIRST * hurt * hurt) * (1 + ROUGH * rough) * (car.C?.thirst ?? 1);
    this.level = Math.max(0, this.level - rate * dt); this.use = rate;
    if (sp > 3) this.per += (rate / sp * 1000 - this.per) * Math.min(1, dt / 4); // tank per km, smoothed over a few seconds
    return this.level === 0;
  }
  // how the driving looks right now, for the gauge: 'eco', '' or 'thirsty'
  get style() { return this.per && this.per < .075 ? 'eco' : this.per > .14 ? 'thirsty' : ''; }
  give(n = SHARE) { const k = Math.min(n, this.level - KEEP); if (k < n - 1e-6) return 0; this.level -= k; return k; }
  take(n) { this.level = clamp(this.level + n); }
}

// close enough for the nozzle to reach. u: along the road from the middle of the station, l: in from the road's edge. The pumps stand at u 7 either way, l 20 and 26.5 (src/trip.js); the repair shop starts at u 17
export const atPump = (u, l) => Math.abs(u) < 13 && l > 12 && l < 33;
