// The 3D gear lever. The lever has a real position in an H-gate: it can only change
// column along the neutral rail, pulling it out of a slot disconnects the drive, and a
// gear is engaged only when the lever arrives home. Keys and mouse move the same lever.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U } from './atmosphere.js';
import { LEVER } from './vehicle.js';

const COL = .30, TRAVEL = .36, PIVOT = 1.5, KNOB = 1.25; // must match blender/build_models.py
const SLOT = { 1: [0, -1], 2: [0, 1], 3: [1, -1], 4: [1, 1], 5: [2, -1], R: [2, 1] };
const FLAT = { x: .29, y: .30 }; // the 2D gate on phones: distance between slots, and from neutral to a gear, as shares of the panel
const NAMES = { R: 'Reverse', N: 'Neutral' };
const CREAM = new THREE.Color('#efe3c8'), FLAME = new THREE.Color('#ff5a1a');
const SENS = .5; // lever travel per mouse movement with Shift or the right button; 1 = knob keeps pace with the cursor
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), toward = (x, t, d) => x + clamp(t - x, -d, d);
const idx = (id) => LEVER.findIndex((g) => g.id === id);
const slotOf = (x, y) => Object.keys(SLOT).find((k) => SLOT[k][0] === x && SLOT[k][1] === y);

