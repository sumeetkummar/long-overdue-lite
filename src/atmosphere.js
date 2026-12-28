// One sky function drives everything: the dome, the fog colour, the water and the
// image-based ambient light. That shared source is what makes flat facets look lit.
import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { MAP } from './world.js';
import { tier } from './quality.js';
import { RED, REDDECL, REDLIGHT } from './beams.js';

const c = (r, g, b) => new THREE.Color(r, g, b);
const DEEP = c(.012, .045, .20);
export const TIMES = [
  { name: 'Golden hour', elev: 13, az: 52, zen: c(.12, .29, .62), hor: c(1.08, .66, .34), glow: c(2.0, .84, .25), sun: c(1, .64, .31), power: 9.2, fog: .0017, fall: .022, exp: .92, env: .95, cloud: .5, lamps: 0 },
  { name: 'Dusk', elev: 3.2, az: 40, zen: c(.055, .085, .24), hor: c(.62, .27, .25), glow: c(1.5, .42, .16), sun: c(1, .40, .18), power: 2.6, fog: .0030, fall: .028, exp: 1.25, env: 1, cloud: .58, lamps: 1 },
  { name: 'Misty dawn', elev: 9, az: 62, zen: c(.26, .38, .58), hor: c(.86, .76, .68), glow: c(1.5, 1.0, .62), sun: c(1, .78, .56), power: 4.6, fog: .0105, fall: .055, exp: .84, env: 1, cloud: .36, lamps: 1 },
  { name: 'High noon', elev: 47, az: 20, zen: c(.10, .27, .70), hor: c(.56, .74, .95), glow: c(.7, .65, .5), sun: c(1, .94, .84), power: 6.0, fog: .0016, fall: .02, exp: .78, env: .9, cloud: .46, lamps: 0 },
  { name: 'Night', elev: -25, az: 0, zen: c(.0075, .013, .040), hor: c(.026, .040, .080), glow: c(.01, .012, .02), sun: c(.56, .70, 1), power: 0, fog: .0016, fall: .02, exp: 1.75, env: 1, cloud: .30, lamps: 1 },
];
const BLUE = { name: 'Blue hour', elev: -6, zen: c(.028, .046, .15), hor: c(.26, .16, .22), glow: c(.75, .27, .14), sun: c(1, .42, .22), power: 0, fog: .0022, fall: .024, exp: 1.5, env: 1, cloud: .5, lamps: 1 };
// [hour, look, sun height, which point of the map's sun path]
const DAY = [[0, 4, -40, 4], [4.7, 4, -18, 0], [5.6, 5, -5, 0], [6.6, 2, 9, 0], [8.8, 3, 33, 1], [12.4, 3, 52, 2], [15.6, 3, 30, 3], [17.1, 0, 13, 4], [18.7, 1, 3.2, 5], [19.6, 5, -5, 5], [20.7, 4, -18, 5], [24, 4, -40, 5]];
export const STAGES = [{ h: 6.7, i: 2, name: 'Dawn' }, { h: 12, i: 3, name: 'High noon' }, { h: 17.1, i: 0, name: 'Golden hour' }, { h: 18.7, i: 1, name: 'Dusk' }, { h: 22, i: 4, name: 'Night' }];
export const stageAt = (h) => h < 5.2 || h >= 20 ? 'Night' : h < 8 ? 'Dawn' : h < 15.8 ? 'Day' : h < 18.2 ? 'Golden hour' : 'Dusk';
export const HOUR = 60; // seconds of driving per hour of daylight; nights pass faster
export const advance = (h, dt) => (h + dt / HOUR * (h > 20.5 || h < 4.8 ? 1.8 : 1)) % 24;
const MIX = ['power', 'fog', 'fall', 'exp', 'env', 'cloud', 'lamps', 'elev', 'az', 'night'], COL = ['zen', 'hor', 'glow', 'sun'], mixn = (a, b, t) => a + (b - a) * t, ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const U = {
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uZen: { value: c(0, 0, 0) }, uHor: { value: c(0, 0, 0) }, uGlow: { value: c(0, 0, 0) }, uSunCol: { value: c(1, 1, 1) }, uDisc: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 0 },
  uFog: { value: .002 }, uFall: { value: .02 }, uCloud: { value: .5 }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uCar: { value: new THREE.Vector4(0, -99, 0, 0) }, uWet: { value: 0 },
};
export const DECL = /* glsl */`
uniform vec3 uSun, uDisc, uZen, uHor, uGlow, uSunCol, uCam; uniform float uFog, uFall, uCloud, uTime, uNight; uniform vec4 uCar;
vec3 skyBase(vec3 d) {
  float h = max(d.y, 0.), mu = max(dot(d, uDisc), 0.); // uDisc: the real sun, even below the horizon; uSun: whatever is lighting us
  vec3 k = mix(uHor, uZen, 1. - exp(-h * 4.2));
  k = mix(k, k * vec3(.80, .84, 1.02), (1. - mu) * .45);
  return k + uGlow * (.30 * pow(mu, 5.) * exp(-h * 3.2) + .55 * pow(mu, 40.));
}
vec3 applyFog(vec3 col, vec3 wp) {
  vec3 v = wp - uCam; float d = length(v); vec3 r = v / max(d, 1e-3);
  float k = r.y * uFall, a = abs(k * d) < 1e-3 ? d : (1. - exp(-k * d)) / k;
  float f = 1. - exp(-uFog * exp(-max(uCam.y, 0.) * uFall * .6) * a);
  return mix(col, skyBase(normalize(vec3(r.x, max(r.y, .02), r.z))), clamp(f, 0., 1.));
}`;

