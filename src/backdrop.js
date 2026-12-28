// The Sahyadri across the valley: rings of low-poly ridges, each further and higher than the one before, so they slide past each other as you move.
// Drawn after the Gemini sketches: flat-topped plateaus, stepped basalt cliff bands, green benches between them, a few pinnacles. The haze of the sky does the rest.
import * as THREE from 'three';
import { patch, U } from './atmosphere.js';

const LAYERS = [ // none for now: the valley reads better open. How far out, how high above the valley floor, how wide an arc, how many plateaus, pinnacles, facets across
];
const GREEN = [new THREE.Color('#5b8a3a'), new THREE.Color('#6f9a42'), new THREE.Color('#4a7a34')], TOP = new THREE.Color('#8fa64e'), ROCK = [new THREE.Color('#6e5a46'), new THREE.Color('#5d5045'), new THREE.Color('#7d6852')];
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bench = (x) => { const q = Math.min(1, Math.max(0, x)) * 3, i = Math.floor(q); return Math.min(1, (i + smooth(.72, 1, q - i)) / 3); }; // three cliff bands with a wide green bench above each

function ridge(L, at, mid, floor) {
  const R = (k) => hash(L.seed * 17 + k, L.seed), half = L.arc / 2, rows = 14, depth = L.r * .32;
  const mesas = Array.from({ length: L.mesas }, (_, k) => ({ c: -half + L.arc * (k + .3 + .4 * R(k)) / L.mesas, w: L.arc / L.mesas * (.28 + .2 * R(k + 9)), lift: .75 + .25 * R(k + 4) }));
  const spires = Array.from({ length: L.spires }, (_, k) => ({ c: -half + L.arc * R(k + 30), w: .012 + .01 * R(k + 40), lift: 1.25 + .2 * R(k + 50) }));
  const top = (a) => { let m = .32 + .08 * Math.sin(a * 9 + L.seed); for (const p of mesas) m = Math.max(m, p.lift * bench((p.w - Math.abs(a - p.c)) / (p.w * .55)) * (1 + .06 * Math.sin(a * 40 + p.c * 9))); for (const p of spires) m = Math.max(m, p.lift * (1 - Math.min(1, Math.abs(a - p.c) / p.w)) ** 1.4); return m; };
  const pos = [];
  const P = (i, j) => { const a = -half + L.arc * i / L.n, u = j / rows, edge = L.r + .1 * L.r * (hash(i * .37 | 0, L.seed) - .5) * Math.sin(a * 5), d = edge + depth * u, t = top(a), y = floor - 30 + (L.h + 30) * t * bench(u / .6) * (1 + .05 * (hash(i, j + L.seed * 9) - .5)), w = a + mid; return [at.x + Math.sin(w) * d, y, at.z + Math.cos(w) * d]; };
  for (let i = 0; i < L.n; i++) for (let j = 0; j < rows; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), e = P(i + 1, j + 1); pos.push(...a, ...c, ...b, ...b, ...c, ...e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const nrm = g.attributes.normal, col = new Float32Array(pos.length), c = new THREE.Color();
  for (let f = 0; f < pos.length / 9; f++) { // one colour per facet: rock where it is steep, green where it is not, olive on the flat tops
    const ny = Math.abs(nrm.getY(f * 3)), k = hash(f, L.seed), y = pos[f * 9 + 1] - floor;
    if (ny < .42) c.copy(ROCK[k * 3 | 0]); else if (ny > .93 && y > L.h * .55) c.copy(TOP); else c.copy(GREEN[k * 3 | 0]); c.multiplyScalar(.9 + .2 * hash(f, 7));
    for (let v = 0; v < 3; v++) c.toArray(col, f * 9 + v * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}

// Rings of ridges centred on where you stand (at), facing out over the drop (ox, oz), rising from the valley floor (floor).
export function backdrop(at, ox, oz, floor) {
  const g = new THREE.Group(), mid = Math.atan2(ox, oz);
  for (const L of LAYERS) { const m = new THREE.Mesh(ridge(L, at, mid, floor), patch(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .95, metalness: 0, side: THREE.DoubleSide }), { key: 'ridge', haze: L.haze })); m.frustumCulled = false; m.receiveShadow = false; m.castShadow = false; g.add(m); }
  for (const [r, top, k] of [[480, 25, .6], [1100, 60, .8], [1700, 90, .85], [2500, 120, .9], ...LAYERS.map((L) => [L.r * .88, L.h * .3, .9])]) { const low = at.y - r * .09; g.add(mist(at, mid, low - 60, low + top, r, k)); } // from just under where the sightline over the edge meets it // low cloud lying in the valley in front of each ring, hiding where the ridges meet the ground
  for (const [dy, k, o] of [[-120, .25, 0], [-150, .22, 3.7], [-188, .2, 8.2]]) g.add(clouds(at, mid, dy, k, o)); return g; // three thin sheets at different heights, so it has depth and not one flat lid
}

// A band of low cloud: a curved curtain that is thick at the bottom and thins out upwards, the colour of the air at this hour.
function mist(at, mid, bottom, top, r, k) {
  const h = top - bottom, geo = new THREE.CylinderGeometry(r, r, h, 72, 1, true, mid - 1.35 + Math.PI, 2.7);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uHor: U.uHor, uZen: U.uZen, uSunCol: U.uSunCol, uTime: U.uTime, uNight: U.uNight, uK: { value: k } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uHor, uZen, uSunCol; uniform float uTime, uK, uNight; varying vec2 vUv;
      void main() {
        float x = vUv.x * 40., drift = .5 + .25 * sin(x * .9 + uTime * .05) + .25 * sin(x * 2.3 - uTime * .08 + 1.7); // lumps along the band, drifting slowly
        float a = smoothstep(0., .25, vUv.y) * (1. - smoothstep(mix(.35, .7, drift), 1., vUv.y)) * uK * smoothstep(0., .08, vUv.x) * smoothstep(1., .92, vUv.x);
        gl_FragColor = vec4(mix(mix(uHor, vec3(.86, .88, .94), .2), vec3(.14, .17, .26), uNight) + uSunCol * .07 * (1. - uNight), a * (1. - .5 * uNight)); // whiter than the air by day; pale and moonlit at night // a little whiter than the air, so it reads as cloud; lit by the low sun
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  }));
  m.position.set(at.x, (top + bottom) / 2, at.z); m.frustumCulled = false; m.renderOrder = 2; return m;
}

