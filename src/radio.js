// The dashboard radio: live Bollywood and English stations, streamed straight from the broadcasters. Nothing is stored here.
// Found through radio-browser.info; stations come and go, so one that does not answer is skipped.
import { clamp } from './util.js';

export const STATIONS = [ // name on the display, address, kind of music
  ['Bollywood Now', 'https://drive.uber.radio/uber/bollywoodnow/icecast.audio', 'Latest Bollywood'],
  ['Capital FM London', 'https://media-ssl.musicradio.com/CapitalMP3', 'English hits'],
  ['New Hindi Hits', 'https://server.mixify.in/listen/new_hits/radio.mp3', 'Latest Bollywood'],
  ['Top Hits', 'https://api.onlyhit.us/tophits', 'English hits'],
  ['Retro Bollywood 90s', 'https://stream.zeno.fm/fdgs82xkzhhvv', '90s Bollywood'],
  ['Nostalgic Bollywood', 'https://www.desizoneradio.com/relay3', '90s Bollywood'],
  ['Kumar Sanu Radio', 'https://stream.zeno.fm/shxt7qxapy8uv', '90s Bollywood'],
  ['Desi Hits 2000s', 'https://www.desizoneradio.com/relay2', '2000s Bollywood'],
  ['Bollywood 2010s', 'https://drive.uber.radio/uber/bollywood2010s/icecast.audio', '2010s Bollywood'],
  ['Radio Mirchi', 'https://playerservices.streamtheworld.com/api/livestream-redirect/SFO_HIN_PSTAAC.aac', 'Bollywood mix'],
];
export const VOLUME = .3, WAIT = 15, TRIES = 6; // never louder than this share of full volume; seconds of silence before trying the next station; how many in a row before giving up

export class Radio {
  constructor({ ctx, make = () => new Audio(), stay = false }) { Object.assign(this, { ctx, make, stay }); /* stay: never move on to another station */ this.vol = .75; /* the stereo's volume: .25, .5 or .75 (as loud as it always was) */ this.n = 0; this.state = 'off'; this.idle = this.tries = this.at = 0; }
  get on() { return this.state === 'tuning' || this.state === 'playing'; }
  get name() { return STATIONS[this.n][0]; }
  get kind() { return `${STATIONS[this.n][2]}, ${this.n + 1} of ${STATIONS.length}`; }
  play(n = this.n) { this.tries = 0; this.tune(n); }
  next() { this.play(this.n + 1); }
  stop(state = 'off') { this.state = state; const a = this.a; if (a) { a.pause(); a.removeAttribute('src'); a.load(); } } // without an address it stops downloading too
  tune(n) {
    this.n = (n % STATIONS.length + STATIONS.length) % STATIONS.length; this.state = 'tuning'; this.idle = this.at = 0;
    if (this.a) { const o = this.a; o.onerror = null; o.pause?.(); o.removeAttribute?.('src'); o.load?.(); this.src?.disconnect?.(); this.a = null; } // a fresh player for each station: on iPhones a player that changes station can slip out of the mixer, and the volume stops working
    { const a = this.a = this.make(), c = this.ctx(); a.crossOrigin = 'anonymous'; a.preload = 'none'; a.onerror = () => { if (this.on) this.fail(); };
      const s = this.src = c.createMediaElementSource(a); if (!this.gain) { this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 16000; this.gain = c.createGain(); this.gain.gain.value = 0; let out = this.tone.connect(this.gain); if (this.stay && c.createStereoPanner) out = out.connect(this.side = c.createStereoPanner()); out.connect(c.destination); } s.connect(this.tone); } // through the mixer, because iPhones ignore an element's own volume
    this.a.src = STATIONS[this.n][1]; this.go();
  }
  go() { this.held = false; this.a.play()?.catch((e) => { if (e.name === 'NotAllowedError') this.held = true; }); } // held: the browser wants a tap first
  tap() { if (this.held && this.on) this.go(); }
  fail() { if (this.stay || ++this.tries >= TRIES) this.stop('lost'); else this.tune(this.n + 1); }
  pause(hidden) { if (hidden && this.on) { this.stop(); this.back = true; } else if (!hidden && this.back) { this.back = false; this.play(); } } // a phone in a pocket should not spend data
  update(dt, { inside, low, mute, share = inside ? 1 : .5, pan = 0 }) {
    if (!this.on) return; const a = this.a, c = this.ctx();
    if (a.currentTime > this.at) { this.at = a.currentTime; this.idle = 0; if (this.state === 'tuning') { this.state = 'playing'; this.tries = 0; } } else if (!this.held && (this.idle += dt) > WAIT) { this.fail(); return; }
    this.gain.gain.setTargetAtTime(mute ? 0 : VOLUME * share * (low ? .35 : 1) * (this.vol / .75), c.currentTime, .12); this.tone.frequency.setTargetAtTime(inside ? 16000 : 900, c.currentTime, .12); this.side?.pan.setTargetAtTime(pan, c.currentTime, .12); // from outside it is muffled; quieter while a friend talks
  }
}

// Music from a friend's truck close by: the nearest one with its radio on, louder as you get closer.
// One stream at a time, and only while near, so a phone does not download several stations at once.
export const EARSHOT = 60, AHEAD = 35, AGAIN = 20, SOFT = .25; // SOFT: theirs, right beside you, next to your own; metres you can hear it from; how much earlier to start tuning in; seconds before trying a silent station again
export class Nearby {
  constructor(o) { this.radio = new Radio({ ...o, stay: true }); this.from = null; this.wait = 0; }
  update(dt, list, { mute, low, quiet, inside }) { // list: { id, n: station or -1, d: metres, pan }; mute: my own radio is on, or I do not want to hear theirs
    const R = this.radio, near = list.filter((o) => STATIONS[o.n] && o.d < EARSHOT + AHEAD + (o.id === this.from ? 10 : 0)).sort((a, b) => a.d - b.d - (a.id === this.from ? 8 : b.id === this.from ? -8 : 0))[0]; // hold on to the one you hear unless another is clearly closer
    this.from = near?.id ?? null; this.heard = near && near.d < EARSHOT ? near : null; if (!near || mute) { if (R.state !== 'off') R.stop(); this.wait = 0; return; }
    if (R.n !== near.n || R.state === 'off') { this.wait = 0; R.play(near.n); } else if (R.state === 'lost' && (this.wait += dt) > AGAIN) { this.wait = 0; R.play(near.n); }
    R.update(dt, { inside: !inside, low, mute: quiet, pan: near.pan || 0, share: SOFT * clamp(1 - near.d / EARSHOT) ** 1.5 * (inside ? .75 : 1) }); // your own closed cab muffles it
  }
}
