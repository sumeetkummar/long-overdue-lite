// Co-op host: serves the built game and runs private lobbies of up to four players, each with its own code.
// It only ever hands out the files in dist/, and every message is checked before it is passed on.
//   node server/host.mjs [--open] [--online] [--local] [--cloud] [--port=5190]
import lookup, { Resolver } from 'node:dns/promises';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { randomInt } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { okName } from '../src/names.js'; // lite: only generated driver names, never typed ones
import { WebSocketServer } from 'ws';
import { ROUTE, stepOf, team } from '../src/journey.js';

export const MAX = 4, LOBBIES = 5, STATE_BYTES = 120, VOICE_BYTES = 644; // voice: see src/voice.js
const LETTERS = 'BCDFGHJKMNPQRTVWXYZ2346789', CODE = new RegExp(`^[${LETTERS}]{4}$`), TRIES = 12, PATIENCE = 600000; // codes have no look-alikes such as 0 and O; wrong codes and new lobbies allowed per address in ten minutes
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', glb: 'model/gltf-binary', woff2: 'font/woff2', woff: 'font/woff', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', mp3: 'audio/mpeg', webmanifest: 'application/manifest+json' };

export function createHost(dist, { grace = 120000 } = {}) { // grace: how long an empty lobby waits for people to come back
  // --- files: read once into a fixed list, so no request can reach anything else on this PC
  const files = new Map(), walk = (dir, url) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      if (f.isDirectory()) { walk(path.join(dir, f.name), `${url}${f.name}/`); continue; }
      const raw = fs.readFileSync(path.join(dir, f.name)), ext = path.extname(f.name).slice(1);
      files.set(url + f.name, { raw, gz: /html|js|css|glb|svg/.test(ext) ? zlib.gzipSync(raw) : null, type: TYPES[ext] || 'application/octet-stream', keep: url.startsWith('/assets/') });
    }
  };
  walk(dist, '/'); files.set('/', files.get('/index.html'));
  const server = http.createServer((q, r) => {
    if (q.method === 'GET' && q.url === '/status') { r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }).end(JSON.stringify({ players: [...rooms.values()].reduce((n, r) => n + r.seats.filter(Boolean).length, 0), max: MAX * LOBBIES, map: null, lobbies: rooms.size })); return; } // for the Netlify page
    const f = files.get((q.url || '/').split('?')[0]); if (!f || !/^(GET|HEAD)$/.test(q.method)) { r.writeHead(404).end('Not found'); return; }
    const gz = f.gz && /\bgzip\b/.test(q.headers['accept-encoding'] || ''), body = gz ? f.gz : f.raw;
    r.writeHead(200, { 'content-type': f.type, 'content-length': body.length, 'cache-control': f.keep ? 'public, max-age=31536000, immutable' : 'no-cache', 'x-content-type-options': 'nosniff', vary: 'accept-encoding', ...(gz && { 'content-encoding': 'gzip' }) });
    r.end(q.method === 'HEAD' ? undefined : body);
  });

  // --- players
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false }), rooms = new Map(), shared = { urls: [], tunnel: null, rooms, wss };
  const hostOf = (s) => { try { return new URL(s).host; } catch { return null; } };
  server.on('upgrade', (q, sock, head) => {
    sock.on('error', () => {});
    if (q.url !== '/coop' || hostOf(q.headers.origin) !== q.headers.host || wss.clients.size >= 48) { sock.destroy(); return; } // other websites may not connect
    wss.handleUpgrade(q, sock, head, (ws) => welcome(ws, q));
  });
  const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  const plan = (r) => { const l = waiters(r); return l.length > 1 && !r.seats.some(Boolean) ? team(l.map((w) => ({ card: w.card, skip: w.wait.skip }))) : { i: -1, id: null }; }; // the road the people in the lobby should drive: the earliest one that somebody still needs. Alone, it is your own choice
  const aim = (r) => { const t = plan(r); if (t.id !== r.aim) { r.aim = t.id; if (t.id) r.map = t.id; } }; // picked for them whenever it changes; the host may go back to an earlier road, not on to a later one
  const lobby = (r) => { // tell everyone in this lobby who is here
    aim(r);
    const players = r.seats.flatMap((s, id) => s ? [{ id, name: s.name, car: s.car, mic: s.mic, radio: s.radio, on: s.on, doze: !!s.doze, stop: s.stop, done: s.ws.card?.done, of: s.ws.card?.of }] : []), l = waiters(r); r.idle = players.length || l.length ? 0 : r.idle || Date.now();
    for (const ws of r.members) send(ws, { type: 'lobby', code: r.code, waiting: l.map((w) => ({ id: w.wait.id, mic: w.wait.mic, name: w.wait.name, car: w.wait.car, ready: w.wait.ready, skip: !!w.wait.skip, card: w.card || null, you: w === ws })), traffic: r.traffic, players, max: MAX, map: r.map, parked: r.parked, host: ws.local, urls: ws.local ? shared.tunnel ? [shared.tunnel] : shared.urls : undefined });
  };
  // --- lobbies: nothing lists them, so only people with the code get in
  const close = (r) => { rooms.delete(r.code); for (const ws of r.members) { ws.room = null; ws.wait = null; ws.seat = -1; send(ws, { type: 'no', why: 'gone' }); } r.members.clear(); };
  const make = (code) => {
    if (rooms.size >= LOBBIES) { const old = [...rooms.values()].filter((r) => r.idle && Date.now() - r.idle > Math.min(15000, grace)).sort((a, b) => a.idle - b.idle)[0]; if (!old) return null; close(old); } // an empty one makes way
    while (!code || rooms.has(code)) code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    const r = { code, seats: Array(MAX).fill(null), members: new Set(), time: null, map: null, aim: null, traffic: null, parked: false, idle: Date.now() }; rooms.set(code, r); return r;
  };
  const enter = (ws, r) => { leave(ws); ws.room = r; r.members.add(ws); lobby(r); };
  const roll = (r) => { const l = r.seats.filter(Boolean); if (!l.length || !NEXT[r.map] || l.some((s) => !s.stop || s.to !== l[0].to)) return false; r.map = l[0].to; for (const s of l) s.stop = false, s.to = null; lobby(r); return true; }; // everyone is ready, and going the same way: on to the next leg
  const leave = (ws) => { const r = ws.room; if (!r) return; if (ws.seat >= 0) r.seats[ws.seat] = null; ws.seat = -1; ws.wait = null; ws.room = null; r.members.delete(ws); if (!roll(r)) lobby(r); };
  const tries = new Map(), spent = (ws) => { const t = tries.get(ws.from); return !!t && t.n >= TRIES && Date.now() < t.until; }, spend = (ws) => { const t = tries.get(ws.from); if (!t || Date.now() > t.until) tries.set(ws.from, { n: 1, until: Date.now() + PATIENCE }); else t.n++; };
  const num = (v, lo, hi) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : lo, okCard = (c) => c && typeof c === 'object' ? { lvl: num(c.lvl, 1, 9999), into: num(c.into, 0, 999), km: num(c.km, 0, 9999999), badge: ['learner', 'hauler', 'ghat', 'pass', 'highway', 'shortcut', 'valley'].includes(c.badge) ? c.badge : 'learner', of: num(c.of, 0, ROUTE.length), leg: num(c.leg, 1, 5), done: num(c.done, 0, 2 ** ROUTE.length - 1) } : null; // a driving licence for the lobby: only numbers and a known badge pass
  const okCar = (v) => ['truck', 'chikoo', 'jamun'].includes(v) ? v : 'truck', okTraffic = (v) => ['off', 'some', 'busy'].includes(v), okMap = (v) => ['valley', 'gata', 'rohtang', 'mumbai', 'mumbai2', 'mumbai3', 'mumbai4', 'mumbai5', 'home1', 'home2'].includes(v), NEXT = { rohtang: ['mumbai'] /* through the Atal Tunnel */, mumbai: ['mumbai2'], mumbai2: ['mumbai3'], mumbai3: ['mumbai4'], mumbai4: ['mumbai5'], mumbai5: ['mumbai', 'home1'], home1: ['home2'], home2: ['home1', 'mumbai'] } /* trips: which legs can follow which; at Tiger's Point, the trip again or the shortcut home */, tidy = (v) => [...String(v ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, 10).join('');
  const wheel = (seats, on) => { const i = seats.findIndex((s) => s && s.on === on && !s.doze); return i < 0 ? seats.findIndex((s) => s && s.on === on) : i; }; // whose computer drives the traffic on this road: the first one there with the game in view. The same rule as `drives` in src/coop.js
  // the lobby, before anyone drives: nobody needs to be at the host's computer
  const circle = (ws) => { if (ws.seat >= 0) return { me: ws.seat, all: ws.room.seats }; if (!ws.wait) return null; const all = Array(MAX).fill(null); for (const w of waiters(ws.room)) all[w.wait.id] = w.wait; return { me: ws.wait.id, all }; }; // who can talk to each other: the drivers, or the people in the lobby
  let turn = 0; const waiters = (r) => [...r.members].filter((w) => w.wait && w.readyState === 1).sort((a, b) => a.wait.n - b.wait.n);
  const leads = (ws) => waiters(ws.room)[0] === ws; // the first to join is the host: picks the map and starts. If they leave, the next in line takes over
  shared.announce = () => { for (const r of rooms.values()) lobby(r); };
  function welcome(ws, q) {
    // the person hosting is whoever plays on this PC; tunnels also arrive from this PC but carry forwarding headers
    ws.local = /^(::1|127\.|::ffff:127\.)/.test(q.socket.remoteAddress || '') && /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(q.headers.host) && !q.headers['x-forwarded-for'] && !q.headers['cf-connecting-ip'];
    ws.from = String(q.headers['cf-connecting-ip'] || q.headers['x-forwarded-for'] || q.socket.remoteAddress || '').split(',')[0].trim(); ws.room = null;
    ws.seat = -1; ws.alive = true; ws.count = 0; ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {});
    ws.on('message', (data, binary) => {
      if (++ws.count > 220) { ws.terminate(); return; } // per second; the game sends about 31, voice through the host 25 more
      if (binary) {
        if (data.length === VOICE_BYTES) { // voice for friends who cannot be reached directly; byte 2 says which
          const c = circle(ws); if (!c || data.readUInt16LE(0) !== 0x4f56 || !c.all[c.me]?.mic) return; const out = Buffer.allocUnsafe(VOICE_BYTES + 4); out.writeUInt32LE(c.me, 0); data.copy(out, 4);
          c.all.forEach((s, i) => { if (s && i !== c.me && data[2] >> i & 1 && s.ws.readyState === 1 && s.ws.bufferedAmount < 16384) s.ws.send(out); }); return;
        }
        if (ws.seat < 0) return; const { seats } = ws.room;
        const cars = data.length !== STATE_BYTES; if (cars && (data.length < 4 || data.length > 388 || data.length % 8 !== 4 || data.readUInt16LE(0) !== 0x5452 || data.readUInt16LE(2) * 8 + 4 !== data.length || ws.seat !== wheel(seats, seats[ws.seat].on))) return; // up to 48 vehicles (FULL in src/traffic.js), from one player on each road
        if (!cars) for (let i = 0; i < STATE_BYTES; i += 4) if (!Number.isFinite(data.readFloatLE(i))) return;
        const out = Buffer.allocUnsafe(data.length + 4); out.writeUInt32LE(ws.seat, 0); data.copy(out, 4);
        for (const s of seats) if (s && s.ws !== ws && s.ws.readyState === 1 && s.ws.bufferedAmount < 16384) s.ws.send(out); return; // a slow friend skips updates instead of falling behind
      }
      let m; try { m = JSON.parse(data); } catch { return; } if (!m || typeof m !== 'object' || (data.length > 512 && m.type !== 'rtc')) return;
      if (m.type === 'ping') { send(ws, { type: 'pong', t: +m.t || 0 }); if (ws.seat >= 0 && Number.isFinite(m.ms) && m.ms >= 0) Object.assign(ws.room.seats[ws.seat], { ms: Math.min(999, Math.round(m.ms)), at: Date.now() }); } // each player reports their own round trip
      else if (m.type === 'create') { const r = spent(ws) ? null : make(); if (!r) { send(ws, { type: 'no', why: spent(ws) ? 'tries' : 'busy' }); return; } spend(ws); enter(ws, r); }
      else if (m.type === 'enter') { // back: you were in this lobby before, so if the server has restarted since, it opens again
        const code = String(m.code ?? '').toUpperCase(); if (spent(ws)) { send(ws, { type: 'no', why: 'tries' }); return; } let r = rooms.get(code); if (r && r === ws.room) { lobby(r); return; }
        if (!r) { spend(ws); if (m.back === true && CODE.test(code)) r = make(code); } if (!r || r.members.size >= 12) { send(ws, { type: 'no', why: r ? 'crowd' : 'none' }); return; } enter(ws, r);
      }
      else if (m.type === 'leave') leave(ws);
      else if (ws.room) play(ws, m);
    });
    ws.on('close', () => leave(ws)); send(ws, { type: 'hello', max: MAX });
  }
  function play(ws, m) { // messages for people in a lobby; they reach nobody outside it
    const { room } = ws, { seats } = room;
    if (m.type === 'map') { const t = plan(room); if (okMap(m.map) && (seats.some(Boolean) ? ws.local : leads(ws)) && !(t.i >= 0 && stepOf(m.map) > t.i)) room.map = m.map; lobby(room); } // while people drive, only the host's computer can move everyone
    else if (m.type === 'traffic') { if (okTraffic(m.level) && leads(ws)) room.traffic = m.level; lobby(room); }
    else if (m.type === 'wait' && ws.seat < 0) { if (m.card !== undefined) ws.card = okCard(m.card);
      const others = waiters(room).filter((w) => w !== ws); if (seats.some(Boolean)) { ws.wait = null; lobby(room); return; } // already driving: no lobby, just join
      if (!ws.wait && others.length >= MAX) { send(ws, { type: 'full' }); return; }
      if (!others.length && !ws.wait) { if (okMap(m.map)) room.map = m.map; if (okTraffic(m.traffic)) room.traffic = m.traffic; } /* the first one in brings their own choice */ ws.wait = { ws, n: ws.wait?.n ?? ++turn, mic: !!ws.wait?.mic, id: ws.wait?.id ?? [0, 1, 2, 3].find((i) => !others.some((w) => w.wait.id === i)), name: okName(m.name) || 'Friend', car: okCar(m.car), ready: m.ready === true, skip: !!ws.wait?.skip }; lobby(room);
    } else if (m.type === 'skip' && ws.wait) { ws.wait.skip = m.on === true; lobby(room); } // "go ahead without me", for one drive: only the player who is behind can say it
    else if (m.type === 'go' && ws.wait && !seats.some(Boolean)) {
      const l = waiters(room), map = room.map; if (l[0] !== ws || !map || l.some((w, i) => i && !w.wait.ready)) { lobby(room); return; }
      const t = team(l.map((w) => ({ card: w.card, skip: w.wait.skip }))), to = map === t.id ? t.start : map; /* a trip goes on from the leg the one furthest behind has reached */ room.parked = false; room.map = to; for (const w of l) { w.wait = null; send(w, { type: 'go', map: to }); } lobby(room);
    }
    else if (m.type === 'back' && ws.seat >= 0) { // from the road to the lobby, to pick another map: the first seat takes everyone, the others can only ask
      const first = seats.findIndex(Boolean); if (ws.seat !== first) { send(seats[first].ws, { type: 'ask', from: ws.seat }); return; }
      const all = seats.map((s, id) => s && { ...s, id }).filter(Boolean); seats.fill(null); room.parked = true;
      for (const s of all) { s.ws.seat = -1; s.ws.wait = { ws: s.ws, n: ++turn, mic: s.mic, id: s.id, name: s.name, car: s.car, ready: false }; send(s.ws, { type: 'back' }); } lobby(room);
    }
    else if (m.type === 'finish' && ws.seat >= 0 && ws.card && stepOf(m.map) >= 0 && stepOf(m.map) === stepOf(seats[ws.seat].on)) { // they drove a road to its end for the first time: the others get to know, once
      const c = okCard(m.card); if (c) { const { lvl, into, km, badge } = c; Object.assign(ws.card, { lvl, into, km, badge }); } /* the licence as it is now, with this road's kilometres */ const bit = 1 << stepOf(m.map); if (ws.card.done & bit) return; ws.card.done |= bit; lobby(room); for (const s of seats) if (s && s.ws !== ws) send(s.ws, { type: 'finish', from: ws.seat, map: ROUTE[stepOf(m.map)] });
    }
    else if (m.type === 'join' && ws.seat < 0) { if (m.card !== undefined) ws.card = okCard(m.card);
      let id = ws.local && !seats[0] ? 0 : seats.findIndex((s, i) => i && !s); if (id < 0 && !seats[0]) id = 0; if (Number.isInteger(m.seat) && m.seat >= 0 && m.seat < MAX && !seats[m.seat]) id = m.seat; /* the colour you had in the lobby */ if (id < 0) { send(ws, { type: 'full' }); return; } // all four seats are for anyone; this computer is often only hosting
      if (okMap(m.map) && !room.map) room.map = m.map;
      ws.wait = null; ws.seat = id; seats[id] = { ws, car: okCar(m.car), mic: false, radio: -1, on: okMap(m.map) ? m.map : room.map, stop: false, name: okName(m.name) || (id ? `Player ${id + 1}` : 'Host') };
      send(ws, { type: 'welcome', id, time: room.time }); lobby(room);
    } else if (m.type === 'emote' && Number.isInteger(m.e) && m.e >= 0 && m.e < 6) { const c = circle(ws), now = Date.now(); if (c && !(ws.emoted > now - 700)) { ws.emoted = now; c.all.forEach((s, i) => { if (s && i !== c.me) send(s.ws, { type: 'emote', from: c.me, e: m.e }); }); } } // lite: no chat or voice, only six emotes, one every .7 s at most
    else if (false && m.type === 'mic' && circle(ws)) { const s = ws.seat >= 0 ? seats[ws.seat] : ws.wait, on = m.on === true; if (s.mic !== on) { s.mic = on; lobby(room); } }
    else if (false && m.type === 'rtc' && Number.isInteger(m.to) && m.d && typeof m.d === 'object') { const c = circle(ws); if (c && m.to !== c.me && c.all[m.to]) send(c.all[m.to].ws, { type: 'rtc', from: c.me, d: m.d }); } // only ever to the player it is for
    else if (m.type === 'help' && ws.seat >= 0 && Number.isInteger(m.to) && m.to !== ws.seat && seats[m.to]) send(seats[m.to].ws, { type: 'help', from: ws.seat, hit: m.hit === true }); // a hand with the repairs
    else if (m.type === 'fuel' && ws.seat >= 0 && Number.isInteger(m.to) && m.to !== ws.seat && seats[m.to]) send(seats[m.to].ws, { type: 'fuel', from: ws.seat }); // a share of fuel, always the same amount
    else if (m.type === 'radio' && ws.seat >= 0 && Number.isInteger(m.n) && m.n >= -1 && m.n < 20) { if (seats[ws.seat].radio !== m.n) { seats[ws.seat].radio = m.n; lobby(room); } } // what is on in this truck, -1 for off; whoever drives near it streams the station themselves
    else if (m.type === 'doze' && ws.seat >= 0) { const s = seats[ws.seat], on = m.on === true; if (!!s.doze !== on) { s.doze = on; lobby(room); } } // the game is in the background there and stands still: someone else takes over the traffic
    else if (m.type === 'here' && ws.seat >= 0) { if (okMap(m.map) && seats[ws.seat].on !== m.map) { seats[ws.seat].on = m.map; lobby(room); } } // which leg of the trip this truck is on
    else if (m.type === 'stop' && ws.seat >= 0) { const s = seats[ws.seat]; s.stop = m.ready === true && s.on === room.map && !!NEXT[room.map]?.includes(m.map); s.to = s.stop ? m.map : null; if (!roll(room)) lobby(room); } // ready to leave the fuel stop
    else if (m.type === 'stopfor' && ws.seat >= 0 && seats[ws.seat]?.stop) { const t = seats[+m.id]; if (t && t.on === room.map && (room.map !== 'rohtang' || t.ws.card?.done >> stepOf('rohtang') & 1)) { /* nobody is taken through the tunnel past a road they have not finished */ t.stop = true; t.to = seats[ws.seat].to; if (!roll(room)) lobby(room); } } // someone who has paid the toll pays it for a friend who is taking too long
    else if (m.type === 'gather' && ws.seat >= 0 && ws.seat === seats.findIndex(Boolean) && NEXT[room.map]) { for (const s of seats) if (s && s.ws !== ws && !s.stop) send(s.ws, { type: 'gather' }); }
    else if (m.type === 'time' && ws.seat >= 0 && ws.seat === seats.findIndex(Boolean) && Number.isFinite(m.h) && m.h >= 0 && m.h < 24) { room.time = m.h; for (const s of seats) if (s && s.ws !== ws) send(s.ws, { type: 'time', h: m.h }); }
  }
  const rate = setInterval(() => { for (const ws of wss.clients) ws.count = 0; }, 1000);
  const beat = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
    const now = Date.now(); for (const r of [...rooms.values()]) if (r.idle && !r.members.size && now - r.idle > grace) close(r); for (const [k, t] of tries) if (now > t.until) tries.delete(k); }, Math.min(5000, grace));
  const pulse = setInterval(() => { for (const { seats } of rooms.values()) { if (!seats.some(Boolean)) continue; const ms = seats.map((s) => s && Date.now() - s.at < 7000 ? s.ms : null); for (const s of seats) if (s && s.ws.bufferedAmount < 16384) send(s.ws, { type: 'pings', ms }); } }, 2000); // null: not heard from lately
  server.on('close', () => { clearInterval(pulse); clearInterval(rate); clearInterval(beat); });
  return { server, shared };
}

