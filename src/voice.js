// Voice chat in co-op. Browsers talk to each other directly (WebRTC); the host only introduces them.
// Where a network blocks that, the voice goes through the host instead, as plain 16 kHz mu-law.
// The microphone is open only while it is switched on: switching it off releases it.
export const HZ = 16000, SAMPLES = 640, HEAD = 4, MAGIC = 0x4f56; // a relayed packet: magic, which seats it is for, count, then 40 ms of sound
const PATIENCE = 5000, RETRY = 20000, HANG = 350, LOUD = .012;
const ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }];

export function ulaw(x) { const v = Math.min(32635, Math.abs(x) * 32768 | 0) + 132, e = 24 - Math.clz32(v); return ~((x < 0 ? 128 : 0) | e << 4 | (v >> (e + 3) & 15)) & 255; }
export function linear(b) { b = ~b & 255; const v = (((b & 15) << 3) + 132) << (b >> 4 & 7); return (b & 128 ? 132 - v : v - 132) / 32768; }

// runs on the audio thread: microphone in, packets out, nothing while you are silent
const TAP = () => `const ulaw = ${ulaw.toString()}; registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(${SAMPLES}); this.n = this.sum = this.c = this.t = 0; this.quiet = 99; this.live = true; this.port.onmessage = () => { this.live = false; }; }
  process(inputs) {
    const x = inputs[0][0]; if (x) for (const v of x) {
      this.sum += v; this.c++; this.t += ${HZ}; if (this.t < sampleRate) continue; this.t -= sampleRate; this.b[this.n++] = this.sum / this.c; this.sum = this.c = 0;
      if (this.n === ${SAMPLES}) { this.n = 0; let e = 0; for (const s of this.b) e += s * s; this.quiet = Math.sqrt(e / ${SAMPLES}) > .004 ? 0 : this.quiet + 1; if (this.quiet < 15) this.port.postMessage(Uint8Array.from(this.b, (s) => ulaw(s))); }
    }
    return this.live;
  }
});`;

export class Voice {
  constructor({ coop, ctx, note, change, level = () => 1, RTC = globalThis.RTCPeerConnection, media = globalThis.navigator?.mediaDevices, now = () => performance.now() }) {
    Object.assign(this, { coop, ctx, note, change, level, RTC, media, now }); this.on = false; this.peers = new Map(); this.count = 0; this.mask = 0; this.said = ''; this.mine = 0;
    this.timer = setInterval(() => this.tick(), 100);
  }

