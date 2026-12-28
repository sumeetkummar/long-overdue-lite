// The toll between legs, with friends: each pays; the last payment takes everyone on; someone who paid can pay for a friend; leaving never blocks the rest.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { WebSocket } from 'ws'; import { createHost } from '../server/host.mjs';
let fail = 0; const check = (n, ok, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, '|', d); if (!ok) fail++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-')); fs.writeFileSync(path.join(dir, 'index.html'), '<p>hi'); const { server } = createHost(dir); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port; let code;
const until = async (f, ms = 3000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) return false; await new Promise((r) => setTimeout(r, 5)); } return true; };
const client = async () => { const ws = new WebSocket(`ws://localhost:${port}/coop`, { origin: `http://localhost:${port}`, family: 4 }), c = { ws, msgs: [], last: (t) => c.msgs.findLast((m) => m.type === t), send: (m) => ws.send(JSON.stringify(m)) }; ws.on('message', (d, b) => { if (!b) c.msgs.push(JSON.parse(d)); }); await until(() => c.last('hello')); if (code) c.send({ type: 'enter', code }); else c.send({ type: 'create' }); await until(() => c.last('lobby')); code ??= c.last('lobby').code; return c; };
const join = async (c, name) => { c.send({ type: 'join', name, map: 'mumbai' }); await until(() => c.last('welcome')); return c.last('welcome').id; };
const mapOf = (c) => c.last('lobby')?.map, payer = (c, id) => c.last('lobby')?.players?.find((p) => p.id === id)?.stop;
const round = async (n) => { const P = []; for (let i = 0; i < n; i++) P.push(await client()); const ids = []; for (let i = 0; i < n; i++) ids.push(await join(P[i], `P${i}`)); P[0].send({ type: 'map', map: 'mumbai' }); await until(() => P.every((c) => mapOf(c) === 'mumbai')); return { P, ids }; };
{ // three friends: two pay, the third is still on the road
  const { P, ids } = await round(3); check('everyone starts on leg 1', P.every((c) => mapOf(c) === 'mumbai'), P.map(mapOf).join());
  P[0].send({ type: 'stop', ready: true, map: 'mumbai2' }); await until(() => payer(P[2], ids[0])); check('a payment shows for everyone, nobody moves yet', payer(P[2], ids[0]) && mapOf(P[0]) === 'mumbai');
  P[1].send({ type: 'stopfor', id: ids[2] }); await new Promise((r) => setTimeout(r, 150)); check('someone who has not paid cannot pay for a friend', mapOf(P[0]) === 'mumbai' && !payer(P[0], ids[2]));
  P[1].send({ type: 'stop', ready: true, map: 'mumbai2' }); await until(() => payer(P[0], ids[1])); check('two of three paid: still waiting', mapOf(P[0]) === 'mumbai');
  P[0].send({ type: 'stopfor', id: ids[2] }); check('paying for the last friend takes everyone on', await until(() => P.every((c) => mapOf(c) === 'mumbai2')), P.map(mapOf).join());
  check('and the payments start fresh on the new leg', P.every((c) => c.last('lobby').players.every((p) => !p.stop)));
  for (const c of P) c.ws.close(); await new Promise((r) => setTimeout(r, 100));
}
{ // two friends: one pays, the other leaves the game
  code = undefined; const { P, ids } = await round(2); P[0].send({ type: 'stop', ready: true, map: 'mumbai2' }); await until(() => payer(P[0], ids[0]));
  P[1].ws.close(); check('when the only one left to pay leaves, the rest go on', await until(() => mapOf(P[0]) === 'mumbai2'), mapOf(P[0]));
  P[0].ws.close();
}
{ // a friend who paid leaves: the others still wait for the one on the road
  code = undefined; const { P, ids } = await round(3); P[0].send({ type: 'stop', ready: true, map: 'mumbai2' }); await until(() => payer(P[1], ids[0])); P[0].ws.close(); await new Promise((r) => setTimeout(r, 150));
  check('a payer leaving does not move anyone', mapOf(P[1]) === 'mumbai'); P[1].send({ type: 'stop', ready: true, map: 'mumbai2' }); P[2].send({ type: 'stop', ready: true, map: 'mumbai2' });
  check('the two left pay, and go on', await until(() => mapOf(P[1]) === 'mumbai2' && mapOf(P[2]) === 'mumbai2')); for (const c of P) c.ws.close();
}
{ // the tunnel from Rohtang to Mumbai: the same waiting, but nobody is taken past a road they have not finished
  code = undefined; const P = [], ids = [], card = (done) => ({ lvl: 1, into: 0, km: 9, badge: 'pass', done, of: 5, leg: 1 }); for (let i = 0; i < 3; i++) P.push(await client()); for (let i = 0; i < 3; i++) { P[i].send({ type: 'join', name: `P${i}`, map: 'rohtang', card: card(i === 2 ? 3 : 7) }); await until(() => P[i].last('welcome')); ids.push(P[i].last('welcome').id); P[i].send({ type: 'here', map: 'rohtang' }); }
  await until(() => P.every((c) => mapOf(c) === 'rohtang')); const rest = () => new Promise((r) => setTimeout(r, 120)); P[0].send({ type: 'stop', ready: true, map: 'mumbai' }); check('tunnel: one is in, the others can see it', await until(() => payer(P[2], ids[0])) && mapOf(P[0]) === 'rohtang');
  P[0].send({ type: 'stopfor', id: ids[2] }); await rest(); check('tunnel: a friend who has not finished Rohtang is not taken along', !payer(P[0], ids[2])); P[0].send({ type: 'stop', ready: false, map: 'mumbai' }); check('tunnel: going back to help', await until(() => !payer(P[1], ids[0])));
  P[0].send({ type: 'stop', ready: true, map: 'mumbai' }); P[0].send({ type: 'stopfor', id: ids[1] }); check('tunnel: one who has finished it can be brought along', await until(() => payer(P[2], ids[1])) && mapOf(P[0]) === 'rohtang');
  P[2].send({ type: 'finish', map: 'rohtang', card: card(7) }); P[2].send({ type: 'stop', ready: true, map: 'mumbai' }); check('tunnel: the last one is in, everyone goes on to Mumbai', await until(() => P.every((c) => mapOf(c) === 'mumbai')), P.map(mapOf).join()); for (const c of P) c.ws.close();
}
server.close(); console.log(fail ? `${fail} FAILED` : 'all passed'); process.exit(fail ? 1 : 0);
