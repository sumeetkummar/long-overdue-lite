// Lowers the resolution on machines that cannot keep up. On phones it also checks that this
// helped: a battery saver or a busy processor holds the frame rate down at any resolution, and
// then the picture goes back to sharp.
export class Governor {
  constructor({ top, least, limit, step, check = false }) { Object.assign(this, { limit, step, check }); this.range(top, least); }
  range(top, least) { this.top = top; this.least = Math.min(top, least); this.restart(); }
  restart() { this.scale = this.top; this.avg = 16; this.ticks = 0; this.trial = null; this.done = false; }
  frame(ms) { // true when the scale has changed
    if (ms < 200) this.avg += (ms - this.avg) * .04; if (++this.ticks <= 90 || this.done) return false;
    const t = this.trial, was = this.scale;
    if (t && ++t.steps >= 2) { if (this.avg > t.ms * .92) { this.scale = t.scale; this.done = true; } this.trial = null; }
    if (!this.done && this.avg > this.limit && this.scale > this.least) { if (this.check) this.trial ||= { ms: this.avg, scale: this.scale, steps: 0 }; this.scale = Math.max(this.least, this.scale * this.step); }
    else if (!this.done && this.trial && this.avg > this.trial.ms * .92) { this.scale = this.trial.scale; this.done = true; } // nowhere lower to go, and no faster
    if (this.scale === was) return false; this.avg = 16; this.ticks = 0; return true;
  }
}