// Soft cloud lying in the valley below the edge, drifting slowly; thicker after dark, when the moon lights it.
function clouds(at, mid, dy, k, o) {
  const geo = new THREE.CircleGeometry(3300, 96, mid - Math.PI / 2 - 1.4, 2.8); geo.rotateX(-Math.PI / 2); // after the turn, angle t points along (cos t, -sin t) // a fan out over the valley, flat
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uHor: U.uHor, uSunCol: U.uSunCol, uTime: U.uTime, uNight: U.uNight, uAt: { value: new THREE.Vector2(at.x, at.z) }, uK: { value: k }, uO: { value: o } },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uHor, uSunCol; uniform float uTime, uNight, uK, uO; uniform vec2 uAt; varying vec3 vW;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * n(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
      void main() {
        vec2 p = vW.xz / 380. + uO + uTime * vec2(.004, .0015); float d = length(vW.xz - uAt);
        float c = smoothstep(.52, .85, fbm(p) + .12 * fbm(p * 3.1 - uTime * .006)); // clumps with gaps between them
        float a = c * uK * mix(1., .6, uNight) * smoothstep(140., 420., d) * smoothstep(3200., 1800., d); // clear under the edge, gone well before the horizon, so no bright line along it
        vec3 col = mix(mix(uHor, vec3(.95), .35) + uSunCol * .12, vec3(.16, .19, .28), uNight) * (.8 + .3 * c);
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  }));
  m.position.set(at.x, at.y + dy, at.z); m.frustumCulled = false; m.renderOrder = 1; return m;
}

