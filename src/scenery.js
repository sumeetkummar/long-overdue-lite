// Everything static you can see: terrain facets, instanced props, grass, water, signs.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, U, DECL } from './atmosphere.js';
import { near, height, noise, fbm, hash, smooth, rng, CABIN, WATER, MAP, track, sectionAt } from './world.js';
import { tileOf, NEAR, FAR } from './sight.js';

const C = (h) => new THREE.Color(h), tmp = new THREE.Color();
const PAL = { dirt: C('#7d5a3c'), rut: C('#9a7753'), shoulder: C('#8c7a46'), grassA: C('#6f7d35'), grassB: C('#8f8a40'), dry: C('#ad9250'), forest: C('#46592f'), rock: C('#7c746c'), rockB: C('#665f5b'), snow: C('#eef1f6'), sand: C('#b89b6c'), silt: C('#4c5a4a') };

// High desert: banded ochre and violet rock, pale scree, a thread of green by the river, snow near the top
const LAD = { pit: C('#3b342e'), ochre: C('#8e6640'), tan: C('#a98052'), violet: C('#6d5460'), rust: C('#9a4e32'), ash: C('#7a7068'), dark: C('#3d3330'), tar: C('#5b5a5c'), gravel: C('#6f665e'), dust: C('#a4855f'), line: C('#c9bda4') };
const gravel = (s) => MAP.id === 'gata' && smooth(MAP.bends[8].a, MAP.bends[10].a, s + 30 * noise(s / 22, 1)); // tarmac gives way to gravel half way up
function groundGata(x, y, z, ny, out, f) {
  const n = near(x, z), d = n ? n.d : 99, w = n ? track[n.i].w : 4, v = fbm(x / 70, z / 70, 3), band = y + 16 * v + 5 * noise(x / 14, z / 14), k = ((band / 34) % 1 + 1) % 1, b2 = Math.floor(band / 34);
  out.copy(LAD.ochre).lerp(LAD.tan, smooth(-.2, .35, v)); const tint = hash(b2, 7);
  if (ny < .985) out.lerp(tint < .33 ? LAD.violet : tint < .66 ? LAD.rust : LAD.ash, smooth(.985, .8, ny) * (.45 + .5 * smooth(.15, .4, k) * smooth(.95, .7, k))); // the strata: bands of rust, violet and grey round the mountain
  out.lerp(f > .5 ? LAD.dark : LAD.ash, smooth(.8, .45, ny) * .7); out.lerp(LAD.violet, smooth(330, 700, Math.abs(x - 60)) * .16);
  out.lerp(PAL.snow, smooth(372, 470, y + 34 * noise(x / 24, z / 24) + 14 * noise(x / 6, z / 6)) * smooth(.42, .72, ny) * smooth(4.6, 6.4, d + noise(x, z)) * .95);
  const r = MAP.river(x, z); if (r < 110 && y < 14) out.lerp(PAL.grassA, smooth(95, 30, r + 24 * noise(x / 15, z / 15)) * smooth(13, 7, y) * .7);
  out.lerp(PAL.sand, smooth(1.5, .6, y) * .8); out.lerp(PAL.silt, smooth(.05, -1.2, y));
  const edge = d + noise(x / 2.2, z / 2.2) * .7; out.lerp(LAD.dust, smooth(w + 4, w + 1, edge) * .65);
  const road = smooth(w + 1.1, w + .1, edge);
  if (road > 0) {
    const g = gravel(n.s), al = Math.abs(n.lat), hurt = sectionAt(n.s)?.name === 'Broken Tarmac' ? .25 : 0, worn = smooth(.22, .42, noise(x / 3.1, z / 3.1) * .5 + fbm(x / 17, z / 17, 2) + g * 1.6 + hurt - .1); tmp.copy(LAD.tar).multiplyScalar(.9 + .25 * f); if (al > w - 1.0 && al < w - .45) tmp.lerp(LAD.line, .28);
    tmp2.copy(LAD.gravel).lerp(LAD.dust, Math.exp(-((al - .85) ** 2) / .3) * .7).multiplyScalar(.92 + .16 * f); tmp.lerp(tmp2, Math.max(worn, smooth(w - .8, w + .3, edge) * .8)); if (y < .12) tmp.lerp(PAL.silt, .55); tmp.lerp(LAD.pit, Math.min(.8, MAP.pit(n.s, n.lat) * 4)); if (y > 385) tmp.multiplyScalar(lerpN(1, .72, smooth(385, 415, y))); out.lerp(tmp, road);
  }
  return out.multiplyScalar(.90 + .20 * f);
}
// Himachal: deep grass, needle litter under the deodars, dark wet tarmac, the first snow on top
const HIM = { pit: C('#33281c'), lush: C('#5d7f2e'), lime: C('#86a043'), moss: C('#4a6330'), litter: C('#5a4a30'), rock: C('#7b7a78'), rockB: C('#5f6163'), wet: C('#3a3c3f'), tar: C('#54565a'), mud: C('#59432f'), mudB: C('#6f5639'), verge: C('#7a7148'), alpine: C('#8e8a56'), meadow: C('#6a8a38') };
function groundRohtang(x, y, z, ny, out, f) {
  const n = near(x, z), d = n ? n.d : 99, w = n ? track[n.i].w : 4, v = fbm(x / 46, z / 46, 3), high = smooth(150, 215, y + 22 * noise(x / 40, z / 40)), wood = smooth(-.22, .12, fbm(x / 48 + 9, z / 48, 3)) * (1 - high) * smooth(10, 24, y);
  out.copy(HIM.lush).lerp(HIM.meadow, smooth(-.1, .4, v)).lerp(HIM.moss, wood * .75).lerp(HIM.litter, wood * smooth(.0, .5, noise(x / 5, z / 5)) * .55).lerp(HIM.alpine, smooth(225, 330, y) * .7);
  if (y < 16 && z < -560) { const c = hash(Math.floor((x + z * .2) / 34), Math.floor((z - x * .2) / 46)); out.lerp(c < .3 ? HIM.lime : c < .5 ? PAL.dry : HIM.lush, .55 * smooth(9, 14, d)); } // small terraced fields
  out.lerp(f > .5 ? HIM.rock : HIM.rockB, smooth(.80, .60, ny) * (d < 7 ? .5 : .95)); if (d > 30) out.lerp(HIM.moss, smooth(60, 200, d) * smooth(180, 90, y) * smooth(.45, .7, ny) * .6);
  out.lerp(PAL.snow, smooth(300, 360, y + 30 * noise(x / 24, z / 24) + 13 * noise(x / 6, z / 6)) * smooth(.45, .75, ny) * smooth(4.8, 6.6, d + noise(x, z)) * .95);
  { const st = MAP.stream(x, z); if (st < 8 && d > 5) out.lerp(HIM.rockB, smooth(5.5, 1.5, st + 2 * noise(x / 3, z / 3)) * .9); }
  if (y < 4) { out.lerp(HIM.rock, smooth(1.9, 1.0, y) * .75); out.lerp(PAL.silt, smooth(.05, -1.2, y)); }
  const edge = d + noise(x / 2.2, z / 2.2) * .6; out.lerp(HIM.verge, smooth(w + 3.4, w + .9, edge) * .6);
  const road = smooth(w + .9, w + .1, edge);
  if (road > 0) {
    const al = Math.abs(n.lat), sec = sectionAt(n.s)?.name, mud = sec === 'Monsoon Ruts' || sec === 'Marhi Slush' ? 1 : 0, damp = smooth(-.1, .5, fbm(x / 13, z / 13, 2) + (sec === 'Rahala Falls' ? .8 : sec === 'Rain Holes' ? .25 : 0)), worn = smooth(.30, .48, noise(x / 3.1, z / 3.1) * .5 + fbm(x / 17, z / 17, 2) + smooth(190, 300, y) * .45);
    tmp.copy(HIM.tar).lerp(HIM.wet, damp).multiplyScalar(.93 + .16 * f); if (!mud && al > w - 1.0 && al < w - .45) tmp.lerp(LAD.line, .22);
    tmp2.copy(HIM.mud).lerp(HIM.mudB, Math.exp(-((al - .85) ** 2) / .3) * .5).lerp(HIM.wet, damp * .25).multiplyScalar(.90 + .2 * f); tmp.lerp(tmp2, Math.max(mud * .95, worn * .85, smooth(w - .7, w + .3, edge) * .75)); tmp.lerp(HIM.pit, Math.min(.8, MAP.pit(n.s, n.lat) * 4)); out.lerp(tmp, road);
  }
  const dd = MAP.dirt?.(x, z) || 0; if (dd > 0) { tmp2.copy(HIM.mud).lerp(HIM.mudB, smooth(-.3, .4, noise(x / 2.5, z / 2.5))).multiplyScalar(.9 + .2 * f); out.lerp(tmp2, dd); } // a dirt diversion
  return out.multiplyScalar(.91 + .18 * f);
}
// white water running down the hillside, following the ground
function whitewater() {
  const g = new THREE.Group(), m = new THREE.ShaderMaterial({ uniforms: { ...U }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 flow; varying vec3 vF; varying vec3 vWP; void main(){ vF = flow; vWP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.); }',
    fragmentShader: `varying vec3 vF; varying vec3 vWP; ${DECL}
      float hh(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x), mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x), f.y); }
      void main(){ float s = vF.z, q = vF.y - uTime * mix(2.2, 7., s), n = vn(vec2(vF.x * 1.6, q * .35)) * .55 + vn(vec2(vF.x * 4.5, q * .9)) * .45, e = smoothstep(1., .55, abs(vF.x) / 3.2 + (vn(vec2(vF.y * .30, 3. + sign(vF.x) * 7.)) - .3) * .95);
        vec3 lit = mix(uHor, uZen, .5) * .85 + uSunCol * max(uSun.y, .05) * .34; vec3 c = mix(lit * vec3(.30, .42, .44), lit, smoothstep(.30, .62, n + s * .25)); float a = e * mix(.34 + .5 * smoothstep(.5, .75, n), .62 + .38 * n, s); gl_FragColor = vec4(applyFog(c, vWP), a); }` });
  for (const { P, w } of MAP.falls) {
    const pos = [], flow = [], idx = [], K = 4; let len = 0, py = 0;
    P.forEach(([x, z], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, y = height(x, z), st = smooth(.25, .9, Math.abs(height(a[0], a[1]) - height(b[0], b[1])) / l), near_ = near(x, z), on = near_ && near_.d < 5.5; if (i) len += Math.hypot(1.5, y - py); py = y;
      for (let k = 0; k <= K; k++) { const o = (k / K - .5) * w, X = x + nx * o, Z = z + nz * o; pos.push(X, height(X, Z) + (on ? .05 : .16 + .3 * st), Z); flow.push((k / K - .5) * 6.4, len, st); } if (i) for (let k = 0; k < K; k++) { const c = i * (K + 1) + k, d = c - K - 1; idx.push(d, c, d + 1, d + 1, c, c + 1); } });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 3)); geo.setIndex(idx); const me = new THREE.Mesh(geo, m); me.renderOrder = 5; g.add(me);
  } return g;
}
// Mumbai to Lonavala: dusty paving in town, mud and mangroves by the creek, everything else green from the rain
const TRIPC = { monsoon: C('#4f8f26'), monsoonB: C('#79b232'), paddy: C('#8ee83c'), paddyB: C('#b4f04e'), karvi: C('#6f7a3c'), karviB: C('#8a74b8'), sonki: C('#e2c83a') };
const BOM = { dust: C('#9a8a74'), pave: C('#86807a'), soil: C('#7a5f45'), mangrove: C('#4d6636'), mud: C('#5d5344') };
function groundTrip(x, y, z, ny, out, f) {
  const n = near(x, z), d = n ? Math.max(0, n.d - track[n.i].w) : 99, v = fbm(x / 52, z / 52, 3), town = MAP.paint.town(x, z), c = MAP.paint.silt(x, z);
  out.copy(HIM.lush).lerp(HIM.lime, smooth(-.15, .35, v)).lerp(HIM.moss, smooth(.1, .5, fbm(x / 31 + 9, z / 31, 2)) * .7).lerp(BOM.soil, smooth(.18, .42, noise(x / 19, z / 19) * .5 + fbm(x / 27, z / 27 + 30, 2)) * .45); out.lerp(HIM.moss, smooth(30, 120, y) * .5);
  const gr = MAP.paint.green?.(x, z) || 0; if (gr > 0) { tmp.copy(TRIPC.monsoon).lerp(TRIPC.monsoonB, smooth(-.2, .45, v)).lerp(HIM.moss, smooth(.25, .6, fbm(x / 31 + 9, z / 31, 2)) * .4); out.lerp(tmp, gr); } /* fresh from the rain */
  if (town > 0) { tmp.copy(BOM.dust).lerp(BOM.pave, smooth(-.2, .3, noise(x / 13, z / 13))).lerp(HIM.moss, smooth(.15, .4, fbm(x / 24, z / 24, 2)) * .55); out.lerp(tmp, town); }
  out.lerp(f > .5 ? HIM.rock : HIM.rockB, smooth(.84, .62, ny) * .9 * smooth(9, 24, y)); out.lerp(BOM.mangrove, smooth(120, 60, c) * smooth(1, 3, y) * .85); out.lerp(BOM.mud, smooth(2.4, 1.0, y) * .9); out.lerp(PAL.silt, smooth(.05, -1.2, y));
  const pd = MAP.paint.paddy?.(x, z) || 0; if (pd > 0) { // rice in the monsoon: unreal green, in fields cut by earth banks
    const u = x * .8 + z * .6, w = -x * .6 + z * .8, bund = Math.max(smooth(.86, .97, Math.abs((u / 26) % 1 * 2 - 1)), smooth(.84, .97, Math.abs((w / 17) % 1 * 2 - 1)));
    tmp.copy(TRIPC.paddy).lerp(TRIPC.paddyB, smooth(-.3, .4, noise(Math.floor(u / 26) * 3.1, Math.floor(w / 17) * 1.7))).lerp(BOM.soil, bund * .85); out.lerp(tmp, pd); }
  const bl = MAP.paint.bloom?.(x, z) || 0; if (bl > 0) { tmp.copy(TRIPC.karvi).lerp(TRIPC.karviB, smooth(.2, .6, noise(x / 7, z / 7))).lerp(TRIPC.sonki, smooth(.55, .75, fbm(x / 24 + 4, z / 24, 2)) * .8); out.lerp(tmp, bl * .55); } // a hillside in flower: purple karvi, yellow patches
  out.lerp(town > .5 ? BOM.dust : BOM.soil, smooth(7, 2.5, d + 2 * noise(x / 4, z / 4)) * .7); return out.multiplyScalar(.90 + .18 * f);
}
// the road itself: lanes, kerbs, paving and forecourts are painted by the shader, so they stay sharp up close
export function roadMeshes(pieces) {
  const g = new THREE.Group(), m = patch(new THREE.MeshStandardMaterial({ roughness: .82, metalness: 0, side: THREE.DoubleSide }), { key: 'road' }), fog = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    fog(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 road; attribute vec3 mark; varying vec4 vR; varying vec3 vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = road; vM = mark;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vR; varying vec3 vM; float damp_ = 0.; vec3 glow_ = vec3(0.); uniform float uWet;
      float rh(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float rn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(rh(i),rh(i+vec2(1,0)),f.x), mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),f.x), f.y); }
      float bar(float d, float w){ float a = fwidth(d) * .75 + 1e-4; return smoothstep(w + a, w - a, abs(d)) * min(1., 2. * w / a); } // a painted line that fades instead of shimmering far away`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float l = vR.x, al = abs(l), s = vR.y, w = vR.z, cave = step(9.5, vR.w), k = vR.w - 10. * cave; vec2 p = vWP.xz; float big = rn(p * .13), mid = rn(p * .9), fine = rn(p * 7.); vec3 c;
        vec3 tar = vec3(.072, .073, .078) * (.80 + .34 * big + .16 * mid + .16 * fine);
        if (k < .5) { // carriageway
          float patch_ = step(.80, rh(floor(vec2(s / 7., l / 3.) + 3.))) * smoothstep(.5, .42, abs(fract(s / 7.) - .5)); tar *= 1. - .22 * patch_; tar *= 1. - .16 * exp(-pow(mod(al, max(vM.x, 1.)) - vM.x * .5, 2.) * 1.6);
          float wear = smoothstep(.18, .62, rn(p * 1.7) * .6 + rn(p * 5.) * .4 + .16), on_ = max(vM.z, 0.) * wear, open_ = smoothstep(1.2, 1.8, vM.y), brk = max(-vM.z, 0.); c = tar; vec3 white = vec3(.62, .61, .57), yell = vec3(.66, .42, .06);
          float dash = smoothstep(.0, .12, fract(s / 8.)) * smoothstep(.48, .36, fract(s / 8.)); c = mix(c, white, bar(al - vM.x, .07) * dash * on_); c = mix(c, white, bar(al - w + .38, .075) * on_ * .9);
          c = mix(c, yell, (vM.y < .5 ? bar(al - .17, .06) : bar(al - .62, .08)) * on_ * (1. - open_)); c = mix(c, vec3(.20, .16, .115), smoothstep(w - .55, w + .1, al + mid * .5) * .6); damp_ = smoothstep(.56, .86, big * .6 + mid * .4);
          if (brk > 0.) { float g = smoothstep(.42, .66, rn(p * .55) * .55 + rn(p * 2.3) * .3 + fine * .15); c = mix(c, vec3(.20, .16, .11) * (.75 + .5 * fine), g * brk); c = mix(c, vec3(.36, .33, .29) * (.8 + .4 * fine), smoothstep(.55, .9, rn(p * 9.)) * (1. - g) * brk * .5); damp_ = max(damp_, g * brk); } // broken tarmac: earth and gravel showing through
        } else if (k < 1.5) { vec2 t = vec2(s, l) / .5; vec2 f = abs(fract(t) - .5), a = fwidth(t); float joint = max(smoothstep(.5 - a.x - .03, .5, f.x), smoothstep(.5 - a.y - .03, .5, f.y)) * (1. - smoothstep(.15, .6, max(a.x, a.y))); c = mix(vec3(.30, .25, .20), vec3(.34, .19, .13), step(.5, fract((floor(t.x) + floor(t.y)) * .5))) * (.75 + .3 * big + .2 * fine); c *= 1. - .35 * joint; }
        else if (k < 2.5) { vec2 t = vec2(s, l) / 5.; vec2 f = abs(fract(t) - .5), a = fwidth(t); float joint = max(smoothstep(.5 - a.x - .006, .5, f.x), smoothstep(.5 - a.y - .006, .5, f.y)); c = vec3(.31, .30, .275) * (.78 + .24 * big + .14 * fine); c *= 1. - .45 * joint * (1. - smoothstep(.1, .4, max(a.x, a.y))); c *= 1. - .45 * smoothstep(.62, .86, rn(p * .45) * .6 + mid * .4); }
        else if (k < 3.5) c = tar * 1.12;
        else if (k < 4.5) { float t = fwidth(s) / 1.6, e = smoothstep(-t, t, abs(fract(s / 1.6) - .5) - .25); c = mix(vec3(.55, .36, .04), vec3(.035), e) * (.7 + .4 * mid); }
        else if (k < 5.5) { float t = fwidth(l), e = smoothstep(.25 + t, .25 - t, abs(fract(l / 1.1) - .5) * 1.1); c = mix(tar, vec3(.62, .61, .57), e * smoothstep(.15, .5, mid + .22)); }
        else if (k < 6.5) c = mix(vec3(.20, .15, .10), vec3(.13, .17, .06), smoothstep(.35, .65, big * .5 + mid * .5)) * (.8 + .4 * fine);
        else if (k > 7.5 && k < 8.5) { float stone = smoothstep(.74, .88, rn(p * 1.3)); c = mix(vec3(.36, .25, .16), vec3(.29, .21, .14), smoothstep(.3, .7, big * .5 + mid * .5)) * (.92 + .1 * fine); c = mix(c, vec3(.42, .38, .33), stone * .45); c = mix(c, vec3(.15, .19, .08), smoothstep(.62, .8, rn(p * .4)) * .45); } // red-brown laterite earth with pebbles and tufts of grass
        else if (k > 8.5 && k < 9.75) { vec2 q = vec2(p.x * .8 + p.y * .6 + vWP.y * .35, vWP.y - p.x * .25 + p.y * .3); float b2 = rn(q * .3), m2 = rn(q * 1.2), f2 = rn(q * 4.5); c = mix(vec3(.33, .28, .23), vec3(.21, .19, .18), smoothstep(.3, .7, b2 * .6 + m2 * .4)) * (.78 + .22 * f2); c = mix(c, vec3(.17, .22, .12), smoothstep(.66, .86, rn(q * .5 + 7.)) * .5); cave = max(cave, 1. - step(9.25, k)); } // a cave through the hill: rough dark rock, moss at the mouth
        else { // a tunnel: stained concrete, sodium lamps in two rows along the roof; the face round the mouth is plain
          float r = w + 1., f = (l + r) / (2. * r), lamp = (1. - step(7.25, k)) * smoothstep(.06, .02, abs(abs(f - .5) - .14)) * smoothstep(.62, .5, abs(fract(s / 6.) - .5) * 2.);
          c = vec3(.30, .29, .27) * (.7 + .25 * big + .12 * fine) * mix(1., .55, smoothstep(.5, .9, rn(vec2(s * .2, f * 9.)))); c *= 1. - .35 * (1. - step(7.25, k)) * smoothstep(.3, .0, min(f, 1. - f)); glow_ = vec3(1., .62, .25) * 3. * lamp; c = mix(c, vec3(1., .8, .5), lamp); cave = max(cave, 1. - step(7.25, k)); }
        if (cave > .5 && k < 6.5) glow_ = vec3(.05, .032, .012) * (.75 + .25 * smoothstep(.5, .1, abs(fract(s / 6.) - .5))); // lamplight on the road under them
        c *= mix(1., .22, cave); damp_ = max(damp_, uWet * (1. - cave) * .85); diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .34 - .2 * uWet, damp_);').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n{ float kk = vR.w - 10. * step(9.5, vR.w); if (kk > 7.5 && kk < 8.5) { normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); } } // earth tracks are faceted, like the land round them').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glow_;');
  };
  for (const o of pieces.values()) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); geo.setAttribute('road', new THREE.Float32BufferAttribute(o.road, 4)); geo.setAttribute('mark', new THREE.Float32BufferAttribute(o.mark, 3)); geo.setIndex(o.idx); geo.computeVertexNormals(); geo.computeBoundingSphere(); const me = new THREE.Mesh(geo, m); me.receiveShadow = true; g.add(me); }
  return g;
}
const tmp2 = new THREE.Color(), lerpN = (a, b, t) => a + (b - a) * t;

