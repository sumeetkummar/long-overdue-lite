// Most sound is synthesised. A few car sounds are short recorded clips in public/sfx (made with ElevenLabs);
// add ?sfx=0 to the address to hear the synthesised versions instead, or delete the folder to drop them for good.
const CLIPS = ['start', 'cough', 'dead', 'stall', 'ratchet', 'release', 'roll-tar', 'roll-dirt', 'roll-grass', 'eng-idle', 'eng-mid', 'eng-high', 'door', 'door-open', 'horn-best', 'horn-lorry', 'horn-hill'];
const ENG = [['eng-idle', 1008], ['eng-mid', 2400], ['eng-high', 3080]]; // recorded engine loops and the rpm each was recorded at
const ROLL = { tar: 'roll-tar', dirt: 'roll-dirt', grass: 'roll-grass' }, LOOP = 3.55, PAD = .15; // tyre loops: 3.55 s that repeat seamlessly, padded .15 s each side so any decoder delay is harmless
const USE_CLIPS = !/[?&]sfx=0\b/.test(location.search);
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.c) { this.c.resume(); return; }
    const c = this.c = new AudioContext(), g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.master = g(.0, c.destination); this.master.gain.setTargetAtTime(.55, c.currentTime, .8);
    const comp = c.createDynamicsCompressor(); comp.connect(this.master); this.bus = comp;
    this.clips = {}; if (USE_CLIPS) for (const n of CLIPS) fetch(`./sfx/${n}.mp3`).then((r) => r.ok ? r.arrayBuffer() : Promise.reject()).then((b) => c.decodeAudioData(b)).then((b) => { this.clips[n] = b; }).catch(() => {}); // any clip that fails to load falls back to the synthesised sound
    const len = c.sampleRate * 2, buf = this.noise = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); let l = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; l = (l + .04 * w) / 1.04; d[i] = w * .5 + l * 4; }
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const n = g(0, comp); s.connect(fl).connect(n); s.start(0, Math.random()); return { fl, n }; };
    this.gravel = loop('bandpass', 700, .5); this.slip = loop('bandpass', 1700, .8); this.wind = loop('lowpass', 420, .3); this.splash = loop('highpass', 900, .3); this.hiss = loop('highpass', 1500, .4); this.drum = loop('lowpass', 260, .5); this.birds = 2;
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 1.2; this.eg = g(0, comp); this.lp.connect(this.eg);
    const shape = c.createWaveShaper(); shape.curve = new Float32Array(257).map((_, i) => Math.tanh((i / 128 - 1) * 2.2)); shape.connect(this.lp);
    this.osc = [[.5, 'sawtooth', .5], [1, 'sawtooth', .34], [1.5, 'triangle', .22], [2.01, 'square', .07]].map(([m, t, v]) => { const o = c.createOscillator(); o.type = t; o.connect(g(v, shape)); o.start(); return { o, m }; });
  }
  level(t) { if (this.c) this.master.gain.setTargetAtTime(!this.on || this.hushed ? 0 : this.low ? .24 : .55, this.c.currentTime, t); }
  toggle() { this.on = !this.on; this.level(.05); return this.on; }
  duck(low) { if (this.low !== low) { this.low = low; this.level(low ? .06 : .35); } } // quieter while a friend talks
  hush(on) { if (this.hushed !== on) { this.hushed = on; this.level(on ? .1 : .4); } } // the start screen is silent
  hit(v) { // suspension bottoming out
    const c = this.c, t = c.currentTime, a = Math.min(.8, v * .13), o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(34, t + .16); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(.001, t + .24); o.connect(g).connect(this.bus); o.start(t); o.stop(t + .26);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), n = c.createGain(); s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = 320 + Math.random() * 240; f.Q.value = 2.5; n.gain.setValueAtTime(a * .7, t); n.gain.exponentialRampToValueAtTime(.001, t + .11); s.connect(f).connect(n).connect(this.bus); s.start(t, Math.random()); s.stop(t + .13);
  }
  pour(k) { if (!this.c || !this.hiss) return; const t = this.c.currentTime, inside = this.cab ? .55 : 1; this.hiss.n.gain.setTargetAtTime(k * .16 * inside, t, .4); this.drum.n.gain.setTargetAtTime(k * (this.cab ? .2 : .07), t, .4); } // rain: hiss outside, a drumming on the roof inside
  burst(at, f, q, v, d) { const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f * (.94 + Math.random() * .12); b.Q.value = q; g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(.0008, at + d); s.connect(b).connect(g).connect(this.bus); s.start(at, Math.random()); s.stop(at + d + .02); }
  ring(at, f, v, d, f1 = f) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f1, at + d); g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(.0008, at + d); o.connect(g).connect(this.bus); o.start(at); o.stop(at + d + .02); }
  door(n = 0) { // getting in: the door opens, a second's pause, then it shuts (recorded clips; on the first drive they may still be loading, so wait a moment for them)
    if (!this.c) return; this.master.gain.setTargetAtTime(.55, this.c.currentTime, .05);
    if (this.clips?.door && (this.clips['door-open'] || n >= 22)) { const open = this.clip('door-open', 1.1); clearTimeout(this.doorT); this.doorT = setTimeout(() => this.shut(), open ? 1900 : 0); return; }
    if (USE_CLIPS && n < 22) { setTimeout(() => this.door(n + 1), 80); return; } this.shut();
  }
  pay() { if (!this.c) return; const t = this.c.currentTime; for (const [d, f, v] of [[0, 2650, .07], [.07, 3350, .06], [.13, 2950, .06], [.2, 3600, .04]]) this.ring(t + d, f, v, .28); this.ring(t + .5, 1760, .05, .14); this.ring(t + .66, 2350, .05, .2); } // coins on the counter, then the machine's beep beep
  shutter() { if (!this.c) return; const t = this.c.currentTime; this.burst(t, 3800, 3, .5, .03); this.burst(t + .07, 2300, 3, .4, .045); for (let i = 0; i < 9; i++) this.burst(t + .22 + i * .055, 760 + i * 14, 5, .13, .05); } // a photo: the shutter opens and shuts, then the motor pushes the print out
  ding() { if (!this.c) return; const t = this.c.currentTime; this.ring(t, 880, .10, .35); this.ring(t + .09, 1320, .08, .45); } // a step of the lesson done
  shut() { // the door shutting from inside
    if (!this.c || this.clip('door', 1.3)) return; const t = this.c.currentTime + .05;
    this.burst(t, 3200, 6, .10, .010); this.burst(t + .006, 1500, 4, .12, .022);
    this.burst(t + .004, 120, 1.1, 1.1, .20); this.ring(t + .002, 78, .45, .28, 46); this.burst(t + .01, 340, 2, .22, .09);
    this.burst(t + .05, 700, 3, .05, .05); this.burst(t + .09, 2300, 5, .03, .02);
  }
  lever(kind, v = 1) { // out of the slot, along the rail, home, teeth refusing
    if (!this.c) return; const t = this.c.currentTime;
    if (kind === 'out') { this.burst(t, 1900, 3, .30 * v, .03); this.ring(t, 240, .10 * v, .06, 170); }
    else if (kind === 'rail') { this.burst(t, 2900, 5, .16 * v, .022); this.ring(t, 1480, .02 * v, .05); }
    else if (kind === 'in') { this.burst(t, 1500, 2.5, .42 * v, .028); this.burst(t + .016, 420, 1.6, .75 * v, .07); this.ring(t + .014, 150, .55 * v, .15, 62); this.ring(t + .01, 935, .05 * v, .16); this.ring(t + .01, 2310, .022 * v, .11); this.burst(t + .085, 760, 3, .12 * v, .04); }
    else if (kind === 'grind') for (let i = 0; i < 4; i++) { this.burst(t + i * .021, 1250 + (i % 2) * 900, 7, .34 * v, .028); this.ring(t + i * .021, 310 + (i % 2) * 70, .07 * v, .03); }
    else { this.burst(t, 2400, 4, .22, .025); this.ring(t, 320, .10, .05, 210); } // dash switch
  }
  clip(n, v, len) { // play a recorded clip if it loaded; false means use the synthesised sound
    const b = this.c && this.clips?.[n]; if (!b) return false;
    const c = this.c, t = c.currentTime, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = v * (this.cab ? 1 : .7); s.connect(g).connect(this.bus); s.start(t);
    if (len) { g.gain.setValueAtTime(g.gain.value, t + len); g.gain.linearRampToValueAtTime(0, t + len + .12); s.stop(t + len + .15); }
    return true;
  }
  crank(d, how) { // the starter motor turning the engine over, then: 'catch' it starts, 'cough' it fires once and dies, 'dead' nothing
    if (!this.c) return; if (how === 'catch' ? this.clip('start', 1.4) : how === 'cough' ? this.clip('cough', .9, 2.2) : this.clip('dead', 1, d + .25)) return;
    const t = this.c.currentTime, v = this.cab ? 1 : .7;
    for (let i = 0; i * .105 < d; i++) { this.burst(t + i * .105, 170 + (i % 2) * 40, 1.2, .32 * v, .09); this.ring(t + i * .105, 95, .10 * v, .08, 70); }
    if (how === 'catch') { this.burst(t + d, 380, .8, .55 * v, .25); this.ring(t + d, 62, .45 * v, .35, 48); this.burst(t + d + .08, 900, 1.5, .18 * v, .2); }
    else if (how === 'cough') { this.burst(t + d, 300, .9, .5 * v, .14); this.ring(t + d, 70, .35 * v, .22, 34); this.burst(t + d + .2, 220, .9, .22 * v, .1); this.ring(t + d + .2, 55, .14 * v, .2, 30); }
    else this.burst(t + d, 2400, 4, .2 * v, .02);
  }
  pump(on) { // the fuel pump running: a soft motor hum and the rush of fuel, with a clunk of the nozzle at each end
    if (!this.c) return; const c = this.c, t = c.currentTime;
    if (!this.pmp) { const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const n = c.createBufferSource(), f = c.createBiquadFilter(), o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(); n.buffer = buf; n.loop = true; f.type = 'bandpass'; f.frequency.value = 850; f.Q.value = .9; o.type = 'sawtooth'; o.frequency.value = 112; lp.type = 'lowpass'; lp.frequency.value = 340; g.gain.value = 0;
      n.connect(f).connect(g); o.connect(lp).connect(g); g.connect(this.bus); n.start(); o.start(); this.pmp = g; }
    this.pmp.gain.setTargetAtTime(on ? .045 : 0, t, on ? .08 : .05); this.lever(on ? 'in' : 'switch', on ? .5 : .3);
  }
  stall() { if (!this.c || this.clip('stall', 1.1)) return; const t = this.c.currentTime, v = this.cab ? 1 : .7; for (let i = 0; i < 3; i++) { this.burst(t + i * .16 + i * i * .03, 260 - i * 40, 1, (.45 - i * .1) * v, .12); this.ring(t + i * .16 + i * i * .03, 80 - i * 12, (.3 - i * .07) * v, .16, 35); } } // a few last coughs, then quiet
  ratchet(i) { if (!this.c || (this.clips?.ratchet && (i || this.clip('ratchet', .8, .6)))) return; /* the clip covers the whole pull, so only the first notch starts it */ const t = this.c.currentTime, v = (this.cab ? 1 : .6) * (.8 + i * .05); this.burst(t, 3300 + i * 90, 7, .16 * v, .014); this.ring(t, 1900 + i * 60, .025 * v, .025); } // the parking brake lever, one notch
  unpark() { if (!this.c || this.clip('release', .8)) return; const t = this.c.currentTime, v = this.cab ? 1 : .6; this.burst(t, 2600, 5, .14 * v, .02); this.burst(t + .05, 700, 1.5, .3 * v, .08); this.ring(t + .05, 180, .12 * v, .1, 110); } // button in, lever down
  tick(on) { if (!this.c) return; const t = this.c.currentTime, v = this.cab ? 1 : .55; if (on) { this.burst(t, 3800, 5, .07 * v, .008); this.burst(t + .002, 1900, 3, .035 * v, .012); this.ring(t, 640, .012 * v, .018); } else { this.burst(t, 2400, 4, .045 * v, .010); this.ring(t, 460, .010 * v, .022); } } // the indicator relay: a crisp tick as the lamp comes on, a softer, lower tock as it goes off
  wrench(good) { if (!this.c) return; const t = this.c.currentTime; if (good) { for (const d of [0, .06, .12]) this.burst(t + d, 3100, 6, .16, .02); this.ring(t + .12, 1180, .10, .22); this.ring(t + .12, 1770, .05, .16); } else { this.burst(t, 900, 2, .4, .07); this.ring(t, 190, .14, .10, 120); } }
  pop() { if (!this.c) return; const t = this.c.currentTime; this.burst(t, 900, .5, 1.6, .09); this.burst(t, 3200, .6, .9, .05); this.ring(t, 95, 1.1, .22, 45); this.burst(t + .04, 4800, .8, .38, 1.3); this.burst(t + .04, 2200, 1.2, .14, 1.0); } // a tyre letting go: a sharp bang, a thump, then the air hissing out
  flap(v) { if (!this.c) return; const t = this.c.currentTime; this.burst(t, 260, 1.4, .22 * v, .07); this.ring(t, 70, .16 * v, .08, 50); } // the flat tyre slapping the road once a turn
  broke() { if (!this.c) return; const t = this.c.currentTime; this.hit(6); this.burst(t + .05, 5200, .7, .5, 1.6); for (let i = 0; i < 5; i++) this.ring(t + .1 + i * .13, 120 - i * 16, .3, .1, 60); } // a bang, steam, and the engine coughing to a stop
  mended() { if (!this.c) return; const t = this.c.currentTime; this.lever('in', 1); this.ring(t + .16, 660, .12, .16); this.ring(t + .30, 990, .12, .30); }
  horn(type, dist = 0, pan = 0) { // cars beep, lorries blare, hill buses play their tune
    if (!this.c) return; if (!Number.isFinite(dist)) dist = 100; if (!Number.isFinite(pan)) pan = 0; /* a bad position must never stop the game */ const c = this.c, t = c.currentTime, v = .30 / (1 + dist * .045), out = c.createGain(), lp = c.createBiquadFilter(), p = c.createStereoPanner(); lp.type = 'lowpass'; lp.frequency.value = 5200 / (1 + dist * .03); p.pan.value = Math.max(-.8, Math.min(.8, pan)); out.gain.value = v; out.connect(lp).connect(p).connect(this.bus);
    const rec = { bus: 'horn-best', hrtc: 'horn-hill', lorry: 'horn-lorry' }[type], clip = rec && this.clips?.[rec]; // recorded horns: the Mumbai bus's bugle, the hill bus's pom-pom, the lorry's blast
    if (clip) { const s = c.createBufferSource(); s.buffer = clip; s.playbackRate.value = .95 + Math.random() * .1; /* no two quite alike */ out.gain.value = v * 2.2; s.connect(out); s.start(t); return; }
    const toot = (at, f, d, w = 'sawtooth', g = .5) => { const o = c.createOscillator(), e = c.createGain(); o.type = w; o.frequency.setValueAtTime(f * .97, t + at); o.frequency.linearRampToValueAtTime(f, t + at + .03); e.gain.setValueAtTime(0, t + at); e.gain.linearRampToValueAtTime(g, t + at + .015); e.gain.setValueAtTime(g, t + at + d - .03); e.gain.linearRampToValueAtTime(0, t + at + d); o.connect(e).connect(out); o.start(t + at); o.stop(t + at + d + .02); };
    if (type === 'bus' || type === 'hrtc') [[0, 392], [.13, 494], [.26, 587], [.39, 494], [.52, 587], [.65, 784]].forEach(([a, f], i) => { const d = i === 5 ? .5 : .12; toot(a, f, d, 'sawtooth', .34); toot(a, f * 1.5, d, 'square', .12); });
    else if (type === 'lorry') for (const a of [0, .42]) for (const f of [233, 294]) toot(a, f, a ? .8 : .3, 'sawtooth', .42);
    else for (const a of type === 'truck' ? [0] : [0, .22]) for (const f of type === 'taxi' ? [370, 466] : type === 'truck' ? [349, 440] : [440, 554]) toot(a, f, type === 'truck' ? .38 : .15, 'square', .20);
  }
  diesel(v, dist) { // the nearest bus or lorry
    if (!this.c) return; const c = this.c, t = c.currentTime; if (!this.dz) { const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 240; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(this.bus); o.start(); o2.start(); this.dz = { o, o2, f, g }; }
    const D = this.dz, hz = v ? 24 + Math.abs(v.v) * 4.5 % 22 + (v.brake ? 0 : 8) : 24; D.o.frequency.setTargetAtTime(hz, t, .15); D.o2.frequency.setTargetAtTime(hz * 2.02, t, .15); D.g.gain.setTargetAtTime(v ? .34 / (1 + (dist / 9) ** 1.6) : 0, t, .1); D.f.frequency.setTargetAtTime(v ? 520 / (1 + dist * .03) : 200, t, .1);
  }
  chirp() { const c = this.c, t = c.currentTime, f = 2600 + Math.random() * 1500; for (let i = 0; i < 2 + Math.random() * 3; i++) { const o = c.createOscillator(), g = c.createGain(), s = t + i * .13; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * (Math.random() < .5 ? 1.25 : .8), s + .07); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.012, s + .015); g.gain.linearRampToValueAtTime(0, s + .09); o.connect(g).connect(this.bus); o.start(s); o.stop(s + .1); } }
  update(car, dt, rate = 1) {
    if (!this.c) return; const t = this.c.currentTime, far = this.drone ? .05 : 1, /* from the drone, engine and tyres are all but gone */ set = (p, v) => p.setTargetAtTime(v, t, .05), sp = Math.abs(car.speed), f = car.rpm / 30 * rate * (car.C?.pitch ?? 1);
    for (const { o, m } of this.osc) set(o.frequency, f * m); set(this.lp.frequency, (220 + car.load * 900 + car.rpm * .16) * rate); const loud = car.power && !this.parked ? (this.cab ? .5 : far) * (.07 + car.load * .12 + car.rpm * .000012) : 0, eng = USE_CLIPS && ENG.every(([n]) => this.clips?.[n]);
    set(this.eg.gain, loud * (eng ? .2 : 1)); // with the recordings playing, the synthesised engine stays underneath as a little body
    if (eng) { const c = this.c, r = car.rpm, k = (x) => Math.min(1, Math.max(0, x)), lo = k((1700 - r) / 800), hi = k((r - 2600) / 1000), w = [lo, k(1 - lo - hi), hi];
      if (!this.engs) { this.elp = c.createBiquadFilter(); this.elp.type = 'lowpass'; this.elp.Q.value = .7; this.elp.connect(this.bus); this.engs = ENG.map(([n]) => { const s = c.createBufferSource(), g = c.createGain(); g.gain.value = 0; s.buffer = this.clips[n]; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + LOOP; s.connect(g).connect(this.elp); s.start(t, PAD + Math.random() * LOOP); return { s, g }; }); }
      set(this.elp.frequency, (1400 + car.load * 6000 + r * .6) * rate); // throttle opens it up: harsher and brighter under load
      this.engs.forEach(({ s, g }, i) => { set(g.gain, 2.5 * loud * Math.sqrt(w[i])); set(s.playbackRate, Math.min(2.4, Math.max(.5, r / ENG[i][1] * rate * (.8 + .2 * (car.C?.pitch ?? 1))))); }); } // idle, mid and high blended by rpm, each pitched to the rpm
    const on = {}, rolls = USE_CLIPS && this.clips?.['roll-dirt'];
    let gr = 0, sl = 0, wt = 0; const rest = car.body ? car.body.mass() * 2.45 : 4000; /* a quarter of the car's weight: a light car's tyres roll just as loud */ for (const w of car.wheels) if (w.ground) { const k = Math.min(1, w.load / rest * .9) / 4; if (w.surf === 'water') wt += k; else { gr += k; const r = ROLL[w.surf] || ROLL.dirt; on[r] = (on[r] || 0) + k; } sl += k * Math.min(1, (w.slip + w.slipLat) / 5); }
    const rush = this.cab ? .3 : .8; // wind and tyre noise: softer, and mostly shut out behind the windscreen
    set(this.gravel.n.gain, far * rush * gr * Math.min(.32, sp * .018) * (rolls ? .35 : 1)); set(this.gravel.fl.frequency, (350 + sp * 45) * rate); set(this.slip.n.gain, far * (sl * .22 + (rolls ? 0 : rush * gr * Math.min(.045, sp * .0028))));
    if (rolls) for (const n of Object.values(ROLL)) { const b = this.clips[n]; if (!b) continue; let r = (this.rolls ||= {})[n];
      if (!r) { const s = this.c.createBufferSource(), g = this.c.createGain(); g.gain.value = 0; s.buffer = b; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + LOOP; s.connect(g).connect(this.bus); s.start(t, PAD + Math.random() * LOOP); r = this.rolls[n] = { s, g }; }
      set(r.g.gain, far * rush * .275 * (on[n] || 0) * Math.min(1, sp / 9) * (.55 + Math.min(.45, sp * .015))); set(r.s.playbackRate, Math.max(.55, Math.min(1.45, .6 + sp * .03))); } // recorded tyres on tarmac, dirt or grass: louder and quicker with speed /* tread hiss that rises with speed, on or off the throttle, plus the scrub of a slipping tyre */ set(this.wind.n.gain, rush * (.02 + sp * sp * .00035 + (this.high || 0) * (.07 + .05 * Math.sin(t * .37) * Math.sin(t * .91)))); set(this.splash.n.gain, far * wt * Math.min(.5, sp * .07));
    if (car.thump > .9) this.hit(car.thump); if ((this.birds -= dt) < 0) { this.birds = 2 + Math.random() * 6; if (this.on && !(this.high > .12) && !this.night) this.chirp(); }
  }
}