// Life in the night sky over the valley: a shooting star every 10 to 30 seconds, and a plane crossing every two minutes,
// too far to see except as a dark shape and its blinking wing lights. Call frame(t, night) each frame with the time in seconds.
export function nightSky(at, dx, dz) {
  const g = new THREE.Group(), px = -dz, pz = dx, rnd = Math.random;
  const meteor = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  meteor.geometry.setAttribute('position', new THREE.Float32BufferAttribute(6, 3)); meteor.geometry.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 0, 0, 0], 3)); // a bright head and a tail that fades to nothing
  meteor.frustumCulled = false; meteor.visible = false; g.add(meteor);
  const plane = new THREE.Group(), dark = new THREE.MeshBasicMaterial({ color: '#0b0e18', fog: false });
  plane.add(new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.5, 34), dark), new THREE.Mesh(new THREE.BoxGeometry(32, .8, 5), dark), new THREE.Mesh(new THREE.BoxGeometry(11, .6, 3), dark).translateZ(-15));
  const lit = new THREE.BufferGeometry(); lit.setAttribute('position', new THREE.Float32BufferAttribute([16, 0, 0, -16, 0, 0, 0, 1, -17, 0, -2, 0, 16, 0, 0], 3)); lit.setAttribute('color', new THREE.Float32BufferAttribute(15, 3)); // left wing red, right wing green, tail white, belly beacon, wingtip strobe
  plane.add(new THREE.Points(lit, new THREE.PointsMaterial({ size: 1.5, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
  plane.children.forEach((o) => { o.frustumCulled = false; }); plane.visible = false; g.add(plane);
  let next = 8, born = -1, from = new THREE.Vector3(), way = new THREE.Vector3(), fly = 20, flyFrom = 0, dir = 1;
  const frame = (t, night) => {
    const on = night > .5;
    if (on && t > next) { // a new shooting star somewhere over the valley, falling at a slant
      born = t; next = t + 10 + 20 * rnd(); const f = 1600 + 900 * rnd(), l = (rnd() - .5) * 2600, s = rnd() < .5 ? -1 : 1;
      from.set(at.x + dx * f + px * l, at.y + 500 + 600 * rnd(), at.z + dz * f + pz * l); way.set(px * s * .85 + dx * (rnd() - .5) * .4, -.45, pz * s * .85 + dz * (rnd() - .5) * .4).normalize();
    }
    const a = t - born, burn = 1, life = 2.2; meteor.visible = on && born >= 0 && a < life; // it burns for a second, then its trail lingers and fades away
    if (meteor.visible) {
      const p = meteor.geometry.attributes.position, go = a < burn ? a : burn + (1 - Math.exp(-(a - burn) * 2)) * .25, head = from.clone().addScaledVector(way, go * 900), tail = head.clone().addScaledVector(way, -190 * Math.min(1, a / .2)); // slows to a stop as it burns out
      p.setXYZ(0, head.x, head.y, head.z); p.setXYZ(1, tail.x, tail.y, tail.z); p.needsUpdate = true;
      const fade = a < burn ? 1 : 1 - (a - burn) / (life - burn); meteor.material.opacity = Math.min(1, a / .12) * fade * fade * (3 - 2 * fade); // quick to appear, slow and smooth to go
    }
    if (on && t > fly) { flyFrom = t; fly = t + 120; dir = rnd() < .5 ? -1 : 1; } // a plane every two minutes, one way or the other
    const u = (t - flyFrom) / 60; plane.visible = on && u >= 0 && u <= 1;
    if (plane.visible) {
      const l = (u - .5) * 5200 * dir, f = 2500; plane.position.set(at.x + dx * f + px * l, at.y + 650, at.z + dz * f + pz * l); plane.rotation.y = Math.atan2(px * dir, pz * dir);
      const c = lit.attributes.color, blink = (p, w) => ((t + p) % w) < .08 ? 1 : 0, b = blink(0, 1.3), r = blink(.6, 1.1) * .9;
      c.setXYZ(0, .9, .08, .05); c.setXYZ(1, .1, .9, .2); c.setXYZ(2, .7, .7, .65); c.setXYZ(3, r, .05 * r, 0); c.setXYZ(4, b, b, b); c.needsUpdate = true; // steady red and green, a red beacon, a white strobe
    }
  };
  g.userData.frame = frame; return g;
}

// A sea of cloud below the cliff: a wide layer of soft, slowly drifting cloud lying in the valley, with gaps where the valley floor shows through.
// It takes the sky's colours, so it is white by day, pink at sunset and pale blue under the moon. at: the edge; dx, dz: out over the valley.
export function cloudSea(at, dx, dz, below = 120) {
  const R = 1700, geo = new THREE.CircleGeometry(R, 96); geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uHor: U.uHor, uSunCol: U.uSunCol, uTime: U.uTime, uNight: U.uNight },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uHor, uSunCol; uniform float uTime, uNight; varying vec3 vW; uniform vec3 uC; uniform float uR;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
      void main() {
        vec2 p = vW.xz * .0021 + vec2(uTime * .0045, uTime * .002); float c = fb(p) * .75 + fb(p * 2.7 - uTime * .003) * .35; // billows, drifting slowly
        float d = length(vW.xz - uC.xz) / uR, a = smoothstep(.42, .72, c) * (1. - smoothstep(.72, 1., d)); // thick in places, open in others; fading far out
        float up = cameraPosition.y - vW.y; a *= smoothstep(8., 45., up) * smoothstep(.03, .14, up / max(1., distance(cameraPosition, vW))); // only once you are well above it, and never seen edge-on: no flat sheet as the road climbs through its height
        vec3 day = mix(uHor, vec3(.96, .96, .98), .6) + uSunCol * .12 * smoothstep(.5, .9, c);
        gl_FragColor = vec4(mix(day, vec3(.17, .21, .32), uNight), a * mix(.92, .7, uNight));
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  }));
  const cx = at.x + dx * (R * .82), cz = at.z + dz * (R * .82); m.position.set(cx, at.y - below, cz); m.material.uniforms.uC = { value: new THREE.Vector3(cx, 0, cz) }; m.material.uniforms.uR = { value: R };
  m.renderOrder = -1; m.frustumCulled = false; return m;
}