// Tells the Netlify page where the game is; an empty link means closed. See tools/doorway.mjs.
export async function post({ page, key }, url, wait = 8000) { try { return (await fetch(new URL('/api/coop', page), { method: 'POST', headers: { 'x-coop-key': key }, body: JSON.stringify({ url }), redirect: 'error', signal: AbortSignal.timeout(wait) })).status; } catch { return 0; } }

// A new tunnel's name takes a few seconds to exist, and a phone that asks too early remembers "not found" for a minute. So ask the name's own server, which remembers nothing, until it is there
export async function named(host, patience = 25000) {
  const end = Date.now() + patience, ask = new Resolver({ timeout: 2000, tries: 1 }); try { const ns = (await lookup.resolveNs(host.split('.').slice(-2).join('.')))[0]; ask.setServers(await lookup.resolve4(ns)); } catch { return false; }
  for (;;) { try { if ((await ask.resolve4(host)).length) return true; } catch { /* not there yet */ } if (Date.now() > end) return false; await new Promise((r) => setTimeout(r, 1000)); }
}

// Wi-Fi and Ethernet addresses first, virtual adapters last
export const addresses = (nets = os.networkInterfaces()) => Object.entries(nets).flatMap(([n, l]) => (l || []).filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => ({ ip: a.address, rank: (/vEthernet|VirtualBox|VMware|WSL|Docker|Hyper-V|Tailscale|VPN/i.test(n) ? 10 : 0) + (a.address.startsWith('192.168.') ? 0 : 1) }))).sort((a, b) => a.rank - b.rank).map((a) => a.ip);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => process.argv.includes(`--${n}`), online = arg('online'), cloud = arg('cloud'), root = fileURLToPath(new URL('../', import.meta.url)), dist = path.join(root, 'dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) { console.log('The game has not been built yet. Run Host.bat, or: npm run host'); process.exit(1); }
  let port = +(process.argv.find((a) => a.startsWith('--port='))?.slice(7) || (cloud && process.env.PORT) || 5190), tries = 0, tunnel = null; const { server, shared } = createHost(dist);
  server.on('error', (e) => { if (e.code === 'EADDRINUSE' && !cloud && tries++ < 8) server.listen(++port, bind); else { console.log(`Could not start: ${e.message}`); process.exit(1); } });
  const bind = online || arg('local') ? '127.0.0.1' : '0.0.0.0'; // online play goes through the tunnel only
  server.on('listening', () => {
    if (cloud) { console.log(`Long Overdue is running on port ${port}`); return; } // on a hosting service: it has its own address, and nobody sits at this computer
    const me = `http://localhost:${port}`; console.log(`\n  Long Overdue co-op, private lobbies of up to ${MAX} players\n\n  You:      ${me}`);
    if (online) startTunnel(); else if (!arg('local')) { const l = addresses().map((ip) => `http://${ip}:${port}`); shared.urls = l.slice(0, 1); console.log(l.length ? `  Friends:  ${l[0]}   (same Wi-Fi)${l.length > 1 ? `\n            if that does not open, try ${l.slice(1).join(' or ')}` : ''}` : '  No network found, so friends cannot join yet.'); }
    console.log('\n  Keep this window open while you play. Close it to end the game.\n');
    if (arg('open')) spawn('explorer.exe', [me], { stdio: 'ignore' }).on('error', () => {});
  });
  server.listen(port, bind);
  let door = null; if (online) try { const d = JSON.parse(fs.readFileSync(path.join(root, 'coop-page.json'), 'utf8')); if (/^(https:\/\/|http:\/\/127\.0\.0\.1:)/.test(d.page) && d.key) door = d; } catch { /* no page set up */ }
  let posted = ''; async function tellPage(url, tries = 3) {
    const code = await post(door, url); if (shared.tunnel !== url) return; if (code === 200) { posted = url; shared.urls = [door.page]; shared.announce(); console.log(`  Join Coop is open on your page:  ${door.page}\n            (same address every time)`); return; }
    if (code !== 403 && tries > 1) { setTimeout(() => tellPage(url, tries - 1), 4000); return; } console.log(code === 403 ? '  Your Netlify page did not accept the key. Run Setup-Netlify.bat again, or send the link above.' : '  Could not reach your Netlify page. Send friends the link above instead.');
  }
  function startTunnel() {
    let seen = ''; const missing = () => console.log('\n  Online play needs Cloudflare\'s free tunnel tool. Install it once with:\n\n    winget install Cloudflare.cloudflared\n\n  then close this window and start Host-Online.bat again. You can still play on this PC.\n');
    const exe = process.env.CLOUDFLARED || ['C:/Program Files (x86)/cloudflared/cloudflared.exe', 'C:/Program Files/cloudflared/cloudflared.exe'].find((f) => fs.existsSync(f)) || 'cloudflared';
    tunnel = spawn(exe, ['tunnel', '--url', `http://127.0.0.1:${port}`], { stdio: ['ignore', 'pipe', 'pipe'] }); tunnel.on('error', missing); console.log('  Friends:  making a link...');
    const read = (d) => { if (shared.urls.length) return; seen = (seen + d).slice(-8000); const u = seen.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/); if (u) { shared.tunnel = u[0]; shared.urls = [u[0]]; shared.announce(); console.log(`  Friends:  ${u[0]}\n            (anyone with this link can join, and it changes every time)`); if (door) { console.log('  Opening your page, a few seconds...'); named(new URL(u[0]).hostname).then(() => { if (shared.tunnel === u[0]) tellPage(u[0]); }); } } };
    tunnel.stdout.on('data', read); tunnel.stderr.on('data', read); tunnel.on('exit', (c) => { if (c === null) return; const had = shared.urls.length; shared.urls = []; shared.tunnel = null; shared.announce(); if (posted) { posted = ''; post(door, ''); } console.log(had ? '  The online link has closed. Restart to get a new one.' : `  The tunnel could not start:\n${seen.split('\n').slice(-6).join('\n')}`); });
  }
  const bye = async () => { const p = posted; posted = ''; if (p) await post(door, '', 2500); tunnel?.kill(); process.exit(0); }; process.on('SIGINT', bye); process.on('SIGTERM', bye); process.on('SIGHUP', bye); process.on('exit', () => tunnel?.kill());
}