export function groundColor(x, y, z, ny, out, f = hash(Math.round(x * 7), Math.round(z * 7))) {
  if (MAP.trip) return groundTrip(x, y, z, ny, out, f);
  if (MAP.id === 'gata') return groundGata(x, y, z, ny, out, f);
  if (MAP.id === 'rohtang') return groundRohtang(x, y, z, ny, out, f);
  const r = Math.hypot(x, z), n = near(x, z), d = n ? n.d : 99, p = fbm(x / 38, z / 38, 2);
  out.copy(PAL.grassA).lerp(PAL.grassB, smooth(-.25, .3, p)).lerp(PAL.dry, smooth(.12, .45, fbm(x / 23 + 50, z / 23, 2)) * .8);
  out.lerp(PAL.forest, smooth(200, 340, r) * .85);
  out.lerp(f > .5 ? PAL.rock : PAL.rockB, smooth(.86, .70, ny) * smooth(10, 14, d));
  if (r > 300) out.lerp(PAL.snow, smooth(130, 185, y + noise(x / 25, z / 25) * 28) * smooth(.45, .72, ny));
  out.lerp(PAL.sand, smooth(1.5, .7, y)); out.lerp(PAL.silt, smooth(.05, -1.2, y));
  const edge = d + noise(x / 2.2, z / 2.2) * .9;
  out.lerp(PAL.shoulder, smooth(9, 6, edge) * .7);
  const road = smooth(5.4, 4.2, edge); if (road > 0) { tmp.copy(PAL.dirt).lerp(PAL.rut, Math.exp(-((Math.abs(n.lat) - .85) ** 2) / .35) * .75 + .25 * f); if (y < .12) tmp.lerp(PAL.silt, .55); out.lerp(tmp, road); }
  return out.multiplyScalar(.91 + .18 * f);
}

