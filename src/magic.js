// The shortcut home: the moments along the way. Fireflies that answer when the lights go out, glowing mushrooms,
// a drive up through a cloud into the sunrise, a fort on the ridge, a hillside of karvi, light falling into a cave,
// a waterfall you drive under, egrets in the paddy, a rainbow over the river, butterflies in the sun.
// Each leg says what it has (MAP.magic); everything here is light work: points, a few instanced shapes, no extra lights.
import * as THREE from 'three';
import { U } from './atmosphere.js';
import { cloudSea } from './backdrop.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rnd = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
let DOT = null; const dot = () => { if (DOT) return DOT; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.2, 'rgba(255,255,255,.85)'); g.addColorStop(.5, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (DOT = new THREE.CanvasTexture(c)); };

// glowing points that blink: ph is when in the cycle each one flashes, k how bright
function glowPoints(pos, ph, color, size, { speed = 2.4, sharp = 10, steady = .12 } = {}) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.Float32BufferAttribute(ph, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uK: { value: 0 }, uMap: { value: dot() }, uColor: { value: new THREE.Color(color) }, uSize: { value: size } },
    vertexShader: `attribute float ph; uniform float uTime, uK, uSize; varying float vA; void main() { vec3 p = position; p.x += sin(uTime * .7 + ph * 9.) * .35; p.y += sin(uTime * .9 + ph * 7.) * .25; p.z += cos(uTime * .6 + ph * 5.) * .35;
      vec4 mv = modelViewMatrix * vec4(p, 1.); float f = pow(max(0., sin(uTime * ${speed.toFixed(2)} - ph * 6.2832)), ${sharp.toFixed(1)}); vA = uK * (${steady.toFixed(2)} + f); gl_PointSize = clamp(uSize * (60. / -mv.z), 1.5, 26.) * (.6 + .4 * f); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform sampler2D uMap; uniform vec3 uColor; varying float vA; void main() { float a = texture2D(uMap, gl_PointCoord).a * vA; if (a < .01) discard; gl_FragColor = vec4(uColor * a * 2.2, a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}

const mergeGeos = (list) => { // a few simple shapes as one, for instancing (position and normal only)
  const pos = [], nor = [], idx = []; let o = 0; for (const g0 of list) { const g = g0.index ? g0 : g0; const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); } if (g.index) for (const i of g.index.array) idx.push(i + o); else for (let i = 0; i < p.count; i++) idx.push(i + o); o += p.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); m.setIndex(idx); return m;
};

export class Magic {
  constructor({ MAP, props, height, near, LITE, sound }) {
    this.MAP = MAP; this.group = new THREE.Group(); this.parts = []; this.LITE = LITE; this.sound = sound; const M = MAP.magic, R = rnd(MAP.number * 977 + 13), q = LITE ? .35 : 1;
    const on = MAP.on, trees = ['BroadA', 'BroadB'].flatMap((t) => (props[t] || []).map((e) => ({ ...e, t })));
    const add = (o) => { this.group.add(o); return o; };

    if (M.bridge) { // an old white stone bridge over the ravine: carved railings with a beast on every post, warm lamps below them, golden haze, and the drizzle sparkling as it falls through the light
      const { a, b } = M.bridge, stone = new THREE.MeshStandardMaterial({ color: '#e9e4d8', roughness: .85, flatShading: true, emissive: '#ffc27a', emissiveIntensity: 0 }), lampM = new THREE.MeshBasicMaterial({ color: '#ffcf6e' });
      const posts = [], rails = [], vases = [], tops = [], lamps = [], glowPos = [], glowPh = [];
      for (const side of [1, -1]) for (let u = a; u <= b + .01; u += 2.6) { const w = on(u).w + 1.15, p = on(u, side * w); posts.push([p.x, on(u).y, p.z, p.h]); tops.push([p.x, on(u).y + 1.32, p.z, p.h + (side > 0 ? Math.PI / 2 : -Math.PI / 2)]); lamps.push([p.x - (side * .25) * Math.cos(p.h), on(u).y + .32, p.z + (side * .25) * Math.sin(p.h)]); glowPos.push(p.x, on(u).y + .5, p.z); glowPh.push(R());
        if (u + 2.6 <= b + .01) { const m = on(u + 1.3, side * w); rails.push([m.x, on(u + 1.3).y, m.z, m.h]); for (const k of [.3, .65, 1, 1.35, 1.7, 2.05, 2.3]) { const v = on(u + k, side * w); vases.push([v.x, on(u + k).y, v.z]); } } }
      const inst = (geo, list, place, mat = stone) => { const m = new THREE.InstancedMesh(geo, mat, list.length), m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(); list.forEach((o, i) => { const [x, y, z, ry = 0] = o; P.set(x, y, z); m.setMatrixAt(i, m4.compose(P, qq.setFromEuler(e.set(0, ry, 0)), one)); }); m.castShadow = !LITE; m.receiveShadow = true; m.frustumCulled = false; return add(m); };
      inst(new THREE.BoxGeometry(.42, 1.2, .42).translate(0, .6, 0), posts); // posts
      { const g = new THREE.BoxGeometry(.3, .3, .5).translate(0, .15, .02), head = new THREE.SphereGeometry(.17, 6, 5).translate(0, .38, .14), ear = new THREE.ConeGeometry(.07, .16, 4).translate(0, .55, .1), m = mergeGeos([g, head, ear]); inst(m, tops); } // a little stone lion on each
      inst(new THREE.BoxGeometry(.24, .16, 2.6).translate(0, 1.0, 0), rails); inst(new THREE.BoxGeometry(.3, .14, 2.6).translate(0, .07, 0), rails); // the rail and its foot
      inst(mergeGeos([new THREE.CylinderGeometry(.07, .11, .42, 6).translate(0, .3, 0), new THREE.SphereGeometry(.11, 6, 4).translate(0, .58, 0), new THREE.CylinderGeometry(.07, .09, .3, 6).translate(0, .79, 0)]), vases); // turned balusters
      inst(new THREE.SphereGeometry(.09, 6, 4), lamps, null, lampM); // a lamp at the foot of every post
      const glow = add(glowPoints(glowPos, glowPh, '#ffa338', 6, { speed: .3, sharp: 1, steady: .9 }));
      const mid = on((a + b) / 2), L = b - a, lights = [];
      for (let k = 0; k < (LITE ? 2 : 4); k++) { const u = a + L * (k + .5) / (LITE ? 2 : 4), p = on(u), l = new THREE.PointLight('#ffb44e', 0, 15, 1.6); l.position.set(p.x, p.y + 4.2, p.z); lights.push(l); add(l); } // warm light on the stone and the deck
      const beams = new THREE.InstancedMesh(new THREE.CylinderGeometry(.6, .12, 5.5, 10, 1, true).translate(0, 2.75, 0), new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uTime: U.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: 'varying float vY; varying vec3 vN, vV; void main() { vY = position.y / 5.5; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: 'uniform float uK; varying float vY; varying vec3 vN, vV; void main() { float e = pow(abs(dot(vN, vV)), 1.5), f = (1. - vY) * (1. - vY) * smoothstep(0., .05, vY); gl_FragColor = vec4(vec3(1., .74, .36) * e * f * uK * .34, 1.); }' }), lamps.length); // each lamp throws a soft beam up into the drizzle
      { const m4 = new THREE.Matrix4(), P = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), qq = new THREE.Quaternion(); lamps.forEach(([x, y, z], i) => beams.setMatrixAt(i, m4.compose(P.set(x, y, z), qq, one))); beams.frustumCulled = false; add(beams); beams.renderOrder = 11 /* after the river (10), which would paint over the light */; }
      const n = Math.round(3600 * q), dp = [], dph = []; for (let i = 0; i < n; i++) { const u = a - 6 + R() * (L + 12), l = (R() * 2 - 1) * 9, p = on(u, l); dp.push(p.x, mid.y - 4 + R() * 34, p.z); dph.push(R()); } // falling through the light over the bridge
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('ph', new THREE.Float32BufferAttribute(dph, 1));
      const drizzle = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uK: { value: 0 }, uMap: { value: dot() }, uY: { value: mid.y } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: 'attribute float ph; uniform float uTime, uK, uY; varying float vA; void main() { vec3 p = position; p.y = uY - 4. + mod(p.y - uY + 4. - uTime * (2.2 + ph * 1.2), 34.); p.x += sin(uTime * .8 + ph * 20.) * .4; vec4 mv = modelViewMatrix * vec4(p, 1.); float lit = 1. - smoothstep(2., 16., p.y - uY); vA = uK * (.12 + .88 * lit) * (.6 + .4 * sin(uTime * 7. + ph * 40.)); gl_PointSize = clamp(80. / -mv.z, 1.5, 9.); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform sampler2D uMap; varying float vA; void main() { float a = texture2D(uMap, gl_PointCoord).a * vA; if (a < .01) discard; gl_FragColor = vec4(vec3(1., .84, .5) * a * 2.6, a); }' }));
      drizzle.frustumCulled = false; add(drizzle);
      this.parts.push((st) => { const near_ = smooth(b + 500, b + 100, st.s) * smooth(a - 600, a - 150, st.s), k = near_ * smooth(.25, .7, st.night); lampM.color.setRGB(1, .81, .43).multiplyScalar(.35 + .65 * k); stone.emissiveIntensity = .2 * k; glow.material.uniforms.uK.value = k * .7; beams.material.uniforms.uK.value = k; drizzle.material.uniforms.uK.value = k; glow.visible = beams.visible = drizzle.visible = k > .01; for (const l of lights) l.intensity = 38 * k; });
    }

    if (M.fireflies) { // trees full of fireflies flashing together, and a few drifting over the track
      const { a, b, glade } = M.fireflies, pos = [], ph = [];
      for (const t of trees) { const n = near(t.x, t.z); if (!n || n.s < a || n.s > b) continue; const crown = t.y + 4.4 * t.s, r = 2.6 * t.s, wave = (t.x * .021 + t.z * .017) % 1, k = Math.round((LITE ? 26 : 70) * (1 - .6 * smooth(60, 220, Math.abs(n.s - glade))));
        for (let i = 0; i < k; i++) { const u = R() * 6.283, v = Math.acos(2 * R() - 1), d = r * Math.cbrt(R()); pos.push(t.x + d * Math.sin(v) * Math.cos(u), crown + d * Math.cos(v) * .7, t.z + d * Math.sin(v) * Math.sin(u)); ph.push(wave + R() * .06); } } // one tree flashes as one; the flash rolls slowly through the wood
      for (let i = 0; i < 700 * q; i++) { const s = a + R() * (b - a), l = (R() < .5 ? 1 : -1) * (on(s).w + 1 + R() * 26), p = on(s, l); pos.push(p.x, height(p.x, p.z) + .4 + R() * 2.4, p.z); ph.push(R()); }
      const pts = add(glowPoints(pos, ph, '#d6ff5a', 2.6, { speed: 1.9, sharp: 14, steady: .05 })); this.parts.push((st) => { const dark = st.beam === 0 ? 1 : .32, k = st.night * smooth(b + 160, b - 20, st.s) * smooth(a - 160, a, st.s); pts.material.uniforms.uK.value += (k * dark - pts.material.uniforms.uK.value) * (1 - Math.exp(-st.dt * 1.5)); pts.visible = k > .01; });
      let flick = null; this.parts.push((st) => { // the lights flicker and die as you come into the glade
        if (!flick && !this.done && st.playing && st.night > .6 && st.beam > 0 && Math.abs(st.s - glade) < 50 && Math.abs(st.v) > 1) flick = { t: 0, was: st.beam }; if (!flick) return; this.done = true; flick.t += st.dt;
        const T = [.0, .12, .2, .45, .52, .6, .66, 1.15, 1.22, 1.6], i = T.findIndex((x) => x > flick.t), on_ = i < 0 ? false : i % 2 === 0; st.car.beam = on_ ? flick.was : 0; if (i < 0) { st.car.beam = 0; this.sound?.lever?.('switch'); flick = null; } });
    }

    if (M.mushrooms) { // little caps glowing blue-green on the forest floor, and soft pools of light round them
      const [a, b] = M.mushrooms, n = Math.round(900 * q), caps = new THREE.InstancedMesh(new THREE.SphereGeometry(.16, 7, 4, 0, 6.283, 0, 1.4), new THREE.MeshBasicMaterial({ color: '#64ffe0', fog: true }), n), pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: dot(), color: '#2fe6c0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), n), m4 = new THREE.Matrix4(), e = new THREE.Euler(), sc = new THREE.Vector3(), qq = new THREE.Quaternion(), P = new THREE.Vector3(), cols = [new THREE.Color('#64ffe0'), new THREE.Color('#7fd0ff'), new THREE.Color('#a6ff8a')];
      let i = 0; while (i < n) { const s = a + R() * (b - a), w = on(s).w, l = (R() < .5 ? 1 : -1) * (R() < .1 ? w - .2 - R() * .4 : w + .8 + R() ** 1.6 * 16), c = on(s, l), y = height(c.x, c.z), k = 1 + (R() * 4 | 0);
        for (let j = 0; j < k && i < n; j++, i++) { const x = c.x + (R() - .5) * 1.2, z = c.z + (R() - .5) * 1.2; P.set(x, y + .02, z); const s_ = .6 + R() * 1.1; caps.setMatrixAt(i, m4.compose(P, qq.setFromEuler(e.set(0, R() * 6, 0)), sc.set(s_, s_ * (.7 + R() * .6), s_))); caps.setColorAt(i, cols[R() * 3 | 0]); P.y += .03; const r = 1 + R() * 1.6; pools.setMatrixAt(i, m4.compose(P, qq.identity(), sc.set(r, 1, r))); } }
      caps.frustumCulled = pools.frustumCulled = false; add(caps); add(pools); const day = new THREE.Color('#bfae8e'), glow = new THREE.Color('#ffffff');
      this.parts.push((st) => { const k = st.night * smooth(a - 200, a, st.s) * smooth(b + 200, b, st.s); caps.visible = pools.visible = st.s > a - 400 && st.s < b + 400; caps.material.color.copy(day).lerp(glow, smooth(.2, .8, st.night)); pools.material.opacity = .3 * k * (.85 + .15 * Math.sin(st.t * 1.3)); });
    }

    if (M.cloud) { // up through the cloud (the fog does that: src/main.js), then out above a sea of it
      const { top, sea } = M.cloud; if (sea) { const c = on(top), o = on(top, sea.side * 40), d = Math.hypot(o.x - c.x, o.z - c.z); add(cloudSea({ x: c.x, y: c.y, z: c.z }, (o.x - c.x) / d, (o.z - c.z) / d, sea.below)); }
    }

    if (M.fort) for (const f of M.fort) { // a hill fort on the ridge: a ring of laterite walls and round bastions following the hilltop
      const stone = new THREE.MeshStandardMaterial({ color: '#6b5d52', roughness: .95, flatShading: true }), dark = new THREE.MeshStandardMaterial({ color: '#4f4640', roughness: 1, flatShading: true }), g = new THREE.Group(), y0 = (x, z) => height(x, z);
      const N = 22, pt = (i) => { const a = i / N * 6.283, r = f.r * (1 + .16 * Math.sin(a * 3 + f.r) + .08 * Math.sin(a * 5)); return [f.x + Math.cos(a) * r, f.z + Math.sin(a) * r * (f.squash || 1)]; };
      for (let i = 0; i < N; i++) { if (i === f.gate) continue; const [x0, z0] = pt(i), [x1, z1] = pt(i + 1), L = Math.hypot(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, lo = Math.min(y0(x0, z0), y0(x1, z1), y0(mx, mz)), H = 4.5 + (i % 3) * .6, m = new THREE.Mesh(new THREE.BoxGeometry(L + .8, H + 3, 1.8), i % 4 ? stone : dark); m.position.set(mx, lo + H / 2 - 1.5, mz); m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); g.add(m);
        for (let k = 0; k < Math.floor(L / 2.2); k++) { const u = (k + .5) / Math.floor(L / 2.2), b = new THREE.Mesh(new THREE.BoxGeometry(1.1, .9, 1.9), stone); b.position.set(x0 + (x1 - x0) * u, lo + H + .45, z0 + (z1 - z0) * u); b.rotation.y = m.rotation.y; g.add(b); } // battlements
        if (i % 3 === 0) { const t = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4, H + 5, 8), stone), y = y0(x0, z0); t.position.set(x0, y + (H + 5) / 2 - 2, z0); g.add(t); } } // bastions
      if (f.gate != null) { const [x0, z0] = pt(f.gate), [x1, z1] = pt(f.gate + 1), y = Math.min(y0(x0, z0), y0(x1, z1)); for (const [x, z] of [[x0, z0], [x1, z1]]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.6, 10, 8), dark); t.position.set(x, y + 3.5, z); g.add(t); } }
      for (const o of g.children) { o.castShadow = !LITE; o.receiveShadow = true; } add(g);
    }

    if (M.flowers) { // karvi in bloom: purple shrubs as far as you can see, with patches of yellow
      const { a, b, wide = 80 } = M.flowers, n = Math.round(9000 * q), mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.32, 0), new THREE.MeshStandardMaterial({ roughness: .8, flatShading: true, emissive: '#2a1240', emissiveIntensity: .35 }), n), m4 = new THREE.Matrix4(), e = new THREE.Euler(), sc = new THREE.Vector3(), qq = new THREE.Quaternion(), P = new THREE.Vector3(), C = [new THREE.Color('#9b6fe8'), new THREE.Color('#b48cf2'), new THREE.Color('#8058d8'), new THREE.Color('#ffd84a'), new THREE.Color('#5a8a32')];
      let i = 0, tries = 0; while (i < n && tries++ < n * 4) { const s = a + R() * (b - a), w = on(s).w, l = (R() < .5 ? 1 : -1) * (w + 1.4 + R() ** 1.3 * wide), c = on(s, l), x = c.x + (R() - .5) * 6, z = c.z + (R() - .5) * 6, nn = near(x, z); if (nn && nn.d < on(nn.s).w + 1.2) continue; if (MAP.drive?.(x, z)) continue; const y = height(x, z), r = .45 + R() * .7;
        P.set(x, y + r * .22, z); mesh.setMatrixAt(i, m4.compose(P, qq.setFromEuler(e.set(R() * .3, R() * 6, R() * .3)), sc.set(r * 1.2, r * .55, r * 1.2))); mesh.setColorAt(i, C[R() < .08 ? 4 : R() * 3 | 0]); i++; } // low mounds of flower, close to the ground
      mesh.count = i; mesh.frustumCulled = false; add(mesh); this.parts.push((st) => { mesh.visible = st.s > a - 900 && st.s < b + 900; });
    }

    if (M.shafts) { // sunlight falling through cracks in the cave roof, with dust turning in it
      const a_ = MAP.alts[M.shafts.alt], [u0, u1] = a_.tunnels[0], beams = [], motes = [], mph = [];
      const beamMat = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uK: { value: 0 } }, vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: 'uniform float uTime, uK; varying vec2 vUv; varying vec3 vN, vV; void main() { float edge = pow(abs(dot(vN, vV)), 1.6), f = smoothstep(0., .25, vUv.y) * (.55 + .45 * vUv.y); float flick = .85 + .15 * sin(uTime * .8 + vUv.x * 12.); gl_FragColor = vec4(vec3(1., .86, .58) * edge * f * flick * uK * .55, 1.); }',
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      for (let j = 0; j < 3; j++) { const u = u0 + (u1 - u0) * (j + .6) / 3.4, c = a_.t[Math.round(u / a_.L * (a_.t.length - 1))], top = c.y + 8.2, r0 = .9 + j * .3, r1 = 2.4 + j * .5, h = top - c.y, m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 16, 1, true), beamMat); m.position.set(c.x + 1.4, c.y + h / 2 - .1, c.z); m.rotation.z = .22; beams.push(m); add(m);
        const pool = new THREE.Mesh(new THREE.CircleGeometry(r1 * 1.15, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: dot(), color: '#ffdca0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); pool.position.set(c.x + 1.4 - h * .11, c.y + .06, c.z); beams.push(pool); add(pool);
        for (let i = 0; i < 160 * q; i++) { const t = R(), rr = (r0 + (r1 - r0) * (1 - t)) * Math.sqrt(R()), a = R() * 6.283; motes.push(c.x + 1.4 - (1 - t) * h * .11 + Math.cos(a) * rr, c.y + h * t, c.z + Math.sin(a) * rr); mph.push(R()); } }
      const dust = add(glowPoints(motes, mph, '#ffe2a8', 1.2, { speed: .5, sharp: 2, steady: .5 }));
      this.parts.push((st) => { const near_ = st.alt === M.shafts.alt && st.au > u0 - 60 && st.au < u1 + 60, k = (near_ ? 1 : 0) * smooth(.05, .4, st.day); beamMat.uniforms.uK.value += (k - beamMat.uniforms.uK.value) * (1 - Math.exp(-st.dt * 2)); for (const o of beams) if (o.material.opacity !== undefined && o.material !== beamMat) o.material.opacity = .7 * beamMat.uniforms.uK.value; dust.material.uniforms.uK.value = beamMat.uniforms.uK.value * .8; for (const o of [...beams, dust]) o.visible = beamMat.uniforms.uK.value > .01; });
    }

    if (M.facade) { // the old rock-cut caves at Kondane: a great horseshoe arch carved into the cliff, dark inside
      const { s, side, l } = M.facade, c = on(s, side * (on(s).w + l)), face = Math.atan2(-(on(s).x - c.x), -(on(s).z - c.z)), y = height(c.x, c.z), g = new THREE.Group(), rock = new THREE.MeshStandardMaterial({ color: '#6e6156', roughness: 1, flatShading: true }), void_ = new THREE.MeshBasicMaterial({ color: '#0b0908' });
      const sh = new THREE.Shape(); sh.moveTo(-7, 0); sh.lineTo(-7, 8); sh.absarc(0, 8, 7, Math.PI, 0, true); sh.lineTo(7, 0); sh.lineTo(-7, 0); const hole = new THREE.Path(); hole.moveTo(-5.4, 0); hole.lineTo(-5.4, 8); hole.absarc(0, 8, 5.4, Math.PI, 0, true); hole.lineTo(5.4, 0); sh.holes.push(hole);
      const arch = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: false, curveSegments: 14 }), rock); g.add(arch); const inner = new THREE.Shape(); inner.moveTo(-5.4, 0); inner.lineTo(-5.4, 8); inner.absarc(0, 8, 5.4, Math.PI, 0, true); inner.lineTo(5.4, 0); const back = new THREE.Mesh(new THREE.ShapeGeometry(inner, 14), void_); back.position.z = .3; g.add(back);
      const cliff = new THREE.Mesh(new THREE.BoxGeometry(40, 26, 10), rock); cliff.position.set(0, 11, -5.2); g.add(cliff); for (const x of [-11, -15.5, 11, 15.5]) { const d = new THREE.Mesh(new THREE.BoxGeometry(3, 5, .8), void_); d.position.set(x, 2.5, .05); g.add(d); const p = new THREE.Mesh(new THREE.BoxGeometry(.9, 5.6, 1.4), rock); p.position.set(x + 2.1, 2.8, .4); g.add(p); }
      for (let k = 0; k < 4; k++) { const band = new THREE.Mesh(new THREE.BoxGeometry(40, .5, 1.2), rock); band.position.set(0, 17 + k * 1.7, .3); g.add(band); }
      g.position.set(c.x, y - .4, c.z); g.rotation.y = face; add(g);
    }

    if (M.squirrel) for (const s of M.squirrel) { // a Malabar giant squirrel on a branch: maroon and cream, with a long tail that swings
      const t = trees.reduce((m, e) => { const n = near(e.x, e.z); if (!n) return m; const d = Math.abs(n.s - s) + Math.abs(Math.abs(n.lat) - on(n.s).w - 6) * 2; return d < m.d ? { d, e } : m; }, { d: 1e9 }).e; if (!t) continue;
      const g = new THREE.Group(), fur = new THREE.MeshStandardMaterial({ color: '#7a2e1c', roughness: .9, flatShading: true }), belly = new THREE.MeshStandardMaterial({ color: '#e8c89a', roughness: .9, flatShading: true }), body = new THREE.Mesh(new THREE.SphereGeometry(.22, 7, 5).scale(1, .9, 1.6), fur), chest = new THREE.Mesh(new THREE.SphereGeometry(.17, 6, 4).scale(1, 1, 1.3), belly), head = new THREE.Mesh(new THREE.SphereGeometry(.13, 6, 5).scale(1, .95, 1.2), fur), tail = new THREE.Group();
      chest.position.set(0, -.04, .14); head.position.set(0, .12, .38); for (const x of [-.07, .07]) { const ear = new THREE.Mesh(new THREE.ConeGeometry(.04, .09, 4), fur); ear.position.set(x, .24, .36); g.add(ear); }
      for (let k = 0; k < 6; k++) { const seg = new THREE.Mesh(new THREE.SphereGeometry(.1 + k * .012, 6, 4).scale(1, 1, 1.5), k > 3 ? belly : fur); seg.position.set(0, -k * .14, -.3 - k * .02); tail.add(seg); } tail.position.set(0, -.05, -.25);
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(.08, .12, 3.4, 6), new THREE.MeshStandardMaterial({ color: '#4a3826', roughness: 1 })); branch.rotation.z = Math.PI / 2; branch.position.set(0, -.25, 0);
      g.add(body, chest, head, tail, branch); g.position.set(t.x + 1.2 * t.s, t.y + 3.2 * t.s, t.z); g.rotation.y = R() * 6; g.scale.setScalar(1.4); add(g); this.parts.push((st) => { tail.rotation.x = .25 * Math.sin(st.t * 1.7) + .15 * Math.sin(st.t * 4.3); head.rotation.y = .4 * Math.sin(st.t * .5); });
    }

    if (M.butterflies) { // butterflies in the sun, round you as you go: Blue Mormon, yellows, a tiger or two
      const n = Math.round(36 * (LITE ? .6 : 1)), wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .06, .2, 0, .14, .16, 0, -.1, 0, 0, -.06, 0, 0, .06, -.2, 0, .14, -.16, 0, -.1, 0, 0, -.06], 3)); wing.setAttribute('side', new THREE.Float32BufferAttribute([0, 1, 1, 0, 0, -1, -1, 0], 1)); wing.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
      const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = U.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float side; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = instanceMatrix[3][0] * 1.7 + instanceMatrix[3][2] * 2.3; float fl = sin(uTime * 22. + ph) * 1.05; float c = cos(fl), sn = sin(fl); transformed = vec3(transformed.x * c, abs(transformed.x) * sn, transformed.z);'); };
      const mesh = new THREE.InstancedMesh(wing, mat, n), C = ['#1d4fd8', '#f2c81e', '#f28a1e', '#f5e16a', '#2a62e6'].map((c) => new THREE.Color(c)), bf = []; for (let i = 0; i < n; i++) { bf.push({ p: new THREE.Vector3(1e5, 0, 0), v: new THREE.Vector3(), to: new THREE.Vector3(), t: 0 }); mesh.setColorAt(i, C[i % C.length]); } mesh.frustumCulled = false; add(mesh); const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1.1, 1.1, 1.1);
      this.parts.push((st) => { const on_ = st.day > .3 && st.roof < .3 && M.butterflies.some(([a, b]) => st.s > a && st.s < b); mesh.visible = on_; if (!on_) return; const c = st.pos;
        bf.forEach((b, i) => { if (b.p.distanceTo(c) > 55) { const a = R() * 6.283, d = 12 + R() * 30, ahead = st.fwd; b.p.set(c.x + Math.cos(a) * d + ahead.x * 20, 0, c.z + Math.sin(a) * d + ahead.z * 20); b.p.y = height(b.p.x, b.p.z) + .6 + R() * 2; b.t = 0; }
          if ((b.t -= st.dt) < 0) { b.t = .4 + R() * 1.4; b.to.set((R() - .5) * 3, (R() - .45) * 1.4, (R() - .5) * 3); } b.v.lerp(b.to, 1 - Math.exp(-st.dt * 2.5)); b.p.addScaledVector(b.v, st.dt); const g = height(b.p.x, b.p.z); b.p.y = Math.min(Math.max(b.p.y, g + .4), g + 3.5);
          mesh.setMatrixAt(i, m4.compose(b.p, qq.setFromEuler(e.set(0, Math.atan2(b.v.x, b.v.z), 0)), sc)); }); mesh.instanceMatrix.needsUpdate = true; });
    }

    if (M.curtain) { // a waterfall coming off the cliff right over the track: you drive through it
      const { s, h = 22 } = M.curtain, p = on(s), w = p.w + 3.5, geo = new THREE.PlaneGeometry(w * 2, h, 1, 1), y = p.y; geo.translate(0, h / 2, 0);
      const mat = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uSunCol: U.uSunCol, uHor: U.uHor }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float uTime; uniform vec3 uSunCol, uHor; varying vec2 vUv; float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
          void main() { vec2 p = vec2(vUv.x * 18., vUv.y * 6. + uTime * 4.2); float s = n(p) * .6 + n(p * vec2(2.3, 1.6) + 7.) * .4, edge = smoothstep(0., .08, vUv.x) * smoothstep(1., .92, vUv.x); float a = smoothstep(.35, .75, s) * edge * (.55 + .35 * vUv.y); vec3 c = mix(uHor, vec3(1.), .75) + uSunCol * .05; gl_FragColor = vec4(c, a * .85); }` });
      const sheet = new THREE.Mesh(geo, mat); sheet.position.set(p.x, y - .2, p.z); sheet.rotation.y = Math.atan2(p.tx, p.tz); add(sheet);
      { const rock = new THREE.MeshStandardMaterial({ color: '#5e5650', roughness: 1, flatShading: true }), arch = new THREE.Group(); // the rock arch the water pours off: a lip over the road and a leg of rock each side
        const lip = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 8, 3.2, 7, 3, 1, 2), rock); lip.position.set(0, h + 1.4, -1.5); arch.add(lip); for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(4.5, h + 4, 7), rock); leg.position.set(sx * (w + 2.6), (h + 4) / 2 - 1.5, -1.5); leg.rotation.y = sx * .08; arch.add(leg); }
        const pos = lip.geometry.attributes.position; for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + (Math.sin(pos.getX(i) * 1.3) + Math.cos(pos.getZ(i) * 2.1)) * .35); lip.geometry.computeVertexNormals();
        arch.position.copy(sheet.position); arch.rotation.y = sheet.rotation.y; for (const o of arch.children) o.castShadow = o.receiveShadow = true; add(arch); }
      const spray = []; const sph = []; for (let i = 0; i < 500 * q; i++) { const l = (R() * 2 - 1) * w, c = on(s + (R() - .5) * 4, l); spray.push(c.x, y + R() * 2.4, c.z); sph.push(R()); } const mist = add(glowPoints(spray, sph, '#e8f2f4', 3.4, { speed: .9, sharp: 1.5, steady: .6 })); mist.material.blending = THREE.NormalBlending; mist.material.uniforms.uK.value = .35;
      let wetT = 0; this.parts.push((st) => { const d = Math.abs(st.s - s), under = d < 2.6 && Math.abs(st.lat) < w; if (under && !this.soaked) { this.soaked = true; wetT = 2.6; this.splash(); } if (d > 30) this.soaked = false; wetT = Math.max(0, wetT - st.dt); this.wet = Math.max(this.wet, smooth(0, 1, wetT)); });
    }

    if (M.paddy) { // the paddy: low earth banks between the fields, each field flooded and bright green
      const { x0, x1, z0, z1 } = M.paddy, segs = [], m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), P = new THREE.Vector3(), ok = (x, z) => (MAP.paint.paddy?.(x, z) || 0) > .6 && !MAP.drive?.(x, z) && !(((n) => n && n.d < on(n.s).w + 3)(near(x, z)));
      const fu = (u, w) => [u * .8 - w * .6, u * .6 + w * .8]; for (const [step, along] of [[26, 0], [17, 1]]) for (let k = -60; k < 60; k++) for (let t = -900; t < 900; t += 6) { const [x, z] = along ? fu(t, k * step) : fu(k * step, t); if (x < x0 || x > x1 || z < z0 || z > z1 || !ok(x, z)) continue; segs.push([x, z, along]); }
      const bund = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#6b5134', roughness: 1 }), segs.length), sheen = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#86d63c', roughness: .25, metalness: 0, transparent: true, opacity: .55 }), segs.length);
      const ang = Math.atan2(.6, .8); segs.forEach(([x, z, along], i) => { const y = height(x, z); P.set(x, y + .12, z); bund.setMatrixAt(i, m4.compose(P, qq.setFromEuler(e.set(0, -ang + (along ? 0 : Math.PI / 2), 0)), sc.set(6.2, .35, .7))); P.y = y + .05; sheen.setMatrixAt(i, m4.compose(P, qq.setFromEuler(e.set(0, -ang + (along ? 0 : Math.PI / 2), 0)), sc.set(6.2, 1, along ? 16 : 25))); });
      bund.frustumCulled = sheen.frustumCulled = false; bund.receiveShadow = true; add(sheen); add(bund);
    }

    if (M.egrets) { // white egrets standing in the paddy; they lift off together when you come near or sound the horn
      const { a, b } = M.egrets, n = Math.round(46 * (LITE ? .6 : 1)), white = new THREE.MeshStandardMaterial({ color: '#f6f6f0', roughness: .7, flatShading: true });
      const bodyG = new THREE.SphereGeometry(.16, 6, 4).scale(1, .9, 1.7);
      const body = new THREE.InstancedMesh(bodyG, white, n), wing = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, .32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: .7 }), n), neck = new THREE.InstancedMesh(new THREE.CylinderGeometry(.035, .05, .4, 5).rotateX(-.45).translate(0, .22, .2), white, n);
      const birds = [], m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), sw = new THREE.Vector3(), up = new THREE.Vector3();
      for (let i = 0; i < n; i++) { let x, z, tries = 0; do { const s = a + R() * (b - a), l = (R() < .5 ? 1 : -1) * (on(s).w + 12 + R() * 70), c = on(s, l); x = c.x; z = c.z; } while (tries++ < 20 && (MAP.drive?.(x, z) || (MAP.paint.paddy?.(x, z) || 0) < .5)); const flock = i % 6; birds.push({ home: new THREE.Vector3(x, height(x, z) + .55, z), p: new THREE.Vector3(x, height(x, z) + .55, z), v: new THREE.Vector3(), fly: 0, flock, ry: R() * 6, ph: R() * 6 }); }
      body.frustumCulled = wing.frustumCulled = neck.frustumCulled = false; add(body); add(wing); add(neck);
      this.parts.push((st) => { const vis = st.s > a - 500 && st.s < b + 500; body.visible = wing.visible = neck.visible = vis; if (!vis) return; const c = st.pos;
        birds.forEach((o, i) => { const d = Math.hypot(o.p.x - c.x, o.p.z - c.z); if (!o.fly && (d < 26 || (st.horn > 0 && d < 90))) { for (const q2 of birds) if (q2.flock === o.flock && !q2.fly) { q2.fly = 1; const dx = q2.p.x - c.x, dz = q2.p.z - c.z, l = Math.hypot(dx, dz) || 1; q2.v.set(dx / l * 7 + (R() - .5) * 2, 3.5 + R() * 1.5, dz / l * 7 + (R() - .5) * 2); } }
          if (o.fly) { o.fly += st.dt; o.v.y -= st.dt * (o.fly > 3 ? .6 : 0); o.p.addScaledVector(o.v, st.dt); if (o.fly > 14) { o.fly = 0; const dx = o.p.x - c.x, dz = o.p.z - c.z; o.p.y = height(o.p.x, o.p.z) + .55; if (Math.hypot(dx, dz) < 40 || o.p.y < -.5) o.p.copy(o.home); } o.ry = Math.atan2(o.v.x, o.v.z); }
          const flap = o.fly ? Math.sin(st.t * 9 + o.ph) : 0; m4.compose(o.p, qq.setFromEuler(e.set(0, o.ry, 0)), one); body.setMatrixAt(i, m4); neck.setMatrixAt(i, m4); sw.set(o.fly ? 1 : .05, 1, o.fly ? 1 : .2); up.set(o.p.x, o.p.y + .06, o.p.z); wing.setMatrixAt(i, m4.compose(up, qq.setFromEuler(e.set(0, o.ry, flap * .6)), sw)); });
        body.instanceMatrix.needsUpdate = wing.instanceMatrix.needsUpdate = neck.instanceMatrix.needsUpdate = true; });
    }

    if (M.necklace) { // the Queen's Necklace: a glow on every lamp of Marine Drive, its long reflection in the sea, and a pool of light on the road. Three draws for all of them
      const bulbs = [], pools = []; for (const e of props.LampTwo || []) { const n = near(e.x, e.z); if (!n || !MAP.prom(n.s)) continue; const c = Math.cos(e.ry), s = Math.sin(e.ry); for (const k of [2.9, -2.9]) bulbs.push(e.x + c * k, e.y + 9.62, e.z - s * k); for (const k of [4.6, -4.6]) pools.push([e.x + c * k, e.y + .07, e.z - s * k, e.ry]); }
      const lamp = (wet) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3));
        const m = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uK: { value: 0 }, uH: { value: 720 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
          vertexShader: `uniform float uTime, uH; varying float vD, vP; void main() { vec3 p = position; float d = distance(p, cameraPosition); vD = d; vP = p.x * 1.7 + p.z;
            ${wet ? 'p = mix(cameraPosition, vec3(p.x, -p.y, p.z), cameraPosition.y / (cameraPosition.y + p.y)); p.y = .07;' : ''} // where on the water the lamp is mirrored
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = ${wet ? 'clamp(uH * 11. / d, uH * .036, uH * .2)' : 'clamp(uH * 3.2 / d, uH * .021, uH * .11)'}; ${wet ? 'if (cameraPosition.y < 0.) gl_Position = vec4(2., 2., 2., 1.);' : ''} }`,
          fragmentShader: `uniform float uK, uTime; varying float vD, vP; void main() { vec2 q = gl_PointCoord * 2. - 1.; float a;
            ${wet ? 'float w = .09 + .05 * sin(q.y * 24. + uTime * 3. + vP); a = exp(-q.x * q.x / (w * w * .5)) * (1. - q.y * q.y) * (.55 + .45 * sin(q.y * 34. - uTime * 4. + vP)) * .5;' : 'float r = length(q); a = (exp(-r * r * 26.) * 2.2 + exp(-r * r * 5.) * .32) * smoothstep(1., .7, r);'}
            a *= uK * mix(1., .75, smoothstep(300., 1500., vD)); if (a < .004) discard; gl_FragColor = vec4(vec3(1., .69, .33) * a * 2.4, 1.); }` });
        const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = wet ? 11 : 12; p.onBeforeRender = (r) => { const t = r.getRenderTarget(); m.uniforms.uH.value = t ? t.height : r.domElement.height; m.uniformsNeedUpdate = true; }; return add(p); };
      const glow = [lamp(false), lamp(true)], pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(21, 44).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        vertexShader: 'varying vec2 vP; void main() { vP = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uK; varying vec2 vP; void main() { float r = length(vP), a = smoothstep(1., 0., r); gl_FragColor = vec4(vec3(1., .66, .32) * a * a * uK * .12, 1.); }' }), pools.length);
      const o = new THREE.Object3D(); pools.forEach(([x, y, z, h], i) => { o.position.set(x, y, z); o.rotation.y = h; o.updateMatrix(); pool.setMatrixAt(i, o.matrix); }); pool.frustumCulled = false; pool.renderOrder = 4; add(pool);
      this.parts.push(() => { const k = smooth(6, 0, U.uSun.value.y * 57.3 * (U.uNight.value > .01 ? 0 : 1)); for (const m of [...glow, pool]) { m.material.uniforms.uK.value = k * (m === pool ? Math.max(.3, U.uNight.value) : 1); m.visible = k > .01; } }); // they come on as the sun goes down
    }

    if (M.rainbow) { // after the shower, a rainbow over the river, on the side away from the sun
      const { s, a, b } = M.rainbow, c = on(s), geo = new THREE.RingGeometry(560, 640, 96, 1, 0, Math.PI);
      const mat = new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float uK; varying vec2 vP; vec3 spec(float t) { return clamp(vec3(abs(t * 6. - 3.) - 1., 2. - abs(t * 6. - 2.), 2. - abs(t * 6. - 4.)), 0., 1.); }
          void main() { float r = (length(vP) - 560.) / 80.; float a = smoothstep(0., .15, r) * smoothstep(1., .85, r); vec3 c = spec(1. - r * .9) ; float fade = smoothstep(-40., 160., vP.y); gl_FragColor = vec4(c * a * fade * uK * .32, 1.); }` });
      const arc = new THREE.Mesh(geo, mat); arc.frustumCulled = false; add(arc); const sun = new THREE.Vector3();
      this.parts.push((st) => { sun.copy(U.uSun.value); const hx = -sun.x, hz = -sun.z, l = Math.hypot(hx, hz) || 1, D = 760; arc.position.set(c.x + hx / l * D, c.y - 90, c.z + hz / l * D); arc.rotation.set(0, Math.atan2(hx, hz), 0); const k = smooth(a, a + 120, st.s) * smooth(b, b - 120, st.s) * smooth(.3, .6, st.day) * (1 - st.wet); mat.uniforms.uK.value += (k - mat.uniforms.uK.value) * (1 - Math.exp(-st.dt * .8)); arc.visible = mat.uniforms.uK.value > .01; });
    }
    this.wet = 0;
  }
  splash() { // water all over the windscreen for a moment
    let el = document.getElementById('splash'); if (!el) { el = document.createElement('div'); el.id = 'splash'; document.body.append(el); } el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); this.sound?.pour?.(1);
  }
  update(dt, st) { this.wet = 0; for (const f of this.parts) f({ ...st, dt }); }
  dispose() { this.group.traverse((o) => { o.geometry?.dispose(); }); this.group.removeFromParent(); }
}
