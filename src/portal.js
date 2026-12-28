// A short road tunnel that takes you on to the next trip: a concrete portal with its name over the arch, a vaulted bore
// lit by sodium lamps, a lid of rock over the cutting, and walls the truck cannot leave by. main.js sends you on when you
// are a little way in. MAP.portal: { a, b, path(u) -> { x, y, z, tx, tz, w }, name, gate }.
// With a gate it starts shut for road work; open(true) clears the works and puts an overturned lorry across the main road,
// so the only way on is the diversion.
import * as THREE from 'three';

const ARCH = (W) => [[-W, 0], [-W, 4.3], [-W * .86, 5.4], [-W * .58, 6.15], [-W * .28, 6.5], [0, 6.6], [W * .28, 6.5], [W * .58, 6.15], [W * .86, 5.4], [W, 4.3], [W, 0]]; // lat, height
const moved = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .9, flatShading: true, ...o });
const sign = (lines, w, h, bg = '#1c2a3a', ink = ['#f4efe2', '#e8b923']) => { // a painted board: two lines of text
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * h / w); const c = cv.getContext('2d'), H = cv.height; c.fillStyle = bg; c.fillRect(0, 0, 1024, H); c.strokeStyle = ink[1]; c.lineWidth = 12; c.strokeRect(12, 12, 1000, H - 24);
  c.textAlign = 'center'; const fit = (text, size) => { c.font = `700 ${size}px "Barlow Condensed", sans-serif`; const w = c.measureText(text).width; if (w > 920) c.font = `700 ${Math.floor(size * 920 / w)}px "Barlow Condensed", sans-serif`; }; /* shrink a line that would run off the board */
  c.fillStyle = ink[0]; fit(lines[0], Math.round(H * .4)); c.fillText(lines[0], 512, H * .48); c.fillStyle = ink[1]; fit(lines[1] || '', Math.round(H * .24)); c.fillText(lines[1] || '', 512, H * .82);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }));
};