// With sight (phones, on the mountain roads) only ground the road can see is drawn, and the far road from
// a simpler copy. Without it, everything is.
export function terrainMeshes(full, sight, simple = [], ready) { // ready: worked out ahead of time by ahead.js
  const g = new THREE.Group(), m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, metalness: 0 }), { key: 't' });
  if (ready) { for (const [, o] of ready) g.add(tileMesh(o, m)); return g; }
  const near = groundTiles(full, m, g, (k, a, b, c) => sight && k[0] === '5' && !sight.ever(full.pos, a, b, c) ? k + ':never' : k); if (!sight) return g;
  const far = simple.map((t) => groundTiles(t, m, g, (k) => k[0] === '5' ? null : k, true)), tiles = [...near].map(([key, me]) => ({ key: key.replace(':never', ''), never: key.endsWith('never'), shapes: [me, ...far.map((f) => f.get(key)).filter(Boolean)], at: 0 }));
  for (const f of far) for (const me of f.values()) { me.castShadow = false; me.visible = false; }
  g.userData.update = (p, all) => {
    const row = all ? -1 : sight.row(p.x, p.y, p.z);
    for (const t of tiles) { const s = t.shapes[0].geometry.boundingSphere, d = Math.hypot(s.center.x - p.x, s.center.y - p.y, s.center.z - p.z) - s.radius, see = row < 0 || (!t.never && (d < NEAR || sight.sees(row, t.key))); let at = 0; while (!all && at < t.shapes.length - 1 && d > FAR[at] - (t.at > at ? 12 : 0)) at++; t.at = at; t.shapes.forEach((o, i) => { o.visible = see && i === at; }); }
  }; return g;
}
export function tileData({ pos, idx }, name = (k) => k) {
  const cells = new Map(), col = new THREE.Color();
  const soft = MAP.soft || 0, N = soft && new Float32Array(pos.length), K = soft && new Float32Array(pos.length), W = soft && new Float32Array(pos.length / 3); // shared normals and colours, for rounder ground
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, cx = (pos[a] + pos[b] + pos[c]) / 3, cy = (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3, cz = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3;
    const k = name(tileOf(MAP.fine, cx, cz), a, b, c); if (!k) continue; if (!cells.has(k)) cells.set(k, { p: [], n: [], c: [] }); const o = cells.get(k);
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    groundColor(cx, cy, cz, ny, col);
    for (const q of [a, b, c]) {
      o.p.push(pos[q], pos[q + 1], pos[q + 2]); o.n.push(nx, ny, nz); o.c.push(col.r, col.g, col.b);
      if (soft) { (o.i ||= []).push(q); N[q] += nx * l; N[q + 1] += ny * l; N[q + 2] += nz * l; K[q] += col.r * l; K[q + 1] += col.g * l; K[q + 2] += col.b * l; W[q / 3] += l; }
    }
  }
  if (soft) for (const o of cells.values()) o.i.forEach((q, i) => {
    const l = Math.hypot(N[q], N[q + 1], N[q + 2]) || 1, w = W[q / 3] || 1; let s = 0; for (let k = 0; k < 3; k++) { const j = i * 3 + k; s += (o.n[j] += (N[q + k] / l - o.n[j]) * soft) ** 2; o.c[j] += (K[q + k] / w - o.c[j]) * soft; }
    s = Math.sqrt(s) || 1; for (let k = 0; k < 3; k++) o.n[i * 3 + k] /= s;
  });
  return cells;
}
function groundTiles(land, m, g, name, skirt) { const made = new Map(); for (const [k, o] of tileData(land, name)) { if (skirt) hem(o); const me = tileMesh(o, m); made.set(k, me); g.add(me); } return made; }
function tileMesh(o, m) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
    const me = new THREE.Mesh(geo, m); me.receiveShadow = me.castShadow = true; geo.computeBoundingSphere(); return me;
}
// fold the fine outer edges of a simple tile down, so no gap shows where it meets a detailed one
function hem(o) {
  const P = o.p, key = (i) => `${P[i * 3]},${P[i * 3 + 2]}`, edges = new Map(), n = P.length / 3; for (let i = 0; i < n; i++) { const j = i % 3 === 2 ? i - 2 : i + 1, a = key(i), b = key(j), back = `${b}|${a}`; if (edges.has(back)) edges.delete(back); else edges.set(`${a}|${b}`, [i, j]); }
  for (const [i, j] of edges.values()) { if (Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 2] - P[j * 3 + 2]) > 9) continue; for (const [v, drop] of [[j, 0], [i, 0], [i, 2], [j, 0], [i, 2], [j, 2]]) { P.push(P[v * 3], P[v * 3 + 1] - drop, P[v * 3 + 2]); for (const k of [0, 1, 2]) { o.n.push(o.n[v * 3 + k]); o.c.push(o.c[v * 3 + k]); } } }
}