// Adds the shared fog (and optional leaf/grass back-lighting) to a stock material.
export function patch(mat, { trans = 0, sway = 0, vertex = '', vdecl = '', key = '', haze = 1 } = {}) { // haze: how much of the air's colour it takes on with distance
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, RED);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uTime; uniform vec3 uCam; uniform vec4 uCar;\n${vdecl}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}${sway ? `
        #ifdef USE_INSTANCING
        { vec3 o = instanceMatrix[3].xyz; float a = uTime * 1.1 + o.x * .13 + o.z * .09, k = ${sway.toFixed(3)} * transformed.y * transformed.y; transformed.x += k * (sin(a) + .4 * sin(a * 2.7)); transformed.z += k * .6 * cos(a * .8); }
        #endif` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp_ = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        wp_ = instanceMatrix * wp_;
        #endif
        vWP = (modelMatrix * wp_).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${REDDECL}\n${DECL}`).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${REDLIGHT}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${trans ? `
        #if NUM_SUN_LIGHTS > 0 && defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
        { float sh = getSunShadow(sunShadowMap[0], sunLightShadows[0], 0);
          float b = max(dot(-geometryViewDir, sunLights[0].direction), 0.);
          reflectedLight.directDiffuse += diffuseColor.rgb * sunLights[0].color * sh * ${trans.toFixed(3)} * (.12 + pow(b, 5.)); }
        #endif` : ''}`)
      .replace('#include <tonemapping_fragment>', `gl_FragColor.rgb = ${haze === 1 ? 'applyFog(gl_FragColor.rgb, vWP)' : `mix(gl_FragColor.rgb, applyFog(gl_FragColor.rgb, vWP), ${haze.toFixed(3)})`};\n#include <tonemapping_fragment>`);
  };
  mat.customProgramCacheKey = () => `p${trans}|${sway}|${key}|${haze}`;
  return mat;
}

