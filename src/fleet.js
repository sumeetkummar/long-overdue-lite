// What the traffic looks like: painted bodies, rolling wheels, lamps, and a name board on the buses and lorries.
import * as THREE from 'three';
import { patch } from './atmosphere.js';
import { MAP, clamp } from './world.js';

const MODEL = { car: 'TCar', taxi: 'TTaxi', bus: 'TBus', hrtc: 'THrtc', lorry: 'TLorry', auto: 'TAuto', cab: 'TCab' };
const PAINT = { hrtc: ['#2b7745'], auto: ['#1d1f20', '#2f5f3a'], cab: ['#1d1f22'], car: ['#e9e7e0', '#b8342a', '#4a78a8', '#a9adb0', '#6f7f4a', '#d8a53a'], taxi: ['#efece3', '#efece3', '#d9d4c6', '#e6dfcb'], bus: ['#b5312a', '#b5312a', '#a82c26', '#2d659c'], lorry: ['#d2652a', '#2f6f9f', '#b8342a', '#e0a12b'] };
const BOARDS = { gata: ['LEH', 'SARCHU', 'PANG'], rohtang: ['MANALI', 'KEYLONG', 'KULLU'], mumbai: ['DADAR', 'VASHI', 'PANVEL', 'SION'], mumbai2: ['PANVEL', 'PUNE', 'LONAVALA'] };
const a = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();

export class Fleet {
  constructor(models, scene) {
    const std = (o, key) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), { key }), lamp = (hex, k) => std({ roughness: .2, emissive: hex, emissiveIntensity: k }, 'lamp');
    this.M = { Prop: std({ roughness: .75 }, 'tprop'), Paint: std({ roughness: .38, metalness: .05 }, 'tpaint'), Glass: std({ roughness: .06, metalness: .3 }, 'tglass'), Lamp: lamp('#fff0cf', .4), Rear: lamp('#ff1a08', .4), Flash: lamp('#fff6dd', 16), Stop: lamp('#ff1a08', 7), Amber: lamp('#ff8a20', 6) };
    this.models = models; this.scene = scene; this.cars = new Map(); this.paints = new Map(); this.signs = new Map();
  }
  painted(type, hue) { // one recoloured copy of the panels per colour
    const list = PAINT[type], hex = list[hue * list.length | 0], key = type + hex; if (this.paints.has(key)) return this.paints.get(key);
    const g = this.models[MODEL[type]].find((p) => p.material.name === 'Paint').geometry.clone(), src = g.attributes.color, c = new THREE.Color(hex), out = new Float32Array(src.count * 3); for (let i = 0; i < src.count; i++) { const k = src.getX(i); out.set([c.r * k, c.g * k, c.b * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(out, 3)); this.paints.set(key, g); return g;
  }
  sign(text, ink, paper, w, h) {
    if (!this.signs.has(text)) { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d'); x.fillStyle = paper; x.fillRect(0, 0, 512, 96); x.fillStyle = ink; x.font = '700 76px "Barlow Condensed", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 51, 490); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.signs.set(text, patch(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: .12, roughness: .7 }), { key: 'tsign' })); }
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.signs.get(text));
  }
  clear() { for (const o of this.cars.values()) this.scene.remove(o.g); this.cars.clear(); }
  make(v) {
    const g = new THREE.Group(), o = { g, i: v.i, type: v.type, wheels: [] }; for (const p of this.models[MODEL[v.type]]) { const n = p.material.name, m = new THREE.Mesh(n === 'Paint' ? this.painted(v.type, v.hue) : p.geometry, this.M[n] || this.M.Prop); m.castShadow = n === 'Paint' || n === 'Prop'; m.receiveShadow = true; if (n === 'Lamp') o.lamp = m; if (n === 'Rear') o.rear = m; g.add(m); }
    const big = v.T.mass > 5000; for (let i = 0; i < 4; i++) { const s = new THREE.Group(), w = new THREE.Mesh(this.models.TWheel[0].geometry, this.M.Prop); s.rotation.order = 'YXZ'; w.castShadow = true; w.scale.set(big ? (i < 2 ? .3 : .5) : v.T.three ? .13 : .22, v.T.R, v.T.R); if (i % 2) w.rotation.z = Math.PI; w.rotation.order = 'ZXY'; s.add(w); g.add(s); o.wheels.push({ s, w }); }
    const names = BOARDS[MAP.id] || ['HILLS'];
    if (v.type === 'hrtc') { const b = this.sign('MANALI - KEYLONG', '#ffffff', '#1d5a34', 1.4, .26); b.position.set(0, 2.64, 4.145); g.add(b); } // the hill bus, over the pass to Lahaul
    if (v.type === 'bus') { const b = this.sign(names[v.hue * 97 % names.length | 0], '#ffc23a', '#16181b', 1.4, .26); b.position.set(0, 2.64, 4.145); g.add(b); }
    if (v.type === 'lorry') { const b = this.sign('HORN PLEASE', '#ffe9b0', '#b8342a', 1.86, .46); b.rotation.y = Math.PI; b.position.set(0, 2, -3.49); g.add(b); const f = this.sign('GOODS CARRIER', '#ffd25a', '#23262a', 1.3, .22); f.position.set(0, 2.72, 3.355); g.add(f); }
    this.scene.add(g); this.cars.set(v.i, o); return o;
  }
  update(list, t, lamps, time) {
    for (const [i, o] of this.cars) if (list[i]?.type !== o.type) { this.scene.remove(o.g); this.cars.delete(i); } // a different amount of traffic
    this.M.Lamp.emissiveIntensity = .4 + lamps * 9; this.M.Rear.emissiveIntensity = .4 + lamps * 1.6;
    for (const v of list) {
      let o = this.cars.get(v.i); if (!v.near || v.off || !v.pose) { if (o) o.g.visible = false; continue; } o ||= this.make(v); o.g.visible = true; const P = v.old || v.pose, N = v.pose;
      o.g.position.copy(P.p).lerp(a.copy(N.p), t); o.g.quaternion.copy(q0.set(P.q.x, P.q.y, P.q.z, P.q.w).slerp(q1.set(N.q.x, N.q.y, N.q.z, N.q.w), t));
      const blink = v.hazard && time % .9 < .45; o.lamp.material = v.flash > 0 && v.flash % .24 < .13 ? this.M.Flash : blink ? this.M.Amber : this.M.Lamp; o.rear.material = blink ? this.M.Amber : v.brake ? this.M.Stop : this.M.Rear;
      const T = v.T, G = v.ground || [0, 0, 0, 0], b = v.b; o.wheels.forEach(({ s, w }, i) => { const tw = T.three && i < 2 ? .05 : T.tw - (i > 1 && T.mass > 5000 ? .07 : 0), x = i % 2 ? -tw : tw, z = i < 2 ? T.wb / 2 : -T.wb / 2; s.position.set(x, T.R + clamp(G[i] - b.y - z * b.p - x * b.r, -.16, .16), z); s.rotation.y = i < 2 ? v.steer : 0; w.rotation.x = i % 2 ? -v.spin : v.spin; });
    }
  }
}