function label(text, w, h, size, ink = '#3a2a1c') {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'); x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
  let s = size; do { x.font = `700 ${s--}px "Barlow Condensed", sans-serif`; } while (x.measureText(text).width > w * .9); x.fillText(text, w / 2, h / 2 + s * .04);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return patch(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2 }), { key: 'l' });
}

// a broken trunk lying along +z: torn roots at 0, snapped branches and a ragged green top at 7 m
function fallen(green) {
  const pos = [], col = [], R = rng(12), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
  const limb = (a, b, ra, rb, n, c, end) => { // one tapered piece from a to b
    A.set(...a); B.set(...b); N.subVectors(B, A).normalize(); X.set(0, 1, 0); if (Math.abs(N.y) > .9) X.set(1, 0, 0); X.cross(N).normalize(); Y.crossVectors(N, X);
    const P = (o, r, i) => { const t = i / n * Math.PI * 2; return [o.x + (X.x * Math.cos(t) + Y.x * Math.sin(t)) * r, o.y + (X.y * Math.cos(t) + Y.y * Math.sin(t)) * r, o.z + (X.z * Math.cos(t) + Y.z * Math.sin(t)) * r]; };
    const tri = (p, q, s, k, f = 1) => { pos.push(...p, ...q, ...s); const v = f * (.82 + R() * .36); for (let i = 0; i < 3; i++) col.push(k.r * v, k.g * v, k.b * v); };
    for (let i = 0; i < n; i++) { const p = P(A, ra, i), q = P(A, ra, i + 1), s = P(B, rb, i + 1), u = P(B, rb, i); tri(p, q, s, c); if (rb > .02) tri(p, s, u, c); if (end) { tri(a, q, p, end); tri(b, u, s, end); } }
  };
  const bark = C('#5d4535'), wood = C('#b8925f'), dirt = C('#4a382a'), leaf = C(green);
  limb([0, 0, 0], [.04, .03, 2.5], .40, .35, 8, bark, dirt); limb([.04, .03, 2.45], [-.03, .02, 5], .35, .30, 8, bark); limb([-.03, .02, 4.95], [.02, 0, 7], .30, .20, 7, bark, wood);
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + R() * .4, r = .75 + R() * .55; limb([0, 0, .15], [Math.cos(a) * r, Math.sin(a) * r, -.25 - R() * .3], .13, .02, 4, dirt); }
  for (let i = 0; i < 9; i++) { const z = 1.6 + i * .42, a = -.3 + R() * 3.7, r = .55 + R() * .5; limb([0, 0, z], [Math.cos(a) * r, Math.sin(a) * r, z + .3], .07, .03, 4, bark, wood); }
  for (let i = 0; i < 17; i++) { const z = 4.1 + i * .17, a = -.35 + (i * 2.4 % 3.85), r = .95 - (z - 4.1) * .12 + R() * .3, e = [Math.cos(a) * r, Math.sin(a) * r, z + .35]; limb([0, 0, z], e, .05, .02, 3, bark); limb([e[0] * .35, e[1] * .35, z + .1], [e[0] * 1.15, e[1] * 1.15, z + .5], .3 + R() * .1, .01, 5, leaf, leaf); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return [{ geometry: g, material: { name: 'Prop' } }];
}
const TALL = /Pine|Broad|Deodar|Walnut|Apple|PalmTree/, FLAT = /^(Block|Tower|Flats|Chawl|Godown|Deco)/; // FLAT: buildings, which keep their own tint
// trips run in the rains: the same trees, with green leaves instead of autumn ones
const greened = new WeakMap(), monsoon = (geo) => {
  if (greened.has(geo)) return greened.get(geo); const g = geo.clone(), c = g.attributes.color, k = new THREE.Color(), n = new THREE.Color(), leaf = [C('#4f7d34'), C('#5f8d3a'), C('#3f6c30')];
  for (let i = 0; i < c.count; i++) { k.setRGB(c.getX(i), c.getY(i), c.getZ(i)); if (Math.max(k.r, k.g) < k.b * 2.2) continue; const v = k.r * .5 + k.g; n.copy(leaf[Math.round(k.r * 40) % 3]).multiplyScalar(.75 + Math.min(.6, v * .5)); c.setXYZ(i, n.r, n.g, n.b); } c.needsUpdate = true; greened.set(geo, g); return g;
};
// A building comes in parts (walls, trim, windows) that differ only in tint and glow. Drawn as one: each corner says which part it is
// on (aPart: 1 takes the wall's colour, 2 and up the trim's shade; y: a window, which glows), and every house brings both tints.
const joined = new WeakMap(), JOIN = /^(Block|Tower|Flats|Chawl|Deco|Godown|Pump|Store|AirPoint|Lamp|Stall|Shelter|Canopy|Hoarding|PAuto|PCab|PCar)/;
const join = (parts, type) => {
  if (joined.has(parts)) return joined.get(parts); let geo = null;
  if (parts.length > 1 && parts.every((p) => !/^(Wet|Cloth)$/.test(p.material.name) && p.geometry.attributes.color)) geo = mergeGeometries(parts.map((p) => {
    const from = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry, g = new THREE.BufferGeometry(), n = from.attributes.position.count, k = new Float32Array(n * 2), name = p.material.name;
    for (const a of ['position', 'normal', 'color']) { const o = from.attributes[a], v = new Float32Array(n * 3); for (let i = 0; i < n; i++) { v[i * 3] = o.getX(i); v[i * 3 + 1] = o.getY(i); v[i * 3 + 2] = o.getZ(i); } g.setAttribute(a, new THREE.BufferAttribute(v, 3)); }
    for (let i = 0; i < n; i++) { k[i * 2] = name === 'Prop' ? /^Tower/.test(type) ? 3 : 2 : name === 'Wall' ? 1 : 0; k[i * 2 + 1] = name === 'Window' ? 1 : 0; }
    if (/^Tower/.test(type)) { const o = g.attributes.position, m = g.attributes.normal; let wide = 0; for (let i = 0; i < n; i++) wide = Math.max(wide, Math.abs(o.getX(i))); // y: 2 the tall glass, -1 the bands and ribs across its two lit faces
      for (let i = 0; i < n; i += 3) { const c = [i, i + 1, i + 2], ys = c.map((q) => o.getY(q)), low = Math.min(...ys), high = Math.max(...ys) - low, x = Math.max(...c.map((q) => Math.abs(o.getX(q)))); if (name === 'Prop' ? low > 6 - high && (high < 1.2 ? Math.abs(m.getX(i)) < .5 : high > 20 && x < wide - 1.5) : high > 20) for (const q of c) k[q * 2 + 1] = name === 'Prop' ? -1 : 2; } }
    g.setAttribute('aPart', new THREE.BufferAttribute(k, 2)); return g;
  }));
  joined.set(parts, geo); return geo;
};
// Windows and trim sit centimetres off the wall, too close for the depth buffer to tell apart from afar (lit windows flickered): the
// further away, the more they are drawn towards the eye, on the same spot of the screen. A tower is all glass inside, so its trim (3) goes in front of that.
// Rows of lit windows thinner than a pixel sparkle: a far tower's floors and ribs melt into one even glow, and windows seen from far away or along the wall are toned down.
const whole = (mat) => { const base = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { base(s, r);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aPart; attribute vec3 aTint; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aPart.y; vColor.rgb = color.rgb * (aPart.x > 1.5 ? aTint : aPart.x > .5 ? instanceColor.rgb : vec3(1.));').replace('#include <project_vertex>', '#include <project_vertex>\n{ float w = aPart.x > 2.5 ? 2. : abs(aPart.x - 1.); if (w > .5) gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1. - w * min(.01, length(mvPosition.xyz) * 2.2e-6)), 1.); }');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float px = fwidth(vWP.y), side = length(fwidth(vWP.xz)), g = clamp(vGlow, 0., 1.); if (vGlow > 1.5 || vGlow < -.5) g = mix(g, .8, smoothstep(.2, .7, px)); totalEmissiveRadiance *= g * mix(1., .8, smoothstep(.2, 1., px)) * mix(1., .2, smoothstep(.4, 2., side)); }'); }; return mat; };
export function propMeshes(props, models) {
  const g = new THREE.Group(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const std = (o, p) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, ...o }), p);
  const mats = { solid: std({}, { key: 's' }), tree: std({}, { trans: .55, sway: .0011, key: 'f' }), bush: std({}, { trans: .6, sway: .03, key: 'b' }), flag: std({ side: THREE.DoubleSide, roughness: .8 }, { trans: .5, sway: .0045, key: 'fl' }), wet: std({ roughness: .05, envMapIntensity: 1.6, transparent: true, opacity: .82, polygonOffset: true, polygonOffsetFactor: -1 }, { key: 'wet' }), window: std({ emissive: '#ffb04a', emissiveIntensity: 1.2 }, { key: 'w' }), whole: whole(std({ emissive: '#ffb04a', emissiveIntensity: 1.2 }, { key: 'one' })) };
  if (props.Fallen) models = { ...models, Fallen: fallen(MAP.id === 'rohtang' ? '#3f5f33' : '#4f6b34') };
  const tall = TALL, soft = /Bush|Flower|Fern|Lupin/;
  for (const [type, list] of Object.entries(props)) {
    if (type === 'Barrel') continue;
    const cells = new Map(); for (const o of list) { const c = tall.test(type) ? 110 : 150, k = `${Math.floor(o.x / c)}:${Math.floor(o.z / c)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(o); }
    const one = (parts) => { const geometry = parts && MAP.trip && JOIN.test(type) && join(parts, type); return geometry ? [{ geometry, material: { name: 'Whole' } }] : parts || []; };
    for (const [part, far] of [...one(models[type]).map((p) => [p, false]), ...one(models[type + 'Far']).map((p) => [p, true])]) for (const cell of cells.values()) { // trees have a simple twin for the distance
      const all = part.material.name === 'Whole', tints = all && new Float32Array(cell.length * 3), shape = all ? new THREE.BufferGeometry() : null; if (all) { for (const a of Object.keys(part.geometry.attributes)) shape.setAttribute(a, part.geometry.attributes[a]); shape.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 3)); } // the corners are shared, the tints are this cell's own
      const mesh = new THREE.InstancedMesh(shape || (MAP.trip && /Broad|Bush/.test(type) ? monsoon(part.geometry) : part.geometry), all ? mats.whole : part.material.name === 'Wet' ? mats.wet : part.material.name === 'Window' ? mats.window : part.material.name === 'Cloth' || type === 'Flags' ? mats.flag : tall.test(type) ? mats.tree : soft.test(type) ? mats.bush : mats.solid, cell.length);
      mesh.name = far ? type + ' far' : type; // to find it when measuring
      cell.forEach((o, i) => {
        mesh.setMatrixAt(i, M.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E.set(o.rx, o.ry, o.rz, 'YXZ')), S.setScalar(o.s)));
        const v = .82 + .36 * hash(Math.round(o.x * 10), Math.round(o.z * 10)); const shade = () => { if (FLAT.test(type)) tmp.setScalar(.92 + .16 * (v - .82)); else tmp.setRGB(v * (1 + (hash(i, 5) - .5) * .12), v, v * (1 + (hash(i, 9) - .5) * .12)); };
        if (all) { shade(); tmp.toArray(tints, i * 3); tmp.set(o.c || '#ffffff'); } else if (MAP.trip && part.material.name !== 'Prop') tmp.set(part.material.name === 'Wall' && o.c || '#ffffff'); else shade(); mesh.setColorAt(i, tmp);
      });
      mesh.computeBoundingSphere(); mesh.castShadow = !far && !/Flower|Fence|Lupin|Fern|Puddle/.test(type); mesh.userData.far = far; mesh.userData.tall = tall.test(type); mesh.receiveShadow = true; mesh.userData.type = type; mesh.userData.small = soft.test(type) || type === 'Fence'; g.add(mesh);
    }
  }
  const board = (o, text, w, h, y, z, sizes, ink, x = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), label(text, ...sizes, ink)); m.position.set(o.x, o.y, o.z); m.rotation.y = o.ry; m.translateX(x); m.translateY(y); m.translateZ(z); m.receiveShadow = true; g.add(m); };
  for (const o of props.Sign || []) board(o, o.name.toUpperCase(), 1.74, .6, 1.55, .112, [512, 176, 150]);
  for (const o of props.Board || []) { board(o, o.name[0], 3.1, .78, 2.28, .102, [768, 192, 190]); board(o, o.name[1], 3.0, .42, 1.68, .102, [768, 108, 84]); }
  for (const o of props.Gate || []) { board(o, 'LONG OVERDUE', 7.2, .85, 4.55, .06, [1536, 182, 190]); board({ ...o, ry: o.ry + Math.PI }, 'LONG OVERDUE', 7.2, .85, 4.55, .06, [1536, 182, 190]); }
  for (const o of props.Gantry || []) { board(o, o.lines[0], 7.8, 1.15, 7.75, .29, [1024, 152, 150], o.ink, -5.6); board(o, o.lines[1], 7.8, .85, 6.75, .29, [1024, 112, 104], o.ink, -5.6); }
  for (const o of props.Hoarding || []) { board(o, o.lines[0], 8.4, 1.7, 8.5, -.01, [1024, 208, 200], o.ink); board(o, o.lines[1], 8.4, 1.5, 6.75, -.01, [1024, 184, 170], o.ink); }
  for (const o of props.Store || []) board(o, o.lines[0], 9, .6, 4.1, 1.30, [1024, 80, 76], '#1f3f6a');
  for (const o of props.Totem || []) for (const b of [o, { ...o, ry: o.ry + Math.PI }]) { board(b, o.lines[0], 2.5, 1.1, 7.3, .30, [384, 168, 160], '#fff6e4'); for (let i = 0; i < 3; i++) board(b, o.lines[i + 1], 2.1, .6, 5.4 - i * 1.15, .29, [512, 146, 140], '#ffc23a'); }
  if (MAP.falls) g.add(whitewater());
  const lamp = new THREE.PointLight('#ffb15a', 0, 26, 1.8); lamp.position.set(CABIN.x + 3, CABIN.y ?? 6, CABIN.z + 3.4); g.add(lamp); g.userData = { mats, lamp };
  return g;
}

// Phones: whole cells of forest are far too much for the shadow map, so only the trees near the
// truck cast, through copies that are invisible themselves.
export function treeShadows(props, models, things, reach = 48, max = 90) {
  const g = new THREE.Group(), at = new THREE.Vector3(1e9, 0, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), sets = [];
  for (const o of things.children) if (o.userData.tall) o.castShadow = false;
  for (const [type, list] of Object.entries(props)) if (TALL.test(type)) sets.push({ list, parts: models[type].map((p) => { const m = new THREE.InstancedMesh(p.geometry, unseen, max); m.name = type + ' shadow'; m.castShadow = true; m.frustumCulled = false; m.count = 0; g.add(m); return m; }) });
  g.userData.update = (p) => {
    if (at.distanceToSquared(p) < 36) return; at.copy(p);
    for (const { list, parts } of sets) {
      let n = 0; for (const o of list) { if (n === max) break; if (Math.abs(o.x - p.x) > reach || Math.abs(o.z - p.z) > reach) continue; M.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E.set(o.rx, o.ry, o.rz, 'YXZ')), S.setScalar(o.s)); for (const m of parts) m.setMatrixAt(n, M); n++; }
      for (const m of parts) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
    }
  };
  return g;
}

// ---------------------------------------------------------------- grass
export function grassData(quality) {
  const cells = new Map(), col = new THREE.Color(), RR = rng(99), G = MAP.grass || { x: 0, z: 0, s: 420, n: 420000 }, N = Math.round(G.n * quality);
  for (let i = 0; i < N; i++) {
    let x, z; if (G.along) { const p = track[RR() * track.length | 0], l = (RR() < .5 ? -1 : 1) * ((MAP.trip ? p.w + 2.2 : 4.3) + G.along * RR() ** 1.5), o = RR() - .5; x = p.x + p.tz * l + p.tx * o; z = p.z - p.tx * l + p.tz * o; } else { x = G.x + (RR() - .5) * G.s; z = G.z + (RR() - .5) * G.s; } const n = near(x, z); if (!n || n.d > 38 + (MAP.trip ? 14 : 0) || n.d < (MAP.trip ? track[n.i].w + 2 : 4.1) + RR() * 1.3) continue;
    if (RR() > 1.15 - n.d / 42 || fbm(x / 14, z / 14, 2) < -.22 + RR() * .2 || Math.hypot(x - CABIN.x, z - CABIN.z) < 8 || MAP.hard?.(n)) continue;
    const y = height(x, z); if (y < .55 || (G.ok && !G.ok(x, z, y))) continue;
    const k = `${Math.floor(x / 26)}:${Math.floor(z / 26)}`; if (!cells.has(k)) cells.set(k, { p: [], r: [], c: [] }); const o = cells.get(k);
    groundColor(x, Math.max(y, 2), z, 1, col); col.lerp(PAL.dry, RR() * .45).multiplyScalar(1.1); const s = (.65 + RR() * .75) * (n.d < 6 ? .62 : 1) * (1 + .5 * smooth(0, .4, fbm(x / 11 + 70, z / 11, 2)));
    o.p.push(x, y - .04, z, s); o.r.push(RR() * 6.283, 0); o.c.push(col.r, col.g, col.b);
  }
  return cells;
}
export function grass(quality = 1, reach = 84, ready) { // reach: metres to where the last blades fade out
  const R = rng(5), pos = [], nrm = [], idx = [], B = 6;
  for (let b = 0; b < B; b++) {
    const a = b / B * 6.283 + R() * .8, r = .04 + R() * .24, x = Math.cos(a) * r, z = Math.sin(a) * r, w = .013 + R() * .010, h = .30 + R() * .30, la = R() * 6.283, lx = Math.cos(la) * (.06 + R() * .16), lz = Math.sin(la) * (.06 + R() * .16), px = -Math.sin(a) * w, pz = Math.cos(a) * w, o = pos.length / 3;
    pos.push(x - px, 0, z - pz, x + px, 0, z + pz, x + lx * .4 - px * .8, h * .55, z + lz * .4 - pz * .8, x + lx * .4 + px * .8, h * .55, z + lz * .4 + pz * .8, x + lx, h, z + lz);
    for (let i = 0; i < 5; i++) nrm.push(Math.cos(a) * .35, .94, Math.sin(a) * .35); idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4);
  }
  const base = new THREE.BufferGeometry(); base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); base.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); base.setIndex(idx);
  const mat = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8, vertexColors: true }), {
    trans: .85, key: 'g', vdecl: 'attribute vec4 iPos; attribute vec2 iRot;',
    vertex: `{ float cs = cos(iRot.x), sn = sin(iRot.x), y = transformed.y * iPos.w, t = clamp(transformed.y / .5, 0., 1.); vec3 p = transformed * iPos.w; p.xz = mat2(cs, sn, -sn, cs) * p.xz;
      float fade = 1. - smoothstep(${(reach * .62).toFixed(1)}, ${reach.toFixed(1)}, distance(iPos.xyz, uCam)); p.y *= fade;
      float g = sin(uTime * 1.7 + iPos.x * .22 + iPos.z * .17) * .5 + sin(uTime * 3.9 + iPos.x * .9 - iPos.z * .7) * .22 + .35; p.xz += vec2(.8, .45) * g * y * y * .55;
      vec2 d = iPos.xz - uCar.xz; float l = length(d), k = (1. - smoothstep(.7, 1.7, l)) * step(abs(iPos.y - uCar.y), 1.2); p.xz += d / max(l, .1) * k * y * .9; p.y *= 1. - k * .7;
      transformed = p + iPos.xyz; vColor.rgb = color.rgb * mix(.42, 1.28, t); }`,
  });
  const g = new THREE.Group(); let count = 0;
  for (const o of (ready || grassData(quality)).values()) {
    const geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('normal', base.attributes.normal);
    geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(o.p), 4)); geo.setAttribute('iRot', new THREE.InstancedBufferAttribute(new Float32Array(o.r), 2)); geo.setAttribute('color', new THREE.InstancedBufferAttribute(new Float32Array(o.c), 3));
    geo.instanceCount = o.r.length / 2; count += geo.instanceCount; let cx = 0, cy = 0, cz = 0; const n = o.p.length / 4; for (let i = 0; i < o.p.length; i += 4) { cx += o.p[i] / n; cy += o.p[i + 1] / n; cz += o.p[i + 2] / n; }
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), 24); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m);
  }
  g.userData.count = count; g.userData.update = (cam) => { for (const m of g.children) m.visible = m.geometry.boundingSphere.center.distanceTo(cam) < reach + 24; };
  return g;
}

// ---------------------------------------------------------------- water
export function water(hide, mirrors = true) { // without mirrors the water reflects the sky only, which saves drawing the world twice
  const A = MAP.water || { x: 0, z: 0, s: 400, n: 400 }, N = A.n, S = A.s, data = new Uint16Array(N * N * 2), flows = !!MAP.gorge; // red: ground height, green: metres across a flowing river
  for (let j = 0; j < N; j++) { const z = A.z + (j + .5) / N * S - S / 2, mid = flows ? MAP.gorge(z) : 0; for (let i = 0; i < N; i++) { const x = A.x + (i + .5) / N * S - S / 2, k = (j * N + i) * 2; data[k] = THREE.DataUtils.toHalfFloat(Math.min(400, height(x, z))); data[k + 1] = THREE.DataUtils.toHalfFloat(x - mid); } }
  const hm = new THREE.DataTexture(data, N, N, THREE.RGFormat, THREE.HalfFloatType); hm.minFilter = hm.magFilter = THREE.LinearFilter; hm.needsUpdate = true;
  const w = new Reflector(new THREE.PlaneGeometry(S, S), {
    textureWidth: 768, textureHeight: 432, clipBias: .02, multisample: 0,
    shader: {
      name: 'Lake', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tH: { value: null }, wake: { value: new THREE.Vector4() }, mirror: { value: 1 } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWP; void main(){ vUv = textureMatrix * vec4(position, 1.); vWP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse, tH; uniform float mirror; uniform vec4 wake; varying vec4 vUv; varying vec3 vWP; ${DECL}
        vec3 w3(vec2 p, vec2 d, float f, float a, float s){ float t = dot(p, d) * f + uTime * s; return vec3(d * cos(t) * f * a, sin(t) * a); }
        float hh(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x), mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x), f.y); }
        vec2 gn(vec2 p){ float e = .12, c = vn(p); return vec2(vn(p + vec2(e, 0.)) - c, vn(p + vec2(0., e)) - c) / e; }
        void main(){
          vec2 tx = texture2D(tH, (vWP.xz - vec2(${A.x.toFixed(1)}, ${A.z.toFixed(1)})) / ${S.toFixed(1)} + .5).rg; float depth = -tx.r; vec3 V = uCam - vWP; float D = length(V); V /= D; float near_ = 1. / (1. + D * .018);
          vec2 p = vWP.xz, g = gn(p * .55 + uTime * vec2(.35, .12)) * .055 + gn(p * 1.9 - uTime * vec2(.22, .5)) * .05 * near_ + gn(p * 6.5 + uTime * vec2(.6, -.4)) * .035 * near_;
          float r = distance(p, wake.xy); g += normalize(p - wake.xy + .001) * cos(r * 7. - uTime * 11.) * .35 * wake.z * exp(-r * .55);
          ${flows ? 'vec2 fl = vec2(tx.g, vWP.z + uTime * 3.4); float ra = vn(fl * vec2(.42, .085)) * .5 + vn(fl * vec2(1.1, .21) + 9.) * .32 + vn(fl * vec2(3.1, .75)) * .18; g += gn(fl * vec2(.8, .3)) * .10;' : 'float ra = 0.;'}
          vec3 n = normalize(vec3(-g.x, 1., -g.y));
          vec2 uv = vUv.xy / vUv.w + n.xz * vec2(.35, .55) * (.25 + .75 * near_); vec3 up = reflect(-V, n); up.y = abs(up.y); vec3 refl = mix(skyBase(up), texture2D(tDiffuse, uv).rgb, mirror);
          float F = .02 + .98 * pow(1. - max(dot(V, n), 0.), 5.); vec3 amb = mix(uHor, uZen, .6);
          vec3 body = mix(vec3(.10, .17, .12), vec3(.012, .045, .055), 1. - exp(-max(depth, 0.) * .7)) * (amb * .9 + uSunCol * uSun.y * .25);
          ${flows ? 'body = mix(vec3(.16, .30, .28), vec3(.045, .20, .21), 1. - exp(-max(depth, 0.) * .6)) * (amb * 1.1 + uSunCol * max(uSun.y, 0.) * .34);' : ''}
          vec3 c = mix(body, refl, clamp(F * 1.15 + .04, 0., 1.)); vec3 H = normalize(V + uSun); c += uSunCol * pow(max(dot(n, H), 0.), 900.) * 7. * smoothstep(0., .03, uSun.y);
          float foam = smoothstep(.10, .0, depth + (vn(p * 3. + uTime * .3) - .5) * .12) * .5 + wake.z * exp(-r * r * .35) * vn(p * 5. + uTime) * .7; foam += smoothstep(.52, .84, ra) * .9; c = mix(c, (amb + uSunCol * max(uSun.y, .08) * .5) * .8, clamp(foam, 0., .85));
          float a = clamp(1. - exp(-max(depth, 0.) * 2.2) + F * .8 + foam, 0., 1.) * smoothstep(-.03, .03, depth);
          gl_FragColor = vec4(applyFog(c, vWP), a);
        }`,
    },
  });
  const m = w.material; m.transparent = true; m.depthWrite = false; Object.assign(m.uniforms, U); m.uniforms.tH = { value: hm }; w.rotation.x = -Math.PI / 2; w.position.set(A.x, WATER, A.z); w.renderOrder = 10; w.userData.wake = m.uniforms.wake.value;
  // Refresh every second frame: the stored texture matrix keeps the old image correctly projected.
  let tick = 0; const inner = w.onBeforeRender; w.onBeforeRender = (r, s, c) => { const low = mirrors && !w.userData.off && U.uCam.value.y < 45 && (!flows || MAP.river(U.uCam.value.x, U.uCam.value.z) < 75) && (!MAP.wet || MAP.wet(U.uCam.value)); m.uniforms.mirror.value = low && !w.userData.skip ? 1 : 0; if (!low || w.userData.skip) return; if (tick++ % 2 && !w.userData.force) return; w.userData.force = false; const v = hide.map((o) => o.visible), cam = U.uCam.value.clone(); hide.forEach((o) => { o.visible = false; }); U.uCam.value.y = -cam.y; inner.call(w, r, s, c); U.uCam.value.copy(cam); hide.forEach((o, i) => { o.visible = v[i]; }); };
  return w;
}
