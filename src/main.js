import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Sight } from './sight.js';
import SEEN from './sight-data.js';
import { buildTerrain, scatter, near, height, at, sectionAt, sections, clamp, lerp, WATER, MAP, MAPS, useMap, track } from './world.js';
import { Vehicle, buildColliders, autopilot, PRESETS, DT, LEVER } from './vehicle.js';
import { CARS, carOf } from './cars.js';
import { Atmosphere, STAGES, advance, stageAt, U } from './atmosphere.js';
import { terrainMeshes, propMeshes, roadMeshes, treeShadows, grass, water } from './scenery.js';
import { Effects } from './truck.js';
import { carRig } from './smallcar.js';
import { Tutor, Tips } from './tutor.js';
import { buildStops } from './toll.js';
import { Magic } from './magic.js';
import { buildPortal } from './portal.js';
import { BEAMS, SIGNALS, blinking } from './lights.js';
import { Post } from './post.js';
import { Shifter } from './shifter.js';
import { Cockpit } from './cockpit.js';
import { Sound } from './audio.js';
import { Coop, COLORS, soloGround } from './coop.js';
import { Traffic, AMOUNTS, SEND } from './traffic.js';
import { Fleet } from './fleet.js';
import { Touch, TOUCH, LITE } from './touch.js';
import { tier, setQuality, QUALITY, TIERS, measureHz, rates, savedRate, saveRate } from './quality.js';
import { Governor } from './governor.js';
import { backdrop, nightSky, cloudSea, kites } from './backdrop.js';
import { Friends, Levels } from './friends.js';
import { Voice } from './voice.js';
import { pick as pickName, okName, EMOTES, EMOTE_NAMES } from './names.js';
import { poki } from './poki.js';
import { keep } from './blocks.js';
import { Lobby } from './lobby.js';
import { Settings } from './settings.js';
import { text, attr, cls, css, hide, flags } from './still.js';
import { Radio, Nearby } from './radio.js';
import { Tank, SHARE, KEEP, VAN, RESCUE, atPump } from './fuel.js';
import { Carts } from './carts.js';
import { Driver, KM, LINE, TRIP, STOP } from './xp.js';
import { Licence, ROADS_KEY } from './licence.js';
import { Journey, ROUTE, SHORT, GUIDE, team, nextOf, stepOf } from './journey.js';
import { STAMPS, mark } from './lobby.js';
import { lift } from './opening.js';
import './cursor.js';
import { RIDES, FLOW } from './icons.js';
import { Rain } from './rain.js';
import { menu } from './menu.js';
import { door } from './door.js';
import { Photos } from './photos.js';
import { Shoot } from './shoot.js';
import { ORDER as ROADS } from './atlas.js';
import { Wear, Wrench, WEAK, stage, TURNS, REACH, NUTS, TYRES } from './damage.js';

const $ = (s) => document.querySelector(s), canvas = $('#view'), params = new URLSearchParams(location.search);
const store = { get: (k, s = localStorage) => { try { return s.getItem(k); } catch { return null; } }, set: (k, v, s = localStorage) => { try { s.setItem(k, v); } catch { /* private window */ } } };
const driven = () => { try { return JSON.parse(store.get(ROADS_KEY) || '{}') || {}; } catch { return {}; } }, journey = new Journey(store, { maps: Object.keys(MAPS), free: params.get('tutor') === '0', driven: driven() }); // the roads open one by one: finishing one opens the next (journey.js)
const REJOIN = !!store.get('washboard-rejoin', sessionStorage); // from the lobby to its road: the black stays until you are in the car, with no logo or menu on the way
{ const kept = store.get('washboard-map'), want = params.get('map') || (MAPS[kept]?.trip || kept), /* the menu shows whole trips; one you have not finished goes on from the leg you reached */ free = params.has('join') || REJOIN; useMap(free || !want || !MAPS[want] || journey.open(want) ? want && !free && MAPS[journey.from(want)] ? journey.from(want) : want : journey.next); }
const PLAIN = TOUCH && !REJOIN && !params.has('join') && !params.has('check') && !store.get('lo-drive', sessionStorage); // phones: the main menu is a picture. The map is fetched while Drive counts down, or when you go into a lobby (wake)
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