export class Shifter {
  constructor(renderer, models, { car, sound, note, el, locked, flat = false }) {
    Object.assign(this, { r: renderer, car, sound, note, el, locked, flat });
    this.x = 0; this.y = -1; this.home = '1'; this.goal = null; this.follow = false; this.back = null; this.drag = null; this.grind = 0; this.shake = 0; this.grow = 0; this.t = 0;
    this.vis = { x: 0, y: -1, z: 0, vx: 0, vy: 0, vz: 0 }; this.sway = { x: 0, y: 0 }; this.lastV = null;

    if (flat) { this.draw(); this.listen(); return; }

    // --- its own little scene, lit by the same sun and sky as the valley
    const s = this.scene = new THREE.Scene(), cam = this.cam = new THREE.PerspectiveCamera(29.5, 1, .1, 20); cam.position.set(.05, 3.35, 2.95); cam.lookAt(0, .33, .02); cam.updateMatrixWorld();
    this.view = cam.clone(); // same view with a margin, so the knob can lean outside the panel; `cam` stays for picking
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: .1, far: 12 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .01; sun.shadow.radius = 3; s.add(sun, sun.target);
    this.fill = new THREE.DirectionalLight('#ffe9cf', 1); this.fill.position.set(-1.4, 3, 2.2); s.add(this.fill);
    const M = {
      Plate: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .1 }), Steel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .65 }),
      Knob: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .34, clearcoat: 1, clearcoatRoughness: .06 }),
    };
    const make = (n) => { const g = new THREE.Group(); for (const p of models[n]) { const m = new THREE.Mesh(p.geometry, M[p.material.name]); m.castShadow = m.receiveShadow = true; g.add(m); } s.add(g); return g; };
    this.plate = make('GatePlate'); this.lever = make('Lever'); this.lever.position.y = -PIVOT;

    // --- stamped markings; the one you are in lights up
    this.marks = {}; const mark = (id, x, z) => {
      const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.font = '700 84px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(id, 48, 52);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(.225, .225), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, color: '#efe3c8', emissive: '#ff6a2b', emissiveIntensity: 0, transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.position.set(x, .003, z); m.receiveShadow = true; s.add(m); this.marks[id] = m.material;
    };
    for (const id in SLOT) mark(id, (SLOT[id][0] - 1) * COL, SLOT[id][1] * .555);

    // --- drawn into its own multisampled target, then laid over the frame
    this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 4 });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: { value: this.rt.texture }, e: { value: 1 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform float e; void main(){ vec4 q = texture2D(t, v); vec3 c = q.rgb / max(q.a, 1e-3) * e; c = clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); gl_FragColor = vec4(c * q.a, q.a); }',
    }));
    renderer.setClearColor(0x000000, 0);
    this.listen();
  }

  draw() { // the same lever as a flat picture: no second scene to render
    this.lever = new THREE.Group(); this.plate = new THREE.Group(); this.marks = {}; // the cockpit still reads the lever's angle
    const X = (x) => 50 + (x - 1) * FLAT.x * 100, Y = (y) => 50 + y * FLAT.y * 100, at = Object.entries(SLOT); let d = `M${X(0)} 50H${X(2)}`; for (const x of [0, 1, 2]) d += `M${X(x)} ${Y(-1)}V${Y(1)}`;
    this.el.classList.add('flat'); this.el.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${d}"/>${at.map(([id, [x, y]]) => `<circle cx="${X(x)}" cy="${Y(y)}" r="10.5"/><text x="${X(x)}" y="${Y(y)}">${id}</text>`).join('')}</svg><div class="knob"><b></b></div>`; this.knob = this.el.querySelector('.knob'); this.face = this.knob.firstElementChild;
  }

  // ---------------------------------------------------------------- input
  listen() {
    const { el, flat } = this, V = new THREE.Vector3();
    const project = flat ? (x, y) => [.5 + (x - 1) * FLAT.x, .5 + y * FLAT.y] : (x, y) => { const k = (PIVOT + KNOB) / PIVOT; V.set((x - 1) * COL * k, KNOB, y * TRAVEL * k).project(this.cam); return [(V.x + 1) / 2, (1 - V.y) / 2]; };
    const a = project(0, 0), b = project(1, 0), c = project(1, -1), d = project(1, 1); this.unit = [b[0] - a[0], (d[1] - c[1]) / 2]; // knob travel per gate unit, as a share of the panel
    const plateAt = (e) => { // which slot on the plate was clicked
      const r = el.getBoundingClientRect(), p = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; let best = 'N', bd = 9;
      if (flat) { for (const id of [...Object.keys(SLOT), 'N']) for (const [x, y] of id === 'N' ? [[0, 0], [1, 0], [2, 0]] : [SLOT[id]]) { const c = project(x, y), q = Math.hypot(c[0] - p[0], c[1] - p[1]); if (q < bd) { bd = q; best = id; } } return best; }
      const test = (id, x, z) => { V.set(x, 0, z).project(this.cam); const q = Math.hypot((V.x + 1) / 2 - p[0], (1 - V.y) / 2 - p[1]); if (q < bd) { bd = q; best = id; } };
      for (const id in SLOT) { test(id, (SLOT[id][0] - 1) * COL, SLOT[id][1] * TRAVEL); test(id, (SLOT[id][0] - 1) * COL, SLOT[id][1] * .56); } for (const x of [-.15, .15]) test('N', x, 0); return best;
    };
    const grab = (e, by) => { if (this.drag || this.locked() || !el.getBoundingClientRect().width) return false; if (this.follow && this.home === null) this.car.knockOut(); this.goal = null; this.follow = false; this.drag = { by, id: e.pointerId, px: e.clientX, py: e.clientY, x: this.x, y: this.y, moved: 0 }; el.classList.add('held'); return true; };
    this.grab = (e) => { if (grab(e, 'left')) { this.drag.pop = true; try { el.setPointerCapture(e.pointerId); } catch { /* the window listeners below still see it */ } } }; // phones: the gear button holds the lever too
    const pull = (e) => { const g = this.drag; if (!g || (g.by === 'left' && e.pointerId !== g.id)) return; /* another finger is on the wheel */ const r = el.getBoundingClientRect(); const k = g.by === 'left' ? 1 : SENS, dx = (e.clientX - g.px) * k, dy = (e.clientY - g.py) * k; g.px = e.clientX; g.py = e.clientY; g.moved += Math.hypot(dx, dy); g.x = clamp(g.x + dx / (this.unit[0] * r.width), -.4, 2.4); g.y = clamp(g.y + dy / (this.unit[1] * r.height), -1.5, 1.5); };
    const drop = (e, by) => { const g = this.drag; if (!g || (by && g.by !== by) || (e && g.by === 'left' && e.pointerId !== g.id)) return; this.drag = null; el.classList.remove('held'); if (e && e.type === 'pointerup' && g.moved < 5 && g.by === 'left' && !g.pop) { const id = plateAt(e); if (id !== this.home) this.go(id); return; } if (this.home === null) { const near = Math.abs(this.y) > .5 && !this.blocked ? slotOf(Math.round(this.x), Math.sign(this.y)) : 'N'; this.go(near); } };
    el.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); if (grab(e, e.button === 0 ? 'left' : 'right')) el.setPointerCapture(e.pointerId); }; el.onpointerup = (e) => drop(e, 'left'); el.onlostpointercapture = (e) => drop(e, 'left');
    // Shift grabs it too: hold and just move the mouse
    const mouse = { clientX: innerWidth / 2, clientY: innerHeight / 2 }; addEventListener('pointermove', (e) => { mouse.clientX = e.clientX; mouse.clientY = e.clientY; });
    addEventListener('keydown', (e) => { if (e.key === 'Shift' && !e.repeat) grab(mouse, 'shift'); }); addEventListener('keyup', (e) => { if (e.key === 'Shift') drop(null, 'shift'); });
    // the right button grabs the lever from anywhere on screen
    addEventListener('pointerdown', (e) => { if (e.button === 2) grab(e, 'right'); }); addEventListener('pointermove', pull); addEventListener('pointerup', (e) => { if (e.button === 2) drop(e, 'right'); else if (this.drag?.pop) drop(e, 'left'); }); addEventListener('pointercancel', (e) => { if (this.drag?.pop) drop(e, 'left'); }); addEventListener('blur', () => drop()); addEventListener('contextmenu', (e) => e.preventDefault());
    for (const id of ['1', '2', '3', '4', '5', 'R', 'N']) { const b = document.createElement('button'); b.ariaLabel = NAMES[id] || `Gear ${id}`; b.onclick = () => { if (!this.locked()) this.go(id); }; el.append(b); }
  }
  go(id) {
    if (this.drag) return; this.follow = false;
    if (id === this.home) { this.goal = null; if (!this.car.manual) this.arrive(id); return; } // already there: just take over from automatic
    this.back = this.home ?? this.back; this.goal = id; }
  step(d) { // one position up or down, counting from wherever the lever is already heading
    if (this.drag) return; const c = this.car, from = this.goal && !this.follow ? idx(this.goal) : c.manual ? c.lever : c.rev ? 0 : 2 + c.gear, to = from + d; if (LEVER[to]) this.go(LEVER[to].id);
  }

  // ---------------------------------------------------------------- the gate
  auto() { this.car.setAuto(); this.goal = null; } // the lever then follows the gearbox by itself
  leave() { this.home = null; if (!this.follow) this.car.knockOut(); this.sound.lever('out', this.follow ? .45 : 1); }
  arrive(id) {
    const c = this.car; this.home = id; this.goal = null; this.vis.vz -= 3.2; this.shake = Math.max(this.shake, .5); const f = this.follow; this.follow = false;
    if (!f) { c.shiftTo(idx(id)); c.shift = id === 'N' ? 0 : .13; } this.sound.lever('in', f || id === 'N' ? .45 : 1); if (this.flat && !f) navigator.vibrate?.(12);
  }
  solve(dt) {
    const c = this.car, d = this.drag;
    if (!d && !c.manual && (!this.goal || this.follow)) { const id = c.rev ? 'R' : LEVER[2 + c.gear].id; this.follow = id !== this.home; this.goal = this.follow ? id : null; } // automatic moves the lever
    const g = this.goal;
    if (!d && !g) { // something else changed gear (reset, autopilot): follow it
      const now = c.manual ? LEVER[c.lever].id : this.home; if (now !== this.home && this.home !== null) { this.home = now; if (now === 'N') this.y = 0; else [this.x, this.y] = SLOT[now]; }
      if (this.home === 'N') this.x = toward(this.x, 1, dt * 2.2); return;
    }
    let tx, ty; if (d) { tx = d.x; ty = d.y; } else if (g === 'N') { tx = this.x; ty = 0; } else [tx, ty] = SLOT[g];
    const step = (d ? 24 : 12.5) * dt, col = clamp(Math.round(d && Math.abs(this.y) > .12 ? this.x : tx), 0, 2), inSlot = Math.abs(this.y) > .12, side = Math.sign(this.y), was = Math.abs(this.y); this.blocked = false;
    if (inSlot) {
      const here = Math.round(this.x), stay = here === col && Math.sign(ty) === side && Math.abs(ty) > (this.home ? .42 : .3); this.x = toward(this.x, here, step);
      if (stay) {
        const id = slotOf(here, side), no = this.follow ? '' : c.refuses(idx(id));
        if (no && this.home === null && was >= .46) { // teeth will not mesh
          this.blocked = true; this.y = side * (.5 + Math.random() * .05); this.shake = 1; if ((this.grind -= dt) <= 0) { this.grind = .085; this.sound.lever('grind'); } if (this.why !== no) this.note(this.why = no);
          if (!d) { this.wait = (this.wait || 0) + dt; if (this.wait > .30) { this.wait = 0; this.why = ''; this.goal = this.back && this.back !== g && !c.refuses(idx(this.back)) ? this.back : 'N'; } } return;
        }
        const pullIn = was > .55 ? 1.6 : 1; this.y = side * Math.min(1, was + step * pullIn); // the detent draws it home
        if (this.home === null && Math.abs(this.y) >= .97) { this.y = side; this.why = ''; this.arrive(id); }
      } else { this.y = toward(this.y, 0, step); if (this.home !== null && Math.abs(this.y) < .8) this.leave(); if (Math.abs(this.y) <= .12 && was > .12) this.sound.lever('rail', .8); }
    } else {
      if (this.home && this.home !== 'N') this.leave();
      const enter = Math.abs(ty) > (d ? .32 : .1), want = enter ? col : clamp(tx, 0, 2), px = this.x; this.x = toward(this.x, want, step); this.y = toward(this.y, 0, step);
      if (Math.floor(px + .5) !== Math.floor(this.x + .5)) this.sound.lever('rail', .55);
      if (enter && Math.abs(this.x - col) < .08) { if (this.home === 'N') { this.home = null; } this.x = col; this.y = Math.sign(ty) * .13; this.back ??= 'N'; }
      else if (!enter && this.home === null && (g === 'N' || (d && Math.abs(this.x - want) < .02))) this.arrive('N');
    }
  }
  update(dt, sdt) {
    this.t += dt; const n = Math.max(1, Math.ceil(dt / .006)); for (let i = 0; i < n; i++) this.solve(dt / n);
    // --- weight: a slightly loose spring between hand and lever, plus engine and chassis movement
    const c = this.car, v = c.body.linvel(), q = c.body.rotation(), yaw = this.yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), p = this.lastV || v, k = Math.max(sdt, .004);
    const ax = clamp((v.x - p.x) / k, -25, 25), ay = clamp((v.y - p.y) / k, -25, 25), az = clamp((v.z - p.z) / k, -25, 25), right = -(ax * Math.cos(yaw) - az * Math.sin(yaw)), fore = ax * Math.sin(yaw) + az * Math.cos(yaw); this.lastV = { x: v.x, y: v.y, z: v.z };
    const e = 1 - Math.exp(-dt * 12); this.sway.x += (-right * .006 - this.sway.x) * e; this.sway.y += (fore * .006 - this.sway.y) * e;
    const d = this.drag, s = this.vis, lean = d ? .16 : 0, tx = this.x + (d ? clamp(d.x - this.x, -1, 1) * lean : 0) + this.sway.x, ty = this.y + (d ? clamp(d.y - this.y, -1, 1) * lean : 0) + this.sway.y;
    for (let i = 0; i < n; i++) { const h = dt / n, K = 1500, C = 42; s.vx += ((tx - s.x) * K - s.vx * C) * h; s.vy += ((ty - s.y) * K - s.vy * C) * h; s.vz += (-s.z * 900 - s.vz * 26 - ay * 1.2) * h; s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h; }
    this.shake *= Math.exp(-dt * 11); this.grow += ((d ? 1 : 0) - this.grow) * (1 - Math.exp(-dt * 14));
    const hz = this.t * c.rpm * .105, w = .0016 + this.shake * .011 + c.lug * .006, bx = Math.sin(hz) * w + Math.sin(this.t * 173) * this.shake * .009, by = Math.cos(hz * 1.31) * w;
    const X = (s.x - 1) * COL + bx, Z = s.y * TRAVEL + by; this.lever.rotation.set(Math.atan(Z / PIVOT), 0, -Math.atan(X / PIVOT)); this.lever.position.y = -PIVOT + clamp(s.z, -.06, .05);
    if (this.flat) { this.place(); return; }
    this.plate.position.set(bx * .25, clamp(s.z, -.06, .05) * .25, by * .25);
    const at = this.home ?? ''; for (const id in this.marks) { const m = this.marks[id], on = id === at ? 1.9 : 0; m.emissiveIntensity += (on - m.emissiveIntensity) * (1 - Math.exp(-dt * 18)); m.color.copy(CREAM).lerp(FLAME, m.emissiveIntensity / 1.9); }
  }
  place() {
    const s = this.vis, j = this.shake * 1.5, t = `translate(${((s.x - 1) * FLAT.x * 100 + Math.sin(this.t * 173) * j).toFixed(1)}cqw, ${(s.y * FLAT.y * 100).toFixed(1)}cqh) scale(${(1 + this.grow * .18).toFixed(2)})`, id = this.home ?? ''; // touch nothing while nothing moves
    if (t !== this.was) this.knob.style.transform = this.was = t; if (id !== this.said) this.face.textContent = this.said = id;
  }
  render(env, time, exposure, scale) {
    if (this.flat) return;
    const b = this.el.getBoundingClientRect(); if (!b.width) return; const r = this.r, z = 1 + this.grow * .16, w = Math.round(b.width * z * scale), h = Math.round(b.height * z * scale);
    const mx = Math.round(w * .24), my = Math.round(h * .12), W = w + 2 * mx, H = h + 2 * my;
    if (this.rt.width !== W || this.rt.height !== H) { this.rt.setSize(W, H); this.view.aspect = w / h; this.view.setViewOffset(w, h, -mx, -my, W, H); }
    // turn the valley's light into the cab's frame
    const S = U.uSun.value, c = Math.cos(this.yaw), n = Math.sin(this.yaw), left = S.x * c - S.z * n, fwd = S.x * n + S.z * c; this.sun.position.set(-left, Math.max(S.y, .55), -fwd * .8 + .15).normalize().multiplyScalar(5);
    this.sun.color.copy(time.sun).lerp(this.white ||= new THREE.Color(1, 1, 1), .25); this.sun.intensity = Math.min(time.power, 6) * .62; this.fill.intensity = .7; this.scene.environment = env; this.scene.environmentIntensity = .95; this.scene.environmentRotation.y = Math.PI - this.yaw;
    const vp = r.getViewport(new THREE.Vector4()), auto = r.autoClear; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.view);
    r.setRenderTarget(null); r.autoClear = false; r.setViewport(Math.round(b.right * scale - w) - mx, Math.round((innerHeight - b.bottom) * scale) - my, W, H); this.quad.material.uniforms.e.value = exposure * 1.05; this.quad.render(r); r.setViewport(vp); r.autoClear = auto;
  }
}
