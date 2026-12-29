// Lite (web-portal) rules: only generated names reach other players, emotes are the only way to talk, and no voice is passed on.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { createHost } from '../server/host.mjs';
import { okName, pick, FIRST, LAST, EMOTES } from '../src/names.js';
let fail = 0; const check = (n, ok, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, '|', d); if (!ok) fail++; };
const until = async (f, ms = 3000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) return false; await new Promise((r) => setTimeout(r, 20)); } return true; };

check('generated names are always accepted', Array.from({ length: 200 }, () => pick()).every((n) => okName(n) === n));
check('typed names are refused', ['Sumit', 'Dusty', 'Dusty Mango x', '<b>Dusty Mango', 'dusty mango', ''].every((n) => okName(n) === null));
check('every name word is short and kind', [...FIRST, ...LAST].every((w) => /^[A-Z][a-z]{1,8}$/.test(w)));
check('six emotes', EMOTES.length === 6);
{ // the radio: one station of our own, from the game's own files, that keeps playing as it loops
  const { STATIONS, Radio, WAIT } = await import('../src/radio.js');
  check('one built-in station, no outside streams', STATIONS.length === 1 && STATIONS[0][1].startsWith('/radio/') && fs.existsSync(path.join('public', STATIONS[0][1])));
  const node = () => ({ connect: (x) => x, gain: { value: 0, setTargetAtTime() {} }, frequency: { value: 0, setTargetAtTime() {} } }), ctx = { currentTime: 0, destination: {}, createBiquadFilter: node, createGain: node, createMediaElementSource: () => ({ connect() {}, disconnect() {} }) };
  const a = { currentTime: 0, play: () => Promise.resolve(), pause() {}, load() {}, removeAttribute() {} }, r = new Radio({ ctx: () => ctx, make: () => a });
  r.play(); for (let t = 0; t < 2; t += .1) { a.currentTime += .1; r.update(.1, { inside: true }); }
  check('the track loops', a.loop === true && r.state === 'playing');
  a.currentTime = 0; for (let t = 0; t < WAIT + 2; t += .1) { a.currentTime += .1; r.update(.1, { inside: true }); } check('and is still playing after it goes round', r.state === 'playing');
  r.next(); check('a tap on the dial does not restart it', a.currentTime > 1 && r.on);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lite-')); fs.writeFileSync(path.join(dir, 'index.html'), '<p>hi'); const { server } = createHost(dir);
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port;
const client = async (ip) => { const ws = new WebSocket(`ws://localhost:${port}/coop`, { origin: `http://localhost:${port}`, headers: { 'x-forwarded-for': ip }, family: 4 }), c = { ws, msgs: [], last: (t) => c.msgs.findLast((m) => m.type === t), all: (t) => c.msgs.filter((m) => m.type === t), send: (m) => ws.send(JSON.stringify(m)) }; ws.on('message', (d, b) => { if (!b) c.msgs.push(JSON.parse(d)); }); await until(() => c.last('hello')); return c; };
const A = await client('198.51.100.1'), B = await client('198.51.100.2');
A.send({ type: 'create' }); await until(() => A.last('lobby')); const code = A.last('lobby').code; B.send({ type: 'enter', code }); await until(() => B.last('lobby'));
A.send({ type: 'wait', name: 'Turbo Panda', car: 'truck', ready: false }); B.send({ type: 'wait', name: 'Sumit', car: 'chikoo', ready: false });
await until(() => A.last('lobby')?.waiting?.length === 2); const names = A.last('lobby').waiting.map((w) => w.name).sort().join();
check('in the lobby, a typed name shows as Friend', names === 'Friend,Turbo Panda', names);
const ids = A.last('lobby').waiting, a = ids.find((w) => w.you).id;
A.send({ type: 'emote', e: 1 }); await until(() => B.last('emote')); check('an emote reaches the friend, from the right seat', B.last('emote')?.e === 1 && B.last('emote')?.from === a, JSON.stringify(B.last('emote')));
check('but not back to the sender', !A.last('emote'));
A.send({ type: 'emote', e: 2 }); await new Promise((r) => setTimeout(r, 300)); check('a second emote too soon is dropped', B.all('emote').length === 1);
await new Promise((r) => setTimeout(r, 700)); for (const e of [9, -1, 1.5, 'x']) A.send({ type: 'emote', e }); await new Promise((r) => setTimeout(r, 300)); check('only the six emotes pass', B.all('emote').length === 1);
A.send({ type: 'rtc', to: B.last('lobby').waiting.find((w) => w.you).id, d: { sdp: 'x' } }); A.send({ type: 'mic', on: true }); await new Promise((r) => setTimeout(r, 300));
check('no voice signalling or microphone is passed on', !B.last('rtc') && !B.last('lobby').waiting.some((w) => w.mic));
for (const c of [A, B]) c.ws.close(); server.close(); server.closeAllConnections?.(); fs.rmSync(dir, { recursive: true });
console.log(fail ? `${fail} failed` : 'lite ok'); process.exitCode = fail ? 1 : 0; setTimeout(() => process.exit(), 100);