async function boot() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(52, 1, .25, MAP.far), post = Object.assign(new Post(renderer, LITE), { occlude: tier().ao }), atmos = new Atmosphere(renderer, scene, LITE), sound = new Sound(), rain = new Rain(scene, LITE);

  const loader = new GLTFLoader(), load = async (f) => {
    const out = {}; (await loader.loadAsync(`./models/${f}.glb`)).scene.traverse((o) => { if (!o.isMesh) return; const n = o.parent?.isGroup && o.parent.name && o.parent.name !== 'Scene' ? o.parent.name : o.name; (out[n] ||= []).push({ geometry: o.geometry, material: o.material }); }); return out;
  };
  let bare = PLAIN; // no map has been built yet
  const land = () => Promise.all([Promise.all([load('props'), ...(MAP.models || []).map(load)]).then((l) => Object.assign({}, ...l)), MAP.open ? load('traffic') : null]);
  let [bodies, [models, autos], stick, cabin] = await Promise.all([Promise.all(Object.keys(CARS).map(load)).then((l) => Object.fromEntries(Object.keys(CARS).map((k, i) => [k, l[i]]))), bare ? [{}, null] : land(), TOUCH ? null : load('shifter'), load('cockpit'), RAPIER.init(), document.fonts.load('700 40px "Barlow Condensed"')]);
  const have = new Set(['props', ...(MAP.models || [])]); // which model files are loaded: a trip to another map loads what it needs on the way

  // --- world
  let LAWN = +(params.get('grass') || tier().lawn[0]), TREES = tier().trees, NEAR = tier().near; // grass, and how far trees and small things are drawn: the quality picks them
  const phys = new RAPIER.World({ x: 0, y: -9.81, z: 0 }), kind = carOf(params.get('car') || store.get('long-overdue-car')).id, rigs = { [kind]: carRig(kind, bodies, scene) }, fx = new Effects(scene); phys.timestep = DT; let rig = rigs[kind]; // yours; the other one is made when you first pick it
  let terrain, props, sight, ground, things, lawn, shades, tarmac, lake, distant, fixed, barrels, solid, kegs, stones, carts, flame, glow, magic, portal; // everything that belongs to the map you are on
  let stops = null;
  // the switches on the Graphics page. What you change yourself is kept on top of what the quality brings, and is called Custom; picking a quality puts its own switches back, and Custom brings your last mix
  const EFFECTS = [['shadows', 'Shadows', 'From the sun'], ['grass', 'Grass', 'Beside the road'], ['glow', 'Glow', 'Around lamps and bright sky'], ['rays', 'Sun rays', 'When you face the sun'], ['smooth', 'Smooth edges', 'No jagged lines'], ['ao', 'Soft corners', 'Darker where things meet'], ['beams', 'Headlight beams', 'Seen in the air after dark'], ['red', 'Brake glow', 'Red light on the road'], ['mirror', 'Water reflections', 'The land in the lake'], ['blur', 'Speed blur', 'At the edges, when fast'], ['dust', 'Dust', 'Behind the wheels, in the air'], ['rain', 'Rain drops', 'The road still gets wet']];
  const gfx = { mine: (() => { try { return JSON.parse(store.get('lo-effects')) || {}; } catch { return {}; } })(), get changed() { return Object.keys(this.mine).length > 0; },
    own(k) { const low = LITE || QUALITY === 'low'; return k === 'ao' ? !low && tier().ao : ['mirror', 'blur', 'beams', 'red'].includes(k) ? !low : true; }, on(k) { return this.mine[k] ?? this.own(k); },
    set(k, on) { if (on === this.own(k)) delete this.mine[k]; else this.mine[k] = on; this.save(); this.apply(); if (k === 'ao') resize(); }, save() { store.set('lo-effects', this.changed ? JSON.stringify(this.mine) : ''); if (this.changed) store.set('lo-mix', JSON.stringify(this.mine)); },
    custom() { let mix = {}; try { mix = JSON.parse(store.get('lo-mix')) || {}; } catch {} for (const [k] of EFFECTS) if (typeof mix[k] === 'boolean' && mix[k] !== this.own(k)) this.mine[k] = mix[k]; this.save(); this.apply(); return this.changed; }, reset() { this.mine = {}; this.save(); this.apply(); },
    apply() { if (bare) return; const on = (k) => this.on(k); atmos.sun.castShadow = on('shadows'); if (shades) shades.visible = on('shadows'); lawn.visible = on('grass'); fx.pts.visible = fx.motes.visible = on('dust'); lake.userData.off = !on('mirror'); post.occlude = on('ao'); post.glow = on('glow'); post.rays = on('rays'); post.blur = on('blur'); post.beams.beams = on('beams'); post.beams.red = on('red'); post.smooth(on('smooth')); } };
  function raise(ready) { // ready: the parts ahead.js has already worked out
    terrain = ready?.terrain || buildTerrain(); props = ready?.props || scatter(); sight = LITE && SEEN[MAP.id] && params.get('ground') !== 'full' ? new Sight(MAP, SEEN[MAP.id]) : null; const pieces = MAP.slabs?.();
    ground = terrainMeshes(terrain, sight, sight ? [buildTerrain(2), buildTerrain(4)] : [], ready?.tiles); things = propMeshes(props, models); lawn = grass(LAWN, tier().lawn[1], ready?.lawn); shades = LITE ? treeShadows(props, models, things) : null; tarmac = pieces ? roadMeshes(pieces) : null;
    const hulls = Object.fromEntries(MAP.solids.filter((n) => models[n]).map((n) => [n, Float32Array.from(models[n][0].geometry.attributes.position.array)])); ({ barrels, fixed, blocks: solid } = buildColliders(RAPIER, phys, terrain, props, hulls, pieces)); soloGround(fixed); stops = buildStops({ MAP, RAPIER, phys, fixed }); scene.add(stops.group); // the repair shops and the toll
    lake = water([lawn, fx.pts, fx.motes, ...things.children.filter((o) => MAP.open ? o.isInstancedMesh && !o.userData.tall && !/Pier|Span/.test(o.userData.type) : o.userData.small)], MAP.water?.mirror !== false); scene.add(ground, things, lawn, lake); if (shades) scene.add(shades); gfx.apply(); if (tarmac) scene.add(tarmac);
    distant = !MAP.open ? [] : things.children.filter((o) => o.isInstancedMesh && (MAP.reach ? MAP.reach[o.userData.type] || o.userData.tall || o.userData.small : !/Flags|Stupa|House|Deck|Truss|Fallen/.test(o.userData.type))); // stones too far off to see
    for (const o of distant) o.userData.reach = MAP.reach?.[o.userData.type] ? MAP.reach[o.userData.type] * tier().reach : MAP.reach && o.userData.tall ? LITE ? 190 : 380 * tier().reach : o.userData.tall ? TREES : o.userData.small ? NEAR[0] : NEAR[1];
    for (const o of distant) { const t = o.userData, twin = MAP.reach?.[t.type] && models[t.type + 'Far']; t.from = t.far ? twin ? LITE ? 60 : 150 : TREES : -Infinity; /* right beside it counts as less than nothing */ if (t.far) t.reach = twin ? t.reach : 1500; else if (twin) t.reach = LITE ? 60 : 150; } // where the simple twin takes over
    stones = MAP.open ? ['RockA', 'RockB', 'RockC'].flatMap((t) => props[t] || []).flatMap((o) => { const n = near(o.x, o.z); return n && n.d < 4.2 ? [{ x: o.x, z: o.z, s: n.s, r: o.s * .8 }] : []; }) : [];
    carts = MAP.trip ? new Carts(RAPIER, phys, scene, things, props.Cart, LITE) : null;
    kegs = barrels.map((b) => { const m = new THREE.Mesh(models.Barrel[0].geometry, things.userData.mats.solid); m.castShadow = m.receiveShadow = true; scene.add(m); return { b, m }; });
    magic = MAP.magic ? new Magic({ MAP, props, height, near, LITE, sound }) : null; if (magic) things.add(magic.group); portal = MAP.portal ? buildPortal({ MAP, RAPIER, phys, fixed, models: { ...models, ...(autos || {}) } }) : null; if (portal) things.add(portal.group); /* a tunnel off the diversion below loop 1 of Rohtang, to the next trip */ // the shortcut home: fireflies, the cloud, the waterfalls...
    flame = glow = null; if (MAP.fire) { const f = MAP.fire, g = flame = new THREE.Group(); g.position.set(f.x, f.y + .1, f.z); for (const [r, h, c] of [[.34, .95, '#ff6a12'], [.2, .65, '#ffd27a']]) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.geometry.translate(0, h / 2, 0); g.add(m); } const l = g.userData.light = new THREE.PointLight('#ff8a3a', 0, 16, 1.5); l.position.y = 1; g.add(l); things.add(g); glow = lightsBelow(f); if (glow) things.add(glow); { const q = MAP.stop, a = MAP.on(q.s), b = MAP.on(q.s, -(a.w + 30)), d = Math.hypot(b.x - a.x, b.z - a.z); things.add(backdrop(f, (b.x - a.x) / d, (b.z - a.z) / d, f.y - 280)); things.add(g.userData.sky = nightSky(f, (b.x - a.x) / d, (b.z - a.z) / d)); const dx = (b.x - a.x) / d, dz = (b.z - a.z) / d; things.add(cloudSea(f, dx, dz), g.userData.kites = kites(f, dx, dz));
      { const side = Math.sign(near(q.bay(0).x, q.bay(0).z)?.lat || -1), w = MAP.on(q.s).w, warm = new THREE.MeshBasicMaterial({ color: '#ffd08a' }), pole = new THREE.MeshStandardMaterial({ color: '#3b2f25' }), lamps = g.userData.lamps = []; // strings of bulbs over the two chai stalls
        for (const su of [26, -26]) { const at = (u, l) => { const o = MAP.on(q.s + su + u, side * (w + l)); return new THREE.Vector3(o.x, height(o.x, o.z), o.z); }, A = at(-3.2, 35.2), B = at(3.2, 35.2), s0 = new THREE.Group(); things.add(s0);
          for (const E of [A, B]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 2.9, 6), pole); m.position.set(E.x, E.y + 1.45, E.z); s0.add(m); }
          for (let i = 0; i <= 9; i++) { const k = i / 9, m = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 6), warm); m.position.lerpVectors(A, B, k); m.position.y += 2.8 - .35 * Math.sin(k * Math.PI); s0.add(m); }
          const l = new THREE.PointLight('#ffb866', 0, 11, 1.6); l.position.lerpVectors(A, B, .5); l.position.y += 2.3; s0.add(l); lamps.push(l); } } } } // the campfire at the end of the trip, and the valley's lights far below
  }
  function lightsBelow(f) { // towns, villages and the roads between them on the valley floor, lit after dark
    const q = MAP.stop, r = MAP.on(q.s), o = MAP.on(q.s, -(r.w + 30)), d = Math.hypot(o.x - r.x, o.z - r.z), ox = (o.x - r.x) / d, oz = (o.z - r.z) / d, R = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    const pos = [], col = [], warm = new THREE.Color('#ffb057'), white = new THREE.Color('#fff2d6'), eye = MAP.on(q.s, -(r.w + 46)), seen = (x, y, z) => { const dx = x - eye.x, dz = z - eye.z, dy = y - eye.y - 3, D = Math.hypot(dx, dz); for (let t = 12; t < D - 10; t += 12) if (height(eye.x + dx * t / D, eye.z + dz * t / D) > eye.y + 3 + dy * t / D) return false; return true; }, add = (x, z, i) => { const y = height(x, z); if (y > f.y - 25 || !seen(x, y + 2, z)) return; /* only what you can see from the fence */ pos.push(x, y + 2, z); (R(i * 3.7) < .22 ? white : warm).toArray(col, col.length); };
    const towns = []; for (let t = 0; t < 40; t++) { const dist = 300 + 380 * R(t + .5) ** 1.1, /* on the valley floor, in front of the ridges */ lat = (R(t + 7.3) - .5) * dist * 1.6, c = { x: f.x + ox * dist - oz * lat, z: f.z + oz * dist + ox * lat, n: 25 + (R(t + 3.1) * (t < 3 ? 260 : 90) | 0), w: 25 + dist * .035 }; towns.push(c); }
    let i = 0; for (const c of towns) for (let k = 0; k < c.n; k++, i++) { const a = R(i + .11) * 6.283, m = c.w * Math.sqrt(-2 * Math.log(1 - .98 * R(i + .37))) * .6; add(c.x + Math.cos(a) * m, c.z + Math.sin(a) * m, i); }
    for (let t = 0; t < towns.length - 1; t += 2) { const a = towns[t], b = towns[t + 1], n = Math.hypot(b.x - a.x, b.z - a.z) / 22 | 0; for (let k = 1; k < n; k++, i++) { const u = k / n, bend = Math.sin(u * Math.PI) * 60 * (R(t) - .5); add(a.x + (b.x - a.x) * u - (b.z - a.z) / n * bend * .02, a.z + (b.z - a.z) * u + (b.x - a.x) / n * bend * .02, i); } }
    if (!pos.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('flick', new THREE.Float32BufferAttribute(pos.filter((_, j) => j % 3 === 0).map((_, j) => R(j + .73) < .18 ? 1 : 0), 1)); /* about one in six lights twinkles */
    const dot = document.createElement('canvas'); dot.width = dot.height = 32; const x = dot.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(.25, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    const lm = new THREE.PointsMaterial({ size: 2.5, sizeAttenuation: false, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); lm.onBeforeCompile = (sh) => { sh.uniforms.uTime = U.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float flick; uniform float uTime;').replace('#include <color_vertex>', '#include <color_vertex>\nfloat ph = position.x * .37 + position.z * .21; vColor *= 1. - flick * .85 * smoothstep(.2, .9, .5 + .5 * sin(uTime * (1.7 + fract(ph) * 2.5) + ph) * sin(uTime * .9 + ph * 3.));'); }; /* the twinkling ones dim and brighten at their own pace */ const p = new THREE.Points(g, lm); p.frustumCulled = false; return p;
  }
  function lower() { // take the old map down. Models are shared between maps, so their shapes stay; returns the materials, which go last so that shaders need not be made again
    if (stops) { scene.remove(stops.group); stops.dispose(); stops = null; }
    const mats = new Set(); for (const g of [ground, things, lawn, shades, tarmac, lake]) { if (!g) continue; scene.remove(g); g.traverse((o) => { if (!o.isMesh) return; if (o.isInstancedMesh) { o.dispose(); if (o.geometry.attributes.aTint) o.geometry.dispose(); } else o.geometry.dispose(); mats.add(o.material); }); } lake.dispose?.(); carts?.dispose(); for (const { m } of kegs) scene.remove(m); for (const b of barrels) phys.removeRigidBody(b); phys.removeRigidBody(fixed); return mats;
  }
  if (!bare) raise(); const car = new Vehicle(RAPIER, phys, kind); car.beam = 0; car.signal = 0; // lights off, no indicator: you turn them on when it gets dark
  const side = V(), pan = (v) => { if (!v.pose) return 0; const x = side.set(v.pose.p.x, v.pose.p.y, v.pose.p.z).project(camera).x * (side.z < 1 ? 1 : -1); return Number.isFinite(x) ? x : 0; };
  const traffic = new Traffic(RAPIER, phys, { horn: (v, d) => sound.horn(v.type, d, pan(v)), over: (v) => { if (S.playing && !S.pilot) note(`Overtook ${v.T.name}`); }, bump: (v) => { if (S.playing) { note(`Bumped ${v.T.name}`); if (sound.c) sound.hit(3); } }, ram: (v) => rammed(v), passed: (v) => { if (S.playing && !S.pilot) note(`${v.T.name[0].toUpperCase() + v.T.name.slice(1)} went by. Of course it did`, 2600); } }), cars = () => autos && new Fleet({ ...models, ...autos }, scene); let fleet = cars();
  traffic.stones = stones;

  // --- state and input
  const S = { playing: false, cam: 0, slow: false, rate: 1, pilot: true, hud: true, t: 0, acc: 0, fade: 0, lamps: 0, exposure: atmos.time.exp }, keys = new Set();
  const CAMS = ['Chase', 'Suspension', 'Bonnet', 'Roadside', 'Drone', 'Cockpit'], ORDER = [0, 5, 1, 2, 3, 4];
  const note = (s, ms = 1600) => { const n = $('#note'); n.textContent = s; n.classList.add('on'); clearTimeout(note.t); note.t = setTimeout(() => n.classList.remove('on'), ms); };
  const setup = (id) => { car.tune = { ...car.C.presets[id] }; document.querySelectorAll('#setups button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === id)); sliders.forEach((s) => s.sync()); };
  // --- co-op: only there when the page comes from a host (Host.bat)
  function emote(id, e) { // a friend, or you, said something with an emote: it pops up over their licence, car tag and name in the list
    const g = EMOTES[e]; if (!g) return; const o = friends.get(coop.remotes.get(id));
    for (const box of [$(`#plates [data-id="${id}"]`), ...pals.of(id), o?.tag]) { if (!box) continue; box.querySelector(':scope > .emote')?.remove(); const b = document.createElement('span'); b.textContent = g; b.className = 'emote'; b.setAttribute('aria-hidden', 'true'); box.append(b); setTimeout(() => b.remove(), 2200); }
    const list = S.waiting ? lobby.list || [] : coop.players, mine = S.waiting ? list.find((w) => w.you)?.id : coop.id; $('#emoteSay').textContent = `${id === mine ? 'You' : list.find((w) => w.id === id)?.name || 'A friend'}: ${EMOTE_NAMES[e]}`;
  }
  const shout = (e) => { const me = S.waiting ? lobby.list?.find((w) => w.you)?.id : coop.id; if (!Number.isInteger(me) || me < 0) return; coop.send({ type: 'emote', e }); emote(me, e); };
  for (const bar of document.querySelectorAll('.emotes')) EMOTES.forEach((g, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = g; b.setAttribute('aria-label', EMOTE_NAMES[i]); b.title = EMOTE_NAMES[i]; b.onclick = () => { shout(i); b.blur(); }; bar.append(b); });
  const friends = new Map(), crew = () => [...coop.remotes.values()].filter((r) => r.live);
  const time = (h) => { if (!Number.isFinite(h)) return; const d = Math.abs(h - atmos.hour); if (Math.min(d, 24 - d) > .02) atmos.at(h); }, tell = () => { S.told = 0; coop.send({ type: 'time', h: atmos.hour }); };
  const coop = new Coop({ RAPIER, world: phys, car, on: { pings: () => pings(), card: () => licence.card(), finish: (from, map) => friendFinished(from, map), help: (from, hit) => helped(from, hit), fuel: (from) => poured(from),
    back() { park(); Object.assign(S, { waiting: true, ready: false, online: false, greet: false, pick: MAP.id, seat: undefined }); enter(); }, // the lobby message that follows puts everyone in their place. The licence goes along: the drive added kilometres, XP and maybe a badge to it
    ask(from) { const who = coop.players.find((p) => p.id === from)?.name; if (who && S.playing) note(`${who} wants to go back to the lobby. ${TOUCH ? 'It is in the menu' : 'Press Esc'}`, 5000); },
    arrive(r) { const g = carRig(r.kind, bodies, scene, { color: COLORS[r.id], beam: false }), tag = document.createElement('div'); g.body.visible = false; tag.textContent = r.name; tag.append(document.createElement('i'), el('div', '', 'dm none')); tag.lastChild.append(el('i', '')); tag.style.setProperty('--c', COLORS[r.id]); $('#tags').append(tag); friends.set(r, { g, tag }); if (S.greet) note(`${r.name} joined`); },
    leave(r) { const o = friends.get(r); o.g.dispose(); o.tag.remove(); fx.drop(r); friends.delete(r); if (coop.open && S.playing) note(`${r.name} left`); },
    welcome(h) { if (document.hidden) coop.send({ type: 'doze', on: true }); if (h === null) tell(); else time(h); S.slow = S.pilot = false; S.aired = -1; rig.paint(COLORS[coop.id]); S.online = true; setTimeout(() => { S.greet = true; }, 500); },
    gather() { if (S.playing && MAP.stop && !S.hop) { const b = MAP.stop.bay(Math.max(0, coop.id)); car.place(b.x, b.y + .75, b.z, b.a); S.snap = true; S.safe = null; note('The host brought you to the fuel stop', 3000); } },
    traffic(b) { if (!traffic.lead) traffic.receive(b, coop.lag * 2); },
    emote: (id, e) => emote(id, e), rtc: (from, d) => voice.signal(from, d), voice: (id, b) => voice.hear(id, b), people: () => voice.sync(),
    time, go(map) { if (!S.waiting) return; S.waiting = false; S.seat = coop.waiting.find((w) => w.you)?.id; keepMic(); if (map !== MAP.id && MAPS[map]) { store.set('washboard-rejoin', '1', sessionStorage); store.set('washboard-seat', S.seat ?? '', sessionStorage); change(map); } else { const t = $('#title').classList; t.add('off'); start(true).finally(() => { if (!S.playing) t.remove('off'); }); } }, // off: the lobby goes at once, or it would turn into the menu while it fades
    no(why) { // the lobby is gone, or would not let us in
      const at = S.door, was = S.online; S.bad = at && S.tried === 'join' && why === 'none'; S.invited = false; S.waiting = S.entering = S.online = S.greet = false; S.word = { gone: 'That lobby has closed.', none: at ? 'No lobby has that code. Check it with your friend.' : 'That lobby has closed. Create a new one, or ask for a new code.', tries: 'Too many tries. Wait ten minutes, then try again.', busy: 'All lobbies are in use right now. Try again in a few minutes.', crowd: 'That lobby is full.' }[why] || 'That did not work. Try again.'; if (!at) S.tried = 'join';
      if (S.playing) { S.solo = true; if (was) note('The lobby has closed. You are driving alone', 4000); } else gather(); party(); if (S.bad) gate.retry();
    },
    full() { if (S.waiting) { S.waiting = false; gather(); party(); $('#partyText').textContent = `The group is full (${coop.max} players). Try again when someone leaves.`; } },
    lobby() { if (S.solo) return; if (!coop.code) { party(); return; } if (S.entering) { S.entering = false; S.word = ''; doorway(false); start('in'); return; } if (S.door && !S.invited) doorway(false); const late = S.waiting && coop.players.length > 0; if (coop.level && coop.level !== S.level && (S.waiting || S.online)) amount(coop.level); if (late) S.waiting = false; if ((S.online || late) && away()) return; if (late) { start(true); return; } if (S.waiting && !coop.waiting.some((w) => w.you)) enter(); gather(); party(); if (S.playing && S.online && !coop.playing && !coop.joined) coop.join(S.name, MAP.id); },
    lost(was) { if (S.entering) { S.entering = false; S.word = 'The connection dropped. Try again.'; } S.greet = false; if (was) note('Connection lost, trying again'); party(); },
  } });
  const away = () => { if (!coop.players.length || !MAPS[coop.map] || coop.map === MAP.id) return false; if (S.playing && S.online && (MAP.trip && MAPS[coop.map].trip || coop.map === MAP.portal?.to)) { hop(coop.map, null, S.paid ? MAP.portal?.caption : null); return false; } /* the next leg: no need to load the page again */ store.set('washboard-rejoin', '1', sessionStorage); keepMic(); change(coop.map); return true; }; // the team is on another map: load it and come back in
  const lobby = new Lobby({ rig, kind, make: (color, k) => carRig(carOf(k).id, bodies, scene, { color, beam: false }), tags: $('#plates'), colors: COLORS });
  { // the photo on each licence in the lobby: one frame from a second camera, cut to the card's shape, drawn before the real frame replaces it
    const eye = new THREE.PerspectiveCamera(26, 1, .25, 600), cut = Object.assign(document.createElement('canvas'), { width: 216, height: 264 }), g = cut.getContext('2d');
    lobby.snap = (from, to) => { try { const cv = renderer.domElement, W = cv.width, H = cv.height; eye.aspect = W / H; eye.position.set(from.x, from.y, from.z); eye.lookAt(to.x, to.y, to.z); eye.updateProjectionMatrix(); post.render(scene, eye, { exposure: S.exposure, time: S.t, speed: 0, fade: S.fade ?? 1, grade: MAP.grade }); const h = H * .62, w = h * 216 / 264; g.drawImage(cv, (W - w) / 2, (H - h) / 2, w, h, 0, 0, 216, 264); return cut.toDataURL('image/jpeg', .86); } catch { return ''; } };
  }
  function gather() { // into the lobby, or out of it
    const was = lobby.on; lobby.sync(S.waiting ? coop.waiting : []); if (lobby.on === was) return; amount(S.level); $('#title').classList.toggle('lobby', lobby.on); S.pilot = !lobby.on && !S.playing; S.snap = true; lobby.move(); if (lobby.on) car.place(lobby.x, lobby.y + .9, lobby.z, lobby.a); else if (!S.playing) car.reset(MAP.attract);
  }
  const mic = $('#mic'), say = $('#say'), sayNote = $('#sayNote');
  const circle = { get room() { return S.waiting && !coop.playing ? coop.waiting : null; }, get players() { return this.room || coop.players; }, get id() { return this.room ? this.room.find((w) => w.you)?.id ?? -1 : coop.id; }, get playing() { return this.id >= 0; }, get place() { return (this.room ? 'lobby' : 'seat') + this.id; }, get open() { return coop.open; }, get ws() { return coop.ws; }, send: (m) => coop.send(m) }; // who you can talk to: the people in the lobby, then the people driving
  const levels = new Levels(store), pals = new Friends({ list: $('#crew'), panel: $('#voices'), button: $('#hear'), levels, colors: COLORS, touch: TOUCH, change() { voice.mix(); talk(); } }), says = (p) => voice.talking(p.id) && !pals.quiet(p.name); // speaking, and you can hear it
  const voice = new Voice({ coop: circle, ctx: () => sound.c, level: (name) => levels.of(name) / 100, note: (s) => { if (S.waiting) { sayNote.textContent = s; clearTimeout(S.said); S.said = setTimeout(() => { sayNote.textContent = ''; }, 4000); } else note(s); }, change: talk }); say.onclick = () => { voice.toggle(); say.blur(); };
  voice.toggle = () => {}; // lite: no voice chat, ever; emotes instead
  for (const e of ['pointerup', 'keydown']) addEventListener(e, () => { if (sound.c && sound.c.state !== 'running') sound.c.resume().catch(() => {}); }, true); /* phones hold the sound until a touch, also after the map has loaded */ mic.onclick = () => { voice.toggle(); mic.blur(); };
  function talk() { // who has the microphone on, who is speaking
    mic.hidden = true; $('#hudEmotes').hidden = !coop.playing || !S.playing; mic.setAttribute('aria-pressed', voice.on); mic.classList.toggle('talk', voice.talking(circle.id)); let any = false; say.hidden = true; say.textContent = ''; say.title = voice.on ? 'Microphone is on (N)' : 'Talk to the others (N)'; say.setAttribute('aria-label', voice.on ? 'Microphone' : 'Talk'); say.setAttribute('aria-pressed', voice.on); say.classList.toggle('talk', voice.on && voice.talking(circle.id));
    pals.lobby = !!circle.room; pals.people(circle.playing ? circle.players.filter((p) => p.id !== circle.id) : []); for (const w of circle.room || []) { const t = says(w), e = $(`#plates [data-id="${w.id}"]`); if (!w.you) any ||= t; for (const x of [e, ...pals.of(w.id)]) { x?.classList.toggle('mic', !!w.mic); x?.classList.toggle('talk', t); } }
    for (const p of coop.players) { const t = says(p), o = friends.get(coop.remotes.get(p.id)); if (p.id !== coop.id) any ||= t; for (const e of [...pals.of(p.id), o?.tag]) { e?.classList.toggle('mic', !!p.mic); e?.classList.toggle('talk', t); } } sound.duck(any || !!S.waiting || !!S.view?.on);
  }
  const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
  // --- private lobbies: the code is also in the page's address, so loading a map or the page again brings you back
  const home = () => coop.urls[0] || (/^(localhost|127\.|\[::1\])/.test(location.host) && coop.host ? '' : location.origin), link = () => home() && coop.code ? `${home()}/?join=${coop.code}` : '';
  const address = () => { const c = coop.code || coop.want, u = new URL(location.href); if (coop.code) store.set('washboard-lobby', coop.code, sessionStorage); if ((u.searchParams.get('join') || null) === c) return; if (c) u.searchParams.set('join', c); else u.searchParams.delete('join'); history.replaceState(null, '', u); };
  async function invite(say) { // phones open their own share sheet; computers copy the link
    const url = link(); if (!url) { say('There is no link yet. Check the host window'); return; }
    if (TOUCH && navigator.share) { try { await navigator.share({ title: 'Long Overdue', text: `Join my Long Overdue lobby. Code: ${coop.code}`, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); say('Link copied'); } catch { say(`Send your friends the code ${coop.code}`, url); } // plain http on the same Wi-Fi may not copy
  }
  const WORD = TOUCH && navigator.share ? 'Share invite' : 'Copy invite link', share = () => { const b = el('button', WORD); b.onclick = () => { b.blur(); invite(note); }; return b; };
  $('#share').textContent = WORD; $('#share').onclick = () => { $('#share').blur(); invite((s, url) => { $('#share').textContent = url ? WORD : s; $('#invite i').textContent = url || ''; clearTimeout(S.shared); S.shared = setTimeout(() => { $('#share').textContent = WORD; }, 1800); }); };
  const doorway = (on) => { if (on && settings.on) settings.open(false); S.door = on; S.bad = false; S.invited = on && !!coop.code; gate.show(on, S.invited ? coop.code : ''); }; // invited: they came with a link, and only the name is missing
  const ask = (tried, word) => { S.tried = tried; S.word = word; S.entering = true; S.bad = S.invited = false; if (TOUCH) sound.start(); };
  const gate = door({ licence: { card: () => licence.card() }, car: () => car.C, save: (n) => store.set('washboard-name', n),
    make() { ask('make', 'Opening your lobby'); coop.make(); party(); },
    join(c) { if (S.invited && c === coop.code) { doorway(false); start('in'); return; } ask('join', 'Looking for your friends…'); coop.enter(c); party(); },
    clear() { S.word = ''; S.bad = false; }, // typing again: the last answer no longer counts
    back() { S.entering = false; S.word = ''; if (!S.invited) coop.leave(); doorway(false); party(); } });
  $('#quit').onclick = () => { if (voice.on) voice.toggle(); S.waiting = S.ready = false; S.name = undefined; S.seat = S.pick = undefined; S.word = ''; $('#invite i').textContent = ''; coop.leave(); gather(); party(); };
  const pings = () => { for (const i of document.querySelectorAll('#crew .ping')) { const ms = coop.pings[i.closest('[data-id]').dataset.id], on = Number.isFinite(ms); i.textContent = !on ? '' : ms > 998 ? '999+ ms' : `${ms} ms`; i.className = `ping${!on || ms < 100 ? '' : ms <= 200 ? ' slow' : ' bad'}`; } }; // to the host and back
  function party() { // join panel on the title, player list while driving
    address(); if (S.door) gate.paint({ open: coop.open, busy: S.entering, word: S.word, tried: S.tried, bad: S.bad }); $('#invite').hidden = !coop.code; { const cb = $('#invite b'), c = coop.code || ''; if (cb.dataset.code !== c) { cb.dataset.code = c; cb.replaceChildren(...[...c].map((ch) => el('span', ch))); cb.setAttribute('aria-label', `Lobby code ${c}`); } } const on = $('#invites'); if (on) on.hidden = !coop.playing; if (touch) touch.painted = null; way();
    const { players: P, max } = coop, left = max - P.length, names = P.map((p) => p.name).join(', '), W = coop.waiting, go = $('#go'), me = W.find((w) => w.you), first = W[0], lead = !!me && me === first, late = W.filter((w, i) => i && !w.ready).map((w) => w.name), slow = late.join(', ').replace(/, ([^,]*)$/, ' and $1');
    $('#party').hidden = !coop.open; for (const b of $('#maps').children) { b.disabled = S.waiting ? !lead : b.classList.contains('locked'); b.setAttribute('aria-pressed', trunk(S.waiting ? coop.map : MAP.id) === b.dataset.id); } for (const b of $('#traffic').children) b.disabled = !!S.waiting && !lead;
    const guest = !!coop.code && !S.waiting; $('#maps').hidden = $('#share').hidden = guest; $('#traffic').hidden = guest || !MAPS[S.waiting ? coop.map : MAP.id]?.open; /* with an invite, the host has picked already */ $('#solo').hidden = !coop.open || !!S.waiting; $('#crew').hidden = !coop.playing; $('#hud').classList.toggle('coop', coop.playing);
    planning(W, me, lead); const t = $('#partyText'); t.replaceChildren(); go.disabled = !!S.waiting && (!me || (lead && !!slow)); go.classList.toggle('set', !!S.waiting && !lead && !!me?.ready); go.classList.toggle('lit', !!S.waiting && !!me && (lead ? W.length > 1 && !slow : !me.ready)); /* glows and hops until it is pressed */ if (!coop.open) { go.textContent = S.waiting ? 'Reconnecting…' : 'Drive'; return; }
    /* names go in the small line: the big word has no room for them */ const word = S.joining || (S.waiting && !me) ? 'Joining…' : S.waiting ? lead ? slow ? 'Waiting' : 'Start the drive' : me.ready ? 'Ready!' : 'Ready' : coop.code ? 'Join lobby' : 'Join team'; if (go.textContent !== word || !go.firstElementChild) go.replaceChildren(el('span', word));
    if (me) t.append(lead ? W.length < 2 ? 'Send your friends the code, then pick the road' : slow ? `For ${slow}` : 'Everyone is ready' : me.ready ? `Tap to undo · ${first.name} starts the drive` : `${first.name} is the host · press Ready`);
    talk();
    if (!coop.code) { t.append(S.word || ''); return; }
    if (S.waiting) return; else if (!P.length && W.length) t.append(`In the lobby: ${W.map((w) => w.name).join(', ')}.`); else t.append(left > 0 && P.length ? `Driving now: ${names}. ${left} of ${max} seats free. To change the map, the host takes everyone back to the lobby.` : left > 0 ? 'Nobody is in this lobby yet. Join first and you are the host.' : `This game is full (${max} players). Try again when someone leaves.`);
    const c = $('#crew'), key = [coop.id, left, coop.code, ...P.map((p) => `${p.id} ${p.name}`)].join('|'); if (key !== S.crew) { S.crew = key; c.replaceChildren(...pals.crew(P, coop.id)); // only when somebody comes or goes: a slider in use stays put
      if (left > 0 && coop.playing) { const d = el('div', `${left} free. Code `, 'invite'); d.append(el('b', coop.code), ' ', share()); c.append(d); }
      if (!TOUCH) c.append(mic); } talk(); pings();
  }
  // --- the journey, in the lobby: which road the team drives, for whom, and the way out for the one who is behind
  const names = (l) => l.length < 2 ? l[0] || '' : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`, titleOf = (id) => MAPS[id]?.title || '', planEl = $('#plan'), skipEl = $('#skip');
  function planning(W, me, lead) {
    const T = S.waiting && W.length > 1 ? team(W) : null, on = !!T && !!me, shut = (id) => on && T.i >= 0 ? stepOf(id) > T.i : !journey.open(id); locks(shut, (id) => !on ? '' : T.i < 0 ? lead ? 'you pick the road' : 'the host picks the road' : id === T.id ? `for ${names(T.need.map((w) => w.name))}` : shut(id) ? 'not yet' : 'drive it again');
    planEl.hidden = !on; if (!on) return; const mine = T.need.includes(me), rest = T.need.filter((w) => w !== me).map((w) => w.name), road = titleOf(T.id), skips = W.filter((w) => w.skip && w !== me).map((w) => w.name), again = T.i >= 0 && stepOf(coop.map) < T.i, i = me.card ? nextOf(me.card) : -1;
    const head = T.i < 0 ? 'Everyone here has finished every road' : mine ? T.need.length === W.length ? `Next for all of you: ${road}` : `Your friends are here to help you finish ${road}` : `${names(rest)} ${rest.length > 1 ? 'haven’t' : 'hasn’t'} finished ${road} yet`;
    const line = [again ? `This time you drive ${titleOf(coop.map)} again.` : me.skip ? 'You skipped your road this time. You can still come along.' : T.i < 0 ? lead ? 'Pick any road you like.' : 'The host can pick any road.' : mine ? rest.length ? T.need.length === W.length ? 'Nobody has finished it yet.' : `${names(rest)} ${rest.length > 1 ? 'need' : 'needs'} it too.` : 'They have all driven it before.' : `Drive it together. ${i < 0 || i > T.i ? `You get ${GUIDE} XP and a Guide stamp for helping.` : ''}`, skips.length ? `${names(skips)} said to go ahead.` : ''].filter(Boolean).join(' ');
    planEl.querySelector('h2').textContent = head; if (!S.plead) planEl.querySelector('p').textContent = line; planEl.dataset.line = line;
    skipEl.hidden = !(me.skip || mine && T.need.length < W.length); skipEl.textContent = me.skip ? 'Help me finish mine' : 'Go ahead without me';
  }
  skipEl.onclick = () => { skipEl.blur(); const me = coop.waiting.find((w) => w.you); if (me) coop.send({ type: 'skip', on: !me.skip }); };
  const refuse = (id) => { const T = team(coop.waiting), p = planEl.querySelector('p'); p.textContent = `${titleOf(id)} opens for the team once ${names(T.need.map((w) => w.name))} ${T.need.length > 1 ? 'have' : 'has'} finished ${titleOf(T.id)}.`; clearTimeout(S.plead); S.plead = setTimeout(() => { S.plead = 0; p.textContent = planEl.dataset.line; }, 4500); };
  // a tap on a licence: that friend's whole journey, with the names of the roads
  const sheet = $('#journey'), showJourney = (d) => { const w = d && coop.waiting.find((q) => String(q.id) === d.dataset.id); if (!S.waiting || !w?.card?.of) return; const c = w.card; sheet.querySelector('h2').textContent = w.you ? 'Your journey' : `${w.name}’s journey`; sheet.querySelector('ol').replaceChildren(...ROUTE.slice(0, c.of).map((id, i) => { const li = document.createElement('li'), k = mark(c, i); li.className = k; li.innerHTML = `<span>${STAMPS[i]}</span><b></b><u>${k === 'ok' ? 'Finished' : k === 'now' ? 'Next' : 'Still to come'}</u>`; li.querySelector('b').textContent = titleOf(id); return li; })); sheet.hidden = false; sheet.from = d; sheet.querySelector('button').focus(); };
  const unlook = () => { if (sheet.hidden) return; sheet.hidden = true; sheet.from?.focus?.({ preventScroll: true }); sheet.from?.blur(); };
  $('#plates').addEventListener('click', (e) => showJourney(e.target.closest('[data-id]'))); $('#plates').addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); showJourney(e.target.closest('[data-id]')); } });
  sheet.onclick = (e) => { if (e.target === sheet || e.target.tagName === 'BUTTON') unlook(); }; addEventListener('keydown', (e) => { if (e.code === 'Escape' && !sheet.hidden) { e.stopImmediatePropagation(); e.preventDefault(); unlook(); } }, true);

  // --- finishing a road: your own truck has to get to its end. The first time, it opens the next road, and friends who had driven it before are thanked for coming along
  const doneEl = $('#finished');
  function finished() {
    const id = trunk(MAP.id); if (S.fin || !S.playing || S.pilot) return; S.fin = true; if (journey.has(id)) return;
    if (!journey.finish(id)) { call(MAP.title, `Finish ${titleOf(journey.next)} first, and this road counts too`, 4500); return; } // came along after skipping their own
    S.fresh = true; store.set('washboard-lap', '1'); locks(); sound.ding?.(); const n = journey.next; if (!coop.playing) { const tell = () => call(`${titleOf(id)} finished`, n ? `${titleOf(n)} is open now` : 'You have finished every road', 5000); const late = MAP.stop?.end ? 6200 : id === 'valley' ? 0 : 3400; if (late) setTimeout(tell, late); else tell(); return; } /* after the message of the pass, or of the end of the trip */
    coop.send({ type: 'finish', map: MAP.id, card: licence.card() }); (S.got ||= []).push('You'); { const me = coop.players.find((p) => p.id === coop.id); if (me) me.done = journey.done; } helpedBy(id);
  }
  function friendFinished(from, map) {
    const who = coop.players.find((p) => p.id === from)?.name; if (!who || !S.playing || trunk(MAP.id) !== map) return; (S.got ||= []).push(who);
    if (journey.has(map) && !S.fresh && !S.guided) { S.guided = true; journey.helped(); earn(GUIDE, 'Guide stamp'); } helpedBy(map);
  }
  function helpedBy(map) { // once everybody who came for this road has it: the card. The host's button takes everyone back, and you can also just drive on
    const i = stepOf(map), P = coop.players, left = P.filter((p) => p.of && nextOf(p) === i).map((p) => p.name), got = S.got; if (left.length) { call(`${names(got)} finished!`, `${names(left)} ${left.length > 1 ? 'are' : 'is'} still on the way`, 4500); return; }
    const guides = P.filter((p) => p.of && p.done >> i & 1 && !got.includes(p.id === coop.id ? 'You' : p.name)).sort((a, b) => (b.id === coop.id) - (a.id === coop.id)).map((p) => p.id === coop.id ? 'You' : p.name), n = ROUTE[i + 1], q = (s) => doneEl.querySelector(s), last = !(P[0]?.of > i + 1);
    q('i').textContent = titleOf(map); q('h2').textContent = `${names(got)} finished it!`; q('p').textContent = guides.length ? `${names(guides)} earned a Guide stamp and ${GUIDE} XP` : 'You did it together'; q('p + p').textContent = last ? 'Every road is open' : `${titleOf(n)} is open now`; q('.go').textContent = coop.leads ? 'Back to the lobby' : 'Ask for the lobby';
    doneEl.hidden = false; keys.clear(); touch?.release();
  }
  doneEl.querySelector('.go').onclick = (e) => { e.currentTarget.blur(); doneEl.hidden = true; S.sure = performance.now(); homeward(); }; doneEl.querySelector('.stay').onclick = (e) => { e.currentTarget.blur(); doneEl.hidden = true; };
  const trunk = (id) => MAPS[id]?.trip || id; // the button a map belongs to: all legs of a trip share one
  const spot = (s, way = 1) => { for (let k = 0; k < 8; k++, s -= 7 * way) { const p = at(s); if (coop.clear(p.x, p.z) && traffic.clear(p.x, p.z)) break; } return s; }; // never land on a friend or a bus
  const heed = (n) => { // which way along the road you are driving, so that you are put back facing the same way
    if (!n || car.speed < 2 || car.grounded < 3) return; const p = at(n.s), q = car.body.rotation(); if (n.d > p.w) return;
    const c = 2 * (q.x * q.z + q.w * q.y) * p.tx + (1 - 2 * (q.x * q.x + q.y * q.y)) * p.tz; if (Math.abs(c) > .5) S.bound = Math.sign(c); };
  const recover = () => { S.resets = (S.resets || 0) + 1; const t = car.body.translation(), n = near(t.x, t.z); const w = S.bound || 1; car.reset(spot(MAP.open && S.safe ? S.safe.s : n ? n.s : 0, w), w); S.snap = true; };
  const keepMic = () => store.set('washboard-mic', voice.on ? '1' : '', sessionStorage), micBack = () => { if (store.get('washboard-mic', sessionStorage) && !voice.on && coop.playing) voice.toggle(); store.set('washboard-mic', '', sessionStorage); }; // loading a map reloads the page; your microphone comes back on if it was on
  const change = (id) => { store.set('washboard-map', id); const u = new URL(location.href); u.searchParams.set('map', id); location.replace(u); };
  const enter = (ready = S.ready) => { S.ready = !!ready; coop.send({ type: 'wait', name: S.name, ready: S.ready, car: car.C.id, map: S.pick || MAP.id, traffic: S.level, card: licence.card() }); }, press = () => { if (coop.waiting[0]?.you) coop.send({ type: 'go' }); else enter(!S.ready); }, // the big button in the lobby: Start for the host, Ready for the rest
    pick = (id) => { if (S.waiting) { if ($(`#maps [data-id="${id}"]`).classList.contains('locked')) { if (coop.waiting.length > 1) refuse(id); return; } S.pick = id; coop.send({ type: 'map', map: id }); } else if (id !== trunk(MAP.id)) change(id); }; // in the lobby the host picks for everyone; on the title screen it is your own choice
  function visit(r) {
    if (!r?.live || S.pilot) return; const p = r.body.translation(), q = r.body.rotation(), a = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), n = near(p.x, p.z), x = p.x - Math.sin(a) * 9, z = p.z - Math.cos(a) * 9;
    if ((n && n.d < 12) || height(x, z) < WATER + .1 || !coop.clear(x, z)) car.reset(spot((n ? n.s : 0) - 9)); else car.place(x, height(x, z) + .9, z, a); S.snap = true; S.safe = null; note(`With ${r.name}`);
  }
  const start = async (direct) => { // true: the host pressed Start, or others are driving already; 'solo': alone, with no lobby
    if (S.playing || S.joining || S.waiting) return; const team = coop.open && direct !== 'solo'; if (direct === true && !coop.code) return;
    if (direct !== 'in') { touch?.immerse(); touch?.sideways(); } if (TOUCH) sound.start(); // phones allow both only straight after a tap
    if (team && (!coop.code || (direct !== true && !$('#name').value.trim()))) { doorway(true); party(); if (!TOUCH && !$('#name').value.trim()) $('#name').focus(); return; } // make a lobby or enter a code first, and write your name
    if (bare) { const code = coop.code; if (!await wake()) return; requestAnimationFrame(() => requestAnimationFrame(() => { cover.hidden = true; })); if (S.playing || S.joining || S.waiting || (code && !coop.code)) return; } // the lobby may have closed meanwhile
    S.solo = !team; if (!team) { coop.leave(); address(); } if (team) { S.name = $('#name').value.trim(); store.set('washboard-name', S.name); if (away()) return; if (direct !== true && !coop.players.length) { S.waiting = true; sound.start(); enter(false); party(); return; } S.joining = true; party(); const ok = await coop.join(S.name, MAP.id, S.seat); S.joining = false; party(); if (S.waiting) return; if (!ok && coop.code) { $('#partyText').textContent = `This game is full (${coop.max} players). Try again when someone leaves.`; keys.clear(); return; } }
    if (LITE) { governor.restart(); scale = governor.scale; resize(); } S.playing = true; poki.start(); S.since = 0; S.summit = S.paid = S.drone = false; S.tops = S.inside = null; S.rams = 0; car.beam = 0; S.nagDark = 20; S.nagPark = 0; /* every drive starts with the lights off */ Object.assign(ign, { on: false, crank: 0, wait: 0, stalled: false, clock: 0 }); S.stuck = 0; S.climb = 0; S.bins = 0; Object.assign(S, { fin: false, fresh: false, guided: false, got: [] }); doneEl.hidden = true; getIn(); if (lesson()) tutor.begin(car); else tutor.stop(); pbrake.on = false; gather(); S.pilot = false; S.cam = 0; orbit.x = orbit.y = 0; sound.start(); setOff(); S.safe = null; S.snap = true; S.sec = null; wear.reset(); S.fix = null; $('#title').classList.add('gone'); $('#hud').classList.remove('alone'); settings.open(false); $('#hud').hidden = !S.hud; touch?.layout.apply(); $('#go').blur();
  };
  const rollOn = ({ on, v }) => { // carry on driving into the next leg: same tank, same speed, engine running, a little way past its pump
    S.bound = 1; S.km = null; S.farT = 0; S.lastNear = null; S.van = null; car.reset(MAP.start + Math.max(25, on)); const q = car.body.rotation(), a = 2 * Math.atan2(q.y, q.w), sp = Math.max(0, v);
    car.body.setLinvel({ x: Math.sin(a) * sp, y: 0, z: Math.cos(a) * sp }, true); for (const w of car.wheels) w.w = sp / car.C.r; };
  const setOff = () => { S.bound = 1; tank.fill(); S.km = null; S.farT = 0; S.lastNear = null; S.van = null; S.wasLow = false; if (!MAP.arrive) { car.reset(MAP.start - 7 * Math.max(0, coop.id)); return; } const b = MAP.arrive(Math.max(0, coop.id)); car.reset(MAP.start); car.place(b.x, b.y + .75, b.z, b.a); }; // trips begin in the forecourt

  // --- a trip in legs: the next one is prepared while you drive, and swapped in at the fuel stop without loading the page, so voice and radio go on
  // --- phones: the map is made when it is first needed, not behind the main menu
  let early = null; const cover = Object.assign(document.createElement('div'), { id: 'wake', hidden: true }); document.body.append(cover);
  const ahead = () => bare ? early ||= (prepare(MAP.id), Promise.all([land(), next.ready])).catch((e) => { early = next = null; throw e; }) : null; // fetched and worked out in the background, while Drive counts 3, 2, 1
  async function wake() { // false: no connection, or already on its way
    if (S.waking) return false; S.waking = true; cover.hidden = false;
    try { const [[land, traffics], ready] = await ahead(); await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok))); Object.assign(models, land); autos = traffics; bare = false; raise(ready); }
    catch (e) { console.warn(e); bare = true; cover.hidden = true; note('Could not load the road. Check your connection and try again', 4000); return false; } finally { S.waking = false; }
    next = null; fleet = cars(); traffic.stones = stones; lobby.move(); amount(S.level); car.reset(MAP.attract); phys.step(); /* the car has no weight before the first step */ S.snap = true; { const target = renderer.getRenderTarget(); renderer.setRenderTarget(post.scene); const made = renderer.compileAsync(scene, camera); renderer.setRenderTarget(target); /* the shaders, made side by side: about half the wait */ await Promise.race([made, new Promise((ok) => setTimeout(ok, 6000))]).catch(() => {}); } return true;
  }
  let next = null; const haltEl = $('#halt'), leap = $('#leap');
  function prepare(id) { if (!id || next?.id === id) return; const w = new Worker(new URL('./ahead.js', import.meta.url), { type: 'module' }); next = { id, ready: new Promise((ok) => { w.onmessage = (e) => { ok(e.data); w.terminate(); }; w.onerror = (e) => { console.warn('The next leg is built here instead', e.message); ok(null); w.terminate(); }; }) }; w.postMessage({ id, grass: LAWN }); }
  async function hop(id, roll = null, caption = null) { // caption: what the card says instead of the leg's name // roll: where on the next leg you go on from (past the toll), instead of its forecourt
    if (!roll && MAP.tollAt != null && MAP.stop) roll = { on: MAP.tollAt - MAP.stop.s + 14 + 7 * Math.max(0, coop.playing ? coop.id : 0), v: 0 };
    if (S.hop || id === MAP.id) return; shoot.open(false); if (ui.atlas.over) ui.atlas.open(false); S.hop = id; S.halt = null; haltEl.hidden = true; prepare(id); { const m = MAPS[id], legs = Object.values(MAPS).filter((o) => o.trip && o.trip === m.trip).length; leap.querySelector('i').textContent = caption?.[0] ?? (legs > 1 ? `Leg ${m.number} of ${legs}` : m.label || 'Next'); leap.querySelector('b').textContent = caption?.[1] ?? m.title; leap.querySelector('span').textContent = caption?.[2] ?? 'Back on the road in a moment'; } /* the title card: what comes next, the map's name, a line */ leap.classList.add('on'); touch?.release(); keys.clear();
    const more = ((MAPS[id].map || MAPS[id]).models || []).filter((f) => !have.has(f)); for (const f of more) have.add(f); const [ready] = await Promise.all([next.ready, new Promise((ok) => setTimeout(ok, 600)), Promise.all(more.map(load)).then((l) => Object.assign(models, ...l))]); const t0 = performance.now(), hour = atmos.hour, old = lower(); traffic.fill(0); fleet?.clear(); for (const r of friends.keys()) r.away(); useMap(id); raise(ready); for (const m of old) { m.map?.dispose(); m.dispose(); } next = null;
    camera.far = MAP.far; atmos.keyed(); atmos.at(MAP.number === 1 || MAP.fresh ? MAP.hour : hour); /* round again: dawn in Mumbai; the shortcut home starts before dawn */ cockpit.road(); lobby.move(); traffic.cap = null; traffic.stones = stones; amount(S.level); store.set('washboard-map', id); { const u = new URL(location.href); if (u.searchParams.has('map')) { u.searchParams.set('map', id); history.replaceState(null, '', u); } } $('#lede').textContent = MAP.lede; S.pick = undefined;
    Object.assign(S, { safe: null, sec: null, stat: null, block: null, done: null, spot: null, snap: true, stuck: 0, lost: 0, fell: 0, fix: null, past: false, acc: 0, arrived: false, paid: false, drone: false, droneAt: null, waitT: 0, tops: null, inside: null, rep: null, summit: false, fin: false, fresh: false, guided: false, got: [], bins: 0 }); if (S.playing && !S.pilot && MAP.trip) journey.reach(id, MAP.number); C.air = undefined; if (S.playing) roll ? rollOn(roll) : setOff(); else car.reset(MAP.attract); coop.send({ type: 'here', map: id }); S.hop = null; S.took = Math.round(performance.now() - t0); party();
    requestAnimationFrame(() => requestAnimationFrame(() => { leap.classList.remove('on'); if (S.playing) call(MAP.label || `Leg ${MAP.number}`, MAP.place(MAP.start), 3200); }));
  }
  function halting(dt, n) { // parked at the fuel stop: the tank fills, the truck is mended, and everyone leaves together
    const q = MAP.stop, show = (on) => { if (haltEl.hidden === on) { haltEl.hidden = !on; $('#hud').classList.toggle('halted', on); } }; if (!S.playing || S.hop || !q?.ready) { show(false); return; }
    if (n && n.s > q.s - 2200) prepare(q.next); if (!q.end) { show(false); S.halt = null; return; } /* a leg ends at its toll now */ const here = !S.pilot && q.in(n), h = S.halt;
    if (!h) { show(false); if (!here || Math.abs(car.speed) > .8) return; S.halt = { t: 0, hurt: wear.hurt, set: false }; S.fix = null; sound.lever('switch'); haltEl.querySelector('b').textContent = q.end ? q.title : 'Fuel stop'; haltEl.classList.toggle('end', !!q.end); if (q.end && !S.arrived) { S.arrived = true; call(...(MAP.made || ['You made it', 'Mumbai to Lonavala, the trip we always wanted']), 6000); earn(TRIP, MAP.made ? 'Home the short way' : 'Trip complete'); finished(); } return; }
    if (!here) { if (h.set) coop.send({ type: 'stop', ready: false, map: q.next }); S.halt = null; show(false); return; }
    const was = h.t; h.t = Math.min(1, h.t + dt / 4); if (h.t >= 1 && was < 1) { wear.reset(); sound.mended(); } else if (h.t < 1 && !wear.broken) wear.hurt = Math.min(wear.hurt, h.hurt * (1 - h.t));
    const P = coop.playing ? coop.players : [], wait = P.filter((p) => p.id !== coop.id && !p.stop).map((p) => p.name), far = coop.leads && wait.length && crew().some((r) => !q.in(near(r.body.translation().x, r.body.translation().z)));
    const set = [q.end ? (wait.length ? `Waiting for ${wait.join(' and ')}` : MAP.ending?.say || 'The sun goes down over the valley. Stay as long as you like.') : h.t < 1 ? `Fixing the ${car.C.word}…` : tank.level < .99 ? `${car.C.word[0].toUpperCase() + car.C.word.slice(1)} fixed. Hold the pump to fill up` : wait.length ? `Tank full. Waiting for ${wait.join(' and ')}` : `Tank full, ${car.C.word} fixed`, P.length < 2 ? (q.end ? MAP.again || 'Drive it again from Mumbai' : 'Drive on') : h.set && h.to !== q.also?.id ? 'Ready! Tap to undo' : q.end ? 'Ready to go again' : 'Ready', far ? 'Bring everyone here' : ''].join('|'); if (set !== h.text) { h.text = set; const [a, b, c] = set.split('|'); haltEl.querySelector('p').textContent = a; $('#onward').textContent = b; $('#bring').textContent = c; $('#bring').hidden = !c; }
    { const al = $('#also'), on = !!q.also; al.hidden = !on; if (on) { al.textContent = h.set && h.to === q.also.id ? 'Ready! Tap to undo' : q.also.label; al.disabled = h.t < 1; al.classList.toggle('set', h.set && h.to === q.also.id); } } $('#onward').disabled = h.t < 1; $('#onward').classList.toggle('set', h.set && h.to !== q.also?.id); haltEl.querySelector('i').style.transform = `scaleX(${h.t.toFixed(3)})`; show(true); h.age = (h.age || 0) + dt; haltEl.classList.toggle('mini', !!q.end && h.age > 5); // the finish card gets out of the way of the view
  }
  // --- the toll at the end of a leg: pay, the booms go up, and the next leg begins (with friends: when the last one has paid, while those who paid watch from above)
  const tollEl = $('#toll'), waitEl = $('#wait'), repEl = $('#repair');
  function tolling(dt, n) {
    if (portal) { tunnelling(dt); return; } stops?.update(dt); const T = MAP.tollAt, q = MAP.stop;
    const at = T != null && S.playing && !S.hop && !S.pilot && !S.paid && !!n && n.s > T - 18 && n.s < T + 1 && Math.abs(car.speed) < 3 && !!q?.ready;
    if (tollEl.hidden === at) tollEl.hidden = !at;
    if (coop.playing && !S.paid && !S.hop && S.playing && T != null && coop.players.find((p) => p.id === coop.id)?.stop) { S.paid = true; call('A friend paid your toll', 'On to the next leg', 2600); } // paid for by someone waiting
    waiting(dt, q?.next, (t) => { const m = near(t.x, t.z); return m ? T - m.s : 1e9; });
  }
  function waiting(dt, to, left) { // through already: the drone follows the friends still on the road, until everyone is here. left: metres a friend still has to go
    S.drone = !!S.paid && coop.playing && !S.hop && S.playing; if (!S.drone) { if (!waitEl.hidden) waitEl.hidden = true; return; }
    S.waitT += dt; if (S.waitT > (S.sayAt || 3) && !coop.players.find((p) => p.id === coop.id)?.stop) { S.sayAt = S.waitT + 3; coop.send({ type: 'stop', ready: true, map: to }); } /* the connection dropped and came back: say it again */ const behind = coop.players.filter((p) => p.id !== coop.id && !p.stop).map((p) => { const r = coop.remotes.get(p.id); return { p, r: r?.live ? r : null, d: r?.live ? left(r.body.translation(), p.id) : 1e9 }; }).sort((x, y) => y.d - x.d);
    const k = behind.length ? ((S.droneI || 0) % behind.length + behind.length) % behind.length : 0, f = behind[k];
    if (f?.r) { const t = f.r.body.translation(), r = f.r.body.rotation(); S.droneAt = { x: t.x, y: t.y, z: t.z, h: 2 * Math.atan2(r.y, r.w) }; } else S.droneAt = null;
    const names = behind.map((b) => b.p.name), km = f && f.d < 1e8 ? Math.max(0, f.d / 1000) : null;
    const text = !behind.length ? portal ? 'Everyone is here. Off we go…' : 'Everyone has paid. Off we go…' : `Waiting for ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]}${km !== null ? ` · ${km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km'} to go` : ''}`;
    const help = !!portal && behind.some((b) => !climbed(b.p) && !S.tops.has(b.p.id)), slow = portal ? behind.find((b) => climbed(b.p)) : behind[0], can = help ? 'Go back and help' : slow && S.waitT > 60 ? `${portal ? 'Bring' : 'Pay for'} ${slow.p.name}${portal ? ' along' : ''}` : ''; /* nobody is taken past a road they have not finished */ waitEl.dataset.id = help ? 'help' : slow?.p.id ?? '';
    if (waitEl.dataset.t !== text + can) { waitEl.dataset.t = text + can; waitEl.querySelector('p').textContent = text; const b = waitEl.querySelector('button'); b.textContent = can; b.hidden = !can; }
    if (waitEl.hidden) waitEl.hidden = false;
  }
  // the tunnel to the next trip, with friends: like the toll, but there is nothing to pay. Drive in and wait there; when the last one is in, everyone goes on together
  const climbed = (p) => !!(p.done >> stepOf(MAP.id) & 1);
  function tunnelling(dt) {
    const P = MAP.portal, G = P.gate, me = coop.players.find((p) => p.id === coop.id); S.tops ??= new Set(); S.inside ??= new Set();
    if (!coop.playing || !S.playing || S.hop) { if (S.solo) S.paid = false; } else { // on your own after all: the tunnel takes you on by itself
      for (const p of coop.players) if (p.id !== coop.id && p.stop !== S.inside.has(p.id)) { if (p.stop) { S.inside.add(p.id); if (!S.paid) { prepare(P.to); note(`${p.name} is waiting in the tunnel${S.summit ? '. Take the diversion' : ''}`, 4200); } } else S.inside.delete(p.id); }
      if ((S.topT = (S.topT || 0) - dt) < 0) { S.topT = .5; for (const r of crew()) { const t = r.live && r.body.translation(), m = t && near(t.x, t.z); if (m && m.s > G.top() - 10) S.tops.add(r.id); } } // who has been to the top and is on the way down
      if (!S.paid && me?.stop && (S.helpT || 0) < S.t) { S.paid = true; S.waitT = S.sayAt = S.droneI = 0; call('Your friends are taking you along', 'Through the tunnel', 2600); }
    }
    waiting(dt, P.to, (t, id) => { const u = P.where(t.x, t.z), m = near(t.x, t.z), top = G.top(); return S.tops.has(id) ? u >= 0 ? Math.max(0, P.go - u) : m ? Math.abs(m.s - G.junction) + P.go : 1e9 : m ? 2 * top - m.s - G.junction + P.go : 1e9; });
  }
  function enterTunnel() { // in, and out of the way of the next one: two by two at the far end
    const P = MAP.portal, i = Math.max(0, coop.id), q = P.path(P.b - 5 - (i >> 1) * 6.5), l = i % 2 ? 1.6 : -1.6;
    S.paid = true; S.waitT = S.sayAt = S.droneI = 0; prepare(P.to); coop.send({ type: 'stop', ready: true, map: P.to }); if (coop.players.some((p) => p.id !== coop.id && !p.stop)) call('In the tunnel', 'Waiting for your friends', 2600);
    car.place(q.x + q.tz * l, q.y + .75, q.z - q.tx * l, Math.atan2(q.tx, q.tz)); S.snap = true;
  }
  function goHelp() { // back up the road to a friend who has not been to the top yet
    const P = MAP.portal; S.paid = S.drone = false; S.droneAt = null; S.helpT = S.t + 2.5; S.portalT = S.t + 3; coop.send({ type: 'stop', ready: false, map: P.to }); car.reset(P.gate.junction + 26); S.snap = true; S.safe = null; note('Up to your friend. The tunnel waits', 3200);
  }
  function payToll() {
    const T = MAP.tollAt, q = MAP.stop; if (S.paid || T == null || tollEl.hidden || S.hop) return;
    S.paid = true; tollEl.hidden = true; sound.pay?.(); stops?.lift(true); S.waitT = 0; S.droneI = 0;
    if (!coop.playing) { setTimeout(() => { if (S.paid && S.playing && !S.hop) hop(q.next); }, 1600); return; } // alone: the booms go up, and on to the next leg
    coop.send({ type: 'stop', ready: true, map: q.next }); call('Toll paid', 'Waiting for your friends', 2600);
    setTimeout(() => { if (!S.paid || S.hop || MAP.tollAt !== T) return; stops?.lift(false); car.reset(T + 12 + 7 * Math.max(0, coop.id)); S.snap = true; }, 1600); // your truck waits out of the way, past the booth
  }
  tollEl.onclick = (e) => { e.currentTarget.blur(); payToll(); };
  waitEl.querySelector('button').onclick = (e) => { e.currentTarget.blur(); if (waitEl.dataset.id === 'help') { goHelp(); return; } const id = +waitEl.dataset.id; if (Number.isFinite(id)) { coop.send({ type: 'stopfor', id }); if (!portal) sound.pay?.(); } };
  // --- the repair shop beside the pumps: drive in, stop, press Repair
  function repairing(dt, n) {
    const shop = S.playing && !S.hop && !S.pilot && !S.paid && stops?.shopAt(n), still = Math.abs(car.speed) < .6, need = wear.hurt > .02 || wear.burst >= 0 || !!wear.tyres;
    if (S.rep && (!shop || !still)) S.rep = null; // drove out before it was done
    if (S.rep) { const r = S.rep; r.t = Math.min(1, r.t + dt / 4); if (!wear.broken) wear.hurt = Math.min(wear.hurt, r.h * (1 - r.t)); if (r.t >= 1) { wear.reset(); sound.mended(); S.rep = S.fix = null; call('All fixed', 'Good as new', 2400); } }
    const on = !!shop && still && (need || !!S.rep), text = S.rep ? `Repairing… ${Math.round(S.rep.t * 100)}%` : 'Repair';
    if (repEl.hidden === on) repEl.hidden = !on; if (on && repEl.textContent !== text) repEl.textContent = text; repEl.classList.toggle('busy', !!S.rep);
  }
  const repair = () => { if (repEl.hidden || S.rep) return; S.rep = { t: 0, h: wear.hurt }; sound.lever('switch'); };
  repEl.onclick = (e) => { e.currentTarget.blur(); repair(); };
  const onward = () => { const h = S.halt; if (!h || h.t < 1 || S.hop) return; if (!coop.playing) { hop(MAP.stop.next); return; } h.set = !(h.set && h.to !== MAP.stop.also?.id); h.to = MAP.stop.next; coop.send({ type: 'stop', ready: h.set, map: MAP.stop.next }); };
  $('#onward').onclick = (e) => { e.currentTarget.blur(); onward(); }; $('#also').onclick = (e) => { e.currentTarget.blur(); const q = MAP.stop, h = S.halt; if (!h || h.t < 1 || !q?.also || S.hop) return; if (!coop.playing) { hop(q.also.id); return; } h.set = !(h.set && h.to === q.also.id); h.to = q.also.id; coop.send({ type: 'stop', ready: h.set, map: q.also.id }); }; // the other way from here: in co-op, everyone has to pick the same $('#bring').onclick = (e) => { e.currentTarget.blur(); coop.send({ type: 'gather' }); };
  // --- gearbox controls
  const shifter = new Shifter(renderer, stick, { car, sound, note, el: $('#gate'), locked: () => S.pilot, flat: TOUCH });
  const cockpit = Object.assign(new Cockpit(cabin, rig), { lite: LITE }), shade = atmos.sun.shadow.radius;
  // --- the radio: only from the driver's seat, by tapping the strip under the map on the dashboard screen
  const radio = new Radio({ ctx: () => sound.c }), others = new Nearby({ ctx: () => sound.c }), hush = $('#hush'), ray = new THREE.Raycaster(), aim = new THREE.Vector2(); { const v = +store.get('washboard-volume'); if ([.25, .5, .75].includes(v)) radio.vol = v; } cockpit.tune(radio); document.fonts?.ready.then(() => { cockpit.radio.s = ''; cockpit.tune(radio); });
  const onRadio = (e) => { if (true || !S.playing || S.cam !== 5 || S.fix?.on) return null; aim.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(aim, camera); return cockpit.touched(ray); };
  function dial(part) {
    if (part === 'lamp') { sound.lever('switch'); note(cockpit.flick() ? 'Cabin light on' : 'Cabin light off'); return; } // the roof lamp between the visors
    if (!sound.c) return; sound.lever('switch'); cockpit.press = 1; if (part?.startsWith('vol')) { radio.vol = +part.slice(3); store.set('washboard-volume', String(radio.vol)); cockpit.tune(radio); return; } if (radio.on && part === 'power') { radio.stop(); return; } if (radio.on) radio.next(); else radio.play();
  }
  // every truck has its own station. Friends hear yours when they are close and their own radio is off
  S.deaf = !!store.get('washboard-hush'); const deafen = (on) => { S.deaf = on; store.set('washboard-hush', on ? '1' : ''); settings.draw(); };
  const mid = V(); function music(dt, inside, drone) {
    const quiet = !sound.on, low = !!sound.low; radio.update(dt, { inside: inside || drone, low, mute: quiet });
    const mine = radio.state === 'playing' ? radio.n : radio.on ? S.aired ?? -1 : -1; if (coop.playing && mine !== (S.aired ?? -1)) { S.aired = mine; coop.send({ type: 'radio', n: mine }); } // a station that does not answer is never passed on
    const list = !S.playing || !coop.playing ? [] : crew().map((r) => ({ id: r.id, name: r.name, n: coop.players.find((p) => p.id === r.id)?.radio ?? -1, d: apart(r), pan: clamp(mid.copy(r.body.translation()).applyMatrix4(camera.matrixWorldInverse).x / 25, -.7, .7) }));
    others.update(dt, list, { mute: radio.on || S.deaf, low, quiet, inside }); const h = radio.on ? null : others.heard, text = h ? `${S.deaf ? 'Muted: ' : ''}${h.name}'s radio` : ''; if (text !== S.hushText) { S.hushText = text; hush.hidden = !text; hush.lastElementChild.textContent = text; hush.setAttribute('aria-pressed', S.deaf); hush.title = S.deaf ? 'Hear it again (L)' : 'Mute it (L)'; }
  }
  for (const e of ['pointerup', 'keydown']) addEventListener(e, () => { radio.tap(); others.radio.tap(); }, true); document.addEventListener('visibilitychange', () => { if (coop.playing) coop.send({ type: 'doze', on: document.hidden }); }); /* a hidden page stands still: let a friend's computer drive the traffic meanwhile */ if (TOUCH) document.addEventListener('visibilitychange', () => { radio.pause(document.hidden); if (document.hidden) others.radio.stop(); });
  const gearbox = {
    shift: (d) => shifter.step(d), auto: () => { const on = car.manual; if (on) shifter.auto(); else shifter.go(car.rev ? 'R' : LEVER[2 + car.gear].id); sound.lever('switch'); note(on ? 'Automatic' : 'Manual gearbox'); },
    low: () => { const e = car.toggleLow(); sound.lever(e ? 'grind' : 'switch', .5); note(e || (car.low ? 'Low range' : 'High range')); },
    awd: () => { const e = car.toggleAwd(); sound.lever(e ? 'grind' : 'switch', .5); note(e || car.awd ? 'All-wheel drive' : 'Rear-wheel drive'); }, lock: () => { const e = car.toggleLock(); sound.lever(e ? 'grind' : 'switch', .5); note(e || (car.lock ? 'Diffs locked' : 'Diffs open')); },
  };
  const act = {
    KeyE() { if (!S.pilot) gearbox.shift(1); }, KeyQ() { if (!S.pilot) gearbox.shift(-1); }, KeyG() { if (!S.pilot) gearbox.auto(); }, KeyO() { eco(!S.eco); }, KeyF() { if (MAP.offroad) gearbox.awd(); }, KeyZ() { if (MAP.offroad && !S.pilot) gearbox.low(); }, KeyX() { if (MAP.offroad && !S.pilot) gearbox.lock(); }, // low range, diff lock and AWD wait for a map built for them
    KeyN() {},
    KeyB() { S.horn = .6; sound.horn(car.C.word); }, KeyY() { S.shots = photos.list.length; shoot.open(true); }, Tab() { diary(); },
    KeyI() { ignition(); }, KeyK() { car.beam = (car.beam + 1) % 3; sound.lever('switch'); note(BEAMS[car.beam]); }, Comma() { signal(1); }, Period() { signal(2); }, Slash() { signal(3); note(car.signal ? SIGNALS[3] : 'Hazard lights off'); }, KeyC() { if (S.drone) { S.droneI = (S.droneI || 0) + 1; S.snap = true; return; } if (S.view?.on && !S.view.free) { S.view.free = true; S.snap = true; note(`${CAMS[S.cam]} camera`); return; } /* the first press leaves the lookout shot and gives you back your own camera */ S.cam = ORDER[(ORDER.indexOf(S.cam) + 1) % ORDER.length]; S.snap = true; S.spot = null; if (tips.now?.id !== 'tune') note(S.cam === 5 && !S.heard ? `Drag to look at the map screen, then ${TOUCH ? 'tap' : 'click'} the radio` : CAMS[S.cam], S.cam === 5 && !S.heard ? 3500 : 1600); if (S.cam === 5) S.heard = true; }, KeyT() { if (!coop.leads) { note(`${coop.players.reduce((a, b) => a.id < b.id ? a : b).name} sets the time of day`); return; } const next = STAGES.find((s) => s.h > atmos.hour + .05) || STAGES[0]; atmos.at(next.h); S.stage = stageAt(next.h); note(next.name); if (coop.playing) tell(); }, KeyR() { recover(); }, KeyJ() { const l = crew(); if (l.length) visit(l[S.visit = ((S.visit ?? -1) + 1) % l.length]); else note(coop.playing ? 'No friends here yet' : 'You are driving alone'); },
    KeyV() { if (coop.playing) { note('No slow motion in co-op'); return; } S.slow = !S.slow; note(S.slow ? 'Slow motion' : 'Real time'); }, KeyH() { S.hud = !S.hud; $('#hud').hidden = !S.hud || !S.playing; }, KeyM() { note(sound.toggle() ? 'Sound on' : 'Sound off'); }, KeyP() { if (coop.playing) { note('No autopilot in co-op'); return; } if (wear.broken) { note(`Mend the ${car.C.word} first`); return; } S.pilot = !S.pilot; if (S.pilot) { car.low = false; car.setAuto(); } note(S.pilot ? 'Autopilot' : 'You have the wheel'); },
    KeyL() { deafen(!S.deaf); note(S.deaf ? 'Other radios are muted' : 'You hear other radios nearby'); }, Escape() { if (touch?.arranging) return; if (!settings.on && !S.sure) way(); settings.open(!settings.on); }, lobby() { homeward(); },
    invite() { invite(note); }, Mend() { tyres(); }, Give() { pour(); }, Digit1() { setup('comfort'); }, Digit2() { setup('rally'); }, Digit3() { setup('crawler'); },
  };
  const touch = TOUCH ? new Touch($('#hud'), { act, note, shifter, car }) : null;
  if (touch) new MutationObserver(() => { if (!touch.sheet.hidden && !S.sure) way(); }).observe(touch.sheet, { attributes: true, attributeFilter: ['hidden'] }); // name the way-back button each time the menu opens
  // --- settings, kept in this browser
  const sides = [[true, 'On'], [false, 'Off']], mirrors = (on) => { store.set('washboard-mirrors', on ? '1' : ''); cockpit.mirror(on); }; cockpit.mirror(!!store.get('washboard-mirrors'));
  const steer = (mode) => { store.set('washboard-steer', mode); touch.style(mode); }; touch?.style(store.get('washboard-steer'));
  let HZ = 60, RATES = rates(HZ), rate = savedRate(RATES); // the frame rates this screen can show: a guess until the screen is measured, once everything has loaded
  const quality = (id) => { if (id === 'custom') { if (gfx.changed) return; if (gfx.custom()) { resize(); note('Your own mix is back', 2200); } else note('Flip any switch to make your own mix', 2800); return; } if (id === QUALITY) { if (gfx.changed) { gfx.reset(); resize(); note(`${tier().name}, as it was`, 2200); } return; } const other = setQuality(id); gfx.reset(); if (other && !S.playing) { fresh(); return; } if (other && LITE) { note(`${tier().name} starts when you are back at the main menu`, 3400); return; } // Low is a different build of the world: it starts afresh, but never in the middle of a drive
    const T = tier(); LAWN = +(params.get('grass') || T.lawn[0]); TREES = T.trees; NEAR = T.near; atmos.shadows(T); governor.range(...range(picture)); scale = governor.scale; resize(); note(other ? 'Low: lighter now, and all of it once you are back at the main menu' : `${T.name}: grass and distance follow on the next map`, 3000); };
  const fresh = () => { const u = new URL(location.href); u.searchParams.delete('quality'); location.replace(u); }, pending = () => (QUALITY === 'low') !== LITE; // picked, but the world is still the other build
  const frames = (id) => { rate = RATES.find((r) => r.id === id) || rate; saveRate(rate.id); pace(); governor.restart(); scale = governor.scale; resize(); };
  const caps = () => RATES.map((r) => [r.id, String(r.fps), r.text]); // the numbers on the sheet; the name of the one picked is written under them
  const picks = (id) => id === 'custom' ? gfx.changed ? `Your own mix, made from ${tier().name}` : 'Flip any switch to make your own mix' : id !== QUALITY && (id === 'low') !== LITE && !S.playing ? `Picking ${TIERS[id].name} reloads the game` : (id === 'low') !== LITE ? id === 'low' ? 'Lighter now, all of it once you are back at the main menu' : 'Starts when you are back at the main menu' : { low: 'Runs smoothly on any device', medium: 'Less shadow and grass, for a steady drive', high: 'Sharper picture, shadows, grass and distance', ultra: 'Everything at its best, for a strong computer' }[id];
  const sharp = (id) => { picture = id; store.set('washboard-picture', id); governor.range(...range(id)); scale = governor.scale; resize(); }; // phones: sharper, or faster
  // the FPS meter: frames really drawn in the last half second, the longest wait between two of them, the picture's size and the objects in it
  const meter = { on: !!store.get('lo-fps'), box: Object.assign(document.createElement('div'), { id: 'fps' }), n: 0, t: 0, worst: 0, show(on) { this.on = on; this.box.hidden = !on; this.n = this.t = this.worst = 0; store.set('lo-fps', on ? '1' : ''); },
    tick(ms) { if (!this.on) return; this.n++; this.t += ms; this.worst = Math.max(this.worst, ms); if (this.t < 500) return; const fps = Math.round(1000 * this.n / this.t), c = renderer.domElement; this.box.innerHTML = `<b class="${fps >= 55 ? 'ok' : fps >= 40 ? 'so' : 'bad'}">${fps} fps</b> longest ${Math.round(this.worst)} ms · ${c.width} × ${c.height} · ${renderer.info.render.calls} objects · limit ${rate.fps} · ${pending() ? LITE ? 'Low until the menu' : 'Low, not all of it yet' : tier().name}${gfx.changed ? ' (Custom)' : ''}`; this.n = this.t = this.worst = 0; } }; meter.box.hidden = !meter.on; document.body.append(meter.box);
  const settings = new Settings($('#hud'), { home: () => homeward(), arrange: touch && (() => touch.arrange()), keys: !touch, rows: [
    ...(touch ? [['Steering', '', [['wheel', 'Wheel'], ['pads', 'Left and right']], () => touch.mode, steer]] : []),
  ], graphics: [
    ['Quality', picks, [...Object.entries(TIERS).map(([id, t]) => [id, t.name]), ['custom', 'Custom']], () => gfx.changed ? 'custom' : QUALITY, quality],
    ['Frame rate', (id) => `${RATES.find((r) => r.id === id)?.name || rate.name} · your screen shows up to ${Math.max(60, HZ)} a second`, caps(), () => rate.id, frames],
    ...(touch ? [['Picture', 'Sharper, or smoother', [['auto', 'Auto'], ['sharp', 'Sharp'], ['fast', 'Fast']], () => picture, sharp]] : []), ['FPS meter', 'Shows how smoothly it runs', sides, () => meter.on, (on) => meter.show(on)], ['Mirrors', 'In the cockpit view', sides, () => cockpit.mirrors, mirrors], ...EFFECTS.map(([k, name, hint]) => [name, hint, sides, () => gfx.on(k), (on) => gfx.set(k, on)])], more: [
    ...(touch?.full ? [['Full screen', '', sides, touch.full[0], (on) => { settings.open(false); touch.full[1](on); }]] : []),
    ['Tips', 'Help when something new happens', sides, () => tips.on, (on) => { tips.on = on; }]] }); /* lite: no radios, so no setting for friends' radios */
  { const open = settings.open.bind(settings); settings.open = (on) => { const hud = $('#hud'); if (!S.playing) { hud.hidden = !on; hud.classList.toggle('alone', !!on); $('#title').classList.toggle('sheet', !!on); } else { hud.classList.remove('alone'); $('#title').classList.remove('sheet'); } open(on); }; } // on the main menu the settings come up alone, over the menu
  // --- the driving lesson: the first drive in The Valley, alone, teaches every control; finishing it opens the other maps
  const lessonDue = () => store.get('washboard-tutor') !== 'done' && params.get('tutor') !== '0' && trunk(MAP.id) === 'valley' && !coop.code /* not in a lobby with friends; merely being connected to the server (always, on the live site) is fine */, lesson = () => lessonDue() && !coop.playing;
  const toRadio = () => { const { dx, dy } = cockpit.toRadio(orbit), k = Math.min(1, innerWidth * .5 / (Math.abs(dx) || 1), innerHeight * .4 / (Math.abs(dy) || 1)); return { x: innerWidth / 2 - dx * k / 2, y: innerHeight * .5 - dy * k / 2, dx: dx * k, dy: dy * k }; }; // the hand drags across the middle, the way and as far as the view has to turn
  const tips = new Tips({ store, touch: !!TOUCH, sound, hooks: { unfold: () => unfold(true, 4000) }, // shown once each, when the thing happens
    peek: () => { const c = crew(); return { playing: S.playing, stuck: S.stuck || 0, resets: S.resets || 0, broken: wear.broken, mended: !!S.mended, engine: ign.on && !ign.crank, cranking: !!ign.crank, stalled: ign.stalled && !ign.on, burst: wear.burst >= 0,
      rolling: S.rolling || 0, hurt: wear.hurt, atPad: !!S.atPad, park: pbrake.on, fuel: MAP.trip && S.playing ? tank.level : undefined, pump: !pumpEl.hidden, beam: car.beam, dark: atmos.hour >= 19.2 || atmos.hour < 5.3, low: car.low, climb: S.climb || 0, steep: S.steep || 0, spin: S.spin || 0, lock: !!car.lock, offroad: !!MAP.offroad,
      photo: S.playing && S.drove > 90 && !photos.list.length && !S.pilot, lobby: !!coop.code && !S.playing && !$('#invite').hidden, friends: coop.playing ? c.length : 0, far: coop.playing && c.some((r) => apart(r) > 200), helpable: c.some((r) => r.broken), fixing: !!S.fix, give: !!S.give, radio: !hush.hidden,
        tune: trunk(MAP.id) !== 'valley' && S.since > 25 && !radio.on && ign.on && !S.pilot && !S.halt && Math.abs(car.input.steer) < .2, tuned: radio.on, inside: S.cam === 5, facing: !!cockpit.focus, toRadio, onRadio: () => cockpit.radioAt(camera) }; } });
  const tutor = new Tutor({ store, touch: !!TOUCH, sound, hooks: { tipping: () => tips.showing, unfold: () => unfold(true, 4000), finished: () => { party(); } },
    peek: () => { const t = car.body.translation(), n = near(t.x, t.z); let s = n ? n.s : 0; if (s > track.L - 30) s -= track.L; // along the road from the start (just behind the start line counts as before it)
      return { engine: ign.on && !ign.crank, cranking: !!ign.crank, v: car.speed, kmh: Math.abs(car.speed) * 3.6, brake: car.input.brake, steer: car.input.steer, rev: car.rev, manual: car.manual, gear: parseInt($('#gear').textContent, 10) || 0,
        low: car.low, awd: car.awd, lock: car.lock, beam: car.beam, sig: car.signal, cam: S.cam, horn: S.horn > 0, eco: !!S.eco, slow: S.slow, hud: S.hud, hour: atmos.hour, broken: wear.broken, park: pbrake.on, resets: S.resets || 0, s, pads: touch?.mode === 'pads' }; } });
  function locks(shut = (id) => !journey.open(id), say = () => '') { // the roads open one by one; in a lobby with friends, the one furthest behind sets how far (planning)
    for (const b of $('#maps').children) { const id = b.dataset.id, no = shut(id), i = stepOf(id), s = b.querySelector('small'), first = i === 1 ? 'Drive one lap of The Valley first' : `Finish ${titleOf(ROUTE[i - 1])} first`; b.classList.toggle('locked', no); b.title = no ? first : '';
      const text = say(id) || (!no && journey.legs[id] ? `Carry on from leg ${journey.legs[id]}` : no ? first : i === 0 && !journey.has('valley') && !journey.free ? store.get('washboard-tutor') === 'done' ? `Drive one lap to open ${titleOf(ROUTE[1])}` : 'Start here: driving lesson' : ''); if (s && s.textContent !== text) s.textContent = text; if (!S.waiting) b.disabled = no; }
  }
  $('#gearwheel').onclick = (e) => { e.currentTarget.blur(); act.Escape(); }; hush.onclick = () => { hush.blur(); act.KeyL(); };
  // --- back to the lobby, or to the start screen when alone
  function way(sure) { const t = sure ? 'Take everyone back?' : coop.playing ? coop.leads ? 'Back to lobby' : 'Ask for the lobby' : 'Main menu'; for (const b of [settings.home, touch?.home]) if (b && b.textContent !== t) { b.textContent = t; b.classList.toggle('sure', !!sure); } S.sure = sure ? performance.now() : 0; }
  const leaving = (() => { // asks before a solo drive ends and the title screen comes back
    const box = document.createElement('div'), yes = document.createElement('button'), no = document.createElement('button'); box.id = 'leaving'; box.hidden = true; box.setAttribute('role', 'alertdialog');
    box.innerHTML = '<div><b>Are you leaving?</b><p>The drive ends and you go back to the main menu.</p><span></span></div>'; yes.textContent = 'Leave'; no.textContent = 'Stay'; yes.className = 'go'; box.querySelector('span').append(no, yes); document.body.append(box);
    const o = { on: false, ask() { o.on = true; box.hidden = false; settings.open(false); touch?.shut(); no.focus(); }, close() { o.on = false; box.hidden = true; } };
    yes.onclick = () => homeward(); no.onclick = () => o.close(); box.onclick = (e) => { if (e.target === box) o.close(); }; return o;
  })();
  function homeward() {
    if (!S.playing) return; if (!coop.playing) { if (!leaving.on) { leaving.ask(); return; } leaving.close(); if (!S.solo && coop.code) coop.leave(); park(); S.pilot = true; S.solo = S.online = false; S.word = ''; if (pending()) { fresh(); return; } car.reset(MAP.attract); gather(); party(); return; }
    if (!coop.leads) { coop.send({ type: 'back' }); const n = Math.min(...coop.players.map((p) => p.id)); note(`Asked ${coop.players.find((p) => p.id === n).name} to go back to the lobby`, 3000); settings.open(false); touch?.shut(); return; }
    if (coop.players.length > 1 && !(performance.now() - S.sure < 4000)) { way(true); clearTimeout(S.sureT); S.sureT = setTimeout(() => way(), 4000); return; } way(); coop.send({ type: 'back' }); // it moves everyone, so it takes a second tap
  }
  function park() { // stop driving and bring the title screen back
    doneEl.hidden = true;
    shoot.open(false); if (ui.atlas.over) ui.atlas.open(false); tutor.stop(); poki.stop();
    settings.open(false); if (touch) { touch.layout.open(false); touch.shut(); touch.release(); } keys.clear(); radio.stop(); others.radio.stop(); wear.reset(); hands.clear(); Object.assign(S, { playing: false, fix: null, near: null, slow: false, cam: 0, hud: true, sec: null, stat: null, block: null, safe: null, snap: true, aired: -1, horn: 0, weak: false }); car.low = car.lock = false; car.awd = car.C.awd; car.setAuto(); orbit.x = orbit.y = 0;
    S.inK = (S.inK || 0) + 1; clearTimeout(S.inT); S.dark = 0; S.darkT = null; $('#blackout').style.opacity = 0; $('#hud').classList.remove('dark'); /* back to the title: no black left over */
    $('#hud').hidden = true; $('#call').classList.remove('on'); $('#note').classList.remove('on'); $('#title').classList.remove('gone', 'off'); doorway(false);
  }
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; if (/^(Arrow|Space)/.test(e.code) && e.target.type !== 'range') e.preventDefault(); if (e.repeat) return;
     if (!S.playing) { if (S.door) return; if (e.target.closest?.('#party, #maps, #cars, #traffic, #menu, #foot, #plates, #plan, #journey, #voices') && !(e.target.id === 'name' && e.code === 'Enter')) return; if (/Enter|Space|Key[WASD]|Arrow/.test(e.code)) { if ($('#title').classList.contains('menu')) { if (!e.repeat && $('#menu').classList.contains('ready') && (!ui.counting() || /Enter|Space/.test(e.code))) ui.launch(); } else start(); if (document.activeElement?.id === 'name') e.preventDefault(); else keys.add(e.code); } return; }
    if (/^(Space|Enter|NumpadEnter)$/.test(e.code) && S.fix?.on) { e.preventDefault(); turn(); return; } if (/Enter$/.test(e.code) && S.halt) { e.preventDefault(); onward(); return; } if (/Enter$/.test(e.code) && !tollEl.hidden) { e.preventDefault(); payToll(); return; } if (/Enter$/.test(e.code) && !repEl.hidden) { e.preventDefault(); repair(); return; } if (/Enter$/.test(e.code) && (S.near || wear.tyres)) { e.preventDefault(); if (S.near) lend(); else tyres(); return; } if (/Enter$/.test(e.code) && S.give) { e.preventDefault(); act.Give(); return; }
    if (e.code === 'Tab') { if (e.shiftKey || settings.on || leaving.on || e.target.closest?.('input, textarea, #voices')) return; e.preventDefault(); act.Tab(); return; }
    keys.add(e.code); act[e.code]?.();
  });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  const orbit = { x: 0, y: 0, t: 0 }; let drag = null, poke = null; canvas.onpointerdown = (e) => { if (e.button) return; if (drag) return; drag = [e.clientX, e.clientY, e.pointerId]; poke = { x: e.clientX, y: e.clientY, t: performance.now(), part: shoot.on ? null : onRadio(e) }; canvas.setPointerCapture(e.pointerId); }; canvas.addEventListener('pointerup', (e) => { const p = poke; if (drag?.[2] !== e.pointerId || !p) return; poke = null; if (p.part && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 12 && performance.now() - p.t < 600) { orbit.t = Math.max(orbit.t, 2.5); dial(p.part); } }); canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = (e) => { if (drag?.[2] === e.pointerId) drag = null; };
  canvas.onpointermove = (e) => { if (!drag && e.pointerType === 'mouse') canvas.style.cursor = shoot.on ? 'var(--palm)' : onRadio(e) ? 'var(--tap)' : ''; if (drag?.[2] !== e.pointerId) return; if (shoot.on && (shoot.pinch || shoot.print.on)) { drag = [e.clientX, e.clientY, e.pointerId]; return; } if (S.view?.on && !S.view.free && !shoot.on && Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) > 4) { S.view.free = true; S.snap = true; } /* dragging to look also takes the camera back */ orbit.x -= (e.clientX - drag[0]) * .006 / shoot.zoom; orbit.y = clamp(orbit.y + (e.clientY - drag[1]) * .004 / shoot.zoom, -.35, .9); drag = [e.clientX, e.clientY, e.pointerId]; orbit.t = 2.5; };
  const padWas = {};
  function input(dt) {
    const k = (...c) => c.some((x) => keys.has(x)) ? 1 : 0; let thr = k('KeyW', 'ArrowUp'), brk = k('KeyS', 'ArrowDown'), st = k('KeyA', 'ArrowLeft') - k('KeyD', 'ArrowRight'), hand = k('Space');
    const g = shoot.on || ui.atlas.on ? null : [...(navigator.getGamepads?.() || [])].find(Boolean);
    if (g) { const b = (i) => g.buttons[i]?.value || 0, ax = g.axes[0] || 0; thr = Math.max(thr, b(7)); brk = Math.max(brk, b(6)); if (Math.abs(ax) > .1) st = -Math.sign(ax) * ((Math.abs(ax) - .1) / .9) ** 1.4; hand = Math.max(hand, b(0)); for (const [i, c] of [[3, 'KeyC'], [2, 'KeyR'], [1, 'KeyV'], [9, 'KeyT'], [5, 'KeyE'], [4, 'KeyQ'], [12, 'KeyF'], [13, 'KeyX'], [14, 'KeyG'], [15, 'KeyZ'], [10, 'KeyB'], [8, 'KeyI'], [11, 'Mend']]) { if (b(i) > .5 && !padWas[i]) S.playing ? act[c]() : start(); padWas[i] = b(i) > .5; } if (b(0) > .5 && !padWas.a) { if (S.fix?.on) turn(); else if (S.near) lend(); } padWas.a = b(0) > .5; if (car.thump > 1.2) g.vibrationActuator?.playEffect?.('dual-rumble', { duration: 90, strongMagnitude: Math.min(1, car.thump * .2), weakMagnitude: .3 }); }
    let quick = 7; if (touch) { thr = Math.max(thr, touch.throttle); brk = Math.max(brk, touch.brake); hand = Math.max(hand, touch.hand); } hand = parking(dt, hand); if (touch) { if (touch.steer) { st = touch.steer; quick = touch.mode === 'pads' ? 7 : 22; } } // a wheel is already smooth
    const i = car.input, e = 1 - Math.exp(-dt * 9); car.input = { throttle: lerp(i.throttle, thr * (S.eco ? .3 : 1), e), brake: lerp(i.brake, brk, e), steer: lerp(i.steer, st, 1 - Math.exp(-dt * quick)), hand };
    if (car.signal === 1 || car.signal === 2) { const into = car.input.steer * (car.signal === 1 ? 1 : -1); if (into > .45) S.turned = true; else if (S.turned && into < .1) signal(0); } // the stalk clicks off as the wheel comes back after the turn
  }

  // --- the parking brake: hold Space and the lever ratchets up, tick, tick, tick, and stays; a tap lets it off. On a phone a tap on P is enough to put it on
  const pbrake = { on: false, held: 0, was: false, freeing: false, ticks: 0 }, PULL = .55;
  function parking(dt, hand) {
    const down = hand > .5, p = pbrake, tell = (s, ms) => { if (!tutor.on) note(s, ms); }; // in the lesson the hand says it
    if (down && !p.was) { p.held = 0; p.ticks = 0; p.freeing = p.on; if (p.on) { p.on = false; sound.unpark(); tell('Parking brake off'); } }
    if (down && !p.freeing && !p.on) { p.held += dt; const n = Math.min(6, Math.floor(p.held / PULL * 6)); for (; p.ticks < n; p.ticks++) sound.ratchet(p.ticks); if (p.held >= PULL) { p.on = true; tell(TOUCH ? 'Parking brake on. Tap P to let it off' : 'Parking brake on. Tap Space to let it off', 2600); } }
    if (!down && p.was && TOUCH && !p.freeing && !p.on && !S.pilot && S.playing) { p.on = true; sound.ratchet(5); tell('Parking brake on. Tap P to let it off', 2600); }
    if (p.on && S.pilot) p.on = false;
    p.was = down; if (p.on && car.input.throttle > .6 && Math.abs(car.speed) < 1.5 && (p.nag = (p.nag || 0) - dt) <= 0) { p.nag = 4; note(TOUCH ? 'The parking brake is on. Tap P' : 'The parking brake is on. Tap Space', 2400); }
    sigEl.classList.toggle('park', p.on); touch?.hb.classList.toggle('park', p.on);
    return p.on ? 1 : hand;
  }
  // --- lights: K headlights off, low, high; comma and full stop the indicators, slash the hazard lights. The strip on screen works by touch too
  const sigEl = $('#signals'); let ticked = false;
  function signal(n) { car.signal = car.signal === n ? 0 : n; car.signalAt = performance.now() / 1000; S.turned = false; if (n !== 3) sound.lever('switch', .4); }
  const unfold = (() => { let shut = 0; return (on, ms = TOUCH ? 4000 : 0) => { sigEl.classList.toggle('open', on); clearTimeout(shut); if (on && ms) shut = setTimeout(() => { if (TOUCH || !sigEl.matches(':hover')) sigEl.classList.remove('open'); }, ms); }; })(); // folded to four dots until you reach for it
  { const open = (on) => unfold(on);
    sigEl.addEventListener('click', (e) => { if (!sigEl.classList.contains('open')) { e.stopPropagation(); e.preventDefault(); open(true); } else if (TOUCH) open(true); }, true);
    if (!TOUCH) { sigEl.onmouseenter = () => open(true); sigEl.onmouseleave = () => unfold(true, 3000); sigEl.addEventListener('click', () => open(true)); } } // desktop: a click never folds it (it cancels any fold waiting); it folds only 3 s after the mouse leaves
  for (const [id, f] of [['sigL', () => signal(1)], ['sigR', () => signal(2)], ['hazard', () => act.Slash()], ['beam', () => act.KeyK()]]) $(`#${id}`).onclick = (e) => { f(); e.currentTarget.blur(); };
  function lights() {
    if (S.playing && !S.shownLights) { S.shownLights = true; unfold(true, 3500); } // shown whole at first, so you know what the dots are
    const on = blinking(car); if (on !== ticked) { ticked = on; if (car.signal) sound.tick(on); }
    attr(sigEl, 'data-beam', car.beam); attr(sigEl, 'data-sig', car.signal); sigEl.classList.toggle('blink', on);
  }
  // --- HUD
  const rigEl = $('#rig'), corners = [0, 1, 2, 3].map(() => { const d = document.createElement('div'); d.className = 'corner'; d.innerHTML = '<div class="track"><i></i></div><span></span>'; rigEl.append(d); return { bar: d.querySelector('i'), txt: d.querySelector('span') }; });
  for (const id in PRESETS) { const b = document.createElement('button'); b.textContent = PRESETS[id].name; b.dataset.id = id; b.onclick = () => { setup(id); b.blur(); }; $('#setups').append(b); }
  const sliders = [['Spring rate', 'k', 9000, 80000, 500, (v) => `${(v / 1000).toFixed(0)} N/mm`], ['Damping', 'bump', 200, 7000, 100, (v) => `${(v / 1000).toFixed(1)} kN·s/m`], ['Anti-roll', 'arb', 0, 40000, 500, (v) => `${(v / 1000).toFixed(0)} N/mm`], ['Ride height', 'lift', -.06, .11, .005, (v) => `${(v * 100).toFixed(0)} cm`]].map(([n, key, min, max, step, f]) => {
    const l = document.createElement('label'); l.innerHTML = `<span>${n}</span><output></output><input type="range" min="${min}" max="${max}" step="${step}">`; const r = l.querySelector('input'), o = l.querySelector('output'); $('#tune').append(l);
    r.oninput = () => { if (key === 'bump') car.tune.rebound = r.value * 1.55; car.tune[key] = +r.value; o.textContent = f(+r.value); document.querySelectorAll('#setups button').forEach((b) => b.setAttribute('aria-pressed', false)); }; r.onchange = () => r.blur();
    return { sync() { r.value = car.tune[key]; o.textContent = f(car.tune[key]); } };
  });
  $('#tuneBtn').onclick = (e) => { const t = $('#tune'); t.hidden = !t.hidden; e.target.setAttribute('aria-expanded', !t.hidden); e.target.blur(); }; setup('comfort');
  const call = (a, b, ms = 3200) => { const c = $('#call'); c.children[0].textContent = a; c.children[1].textContent = b; c.classList.add('on'); clearTimeout(call.t); call.t = setTimeout(() => c.classList.remove('on'), ms); };
  function eco(on) { S.eco = on; $('#eco').setAttribute('aria-pressed', on); sound.lever('switch', .4); note(on ? 'Eco: gentle, 30% power' : 'Sport: full power', 1600); } // eco: the pedal gives a third of the engine
  { const b = $('#eco'); if (TOUCH) b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); act.KeyO(); }); else b.onclick = (e) => { act.KeyO(); e.currentTarget.blur(); }; }
  $('#auto').onclick = (e) => { act.KeyG(); e.currentTarget.blur(); }; $('#low').onclick = (e) => { act.KeyZ(); e.currentTarget.blur(); }; $('#awd').onclick = (e) => { act.KeyF(); e.currentTarget.blur(); }; $('#lock').onclick = (e) => { act.KeyX(); e.currentTarget.blur(); };
  // --- damage and repairs. S.fix: the repair going on, your own truck (r: null) or a friend's
  // --- the engine: I or the Start button. It dies when the car breaks down, and stays off after the repair until you start it
  // a badly hurt engine (85% damage and more) may die: every 30 s a 40% chance. Then a tap on the accelerator (or I, or Start) tries it again:
  // 40% that it catches; if it only coughs, the next try is 2 s later, so hammering the pedal does nothing
  const ign = { on: true, crank: 0, nag: 0, wait: 0, will: true, stalled: false, clock: 0, pedal: false }, ignEl = $('#ign'), SICK = .85, EVERY = 30, CHANCE = .4, AGAIN = 2;
  function getIn() { // you have just got in: black while the map settles, then its title, then the door shuts, the view fades in, and the engine is off until you start it
    const b = $('#blackout'), hud = $('#hud'), k = S.inK = (S.inK || 0) + 1; clearTimeout(S.inT); S.dark = 1; S.darkT = null; hud.classList.add('dark'); b.style.transition = 'none'; b.style.opacity = 1; b.classList.remove('on'); void b.offsetWidth; sound.start();
    { const legs = MAP.trip ? Object.values(MAPS).filter((o) => o.trip === MAP.trip).length : 0; b.querySelector('i').textContent = legs > 1 ? `Leg ${MAP.number} of ${legs}` : MAP.region || 'Today\u2019s drive'; b.querySelector('b').textContent = MAP.title; b.querySelector('span').textContent = (MAP.lede || '').replace(/^Leg \d+:\s*/, '').replace(/^./, (c) => c.toUpperCase()); }
    const settled = new Promise((ok) => { let last = performance.now(), calm = last; const t0 = last; const tick = (t) => { if (t - last > 34) calm = t; last = t; if (t - calm > 600 || t - t0 > 6000) ok(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); // 0.6 s of smooth frames: the map has loaded and the first frames are drawn (6 s at most)
    settled.then(() => { if (k !== S.inK) return; b.classList.add('on'); // the title card, now that nothing is loading
      S.inT = setTimeout(() => { sound.door(); // the door shuts as the card finishes
        S.inT = setTimeout(() => { S.darkT = performance.now(); b.style.transition = 'opacity 1.4s ease-in'; b.style.opacity = 0; hud.classList.remove('dark'); // the view fades in, the words go, the dashboard comes up
          S.inT = setTimeout(() => { if (S.playing && !ign.on && !ign.crank && !tutor.on) note(TOUCH ? 'Tap Start to start the engine' : 'Press Start (I) to start the engine', 3500); }, 1800); }, 1300); }, 2400); });
  }
  function ignition() {
    if (ign.crank || !S.playing) return;
    if (ign.on) { ign.on = false; ign.stalled = false; sound.lever('switch'); note('Engine off'); return; }
    crank();
  }
  function crank() {
    if (ign.crank) return; if (ign.wait > 0) { sound.lever('switch', .3); return; } // too soon after a failed try
    if (wear.broken) { sound.crank(.45, 'dead'); note(`Mend the ${car.C.word} first`); return; }
    if (MAP.trip && tank.level <= 0) { sound.crank(.7, 'dead'); note('No fuel'); return; }
    ign.will = wear.hurt < SICK || Math.random() < CHANCE; ign.crank = .9; sound.crank(.9, ign.will ? 'catch' : 'cough');
  }
  function engine(dt) {
    if (S.pilot && !ign.on && !wear.broken) { ign.on = true; ign.crank = 0; ign.stalled = false; } // the autopilot starts it for itself
    ign.wait = Math.max(0, ign.wait - dt);
    if (ign.crank && (ign.crank -= dt) <= 0) { ign.crank = 0; if (ign.will) { ign.on = true; ign.stalled = false; } else { ign.wait = AGAIN; note('It coughed but would not start. Try again', 2200); } }
    if (ign.on && !ign.crank && S.playing && !S.pilot && !wear.broken && wear.hurt >= SICK) { if ((ign.clock += dt) >= EVERY) { ign.clock = 0; if (Math.random() < CHANCE) { ign.on = false; ign.stalled = true; sound.stall(); call('Engine stalled', TOUCH ? 'Tap Gas to try it again' : 'Tap the accelerator to try it again', 3000); } } } else if (wear.hurt < SICK) ign.clock = 0;
    const pedal = car.input.throttle > .5 || (ign.pedal && car.input.throttle > .25); if (pedal && !ign.pedal && ign.stalled && !ign.on && S.playing) crank(); ign.pedal = pedal; // a fresh tap of the pedal, not holding it down
    if (!ign.on && !ign.crank && !ign.stalled && S.playing && !S.fix && car.input.throttle > .5 && (ign.nag -= dt) <= 0) { ign.nag = 4; note(wear.broken ? `Mend the ${car.C.word} first` : TOUCH ? 'The engine is off. Tap Start' : 'The engine is off. Press I to start it', 2600); }
    const run = ign.on && !ign.crank, txt = ign.crank ? '…' : run ? 'Stop' : 'Start'; if (ignEl.lastChild.textContent !== txt) ignEl.lastChild.textContent = txt;
    attr(ignEl, 'aria-pressed', run); ignEl.classList.toggle('need', !run && !ign.crank && !wear.broken && S.playing); ignEl.classList.toggle('crank', !!ign.crank || ign.wait > 0);
  }
  ignEl.onclick = (e) => { ignition(); e.currentTarget.blur(); }; if (TOUCH) ignEl.addEventListener('pointerdown', (e) => { e.preventDefault(); ignition(); }); // the touch controls keep taps from becoming clicks
  const wear = new Wear(), wrench = new Wrench(), hands = new Map(), fixEl = $('#fix'), spin = $('#spin'), arm = spin.querySelector('.wrench'), zone = spin.querySelector('.zone');
  const apart = (r) => { const a = car.body.translation(), b = r.body.translation(); return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); };
  function helped(from, hit) { // a friend is at your engine too
    const r = coop.remotes.get(from), t = coop.now, h = hands.get(from); if (!wear.broken || !r?.live || apart(r) > REACH + 4) return; if (!h) note(`${r.name} is helping`);
    const ok = hit && t - (h?.hit ?? -9) > .25; hands.set(from, { t, hit: ok ? t : h?.hit ?? -9 }); if (ok && S.fix?.on) { wear.turn(); sound.wrench(true); }
  }
  function turn() { // a tap of the wrench
    const f = S.fix; if (!f?.on) return; const good = wrench.tap(); if (good === null) return; sound.wrench(good); spin.classList.remove('good', 'miss'); void spin.offsetWidth; spin.classList.add(good ? 'good' : 'miss'); navigator.vibrate?.(good ? 25 : 60);
    if (good && f.tyre) { if (!wear.nut()) return; f.did++; if (wear.tyres) { note(`Tyre fixed. ${wear.tyres} to go`); wrench.reset(); } else { S.fix = null; sound.mended(); call('Good as new', 'Off you go', 2400); } return; }
    if (good) { if (f.r) coop.send({ type: 'help', to: f.r.id, hit: true }); else wear.turn(); }
  }
  const left = (d) => { const n = Math.max(1, Math.round((1 - d) * TURNS)); return `${n} good turn${n > 1 ? 's' : ''} to go`; }, work = (r) => { S.fix = { r, on: false, sent: 9 }; wrench.reset(); S.near = null; }, lend = () => { const r = S.near; if (r?.fixing && !wear.broken) work(r); };
  const still = () => Math.abs(car.speed) < 1 && car.grounded > 2 && rig.body.matrixWorld.elements[5] > .5;
  function tyres() { // the yellow button: mend tyres before the engine gives up, standing still
    if (S.fix || S.pilot || !S.playing || !wear.tyres) return; if (Math.abs(car.speed) > 2.5 || car.input.throttle > .1) { note(`Stop the ${car.C.word} first`); return; } /* only rolling back on a slope: the handbrake goes on, and work starts once it is still */ wear.nuts = 0; work(null); Object.assign(S.fix, { tyre: true, did: 0, jumps: car.jumps }); note('Two good turns fix a tyre', 2500);
  }
  $('#mend').onclick = (e) => { e.currentTarget.blur(); tyres(); };
  fixEl.onpointerdown = (e) => { if (e.target.id === 'leave') return; e.preventDefault(); turn(); }; $('#leave').onclick = (e) => { e.currentTarget.blur(); S.fix = null; }; $('#help').onclick = (e) => { e.currentTarget.blur(); lend(); };
  function hold() { if (S.hop || S.drone) { car.input = { throttle: 0, brake: 0, steer: 0, hand: 1 }; return; } // before the physics: hands off the pedals while something is being mended
    const f = S.fix; if ((f?.r || f?.tyre) && car.input.throttle > .1) S.fix = null; if (!S.fix && !touch?.arranging && !shoot.on && !ui.atlas.over) return; const v = Math.abs(car.speed); car.input = { throttle: 0, brake: v > 1.5 && !car.rev ? .5 : 0, steer: v > 1.5 ? car.input.steer : 0, hand: v < 3 ? 1 : 0 };
  }
  function repairs(dt) {
    const calm = still(); for (const [id, h] of hands) if (coop.now - h.t > 1.5) hands.delete(id);
    if (S.playing && !S.pilot && wear.feel(dt, car.knock, car.thump, car.jumps)) { work(null); hands.clear(); sound.broke(); ign.on = false; ign.crank = 0; ign.stalled = false; call('Broken down', 'Stopping to fix it', 2200); } car.knock = 0; if (wear.broken && !S.fix && S.playing && !S.pilot && !S.hop && !S.drone) work(null); /* a broken car can always be mended: the job goes on after the toll or a tunnel */
    let f = S.fix; if (f?.tyre) { f.on = calm; if (car.jumps !== f.jumps || Math.abs(car.speed) > 4 || !wear.tyres) S.fix = f = null; } // put down elsewhere, or knocked away
    else if (f && !f.r) { f.on = calm; if (calm && wear.mend()) { const who = [...hands.keys()].map((id) => coop.remotes.get(id)?.name).filter(Boolean).join(' and '); S.fix = f = null; hands.clear(); sound.mended(); call('Good as new', `${who ? `Thank ${who}. ` : ''}${TOUCH ? 'Tap Start' : 'Press I'} to start the engine`, 3400); } }
    else if (f) {
      f.on = f.r.live && f.r.fixing && calm; if (f.r.live && !f.r.broken) { call('Good as new', `${f.r.name} is back on the road`, 2400); sound.mended(); S.fix = f = null; } else if (!f.r.live || !coop.playing || apart(f.r) > REACH + 2) S.fix = f = null;
      else if (f.on && (f.sent += dt) > .5) { f.sent = 0; coop.send({ type: 'help', to: f.r.id, hit: false }); }
    }
    if (S.playing && !S.pilot) wear.roll(dt, car.speed); if (wear.burst >= 0 && S.playing) { const w = car.wheels[wear.burst], turn = Math.floor((w.spin || 0) / 6.283); if (turn !== S.flap) { if (S.flap !== undefined && Math.abs(car.speed) > 1.5) sound.flap(Math.min(1, Math.abs(car.speed) / 12)); S.flap = turn; } } /* you hear the flat tyre going round */ if (wear.popped) { wear.popped = false; sound.pop(); const i = wear.burst, b = car.body, m = b.mass(), h = rig.wheels[i].p.getWorldPosition(V()); b.applyImpulseAtPoint({ x: 0, y: -m * 1.6, z: 0 }, h, true); b.applyTorqueImpulse({ x: 0, y: (i % 2 ? -1 : 1) * m * .9, z: 0 }, true); /* the corner drops and the truck twitches toward it */ if (S.playing) call(`${TYRES.find((t) => t[1] === wear.burst)[0]} tyre burst`, 'Stop and fix the tyres', 2600); } const weak = wear.hurt >= WEAK && !wear.broken; if (weak && !S.weak && S.playing) call('Engine losing power', 'Stop and fix the tyres', 2600); S.weak = weak; Object.assign(car, { power: !ign.on || ign.crank || wear.cough(dt) || (MAP.trip && (tank.level <= 0 || (tank.level < .025 && Math.random() < .05))) ? 0 : wear.power, /* the last drops: the engine stutters, then stops */ hurt: wear.hurt, flat: wear.burst, broken: wear.broken, fixing: !!(f && !f.r && !f.tyre && f.on) /* friends can only help with the engine */, done: wear.done });
    S.near = null; for (const r of crew()) { if (r.broken && !r.told && S.playing) note(`${r.name} broke down. ${TOUCH ? 'Tap Find in the menu' : 'Press J'} to go and help`, 4500); r.told = r.broken; if (!S.fix && !S.pilot && S.playing && r.fixing && calm && apart(r) < REACH && !(S.near && apart(S.near) < apart(r))) S.near = r; }
    // trucks: bonnets and smoke, everyone's
    rig.bonnet(car.fixing, dt); const puff = wear.broken ? 1 - wear.done * .7 : [0, .1, .28, .8][stage(wear.hurt)]; if (puff && S.playing) rig.smoke(fx, dt, puff, car.body.linvel()); for (const [r, o] of friends) if (r.live) { o.g.bonnet(r.fixing, dt); if (r.broken || r.stage) o.g.smoke(fx, dt, r.broken ? 1 - r.done * .7 : [0, .1, .28, .8][r.stage], r.body.linvel()); }
    // panel
    const on = !!f?.on, help = $('#help'); if (on) { wrench.step(dt); arm.style.transform = `rotate(${wrench.a.toFixed(1)}deg)`; zone.style.strokeDasharray = `${wrench.width} 360`; zone.style.transform = `rotate(${wrench.zone.toFixed(1)}deg)`; const d = f.tyre ? wear.nuts / NUTS : f.r ? f.r.done : wear.done, n = f.r ? 0 : hands.size; fixEl.querySelector('.job i').style.transform = `scaleX(${d.toFixed(3)})`; fixEl.children[0].textContent = f.tyre ? `${TYRES[wear.next][0]} tyre` : f.r ? `Helping ${f.r.name}` : `Fixing your ${car.C.word}`; fixEl.children[1].textContent = f.tyre ? `Tyre ${f.did + 1} of ${f.did + wear.tyres}, damage ${Math.round(wear.hurt * 100)}%` : n ? `${left(d)}, ${n} ${n > 1 ? 'friends' : 'friend'} helping` : f.r ? left(f.r.done) : left(wear.done); }
    const way = f?.tyre ? 'Drive on' : f?.r ? 'Stop helping' : ''; if (way !== S.way) { S.way = way; const b = $('#leave'); b.textContent = way; b.hidden = !way; } /* a tyre job can turn into a dead engine, and there is no leaving that */
    if (fixEl.hidden === on) { fixEl.hidden = !on;  $('#hud').classList.toggle('fixing', on); if (on) touch?.release(); } const offer = S.playing && !S.pilot && !f && !S.halt && !S.hop ? wear.tyres : 0; if (offer !== S.offer) { const b = $('#mend'); if (offer && !S.offer) note(`Stop and ${TOUCH ? 'tap the yellow button' : 'press Enter'} to fix a tyre`, 3500); S.offer = offer; b.hidden = !offer; b.lastElementChild.textContent = offer; b.setAttribute('aria-label', `Fix ${offer} tyre${offer > 1 ? 's' : ''}`); } $('#mend').classList.toggle('wait', Math.abs(car.speed) > 2.5);
    const text = S.near ? `Help ${S.near.name} fix it` : ''; if (help.textContent !== text) { help.textContent = text; help.hidden = !text; }
    const pc = Math.round(wear.hurt * 100); if (pc !== S.pc) { const d = $('#dmg'), up = pc > (S.pc || 0); S.pc = pc; d.setAttribute('aria-valuenow', pc); d.children[1].textContent = `${pc}%`; d.querySelector('i').style.transform = `scaleX(${pc / 100})`; d.className = `${pc > 60 ? 'bad' : ''}${up ? ' ouch' : ''}`; if (up) { clearTimeout(S.ouch); S.ouch = setTimeout(() => d.classList.remove('ouch'), 350); } }
  }
  // --- fuel, on trips: used as you drive, filled at fuel stations, shared with friends, brought by the van when it runs out
  const tank = new Tank(), fuelEl = $('#fuel'), giveEl = $('#give');
  function pour() { const r = S.give; if (!r) return; const k = tank.give(SHARE); if (!k) { note('Not enough fuel left to share'); return; } coop.send({ type: 'fuel', to: r.id }); r.fuel = Math.min(1, (r.fuel ?? 0) + k); sound.lever('in', .8); note(`You gave ${r.name} some fuel`, 2200); }
  function poured(from) { const r = coop.remotes.get(from); if (!MAP.trip || !r?.live || apart(r) > 16) return; const dry = tank.level <= 0; tank.take(SHARE); sound.mended(); call(`${r.name} gave you fuel`, dry ? 'The engine is running again' : 'Say thank you', 2400); if (dry) S.van = null; }
  const pumpEl = $('#pump'); let pumpHeld = false, pumpWas = false;
  { const hold = (on) => (e) => { e.preventDefault?.(); pumpHeld = on; }; pumpEl.addEventListener('pointerdown', (e) => { pumpEl.setPointerCapture?.(e.pointerId); hold(true)(e); }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pumpEl.addEventListener(ev, hold(false)); pumpEl.addEventListener('contextmenu', (e) => e.preventDefault()); }
  function pumping(dt) { // at a pump, parked: hold the button (or U) and the tank fills as long as you hold it
    const at = !!MAP.trip && S.playing && !S.hop && !lobby.on && !!S.atPump && Math.abs(car.speed) < .6, need = tank.level < .995, on = at && need && (pumpHeld || keys.has('KeyU'));
    if (pumpEl.hidden === at) { pumpEl.hidden = !at; if (!at) pumpHeld = false; }
    if (on) { tank.take(dt / 6); if (tank.level >= .995) { tank.level = 1; note('Tank full', 1800); } } // about six seconds from empty to full
    if (on !== pumpWas) { pumpWas = on; sound.pump(on); pumpEl.classList.toggle('on', on); }
    if (at) { const pc = Math.round(tank.level * 100); if (pc !== S.ppc || need !== S.pneed) { S.ppc = pc; S.pneed = need; pumpEl.style.setProperty('--lv', (tank.level).toFixed(3)); pumpEl.querySelector('span').textContent = need ? 'Hold to fill' : 'Tank full'; pumpEl.querySelector('b').textContent = `${pc}%`; pumpEl.disabled = !need; } }
  }
  function fuelling(dt, n) {
    const on = !!MAP.trip && S.playing; if (fuelEl.hidden === on) { fuelEl.hidden = !on; $('#hud').classList.toggle('tank', on); } if (!on) { car.fuel = undefined; S.give = null; hide(giveEl, true); return; }
    if (!S.hop && !lobby.on && !S.halt && tank.burn(dt, car, wear.hurt, S.rough || 0) && S.playing) { call('Out of fuel', coop.playing && crew().length ? 'A friend can share theirs, or call the fuel van' : 'Stop and call the fuel van', 3600); sound.broke(); }
    const pad = n && MAP.pads?.find((p) => !p.view && n.s > p.a && n.s < p.b && n.lat * p.side > track[n.i].w), here = pad && !S.halt && Math.abs(car.speed) < .6; // parked at a fuel station other than the stop
    S.atPad = here; S.atPump = here && atPump(n.s - pad.s, n.lat * pad.side - track[n.i].w); // on the forecourt; and beside a pump, where the pump button fills the tank
    if (!S.wasLow && tank.level < .2 && tank.level > 0) call('Low on fuel', 'Drive gently to the next fuel stop', 3000); S.wasLow = tank.level < .2; car.fuel = tank.level;
    // the van: called once you have stopped with an empty tank, slower with friends around who could share
    const van = S.van; if (van && (van.t -= dt) <= 0) { S.van = null; tank.take(RESCUE); sound.mended(); call('The fuel van came', 'A quarter of a tank. Drive gently', 2600); } else if (van && Math.ceil(van.t) !== van.shown) { van.shown = Math.ceil(van.t); if (van.shown % 5 === 0 || van.shown < 4) note(`Fuel van in ${van.shown} s`, 1200); }
    // sharing: stopped beside a friend who is lower than you
    let give = null; if (!S.fix && !S.pilot && !S.halt && Math.abs(car.speed) < 1 && tank.level >= KEEP + SHARE) for (const r of crew()) if (apart(r) < 9 && Math.abs(r.speed) < 1 && (r.fuel ?? 1) < .9 && (r.fuel ?? 1) < tank.level && (!give || r.fuel < give.fuel)) give = r; S.give = give;
    const text = give ? `Give ${give.name} fuel` : tank.level <= 0 && !S.van && Math.abs(car.speed) < 1 && !S.near ? 'Call the fuel van' : ''; if (giveEl.textContent !== text) { giveEl.textContent = text; giveEl.hidden = !text; }
    const pc = Math.round(tank.level * 100), st = tank.level < .2 ? 'low' : tank.style; if (pc !== S.fpc || st !== S.fst) { S.fpc = pc; S.fst = st; fuelEl.setAttribute('aria-valuenow', pc); fuelEl.children[0].textContent = st === 'eco' ? 'Fuel, eco' : st === 'thirsty' ? 'Fuel, thirsty' : 'Fuel'; fuelEl.children[1].textContent = `${pc}%`; fuelEl.querySelector('i').style.transform = `scaleX(${(pc / 100).toFixed(2)})`; fuelEl.className = st; }
  }
  // --- on trips you stay near the road: a warning first, then the land pushes you back. Off the tarmac the truck drinks more
  const OUT = [40, 58]; // metres past the edge of the road: the warning, and as far as you can go
  function tether(dt, n) {
    S.rough = 0; if (!MAP.trip || !S.playing || S.hop) return; const g = car.wheels.filter((w) => w.ground); S.rough = g.length ? g.filter((w) => w.surf !== 'tar').length / g.length : S.rough;
    if (S.rough > .5) { if ((S.offT = (S.offT || 0) + dt) > 2) dirty(); } else S.offT = 0;
    const p = car.body.translation(); if (MAP.alts?.length) { const m = MAP.altAt(p.x, p.z); if (m && m.d < m.alt.w + OUT[0]) { S.farT = 0; return; } } /* near a side track: that is road too */ const at = n || S.lastNear; if (n) S.lastNear = n; if (!at) return; const c = MAP.on(at.s), dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), past = (n ? d : 999) - c.w;
    if (MAP.padAt?.(at.s, at.lat, 2)) return; // the fuel stations go back further
    if (past > OUT[0] && !S.farT) { S.farT = 1; call('Too far from the road', 'Turn back, the city does not go further', 2600); } else if (past < OUT[0] - 10) S.farT = 0;
    if (past > OUT[1] || !n) { const ux = dx / d, uz = dz / d, v = car.body.linvel(), out = v.x * ux + v.z * uz; if (out > -2) car.body.setLinvel({ x: v.x - ux * (out + 2), y: v.y, z: v.z - uz * (out + 2) }, true); } // nothing more outward, and a nudge back in
  }
  // --- driver XP: 50 for a clean kilometre, 100 for a clean rough stretch; 1000 to a level. Kept in this browser
  const driver = new Driver(store), licence = Object.assign(new Licence(store, driver), { journey }), xpEl = $('#xp'), titleXp = $('#driver'); addEventListener('pagehide', () => licence.save());
  const showDriver = () => { titleXp.textContent = driver.xp ? driver.line : 'Drive clean to earn XP'; }; showDriver();
  const RAMMED = ['That was someone\u2019s dad', 'Easy. People live here', 'Somewhere, an insurance man is crying', 'They were only going to the market', 'Horn OK Please. Not ram'];
  function rammed(v) { // you knocked one off the road: it costs you, a little more each time
    if (!S.playing || S.pilot) return; S.rams = (S.rams || 0) + 1; const cost = Math.min(60, 15 * S.rams); if (sound.c) sound.hit(5); if (!wear.broken) wear.hurt = Math.min(.95, wear.hurt + .025 + .04 * Math.min(1, v.T.mass / 9000)); // some of it is yours: dents, a bent bumper
    if (driver.xp > 0) { driver.add(-Math.min(cost, driver.xp)); showDriver(); } note(`${RAMMED[(S.rams - 1) % RAMMED.length]}. -${cost} XP`, 2600);
  }
  function earn(n, why) {
    if (S.pilot || !S.playing) return; const up = driver.add(n); xpEl.querySelector('b').textContent = `Level ${driver.level}`; xpEl.querySelector('span').textContent = `+${n} XP  ${why}`; xpEl.querySelector('i').style.transform = `scaleX(${(driver.into / 1000).toFixed(3)})`;
    xpEl.hidden = false; xpEl.classList.remove('on'); void xpEl.offsetWidth; xpEl.classList.add('on'); clearTimeout(earn.t); earn.t = setTimeout(() => xpEl.classList.remove('on'), 3200); sound.lever('in', .5);
    if (up) { call(`Level ${driver.level}`, 'Your driving is getting cleaner', 3600); sound.mended(); } showDriver();
  }
  function dirty() { if (S.km) S.km.dirty = true; if (S.stat) S.stat.dirty = true; }
  // a stop spot: park at a lookout and the camera takes in the view, the engine goes quiet, and stopping is what earns
  function viewing(dt, n) {
    const pad = S.playing && !S.pilot && !S.fix && n && MAP.pads?.find((q) => q.view && n.s > q.a && n.s < q.b && n.lat * q.side > track[n.i].w), v = S.view;
    if (!pad || Math.abs(car.speed) > 1.2 || car.input.throttle > .1) { if (v?.on) S.snap = true; S.view = null; return; }
    if (!v || v.pad !== pad) { S.view = { pad, t: 0, on: false }; return; } v.t += dt; if (v.on || v.t < 2) return; v.on = true;
    const key = `${MAP.id}:${pad.s | 0}`; S.seen ||= new Set(); if (S.seen.has(key)) return; S.seen.add(key); call(pad.name, 'Stay a while. Drive off when you are ready', 4200); earn(LINE, `Stopped at ${pad.name}`);
    if (crew().some((r) => apart(r) < 40 && Math.abs(r.speed) < 1.2)) earn(STOP, 'Stopped together');
  }
  function rough(dt, p) { // far from the road the ground is full of stones and thorns: every 400 m out there, an even chance that a tyre gives way soon after, damage or not
    if (!S.playing || S.pilot || S.hop) return; const n = near(p.x, p.z), far = !n || n.d > track[n.i].w + 30; if (!far) { S.wild = null; return; }
    const k = S.wild ??= { m: 0, next: 150 }; if (Math.abs(car.speed) < 3) return; k.m += Math.abs(car.speed) * dt;
    if (k.m > k.next) { k.next += 400; if (wear.burst < 0 && !wear.due && !wear.broken && Math.random() < .5) wear.due = 40 + Math.random() * 220; }
  }
  function rewards(dt, n) {
    if (!S.playing || S.hop || lobby.on || S.halt) return; const k = S.km ??= { m: 0, h0: wear.hurt, dirty: false }; if (!S.pilot) licence.add(Math.abs(car.speed) * dt, trunk(MAP.id)); /* every metre counts on the licence, road or not */
    if (S.pilot || wear.hurt > k.h0 + .002 || car.broken || (MAP.trip && tank.level <= 0)) k.dirty = true;
    if (n && n.d < track[n.i].w + 6) k.m += Math.abs(car.speed) * dt; // only road kilometres count
    if (k.m >= 1000) { if (!k.dirty) earn(KM, 'Clean kilometre'); S.km = { m: 0, h0: wear.hurt, dirty: false }; }
  }
  giveEl.onclick = (e) => { e.currentTarget.blur(); if (S.give) pour(); else if (tank.level <= 0 && !S.van) { S.van = { t: VAN[coop.playing && crew().length ? 1 : 0], shown: 0 }; note('The fuel van is on its way', 2200); } };
  let hudT = 0;
  function blocked(n) { // warn before each road block, then say how it went
    const v = car.body.linvel(), p = n && at(n.s), along = n ? v.x * p.tx + v.z * p.tz : 0, w = S.block; if (!n || n.d > (MAP.lane ? 19 : 9) || !S.playing) { S.block = null; return; }
    if (!w) { if (Math.abs(along) < 1) return; const d = Math.sign(along), b = MAP.blocks.find((c) => { const gap = d > 0 ? c.a - n.s : n.s - c.b; return gap > 0 && gap < 60; }); if (b && b !== S.done) { S.block = { b, d, hit: false }; S.done = null; if (!S.pilot) call(b.name, keep(b, d), 2600); } return; }
    const { b, d } = w, past = d > 0 ? n.s - b.b : b.a - n.s; if (past < -90 - (b.b - b.a) || past > 40) { S.block = null; return; } // turned back, or put down somewhere else
    if (past < 0 && past > -(b.b - b.a) - 3 && !w.hit) { if (b.pits.length) w.hit = car.thump > 1; else for (let i = 0; i < car.body.numColliders() && !w.hit; i++) { const c = car.body.collider(i); phys.contactPairsWith(c, (o) => { if (solid.has(o.handle)) phys.contactPair(c, o, (m) => { if (m.numContacts()) w.hit = true; }); }); } }
    if (past > 0) { S.block = null; S.done = b; S.clean = w.hit || S.pilot ? 0 : (S.clean || 0) + 1; if (S.clean) earn(LINE, S.clean > 1 ? `Clean line, ${S.clean} in a row` : 'Clean line'); }
  }
  function hud(dt) {
    const p = car.body.translation(), n = near(p.x, p.z), sec = n && n.d < (MAP.lane ? 19 : 9) ? sectionAt(n.s) : null;
    blocked(n);
    if (sec !== S.sec) {
      if (S.sec && S.stat && S.playing && S.stat.t > 1.5) { const o = S.stat; if (S.sec.f && !o.hits && !o.dirty && !S.pilot && wear.hurt <= o.h0 + .002) earn(LINE, `Clean through ${S.sec.name}`); call(S.sec.name, o.air > .25 ? `${o.air.toFixed(2)} s in the air` : `${Math.round(o.trav * 100)} cm of wheel travel${o.hits ? `, ${o.hits} bottom-out${o.hits > 1 ? 's' : ''}` : ', never bottomed out'}`, 2600); }
      S.sec = sec; S.stat = { t: 0, air: 0, trav: 0, hits: 0, cool: 0, h0: wear.hurt }; if (sec && S.playing) { const end = sec === sections.at(-1) && traffic.list.length; call(sec.name, end ? `${sec.hint.split(/[.,] /)[0].replace(/(\d),(\d)/, '$1,$2')}. ${traffic.over} overtaken, ${traffic.bumps} bump${traffic.bumps === 1 ? '' : 's'}` : sec.hint, end ? 6000 : 3200); }
    }
    if (sec) { const o = S.stat, ys = car.wheels.map((w) => w.y); o.t += dt; o.hi = Math.max(o.hi ?? -9, ...ys); o.lo = Math.min(o.lo ?? 9, ...ys); o.trav = o.hi - o.lo; o.air = Math.max(o.air, car.air); o.cool -= dt; if (car.thump > 1 && o.cool < 0) { o.hits++; o.cool = .35; } }
    if ((hudT += dt) < .03 || !S.playing) return; hudT = 0;
    car.wheels.forEach((w, i) => { const c = corners[i], t = clamp((car.C.bump - w.y) / (car.C.bump - car.C.droop)); css(c.bar, 'top', `${(t * 100).toFixed(1)}%`); cls(c.bar, t < .12 || t > .97 ? 'hot' : ''); text(c.txt, w.ground ? `${Math.round(w.load / 9.81)} kg` : 'air'); });
    text($('#kmh'), Math.round(Math.abs(car.speed) * 3.6));
    const lv = LEVER[car.lever], hint = !car.manual || !lv.r ? '' : car.lug > .6 ? 'Shift down' : car.rpm > 4900 && car.lever < LEVER.length - 1 && lv.r > 0 ? 'Shift up' : '';
    text($('#gear'), `${car.manual ? lv.id : car.rev ? 'R' : car.gear + 1}${car.low ? 'L' : ''}`); attr($('#auto'), 'aria-pressed', !car.manual); attr($('#low'), 'aria-pressed', car.low); text($('#shiftHint'), hint);
    const rb = $('#rev').firstElementChild; css(rb, 'transform', `scaleX(${clamp(car.rpm / 5300).toFixed(2)})`); cls(rb, hint ? 'hot' : ''); attr($('#awd'), 'aria-pressed', car.awd); attr($('#lock'), 'aria-pressed', car.lock); $('#lock').classList.toggle('off', !(car.manual && (car.low || lv.lock)));
  }

  // --- cameras
  const C = { pos: V(), look: V(), yaw: 0, fov: 52, y: 0 }, want = V(), look = V(), f = V(), off = V(), qy = new THREE.Quaternion();
  function cameras(dt) {
    if (shoot.on) orbit.t = 3; // the camera stays where you turned it
    const p = rig.body.position, v = car.body.linvel(), sp = Math.hypot(v.x, v.z); f.set(0, 0, 1).applyQuaternion(rig.body.quaternion); const head = Math.atan2(f.x, f.z), mode = lobby.on ? 7 : shoot.on ? S.cam : S.drone && S.droneAt ? 10 : S.fix?.on ? S.fix.tyre ? 8 : 6 : S.view?.on && !S.view.free ? 9 : S.playing ? S.cam : MAP.open ? 4 : 3; if (S.camWas !== mode && (S.camWas === 6 || mode === 6 || S.camWas === 8 || mode === 8)) S.snap = true; if (S.camWas !== mode && (S.camWas === 9 || mode === 9)) C.ease = 0; S.camWas = mode; let seat = null, fov = 52;
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); if (S.snap) { C.yaw = head; C.y = p.y; lake.userData.force = true; }
    const vy = sp > 3 && car.speed > 0 ? Math.atan2(v.x, v.z) : head; C.yaw += wrap(head + wrap(vy - head) * .5 - C.yaw) * (1 - Math.exp(-dt * 3.6)); C.y += (p.y - C.y) * (1 - Math.exp(-dt * 5)); if ((orbit.t -= dt) < 0 && sp > 2) { orbit.x *= Math.exp(-dt * 2.5); orbit.y *= Math.exp(-dt * 2.5); }
    if (mode === 0) {
      const up = TOUCH ? [1.2, .7, 2.4] : [0, 0, 0], a = C.yaw + orbit.x, d = 6.4 + up[1] - car.C.cams.near + sp * .045, h = 2.2 + up[0] - car.C.cams.near * .25 + orbit.y * 4.5; /* a phone's picture is small and low: higher and a little further back, to see the road over the roof */ want.set(p.x - Math.sin(a) * d, C.y + h, p.z - Math.cos(a) * d); const ahead = (1.6 + up[2]) * Math.cos(orbit.x); look.set(p.x + Math.sin(C.yaw) * ahead, C.y + .95, p.z + Math.cos(C.yaw) * ahead); fov = 54 + clamp(sp / 28) * 14;
      if (MAP.open) { // lean out over the drop, and come closer rather than climb the hillside
        const lx = Math.cos(head), lz = -Math.sin(head), dl = p.y - height(p.x + lx * 10, p.z + lz * 10), dr = p.y - height(p.x - lx * 10, p.z - lz * 10); C.lean = (C.lean || 0) + (clamp((dl - dr) / 14, -1, 1) - (C.lean || 0)) * (S.snap ? 1 : 1 - Math.exp(-dt * 1.6));
        want.x += lx * C.lean * 1.5; want.z += lz * C.lean * 1.5; want.y += Math.abs(C.lean) * .35; look.x += lx * C.lean * .55; look.z += lz * C.lean * .55; look.y -= Math.abs(C.lean) * .25;
        let free = 1; for (let i = 3; i <= 9; i++) { const t = i / 9, x = lerp(p.x, want.x, t), z = lerp(p.z, want.z, t); if (height(x, z) + .5 > lerp(p.y + 1.1, want.y, t)) { free = Math.max(.42, (i - 1) / 9); break; } }
        C.free = S.snap ? free : (C.free ?? 1) + (free - (C.free ?? 1)) * (1 - Math.exp(-dt * (free < (C.free ?? 1) ? 12 : 2.5))); want.lerp(off.set(p.x, p.y + 1.5, p.z), 1 - C.free);
      }
      want.y = Math.max(want.y, Math.max(height(want.x, want.z), WATER) + .55); C.pos.copy(want); C.look.copy(look);
    } else if (mode === 7) fov = lobby.camera(C, camera.aspect); else if (mode === 6) { // beside the open bonnet
      const b = (S.fix.r ? friends.get(S.fix.r).g : rig).body, q = b.position; f.set(0, 0, 1).applyQuaternion(b.quaternion); const h = Math.atan2(f.x, f.z), spotAt = (o) => off.set(q.x + Math.sin(h + o) * 6.6, 0, q.z + Math.cos(h + o) * 6.6); if (!S.fix.side) { // the clearest view: nothing solid in between, not up the bank, and over the road rather than under the trees
        const see = (o) => { spotAt(o); const x = off.x, z = off.z, y = Math.max(q.y + 2.1, height(x, z) + .6), bx = q.x + f.x * 1.3, by = q.y + 1.2, bz = q.z + f.z * 1.3; let bad = 0; for (const w of [-.5, 0, .5]) { const dx = x + f.z * w - bx, dy = y - by, dz = z - f.x * w - bz, l = Math.hypot(dx, dy, dz), hit = phys.castRay(new RAPIER.Ray({ x: bx, y: by, z: bz }, { x: dx / l, y: dy / l, z: dz / l }), l + .6, true, undefined, 0xffff0007, undefined, car.body); if (hit) bad += 30; } return bad + Math.max(0, y - q.y - 2.1) * 6 + Math.min(30, near(x, z)?.d ?? 30) + Math.abs(Math.abs(o) - .75) * 3; };
        S.fix.side = [.75, -.75, .35, -.35, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3].map((o) => [see(o), o]).sort((m, n) => m[0] - n[0])[0][1];
      }
      spotAt(S.fix.side + orbit.x); C.pos.copy(off).setY(Math.max(q.y + 2.1 + orbit.y * 3, height(off.x, off.z) + .6, WATER + .6)); C.look.set(q.x + f.x * .9, q.y + .65, q.z + f.z * .9); const shift = camera.aspect > 1 ? 1.1 : 0, dx = C.look.x - C.pos.x, dz = C.look.z - C.pos.z, l = Math.hypot(dx, dz) || 1; C.look.x -= dz / l * shift; C.look.z += dx / l * shift; if (camera.aspect <= 1) C.look.y -= .9; fov = 50; // the panel sits on the right
    } else if (mode === 8) { // low beside the tyre being mended, walking round the truck to the next one
      const i = TYRES[wear.next][1], sx = i % 2 ? -1 : 1, sz = i < 2 ? 1 : -1, e = S.snap ? 1 : 1 - Math.exp(-dt * 4.5), to = Math.atan2(sx * 2.6, sz * 2.5); C.walk = S.snap ? to : C.walk + wrap(to - C.walk) * e; // the angle round the truck, so it never cuts through
      want.copy(rig.wheels[i].p.position).applyQuaternion(rig.body.quaternion).add(p); if (S.snap) C.hub = want.clone(); else C.hub.lerp(want, e); const a = head + C.walk + orbit.x, d = 3.7; C.pos.set(p.x + Math.sin(a) * d, 0, p.z + Math.cos(a) * d); C.pos.y = Math.max(C.hub.y + .55 + Math.max(0, orbit.y) * 2, height(C.pos.x, C.pos.z) + .35, WATER + .35); C.look.copy(C.hub);
      const dx = C.look.x - C.pos.x, dz = C.look.z - C.pos.z, l = Math.hypot(dx, dz) || 1, shift = camera.aspect > 1 ? .55 : 0; C.look.x -= dz / l * shift; C.look.z += dx / l * shift; if (camera.aspect <= 1) C.look.y -= .5; fov = 48;
    } else if (mode === 10) { // paid at the toll: high up behind the friend you are waiting for
      const t = S.droneAt, a = t.h + Math.PI + Math.sin(S.t * .08) * .35; const wood = MAP.canopy ? 1 - MAP.loft(MAP.climb(t.y)) : 0, d = 26 - 17 * wood; /* over a forest, look down between the trees */ want.set(t.x + Math.sin(a) * d, t.y + 24 + 6 * wood, t.z + Math.cos(a) * d); want.y = Math.max(want.y, height(want.x, want.z) + 12);
      C.pos.lerp(want, S.snap ? 1 : 1 - Math.exp(-dt * 1.4)); C.look.lerp(off.set(t.x, t.y + 1, t.z), S.snap ? 1 : 1 - Math.exp(-dt * 4)); fov = 46;
    } else if (mode === 9) { // parked at a lookout: drift slowly back and up, looking out over the view
      const q = S.view.pad, r = MAP.on(q.s), o = q.to ? MAP.on(q.to, q.side * 30) : MAP.on(q.s, q.side * (r.w + 30)), ox = (o.x - r.x) / Math.hypot(o.x - r.x, o.z - r.z), oz = (o.z - r.z) / Math.hypot(o.x - r.x, o.z - r.z), t = S.view.t, sw = Math.sin(t * .06);
      want.set(p.x - ox * 10 + oz * sw * 5, p.y + 3.2 + Math.min(4, t * .12), p.z - oz * 10 - ox * sw * 5); look.set(p.x + ox * 140 - oz * sw * 30, p.y - 6, p.z + oz * 140 + ox * sw * 30);
      want.y = Math.max(want.y, height(want.x, want.z) + 1.5); if (C.pos.distanceTo(want) > 80) { C.pos.copy(want); C.look.copy(look); } C.ease = Math.min(1, (C.ease || 0) + dt * .35); C.pos.lerp(want, C.ease * (1 - Math.exp(-dt * 1.5))); C.look.lerp(look, C.ease * (1 - Math.exp(-dt * 1.5))); fov = 58;
    } else if (mode === 1) { // level frame beside the front axle, so you watch the wheel work against the body
      qy.setFromAxisAngle(V(0, 1, 0), head); C.pos.copy(off.set(car.C.cams.side[0], .12, car.C.cams.side[1]).applyQuaternion(qy)).add(p); C.pos.y = Math.max(C.y + .12, Math.max(height(C.pos.x, C.pos.z), WATER) + .22); C.look.copy(off.set(.42, .12, .55).applyQuaternion(qy)).add(p); C.look.y = C.y + .12; fov = 50;
    } else if (mode === 2) { C.pos.copy(off.set(0, ...car.C.cams.bonnet)).applyQuaternion(rig.body.quaternion).add(p); C.look.copy(off.set(0, car.C.cams.bonnet[0] - .44, 9)).applyQuaternion(rig.body.quaternion).add(p); fov = 66; }
    else if (mode === 5) { seat = cockpit.camera(C, rig.body, orbit, car.steer); fov = cockpit.focus ? 30 : 50; }
    else if (mode === 4) { // from out in the air, so the road you have climbed is in the picture
      const a = (C.air ??= MAP.open ? 2.25 : 0) + orbit.x; if (S.playing) C.air += dt * .012; else C.air = 2.25 + Math.sin(S.t * .05) * .35; const wood = S.playing && MAP.canopy ? 1 - MAP.loft(MAP.climb(p.y)) : 0, d = !S.playing ? 74 : MAP.open ? 58 - 24 * wood : 26; /* over a forest, look down between the trees */ want.set(p.x + Math.sin(a) * d, p.y + (!S.playing ? -6 : MAP.open ? 20 + 26 * wood : 12) + orbit.y * 24, p.z + Math.cos(a) * d); want.y = Math.max(want.y, height(want.x, want.z) + (MAP.canopy || 6));
      const e = S.snap ? 1 : 1 - Math.exp(-dt * 1.8); C.pos.lerp(want, e); C.pos.y = Math.max(C.pos.y, height(C.pos.x, C.pos.z) + (MAP.canopy || 6) - 3); C.look.lerp(off.copy(p).setY(p.y + (S.playing ? 1 : 26)), S.snap ? 1 : 1 - Math.exp(-dt * 6)); fov = S.playing ? 40 : 50;
    } else {
      const n = near(p.x, p.z); if (!S.spot || S.snap || S.spot.distanceTo(p) > 30) {
        const s = (n ? n.s : 0) + 17, t = at(s); let side = (S.side = -(S.side || 1)) * (6.2 + Math.random() * 2.4); if (MAP.open) { const h = (l) => Math.abs(height(t.x + t.tz * l, t.z - t.tx * l) - t.y); side = Math.sign(h(5) < h(-5) ? 1 : -1) * 4.9; } S.spot = V(t.x + t.tz * side, 0, t.z - t.tx * side); S.spot.y = Math.max(height(S.spot.x, S.spot.z), WATER, MAP.open ? t.y - 1 : -9) + .7 + Math.random() * 1.1; C.look.copy(p);
      }
      C.pos.copy(S.spot); C.look.lerp(off.copy(p).setY(p.y + .6), S.snap ? 1 : 1 - Math.exp(-dt * 8)); fov = clamp(560 / S.spot.distanceTo(p), 26, 58);
    }
    camera.position.copy(C.pos); camera.up.set(0, 1, 0); if (mode === 2) camera.up.applyQuaternion(rig.body.quaternion); if (seat) camera.up.copy(seat); camera.near = seat ? .11 : .25; camera.lookAt(C.look); if (S.bang) { const t = (performance.now() - S.bang) / 1000, a = .022 * Math.exp(-t * 7); if (t > .9) S.bang = 0; else { camera.rotateX(a * Math.cos(t * 62)); camera.rotateZ(a * .6 * Math.sin(t * 47)); } } /* the logo landed (opening.js) */ C.fov += (fov - C.fov) * (S.snap ? 1 : 1 - Math.exp(-dt * 5)); camera.fov = camera.aspect < 1 ? Math.min(88, C.fov * (1 + (1 - camera.aspect) * .7)) : C.fov; /* held upright: see more road */ if (shoot.on) { if (mode > 0 && mode < 4) { camera.rotateOnWorldAxis(camera.up, orbit.x * .7); camera.rotateX(-orbit.y * .7); } /* these views do not turn by themselves */ const r = shoot.frame; camera.fov = Math.atan(Math.tan(camera.fov * Math.PI / 360) / shoot.zoom / r.part) * 360 / Math.PI; camera.setViewOffset(innerWidth, innerHeight, -r.x, -r.y, innerWidth, innerHeight); } /* the finder shows what the whole screen did, and is the middle of the picture */ else if (camera.view) camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); S.snap = false; S.speed = mode === 0 || mode === 2 ? clamp((sp - 9) / 20) : 0;
  }

  // --- the mountain: thin air, where you are, and what happens when you go over
  function mountain(dt, p) {
    const k = MAP.climb(p.y), n = near(p.x, p.z), up = rig.body.matrixWorld.elements[5]; const hi = MAP.loft ? MAP.loft(k) : k; car.thin = 1 - (MAP.thin ?? .32) * k; sound.high = hi; atmos.altitude(hi);
    if (S.pilot && n && n.s > (MAP.run ? MAP.run[1] - 5 : track.L - 45)) { car.reset(S.playing ? MAP.start : MAP.attract); S.snap = true; S.safe = null; return; }
    const alt = !!MAP.drive?.(p.x, p.z), on = n && (alt || (MAP.hard ? MAP.hard(n) : n.d < 5.6)) && car.grounded > 2 && up > .5; S.safe ||= { s: n ? n.s : MAP.start, y: p.y }; const o = S.safe;
    if (on && (alt || Math.abs(n.s - o.s) < 30)) { o.s = n.s; o.y = p.y; S.lost = S.fell = 0; if (!alt) heed(n); }
    else { S.lost += dt; S.fell = p.y < o.y - 7 ? S.fell + dt : 0; if (on && !S.fell && S.lost > 4) S.safe = null; } // took another way round: that is fine
    if (MAP.tollAt != null && S.playing && !S.pilot && n && !S.paid && !S.hop && n.s > MAP.tollAt + 2) { car.reset(MAP.tollAt - 14); S.snap = true; S.safe = null; note('Pay at the toll booth to go on'); return; } // round the fences: back to the booth
    if (MAP.run && S.playing && !S.pilot && n && MAP.tollAt == null) { // a leg has two ends
      const [a, b] = MAP.run, q = MAP.stop, late = n.s - (q ? q.roam ?? q.s + 45 : b - 30) /* roam: how far the road goes on past a stop worth driving past */; if (late > 0 !== !!S.past) { S.past = late > 0; if (S.past) q?.roam ? call('The end of the bay', 'Turn round at the gap for one more look', 3200) : q?.ready ? call('You passed the fuel stop', 'Turn round, it is on the other side now', 3200) : call('That is all for now', 'The next part of the trip is still being built', 5000); }
      if (late > 170 || n.s < a - 190) { car.reset(late > 0 ? (q ? q.s : b) - 75 : a + 30); S.snap = true; S.safe = null; S.past = false; return; }
    }
    if (S.fell > 2.6) { const drop = Math.round(o.y - p.y); recover(); S.stuck = 0; S.fell = S.lost = 0; if (S.playing) call('Over the edge', `${drop} m down. Back to ${MAP.place(o.s).replace(/^Loop/, 'loop')}`, 2600); }
    if ((S.tripT = (S.tripT || 0) - dt) < 0) { S.tripT = .2; text($('#trip b'), MAP.left ? `${MAP.left(o.s).toFixed(1)} km` : `${MAP.metres(p.y).toLocaleString('en-IN')} m`); text($('#trip span'), MAP.place(o.s)); css($('#trip i'), 'transform', `scaleX(${MAP.progress(o.s).toFixed(3)})`); }
  }

  // --- names over friends' trucks, distances in the list
  const tp = V(); let tagT = 0;
  function tags(dt) {
    const me = rig.body.position, list = (tagT += dt) > .25; if (list) tagT = 0;
    for (const [r, o] of friends) {
      const p = o.g.body.position, d = p.distanceTo(me), show = r.live && tp.set(p.x, p.y + 2.1, p.z).project(camera).z < 1 && Math.abs(tp.x) < 1.05 && Math.abs(tp.y) < 1.05;
      o.tag.style.opacity = show ? clamp(1.25 - d / 400, .45, 1) : 0; if (show) o.tag.style.transform = `translate(-50%, -100%) translate(${((tp.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - tp.y) / 2 * innerHeight).toFixed(1)}px)`;
      if (list) { pals.hurt(r, o.tag); const s = $(`#crew [data-id="${r.id}"] .far`); if (s) s.textContent = !r.live ? 'arriving' : r.broken ? 'broken' : `${Math.round(d)} m`; const i = o.tag.querySelector('i'), w = r.fixing ? `fixing ${Math.round(r.done * 100)}%` : r.broken ? 'broken down' : MAP.trip && r.fuel <= 0 ? 'out of fuel' : MAP.trip && r.fuel < .15 ? 'low on fuel' : ''; if (i.textContent !== w) i.textContent = w; }
    }
  }

  // --- the camera and its photos
  let stale = true; // the picture has to be drawn again, even behind the open diary: the window changed
  const paint = (p) => { // draw the world as the camera sees it. Behind the open diary the last picture stays
    if (ui.atlas.on && !stale) return; stale = false;
    U.uTime.value = S.t; U.uCam.value.copy(camera.position); U.uCar.value.set(p.x, p.y - .4, p.z, 0); lawn.userData.update(camera.position); ground.userData.update?.(camera.position, window.__all); shades?.userData.update(p); if (!window.__all) for (const o of distant) { const d = o.boundingSphere.center.distanceTo(camera.position) - o.boundingSphere.radius; o.visible = d >= o.userData.from && d < o.userData.reach; }
    renderer.info.reset(); cockpit.reflect(renderer, scene, lake, camera); if (S.darkT != null) { const k = Math.min(1, (performance.now() - S.darkT) / 2600); S.dark = 1 - k * k * (3 - 2 * k); if (k >= 1) S.darkT = null; } post.beams.aim(S.playing ? [rig, ...[...friends].flatMap(([r, o]) => r.live ? [o.g] : [])] : [], camera, S.lamps || 0, 1 + 1.3 * (S.wet || 0) + 1.8 * (S.mist || 0) + .5 * (S.roof || 0), cockpit.root.visible); post.render(scene, camera, { exposure: S.exposure, time: S.t, speed: shoot.on ? 0 : S.speed, fade: S.fade * (1 - (S.dark || 0)), grade: MAP.grade }); /* S.dark: the black of getting in, drawn by the renderer */
  };
  const photos = new Photos(() => { if (shoot.on) shoot.count(); });
  const shoot = new Shoot(canvas, { photos, touch, can: () => S.playing && !S.hop && !S.drone && !settings.on && !leaving.on && !touch?.arranging && !(S.dark > .3), alone: () => !coop.playing,
    view(i) { if (i === undefined) { S.cam = S.ownCam ?? S.cam; S.ownCam = undefined; } else { S.ownCam ??= S.cam; S.cam = i; } orbit.x = orbit.y = 0; C.air = undefined; S.spot = null; S.snap = true; if (i !== undefined) { touch?.release(); touch?.shut(); keys.clear(); } },
    grab(r) { // drawn once more, sharp enough for a print whatever the picture quality, then back
      const W = innerWidth, H = innerHeight, k = Math.min(Math.max(scale, 800 / r.width), 2600 / Math.max(W, H)), cv = Object.assign(document.createElement('canvas'), { width: 800, height: 800 }), g = cv.getContext('2d'), p = car.body.translation(), w = Math.round(W * k), h = Math.round(H * k);
      renderer.setSize(w, h, false); post.size(w, h); fx.u.uH.value = h * 1.1; paint(p); g.imageSmoothingQuality = 'high'; g.drawImage(renderer.domElement, r.left / W * w, r.top / H * h, r.width / W * w, r.height / H * h, 0, 0, 800, 800); resize(); paint(p); return cv;
    },
    where() { const t = trunk(MAP.id), road = ROADS.includes(t) ? t : 'mumbai', p = car.body.translation(), n = near(p.x, p.z), s = n ? n.s : 0, sec = n && n.d < 30 && sectionAt(s); return { road, u: MAPS[t] === MAP || t === MAP.id ? +clamp(s / track.L).toFixed(4) : null, name: { valley: 'Valley', gata: 'Gata Loops', rohtang: 'Rohtang' }[road] || 'last', title: sec?.name || MAP.place?.(s).replace(/ of \d+$/, '') || MAP.title }; },
    diary: (id) => ui.atlas.open(true, id ?? 0), click: () => sound.shutter(), left: () => { if (ui.atlas.over) ui.atlas.open(false); if (photos.list.length > S.shots) { book.classList.remove('hop'); void book.offsetWidth; book.classList.add('hop'); } } });
  const book = $('#book'); book.onclick = () => { book.blur(); diary(); };
  function diary() { // the whole diary over the drive, open at this road. Alone, the world stands still meanwhile; with friends it goes on, and your car brakes
    if (!S.playing || S.hop || shoot.on || settings.on || leaving.on || touch?.arranging || S.dark > .3 || ui.atlas.on) return; const id = trunk(MAP.id); licence.save(); keys.clear(); touch?.release(); touch?.shut(); ui.atlas.open(true, 0, ROADS.includes(id) ? id : 'mumbai');
  }
  const photoBtn = $('#photo'); photoBtn.onclick = () => { photoBtn.blur(); act.KeyY(); };
  function pause(dt) { // the camera or the diary is out and nobody else is on the road: only the camera moves
    const inside = S.cam === 5; cockpit.show(inside); atmos.sun.shadow.radius = inside ? .6 : shade; sound.hush(true); const y = car.body.translation().y; cockpit.update(dt, car, shifter, S.lamps, MAP.metres ? MAP.metres(y) : 1850 + y, atmos.hour); cameras(dt); paint(car.body.translation());
  }

  // --- frame
  function frame(dt) {
    if (shoot.still || (ui.atlas.over && !coop.playing)) { pause(dt); return; }
    S.rate += ((S.slow ? .22 : 1) - S.rate) * (1 - Math.exp(-dt * 8)); const sdt = dt * S.rate; S.t += sdt; S.acc += sdt; car.thump = 0; car.knock ||= 0;
    const trucks = [Traffic.watch(car.body, car.C.size), ...crew().map((r) => Object.assign(Traffic.watch(r.body, r.C.size), { horn: r.horn }))], led = S.pilot ? traffic.guide(trucks[0]) : null; trucks[0].horn = car.horn = (S.horn = Math.max(0, (S.horn || 0) - dt)) > 0; traffic.lead = coop.drives; traffic.frame(sdt, trucks, trucks[0], MAP.crowd && !LITE ? 560 : 340) /* drawn out to where the haze hides them, so they do not pop in */; if (coop.playing && coop.id >= 0 && traffic.lead && MAP.open && (traffic.sent += dt) > SEND) { traffic.sent = 0; coop.traffic(traffic.pack()); }
    const veil = S.dark > .02; /* the road's title is still up: no cards over it */ if (S.playing && !veil) tutor.update(dt); if (S.playing) { S.drove = (S.drove || 0) + dt; S.since = (S.since || 0) + dt; } if (!shoot.on && !veil) tips.update(dt, !tutor.on); if (touch && !touch.sheet.hidden) touch.paint({ sound: sound.on, stage: stageAt(atmos.hour), leads: coop.leads, slow: S.slow, pilot: S.pilot, team: coop.playing }); touch?.update(dt, S.pilot, car.input.steer);
    if (wear.broken) S.mended = false, S.wasBroken = true; else if (S.wasBroken) { S.wasBroken = false; S.mended = true; } if (ign.on) S.mended = false; /* just repaired, engine still off */
    if (S.playing && !S.pilot) { // reminders that come back: lights off after dark, and pressing on against the parking brake
      S.nagPark = Math.max(0, (S.nagPark || 0) - dt); S.pushing = pbrake.on && ign.on && car.input.throttle > .4 ? (S.pushing || 0) + dt : 0;
      if (S.pushing > .9 && !S.nagPark) { note(TOUCH ? 'The parking brake is on. Tap it to let it off' : 'The parking brake is on. Tap Space to let it off', 3200); S.nagPark = 12; }
      const night = atmos.hour >= 19.2 || atmos.hour < 5.3; S.nagDark = night && car.beam === 0 && ign.on && Math.abs(car.speed) > 2 ? (S.nagDark ?? 20) - dt : Math.max(S.nagDark ?? 20, 8);
      if (S.nagDark <= 0) { note(TOUCH ? 'It is dark. Tap the light to turn your headlights on' : 'It is dark. Press K for your headlights', 3600); S.nagDark = 75; }
    }
    S.rolling = S.playing && !S.pilot && !pbrake.on && !car.rev && car.speed < -.35 && car.input.throttle < .05 && car.input.brake < .05 ? (S.rolling || 0) + dt : 0; /* rolling back with no one on the pedals */
    if (S.playing && !S.pilot && !S.fin && (MAP.id === 'valley' || !MAP.trip)) { const t = car.body.translation(), n = near(t.x, t.z); if (n && n.d < 30) { // every twelfth of the way driven, and there: a lap of the loop, or the top of the pass
      const loop = MAP.id === 'valley', u = loop ? ((n.s % track.L) + track.L) % track.L / track.L : MAP.progress(n.s), k = Math.max(0, Math.min(11, Math.floor(u * 12))); S.bins = (S.bins || 0) | (1 << k); let all = 0; for (let i = 0; i < 12; i++) all += S.bins >> i & 1;
      if (loop ? all === 12 && k === 0 : u > .996) { if (loop || all > 8) finished(); else { S.fin = true; if (!journey.has(MAP.id)) call('You skipped part of the road', 'Drive it from the start to finish it', 4500); } } } } /* jumping to a friend may skip a little of it, not most of it */
    if (S.offroad !== !!MAP.offroad) { S.offroad = !!MAP.offroad; for (const id of ['low', 'lock', 'awd']) $('#' + id).hidden = !S.offroad; } /* low range, diff lock and AWD only on a map built for them */
    if (MAP.offroad && S.playing && !S.pilot) { const v = car.body.linvel(), vh = Math.hypot(v.x, v.z), R = car.C.r || .4, turning = car.wheels.map((w) => Math.abs((w.w || 0) * R - car.speed) > 2.6); /* 4x4 lessons, when the moment comes: a steep way down, a wheel spinning in the mud */
      S.steep = vh > 4.5 && -v.y / vh > .12 && !car.low ? (S.steep || 0) + dt : Math.max(0, (S.steep || 0) - dt); S.spin = Math.abs(car.speed) < 1.5 && car.input.throttle > .4 && !car.lock && turning.some(Boolean) && !turning.every(Boolean) ? (S.spin || 0) + dt : 0; } else S.steep = S.spin = 0;
    S.climb = S.playing && car.C.low && !car.low && ign.on && !S.pilot && car.input.throttle > .9 && Math.abs(car.speed) < 1.2 && !(S.stuck > .5) ? (S.climb || 0) + dt : 0; /* full gas, getting nowhere */
    if (lobby.on) car.input = { throttle: 0, brake: 1, steer: 0, hand: 1 }; else if (S.pilot) autopilot(car, led); else { input(dt); hold(); }
    let n = 0; const now = coop.now - S.acc; while (S.acc >= DT && n++ < 16) { car.step(); coop.step(now + n * DT); traffic.step(DT); phys.step(); S.acc -= DT; } if (n > 16) S.acc = 0;
    const p = car.body.translation(), up = rig.body.matrixWorld.elements[5]; S.stuck = (p.y < -1.2 || (up < .25 && Math.abs(car.speed) < 1) || (S.pilot && Math.abs(car.speed) < .3 && !(led.v < 1.5)) || Math.hypot(p.x, p.z) > MAP.bound) ? (S.stuck || 0) + dt : 0; if (S.stuck > (tips.now?.id === 'stuck' ? 7 : 2.5)) { recover(); S.stuck = 0; } // while the tip says how, you get a few seconds to do it yourself
    if (S.playing) { // the day goes by
      const dn = MAP.dusk && near(p.x, p.z); atmos.at(S.arrived && MAP.stop?.end ? Math.min(MAP.ending?.hold ?? 21.3, atmos.hour + sdt * .03) /* you made it: the sun sets, then the stars come out */ : dn ? atmos.hour + (((MAP.dusk(dn.s) - atmos.hour) % 24 + 36) % 24 - 12) * (1 - Math.exp(-sdt * .4)) /* the short way round the clock */ : advance(atmos.hour, sdt * (MAP.day ?? 1))); /* the last leg times the sunset to your arrival */ const st = atmos.time.name; if (S.stage && st !== S.stage) note(st); S.stage = st; sound.night = atmos.time.night > .5; if (coop.playing && coop.leads && (S.told = (S.told || 0) + dt) > 8) tell();
    }
    fleet?.update(traffic.list, clamp(S.acc / DT), S.lamps, S.t); const loud = traffic.list.filter((v) => v.near && v.T.mass > 5000 && v.dist < 90).sort((a, b) => a.dist - b.dist)[0]; sound.diesel(loud, loud?.dist);
    if (MAP.open) mountain(dt, p); else heed(near(p.x, p.z)); const wet = car.water > 0 ? 1 : 0; shifter.update(dt, sdt); if (lobby.on) lobby.update(dt, S.lamps); else rig.update(car, clamp(S.acc / DT), S.lamps); coop.frame(dt); const others = crew(); for (const r of others) { const o = friends.get(r); o.g.body.visible = true; o.g.update(r, clamp(S.acc / DT), S.lamps); } for (const { b, m } of kegs) { const t = b.translation(), q = b.rotation(); m.position.set(t.x, t.y, t.z); m.quaternion.set(q.x, q.y, q.z, q.w); }
    if (portal?.open && MAP.portal.gate && MAPS[MAP.portal.to]) { const n_ = near(p.x, p.z); if (S.playing && !S.summit && n_ && n_.s > MAP.portal.gate.top() - 10) { S.summit = true; note('Word from below: a lorry has turned over under loop 1. Take the diversion', 4200); } if (portal.isOpen !== !!S.summit) portal.open(!!S.summit); portal.tick?.(S.t); } // the way down is blocked once you have been to the top
    if (portal && S.playing && !S.pilot && !S.hop && !S.paid && (S.portalT || 0) < S.t) { const P = MAP.portal, u = P.where ? P.where(p.x, p.z) : -1; if (u > P.go && MAPS[P.to] && (!P.gate || S.summit)) { /* only once you have been to the top */ S.portalT = S.t + 8; if (coop.playing) enterTunnel(); else hop(P.to, null, P.caption); } } // through the tunnel: the next trip
    if (magic) { const n_ = near(p.x, p.z), am = MAP.alts?.length ? MAP.altAt(p.x, p.z) : null, lv = car.body.linvel(), lv_ = Math.hypot(lv.x, lv.z) || 1; magic.update(dt, { t: S.t, playing: S.playing && !S.pilot, s: n_ ? n_.s : -1e4, lat: n_ ? n_.lat : 99, alt: am && Math.abs(am.lat) < am.alt.w + 1 ? am.alt.i : -1, au: am ? am.s : 0, car, beam: car.beam, v: car.speed, night: atmos.time.night || 0, day: atmos.time.day || 0, camera, pos: p, fwd: { x: lv.x / lv_, z: lv.z / lv_ }, horn: S.horn || 0, wet: S.wet || 0, roof: S.roof || 0 }); }
    lights(); engine(dt); rough(sdt, p); const np = MAP.trip && near(p.x, p.z); halting(sdt, MAP.stop && np); tolling(sdt, np); repairing(sdt, np); viewing(sdt, np); tether(sdt, np); fuelling(sdt, np); pumping(sdt); rewards(sdt, np); repairs(sdt); if (carts && carts.frame([car.body, ...others.map((r) => r.body)]) && S.playing) { dirty(); const v = car.body.linvel(); car.body.setLinvel({ x: v.x * .93, y: v.y, z: v.z * .93 }, true); sound.hit(4); note('Sorry, bhaiya!', 1600); } const inside = S.playing && S.cam === 5 && (shoot.on || (!S.fix?.on && !(S.view?.on && !S.view.free))); /* the lookout shot sees the whole truck */ cockpit.show(inside); cockpit.tune(radio); const drone = S.playing && S.cam === 4 && !S.fix?.on; sound.drone = drone; music(dt, inside, drone); sound.hush(!S.playing && !lobby.on); cockpit.update(sdt, car, shifter, S.lamps, MAP.metres ? MAP.metres(p.y) : 1850 + p.y, atmos.hour); $('#hud').classList.toggle('cab', inside); atmos.sun.shadow.radius = inside ? .6 : shade; fx.step(sdt, [car, ...others]); hud(sdt); sound.cab = inside; sound.parked = lobby.on; /* engines off in the lobby */ sound.update(car, sdt, lerp(.45, 1, S.rate)); cameras(dt); tags(dt); if (flame) { const t = performance.now() / 1000, k = .85 + .15 * Math.sin(t * 13) * Math.sin(t * 7.3 + 1), n = atmos.time.night; flame.children[0].scale.set(1, k, 1); flame.children[1].scale.set(1, 2 - k, 1); flame.children[0].rotation.y = t * .7; flame.userData.light.intensity = (3 + 14 * n) * k; flame.userData.sky.userData.frame(t, n); flame.userData.kites?.userData.frame(t); for (const l of flame.userData.lamps || []) l.intensity = 1.5 + 9 * n * (.92 + .08 * Math.sin(t * 3.1 + l.id)); if (glow) { glow.material.opacity = clamp((n - .3) / .5); glow.visible = n > .3; } } if (lobby.on) lobby.plates(camera);
    const T = atmos.time, e = 1 - Math.exp(-dt * 3); S.lamps += (T.lamps - S.lamps) * e; S.exposure += (T.exp - S.exposure) * e; S.fade = Math.min(1, S.fade + dt * 1.2);
    things.userData.lamp.intensity = S.lamps * 60; things.userData.mats.window.emissiveIntensity = things.userData.mats.whole.emissiveIntensity = .5 + S.lamps * 4; const wk = lake.userData.wake; wk.set(p.x, p.z, lerp(wk.z, wet * clamp(Math.abs(car.speed) / 6), e), 0);
    { const c = camera.position, n = MAP.trip && near(c.x, c.z), r = n && MAP.on(n.s), roof = MAP.roofAt ? (MAP.roofAt(c.x, c.z, c.y) ? 1 : 0) : n && MAP.cave?.(n.s) && Math.abs(n.lat) < r.w + 1 && c.y < r.y + 6.6 ? 1 : 0, e = 1 - Math.exp(-dt * 2.5); // under a hill, and in the rain
      S.roof = (S.roof || 0) + (roof - (S.roof || 0)) * e; S.wet = (S.wet || 0) + (Math.min(1, (n && MAP.rain ? MAP.rain(n.s) : 0) + (magic?.wet || 0)) - (S.wet || 0)) * (1 - Math.exp(-dt * (magic?.wet > .05 ? 4 : .5))); S.mist = (S.mist || 0) + ((n && MAP.mist ? MAP.mist(n.s) : 0) - (S.mist || 0)) * (1 - Math.exp(-dt * .5)); atmos.shade(S.roof, S.wet, S.mist * (1 - S.roof)); rain.frame(dt, c, gfx.on('rain') ? S.wet * (1 - S.roof) : 0); sound.pour(S.wet * (1 - S.roof * .85)); }
    paint(p); if (S.playing && S.hud && !shoot.on && !(S.dark > .35)) shifter.render(scene.environment, atmos.time, S.exposure, scale);
  }
  const PICTURE = { auto: [1.75, 1.1], sharp: [2.5, 2.5], fast: [1, 1] }, dpr = () => devicePixelRatio, range = (id) => { const r = +params.get('res'); const T = tier(); return LITE || QUALITY === 'low' ? PICTURE[id].map((x) => Math.min(dpr(), r || x)) : [r || Math.min(T.supersample ? dpr() * T.supersample : dpr(), T.top), Math.min(dpr(), T.least)]; }; /* Ultra draws more pixels than the screen has, for smoother edges */ // phones: pixels per CSS pixel, at best and at worst
  let picture = store.get('washboard-picture'); if (!(picture in PICTURE)) picture = 'auto'; const first = range(picture), governor = new Governor({ top: first[0], least: first[1], ...(LITE ? { limit: 25, step: .85, check: true } : { limit: 19.5, step: .88 }) }); const pace = () => { governor.limit = 1000 / Math.min(rate.fps, HZ, 60) * (LITE ? 1.5 : 1.17); }; pace(); /* drop the sharpness only to hold the chosen frame rate, and never to go past 60 */ let scale = governor.scale; const resize = () => { const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight); renderer.setPixelRatio(1); renderer.setSize(Math.round(w * scale), Math.round(h * scale), false); post.size(Math.round(w * scale), Math.round(h * scale)); camera.aspect = w / h; fx.u.uH.value = h * scale * 1.1; stale = true; }; addEventListener('resize', resize); resize();

  // --- loop, with a resolution governor for slower machines
  // phones: on the menu a picture of the road in front stands in for the 3D world, which is not drawn at all
  const scenery = { box: $('#scenery'), id: null, show(id) { if (id === this.id || !id) return; this.id = id; const i = new Image(); i.alt = ''; i.onload = () => { if (this.id !== id) return; const old = [...this.box.children]; this.box.append(i); i.animate([{ opacity: old.length ? 0 : 1 }, { opacity: 1 }], 350).finished.catch(() => {}).then(() => old.forEach((o) => o.remove())); }; i.src = `./menu/still-${id}.jpg`; },
    shake() { const f = []; for (let k = 0; k <= 24; k++) { const t = k / 24 * .7, a = Math.exp(-t * 7); f.push({ transform: `translateY(${(1.6 * a * Math.cos(t * 62)).toFixed(3)}%) rotate(${(.7 * a * Math.sin(t * 47)).toFixed(3)}deg)` }); } this.box.animate(f, 700); } };
  let rested = 0; const resting = (ms) => { const on = TOUCH && !S.playing && !S.waiting; if (scenery.box.hidden === on) scenery.box.hidden = !on; if (!on) { rested = 0; return bare; } scenery.show($('#title').dataset.front || trunk(MAP.id)); rested += ms; return bare || rested > 500; }; /* back from a drive: half a second more, so the sounds fade out */
  let last = performance.now(), prev = last, acc = 0; const loop = (t) => {
    requestAnimationFrame(loop); const capped = rate.fps < HZ * .96, gap = 1000 / rate.fps; acc += t - prev; prev = t; if (capped && acc < gap - .5 && !stale) return; acc = capped ? Math.min(Math.max(acc - gap, 0), gap) : 0; /* the frame rate cap: skip screen refreshes */ const ms = t - last; last = t; meter.tick(ms); if (window.__hold) return; if (resting(ms)) return; if (!S.playing && !stale && (ui.atlas.on || ui.moving())) return; /* on the menu the world waits while the diary is open or a photo moves, so those run smoothly */ if (!document.hidden && !ui.atlas.on && governor.frame(ms)) { scale = governor.scale; resize(); } /* a new size wipes the canvas: always before the drawing, or a black frame is shown */ frame(clamp(ms / 1000, .001, .05));
  };
  for (const id in MAPS) { if (MAPS[id].number > 1) continue; const b = document.createElement('button'); b.append(MAPS[id].title, document.createElement('small')); b.dataset.id = id; b.setAttribute('aria-pressed', id === trunk(MAP.id)); b.onclick = () => { pick(id); b.blur(); }; $('#maps').append(b); } locks(); $('#lede').textContent = MAP.lede;
  const amount = (id, keep) => { if (!(id in AMOUNTS)) id = 'some'; S.level = id; traffic.fill(lobby.on || bare ? 0 : Math.round(AMOUNTS[id] * (MAP.few ?? 1) * (MAP.crowd ? 1.35 : 1))); /* the trips spread their traffic further: a few more keep it as busy round you */ if (keep) store.set('washboard-traffic', id); document.querySelectorAll('#traffic button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === id)); };
  for (const [id, t] of [['off', 'Empty road'], ['some', 'Some traffic'], ['busy', 'Busy road']]) { const b = el('button', ''); b.innerHTML = FLOW[id]; b.title = t; b.setAttribute('aria-label', t); b.dataset.id = id; b.onclick = () => { amount(id, true); if (S.waiting) coop.send({ type: 'traffic', level: id }); b.blur(); }; $('#traffic').append(b); } $('#traffic').hidden = !MAP.open; amount(params.get('traffic') || store.get('washboard-traffic') || 'some'); $('#trip').hidden = !MAP.open;
  // --- the truck or the small car: your own choice, also in the lobby, and kept in this browser
  for (const c of Object.values(CARS)) { const b = el('button', ''); b.innerHTML = RIDES[c.id]; b.setAttribute('aria-label', c.name); b.dataset.id = c.id; b.title = `${c.name}: ${c.hint}`; b.onclick = () => { ride(c.id); b.blur(); }; $('#cars').append(b); }
  function ride(id) {
    const C = carOf(id); if (S.playing || S.joining) return; if (C !== car.C) {
      cockpit.show(false); scene.remove(rig.body); rig = rigs[C.id] ||= carRig(C.id, bodies, scene); scene.add(rig.body); rig.paint(C.color); cockpit.wear(rig, C); car.fit(C.id); lobby.swap(rig, C.id); fx.drop(car);
      if (lobby.on) car.place(lobby.x, lobby.y + .9, lobby.z, lobby.a); else car.reset(MAP.attract); S.snap = true; store.set('long-overdue-car', C.id); if (S.waiting) enter();
    }
    for (const b of $('#cars').children) b.setAttribute('aria-pressed', b.dataset.id === C.id); for (const k of ['low', 'awd', 'lock']) $(`#${k}`).hidden = !C[k]; for (const b of $('#setups').children) b.textContent = C.presets[b.dataset.id].name; setup('comfort');
  }
  cockpit.wear(rig, car.C); ride(kind);
  flags(); const ui = menu({ guides: () => journey.guide, prep: (same) => { touch?.immerse(); touch?.sideways(); if (TOUCH) sound.start(); if (same) ahead()?.catch(() => {}); } /* phones allow these only straight after the tap, not three seconds later */, drive: () => { if (!S.waiting && !coop.code && !journey.open(trunk(MAP.id)) && journey.next) { store.set('lo-drive', '1', sessionStorage); change(journey.next); return; } /* you came along on a friend's road, but this one is not open for you yet */ poki.pause((m) => { const c = sound.c; if (c) m ? c.suspend().catch(() => {}) : c.resume().catch(() => {}); }).then(() => start(coop.open ? 'solo' : undefined)); }, /* lite: Poki may show an ad before a solo drive */ friends: () => start(), settings: () => settings.open(!settings.on), shut: () => { if (settings.on) settings.open(false); }, photos, licence, touch: !!TOUCH, coop, cars: () => car.C.name, current: () => !S.playing && !S.waiting && !coop.code, store });
  car.reset(MAP.attract); S.snap = true; if (!bare) frame(.016); requestAnimationFrame(loop); const go = $('#go'); go.disabled = false; go.textContent = 'Drive'; poki.loaded(); ui.ready(); window.__hold = true; measureHz().then((hz) => { window.__hold = false; HZ = hz; RATES = rates(Math.max(60, hz)); /* a phone still busy loading, or saving its battery, can measure as 30: that must not lock the game to 30 for good */ rate = savedRate(RATES); settings.choices('Frame rate', caps()); pace(); if (!REJOIN) lift(coop.want || S.playing || S.waiting ? undefined : () => { S.bang = performance.now(); if (TOUCH) scenery.shake(); }); }); /* a moment with nothing drawn: the gaps between frames are the screen's own */ go.onclick = () => { if (S.waiting) { press(); go.blur(); } else start(); }; { let n = okName(store.get('washboard-name')); if (!n) { n = pickName(); store.set('washboard-name', n); } const box = $('#name'); box.value = n; box.readOnly = true; } /* lite: a generated driver name, never a typed one */ $('#solo').onclick = () => start('solo'); const asked = (params.get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); if (asked) { coop.want = asked; coop.been = store.get('washboard-lobby', sessionStorage) === asked; } coop.connect().then((on) => { if (REJOIN) { store.set('washboard-rejoin', '', sessionStorage); const s = store.get('washboard-seat', sessionStorage); S.seat = s ? +s : undefined; store.set('washboard-seat', '', sessionStorage); if (on && coop.code && coop.parked) { S.name = $('#name').value.trim(); S.waiting = true; enter(false); party(); lift(); } /* they went back to the lobby while this map loaded */ else if (on && coop.code) start(true).then(micBack).finally(() => lift()); else lift(); } else if (on && asked && !S.playing) { if (coop.code) start('in'); else if (S.word) { doorway(true); party(); } } }); /* an invite link: straight into the lobby; without a name yet, or if the lobby has closed, the friends page */
  window.game = { gfx, ui, shoot, photos, ride, tutor, tips, pbrake, sound, get rig() { return rig; }, get magic() { return magic; }, tank, get carts() { return carts; }, poured, others, settings, homeward, radio, onRadio, lobby, journey, wear, wrench, friends, repairs, touch, voice, traffic, S, C, cockpit, orbit, coop, car, shifter, atmos, frame, start, setup, call, renderer, camera, get MAP() { return MAP; }, near: (x, z) => near(x, z), height: (x, z) => height(x, z), get ground() { return ground; }, get things() { return things; }, get sight() { return sight; }, get lawn() { return lawn; }, get sections() { return sections; }, hop, prepare, phys, snap: () => { S.snap = true; S.spot = null; }, fps: () => ({ ms: +governor.avg.toFixed(1), scale, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, grass: lawn.userData.count }) };
  if (params.has('check')) import('./check.js').then(({ check }) => check({ g: window.game, scene, post, sized: (k) => { const w = Math.round(Math.max(2, innerWidth) * scale * k), h = Math.round(Math.max(2, innerHeight) * scale * k); renderer.setSize(w, h, false); post.size(w, h); }, info: () => `${LITE ? 'low' : pending() ? 'low, not all of it' : QUALITY}, ${renderer.domElement.width} x ${renderer.domElement.height}, ${HZ} Hz, limit ${rate.fps}` })); // what is slow on this phone?
}
boot().catch((e) => { console.error(e); lift(); $('#go').textContent = `Could not start: ${e.message}`; });