export class Atmosphere {
  constructor(renderer, scene, lite = false) {
    this.renderer = renderer; this.scene = scene; this.pmrem = new THREE.PMREMGenerator(renderer);
    const mk = (env) => new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: U, defines: env ? { ENV: 1 } : {},
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; ${DECL}
        float h2(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
        float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<${lite ? 3 : 5};i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.; a*=.5; } return s${lite ? ' * 1.107' : ''}; }
        float dens(vec2 p){ vec2 w = vec2(fb(p*.7), fb(p*.7+9.)); return smoothstep(1.02-uCloud, 1.40-uCloud, fb(p*vec2(.8,1.3)+w*.9) + .12); }
        void main(){
          vec3 d = normalize(vD); vec3 c = skyBase(d); float mu = max(dot(d, uSun), 0.);
          float veil = 0.;
          #ifndef ENV
          vec3 stars = vec3(0.);
          if (uNight > .01 && d.y > 0.) {
            for (int i = 0; i < 2; i++) { float S = i == 0 ? 150. : 270.; vec3 q = d * S, id = floor(q); vec3 r = fract(sin(vec3(dot(id, vec3(12.99, 78.23, 37.72)), dot(id, vec3(39.35, 11.14, 83.16)), dot(id, vec3(73.16, 52.24, 9.15)))) * 43758.5453);
              float l = length(fract(q) - .3 - .4 * r), b = step(i == 0 ? .955 : .90, r.x) * (.25 + 2.2 * pow(r.y, 7.)) * (.8 + .2 * sin(uTime * (2. + 4. * r.z) + r.y * 40.)); stars += mix(vec3(1., .80, .62), vec3(.68, .82, 1.), r.z) * b * smoothstep(i == 0 ? .26 : .34, .05, l) * (i == 0 ? 1.1 : .45); }
            float band = exp(-pow(dot(d, normalize(vec3(.62, .38, .69))) * 4.2, 2.)); stars += vec3(.55, .62, .95) * band * (.020 + .085 * pow(fb(d.xz * 5. + d.y * 3.), 2.2));
            stars *= uNight * smoothstep(.0, .22, d.y);
          }
          #endif
          if (d.y > .0) {
            vec2 p = d.xz / (d.y + .16) * 1.5 + uTime * vec2(.004, .0015); vec2 l = uSun.xz * .22;
            float a = dens(p), b = dens(p + l), sh = exp(-b * 1.5);
            vec3 lit = uSunCol * (.085 + .30 * pow(mu, 6.)) * sh + mix(uZen, uHor, .62) * .78;
            lit += uSunCol * pow(mu, 22.) * .35 * (1. - a);
            veil = a * .86 * smoothstep(.0, .16, d.y); c = mix(c, lit, veil);
          }
          #ifdef ENV
          if (d.y < 0.) c = mix(c, (uSunCol * max(uSun.y, .05) * .16 + uZen * .35) * vec3(.50, .42, .25), smoothstep(0., -.12, d.y));
          #else
          c += stars * (1. - veil) + uSunCol * mix(9., 9., uNight) * smoothstep(mix(.99982, .99962, uNight), mix(.99990, .99968, uNight), mu) * (1. - veil * .7);
          #endif
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), mk(false)); this.dome.frustumCulled = false; this.dome.renderOrder = 5; // after opaque, before water
    this.dome.material.depthFunc = THREE.LessEqualDepth; scene.add(this.dome);
    this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(this.dome.geometry, mk(true)));
    const sun = this.sun = new SunLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.setScalar(tier().shadow); sun.shadow.camera.far = tier().far; sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = 1.7; scene.add(sun);
    this.time = { zen: c(0, 0, 0), hor: c(0, 0, 0), glow: c(0, 0, 0), sun: c(0, 0, 0) }; this.baked = null; this.k = 0; this.keyed(); this.at(MAP.hour ?? 17.1);
  }
  shadows({ shadow, far }) { const s = this.sun.shadow; if (s.mapSize.x !== shadow) { s.mapSize.setScalar(shadow); s.map?.dispose(); s.map = null; } s.camera.far = far; s.camera.updateProjectionMatrix(); } // a new quality: sharper or cheaper shadows
  keyed() { this.keys = DAY.map(([h, i, elev, p]) => this.key(h, i, elev, p)); this.baked = null; } // each map has its own air and sun path
  key(h, i, elev, p) {
    const b = i === 5 ? { ...BLUE } : { ...TIMES[i] }, o = MAP.air?.[i]; if (o) { Object.assign(b, o); for (const k of COL) if (o[k]) b[k] = c(...o[k]); }
    return { ...b, h, elev, az: (MAP.sun || [170, 142, 112, 72, 52, 38])[p], night: i === 4 ? 1 : 0 };
  }
  set(i) { this.at(STAGES.find((s) => s.i === i % 5).h); }
  at(hour) { // everything that depends on the time of day
    const h = this.hour = ((hour % 24) + 24) % 24, j = Math.max(1, this.keys.findIndex((k) => k.h > h)), a = this.keys[j - 1], b = this.keys[j], f = (h - a.h) / (b.h - a.h), t = this.time, rad = Math.PI / 180;
    for (const k of MIX) t[k] = mixn(a[k], b[k], f); for (const k of COL) t[k].copy(a[k]).lerp(b[k], f); t.name = stageAt(h);
    const dir = (o, e, az) => o.set(Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az)), set = U.uDisc.value; dir(set, t.elev * rad, t.az * rad);
    // the sun fades as it meets the horizon; then the moon takes over the same light
    if (t.elev > -2) { t.power *= ramp(-1.5, 2.5, t.elev); U.uSun.value.copy(set); }
    else { const since = (h + 12) % 24; dir(U.uSun.value, (30 + 14 * Math.sin((since - 8) / 8 * Math.PI)) * rad, ((MAP.moon ?? 70) + (since - 12) * 5) * rad); t.sun.copy(this.keys[0].sun); t.power = 1.05 * t.night * ramp(-5, -12, t.elev); }
    t.day = ramp(-4, 14, t.elev); U.uNight.value = ramp(.35, 1, t.night);
    U.uHor.value.copy(t.hor); U.uGlow.value.copy(t.glow); U.uSunCol.value.copy(t.sun).multiplyScalar(t.power); U.uFog.value = t.fog; U.uFall.value = t.fall; U.uCloud.value = t.cloud; this.altitude(this.k);
    this.sun.position.copy(U.uSun.value); this.sun.color.copy(t.sun); this.sun.intensity = t.power; this.scene.environmentIntensity = t.env;
    const gap = Math.abs(h - this.baked); if (this.baked === null || Math.min(gap, 24 - gap) > (h > 8 && h < 15 ? .25 : .06)) { this.baked = h; const old = this.env; this.env = this.pmrem.fromScene(this.envScene, 0, .1, 10); this.scene.environment = this.env.texture; old?.dispose(); } // refresh the ambient light
  }
  // a roof over you, and rain: k 0..1 inside a tunnel, wet 0..1. Called every frame after the time of day is set
  shade(k, wet, mist = 0) { const t = this.time; this.sun.intensity = t.power * (1 - .9 * k) * (1 - .55 * wet); this.scene.environmentIntensity = t.env * (1 - .72 * k) * (1 - .3 * wet); U.uFog.value = t.fog * (1 + 1.6 * wet + 20 * mist); U.uFall.value = t.fall * (1 - mist); /* a cloud you are in does not thin out with height */ U.uCloud.value = Math.min(1, t.cloud + .4 * wet); U.uWet.value = wet; }
  altitude(k) { this.k = k; U.uZen.value.copy(this.time.zen).lerp(DEEP, k * .55 * this.time.day); } // darker blue overhead as the air thins
}
