// Damage and repairs: knocks and bottomed-out springs wear the truck down; at 100% it stops until it is mended.
// Nothing mends itself: it takes ten good turns of the wrench, and friends who help can do some of them.
// Before that, from 25%, a stopped driver can mend tyres alone: one for every 25% of damage, two good turns each.
import { clamp } from './util.js';

export const NUTS = 2, TYRES = [['Front left', 0], ['Rear left', 2], ['Rear right', 3], ['Front right', 1]]; // good turns for one tyre; names and wheel numbers, in the order you walk round the truck
export const TURNS = 10, REACH = 18; // good turns of the wrench for a whole repair; metres a friend can help from
export const LOSS = [.65, .45]; // engine power left just past that point, and just before it dies
export const WEAK = .75; // from here the engine is down on power and misses a beat now and then
// how bad it looks from outside: 1 a wisp of smoke, 2 one headlight and one bumper light out, 3 the roof and bumper lights out too, the last headlight flickering, thick smoke
export const stage = (hurt) => hurt >= .85 ? 3 : hurt >= WEAK ? 2 : hurt > .6 ? 1 : 0;
export class Wear {
  constructor() { this.reset(); }
  reset() { this.burst = -1; this.popped = false; this.due = 0; this.hurt = this.done = this.nuts = this.next = 0; this.broken = false; this.hit = 0; this.calm = 1; this.cool = 0; this.beat = 2; }
  // knock: sudden change of speed since the last frame, m/s; thump: how hard the springs bottomed out. True when this one breaks it
  feel(dt, knock, thump, jumps) {
    if (jumps !== this.jumps) { this.jumps = jumps; this.calm = 1; } if ((this.calm -= dt) > 0) { this.hit = 0; return false; } // just put down on the road
    this.cool -= dt; let more = 0; if (knock > .05) { this.hit += knock; this.wait = .12; } else if (this.hit && (this.wait -= dt) < 0) { more = Math.max(0, this.hit - 1.5) * this.hit * .0035; this.hit = 0; } // one crash is several frames long, and twice the speed hurts four times as much
    if (thump > 2.2 && this.cool < 0) { this.cool = .35; more += Math.min(.08, (thump - 2.2) * .025); }
    if (this.broken || !more) return false; const was = this.hurt; this.hurt = clamp(this.hurt + more); if (was < .75 && this.hurt >= .75 && this.burst < 0 && !this.due && Math.random() < .5) this.due = 150 + Math.random() * 450; /* past 75%, an even chance that a weakened tyre gives way: not on the knock, but somewhere in the next few hundred metres */ if (this.hurt < 1) return false; this.broken = true; this.done = 0; return true;
  }
  get power() { return this.broken ? 0 : this.hurt < WEAK ? 1 : LOSS[0] - (LOSS[0] - LOSS[1]) * clamp((this.hurt - WEAK) / (1 - WEAK)); } // a tired engine before a dead one
  cough(dt, rnd = Math.random) { if (this.broken || this.hurt < WEAK) return false; if ((this.beat -= dt) < 0) this.beat = 1.6 + rnd() * 3 * (1.2 - this.hurt) * 2; return this.beat < .16; } // true for the moment the engine cuts out
  roll(dt, speed) { if (this.due <= 0 || this.burst >= 0 || this.broken || Math.abs(speed) < 4) return; if ((this.due -= Math.abs(speed) * dt) > 0) return; this.due = 0; this.burst = Math.random() * 4 | 0; this.popped = true; } // counts down only while you drive
  get tyres() { return this.broken ? 0 : Math.max(this.burst >= 0 ? 1 : 0, Math.min(3, Math.floor((this.hurt + .005) * 4))); } // tyres that need work: 1 from 25%, 2 from 50%, 3 from 75%
  nut() { // a good turn on a tyre; true when that tyre is done. The last tyre takes all that is left
    const n = this.tyres; if (!n || ++this.nuts < NUTS) return false; this.nuts = 0; this.next = (this.next + 1) % 4; this.hurt = n > 1 ? this.hurt * (1 - 1 / n) : 0; if (this.hurt < .75) this.burst = -1, this.due = 0; /* a mended tyre takes the burst one, or the weak one, with it */ return true;
  }
  turn() { if (this.broken) this.done = clamp(this.done + 1 / TURNS); }
  mend() { if (!this.broken || this.done < .999) return false; this.reset(); return true; }
}

// The tap game: the wrench goes round the bolt, tap while it is on the orange part
export class Wrench {
  constructor(rnd = Math.random) { this.rnd = rnd; this.reset(); }
  reset() { this.a = 0; this.width = 70; this.zone = 130; this.speed = 210; this.slip = 0; this.good = 0; }
  step(dt) { this.slip = Math.max(0, this.slip - dt); if (!this.slip) this.a = (this.a + this.speed * dt) % 360; }
  tap() { // true: a good turn; false: it slipped; null: still getting hold of it again
    if (this.slip) return null; const off = (this.a - this.zone + 368) % 360; if (off > this.width + 16) { this.slip = .5; return false; }
    this.good++; this.zone = (this.a + 110 + this.rnd() * 120) % 360; this.speed = Math.min(310, this.speed + 12); this.width = Math.max(50, this.width - 3); return true;
  }
}