  // ---------------------------------------------------------------- my microphone
  async toggle() {
    if (this.busy) return; if (this.on) { this.off(); this.note('Microphone off'); return; }
    if (!this.media?.getUserMedia) { this.note(globalThis.isSecureContext === false ? 'Talking needs the online link (Host-Online.bat)' : 'This browser has no microphone access'); return; }
    this.busy = true; let s; try { s = await this.media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); } catch (e) { this.note(e.name === 'NotAllowedError' ? 'Microphone blocked. Allow it in your browser' : e.name === 'NotFoundError' ? 'No microphone found' : 'Could not open the microphone'); return; } finally { this.busy = false; }
    if (!this.coop.playing) { s.getTracks().forEach((t) => t.stop()); return; }
    this.stream = s; this.track = s.getAudioTracks()[0]; this.track.onended = () => { if (this.on) { this.off(); this.note('Microphone stopped'); } }; this.on = true;
    const c = this.ctx(); if (c) { c.resume?.(); this.source = c.createMediaStreamSource(s); this.ear = c.createAnalyser(); this.ear.fftSize = 1024; this.source.connect(this.ear); }
    this.note('Microphone on'); this.sync();
  }
  off() { this.on = false; if (this.track) this.track.onended = null; this.stream?.getTracks().forEach((t) => t.stop()); this.untap(); this.source?.disconnect(); this.stream = this.track = this.source = this.ear = null; this.mine = 0; this.sync(); }

  // ---------------------------------------------------------------- who to connect to
  sync() { // called whenever the player list changes
    const { coop } = this, place = coop.place ?? coop.id; if (place !== this.place) { this.place = place; for (const p of this.peers.values()) this.close(p); this.peers.clear(); } // from the voting room to a seat: everyone is numbered anew
    const me = coop.players.find((p) => p.id === coop.id); if (!coop.playing) { for (const p of this.peers.values()) this.close(p); this.peers.clear(); if (this.on && !coop.open) this.off(); this.view(); return; }
    if (me && !!me.mic !== this.on) coop.send({ type: 'mic', on: this.on });
    const others = new Map(coop.players.filter((p) => p.id !== coop.id).map((p) => [p.id, p])); for (const [id, p] of this.peers) if (others.get(id)?.name !== p.name) { this.close(p); this.peers.delete(id); }
    for (const [id, o] of others) if ((this.on || o.mic) && !this.peers.has(id)) { const p = this.peer(id); if (coop.id < id) this.call(p); } // the lower seat calls, so two calls never cross
    for (const p of this.peers.values()) p.sender?.replaceTrack(this.track || null).catch(() => {}); this.view();
  }
  peer(id) { let p = this.peers.get(id); if (!p) { p = { id, name: this.coop.players.find((x) => x.id === id)?.name, since: this.now(), tries: 0, heard: -1e9, next: 0, ice: [] }; this.peers.set(id, p); } return p; }
  close(p) { const pc = p.pc; p.pc = p.sender = p.ear = null; p.ice = []; p.ready = false; if (pc) { pc.onconnectionstatechange = pc.onicecandidate = pc.ontrack = null; pc.close(); } for (const n of p.nodes || []) n.disconnect(); p.nodes = null; if (p.tag) p.tag.srcObject = null; p.tag = null; }
  open(p, n) {
    this.close(p); p.n = n; p.since = this.now(); if (!this.RTC) return null; const pc = p.pc = new this.RTC({ iceServers: ICE });
    pc.onicecandidate = (e) => { if (e.candidate) this.tell(p, { ice: e.candidate }); }; pc.ontrack = (e) => this.hearDirect(p, e);
    pc.onconnectionstatechange = () => { const s = pc.connectionState; if (s === 'connected') p.tries = 0; p.since = s === 'failed' ? this.now() - PATIENCE : s === 'disconnected' ? this.now() - PATIENCE + 2000 : this.now(); }; return pc;
  }
  tell(p, d) { this.coop.send({ type: 'rtc', to: p.id, d: { n: p.n, ...d } }); }
  async call(p) {
    const pc = this.open(p, Math.random() * 1e9 | 0); if (!pc) return;
    try { p.sender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender; await p.sender.replaceTrack(this.track || null); const o = await pc.createOffer(); if (p.pc !== pc) return; this.tell(p, { offer: o.sdp }); await pc.setLocalDescription(o); } catch (e) { console.warn('voice call', e); }
  }
  async signal(from, d) {
    if (!this.coop.players.some((x) => x.id === from) || from === this.coop.id || !d) return; const p = this.peer(from);
    try {
      if (typeof d.offer === 'string' && from < this.coop.id) {
        const pc = this.open(p, d.n); if (!pc) return; await pc.setRemoteDescription({ type: 'offer', sdp: d.offer }); if (p.pc !== pc) return; const t = pc.getTransceivers()[0]; t.direction = 'sendrecv'; p.sender = t.sender; await p.sender.replaceTrack(this.track || null); this.flush(p);
        const a = await pc.createAnswer(); if (p.pc !== pc) return; this.tell(p, { answer: a.sdp }); await pc.setLocalDescription(a);
      } else if (d.n !== p.n || !p.pc) return; // left over from an earlier call
      else if (typeof d.answer === 'string') { const pc = p.pc; await pc.setRemoteDescription({ type: 'answer', sdp: d.answer }); if (p.pc === pc) this.flush(p); }
      else if (d.ice) { if (p.ready) await p.pc.addIceCandidate(d.ice); else if (p.ice.length < 40) p.ice.push(d.ice); }
    } catch (e) { console.warn('voice signal', e); }
  }
  flush(p) { p.ready = true; for (const c of p.ice.splice(0)) p.pc.addIceCandidate(c).catch(() => {}); }

  // ---------------------------------------------------------------- sound
  gain(p) { return 1.3 * this.level(p.name); } // how loud you want this friend: 0 is muted, 1 is normal
  mix() { for (const p of this.peers.values()) if (p.nodes) p.nodes[1].gain.value = this.gain(p); } // a slider moved
  hearDirect(p, e) {
    const c = this.ctx(); if (!c) return; const s = e.streams[0] || new MediaStream([e.track]), tag = p.tag = new Audio(); tag.muted = true; tag.srcObject = s; tag.play().catch(() => {}); // Chrome only delivers the sound once an element has it
    const src = c.createMediaStreamSource(s), g = c.createGain(), ear = p.ear = c.createAnalyser(); ear.fftSize = 1024; g.gain.value = this.gain(p); src.connect(ear); src.connect(g).connect(c.destination); p.nodes = [src, g, ear];
  }
  hear(id, bytes) { // a packet that came through the host
    const c = this.ctx(); if (!c || bytes.length !== HEAD + SAMPLES || id === this.coop.id || !this.coop.players.some((x) => x.id === id)) return; const p = this.peer(id), b = c.createBuffer(1, SAMPLES, HZ), d = b.getChannelData(0); let e = 0;
    for (let i = 0; i < SAMPLES; i++) { const v = d[i] = linear(bytes[HEAD + i]); e += v * v; } if (Math.sqrt(e / SAMPLES) > LOUD) p.heard = this.now(); p.relayed = this.now();
    const t = c.currentTime; if (p.next < t + .02) p.next = t + .12; else if (p.next > t + .6) return; // a short cushion against uneven delivery; never fall far behind
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = this.gain(p); s.connect(g).connect(c.destination); s.start(p.next); p.next += SAMPLES / HZ;
  }
  blocked(p) { return p.pc?.connectionState !== 'connected' && (!this.RTC || this.now() - p.since >= PATIENCE); }
  async tap() {
    const c = this.ctx(), src = this.source; if (!c?.audioWorklet || !src || this.tapping) return; this.tapping = true;
    try { if (this.loaded !== c) { const u = URL.createObjectURL(new Blob([TAP()], { type: 'text/javascript' })); await c.audioWorklet.addModule(u); URL.revokeObjectURL(u); this.loaded = c; } if (this.source !== src) return; const n = this.node = new AudioWorkletNode(c, 'tap', { numberOfOutputs: 1 }); n.port.onmessage = (e) => this.relay(e.data); src.connect(n).connect(c.destination); /* it writes silence; connected so that it runs */ } catch (e) { console.warn('voice relay', e); } finally { this.tapping = false; }
  }
  untap() { if (!this.node) return; this.node.port.postMessage(0); this.node.port.onmessage = null; this.node.disconnect(); this.node = null; }
  relay(sound) {
    const ws = this.coop.ws; if (!this.on || !this.mask || ws?.readyState !== 1 || ws.bufferedAmount > 8192) return; const b = new Uint8Array(HEAD + SAMPLES); new DataView(b.buffer).setUint16(0, MAGIC, true); b[2] = this.mask; b[3] = this.count++; b.set(sound, HEAD); ws.send(b);
  }

  // ---------------------------------------------------------------- ten times a second
  loud(ear) { if (!ear) return false; const b = this.buf ||= new Float32Array(1024); ear.getFloatTimeDomainData(b); let e = 0; for (const v of b) e += v * v; return Math.sqrt(e / b.length) > LOUD; }
  tick() {
    const t = this.now(); let mask = 0; if (this.on && this.loud(this.ear)) this.mine = t;
    for (const p of this.peers.values()) {
      if (this.loud(p.ear)) p.heard = t; if (this.on && this.blocked(p)) mask |= 1 << p.id;
      if (this.RTC && this.coop.id < p.id && p.pc?.connectionState !== 'connected' && t - p.since > RETRY && p.tries < 3) { p.tries++; this.call(p); }
    }
    this.mask = mask; if (mask && !this.node) this.tap(); else if (!mask) this.untap(); this.view();
  }
  talking(id) { const t = this.now(); return id === this.coop.id ? this.on && t - this.mine < HANG : t - (this.peers.get(id)?.heard ?? -1e9) < HANG; }
  route(id) { const p = this.peers.get(id); return !p ? 'none' : p.pc?.connectionState === 'connected' ? 'direct' : this.mask >> id & 1 || this.now() - (p.relayed ?? -1e9) < 2000 ? 'host' : 'connecting'; }
  view() { const s = this.coop.players.map((p) => `${p.id}${p.mic ? 'm' : ''}${this.talking(p.id) ? 't' : ''}`).join() + this.on; if (s !== this.said) { this.said = s; this.change(); } }
}