export function buildPortal({ MAP, RAPIER, phys, fixed, models = {} }) {
  const P = MAP.portal, { a, b, name } = P, at = P.path, g = new THREE.Group(), bodies = [], W0 = at(a).w + 1, yawOf = (p) => Math.atan2(p.tx, p.tz);
  const M = { bore: mat('#4a4b4d', { side: THREE.DoubleSide, vertexColors: true }), face: mat('#a7a198'), rock: mat('#6d6862'), lamp: new THREE.MeshBasicMaterial({ color: '#ffb35a' }), dark: new THREE.MeshBasicMaterial({ color: '#050506' }) };
  const q = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }), wall = (x, y, z, hx, hy, hz, yaw) => { const c = phys.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(q(yaw)), fixed); bodies.push(c); return c; };
  // the bore: the arch swept along the track, with a yellow and black kerb and a pale band at head height
  { const pos = [], col = [], idx = [], prof = ARCH(W0), shade = (h, u) => h < .35 ? (Math.floor(u * 2) % 2 ? [.85, .65, .12] : [.12, .12, .12]) : h > 1.5 && h < 2.1 ? [.62, .6, .56] : [.36, .36, .37];
    const steps = Math.ceil((b - a) / 2); for (let i = 0; i <= steps; i++) { const u = a + (b - a) * i / steps, p = at(u); for (const [l, h] of prof) { pos.push(p.x + p.tz * l, p.y + h, p.z - p.tx * l); col.push(...shade(h, u / 2)); } }
    const n = prof.length; for (let i = 0; i < steps; i++) for (let k = 0; k < n - 1; k++) { const s = i * n + k, r = s + n; idx.push(s, r, s + 1, s + 1, r, r + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, M.bore); m.receiveShadow = true; g.add(m); }
  const lamp = new THREE.BoxGeometry(.5, .12, 1.6); for (let u = a + 5; u < b - 3; u += 8) { const p = at(u), m = new THREE.Mesh(lamp, M.lamp); m.position.set(p.x, p.y + 6.45, p.z); m.rotation.y = yawOf(p); g.add(m); }
  { const p = at(b), m = new THREE.Mesh(new THREE.PlaneGeometry(W0 * 2.4, 8), M.dark); m.position.set(p.x, p.y + 4, p.z); m.rotation.y = yawOf(p) + Math.PI; g.add(m); wall(p.x, p.y + 3, p.z, W0 + 1, 4, .5, yawOf(p)); }
  for (let u = a + 3; u < b + 2; u += 8) { const p = at(u), m = new THREE.Mesh(new THREE.BoxGeometry(W0 * 2 + 8, 30, 8.6), M.rock); m.position.set(p.x, p.y + 6.75 + 15, p.z); m.rotation.y = yawOf(p); m.castShadow = true; g.add(m); } // rock over the cutting
  for (let u = a - 2; u < b; u += 5) { const p = at(u + 2.5); for (const sd of [-1, 1]) wall(p.x + p.tz * sd * (W0 + .4), p.y + 3, p.z - p.tx * sd * (W0 + .4), .4, 4, 2.8, yawOf(p)); }
  // the portal face, its name, chevrons each side, and a warm light in the mouth
  { const p = at(a), H = 12, Wd = W0 + 8, sh = new THREE.Shape(), yaw = yawOf(p); sh.moveTo(-Wd, -1); sh.lineTo(Wd, -1); sh.lineTo(Wd, H); sh.lineTo(-Wd, H); sh.lineTo(-Wd, -1);
    const hole = new THREE.Path(), pr = ARCH(W0 + .15); hole.moveTo(pr[0][0], -.5); for (const [l, h] of pr) hole.lineTo(l, Math.max(h, -.5)); hole.lineTo(pr.at(-1)[0], -.5); sh.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: false }); geo.translate(0, 0, -1.6); const face = new THREE.Mesh(geo, M.face); face.position.set(p.x, p.y, p.z); face.rotation.y = yaw; face.castShadow = face.receiveShadow = true; g.add(face);
    const s = sign(name, 10, 2.5); s.position.set(p.x - p.tx * 1.66, p.y + 8.9, p.z - p.tz * 1.66); s.rotation.y = yaw + Math.PI; g.add(s);
    for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.9, .45, .1), mat(k % 2 ? '#1a1a1a' : '#e8b923')); m.position.set(p.x + p.tz * sd * (W0 + 1.2) - p.tx * 1.7, p.y + .6 + k * .5, p.z - p.tx * sd * (W0 + 1.2) - p.tz * 1.7); m.rotation.y = yaw; m.rotation.z = sd * .5; g.add(m); }
    const lit = new THREE.PointLight('#ffb35a', 24, 22, 1.6); lit.position.set(p.x + p.tx * 5, p.y + 5.8, p.z + p.tz * 5); g.add(lit); }
  const out = { group: g, bodies, open: () => {}, isOpen: true }; if (!P.gate) return out;

  // ---- the gate: road work across the diversion, or a lorry across the main road
  const G = P.gate, road = MAP.at, works = new THREE.Group(), crash = new THREE.Group(); g.add(works, crash);
  const cone = new THREE.ConeGeometry(.22, .7, 8), coneM = mat('#e8661c'), band = mat('#f2efe6'), stripes = (w) => { const t = document.createElement('canvas'); t.width = 256; t.height = 32; const c = t.getContext('2d'); for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#f2efe6' : '#c8281e'; c.beginPath(); c.moveTo(i * 20 - 20, 32); c.lineTo(i * 20, 0); c.lineTo(i * 20 + 20, 0); c.lineTo(i * 20, 32); c.fill(); } const tx = new THREE.CanvasTexture(t); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = THREE.RepeatWrapping; tx.repeat.x = w / 2.4; return new THREE.MeshBasicMaterial({ map: tx }); };
  const put = (grp, mesh, x, y, z, ry = 0) => { mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.castShadow = true; grp.add(mesh); return mesh; };
  const cones = (grp, p, lats, along = 0) => { for (const l of lats) { const m = put(grp, new THREE.Mesh(cone, coneM), p.x + p.tz * l + p.tx * along, p.y + .35, p.z - p.tx * l + p.tz * along); m.add(moved(new THREE.Mesh(new THREE.CylinderGeometry(.13, .16, .12, 8), band), 0, .05, 0)); } };
  const barrier = (grp, p, w, yaw) => { const bar = new THREE.Group(); bar.add(moved(new THREE.Mesh(new THREE.BoxGeometry(w, .32, .06), stripes(w)), 0, .95, 0)); for (const sx of [-w / 2 + .2, w / 2 - .2]) for (const dz of [-.25, .25]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(.05, 1, .05), mat('#d9d4c7')); leg.position.set(sx, .5, dz * .4); leg.rotation.x = dz; bar.add(leg); } put(grp, bar, p.x, p.y, p.z, yaw); return bar; };
  { // road work: a striped barrier across the mouth of the diversion, cones, a heap of gravel, drums, and a board
    const p = at(7), yaw = yawOf(p); barrier(works, p, W0 * 2, yaw); cones(works, at(4), [-2.2, -.7, .8, 2.3]);
    put(works, new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.5, 9), mat('#8d8070')), at(13).x + at(13).tz * 1.2, at(13).y + .7, at(13).z - at(13).tx * 1.2);
    if (models.Barrel) for (const [u, l] of [[10, -2.4], [11.2, -1.6], [15, 2.2]]) { const pp = at(u); for (const part of models.Barrel) { const m = put(works, new THREE.Mesh(part.geometry, mat('#e8b923')), pp.x + pp.tz * l, pp.y, pp.z - pp.tx * l, u); m.scale.setScalar(.9); } }
    const s = sign(['ROAD WORK', 'DIVERSION CLOSED'], 2.6, 1.2, '#e8b923', ['#1a1a1a', '#1a1a1a']); put(works, s, at(5).x + at(5).tz * (W0 + 1.4), at(5).y + 1.7, at(5).z - at(5).tx * (W0 + 1.4), yaw + Math.PI);
    for (const sd of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(.08, 1.1, .08), mat('#7b7d7c')); put(works, post, at(5).x + at(5).tz * (W0 + 1.4 + sd * 1.1), at(5).y + .55, at(5).z - at(5).tx * (W0 + 1.4 + sd * 1.1)); }
    out.works = wall(p.x, p.y + 1, p.z, W0 + 1.5, 1.4, .4, yaw);
    // and a steel shutter down over the tunnel mouth, for anyone who goes round the barrier
    const m = at(a + .6), sy = yawOf(m), cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const c = cv.getContext('2d'); for (let i = 0; i < 32; i++) { c.fillStyle = i % 2 ? '#8e9293' : '#6f7374'; c.fillRect(0, i * 8, 64, 8); }
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const shutter = new THREE.Mesh(new THREE.PlaneGeometry(W0 * 2 + .4, 6.7), new THREE.MeshStandardMaterial({ map: tx, roughness: .6, metalness: .3, side: THREE.DoubleSide }));
    put(works, shutter, m.x, m.y + 3.35, m.z, sy); const shut = sign(['TUNNEL CLOSED', 'WORK IN PROGRESS'], 3.4, 1.4, '#e8b923', ['#1a1a1a', '#1a1a1a']); put(works, shut, m.x - m.tx * .06, m.y + 2.2, m.z - m.tz * .06, sy + Math.PI);
    out.shut = wall(m.x, m.y + 3, m.z, W0 + 1, 3.5, .3, sy); }
  { // the accident: a lorry on its side across the main road below the diversion, its load spilt, cones, and a sign pointing the way
    const s0 = G.block, p = road(s0), yaw = yawOf(p), along = Math.PI / 2 + .35; // nearly square across the road
    const lorry = new THREE.Group(), paint = mat('#d2652a'), part = (n) => (models[n] || []).forEach((m) => { const mm = m.material?.name, c = mm === 'Paint' ? paint : mm === 'Glass' ? mat('#1b2a33', { roughness: .2 }) : mm === 'Lamp' ? mat('#fff4d8') : mm === 'Rear' ? mat('#c81808') : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, flatShading: true }); const me = new THREE.Mesh(m.geometry, c); me.castShadow = true; lorry.add(me); });
    part('TLorry'); if (models.TWheel) for (const [x, z] of [[.93, 2], [-.93, 2], [.93, -2], [-.93, -2]]) { const w = new THREE.Mesh(models.TWheel[0].geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 })); w.scale.set(.25, .46, .46); w.position.set(x, .46, z); if (x < 0) w.rotation.z = Math.PI; lorry.add(w); }
    const tip = new THREE.Group(); tip.add(lorry); lorry.rotation.z = Math.PI / 2; lorry.position.set(1.4, 1.15, 0); tip.position.set(p.x, p.y + .05, p.z); tip.rotation.y = yaw + along; crash.add(tip);
    const load = mat('#c9a35a'); for (let i = 0; i < 9; i++) { const r = i * 1.7, l = (i % 3 - 1) * 2 + Math.sin(i) * .8, u = -3.5 - (i % 4) * 1.3; const box = put(crash, new THREE.Mesh(new THREE.BoxGeometry(.8, .6, .6), load), p.x + p.tz * l + p.tx * u, p.y + .3, p.z - p.tx * l + p.tz * u, r); box.rotation.z = (i % 2) * .4; }
    cones(crash, road(s0 + 9), [-3, -1, 1, 3]); cones(crash, road(s0 - 7), [-2.6, 0, 2.6]);
    const j = road(G.junction + 10), arrow = sign(['ACCIDENT AHEAD', 'TAKE DIVERSION  ' + (G.g > 0 ? '\u2192' : '\u2190')], 2.8, 1.3, '#c8281e', ['#ffffff', '#ffe9a8']), la = -G.g * (j.w + 1.6);
    put(crash, arrow, j.x + j.tz * la, j.y + 1.8, j.z - j.tx * la, yawOf(j)); for (const sd of [-1, 1]) put(crash, new THREE.Mesh(new THREE.BoxGeometry(.08, 1.2, .08), mat('#7b7d7c')), j.x + j.tz * (la + sd * 1.2), j.y + .6, j.z - j.tx * (la + sd * 1.2));
    const flash = new THREE.PointLight('#ff8a2a', 0, 16, 1.6); flash.position.set(p.x, p.y + 2.5, p.z); crash.add(flash); out.flash = flash;
    out.crash = wall(p.x, p.y + 1.5, p.z, p.w + 12, 2, 1.6, yaw); }
  out.open = (on) => { out.isOpen = on; works.visible = !on; crash.visible = on; out.works.setEnabled(!on); out.shut.setEnabled(!on); out.crash.setEnabled(on); }; out.open(false);
  out.tick = (t) => { if (out.flash && out.isOpen) out.flash.intensity = Math.sin(t * 9) > .2 ? 14 : 0; }; // a hazard light blinking on the wreck
  return out;
}