// Kites (the birds) wheeling over the valley on the warm air: dark shapes gliding in slow circles, now and then a few beats of the wings.
export function kites(at, dx, dz) {
  const g = new THREE.Group(), dark = new THREE.MeshBasicMaterial({ color: '#2a2420', fog: true }), birds = [];
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group(), wing = (s) => { const w = new THREE.Mesh(new THREE.BoxGeometry(1.1, .04, .32), dark); w.position.x = s * .55; const p = new THREE.Group(); p.add(w); p.rotation.z = s * .12; b.add(p); return p; };
    const L = wing(-1), Rw = wing(1), body = new THREE.Mesh(new THREE.BoxGeometry(.16, .12, .7), dark); b.add(body); b.scale.setScalar(2.2);
    const c = new THREE.Vector3(at.x + dx * (160 + i * 110) - dz * (i - 1) * 90, at.y + 35 + i * 22, at.z + dz * (160 + i * 110) + dx * (i - 1) * 90);
    birds.push({ b, L, R: Rw, c, r: 70 + i * 28, w: (.16 - i * .025) * (i % 2 ? -1 : 1), ph: i * 2.1 }); g.add(b);
  }
  g.userData.frame = (t) => { for (const k of birds) { const a = t * k.w + k.ph; k.b.position.set(k.c.x + Math.cos(a) * k.r, k.c.y + Math.sin(t * .3 + k.ph) * 4, k.c.z + Math.sin(a) * k.r); k.b.rotation.set(0, -a - (k.w > 0 ? 0 : Math.PI), Math.sign(k.w) * .25); const flap = Math.max(0, Math.sin(t * .45 + k.ph * 3)) ** 8, f = Math.sin(t * 9) * .55 * flap; k.L.rotation.z = -.12 - f; k.R.rotation.z = .12 + f; } };
  return g;
}
